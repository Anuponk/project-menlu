// #1598: the new navigation in preview. Nothing changes without the administrator capability
// and its switch; with both, the Défi du jour is one tap away, « Compétition » has its tabs and
// « Amis » its list. Synthetic server, real page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { competitionFixture } from './v2-competition-fixture.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.LUMEN_SHOTS;
const OWNER = '00000000-0000-4000-8000-000001081002';
const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quest = canonicalQuestList()[0];
const grid = { stable_quest_id: quest.id, puzzle_id: 1, grid_revision: quest.gridRevision ?? 0 };
const ID = (n) => '00000000-0000-4000-8000-00000000159' + n;
const voyage = {
  v: 1, active: true, xp: 130, career: true, fresh: [], equipped: {}, streak: { current: 4 },
  metrics: { quests: 6, masteredQuests: 2, constellations: 1, adventures: 0, masteredAdventures: 0, masteredChapters: 0, podiums: 2, firstPlaces: 0, duelWins: 2, duelsLaunched: 1, dailyStreak: 7, referrals: 0 },
  steps: ['scout-1', 'scout-2', 'scout-3', 'guardian-1'].map((id) => ({ id, at: '2026-12-30T10:00:00Z' })),
  look: { guardian: 'fox', frame: 'celestial', halo: 'none', title: null },
};
const extra = `
    if(name==='lumen_get_internal_capabilities')return {data:window.__admin?['analytics_cockpit']:[]};
    if(name==='lumen_voyager')return {data:${JSON.stringify(voyage)}};
    if(name==='lumen_voyager_looks')return {data:args.p_nicknames.map(nickname=>({nickname,guardian:'owl',frame:'podium',halo:'soft',grade:'astronomer-1',title:null}))};
    if(name==='lumen_voyager_career'){const all=Array.from({length:20},(_,i)=>({position:i+1,place:i+1,nickname:'Voyageur '+(i+1),xp:(args.p_month?700:args.p_scope==='month'?500:9000)-i*20,mine:i===14}));
     (window.__months??=[]).push(args.p_month??null);
     return {data:{scoringVersion:2,scope:args.p_scope,since:'2026-10-18T00:00:00Z',month:args.p_scope==='month'?args.p_month??'2026-11-01':null,firstMonth:args.p_scope==='month'?'2026-10-01':null,from:args.p_scope==='month'?'2026-11-01T00:00:00Z':null,participants:20,top:all.slice(0,3),personal:all[14],rows:all.slice(args.p_offset,args.p_offset+args.p_limit),more:args.p_offset+args.p_limit<20}}}
    if(name==='lumen_my_sky_places'){(window.__places??=[]).push(1);if(window.__placesFail)return {error:{code:'PGRST202'},status:404};
     return {data:{v:1,places:{'chapter-01':[4,30],'base-real-sky':[2,30],'real-adventure-02':[null,6],'real-01':[1,27],'real-02':[3,24],'real-03':[null,16]}}}}
    if(name==='lumen_friend_list')return {data:window.__friends?Array.from({length:window.__friends},(_,i)=>({nickname:'Ami '+i,state:i?'friends':'incoming'})):[{nickname:'Lyra',state:'friends'},{nickname:'Nova Longue-Traîne',state:'friends'},{nickname:'Sirius',state:'incoming'}]};
    if(name==='lumen_challenge_inbox')return {data:{received:[1,2].map(n=>({challenge_id:n===1?'${ID(1)}':'${ID(2)}',sender:n===1?'Lyra':'Sirius',status:'pending',created_at:'2026-11-27T10:00:00Z',...${JSON.stringify(grid)}})),sent:[]}};
    if(name==='lumen_player_card')return {data:{ref:'ref-1',nickname:args.p_nickname,friend:'friends',duel:'open',blocked:false}};
    if(name==='lumen_challenge_quests')return {data:[{quest_id:'${quest.id}',grid_revision:${grid.grid_revision},seconds:61,assisted:false}]};
    if(name==='lumen_player_act'){(window.__acts??=[]).push(args);return {data:{ref:'ref-1',nickname:'Lyra',friend:'friends',duel:'open',blocked:false,result:'sent'}}}
    if(name==='lumen_virtual_duel')return {data:[]};
`;
const source = (locale, admin, guest = false) =>
  `Object.defineProperty(navigator,'webdriver',{get:()=>false});window.__admin=${admin};localStorage.removeItem('__competitionSeeded');` +
  competitionFixture(locale).replace("rpc:async(name,args)=>{", 'rpc:async(name,args)=>{' + extra) +
  // A guest: no session, nothing kept of an account.
  (guest
    ? `;localStorage.removeItem('lumenCloudOwnerId');{const make=window.supabase.createClient;window.supabase.createClient=(...a)=>{const c=make(...a);c.auth.getSession=async()=>({data:{session:null}});c.auth.getUser=async()=>({data:{user:null}});return c}}`
    : '');
