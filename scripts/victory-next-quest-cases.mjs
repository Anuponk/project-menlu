// #1316: an ordinary victory shows its result and a usable « Quête suivante » at once,
// without waiting for a star animation or the ranking. « Constellation complète » is
// reserved for the win that closes a constellation, whose celebration is kept.
// Real Chrome on synthetic saves; the signed-in case uses the synthetic RPC fixture.
// These cases run at the end of `victory-pending-browser-tests.mjs`, which owns the
// browser and the local server: they add no suite to the quality gate.
import assert from 'node:assert/strict';
import {navigateAndWait,acknowledgeLearningMilestones,PENDING_VICTORY_SHOWN} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {currentCatalogueOrigin} from '../src/campaign/catalogue-origin.js';
import {authenticatedCampaignFixture} from './fixtures/authenticated-campaign-browser.mjs';
export async function runVictoryNextQuestCases(browser,url){
const {send,evaluate}=browser,results=[];
const quests=canonicalQuestList();
// The result used to wait 2 250 ms for the flying star. Far below that, with room for a slow runner.
const NO_WAIT_MS=1200;
const noWorker=await send('Page.addScriptToEvaluateOnNewDocument',{source:`delete Object.getPrototypeOf(navigator).serviceWorker`});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(expression,tries=120){for(let i=0;i<tries;i++){if(await evaluate(expression,true))return;await wait(100)}throw Error('Timed out '+expression)}
async function check(name,fn){try{await fn();results.push({name,ok:true});console.log('PASS',name)}catch(e){results.push({name,ok:false,error:e.message});console.log('FAIL',name,e.message)}}
let hook=null;
async function fixture({prior=[],qa=false,reduced=false}={}){
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
 await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});
 if(hook)await send('Page.removeScriptToEvaluateOnNewDocument',hook);
 const p={catalogueOrigin:currentCatalogueOrigin,solved:Object.fromEntries(prior.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),canonicalQuestState:Object.fromEntries(prior.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,badges:{}}])),badges:{},performances:{},shards:100,speedBadgeIntroSeen:1,fullBadgeIntroSeen:1,autonomySeen:1};
 hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();sessionStorage.clear();localStorage.setItem('${qa?'lumenQaProgressV1':'lumenProgressV1'}',${JSON.stringify(JSON.stringify(p))});localStorage.setItem('lumenSound','off');localStorage.setItem('lumenSkyTourSeen','1');localStorage.setItem('lumenTutorialSeen','1');localStorage.setItem('lumenAutoCross','0');localStorage.setItem('lumenInstallLater',String(Date.now()));localStorage.setItem('lumenPushChoice','later');`});
 await navigateAndWait(browser,'Page.navigate',{url:url+(qa?'?qa=new':'')});
 await wait(1200);
}
// Places the solution and records, in the page, when each element of the result appears.
const WIN=`(()=>{
 const shown=el=>!!el&&!el.hidden&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).pointerEvents!=='none';
 const t0=performance.now(),tl=window.__win={message:null,messageAt:null,nextAt:null,flights:0,size:null,fits:null};
 const probe=()=>{
  const text=document.getElementById('msg').textContent,next=document.getElementById('skyRevealNext');
  if(tl.message===null&&text){const m=document.getElementById('msg'),z=m.parentElement.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(m);const b=r.getBoundingClientRect();
   tl.message=text;tl.messageAt=Math.round(performance.now()-t0);tl.size=parseFloat(getComputedStyle(m).fontSize);tl.fits=b.top>=z.top-1&&b.bottom<=z.bottom+1&&b.width<=z.width}
  tl.flights=Math.max(tl.flights,document.querySelectorAll('.win-flight').length);
  if(tl.nextAt===null&&!document.getElementById('skyReveal').hidden&&shown(next)&&!next.disabled)tl.nextAt=Math.round(performance.now()-t0);
  if(performance.now()-t0<6000)requestAnimationFrame(probe)};
 const mask=document.getElementById('attemptMask');if(mask&&!mask.hidden)mask.click();
 const s=lumenDiagnostics.snapshot(),state=s.puz.reg.map(row=>row.map(()=>0));s.puz.sol.forEach((col,row)=>state[row][col]=2);
 requestAnimationFrame(probe);lumenDiagnostics.setBoard(state);
})()`;
const dismiss=`(()=>{for(const id of ['questGo','attemptMask','manualCrossTipOk','autonomyKeep','badgeUnlockOk','autoCrossUnlockOk']){const b=document.getElementById(id);if(b&&b.getClientRects().length)b.click()}})()`;
const RESULT=`(()=>{const o=document.getElementById('skyReveal'),s=lumenDiagnostics.snapshot();return {...window.__win,open:!o.hidden,kicker:document.getElementById('skyRevealKicker').textContent,celestial:o.dataset.celestial||'',
 newStar:!!o.querySelector('.new-star'),level:s.levelIndex,solved:Object.keys(s.progress.solved||{}).length+Object.values(s.progress.canonicalQuestState||{}).filter(q=>q.solved).length}})()`;
async function ordinaryWin(index){
 await evaluate(`lumenDiagnostics.setupQuest(${index})`);await wait(300);await evaluate(dismiss);await wait(200);
 await evaluate(WIN);await until(`window.__win.nextAt!==null`);
 return evaluate(RESULT);
}
async function tapNextTwice(){
 const at=await evaluate(`(()=>{const b=document.getElementById('skyRevealNext').getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()`);
 for(let tap=0;tap<2;tap++){
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:at.x,y:at.y,id:1}]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait(70);
 }
 await wait(450);
}
const AFTER_NEXT=`(()=>{const s=lumenDiagnostics.snapshot();return {level:s.levelIndex,marks:s.state.flat().filter(Boolean).length,celebrated:s.celebrated,open:!document.getElementById('skyReveal').hidden,
 leftovers:document.querySelectorAll('.win-flight,.confetti,.sky-spark,.sky-bravo').length,toast:document.getElementById('rewardToast').classList.contains('show'),win:document.getElementById('board').classList.contains('win'),
 waves:document.querySelectorAll('#board .victory-wave').length,clock:document.getElementById('time').textContent,attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null')?.state??null,message:document.getElementById('msg').textContent,
 solved:Object.keys(s.progress.solved||{}).length,stars:JSON.stringify(s.progress.stars||{}),shards:s.progress.shards}})()`;
// #1491: whatever the way out of a result, the player always keeps a way on: a usable
// « Quête suivante », a screen of the app, or a grid that is still to be played.
const WAY_ON=`(()=>{const shown=id=>{const el=document.getElementById(id);return !!el&&!el.hidden&&el.getClientRects().length>0},next=document.getElementById('skyRevealNext'),s=lumenDiagnostics.snapshot();
 if(shown('skyReveal'))return next.getClientRects().length>0&&!next.disabled?'result':'dead result';
 for(const id of ['mapModal','v2Competition','socialHub','endgameOverlay'])if(shown(id))return id;
 return s.celebrated||s.state.flat().filter(v=>v===2).length===s.n?'dead grid':'grid'})()`;
const tapTab=tab=>evaluate(`document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click()`);
const resultReady=()=>until(`(()=>{const o=document.getElementById('skyReveal'),n=document.getElementById('v2Nav');return !o.hidden&&!o.dataset.sync&&o.dataset.victoryPhase==='combined'&&!n.hidden})()`,200);
try{
 await check('first ordinary win: « Quête réussie » and a usable « Quête suivante » at once',async()=>{
  await fixture({prior:quests.slice(0,1)});
  const win=await ordinaryWin(1);
  assert.equal(win.message,'Quête réussie.','The grid announces a solved quest, not a complete constellation (1/10 → 2/10)');
  // Owner request (22/12): the solved message is written large, and still fits its zone.
  assert(win.size>=20,'« Quête réussie » is written large: '+win.size+' px');
  assert.equal(win.fits,true,'« Quête réussie » fits under the board');
  assert(win.nextAt<NO_WAIT_MS,'« Quête suivante » usable '+win.nextAt+' ms after the last Guardian');
  assert.equal(win.kicker,'NOUVELLE ÉTOILE');
  assert.equal(win.newStar,true,'The new star is revealed on the result screen while the button is usable');
  assert.equal(win.flights,0,'No flying star over the result');
  assert.equal(win.solved,2,'The progression is recorded before the result is offered');
 });
 await check('a double tap on « Quête suivante » opens one grid and rewards once',async()=>{
  const before=await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return {level:s.levelIndex,solved:Object.keys(s.progress.solved||{}).length,stars:JSON.stringify(s.progress.stars||{}),shards:s.progress.shards}})()`);
  await tapNextTwice();
  const after=await evaluate(AFTER_NEXT);
  assert.equal(after.level,before.level+1,'Exactly one quest further');
  assert.deepEqual([after.solved,after.stars,after.shards],[before.solved,before.stars,before.shards],'No reward is granted twice');
  assert.deepEqual([after.open,after.celebrated,after.marks,after.clock],[false,false,0,'0:00'],'The next grid is untouched and its clock has not started');
  assert.notEqual(after.attempt,'running','The second tap starts nothing');
 });
 await check('no late animation on the next quest',async()=>{
  const now=await evaluate(AFTER_NEXT);
  assert.deepEqual([now.leftovers,now.toast,now.win,now.message],[0,false,false,''],'Nothing of the victory is left on the next grid');
  await wait(2600);
  const later=await evaluate(AFTER_NEXT);
  assert.deepEqual([later.leftovers,later.toast,later.win,later.waves,later.message],[0,false,false,0,''],'Nothing arrives late either');
  assert.equal(later.level,now.level);
 });
 // The tabs close a confirmed result. Coming back to Jouer then showed the solved grid alone,
 // without « Quête suivante »: every control was off and the player was stuck.
 for(const tabs of [['rankings','play'],['sky','play'],['social','play'],['play']])await check('result left through the tabs ('+tabs.join(' → ')+'): Jouer opens the next quest',async()=>{
  await fixture({prior:quests.slice(0,3)});
  await ordinaryWin(3);
  await until(`document.getElementById('skyReveal').dataset.victoryPhase==='combined'&&!document.getElementById('v2Nav').hidden`);
  const before=await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return {level:s.levelIndex,solved:Object.keys(s.progress.solved||{}).length,stars:JSON.stringify(s.progress.stars||{}),shards:s.progress.shards}})()`);
  for(const tab of tabs){await evaluate(`document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click()`);await wait(400)}
  const after=await evaluate(AFTER_NEXT);
  assert.deepEqual([after.level,after.celebrated,after.marks,after.open,after.message],[before.level+1,false,0,false,''],'The next grid is ready to play');
  assert.deepEqual([after.solved,after.stars,after.shards],[before.solved,before.stars,before.shards],'Nothing is granted again');
  assert.equal(after.clock,'0:00');
  assert.notEqual(after.attempt,'running','The next quest does not start by itself');
 });
 await check('Back button from another tab after a win: Jouer opens the next quest',async()=>{
  await fixture({prior:quests.slice(0,3)});
  await ordinaryWin(3);await resultReady();
  await tapTab('rankings');await wait(300);
  assert.equal(await evaluate(WAY_ON),'v2Competition');
  await evaluate('history.back()');await wait(500);
  assert.equal(await evaluate(WAY_ON),'grid','The Back button never uncovers the solved grid');
  assert.equal(await evaluate('lumenDiagnostics.snapshot().levelIndex'),4);
 });
 await check('replayed quest left through the tabs: the quest after it, nothing granted again',async()=>{
  await fixture({prior:quests.slice(0,5)});
  const before=await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress.solved)`);
  await ordinaryWin(1);await resultReady();
  await tapTab('social');await wait(300);await tapTab('play');await wait(400);
  assert.deepEqual(await evaluate(`[${WAY_ON},lumenDiagnostics.snapshot().levelIndex,JSON.stringify(lumenDiagnostics.snapshot().progress.solved)]`),['grid',2,before]);
 });
 await check('Jouer on a grid in progress keeps it as it was',async()=>{
  await fixture({prior:quests.slice(0,3)});
  await evaluate('lumenDiagnostics.setupQuest(3)');await wait(300);await evaluate(dismiss);await wait(200);
  await evaluate(`(()=>{const s=lumenDiagnostics.snapshot(),b=s.puz.reg.map(r=>r.map(()=>0));b[0][s.puz.sol[0]]=2;lumenDiagnostics.setBoard(b)})()`);await wait(200);
  const before=await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return JSON.stringify([s.levelIndex,s.state])})()`);
  for(const tab of ['rankings','play','sky','play','play']){await tapTab(tab);await wait(300)}
  assert.equal(await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return JSON.stringify([s.levelIndex,s.state])})()`),before,'No quest is skipped and no mark is lost');
 });
 await check('app closed on the result or after leaving it: the restart keeps a way on',async()=>{
  for(const tabs of [[],['rankings']]){
   await fixture({prior:quests.slice(0,3)});
   await ordinaryWin(3);await resultReady();
   for(const tab of tabs){await tapTab(tab);await wait(300)}
   // The save made by this page is kept: only the preparation script is removed.
   await send('Page.removeScriptToEvaluateOnNewDocument',hook);hook=null;
   await navigateAndWait(browser,'Page.reload',{});await wait(1500);
   await evaluate(dismiss);await tapTab('play');await wait(500);
   assert.equal(await evaluate(WAY_ON),'grid','Restart after '+(tabs[0]||'the result'));
   assert.equal(await evaluate('lumenDiagnostics.snapshot().levelIndex'),4);
  }
 });
 await check('replay of a solved quest: result at once, nothing granted again',async()=>{
  await fixture({prior:quests.slice(0,4)});
  const before=await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress.solved)`);
  const win=await ordinaryWin(1);
  assert.equal(win.message,'Quête réussie.');
  assert(win.nextAt<NO_WAIT_MS,'« Quête suivante » usable '+win.nextAt+' ms after the last Guardian');
  assert.equal(win.kicker,'QUÊTE ACCOMPLIE');
  assert.equal(await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress.solved)`),before,'A replay solves nothing new');
 });
 await check('reduced motion: same immediate result, no flight',async()=>{
  await fixture({prior:quests.slice(0,2),reduced:true});
  const win=await ordinaryWin(2);
  assert.equal(win.message,'Quête réussie.');
  assert(win.nextAt<NO_WAIT_MS,'« Quête suivante » usable '+win.nextAt+' ms after the last Guardian');
  assert.equal(win.flights,0);
  assert.equal(await evaluate(`document.getElementById('skyReveal').classList.contains('celestial-still')`),true,'The presentation is still');
  await evaluate(`document.getElementById('skyRevealNext').click()`);await wait(300);
  assert.deepEqual(await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return [s.levelIndex,s.celebrated,!document.getElementById('skyReveal').hidden]})()`),[3,false,false]);
 });
 await check('win on the last available quest left through the tabs: Mon ciel, never a dead grid',async()=>{
  await fixture({prior:quests});
  const last=await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();return s.levelIndex})()`);
  await ordinaryWin(last);await resultReady();
  await tapTab('rankings');await wait(300);await tapTab('play');await wait(500);
  assert.doesNotMatch(await evaluate(WAY_ON),/dead/);
 });
 await check('true end of a constellation: « Constellation complète » and its celebration are kept',async()=>{
  const last=quests.find(q=>q.id==='planned-real-01-q10'),prior=quests.filter(q=>q.constellationId===last.constellationId&&q.ordinal<last.ordinal);
  await fixture({prior,qa:true});
  await evaluate(`(()=>{
   document.getElementById('openSky').click();
   document.querySelector('#adventureRail [data-pack-id="base-real-sky"]').click();
   for(let page=0;!document.querySelector('#sectorTabs [data-content-id="real-01"]')&&page<12;page++)document.getElementById('constellationPrevious').click();
   document.querySelector('#sectorTabs [data-content-id="real-01"]').click();
   document.querySelector('#puzzleGrid [data-quest-id="planned-real-01-q10"]').click();
  })()`);
  await wait(300);await evaluate(dismiss);await wait(200);
  assert.equal(await evaluate('lumenDiagnostics.snapshot().n'),8,'The 8×8 finale is open');
  await evaluate(WIN);
  await until(`!document.getElementById('skyReveal').hidden`);
  const win=await evaluate(RESULT);
  assert.equal(win.message,'Constellation complète.','The last missing quest completes the constellation');
  assert.equal(win.kicker,'UNE CONSTELLATION RÉVEILLÉE','The celebration of the completed constellation takes the screen');
  assert.equal(win.celestial,'constellation','The constellation celebration plays');
  // #1491: leaving that celebration through the tabs keeps a way on too.
  await until(`(()=>{const o=document.getElementById('skyReveal');return o.hidden||o.dataset.victoryPhase==='combined'||!['celebration'].includes(o.dataset.victoryPhase)&&!document.getElementById('v2Nav').hidden})()`,300);
  if(!await evaluate(`document.getElementById('v2Nav').hidden`)){await tapTab('rankings');await wait(300);await tapTab('play');await wait(500)}
  assert.doesNotMatch(await evaluate(WAY_ON),/dead/,'The completed constellation never leaves a dead grid');
 });
 await check('signed-in win: the result follows the server confirmation without a further wait; a slow save is shown as pending',async()=>{
  const boundary=quests.find(q=>q.id==='planned-real-24-q10'),done=quests.filter(q=>q.ordinal<=boundary.ordinal),next=quests.find(q=>q.ordinal===boundary.ordinal+1);
  const solved=Object.fromEntries(done.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1]));
  const profile={solved,historyBackup:solved,badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:Object.fromEntries(done.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,stars:1,badges:{}}])),daily:{dates:{},rewards:{}},challenges:{},xp:1000,shards:3,walletRevision:1,skyScore:298,skyHistoryVersion:4};
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  if(hook)await send('Page.removeScriptToEvaluateOnNewDocument',hook);
  await evaluate(`localStorage.clear();sessionStorage.clear()`);
  hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:authenticatedCampaignFixture(profile)});
  await navigateAndWait(browser,'Page.navigate',{url});
  await until(`!!window.lumenDiagnostics&&JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_ready')`,200);
  await acknowledgeLearningMilestones(evaluate);
  await until(`document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`,200);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId`),next.id);
  // Fast network: the server answers in 400 ms.
  await evaluate(`window.__commitDelay=400`);
  await evaluate(WIN);await until(`window.__win.nextAt!==null`);
  const fast=await evaluate(`({...window.__win,sync:document.getElementById('skyReveal').dataset.sync||'',grants:window.__canonicalGrants,saved:!!window.__profile.canonicalQuestState[${JSON.stringify(next.id)}]?.solved})`);
  assert.equal(fast.message,'Quête réussie.');
  assert.deepEqual([fast.sync,fast.saved,fast.grants],['',true,1],'The result is offered once the server has recorded the win');
  assert(fast.nextAt<400+NO_WAIT_MS,'« Quête suivante » usable '+fast.nextAt+' ms after the last Guardian, the save taking 400 ms');
  assert.equal(fast.flights,0);
  // Slow network: nothing confirmed is announced, the player can still go on.
  await evaluate(`document.getElementById('skyRevealNext').click()`);
  await until(`document.getElementById('skyReveal').hidden&&JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId!==${JSON.stringify(next.id)}`);
  const following=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId`);
  await evaluate(`window.__commitDelay=4000`);
  await evaluate(WIN);await until(PENDING_VICTORY_SHOWN);
  const pending=await evaluate(`({kicker:document.getElementById('skyRevealKicker').textContent,status:document.getElementById('skyRevealSync').textContent,next:!document.getElementById('skyRevealNext').disabled,
   rank:document.getElementById('skyRevealRank').textContent,grants:window.__canonicalGrants,saved:!!window.__profile.canonicalQuestState[${JSON.stringify(following)}]?.solved})`);
  assert.deepEqual([pending.saved,pending.grants],[false,1],'Nothing is granted before the server confirms');
  assert.equal(pending.kicker,'QUÊTE RÉSOLUE');
  assert.match(pending.status,/confirmation cloud en attente/,'The pending save is said plainly');
  assert.equal(pending.rank,'Classement après confirmation','No rank before confirmation');
  assert.equal(pending.next,true,'« Quête suivante » stays usable while the save is pending');
  await until(`(()=>{const o=document.getElementById('skyReveal');return !o.hidden&&!o.dataset.sync})()`,120);
  assert.equal(await evaluate(`window.__canonicalGrants`),2,'One grant for that second win, once confirmed');
 });
 // The reported case: a signed-in player, back in the app after a while, goes through Défis.
 await check('signed-in win left through the tabs, app put in the background: the next quest, one grant each',async()=>{
  const questNow=`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId`;
  await evaluate(`window.__commitDelay=0`);
  await resultReady();
  for(const tabs of [['rankings','play'],['sky','play'],['play']]){
   const solvedQuest=await evaluate(questNow),grants=await evaluate('window.__canonicalGrants');
   await evaluate(`(()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))})()`);
   await wait(300);
   for(const tab of tabs){await tapTab(tab);await wait(400)}
   assert.equal(await evaluate(WAY_ON),'grid',tabs.join(' → '));
   const opened=await evaluate(questNow);
   assert.equal(quests.find(q=>q.id===opened).ordinal,quests.find(q=>q.id===solvedQuest).ordinal+1,'Exactly one quest further');
   assert.equal(await evaluate('window.__canonicalGrants'),grants,'Nothing is granted again');
   await evaluate(dismiss);await wait(200);await evaluate(WIN);await until(`window.__win.nextAt!==null`);await resultReady();
   assert.equal(await evaluate('window.__canonicalGrants'),grants+1,'The next quest is really playable and saved');
  }
 });
 await check('win still awaiting the server: « Quête suivante » stays usable and the tabs never show a dead grid',async()=>{
  await evaluate(`document.getElementById('skyRevealNext').click()`);await wait(400);await evaluate(dismiss);await wait(200);
  await evaluate(`window.__commitDelay=4000`);await evaluate(WIN);await until(PENDING_VICTORY_SHOWN);
  if(!await evaluate(`document.getElementById('v2Nav').hidden`)){await tapTab('rankings');await wait(200);await tapTab('play');await wait(300)}
  assert.equal(await evaluate(WAY_ON),'result');
  await resultReady();await tapTab('play');await wait(400);
  assert.equal(await evaluate(WAY_ON),'grid','Once confirmed, Jouer goes on');
  await evaluate(`window.__commitDelay=0`);
 });
 // The same account now has a Défi du jour: left in progress, then finished, after a campaign win.
 for(const finished of [false,true])await check('campaign win, then the Défi du jour '+(finished?'finished':'left in progress')+': Jouer shows a grid to play',async()=>{
  const daily=quests.find(q=>q.legacyIndex===null&&q.reg.length===6)??quests.find(q=>q.legacyIndex===null);
  const boundary=quests.find(q=>q.id==='planned-real-24-q10'),done=quests.filter(q=>q.ordinal<=boundary.ordinal);
  const solved=Object.fromEntries(done.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1]));
  const profile={solved,historyBackup:solved,badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:Object.fromEntries(done.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,stars:1,badges:{}}])),daily:{dates:{},rewards:{}},challenges:{},xp:1000,shards:3,walletRevision:1,skyScore:298,skyHistoryVersion:4};
  if(hook)await send('Page.removeScriptToEvaluateOnNewDocument',hook);
  await evaluate(`localStorage.clear();sessionStorage.clear()`);
  hook=await send('Page.addScriptToEvaluateOnNewDocument',{source:authenticatedCampaignFixture(profile)+`;(()=>{
   const base=window.supabase,day='2026-11-23',later=()=>new Date(Date.now()+5*3600000).toISOString(),now=()=>new Date().toISOString();let run=null;window.__daily=[];
   const answers={
    lumen_daily_today:()=>({enabled:true,day,quest_id:${JSON.stringify(daily.id)},grid_revision:${daily.gridRevision??0},closes_at:later(),server_now:now()}),
    lumen_daily_board:()=>({day,final:false,closes_at:later(),my_run:run,general:{participants:0,top:[],me:null},friends:{participants:0,top:[],me:null}}),
    lumen_daily_week:()=>({monday:day,days:[{day,state:run?.status??'missed',final:false,run}]}),
    lumen_daily_begin:args=>({...(run??={day,status:'started',operation_id:args.p_operation_id,started_at:now()}),server_now:now(),resumed:false}),
    lumen_daily_finish:args=>(run={...run,status:args.p_status,seconds:args.p_seconds,score:args.p_seconds})};
   Object.defineProperty(window,'supabase',{configurable:true,value:{createClient(...args){const client=base.createClient(...args),rpc=client.rpc.bind(client);
    client.rpc=async(name,args={})=>{if(!answers[name])return rpc(name,args);window.__daily.push(name);return {data:answers[name](args),error:null}};return client}}});
  })()`});
  await navigateAndWait(browser,'Page.navigate',{url});
  await until(`!!window.lumenDiagnostics&&JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_ready')`,200);
  await acknowledgeLearningMilestones(evaluate);
  await until(`document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`,200);
  await evaluate(dismiss);await wait(200);
  await evaluate(WIN);await until(`window.__win.nextAt!==null`);await resultReady();
  await tapTab('rankings');
  await until(`!!document.querySelector('[data-competition-play],[data-daily-day]')`);
  await evaluate(`document.querySelector('[data-competition-play]')||[...document.querySelectorAll('[data-daily-day]')].at(-1).click()`);
  await until(`!!document.querySelector('[data-competition-play]')`);
  await evaluate(`document.querySelector('[data-competition-play]').click()`);
  await until(`document.body.classList.contains('daily-mode')&&document.querySelectorAll('#board .cell').length>0`);
  await evaluate(`document.getElementById('dailyIntro').hidden||document.getElementById('dailyIntro').click()`);await wait(300);
  await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(!m.hidden)m.click();document.querySelector('#board .cell').click()})()`);
  await until(`window.__daily.includes('lumen_daily_begin')`);await wait(300);
  if(finished){await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);await until(`window.__daily.includes('lumen_daily_finish')`);await wait(2500)}
  await tapTab('play');await wait(700);
  assert.equal(await evaluate(`document.body.classList.contains('daily-mode')`),false,'Jouer is the campaign');
  assert.equal(await evaluate(WAY_ON),'grid');
  assert.equal(await evaluate('window.__canonicalGrants'),1,'The campaign win was granted once');
 });
}finally{
 for(const script of [hook,noWorker])if(script)await send('Page.removeScriptToEvaluateOnNewDocument',script).catch(()=>{});
}
return results;
}
