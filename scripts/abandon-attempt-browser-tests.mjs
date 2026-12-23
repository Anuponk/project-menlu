// #908 · Real browser: Abandonner on a canonical quest (the window that only a
// victory used to set), persisted across reload, then expired.
import assert from 'node:assert/strict';
import {evidencePath} from './evidence-path.mjs';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,acknowledgeLearningMilestones,REPLAY_FROM_REVIEW,openV2Quest,openV2Constellation} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
const {send,evaluate,errors}=await connectBrowser(),results=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(expression,label=expression){for(let i=0;i<150;i++){if(await evaluate(expression))return;await sleep(80)}throw Error('Timed out: '+label)}
const quests=canonicalQuestList().filter(q=>q.constellationId==='real-01');
const target=quests.find(q=>q.legacyIndex===null),lastLegacy=quests.filter(q=>q.legacyIndex!==null).at(-1);
const url=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');url.searchParams.set('qa','new');
// #1115: the shipped V2 Mon ciel row of the target quest.
const selector=`#v2Sky .v2-quest-row[data-quest-id="${target.id}"]`;
const visible=id=>`(()=>{const e=document.getElementById(${JSON.stringify(id)});return !!e&&!e.hidden&&e.getClientRects().length>0})()`;
const attempt=()=>evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null')`);
const startOf=()=>evaluate(`(JSON.parse(localStorage.getItem('lumenQualifyingStartsV1')||'{}').qa||{})[${JSON.stringify(target.id)}]||null`);
async function openTarget(){
 await evaluate(`lumenDiagnostics.setupQuest(${lastLegacy.legacyIndex})`);await acknowledgeLearningMilestones(evaluate);
 assert.equal(await openV2Quest(evaluate,{constellationId:'real-01',questId:target.id}),'ok');
 await evaluate(REPLAY_FROM_REVIEW);
 await acknowledgeLearningMilestones(evaluate);
}
// V2: the qualification kicker of the game heading mirrors the V1 status.
const status=()=>evaluate(`document.querySelector('#v2PlayHead .v2-play-kicker')?.textContent||''`);
// V2: « Quitter » lives in the ••• menu and mirrors #attemptAbandon (shown, label).
const quit=async(click=false)=>{
 const offer=await evaluate(`(()=>{document.getElementById('v2PlayMore').click();const q=document.querySelector('[data-v2-menu="quit"]');return {shown:!!q&&!q.hidden&&q.getClientRects().length>0,label:q?.textContent.trim()}})()`);
 if(click&&offer.shown)await evaluate(`document.querySelector('[data-v2-menu="quit"]').click()`);
 else await evaluate(`(()=>{const m=document.getElementById('v2PlayMenu');if(m&&!m.hidden)document.getElementById('v2PlayMore').click()})()`);
 return offer;
};
try{
 await send('Page.enable');await send('Runtime.enable');
 for(const viewport of [{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  const progress={solved:Object.fromEntries(quests.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),
   canonicalQuestState:Object.fromEntries(quests.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,stars:1,badges:{},performance:{seconds:120}}])),xp:123,shards:7,badges:{}};
  const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});for(const key of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(key,'1');localStorage.setItem('lumenSound','off');`});
  await send('Page.navigate',{url:url.href});await until('!!window.lumenDiagnostics');await sleep(800);
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});

  // 1. Before the first move: leaving consumes nothing.
  await openTarget();
  assert.equal(await evaluate(visible('replayCooldownModal')),false,'a never-played window opens directly');
  assert.equal((await attempt())?.state??'READY','READY');
  assert.equal((await quit()).shown,false,'Abandonner only exists after the first move');
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  assert.equal(await startOf(),null,'leaving before the first move consumes no qualification');
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);

  // 2. First move: qualifying run, window recorded from its start.
  await evaluate('document.getElementById("attemptMask").click()');
  const live=await attempt();
  assert.equal(live.state,'RUNNING');assert.equal(live.qualifying,true);assert.equal(live.mode,'replay');
  assert.match(await status(),/Tentative qualifiante/);
  assert.equal(await startOf(),new Date(live.startedAt).toISOString(),'the window starts with the run');
  const offered=await quit();
  assert.equal(offered.shown,true,'Abandonner is offered after the first move');
  assert.equal(offered.label,'Quitter','#1008: the top action reads Quitter; its dialog names the consequences');

  // 3. Cancel: the attempt is untouched.
  await quit(true);
  assert.equal(await evaluate(visible('abandonConfirm')),true);
  const dialog=await evaluate(`({title:document.getElementById('abandonConfirmTitle').textContent,copy:document.getElementById('abandonConfirmCopy').textContent,yes:document.getElementById('abandonConfirmYes').textContent,no:document.getElementById('abandonContinue').textContent,focus:document.activeElement?.id,overflow:document.documentElement.scrollWidth>innerWidth})`);
  assert.equal(dialog.title,'Abandonner cette tentative ?');assert.match(dialog.copy,/Mon Ciel/);assert.match(dialog.copy,/1[45] min/);
  assert.equal(dialog.yes,'Abandonner et revenir au ciel');assert.equal(dialog.no,'Continuer la partie');
  assert.equal(dialog.focus,'abandonContinue','the safe choice has focus');assert.equal(dialog.overflow,false);
  if(viewport.mobile)fs.writeFileSync(evidencePath('abandon-confirm-390.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await evaluate('document.getElementById("abandonContinue").click()');
  assert.equal(await evaluate(visible('abandonConfirm')),false);
  // #925: the dialog paused the run; closing it resumes the same run once.
  await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).state==='RUNNING'`);
  const kept=await attempt();
  assert.equal(kept.attemptId,live.attemptId);assert.equal(kept.state,'RUNNING');assert.equal(kept.qualifying,true);
  assert.deepEqual(kept.board,live.board,'cancelling keeps the board');
  await quit(true);
  await evaluate(`document.getElementById('abandonConfirm').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  assert.equal(await evaluate(visible('abandonConfirm')),false,'Escape cancels');await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).state==='RUNNING'`,'Escape resumes the run');

  // 4. Confirm: closed, no resumable run, Mon Ciel on its constellation.
  await quit(true);
  await evaluate('document.getElementById("abandonConfirmYes").click()');
  await until(visible('mapModal'),'Mon Ciel opens');
  const after=await attempt();
  assert.notEqual(after?.attemptId,live.attemptId,'the abandoned run cannot be resumed');
  assert.notEqual(after?.state,'RUNNING');
  await until(`!!document.querySelector(${JSON.stringify(selector)})`,'Mon Ciel shows the quest constellation');
  assert.equal(await evaluate(`document.querySelector('#v2Sky .v2-compact-panel')?.dataset.constellationId===document.querySelector('#v2Sky .v2-compact-slide[aria-current]')?.dataset.constellationId`),true,'Mon Ciel shows the quest constellation');
  assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(selector)}+' .v2-quest-cooldown')`),true,'#1122: the row shows the running window (hourglass)');
  assert.match(await evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-label')`),/1[45] min/,'the hourglass is announced with its minutes');
  // #1284: the hourglass sits on the upper edge of its own quest's circle, clear of the
  // numeral, the four badge dots, the rank and the time, inside the page.
  assert.deepEqual(await evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(selector)}),circle=row.querySelector('.v2-quest-number'),glass=circle?.querySelector(':scope>.v2-quest-cooldown');
   if(!glass)return null;const c=circle.getBoundingClientRect(),g=glass.getBoundingClientRect();
   const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
   const numeral={left:c.left+c.width*.3,right:c.right-c.width*.3,top:c.top+c.height*.3,bottom:c.bottom-c.height*.3};
   return {touches:hit(c,g),upper:g.top<c.top+c.height/4,numeral:hit(numeral,g),
    dots:[...circle.querySelectorAll('.v2-quest-badge')].some(d=>hit(d.getBoundingClientRect(),g)),
    record:[...row.querySelectorAll('.v2-quest-rank,.v2-quest-time')].some(e=>e.getClientRects().length&&hit(e.getBoundingClientRect(),g)),
    neighbour:[...document.querySelectorAll('#v2Sky .v2-quest-number')].filter(e=>e!==circle).some(e=>hit(e.getBoundingClientRect(),g)),
    inPage:g.left>=0&&g.right<=innerWidth}})()`),
   {touches:true,upper:true,numeral:false,dots:false,record:false,neighbour:false,inPage:true},'#1284: the hourglass belongs to its quest');
  assert.equal(await startOf(),new Date(live.startedAt).toISOString(),'the abandon does not reset the window');

  // 5. Replay within the window (T+seconds ≈ T+1 min): explicit warning, non-qualifying, no badge.
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click();${REPLAY_FROM_REVIEW}`);await acknowledgeLearningMilestones(evaluate);
  assert.equal(await evaluate(visible('replayCooldownModal')),true,'the replay warns before starting');
  await evaluate('document.getElementById("replayCooldownPlay").click()');
  await evaluate('document.getElementById("attemptMask").click()');
  const replay=await attempt();
  assert.equal(replay.qualifying,false,'T+1 min: non-qualifying');
  assert.match(await status(),/Hors qualification badges — Réessaie dans 1[45] min/);
  await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()');
  await until(visible('skyReveal'),'replay victory');
  const badges=await evaluate(`lumenDiagnostics.snapshot().progress.canonicalQuestState[${JSON.stringify(target.id)}].badges||{}`);
  assert.equal(Object.values(badges).some(Boolean),false,'no badge on a run inside the window: '+JSON.stringify(badges));
  await evaluate('document.getElementById("skyRevealSky").click()');

  // 6. Reload: the window survives the document.
  await send('Page.reload',{ignoreCache:true});await until('!!window.lumenDiagnostics');await sleep(600);
  await openTarget();
  assert.equal(await evaluate(visible('replayCooldownModal')),true,'reload cannot bypass the window');
  await evaluate('document.getElementById("replayCooldownCancel").click()');

  // #1284: with Mon ciel open and untouched, the hourglass leaves when the window ends.
  await evaluate(`(()=>{const all=JSON.parse(localStorage.getItem('lumenQualifyingStartsV1'));all.qa[${JSON.stringify(target.id)}]=new Date(Date.now()-15*60000+12000).toISOString();localStorage.setItem('lumenQualifyingStartsV1',JSON.stringify(all))})()`);
  await send('Page.reload',{ignoreCache:true});await until('!!window.lumenDiagnostics');await sleep(600);
  assert.equal(await openV2Constellation(evaluate,{constellationId:'real-01'}),'detail');
  assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(selector)}+' .v2-quest-cooldown')`),true,'the window is still running');
  for(let i=0;i<50&&await evaluate(`!!document.querySelector(${JSON.stringify(selector)}+' .v2-quest-cooldown')`);i++)await sleep(500);
  assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(selector)}+' .v2-quest-cooldown')`),false,'#1284: the hourglass leaves at the end of the window');
  assert.doesNotMatch(await evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-label')`),/\d+\s*min/,'its minutes leave the label too');

  // 7. T+16 min: a new qualifying run is possible.
  await evaluate(`(()=>{const all=JSON.parse(localStorage.getItem('lumenQualifyingStartsV1'));all.qa[${JSON.stringify(target.id)}]=new Date(Date.now()-16*60000).toISOString();localStorage.setItem('lumenQualifyingStartsV1',JSON.stringify(all))})()`);
  await send('Page.reload',{ignoreCache:true});await until('!!window.lumenDiagnostics');await sleep(600);
  await openTarget();
  assert.equal(await evaluate(visible('replayCooldownModal')),false,'after 15 minutes the replay opens directly');
  await evaluate('document.getElementById("attemptMask").click()');
  assert.equal((await attempt()).qualifying,true,'T+15 min: qualifying again');
  assert.match(await status(),/Tentative qualifiante/);

  // 8. #1337: the same window on quests never solved, stored by stable id (canonical) and
  // by legacy index: hourglass at once, warning on every way back, no badge, then expiry.
  const unsolved=[target,quests.filter(q=>q.legacyIndex!==null).at(-1)];
  for(const quest of unsolved){
   const row=`#v2Sky .v2-quest-row[data-quest-id="${quest.id}"]`,at=JSON.stringify(quest.id);
   const before=quests.filter(q=>q.ordinal<quest.ordinal);
   const open={solved:Object.fromEntries(before.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),
    canonicalQuestState:Object.fromEntries(before.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,stars:1,badges:{},performance:{seconds:120}}])),xp:123,shards:7,badges:{}};
   const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(open))});for(const key of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(key,'1');localStorage.setItem('lumenSound','off');`});
   await send('Page.navigate',{url:url.href});await until('!!window.lumenDiagnostics');await sleep(800);
   await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier});
   const glass=()=>evaluate(`!!document.querySelector(${JSON.stringify(row)}+' .v2-quest-number>.v2-quest-cooldown')`);
   const started=()=>evaluate(`(JSON.parse(localStorage.getItem('lumenQualifyingStartsV1')||'{}').qa||{})[${at}]||null`);
   const launch=async()=>{assert.equal(await openV2Quest(evaluate,{constellationId:'real-01',questId:quest.id}),'ok');await acknowledgeLearningMilestones(evaluate)};
   const warned=()=>evaluate(visible('replayCooldownModal'));
   await launch();
   assert.equal(await evaluate(`document.querySelector(${JSON.stringify(row)}).dataset.state`),'ready','the quest is not solved yet');
   assert.equal(await warned(),false,'a first attempt opens directly');
   await evaluate('document.getElementById("attemptMask").click()');
   const first=await attempt();
   assert.equal(first.state,'RUNNING');assert.equal(first.qualifying,true);assert.equal(first.mode,'campaign');

   // In progress: the run is resumed, still qualifying, without hourglass nor warning.
   await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
   await until(`!!document.querySelector(${JSON.stringify(row)})`);
   assert.equal(await glass(),false,'a run in progress is not paused');
   await launch();
   assert.equal(await warned(),false,'resuming does not warn');
   assert.equal((await attempt()).attemptId,first.attemptId,'the same run is resumed');
   await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(!m.hidden)m.click()})()`);

   await quit(true);await evaluate('document.getElementById("abandonConfirmYes").click()');
   await until(visible('mapModal'),'Mon ciel opens');await until(`!!document.querySelector(${JSON.stringify(row)})`);
   assert.equal(await glass(),true,'#1337: the hourglass is on the abandoned quest at once');
   assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-quest-cooldown').length`),1,'only on that quest');
   assert.match(await evaluate(`document.querySelector(${JSON.stringify(row)}).getAttribute('aria-label')`),/1[45] min/);
   if(process.env.LUMEN_SHOTS)fs.writeFileSync(`${process.env.LUMEN_SHOTS}/sky-${viewport.width}-${quest.ordinal}.png`,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));

   // Warning from the quest; « Retour à Mon ciel » starts nothing.
   await launch();
   assert.equal(await warned(),true,'#1337: playing again warns first');
   assert.match(await evaluate(`document.getElementById('replayCooldownDelay').textContent`),/1[45] min/);
   if(process.env.LUMEN_SHOTS)fs.writeFileSync(`${process.env.LUMEN_SHOTS}/popup-${viewport.width}-${quest.ordinal}.png`,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
   await evaluate('document.getElementById("replayCooldownCancel").click()');
   assert.equal(await evaluate(visible('mapModal')),true);assert.notEqual((await attempt())?.state,'RUNNING');

   // Warning from the Jouer tab, whose board waits behind Mon ciel.
   await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
   await evaluate('document.getElementById("attemptMask").click()');
   assert.equal(await warned(),true,'#1337: the Jouer tab warns too');assert.notEqual((await attempt())?.state,'RUNNING');
   await evaluate('document.getElementById("replayCooldownCancel").click()');
   await until(visible('mapModal'),'the way back leads to Mon ciel');

   // Reload keeps both; the accepted warning is not repeated on the mask.
   await send('Page.reload',{ignoreCache:true});await until('!!window.lumenDiagnostics');await sleep(600);
   assert.equal(await openV2Constellation(evaluate,{constellationId:'real-01'}),'detail');
   assert.equal(await glass(),true,'reload keeps the hourglass');
   await launch();assert.equal(await warned(),true,'reload keeps the warning');
   await evaluate('document.getElementById("replayCooldownPlay").click()');
   await evaluate('document.getElementById("attemptMask").click()');
   assert.equal(await warned(),false,'one warning per window');
   const paused=await attempt();
   assert.equal(paused.state,'RUNNING');assert.equal(paused.qualifying,false,'as announced, the run is not qualifying');
   assert.equal(await started(),new Date(first.startedAt).toISOString(),'a non-qualifying run does not move the window');
   await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()');
   await until(visible('skyReveal'),'first victory inside the window');
   const won=await evaluate(`(()=>{const p=lumenDiagnostics.snapshot().progress;return ${quest.legacyIndex===null}?{solved:!!p.canonicalQuestState?.[${at}]?.solved,badges:p.canonicalQuestState?.[${at}]?.badges||{}}:{solved:!!p.solved?.[${quest.legacyIndex}],badges:p.performances?.[${quest.legacyIndex}]?.badges||{}}})()`);
   assert.equal(won.solved,true,'the quest is solved');
   assert.equal(Object.values(won.badges).some(Boolean),false,'no badge, as the warning says: '+JSON.stringify(won.badges));

   // Expiry while Mon ciel is in the background: gone on return, before any timer.
   const again=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(open))});for(const key of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(key,'1');localStorage.setItem('lumenSound','off');localStorage.setItem('lumenQualifyingStartsV1',JSON.stringify({qa:{[${at}]:new Date().toISOString()}}));`});
   await send('Page.navigate',{url:url.href});await until('!!window.lumenDiagnostics');await sleep(800);
   await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:again.identifier});
   assert.equal(await openV2Constellation(evaluate,{constellationId:'real-01'}),'detail');
   assert.equal(await glass(),true,'the window is running');
   await evaluate(`localStorage.setItem('lumenQualifyingStartsV1',JSON.stringify({qa:{[${at}]:new Date(Date.now()-16*60000).toISOString()}}));document.dispatchEvent(new Event('visibilitychange'))`);
   assert.equal(await glass(),false,'#1337: back in the foreground after the window, no hourglass');
   await launch();
   assert.equal(await warned(),false,'after 15 minutes the quest opens directly');
   await evaluate('document.getElementById("attemptMask").click()');
   assert.equal(await warned(),false);assert.equal((await attempt()).qualifying,true,'and qualifies again');
  }
  assert.deepEqual(errors,[]);
  results.push({viewport:viewport.width,beforeFirstMove:true,cancel:true,escape:true,abandon:true,mySky:true,replayWithinWindow:'non-qualifying',noBadge:true,reload:true,expiry:true,unsolved1337:true});
 }
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({results,errors},null,2));
 console.log(JSON.stringify(results));
}finally{await closeBrowser(send)}
