// #1081 PR 2 · Real page: the V2 Mon ciel overview under a LUMEN Lab grant and a stored
// V2 choice (fixture backend). Arrival in Mon ciel, one card per catalogue
// constellation, no scrolling at 360×640 and 390×844, the Badges view, a card opening
// the V1 detail and back, a locked adventure opening the shop, and V1 for everyone else.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OWNER = '00000000-0000-4000-8000-000001081002';
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const DAY = '2026-11-28';
const dailyQuest = canonicalQuestList().find((quest) => quest.gridRevision === 2);
const solved = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 1]));
const profile = (n) => ({
  solved: solved(n),
  historyBackup: solved(n),
  badges: {},
  stars: {},
  performances: {},
  noHint: {},
  canonicalQuestState: {},
  xp: 100,
  shards: 10,
  skyScore: 10,
  skyHistoryVersion: 4,
  walletRevision: 1,
  daily: { dates: {}, rewards: {} },
  challenges: {},
});
function fixture(grant, daily) {
  const p = profile(12);
  return `localStorage.clear();localStorage.setItem('lumen.locale','fr');localStorage.setItem('lumenPushChoice','off');
  localStorage.setItem('lumenUxVariantV1:'+${JSON.stringify(OWNER)},'v2');
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(p))});for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});
  ${daily === 'done' ? `localStorage.setItem('lumenDailyDoneV1', JSON.stringify({day:'${DAY}',owner:'${OWNER}'}));` : ''}
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}),
   getUser:async()=>({data:{user:{id:${JSON.stringify(OWNER)}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args)=>{if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_daily_today'&&${!!daily})return {data:{enabled:true,day:'${DAY}',quest_id:'${dailyQuest.id}',grid_revision:${dailyQuest.gridRevision},server_now:'${DAY}T12:00:00Z',closes_at:'${DAY}T23:00:00Z'}};
    if(name==='lumen_group_ranking'){
      const rows=Array.from({length:20},(_,i)=>({place:i+1,points:100-i,nickname:'QA '+(i+1),mine:i===19}));
      return {data:{scoringVersion:2,participating:true,participants:rows.length,questTotal:100,top:args.p_limit?[]:rows.slice(0,3),personal:args.p_limit?null:rows[19],rows:args.p_limit?rows.slice(args.p_offset,args.p_offset+args.p_limit):[],more:args.p_offset+args.p_limit<rows.length}};
    }
    if(name==='lumen_get_internal_capabilities')return {data:${grant ? "['ux_v2_preview']" : '[]'}};
    if(name==='lumen_ux_v2_access')return {data:${grant}};
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(p)}};if(name==='lumen_get_progress')return {data:Array.from({length:12},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};`;
}
async function open({ width, height, grant = true, daily = null }) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: width < 700,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(grant, daily),
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1200);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const state = () =>
  evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none'&&!el.closest('[hidden]');
    const sheet=document.querySelector('#mapModal .map-sheet'),sky=document.getElementById('v2Sky');
    const nav=document.getElementById('v2Nav');
    const bottom=Math.max(...[...(sky?.querySelectorAll('*')??[])].map(e=>e.getBoundingClientRect().bottom));
    return {ux:document.documentElement.dataset.ux??'v1',map:!document.getElementById('mapModal').hidden,
     sky:v(sky),v1:v(document.getElementById('sectorTabs')),detail:v(document.getElementById('mapDetail')),
     cards:sky?sky.querySelectorAll('.v2-card').length:0,mode:sky?.dataset.mode,rows:sky?sky.querySelectorAll('.v2-quest-row').length:0,
     fits:!!sheet&&sheet.scrollHeight<=sheet.clientHeight+1&&bottom<=(nav&&!nav.hidden?nav.getBoundingClientRect().top:innerHeight)+1,
     states:[...(sky?.querySelectorAll('.v2-card')??[])].map(c=>c.dataset.state),
     percents:[...(sky?.querySelectorAll('.v2-card-percent')??[])].map(c=>c.textContent),
     notice:!document.getElementById('adventureNotice')?.hidden}})()`);

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  // #1098: exercise an eligible quest and its real hint handler in the V2 layout.
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Sky .v2-sky-resume').click()`);
  await sleep(250);
  await evaluate(`(()=>{
    const go=()=>{if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()};
    go();
    lumenDiagnostics.setupQuest(13);
    go();
    document.querySelector('#board .cell').click();
  })()`);
  await evaluate(`document.getElementById('hint').click()`);
  await sleep(300);
  const clue = await evaluate(`(()=>{
    const hint=document.getElementById('hintCard'),commands=document.querySelector('.actions'),nav=document.getElementById('v2Nav');
    const copy=document.getElementById('hintCopy');
    return {copy:hint.hidden?'':copy.textContent.trim(),color:getComputedStyle(copy).color,
     after:hint.getBoundingClientRect().top>=commands.getBoundingClientRect().bottom-1,
     commands:getComputedStyle(commands).visibility,blocked:commands.inert,
     fits:hint.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top+1&&document.documentElement.scrollHeight<=innerHeight+1,
     time:document.getElementById('time').textContent.trim()};
  })()`);
  // #1101: the quest title is complete (wraps, never clipped) and the Rapidité bar has its
  // own band: it overlaps neither « n × n · Difficulté », the clock digits nor the guardians.
  const header =
    await evaluate(`(()=>{const c=document.getElementById('speedCountdown');c.hidden=false;
    const box=id=>document.getElementById(id).getBoundingClientRect();const q=document.querySelector('.v2-play-quest');
    const over=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
    const bar=box('speedCountdown'),out={wraps:getComputedStyle(q).whiteSpace!=='nowrap'&&q.scrollWidth<=q.clientWidth+1,
      full:q.textContent.includes('(')&&!q.textContent.includes('…'),
      clear:!['difficulty','time','count'].some(id=>over(bar,box(id)))};c.hidden=true;return out})()`);
  assert.deepEqual(header, { wraps: true, full: true, clear: true }, 'V2 game header at 360 × 640');
  // #1101: without an active notification the bell is neutral.
  assert.equal(
    await evaluate(`document.getElementById('v2Bell').classList.contains('is-active')`),
    false,
    'neutral bell with no active notification',
  );
  assert.match(clue.copy, /^.+ · \+15 s$/, 'the live hint includes its penalty');
  assert.equal(clue.color, 'rgb(255, 223, 153)', 'the feedback retains the gold from E11');
  assert.equal(clue.after, true, 'the hint appears beneath the command row');
  assert.equal(clue.commands, 'visible', 'commands stay visible above the hint');
  assert.equal(clue.blocked, true, 'showing the controls does not enable new actions');
  assert.equal(clue.fits, true, 'the hint fits above the bottom bar at 360 × 640');
  assert.match(clue.time, /0:1[56]/, 'the existing hint penalty is reflected in the clock');
  await evaluate(`document.getElementById('hintClose').click()`);
  assert.equal(
    await evaluate(
      `document.getElementById('hintCard').hidden&&document.activeElement.id==='hint'`,
    ),
    true,
    'dismissing the hint returns focus to Indice',
  );
  results.push({ hintBelowCommands: true });
  // #1082: primary tab changes create history entries within the same document.
  await open({ width: 390, height: 844 });
  const selectTab = (tab) =>
    evaluate(`document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click()`);
  const selectedTab = () =>
    evaluate(`document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab`);
  const origin = await evaluate('performance.timeOrigin');
  await selectTab('rankings');
  await sleep(150);
  await selectTab('sky');
  await sleep(250);
  assert.equal(await selectedTab(), 'sky');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Retour opens the previous tab');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'sky', 'Retour reaches the original Mon ciel');
  await evaluate('history.forward()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Forward restores the next tab');
  assert.equal(await evaluate('performance.timeOrigin'), origin, 'navigation stays in the app');
  results.push({ browserBack: true });
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    await open({ width, height });
    let s = await state();
    assert.equal(s.ux, 'v2', 'the grant and the stored choice render V2');
    assert.equal(s.map, true, 'D6: V2 arrives in Mon ciel');
    assert.equal(s.sky && !s.v1 && !s.detail, true, 'the V2 overview replaces the V1 pages');
    const expected = await evaluate(
      `document.getElementById('v2Sky').querySelectorAll('[data-constellation-id]').length`,
    );
    assert(s.cards >= 1 && s.cards === expected, 'one card per catalogue constellation');
    assert.equal(s.fits, true, 'D30: Mon ciel fits ' + width + 'x' + height + ' without scrolling');
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('.v2-card-name')].every(e=>getComputedStyle(e).whiteSpace!=='nowrap'&&e.scrollWidth<=e.clientWidth+1)`,
      ),
      true,
      'long constellation names can wrap without clipping',
    );
    assert(
      s.percents.every((p) => /^\d{1,3} %$/.test(p)),
      'every card shows its percentage: ' + s.percents,
    );
    assert(s.states.includes('active') || s.states.includes('complete'), 'progress is reflected');
    await evaluate(`document.querySelector('#v2Sky .v2-sky-badges').click()`);
    await sleep(100);
    assert.equal(
      await evaluate(`document.querySelectorAll('#v2Sky .v2-card-badges').length`),
      s.cards,
      'D1: the Badges view adds the four counters per card',
    );
    assert.equal((await state()).fits, true, 'the Badges view also fits ' + width + 'x' + height);
    await evaluate(`document.querySelector('#v2Sky .v2-sky-badges').click()`);
    await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
    await sleep(200);
    s = await state();
    assert.equal(s.mode, 'detail', 'a card opens the V2 constellation detail');
    assert.equal(s.sky && !s.detail && !s.v1, true, 'the V1 detail stays hidden behind the V2 one');
    assert(s.rows >= 1 && s.rows <= 10, 'one row per quest: ' + s.rows);
    assert.equal(
      s.fits,
      true,
      'D30: the detail fits ' + width + 'x' + height + ' without scrolling',
    );
    // D9: a locked row reveals its prerequisite.
    const reason =
      await evaluate(`(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');if(!row)return 'none';row.click();
      const again=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');const r=document.getElementById(again.getAttribute('aria-controls'));return r&&!r.hidden&&r.textContent.trim().length>0})()`);
    assert.notEqual(reason, false, 'a locked quest explains its prerequisite');
    // #1101: rows are numbered 1–10 within the constellation, without prefix; every quest
    // is listed (no « À compléter » on this screen) and the fact sheet keeps its full name.
    const rows = await evaluate(
      `JSON.stringify({numbers:[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>e.textContent),
        filter:!!document.querySelector('#v2Sky .v2-detail-filter'),fact:document.querySelector('#v2Sky .v2-detail-fact')?.textContent.trim()??null,
        ranks:[...document.querySelectorAll('#v2Sky .v2-quest-rank')].map(e=>e.textContent)})`,
    ).then(JSON.parse);
    assert.deepEqual(
      rows.numbers,
      rows.numbers.map((_, i) => String(i + 1)),
      'quests numbered from 1 without prefix',
    );
    assert.equal(rows.filter, false, '« À compléter » is not offered on the V2 detail');
    assert.equal(rows.numbers.length, s.rows, 'every quest is listed');
    if (rows.fact !== null) assert.match(rows.fact, /Fiche astronomique$/);
    assert(
      rows.ranks.every((rank) => rank === ''),
      'no invented place without a server answer',
    );
    await evaluate(`document.querySelector('#v2Sky .v2-detail-back').click()`);
    await sleep(150);
    s = await state();
    assert.equal(s.mode === 'overview' && s.sky, true, 'back returns to the V2 overview');
    results.push({ width, height, cards: s.cards, fits: true });
  }
  // D18: stepping to a locked adventure opens its offer, the page stays.
  let locked = false;
  for (let i = 0; i < 12 && !locked; i++) {
    const moved = await evaluate(
      `(()=>{const next=document.querySelector('#v2Sky [data-v2-step="1"]');if(!next||next.disabled)return false;next.click();return true})()`,
    );
    if (!moved) break;
    await sleep(150);
    locked = (await state()).notice;
  }
  assert.equal(locked, true, 'a locked adventure opens the shop');
  results.push({ lockedAdventureShop: true });
  // A quest row acts through the V1 card (same access guards and holds): a solved,
  // replayable quest leaves Mon ciel for its review or replay.
  await open({ width: 390, height: 844 });
  await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
  await sleep(150);
  assert.equal(
    await evaluate(
      `(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]');if(!row)return false;row.click();return true})()`,
    ),
    true,
    'a solved quest row exists',
  );
  await sleep(400);
  assert.equal(
    await evaluate(
      `document.getElementById('mapModal').hidden||!document.getElementById('skyReveal').hidden`,
    ),
    true,
    'a quest row leaves Mon ciel for the quest',
  );
  results.push({ questRowActs: true });
  // D21/D22: the Classements tab opens the production adventure ranking with the V2 bar.
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  await sleep(300);
  const ranking =
    await evaluate(`(()=>{const m=document.getElementById('groupRankingModal'),bar=m.querySelector('.v2-ranking-bar');
    return {open:!m.hidden,bar:!!bar&&getComputedStyle(bar).display!=='none',tab:document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab,
     friends:bar?.querySelectorAll('.is-scope button')[1]?.disabled===false,nav:!document.getElementById('v2Nav').hidden}})()`);
  assert.deepEqual(ranking, { open: true, bar: true, tab: 'rankings', friends: true, nav: true });
  assert.deepEqual(
    await evaluate(
      `[...document.querySelectorAll('#groupRankingBody .lumen-rank-row')].map(row=>Number(row.dataset.place))`,
    ),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    'Classements opens the first page below the podium without a second gesture',
  );
  await evaluate(`document.querySelectorAll('.v2-ranking-bar .is-scope button')[1].click()`);
  await sleep(150);
  assert.equal(
    await evaluate(
      `document.querySelectorAll('.v2-ranking-bar .is-scope button')[1].getAttribute('aria-pressed')`,
    ),
    'true',
    'D21: « Mes amis » selects the friends board',
  );
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(
      `document.getElementById('groupRankingModal').hidden&&!document.getElementById('mapModal').hidden`,
    ),
    true,
    'another tab closes the ranking',
  );
  results.push({ rankings: true });
  // D12/D44: « Reprendre » shows the V2 game screen (header, quest line, labelled status, bar).
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Sky .v2-sky-resume').click()`);
  await sleep(300);
  await evaluate(
    `(()=>{const go=document.getElementById('questGo');if(go&&!document.getElementById('questStart').hidden)go.click()})()`,
  );
  await evaluate(`document.querySelector('#board .cell')?.click()`);
  await sleep(300);
  const play =
    await evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none';const head=document.getElementById('v2PlayHead');
    return {head:v(head),v1Head:v(document.querySelector('.game-core>.head')),journey:v(document.querySelector('.game-core>.journey')),
     nav:!document.getElementById('v2Nav').hidden,labels:document.querySelectorAll('.game-core .status [data-v2-label]').length,
     pause:v(head?.querySelector('.v2-play-pause'))&&!head.querySelector('.v2-play-pause').hidden,
     mastery:document.querySelector('.actions')?.nextElementSibling?.id,
     fits:document.documentElement.scrollHeight<=innerHeight+1}})()`);
  assert.deepEqual(play, {
    head: true,
    v1Head: true,
    journey: false,
    nav: true,
    labels: 2,
    pause: true,
    mastery: 'rewardLive',
    fits: true,
  });
  await evaluate(`document.querySelector('#v2PlayHead .v2-play-pause').click()`);
  await sleep(150);
  assert.equal(
    await evaluate(`!document.getElementById('attemptMask').hidden`),
    true,
    'Pause in the V2 header pauses the attempt',
  );
  // D44: the bar stays on the board; Mon ciel is one tab away.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(`!document.getElementById('mapModal').hidden`),
    true,
    'the Mon ciel tab leaves the grid',
  );
  assert.equal(
    await evaluate(
      `getComputedStyle(document.getElementById('mobileAccount')).display!=='none'&&document.getElementById('mobileAccount').getBoundingClientRect().top<60`,
    ),
    true,
    'Mon espace stays reachable above Mon ciel',
  );
  const boardBeforeBack = await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
  await evaluate('history.back()');
  await sleep(250);
  assert.equal(await selectedTab(), 'play', 'Retour reopens the paused board');
  assert.equal(
    await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)'),
    boardBeforeBack,
    'Retour preserves the marked cells',
  );
  results.push({ game: true });
  // D45: swipes act like the arrows (constellation in the detail, adventure on the overview).
  await open({ width: 390, height: 844 });
  const swipe = (x0, x1) =>
    evaluate(`(()=>{const el=document.getElementById('v2Sky'),r=el.getBoundingClientRect(),y=r.top+r.height/2;
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:${x0},clientY:y,pointerId:7}));
      el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:${x1},clientY:y+5,pointerId:7}))})()`);
  await evaluate(`document.querySelector('#v2Sky .v2-card[aria-disabled="false"]').click()`);
  await sleep(150);
  const page = () =>
    evaluate(`document.querySelector('#v2Sky .v2-detail-bottom .v2-sky-page')?.textContent`);
  const before = await page();
  await swipe(320, 80);
  await sleep(150);
  assert.notEqual(await page(), before, 'a left swipe shows the next constellation');
  await swipe(80, 320);
  await sleep(150);
  assert.equal(await page(), before, 'a right swipe comes back');
  await sleep(450); // past the click that ends a swipe
  await evaluate(`document.querySelector('#v2Sky .v2-detail-back').click()`);
  await sleep(150);
  let shop = false;
  for (let i = 0; i < 12 && !shop; i++) {
    await swipe(320, 80);
    await sleep(150);
    shop = await evaluate(`!document.getElementById('adventureNotice').hidden`);
  }
  assert.equal(shop, true, 'swiping across adventures reaches the locked one and its shop');
  results.push({ swipe: true });
  // #1083: the compact V2 card is the only visible entry, before and after playing.
  for (const daily of ['open', 'done']) {
    await open({ width: 360, height: 640, daily });
    assert.deepEqual(
      await evaluate(
        `({banner:getComputedStyle(document.getElementById('openDaily')).display!=='none',card:document.querySelector('.v2-daily-card')?.dataset.v2Daily})`,
      ),
      { banner: false, card: daily },
    );
    await evaluate(`document.querySelector('.v2-sky-badges').click()`);
    assert.equal(
      (await state()).fits,
      true,
      'Badges also fits when the daily challenge is ' + daily,
    );
    // #1101: one Défi entry; gold primary while unplayed, « Reprendre » stays secondary.
    assert.deepEqual(
      await evaluate(`({cards:document.querySelectorAll('#v2Sky .v2-daily-card').length,
        first:document.querySelector('#v2Sky .v2-sky-actions').classList.contains('is-daily-first'),
        resume:!!document.querySelector('#v2Sky .v2-sky-resume')})`),
      { cards: 1, first: daily === 'open', resume: true },
      'Défi emphasis when ' + daily,
    );
    if (daily === 'open') {
      await evaluate(`document.querySelector('.v2-daily-card').click()`);
      await sleep(400);
      assert.equal(await evaluate(`!document.getElementById('dailyIntro').hidden`), true);
    }
  }
  // #1094: tapping the backdrop of a listed dialog closes it; inside never does.
  const dismiss =
    await evaluate(`(()=>{const m=document.getElementById('friendsModal');m.hidden=false;
    const card=m.firstElementChild;const tap=el=>{el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));el.dispatchEvent(new MouseEvent('click',{bubbles:true}))};
    tap(card);const inside=m.hidden;tap(m);return {inside,outside:m.hidden}})()`);
  assert.deepEqual(dismiss, { inside: false, outside: true });
  results.push({ compactDailyEntry: true, outsideTap: true });
  // Without the grant the same stored choice stays inert.
  await open({ width: 390, height: 844, grant: false, daily: 'open' });
  const v1 = await state();
  assert.equal(v1.ux, 'v1');
  assert.equal(v1.sky, false);
  assert.equal(
    await evaluate(
      `!document.getElementById('openDaily').hidden&&getComputedStyle(document.getElementById('openDaily')).display!=='none'`,
    ),
    true,
    'V1 shows its established daily entry',
  );
  assert.equal(
    await evaluate(
      `!!(document.getElementById('hintCard').compareDocumentPosition(document.querySelector('.actions'))&Node.DOCUMENT_POSITION_FOLLOWING)`,
    ),
    true,
    'V1 retains the original hint placement',
  );
  results.push({ withoutGrant: 'v1' });
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
