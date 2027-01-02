// #1531 / #1569: the two ranking entries of a real victory, played as a guest in the shipped
// page with a simulated Supabase (no account, no network), on a 360 px phone.
// #1531: the 🏆 disc opening the Adventure ranking is the element under the finger at its
// centre and near its edges, and a real touch opens that ranking.
// #1569: a guest opens the full general ranking of the quest from the summary (same public
// rows, places, pages and companions as an account), then comes back to the summary;
// reading it never creates nor changes a score.
// Driven by `victory-layout-browser-tests.mjs` (the #1531 suite), like its gold cases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { navigateAndWait, playFromSky, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { currentCatalogueOrigin } from '../src/campaign/catalogue-origin.js';

const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let send, evaluate;
async function until(expression, label = expression) {
  for (let i = 0; i < 150; i++) {
    try {
      if (await evaluate(expression)) return;
    } catch {}
    await sleep(100);
  }
  throw Error('Timed out: ' + label);
}
const quest = canonicalQuestList().find((q) => q.ordinal === 5 && q.legacyIndex !== null);
assert.ok(quest?.packId, 'quest 5 belongs to an adventure');
const solved = Object.fromEntries(
  canonicalQuestList()
    .filter((q) => q.ordinal < quest.ordinal && q.legacyIndex !== null)
    .map((q) => [q.legacyIndex, 1]),
);
const progress = {
  catalogueOrigin: currentCatalogueOrigin, solved, historyBackup: solved, badges: {}, stars: {}, performances: {}, noHint: {},
  daily: { dates: {}, rewards: {} }, challenges: {}, xp: 40, skyScore: 4, skyHistoryVersion: 4, shards: 3,
  autonomySeen: 1, fullBadgeIntroSeen: 1, speedBadgeIntroSeen: 1, autoCrossUnlockSeen: 1,
};
// #1580: the guest is the only ranked player (0:30) and nine simulated times complete the ten
// lines; the first one is faster.
const ALONE = Array.from({ length: 9 }, (_, i) => ({ id: i, nickname: 'Repère ' + i, score: 25 + i * 9 }));
// The guest's anonymous session and the public reads it needs. `__place` is the guest's
// place on the quest (18 ranked players: two pages of the full list); one virtual companion runs 2:15.
const fixture = (place, alone) => `
delete Object.getPrototypeOf(navigator).serviceWorker;
localStorage.clear();localStorage.setItem('lumenSound','off');localStorage.setItem('lumenPushChoice','off');localStorage.setItem('lumen.locale','fr');
localStorage.setItem('lumenWelcomeDayV1',new Date().toLocaleDateString('en-CA'));
for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(progress))});
window.__place=${place};window.__players=${alone ? 1 : 18};window.__marks=${JSON.stringify(alone ? ALONE : [{ id: 7, nickname: 'Écho Véga', score: 135 }])};window.__guestCalls=[];window.__mainCalls=[];
(()=>{
const GUEST='00000000-0000-4000-8000-00000000a001';
const row=p=>({position:p,place:p,nickname:p===window.__place?'Gardien-4821':'Joueur '+p,score:p*30,mine:p===window.__place});
const page=(offset,limit)=>{const n=window.__players,rows=[];for(let p=offset+1;p<=Math.min(n,offset+limit);p++)rows.push(row(p));
 return {scoringVersion:2,participating:true,participants:n,realParticipants:n,top:[1,2,3].slice(0,n).map(row),rows,more:offset+rows.length<n,personal:{...row(window.__place)}}};
const server={profile:null,receipts:new Map()};
const make=(url,key,options)=>{
 const guest=options?.auth?.storageKey==='lumenGuestAuthV1';
 if(!guest)return {auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},
  rpc:async name=>{window.__mainCalls.push(name);if(name==='lumen_guest_rankings_open')return {data:true,error:null};return {data:[],error:null}}};
 const store=options.auth.storage;
 return {auth:{
   getSession:async()=>({data:{session:JSON.parse(store.getItem('lumenGuestAuthV1')||'null')},error:null}),
   signInAnonymously:async()=>{const session={access_token:'t',user:{id:GUEST,is_anonymous:true}};store.setItem('lumenGuestAuthV1',JSON.stringify(session));return {data:{user:session.user,session},error:null}},
   signOut:async()=>{store.removeItem('lumenGuestAuthV1');return {error:null}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
  rpc:async(name,args)=>{
   window.__guestCalls.push({name,args:structuredClone(args??null)});
   if(name==='lumen_restore_profile')return {data:structuredClone(server.profile),error:null};
   if(name==='lumen_initialize_profile'){server.profile??=structuredClone(args.p_payload);return {data:structuredClone(server.profile),error:null}}
   if(name==='lumen_guest_merge_ticket')return {data:'ab'.repeat(32),error:null};
   if(name==='lumen_commit_legacy_command'){
    if(!server.receipts.has(args.p_operation_id)){
     const {applyLegacyVictory,legacyVictoryRules}=await import('/src/campaign/legacy-victory.js');
     const index=legacyVictoryRules().find(q=>q.questId===args.p_quest_id).index;
     server.receipts.set(args.p_operation_id,{request:{version:1,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts},outcome:applyLegacyVictory(server.profile,index,args.p_facts),recordedAt:new Date().toISOString()});
    }
    return {data:server.receipts.get(args.p_operation_id),error:null};
   }
   if(name==='lumen_get_legacy_command')return {data:server.receipts.get(args.p_operation_id)??null,error:null};
   if(name==='lumen_ranking_begin')return {data:{eligible:true},error:null};
   if(name==='lumen_ranking_finish')return {data:{status:'confirmed',improved:true},error:null};
   if(name==='lumen_ranking_board'){const p=page(0,13);return {data:{participating:true,realParticipants:window.__players,reason:'improved',top:p.top,personal:p.personal},error:null}}
   if(name==='lumen_competition_ranking')return {data:page(args.p_offset,args.p_limit),error:null};
   if(name==='lumen_companions')return {data:{version:1,companions:args.p_kind==='quest'?window.__marks:[]},error:null};
   if(name==='lumen_signup_funnel_step'||name==='lumen_guest_journey_sync')return {data:true,error:null};
   return {data:null,error:{code:'PGRST202'},status:404};
  }};
};
const mocked={createClient:make};
Object.defineProperty(window,'supabase',{configurable:true,get:()=>mocked,set:()=>{}});
})();
`;
async function winAsGuest(place, alone = false) {
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: fixture(place, alone) });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await until('!!window.lumenDiagnostics');
  await playFromSky(evaluate).catch(() => {});
  await evaluate(`lumenDiagnostics.setupQuest(${quest.legacyIndex})`);
  await until(`lumenDiagnostics.snapshot().levelIndex===${quest.legacyIndex}`);
  await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(m&&!m.hidden)m.click()})()`);
  await sleep(1200);
  await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
  await until('lumenDiagnostics.snapshot().celebrated===true', 'local victory');
  await acknowledgeLearningMilestones(evaluate);
  await until(`(()=>{const h=document.getElementById('skyReveal');if(h.dataset.victoryPhase==='celebration')h.click();return h.dataset.victoryPhase==='combined'})()`, 'the summary');
  await until(`document.querySelector('#skyRevealPodium .ranking')?.dataset.state==='ready'`, 'the guest podium');
  // The steps rise into place: measure where they rest.
  await until(`[...document.querySelectorAll('#skyReveal *')].every(e=>e.getAnimations().every(a=>a.playState!=='running'||a.effect.getTiming().iterations===Infinity))`, 'animations settled');
}
const SHOTS = process.env.LUMEN_SHOTS || null;
async function shot(name) {
  if (!SHOTS) return;
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(SHOTS + '/' + name + '.png', Buffer.from(data, 'base64'));
}
let touchId = 0;
async function tapAt({ x, y }) {
  touchId++;
  const point = { x, y, id: touchId, radiusX: 6, radiusY: 6 };
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await sleep(60);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
// The element a finger meets at the centre of a control and 2 px inside each edge of its
// target (the 44 px square around it, or the whole area it covers), and whether that target
// stays clear of the actions and the navigation.
const TARGET = (selector, area = null) => `(()=>{const b=document.querySelector(${JSON.stringify(selector)}),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
 const a=${area ? `document.querySelector(${JSON.stringify(area)}).getBoundingClientRect()` : `{left:x-22,right:x+22,top:y-22,bottom:y+22}`},cx=(a.left+a.right)/2,cy=(a.top+a.bottom)/2;
 const points=[[cx,cy],[a.left+2,cy],[a.right-2,cy],[cx,a.top+2],[cx,a.bottom-2]];
 const covers=e=>{const o=e?.getBoundingClientRect();return !!o&&o.height>0&&o.left<a.right&&o.right>a.left&&o.top<a.bottom&&o.bottom>a.top};
 const desc=e=>e?(e.id||e.className||e.tagName).toString().slice(0,40):null;
 return {centre:{x:Math.round(cx),y:Math.round(cy)},size:[Math.round(a.right-a.left),Math.round(a.bottom-a.top)],
  missed:points.map(([px,py])=>document.elementFromPoint(px,py)).filter(e=>!b.contains(e)).map(desc),
  clearOfActions:!covers(document.querySelector('#skyReveal .sky-reveal-actions'))&&!covers(document.getElementById('v2Nav'))}})()`;
// The ranking dialog is what a finger meets at its close button and at its title.
const ON_TOP = `['groupRankingClose','groupRankingTitle'].every(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})`;
const guestCalls = (names) => evaluate(`window.__guestCalls.filter(c=>${JSON.stringify(names)}.includes(c.name)).length`);
export async function verifyVictoryRankingAccess(browser) {
  ({ send, evaluate } = browser);
  const results = [];
  // 360x740 and 360x640: the owner's phone class. 360x720 and 360x800: a guest's real
  // summary is taller than the room above the actions there; the trophy ended under them.
  for (const [width, height] of [
    [360, 740],
    [360, 640],
    [360, 720],
    [360, 800],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    for (const place of [1, 5]) {
      const label = `${width}x${height}, place ${place}`;
      await winAsGuest(place);
      await shot(`summary-${width}x${height}-place${place}`);
      // #1531: the trophy keeps its validated look (a 28 px disc beside the times)…
      const look = await evaluate(`(()=>{const box=e=>e.getBoundingClientRect(),b=box(document.querySelector('#skyRevealPodium .ranking-groups'));
        return {disc:Math.round(b.width)===28&&Math.round(b.height)===28,clear:[...document.querySelectorAll('#skyRevealPodium :is(.ranking-row,.ranking-compare span,.ranking-excluded)')].every(e=>{const r=box(e);return r.right<=b.left+1||r.left>=b.right-1||r.bottom<=b.top+1||r.top>=b.bottom-1})}})()`);
      assert.deepEqual(look, { disc: true, clear: true }, label + ': ' + JSON.stringify(look));
      // …and a finger meets it, never « Quête suivante », the actions bar or the navigation.
      const trophy = await evaluate(TARGET('#skyRevealPodium .ranking-groups'));
      assert.deepEqual({ missed: trophy.missed, clear: trophy.clearOfActions }, { missed: [], clear: true }, label + ': the trophy is under the finger ' + JSON.stringify(trophy));
      const writes = await guestCalls(['lumen_ranking_begin', 'lumen_ranking_finish', 'lumen_commit_legacy_command']);
      await tapAt(trophy.centre);
      await until(`!document.getElementById('groupRankingModal').hidden`, label + ': a tap on the trophy opens the Adventure ranking');
      assert.equal(await evaluate(`document.getElementById('groupRankingTitle').textContent`), 'Classement de l’aventure');
      // Opened, and seen: the dialog is above the victory, not hidden behind it.
      assert.equal(await evaluate(ON_TOP), true, label + ': the Adventure ranking shows above the summary');
      assert.equal(await evaluate(`document.getElementById('skyReveal').dataset.victoryPhase`), 'combined', label + ': the tap did not leave the summary');
      await evaluate(`document.getElementById('groupRankingClose').click()`);
      await until(`document.getElementById('groupRankingModal').hidden&&document.activeElement?.classList.contains('ranking-groups')`, label + ': back on the trophy');

      // #1569: the rank tile of the guest's summary opens the full ranking of the quest.
      const tile = await evaluate(`(()=>{const t=document.getElementById('skyRevealRank'),b=t?.querySelector('.victory-rank-all');return {shown:!!t&&!t.hidden,label:b?.getAttribute('aria-label')??null,text:b?.textContent??null}})()`);
      assert.deepEqual(tile, { shown: true, label: 'Voir tout le classement de cette quête', text: 'Tout le classement ›' }, label + ': the guest has an entry to the full ranking');
      const entry = await evaluate(TARGET('#skyRevealRank .victory-rank-all', '#skyRevealRank'));
      assert.deepEqual({ missed: entry.missed, clear: entry.clearOfActions }, { missed: [], clear: true }, label + ': the whole tile is the entry ' + JSON.stringify(entry));
      const before = await guestCalls(['lumen_competition_ranking']);
      await tapAt(entry.centre);
      await until(`!document.getElementById('groupRankingModal').hidden&&document.querySelectorAll('#groupRankingBody .v2-competition-list > li').length>0`, label + ': the full ranking opens');
      assert.equal(await evaluate(ON_TOP), true, label + ': the full ranking shows above the summary');
      await shot(`full-ranking-${width}x${height}-place${place}`);
      const list = await evaluate(`(()=>{const body=document.getElementById('groupRankingBody'),rows=[...body.querySelectorAll('.v2-competition-list > li')];
        return {title:document.getElementById('groupRankingTitle').textContent,name:document.getElementById('groupRankingName').textContent,
         tip:!!document.querySelector('#groupRankingModal .beta-head .tip')?.getClientRects().length,
         podium:body.querySelectorAll('.lumen-podium [data-position]').length,
         positions:rows.filter(e=>e.dataset.position).map(e=>Number(e.dataset.position)),
         companions:rows.filter(e=>e.dataset.companion).map(e=>e.textContent.replace(/\\s+/g,' ').trim()),
         mine:[...body.querySelectorAll('.is-mine,.lumen-rank-row.mine,[aria-current]')].map(e=>e.textContent.replace(/\\s+/g,' ').trim()),
         note:body.textContent.includes('temps simulés'),next:!!body.querySelector('.v2-competition-pages button:last-child:not(:disabled)')}})()`);
      assert.equal(list.title, 'Classement de la quête', label);
      assert.match(list.name, /Quête 5$/, label + ': the quest is named');
      assert.equal(list.tip, false, label + ': no Adventure points scale on a quest ranking');
      assert.equal(list.podium, 3, label + ': the podium');
      assert.deepEqual(list.positions, [4, 5, 6, 7, 8, 9, 10, 11, 12, 13], label + ': the human places 4 to 13 on the first page');
      assert.equal(list.companions.length, 1, label + ': one virtual companion ' + JSON.stringify(list));
      assert.match(list.companions[0], /Écho Véga.*2:15/, label + ': the companion is a time mark');
      assert.equal(list.note, false, label + ': no notice under the list (#1580): the game rules say it');
      assert.equal(list.mine.length, 1, label + ': the guest sees its own row once ' + JSON.stringify(list.mine));
      assert.match(list.mine[0], /Gardien-4821/, label + ': under its temporary nickname');
      assert.equal(list.next, true, label + ': 18 players: a next page');
      await evaluate(`document.querySelector('#groupRankingBody .v2-competition-pages button:last-child').click()`);
      await until(`[...document.querySelectorAll('#groupRankingBody .v2-competition-list > li[data-position]')].map(e=>e.dataset.position).join()==='14,15,16,17,18'`, label + ': the second page');
      const reads = await evaluate(`window.__guestCalls.filter(c=>c.name==='lumen_competition_ranking').slice(${before}).map(c=>[c.args.p_kind,c.args.p_id,c.args.p_scope,c.args.p_offset,c.args.p_limit].join())`);
      assert.deepEqual(reads, [`quest,${quest.id},general,0,13`, `quest,${quest.id},general,13,10`], label + ': the public quest list, through the guest session');
      assert.equal(await evaluate(`window.__mainCalls.filter(n=>n==='lumen_competition_ranking').length`), 0, label + ': never through the account client');
      await evaluate(`document.getElementById('groupRankingClose').click()`);
      await until(`document.getElementById('groupRankingModal').hidden&&document.activeElement?.classList.contains('victory-rank-all')`, label + ': back on the summary');
      assert.equal(await evaluate(`!document.getElementById('skyReveal').hidden&&document.getElementById('skyReveal').dataset.victoryPhase==='combined'`), true, label + ': the summary is still there');
      assert.equal(await guestCalls(['lumen_ranking_begin', 'lumen_ranking_finish', 'lumen_commit_legacy_command']), writes, label + ': reading the rankings wrote no score');
      results.push({ width, height, place, trophyUnderFinger: true, adventureRankingOpens: true, guestFullRanking: true, pages: true, companions: true, backToSummary: true, noScoreWrite: true });
    }
  }
  // #1580: the podium of the summary is the head of the full ranking, sorted by time.
  for (const [width, height] of [
    [360, 640],
    [360, 740],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await winAsGuest(1, true);
    const label = `${width}x${height}, one player`;
    const PODIUM = (root) => `[...document.querySelectorAll('${root} .lumen-step')].sort((a,b)=>a.dataset.position-b.dataset.position).map(e=>[e.querySelector('.lumen-medal-rank').textContent,e.querySelector('.ranking-name').textContent,e.querySelector('.lumen-value').textContent].join(' '))`;
    const podium = await evaluate(PODIUM('#skyRevealPodium'));
    assert.deepEqual(podium, ['1 Repère 0 0:25', '2 Gardien-4821 0:30', '3 Repère 1 0:34'], label);
    const summary = await evaluate(`(()=>{const e=document.getElementById('skyReveal'),box=n=>n.getBoundingClientRect(),actions=box(e.querySelector('.sky-reveal-actions')),p=box(document.querySelector('#skyRevealPodium .lumen-podium'));
      return {tile:document.querySelector('#skyRevealRank strong').textContent,lead:!!document.querySelector('#skyRevealRank small'),virtual:/virtuel|simulé/i.test(e.textContent),clear:p.bottom<=actions.top+1,wide:document.documentElement.scrollWidth>innerWidth}})()`);
    assert.deepEqual(summary, { tile: 'Ton rang officiel\u00a0:\u00a01re', lead: false, virtual: false, clear: true, wide: false }, label);
    await shot(`summary-alone-${width}x${height}`);
    await evaluate(`document.querySelector('#skyRevealRank .victory-rank-all').click()`);
    await until(`document.querySelectorAll('#groupRankingBody .v2-competition-list > li').length>0`, label);
    assert.deepEqual(await evaluate(PODIUM('#groupRankingBody')), podium, label + ': the same podium');
    const lines = await evaluate(`[...document.querySelectorAll('#groupRankingBody .v2-competition-list > li .lumen-rank')].map(e=>Number(e.textContent))`);
    assert.deepEqual(lines, [4, 5, 6, 7, 8, 9, 10], label + ': the list continues after the podium');
    assert.equal(await evaluate(`/virtuel|simulé/i.test(document.getElementById('groupRankingModal').textContent)`), false, label);
    await shot(`full-alone-${width}x${height}`);
    await evaluate(`document.getElementById('groupRankingClose').click()`);
    results.push({ width, height, onePlayer: true, samePodium: true, listContinues: true });
  }
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  return results;
}
