// #1585 « Voyageur céleste » on the real page with a synthetic server: nothing for an account
// that is not eligible, the screens for the pilot, no write before « Enregistrer », names and
// ranks untouched, the new grade on the result screen, offline, closing, six languages, phones.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dailyQuest as DAILY } from './v2-browser-fixture.mjs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.LUMEN_VOYAGER_CAPTURES;
const OWNER = '00000000-0000-4000-8000-000000158591';
const solved = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 1]));
const profile = {
  solved, historyBackup: solved, badges: {}, stars: {}, performances: {}, noHint: {}, canonicalQuestState: {}, xp: 130, shards: 10, skyScore: 10,
  skyHistoryVersion: 4, walletRevision: 1, daily: { dates: {}, rewards: {} }, challenges: {},
};
const at = '2026-12-30T10:00:00Z';
const voyage = {
  v: 1, active: true, xp: 130,
  metrics: { quests: 6, masteredQuests: 2, constellations: 1, adventures: 0, masteredAdventures: 0, masteredChapters: 0, podiums: 2, firstPlaces: 0, duelWins: 2, duelsLaunched: 1, dailyStreak: 7, referrals: 0 },
  streak: { current: 4 },
  steps: ['scout-1', 'scout-2', 'scout-3', 'guardian-1', 'guardian-2', 'first_light-1', 'podium-1', 'duelist-1', 'challenger-1', 'daily_watch-1', 'explorer-1'].map((id) => ({ id, at })),
  career: true, fresh: [], look: { guardian: 'fox', frame: 'celestial', halo: 'none', title: null },
};
const fixture = (locale, mode, keep, look) => `
  if(!${keep})localStorage.clear();localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(profile))});localStorage.setItem('lumenCloudOwnerId','${OWNER}');
  for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  Object.defineProperty(navigator,'webdriver',{get:()=>false});
  window.voyage=${JSON.stringify(look ? { ...voyage, look } : voyage)};window.voyageMode=${JSON.stringify(mode)};window.calls=[];
  const closed={v:1,active:false};
  const client=()=>({auth:{getSession:async()=>({data:{session:{user:{id:'${OWNER}'}}}}),getUser:async()=>({data:{user:{id:'${OWNER}'}}}),
    signInAnonymously:async()=>({data:{},error:{message:'off'}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args)=>{if(name.includes('voyager'))window.calls.push({name,args});
    if(name==='lumen_voyager'){if(window.voyageMode==='absent')return {error:{code:'PGRST202',message:'none'},status:404};
     if(window.voyageMode!=='pilot')return {data:closed};const answer=structuredClone(window.voyage);window.voyage.fresh=[];window.voyage.equipped={};return {data:answer}}
    if(name==='lumen_voyager_equip'){if(window.equipFails)return {error:{code:'XX000',message:'down'}};
     window.voyage.look={guardian:args.p_guardian,frame:args.p_frame,halo:args.p_halo,title:args.p_title};return {data:window.voyage.look}}
    if(name==='lumen_voyager_looks')return {data:args.p_nicknames.includes('alice')?[{nickname:'Alice',guardian:'owl',frame:'podium',halo:'soft',grade:'astronomer-1',title:null},...args.p_nicknames.filter(n=>/élios/.test(n)).map(nickname=>({nickname,guardian:'fox',frame:'silver',halo:'none',grade:'constellation_master-3',title:'daily_watch-3'}))]:[]};
    if(name==='lumen_voyager_career'){if(window.careerFails)return {error:{code:'XX000',message:'down'}};
     const month=args.p_scope==='month',names=['Alice','Nova','Orion','Élios au très long pseudo','Alba','Sélène','Nébula','Lyra','Vega','Mira','Deneb','Altaïr','Rigel','Pilote <b>','Atria','Gemma'];
     const all=(month?names.slice(0,2):names).map((nickname,i)=>({position:i+1,place:i===5?5:i+1,nickname,xp:(month?400:31850)-(i===5?4:i)*110,mine:!month&&i===13}));
     return {data:{scoringVersion:2,scope:args.p_scope,since:'2026-10-18T18:21:41Z',from:month?'2026-12-31T23:00:00Z':null,participants:all.length,top:all.slice(0,3),rows:all.slice(args.p_offset,args.p_offset+args.p_limit),personal:month?null:all[13],more:all.length>args.p_offset+args.p_limit}}}
    if(name==='lumen_daily_today'){const now=new Date().toISOString();return {data:{enabled:true,day:now.slice(0,10),quest_id:'${DAILY.id}',grid_revision:${DAILY.gridRevision ?? 0},server_now:now,closes_at:now.slice(0,10)+'T23:00:00Z'}}}
    if(name==='lumen_daily_week'){const day=new Date().toISOString().slice(0,10),base=new Date((args?.p_day||day)+'T12:00:00Z'),mon=new Date(+base-((base.getUTCDay()+6)%7)*864e5);
     return {data:{monday:mon.toISOString().slice(0,10),days:Array.from({length:7},(_,i)=>({day:new Date(+mon+i*864e5).toISOString().slice(0,10),state:'future'})),scoring:'chrono',closed:false,premium:false,required:3,completed:0,server_now:new Date().toISOString()}}}
    if(name==='lumen_voyager_invite')return {data:'abcdef012345'};
    if(name==='lumen_get_profile')return {data:[{nickname:'Pilote <b>'}]};
    if(name==='lumen_ranking_account')return {data:{nickname:'Pilote <b>',nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_get_commerce_config')return {data:{}};if(name==='lumen_get_commerce_state')return {data:{premium:{active:false}}};
    if(name==='lumen_get_internal_capabilities')return {data:[]};if(name==='lumen_ux_v2_public')return {data:true};if(name==='lumen_ux_v2_access')return {data:true};
    if(name==='lumen_restore_profile')return {data:JSON.parse(localStorage.getItem('lumenProgressV1'))};if(name==='lumen_get_progress')return {data:Array.from({length:12},(_,i)=>({puzzle_id:i+1}))};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(/command_version$/.test(name))return {error:{code:'PGRST202'},status:404};return {data:[]}}});
  Object.defineProperty(window,'supabase',{configurable:true,get:()=>({createClient:client}),set:()=>{}});`;