async function wait(expression, what = expression) {
  for (let i = 0; i < 160; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + what + ' ' + JSON.stringify(errors));
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent??''`);
const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
async function open({ width = 390, height = 844, locale = 'fr', admin = true, guest = false, keep = '' } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: source(locale, admin, guest) + keep });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await wait("!!document.querySelector('#v2Nav')&&!document.getElementById('administrationEntry').hidden===" + admin, 'rights read');
  if (!guest) {
    // Opening Mon espace asks for the voyage at once.
    await click('#mobileAccount');
    await wait("!!document.querySelector('#voyagerCard .voyager-avatar')", 'page ready');
    await click('#mobileAccount');
  }
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
async function shot(name) {
  if (!SHOTS) return;
  await sleep(350);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(SHOTS + '/nav-' + name + '.png', Buffer.from(data, 'base64'));
}
const nav = (tab) => click(`#v2Nav [data-v2-tab="${tab}"]`);
const tab = (name) => click(`#v2Competition [data-competition-tab="${name}"]`);
const labels = () => evaluate("[...document.querySelectorAll('#v2Nav [data-game-text]')].map(n=>n.textContent)");
// Nothing wider than the screen; every visible button named and large enough for a finger.
const layout = (root) => evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(root)}),w=innerWidth,shown=[...r.querySelectorAll('button:not(.player-link)')].filter(b=>b.getClientRects().length);
  return {page:document.documentElement.scrollWidth<=w,wide:[...r.querySelectorAll('*')].filter(n=>{const b=n.getBoundingClientRect();return b.width&&(b.right>w+1||b.left<-1)}).length,
   small:shown.filter(b=>b.getBoundingClientRect().height<29.5).map(b=>b.textContent),unnamed:shown.filter(b=>!(b.textContent.trim()||b.getAttribute('aria-label'))).length,raw:/(nav|voyager|v2)\\.[a-z]/i.test(r.textContent)}})()`);
const fine = { page: true, wide: 0, small: [], unnamed: 0, raw: false };
const results = [];

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });

  // Every account has it, without any right or switch.
  await open({ admin: false });
  assert.deepEqual(await labels(), ['Jouer', 'Mon ciel', 'Compétition', 'Amis']);
  assert.equal(await evaluate("document.querySelectorAll('#v2Nav .v2-nav-icon svg').length"), 2);
  assert.equal(await has('#adminPreviewNavigation'), false);
  results.push('everyone');

  // A guest: the account invitation, from the tab and from the banner; never an error.
  await open({ admin: false, guest: true });
  assert.deepEqual(await labels(), ['Jouer', 'Mon ciel', 'Compétition', 'Amis']);
  await nav('rankings');
  await wait("!!document.querySelector('[data-competition-guest]')", 'the invitation');
  await shot('guest-day-390');
  await nav('social');
  assert.deepEqual(await evaluate("[document.getElementById('friendsAccountRequired').hidden,document.getElementById('friendsBody').hidden]"), [false, true]);
  await shot('guest-friends-390');
  assert.deepEqual(await layout('#socialHub'), fine, 'guest friends');
  await nav('sky');
  await wait("!!document.querySelector('.v2-sky-daily')", 'banner');
  await shot('guest-sky-390');
  await click('.v2-sky-daily');
  await wait("!!document.querySelector('[data-competition-guest]')", 'the invitation from the banner');
  results.push('guest');

  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
    await open({ width, height });
    await nav('sky');
    await wait("!!document.querySelector('.v2-sky-daily')", 'banner');
    await shot('sky-' + width);
    assert.equal(await text('.v2-sky-daily'), '✦Défi du jour disponibleUne nouvelle grille t’attend !Jouer ›');
    assert.deepEqual(await layout('.v2-sky'), { ...fine, small: (await layout('.v2-sky')).small }, 'sky ' + width);
    await nav('rankings');
    await wait("!!document.querySelector('[data-competition-play]')", 'the challenge first');
    await wait("document.querySelectorAll('#v2Competition .lumen-step').length===3");
    await shot('day-' + width);
    assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-competition-tab]')].map(n=>n.textContent)"), ['Défi du jour', 'Duels2', 'Classements']);
    assert.equal(await evaluate("(()=>{const b=document.querySelector('[data-competition-play]').getBoundingClientRect(),n=document.getElementById('v2Nav').getBoundingClientRect();return b.bottom<=n.top})()"), true, 'play without scrolling ' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'day ' + width);
    assert.equal(await text('.v2-duels-row'), '2 duels t’attendent›');
    await tab('duels');
    await wait("document.querySelectorAll('.v2-duels-list .history-primary').length===2", 'two duels to play');
    await shot('duels-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'duels ' + width);
    await click('[data-duels="sent"]');
    assert.equal(await text('.v2-duels-list'), 'Aucun duel ici pour le moment.');
    await tab('rankings');
    await wait("document.querySelectorAll('#v2Competition .lumen-rank-row').length>0");
    await shot('week-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'week ' + width);
    for (const scope of ['month', 'career']) {
      await tab(scope);
      await wait("/XP/.test(document.querySelector('#v2Competition .voyager-career .lumen-rank-value')?.textContent??'')", scope);
      await wait("document.querySelectorAll('#v2Competition .voyager-career .voyager-avatar').length>10", 'avatars');
      await shot(scope + '-' + width);
      assert.deepEqual(await layout('#v2Competition'), fine, scope + ' ' + width);
      assert.match(await text('#v2Competition .lumen-my-position'), /15/, 'my place');
    }
    assert.equal(await has('#voyagerCareer'), false, 'no second way in');
    // XP of the month: back to the first month, and forward again.
    const months = () => evaluate("[...document.querySelectorAll('.voyager-months .v2-period>*')].map(n=>n.tagName==='BUTTON'?n.disabled:n.textContent)");
    const myXp = (xp) => wait(`document.querySelector('#v2Competition .voyager-months .lumen-my-position')?.textContent.includes('${xp}')`, 'XP ' + xp);
    await tab('month');
    await myXp(220);
    assert.deepEqual(await months(), [false, 'novembre 2026', true], 'nothing after this month');
    await click('.voyager-months .v2-sky-step');
    await myXp(420);
    assert.deepEqual(await months(), [true, 'octobre 2026', false], 'nothing before the first month');
    assert.equal(await evaluate('window.__months.at(-1)'), '2026-10-01');
    await shot('past-month-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'past month ' + width);
    await click('.voyager-months .v2-sky-step:last-child');
    await myXp(220);
    assert.equal(await evaluate('window.__months.at(-1)'), null, 'this month is read as before');
    await nav('social');
    await wait("document.querySelectorAll('#socialHub .friend-challenge-button').length===2", 'friends');
    await wait("document.querySelectorAll('#socialHub .friend-row .voyager-avatar').length===3", 'their avatars');
    await shot('friends-' + width);
    assert.deepEqual(await layout('#socialHub'), fine, 'friends ' + width);
  }
  results.push('layout');

  // #1610: at the end of each screen, the last line is above the bar: long lists, two-line labels, safe area.
  const crowd = "window.__friends=18;";
  const bottom = (selector) => evaluate(`(()=>{const layer=document.querySelector(${JSON.stringify(selector)}),bar=document.getElementById('v2Nav').getBoundingClientRect().top;
    for(const n of [layer,...layer.querySelectorAll('*')])if(n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY))n.scrollTop=1e6;
    return bar-Math.max(...[...layer.querySelectorAll('button,li,p')].filter(n=>n.checkVisibility()).map(n=>n.getBoundingClientRect().bottom))})()`);
  for (const [width, height, locale, inset] of [[390, 844, 'fr', 0], [390, 844, 'fr', 34], [320, 568, 'de', 0], [844, 390, 'fr', 0]]) {
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } });
    await open({ width, height, locale, keep: crowd });
    const at = `${width} ${locale} ${inset}`;
    await nav('social');
    await wait("document.querySelectorAll('#friendsList .friend-row').length===18", 'a long list');
    await shot('bottom-friends-' + at.replaceAll(' ', '-'));
    assert.ok((await bottom('#socialHub')) >= 8, 'friends ' + at);
    await nav('rankings');
    await wait("!!document.querySelector('#v2Competition .lumen-rank-row')");
    assert.ok((await bottom('#v2Competition')) >= 8, 'day ' + at);
    await tab('rankings');
    await tab('sky');
    await wait("!!document.querySelector('[data-sky-rank]')");
    assert.ok((await bottom('#v2Competition')) >= 8, 'rankings ' + at);
    await nav('sky');
    await wait("!!document.querySelector('.v2-sky-daily')");
    assert.ok((await bottom('#v2Sky')) >= 8, 'sky ' + at);
  }
  await send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
  results.push('bottom');

  // #1617: « Mon ciel » in the rankings: the chapter, its adventures, then one of them.
  const rank = (id) => text(`#v2Competition [data-sky-rank="${id}"]`);
  for (const [width, height, locale] of [[390, 844, 'fr'], [320, 568, 'fr'], [1440, 900, 'fr'], [320, 568, 'de'], [320, 568, 'pt']]) {
    await open({ width, height, locale });
    await nav('rankings');
    await tab('rankings');
    if (locale === 'fr') assert.deepEqual(await evaluate("[...document.querySelectorAll('.is-rankings [data-competition-tab]')].map(n=>n.textContent)"), ['Semaine(défis)', 'Mois(XP)', 'Carrière(XP)', 'Mon ciel']);
    assert.equal(await evaluate('window.__places?.length??0'), 0, 'nothing read before the tab');
    await tab('sky');
    await wait("document.querySelector('[data-sky-rank=\"base-real-sky\"] [data-place]')?.dataset.place==='2'", 'my places');
    await shot('ciel-' + locale + '-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'sky ' + locale + width);
    assert.equal(await evaluate("[...document.querySelectorAll('#v2Competition .v2-ranking-tabs button')].every(b=>b.scrollWidth<=b.clientWidth+1)"), true, 'tabs fit ' + locale + width);
    await click('[data-sky-rank="base-real-sky"]');
    await wait("document.querySelectorAll('#v2Competition .lumen-step').length===3", 'the adventure');
    await shot('ciel-aventure-' + locale + '-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'sky adventure ' + locale + width);
    await click('[data-sky-part="constellations"]');
    await wait("document.querySelector('[data-sky-rank=\"real-01\"] [data-place]')?.dataset.place==='1'", 'constellations');
    await shot('ciel-constellations-' + locale + '-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'sky constellations ' + locale + width);
    assert.equal(await evaluate('window.__places.length'), 1, 'one grouped read');
  }
  await open();
  await nav('rankings');
  await tab('rankings');
  await tab('sky');
  await wait("!!document.querySelector('[data-sky-rank] [data-place]')", 'my places');
  assert.match(await text('.v2-sky-rank-chapter'), /Tout le chapitre4e sur 30 joueurs/);
  assert.match(await rank('base-real-sky'), /^2ePremières lueurssur 30/);
  assert.equal(await evaluate("document.querySelectorAll('[data-sky-rank]').length"), 9);
  assert.equal(await evaluate("[...document.querySelectorAll('[data-sky-rank][data-locked]')].every(n=>n.tagName==='DIV'&&/Verrouillée/.test(n.textContent))"), true, 'a locked adventure is said, not opened');
  // A constellation and the chapter open the ranking known from Mon ciel; closing comes back here.
  await click('.v2-sky-rank-chapter');
  await wait("!document.getElementById('groupRankingModal').hidden&&/QA 1/.test(document.getElementById('groupRankingModal').textContent)", 'the chapter');
  assert.deepEqual(await evaluate("document.elementFromPoint(innerWidth/2,innerHeight/2).closest('#groupRankingModal')?.id??null"), 'groupRankingModal', 'above the tab');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait("document.getElementById('groupRankingModal').hidden", 'closed');
  await click('[data-sky-rank="base-real-sky"]');
  await wait("document.querySelector('#v2HeaderContext .v2-competition-back')?.textContent==='‹ Mon ciel'", 'the way back');
  assert.equal(await has('#v2Competition [data-competition-tab]'), false, 'one level at a time');
  await click('[data-sky-part="constellations"]');
  await click('[data-sky-rank="real-02"]');
  await wait("!document.getElementById('groupRankingModal').hidden", 'a constellation');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait("document.getElementById('groupRankingModal').hidden", 'closed');
  await click('#v2HeaderContext .v2-competition-back');
  await wait("document.querySelector('[data-competition-tab=\"sky\"]')?.getAttribute('aria-pressed')==='true'", 'the list again');
  // Without the places, every ranking still opens.
  await open({ keep: 'window.__placesFail=true;' });
  await nav('rankings');
  await tab('rankings');
  await tab('sky');
  await wait("/Découvrir le classement/.test(document.querySelector('.v2-sky-rank-chapter')?.textContent)", 'no places');
  await click('[data-sky-rank="base-real-sky"]');
  await wait("document.querySelectorAll('#v2Competition .lumen-step').length===3", 'the ranking opens');
  results.push('sky');

  await open();
  // « Défier » goes to the grid and the time; nothing is sent before the last button.
  await nav('social');
  await wait("document.querySelectorAll('.friend-challenge-button').length===2");
  assert.equal(await evaluate("document.querySelector('#friendsList .friend-row').dataset.nickname"), 'Sirius', 'invitations first');
  await click('.friend-challenge-button');
  await wait("!!document.querySelector('#playerCard .player-card-send')", 'the grid and the time');
  assert.equal(await evaluate('window.__acts?.length??0'), 0);
  await click('#playerCard .player-card-send');
  await wait('window.__acts?.length===1');
  assert.equal(await evaluate('window.__acts[0].p_action'), 'challenge');
  await click('#playerCard .player-card-close');
  // « + Défier » of the duels leads to the friends.
  await nav('rankings');
  await tab('duels');
  await click('.v2-duels-new');
  assert.equal(await evaluate("document.getElementById('socialHub').hidden"), false);
  // The bell still opens the notifications, alone.
  await click('#v2Bell');
  assert.deepEqual(await evaluate("[document.getElementById('socialNotificationsView').hidden,document.getElementById('friendsBody').getClientRects().length]"), [false, 0]);
  results.push('friends');

  // Mon espace: straight to my career, over any tab; the browser's Back follows the tabs.
  await nav('sky');
  await nav('rankings');
  await evaluate('history.back()');
  await wait("!document.getElementById('mapModal').hidden&&document.getElementById('v2Competition').hidden", 'Back to Mon ciel');
  await click('#mobileAccount');
  await shot('space-390');
  await click('#voyagerCard [data-voyager-do="career"]');
  await wait("document.querySelector('[data-competition-tab=\"career\"]')?.getAttribute('aria-pressed')==='true'", 'career');
  assert.equal(await evaluate("document.getElementById('mobileAuthPopover').hidden"), true);
  results.push('career');

  // One tap from Mon ciel to the grid of the day; coming back offers to go on; then the result.
  await nav('sky');
  await click('.v2-sky-daily');
  await wait("document.body.classList.contains('daily-mode')", 'the challenge');
  await shot('grid-390');
  results.push('daily');
  await open({ keep: "localStorage.setItem('lumenDailyStartedV1',JSON.stringify({day:'2026-11-28',owner:'" + OWNER + "'}));" });
  await nav('sky');
  await wait("document.querySelector('.v2-sky-daily')?.dataset.state==='started'", 'started');
  assert.match(await text('.v2-sky-daily'), /en cours.*Reprendre/);
  await open({ keep: "localStorage.setItem('lumenDailyDoneV1',JSON.stringify({day:'2026-11-28',owner:'" + OWNER + "'}));localStorage.setItem('__dailyRun',JSON.stringify({day:'2026-11-28',status:'completed',score:128}));" });
  await nav('sky');
  await wait("document.querySelector('.v2-sky-daily')?.dataset.state==='done'", 'done');
  await shot('sky-done-390');
  await click('.v2-sky-daily');
  await wait("document.querySelectorAll('#v2Competition .lumen-step').length===3");
  await shot('done-390');
  assert.match(await text('.v2-daily-personal.is-done'), /Défi du jour terminé !.*2:08.*20/);
  assert.equal(await has('[data-competition-play]'), false);
  // The week's ranking stays in sight once the challenge is played: under the result, above the days.
  await wait("document.querySelector('.v2-week-card [data-week-rank]')?.dataset.weekRank==='ranked'", 'my rank of the week');
  assert.equal(await evaluate("(()=>{const y=s=>document.querySelector('#v2Competition '+s).getBoundingClientRect();return y('.is-done').bottom<=y('.v2-week-card').top&&y('.v2-week-card').bottom<=y('.v2-date-days').top&&y('.v2-week-card').bottom<document.getElementById('v2Nav').getBoundingClientRect().top})()"), true);
  await click('.v2-week-card');
  await wait("document.querySelector('[data-competition-tab=\"week\"]')?.getAttribute('aria-pressed')==='true'", 'the week');
  // Another week, then « Défi du jour »: today again.
  await click('#v2Competition .v2-period button');
  await wait("!!document.querySelector('#v2Competition .v2-period')");
  await tab('day');
  await wait("!!document.querySelector('.v2-daily-personal.is-done')", 'today again');
  results.push('states');

  for (const locale of ['en', 'es', 'de', 'it', 'pt']) {
    await open({ width: 320, height: 568, locale });
    await nav('sky');
    await wait("!!document.querySelector('.v2-sky-daily')");
    await shot('sky-' + locale);
    await nav('rankings');
    await wait("!!document.querySelector('[data-competition-play]')");
    await shot('day-' + locale);
    assert.deepEqual(await layout('#v2Competition'), fine, locale + ' day');
    await tab('rankings');
    await tab('career');
    assert.deepEqual(await layout('#v2Nav'), fine, locale + ' bar');
  }
  results.push('languages');
  assert.deepEqual(errors, [], 'no error on the page');
  console.log('navigation-browser-tests passed: ' + results.join(', '));
} finally {
  await send('Emulation.clearDeviceMetricsOverride').catch(() => {});
}
process.exit(0);