async function wait(expression, what = expression) {
  for (let i = 0; i < 120; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + what + ' ' + JSON.stringify(errors));
}
async function open({ width = 390, height = 844, locale = 'fr', mode = 'pilot', keep = false, look = null } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: width < 700, deviceScaleFactor: 1 });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: fixture(locale, mode, keep, look) });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await wait("window.calls.some(c=>c.name==='lumen_voyager')", 'eligibility asked');
  await sleep(500);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const act = (what) => click(`#voyagerModal [data-voyager-do="${what}"]`);
const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
const textOf = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent??''`);
const count = (name) => evaluate(`window.calls.filter(c=>c.name===${JSON.stringify(name)}).length`);
const menu = () => click('#mobileAccount');
const results = [];
async function shot(name) {
  if (!SHOTS) return;
  await sleep(250);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(SHOTS + '/' + name + '.png', Buffer.from(data, 'base64'));
}
// Nothing wider than the screen, every button reachable by a finger and named.
const layout = (root) => evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(root)}),w=innerWidth;
  const shown=[...r.querySelectorAll('button')].filter(b=>b.getClientRects().length);
  return {page:document.documentElement.scrollWidth<=w,wide:[...r.querySelectorAll('*')].filter(n=>{const b=n.getBoundingClientRect();return b.width&&(b.right>w+1||b.left<-1)}).length,
   small:shown.filter(b=>!b.matches('.player-link')&&b.getBoundingClientRect().height<39.5).map(b=>b.textContent),unnamed:shown.filter(b=>!(b.textContent.trim()||b.getAttribute('aria-label'))).length,
   raw:/voyager\\.|\\{[a-z]+\\}|undefined|NaN/.test(r.textContent)}})()`);
const fine = { page: true, wide: 0, small: [], unnamed: 0, raw: false };

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });

  // Another account, and a server without the migration: no element, no file, no other call.
  for (const mode of ['off', 'absent']) {
    await open({ mode });
    await menu();
    await sleep(300);
    const state = await evaluate(`({nodes:document.querySelectorAll('[id^=voyager],[class*=voyager],[data-voyager]').length,
      files:performance.getEntriesByType('resource').filter(r=>/voyager-view|voyager-avatar|voyager\\.css/.test(r.name)).length,names:[...new Set(window.calls.map(c=>c.name))],reads:window.calls.length})`);
    assert.deepEqual(state, { nodes: 0, files: 0, names: ['lumen_voyager'], reads: 1 }, mode);
  }
  results.push('closed');

  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
    await open({ width, height });
    await wait("!!document.querySelector('#voyagerCard .voyager-avatar')", 'card');
    await menu();
    await shot('space-' + width);
    assert.deepEqual(await layout('#voyagerCard'), fine, 'card ' + width);
    await click('#voyagerCard [data-voyager-do=grades]');
    for (const what of ['grades', 'titles', 'title:duelist', 'avatar']) {
      if (what !== 'grades') {
        if (what === 'title:duelist') await act(what);
        else {
          await act('close');
          await menu();
          await click(`#voyagerCard [data-voyager-do="${what}"]`);
        }
      }
      await shot(what.replace(':', '-') + '-' + width);
      assert.deepEqual(await layout('#voyagerModal'), fine, what + ' ' + width);
    }
    await act('close');
  }
  results.push('layout');

  await open();
  await wait("!!document.querySelector('#voyagerCard')");
  await menu();
  assert.match(await textOf('#voyagerCard'), /Pilote <b>.*Gardien II.*130 XP.*Prochain niveau : Gardien III.*6 \/ 7 quêtes réussies.*4 jours · meilleure : 7/s);
  await click('#voyagerCard [data-voyager-do=grades]');
  assert.equal(await evaluate("document.getElementById('mobileAuthPopover').hidden&&document.activeElement.id==='voyagerTitle'"), true, 'focus enters');
  assert.match(await textOf('#voyagerModal [aria-current=step]'), /Gardien.*Actuel/);
  // #1586: only the XP owned is written; each family explains itself, one at a time.
  const xpSaid = async () => (await textOf('#voyagerModal .voyager-body')).match(/[\d\s]+XP/g).map((s) => s.trim());
  assert.deepEqual(await xpSaid(), ['130 XP']);
  const tips = () => evaluate("[...document.querySelectorAll('.voyager-tip:not([hidden])')].map(n=>n.textContent)");
  assert.deepEqual(await tips(), []);
  for (const [track, text] of [['scout', 'Réussis tes premières quêtes.'], ['guardian', 'Réussis 3, 5 puis 7 quêtes distinctes.'], ['watcher', 'Termine 1, 3 puis 5 constellations.'],
    ['astronomer', 'Termine 1, 2 puis 3 aventures.'], ['constellation_master', 'Maîtrise entièrement 1, 3 puis 5 aventures.'], ['sky_master', 'Maîtrise entièrement un chapitre par niveau.']]) {
    await act('tip:' + track);
    assert.deepEqual(await tips(), [text]);
    assert.equal(await evaluate(`(()=>{const b=document.getElementById('voyagerTip-${track}').getBoundingClientRect(),c=document.querySelector('.voyager-card').getBoundingClientRect();return b.top>=c.top&&b.bottom<=c.bottom+1})()`), true, track + ' explanation in view');
  }
  await shot('tip-390');
  await act('tip:sky_master');
  assert.deepEqual(await tips(), [], 'the same button closes it');
  await act('tip:watcher');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  assert.deepEqual([await tips(), await evaluate("document.getElementById('voyagerModal').hidden")], [[], false], 'Escape closes the explanation first');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  assert.equal(await evaluate("document.getElementById('voyagerModal').hidden&&document.activeElement.id==='mobileAccount'"), true, 'Escape gives the focus back');

  // Avatar: a locked item cannot be chosen, nothing is sent before saving, a failure keeps the last one.
  await menu();
  await click('#voyagerCard [data-voyager-do=avatar]');
  assert.match(await textOf('.voyager-owned'), /^11 \/ 40 débloqués$/);
  assert.equal(await evaluate("document.querySelectorAll('.voyager-items li').length"), 40, 'the whole collection is shown');
  await act('item:owl');
  assert.equal(await textOf('.voyager-wait'), 'Débloque le grade Astronome I');
  assert.equal(await evaluate("document.querySelector('[data-voyager-do=save]').disabled"), true, 'a locked item is tried on, never saved');
  await shot('locked-390');
  await act('item:glow');
  // Each tile shows its own item and nothing else; only the top shows the chosen look.
  for (const slot of ['halo', 'guardian', 'frame']) {
    await act('slot:' + slot);
    const shown = await evaluate(`({tiles:[...document.querySelectorAll('.voyager-items li')].map(li=>[...li.querySelectorAll('[data-art]')].map(n=>n.dataset.art.split(':')[0])).filter(a=>a.length).map(a=>a.join()),
      items:document.querySelectorAll('.voyager-items li').length,top:[...document.querySelectorAll('.voyager-preview .voyager-avatar:first-child [data-art]')].map(n=>n.dataset.art),all:document.querySelectorAll('#voyagerModal .voyager-avatar').length})`);
    assert.deepEqual([...new Set(shown.tiles)], [slot], slot + ' alone');
    assert(shown.top.includes('guardian:glow') && shown.top.includes('frame:celestial'), 'the combination, at the top');
    assert.equal(shown.all, shown.items + 2, 'no other avatar under the collection');
    await shot('alone-' + slot + '-390');
  }
  await act('item:podium');
  assert.equal(await has('.voyager-wait'), false);
  assert.equal(await count('lumen_voyager_equip'), 0, 'a preview is not sent');
  await evaluate('window.equipFails=true');
  await act('save');
  await wait("/n’a pas pu/.test(document.querySelector('.voyager-status').textContent)", 'failure said');
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenVoyagerV1')).data.look.guardian`), 'fox', 'last saved kept');
  await evaluate('window.equipFails=false');
  await act('save');
  await wait("/Enregistré/.test(document.querySelector('.voyager-status').textContent)", 'saved');
  assert.deepEqual(await evaluate('window.voyage.look'), { guardian: 'glow', frame: 'podium', halo: 'none', title: null });
  await act('close');
  await menu();
  await click('#voyagerCard [data-voyager-do=titles]');
  // #1587: the level held and what is counted; the next level only in the detail.
  const line = (track) => textOf(`[data-voyager-do="title:${track}"]`);
  assert.equal(await line('duelist'), 'Duelliste IGagne des duels contre de vrais joueurs.2 / 5 duels remportés');
  assert.equal(await line('star_master'), 'Maître des étoilesÀ débloquerMaîtrise des quêtes distinctes (badge Maîtrise obtenu).2 / 10 quêtes maîtrisées');
  assert.match(await line('explorer'), /sans exiger la maîtrise\.1 \/ 5 constellations terminées$/);
  assert.equal(await has('[data-voyager-do="title:ambassador"]'), false, 'invitations wait for the opening to all');
  await act('title:duelist');
  assert.match(await textOf('#voyagerModal'), /Prochain niveau : Duelliste II.*Afficher sous mon pseudo.*Visible sous ton pseudo.*XP du mois et Carrière/s);
  await act('wear:duelist');
  await wait("window.voyage.look.title==='duelist'&&/Ne plus afficher/.test(document.querySelector('#voyagerModal').textContent)", 'title worn');
  await act('close');

  // Leaving with a choice not saved asks first, whatever the way out.
  const openAvatar = async () => {
    await menu();
    await click('#voyagerCard [data-voyager-do=avatar]');
    await act('slot:guardian');
  };
  const asks = () => has('#voyagerModal .voyager-ask [role=alertdialog]');
  const shut = () => evaluate("document.getElementById('voyagerModal').hidden");
  const escape = () => send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  const back = async () => {
    await evaluate('history.back()');
    await sleep(200);
  };
  const saves = await count('lumen_voyager_equip');
  await openAvatar();
  await act('item:fox');
  await act('item:glow');
  await act('close');
  assert.deepEqual([await asks(), await shut()], [false, true], 'nothing changed: nothing asked');
  await openAvatar();
  await act('item:owl');
  await act('close');
  assert.deepEqual([await asks(), await shut()], [false, true], 'a locked item tried on cannot be saved: nothing asked');
  await openAvatar();
  await act('item:fox');
  for (const [name, out] of [['cross', () => act('close')], ['Escape', escape], ['outside', () => click('#voyagerModal')], ['Back', back]]) {
    await out();
    assert.deepEqual([await asks(), await shut()], [true, false], name + ' asks');
    assert.equal(await evaluate("document.activeElement.dataset.voyagerDo+document.querySelector('#voyagerModal .social-card').inert"), 'keeptrue', name + ': focus in the question');
    if (name === 'cross') {
      await shot('ask-390');
      assert.deepEqual(await layout('#voyagerModal .voyager-ask'), fine, 'question');
      await act('stay');
    } else if (name === 'Back') await back();
    else await escape();
    assert.deepEqual([await asks(), await shut()], [false, false], name + ': back to the avatar');
    assert.equal(await evaluate("document.querySelector('[data-voyager-do=\"item:fox\"]').getAttribute('aria-pressed')"), 'true', 'the choice is kept');
  }
  await act('close');
  await act('discard');
  assert.deepEqual([await shut(), await count('lumen_voyager_equip'), await evaluate('window.voyage.look.guardian')], [true, saves, 'glow'], 'left without saving');
  await openAvatar();
  await act('item:fox');
  await evaluate('window.equipFails=true');
  await back();
  await act('keep');
  await wait("/n’a pas pu/.test(document.querySelector('.voyager-status').textContent)", 'failure said');
  assert.deepEqual([await asks(), await shut()], [false, false], 'a failure leaves the screen open');
  await evaluate('window.equipFails=false');
  await act('close');
  await act('keep');
  await wait("document.getElementById('voyagerModal').hidden", 'saved and closed');
  assert.equal(await evaluate('window.voyage.look.guardian'), 'fox');
  await sleep(200);
  assert.equal(await evaluate("String(history.state?.lumenDialog||'').startsWith('voyager')"), false, 'no entry left in the history');
  results.push('unsaved');
  await menu();
  await click('#voyagerCard [data-voyager-do=titles]');
  await act('title:duelist');
  // Offline: read only, and said.
  await evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'))");
  assert.match(await textOf('.voyager-status'), /Hors ligne/);
  assert.equal(await evaluate(`document.querySelector('[data-voyager-do="wear:duelist"]').disabled`), true, 'no change offline');
  await evaluate("delete navigator.onLine;dispatchEvent(new Event('online'))");
  await act('close');
  results.push('avatar');

  // Rankings: same rows, ranks, values and order; my avatar and the one the server gave.
  await evaluate(`(async()=>{const {createPodium,createRankRow}=await import('/src/ui/podium.js');
    const rows=[{position:1,place:1,nickname:'Alice',value:'0:41'},{position:2,place:2,nickname:'Pilote',value:'0:52',mine:true},{position:3,place:3,nickname:'Zoé',value:'1:03'}];
    const host=document.createElement('div');host.id='probe';host.style.cssText='position:fixed;inset:60px 8px auto;z-index:3000;background:#0b1730;padding:60px 6px 6px';
    const list=document.createElement('ol');list.append(...[...rows,{place:4,nickname:'Un très très long pseudo qui déborde',value:'1:10'}].map(r=>createRankRow(document,r)));host.append(createPodium(document,rows),list);
    const facts=()=>[...host.querySelectorAll('li')].map(li=>[li.querySelector('.lumen-medal-rank,.lumen-rank').textContent,li.querySelector('.lumen-value,.lumen-rank-value').textContent]);
    const before=JSON.stringify(facts());document.body.append(host);await new Promise(r=>setTimeout(r,900));
    const inside=[...host.querySelectorAll('.lumen-rank-value,.lumen-value')].every(n=>{const b=n.getBoundingClientRect();return b.right<=innerWidth&&b.width>10});
    return {same:before===JSON.stringify(facts()),inside,avatars:host.querySelectorAll('.voyager-avatar').length,grades:[...host.querySelectorAll('.voyager-rank-grade')].map(n=>n.textContent)};})().then(r=>{window.ranking=r})`);
  await wait('!!window.ranking');
  const ranking = await evaluate('window.ranking');
  assert.deepEqual(ranking, { same: true, inside: true, avatars: 7, grades: ['Gardien II', 'Astronome I', '', 'Astronome I', 'Gardien II', '', ''] });
  await shot('ranking-390');
  const asked = await count('lumen_voyager_looks');
  await evaluate("document.getElementById('probe').append(document.createElement('p'))");
  await sleep(500);
  assert.equal(await count('lumen_voyager_looks'), asked, 'one grouped read, then the memory');
  await evaluate("document.getElementById('probe').remove()");
  results.push('ranking');

  // A win: one line in the result, once, then never again.
  await evaluate(`(()=>{window.voyage.steps.push({id:'guardian-3',at:'${at}'});window.voyage.fresh=['guardian-3'];window.voyage.equipped={frame:'starry'};window.voyage.look.frame='starry';window.voyage.metrics.quests=7;
    const r=document.getElementById('skyReveal');r.hidden=false;document.getElementById('skyRevealResults').hidden=false;r.dispatchEvent(new CustomEvent('lumen:celebration-end'))})()`);
  await wait("!!document.getElementById('voyagerNews')", 'new grade');
  assert.match(await textOf('#voyagerNews'), /Nouveau grade.*Tu deviens Gardien III !Nouveau cadre équipé : Cadre étoiléDébloqué : Cristal des glaces/);
  await shot('news-390');
  assert.equal(await has('#voyagerModal:not([hidden])'), false, 'no dialog opens by itself');
  // #1588: the podium of the result. Large avatars, rank, name and time readable and never covered.
  for (const [width, height, first, others] of [[390, 844, 90, 65], [320, 568, 60, 50]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
    await evaluate(`(async()=>{const {createPodium}=await import('/src/ui/podium.js');const slot=document.getElementById('skyRevealPodium');slot.hidden=false;
      slot.replaceChildren(createPodium(document,[{position:1,place:1,nickname:'Alice',value:'0:59'},{position:2,place:2,nickname:'Un pseudo assez long',value:'1:12',mine:true},{position:3,place:3,nickname:'Zoé',value:'2:36'}]));window.dressed=0;setTimeout(()=>{window.dressed=slot.querySelectorAll('.lumen-step .voyager-avatar').length},700)})()`);
    await wait('window.dressed===3', 'podium ' + width);
    const steps = await evaluate(`[...document.querySelectorAll('#skyRevealPodium .lumen-step')].map(li=>{const r=q=>li.querySelector(q).getBoundingClientRect(),m=r('.lumen-medal'),k=r('.lumen-medal-rank'),n=r('.ranking-name'),v=r('.lumen-value'),b=li.getBoundingClientRect();
      return {first:li.matches('.ranking-step-1'),size:Math.round(m.width),clear:k.bottom<=n.top+1&&n.bottom<=v.top+1&&v.bottom<=b.bottom+1&&m.top>=b.top-1&&m.right<=b.right+1,inside:b.left>=0&&b.right<=innerWidth}})`);
    for (const step of steps) assert.ok(step.clear && step.inside && step.size >= (step.first ? first : others), width + ' ' + JSON.stringify(step));
    await evaluate("document.getElementById('skyRevealPodium').scrollIntoView({block:'center'})");
    await shot('victory-' + width);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  // A picture that does not load is replaced by a drawing; the rest of the avatar stays.
  await evaluate("document.querySelector('#mobileAccount image').setAttribute('href','/src/ui/avatars/absent.webp')");
  await wait("!!document.querySelector('#mobileAccount .voyager-avatar g path')", 'drawing instead of a missing picture');
  await evaluate("document.getElementById('skyReveal').hidden=true");
  await wait("!document.getElementById('voyagerNews')");
  await evaluate(`(()=>{const r=document.getElementById('skyReveal');r.hidden=false;r.dispatchEvent(new CustomEvent('lumen:celebration-end'))})()`);
  await sleep(400);
  assert.equal(await has('#voyagerNews'), false, 'announced once');
  // The cockpit closes the pilot: everything leaves at the next answer.
  await evaluate(`window.voyageMode='off';document.getElementById('skyReveal').dispatchEvent(new CustomEvent('lumen:celebration-end'))`);
  await wait("!document.querySelector('#voyagerCard,#voyagerModal,.voyager-avatar,link[data-voyager]')", 'closed');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('#mobileAccount>svg')).display!=='none'"), true, 'the former icon is back');
  results.push('win');

  // Past wins put on a frame and a halo by themselves: said once above Mon ciel, with the way to change it.
  const openDressed = async (options = {}) => {
    await open({ ...options, look: { guardian: 'glow', frame: 'celestial', halo: 'glow_snow', title: null } });
    await click('#v2Nav [data-v2-tab="sky"]');
  };
  for (const [width, height, locale] of [[390, 844, 'fr'], [320, 568, 'fr'], [320, 568, 'de'], [320, 568, 'es']]) {
    await openDressed({ width, height, locale });
    await wait("!!document.querySelector('.v2-sky-look')", 'dressed ' + width);
    await shot('dressed-' + locale + '-' + width);
    assert.equal(await evaluate("(()=>{const r=document.querySelector('.v2-sky-look');return document.documentElement.scrollWidth<=innerWidth&&[...r.querySelectorAll('*')].every(n=>n.getBoundingClientRect().right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+1)})()"), true, 'fits ' + locale + width);
    if (locale === 'fr') assert.equal(await textOf('.v2-sky-look'), 'Avatar équipé automatiquementDébloqué : Cadre céleste, Lueur des neigesChanger ›✕');
  }
  await openDressed();
  await wait("!!document.querySelector('.v2-sky-look')", 'dressed');
  await click('.v2-sky-look-open');
  await wait("!document.getElementById('voyagerModal').hidden&&!!document.querySelector('.voyager-items')", 'the avatar screen');
  await act('close');
  await wait("!document.querySelector('.v2-sky-look')", 'said once');
  // The kept answer is made old, so that the page asks the server again.
  await evaluate("(()=>{const k=JSON.parse(localStorage.getItem('lumenVoyagerV1'));k.at=0;localStorage.setItem('lumenVoyagerV1',JSON.stringify(k))})()");
  await openDressed({ keep: true });
  await sleep(600);
  assert.equal(await has('.v2-sky-look'), false, 'not again after a reload');
  await openDressed();
  await wait("!!document.querySelector('.v2-sky-look')", 'dressed');
  await click('.v2-sky-look-close');
  await wait("!document.querySelector('.v2-sky-look')", 'closed with the cross');
  results.push('dressed');

  // #1614: congratulations wait for a calm screen, never cover another celebration, and are said once.
  const win = (...ids) => evaluate(`(()=>{for(const id of ${JSON.stringify(ids)})window.voyage.steps.push({id,at:'${at}'});window.voyage.fresh=${JSON.stringify(ids)};
    const r=document.getElementById('skyReveal');r.hidden=false;document.getElementById('skyRevealResults').hidden=false;r.dispatchEvent(new CustomEvent('lumen:celebration-end'))})()`);
  const praise = () => evaluate("!document.getElementById('voyagerModal')?.hidden&&!!document.querySelector('.voyager-praise')");
  for (const [width, height, locale] of [[390, 844, 'fr'], [320, 568, 'de']]) {
    await open({ width, height, locale });
    await click('#v2Nav [data-v2-tab="sky"]');
    await win('guardian-3', 'watcher-1', 'star_master-1', 'explorer-2');
    await wait("!!document.getElementById('voyagerNews')", 'the line of the result');
    await sleep(1800);
    assert.equal(await praise(), false, 'not over the result screen');
    await evaluate("document.getElementById('skyReveal').hidden=true");
    await sleep(500);
    assert.equal(await praise(), false, 'not at once');
    await wait("!!document.querySelector('#voyagerModal:not([hidden]) .voyager-praise')", 'congratulations');
    await shot('praise-' + locale + '-' + width);
    assert.deepEqual(await layout('#voyagerModal'), fine, 'praise ' + locale);
    if (locale === 'fr') assert.match(await textOf('#voyagerModal'), /Félicitations !.*Nouveau grade.*Tu deviens Veilleur I !.*Maître des étoiles I.*Explorateur céleste II.*Continuer.*Voir mes grades/s);
    await act('close');
    await click('#v2Nav [data-v2-tab="rankings"]');
    await sleep(1800);
    assert.equal(await praise(), false, 'said once');
  }
  // The application closed before the card: it comes at the next calm screen. Never over a grid.
  await open();
  await click('#v2Nav [data-v2-tab="play"]');
  await win('podium-2');
  await wait("!!document.getElementById('voyagerNews')", 'won');
  await evaluate("document.getElementById('skyReveal').hidden=true");
  await sleep(1800);
  assert.equal(await praise(), false, 'not over the board');
  await evaluate("(()=>{const k=JSON.parse(localStorage.getItem('lumenVoyagerV1'));k.at=0;localStorage.setItem('lumenVoyagerV1',JSON.stringify(k))})()");
  await open({ keep: true });
  await click('#v2Nav [data-v2-tab="sky"]');
  await wait("!!document.querySelector('#voyagerModal:not([hidden]) .voyager-praise')", 'after a restart');
  assert.match(await textOf('#voyagerModal'), /Nouvelle distinction.*Étoile du podium II.*Voir la distinction/s);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait("document.getElementById('voyagerModal').hidden", 'closed');
  results.push('praise');

  // #1586, the owner's case: 25 135 XP, one chapter of two; no other XP figure anywhere.
  await open();
  await evaluate(`(()=>{window.voyage.xp=25135;window.voyage.metrics.masteredChapters=1;window.voyage.steps.push(...['watcher-1','watcher-2','watcher-3','astronomer-1','astronomer-2','astronomer-3','constellation_master-1','constellation_master-2','constellation_master-3','sky_master-1'].map(id=>({id,at:null})));
    document.getElementById('skyReveal').dispatchEvent(new CustomEvent('lumen:celebration-end'))})()`);
  await wait("/Maître du ciel I/.test(document.querySelector('#voyagerCard')?.textContent)", 'sky master');
  await menu();
  await click('#voyagerCard [data-voyager-do=grades]');
  assert.match(await textOf('.voyager-next'), /^Prochain niveau : Maître du ciel II1 \/ 2 chapitres maîtrisés$/);
  assert.deepEqual(await xpSaid(), ['25\u202f135 XP']);
  await shot('sky-390');
  results.push('owner case');

  // #1601: over every tab, « Compétition » included; the cross, Escape and Back return to the same place.
  await open();
  await wait("!!document.querySelector('#voyagerCard')");
  const touched = () => evaluate("!!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#voyagerModal')");
  const place = () => evaluate("JSON.stringify([document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab,!document.getElementById('v2Competition').hidden,document.querySelector('#v2Competition [data-daily-day][aria-pressed=true]')?.dataset.dailyDay,document.querySelector('#v2Competition [data-competition-tab=\"rankings\"]')?.getAttribute('aria-pressed')])");
  const leave = [() => act('close'), () => send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }), () => evaluate('history.back()')];
  for (const tab of ['rankings', 'week', 'sky', 'social', 'play']) {
    await click(tab === 'week' ? '#v2Nav [data-v2-tab="rankings"]' : `#v2Nav [data-v2-tab="${tab}"]`);
    if (['rankings', 'week'].includes(tab)) await wait("!!document.querySelector('#v2Competition .v2-dates')", 'challenges');
    if (tab === 'week') await click('#v2Competition [data-competition-week]');
    await sleep(300);
    const before = await place();
    for (const [i, what] of ['grades', 'titles', 'avatar'].entries()) {
      await menu();
      await click(`#voyagerCard [data-voyager-do=${what}]`);
      assert.equal(await touched(), true, what + ' over ' + tab);
      if (what === 'titles') {
        await act('title:duelist');
        assert.equal(await touched(), true, 'one distinction over ' + tab);
      }
      await leave[i]();
      await wait("document.getElementById('voyagerModal').hidden", 'closed over ' + tab);
      await sleep(150);
      assert.equal(await place(), before, tab + ' is found again after ' + what);
    }
  }
  results.push('over every tab');

  // #1598: the career ranking, in « Compétition » › « Classements ».
  const rankingTab = (name) => click(`#v2Competition [data-competition-tab="${name}"]`);
  const openCareer = async () => {
    await click('#v2Nav [data-v2-tab="rankings"]');
    await wait("!!document.querySelector('#v2Competition .v2-dates')", 'the day');
    await rankingTab('rankings');
    await wait("!!document.querySelector('#v2Competition [data-competition-tab=career]')", 'way in');
    await rankingTab('career');
  };
  const careerText = () => textOf('#v2Competition .voyager-career');
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await open({ width, height });
    await wait("!!document.querySelector('#voyagerCard')");
    await openCareer();
    await wait("document.querySelectorAll('.voyager-career .voyager-avatar').length===14", 'career avatars ' + width);
    await shot('career-' + width);
    assert.deepEqual(await layout('#v2Competition'), fine, 'career ' + width);
    assert.equal(await evaluate("(()=>{const m=document.querySelector('.v2-competition-sheet').getBoundingClientRect(),b=document.querySelector('.voyager-career .lumen-my-position').getBoundingClientRect();return b.top>=m.top&&b.bottom<=m.bottom+1})()"), true, 'my place stays in view');
    const rows = await evaluate("[...document.querySelectorAll('.voyager-career .lumen-rank-row')].map(li=>{const v=li.querySelector('.lumen-rank-value'),n=li.querySelector('.lumen-rank-name').getBoundingClientRect(),b=v.getBoundingClientRect();return {place:li.dataset.place,clear:n.right<=b.left+1&&b.right<=innerWidth&&v.scrollWidth<=v.clientWidth+1}})");
    assert.deepEqual(rows.map((r) => r.place), ['4', '5', '5', '7', '8', '9', '10', '11', '12', '13'], 'equal XP, equal place');
    assert.ok(rows.every((r) => r.clear), 'names and XP never overlap ' + JSON.stringify(rows));
  }
  assert.match(await careerText(), /31\u202f850 XP.*XP des quêtes confirmées par Lumen depuis le 18 octobre 2026.*Veilleur des étoiles III/s);
  assert.equal(await has('.voyager-career .ranking-time.lumen-value') && /27e|undefined|NaN/.test(await careerText()), false);
  await evaluate("[...document.querySelectorAll('.voyager-career .v2-competition-pages button')].at(-1).click()");
  await wait("document.querySelector('.voyager-career .lumen-rank-row')?.dataset.place==='14'", 'second page');
  assert.equal(await evaluate("document.querySelectorAll('.voyager-career .is-mine').length"), 1, 'my own row');
  await rankingTab('month');
  await wait("/1 janvier 2027/.test(document.querySelector('.voyager-career').textContent)", 'month');
  assert.match(await careerText(), /Tu n’y figures pas encore/);
  assert.equal(await evaluate("document.querySelector('.voyager-months .v2-period').hidden"), true, 'a server without past months: no arrows');
  await shot('career-month-320');
  assert.deepEqual(await layout('#v2Competition'), fine, 'month');
  const readings = await count('lumen_voyager_career');
  await rankingTab('career');
  await wait("document.querySelector('.voyager-career .lumen-rank-row')?.dataset.place==='14'", 'the first tab is kept');
  assert.equal(await count('lumen_voyager_career'), readings, 'no second read');
  // A failure is said; without the server's switch, only the week is ranked.
  await evaluate('window.careerFails=true');
  await click('#v2Nav [data-v2-tab="play"]');
  await openCareer();
  await wait("!!document.querySelector('.voyager-career [data-unavailable]')", 'failure said');
  await evaluate("window.voyage.career=false;document.getElementById('skyReveal').dispatchEvent(new CustomEvent('lumen:celebration-end'))");
  await sleep(600);
  await click('#v2Nav [data-v2-tab="play"]');
  await click('#v2Nav [data-v2-tab="rankings"]');
  await wait("!!document.querySelector('#v2Competition .v2-dates')", 'the day');
  await rankingTab('rankings');
  await sleep(300);
  assert.equal(await has('#v2Competition [data-competition-tab=career]'), false, 'closed by the server');
  results.push('career');

  for (const locale of ['en', 'es', 'de', 'it', 'pt']) {
    await open({ width: 320, height: 568, locale });
    await wait("!!document.querySelector('#voyagerCard')");
    await menu();
    assert.deepEqual(await layout('#voyagerCard'), fine, locale);
    await shot('space-' + locale);
    await click('#voyagerCard [data-voyager-do=grades]');
    assert.deepEqual(await layout('#voyagerModal'), fine, 'grades ' + locale);
    await shot('grades-' + locale);
    await act('close');
    await openCareer();
    await wait("document.querySelectorAll('.voyager-career .voyager-avatar').length===14", 'career ' + locale);
    assert.deepEqual(await layout('#v2Competition'), fine, 'career ' + locale);
    await shot('career-' + locale);
  }
  results.push('languages');
  assert.deepEqual(errors, []);
  const output = process.argv[2];
  if (output) fs.writeFileSync(output, JSON.stringify({ results }, null, 2) + '\n');
  console.log('voyager browser: ' + results.join(', '));
} finally {
  await send('Browser.close').catch(() => {});
}
