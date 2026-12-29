import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { connectBrowser, closeBrowser, acknowledgeLearningMilestones, navigateAndWait, REPLAY_FROM_REVIEW, playFromSky } from './cdp-client.mjs';
import { learningStep, dragLearningStep } from '../src/game/learning.js';
const { send, evaluate, errors } = await connectBrowser();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const results = [];
const output = process.argv[2];
const url = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const snapshot = () => evaluate('lumenDiagnostics.snapshot()');
async function ready(){
  for(let i=0;i<100;i++){
    if(await evaluate('!!window.lumenDiagnostics&&!!lumenDiagnostics.snapshot().state&&document.querySelectorAll("#board .cell").length===lumenDiagnostics.snapshot().state.flat().length')){await playFromSky(evaluate);return;} // #1115: the V2 arrival is Mon ciel; play through the Jouer tab
    await sleep(100);
  }
  throw Error('Learning app did not initialize: '+JSON.stringify(errors));
}
const point = (r,c) => evaluate(`(()=>{const x=document.querySelector('.cell[data-row="${r}"][data-col="${c}"]').getBoundingClientRect();return {x:x.left+x.width/2,y:x.top+x.height/2}})()`);
async function input(p,mobile){
  if(mobile){await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await sleep(50);await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  else {await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});}
  await sleep(40);
}
async function control(id,mobile){
 const p=await evaluate(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,hit:hit?.outerHTML,reachable:hit===e||e.contains(hit)}})()`);
 assert(p.reachable,'Real control remains reachable: '+id+' '+JSON.stringify(p));await input({x:p.x,y:p.y},mobile);
}
async function drag(cells,mobile){
  const points=[];for(const cell of cells)points.push(await point(...cell));
  if(mobile){
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});
    for(const p of points.slice(1)){await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p]});await sleep(30);}
    await sleep(200);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{
    await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...points[0]});
    for(const p of points.slice(1))await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,...p});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...points.at(-1)});
  }
  await sleep(50);
}
async function boardSettled(){
  let last='',same=0;
  for(let i=0;i<60&&same<3;i++){const rect=await evaluate('JSON.stringify(document.getElementById("board").getBoundingClientRect())');same=rect===last?same+1:0;last=rect;await sleep(50);}
}
async function geometry(){
  return evaluate(`(()=>{const rect=id=>{const r=(id==='actions'?document.querySelector('.actions'):document.getElementById(id)).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};return {board:rect('board'),coach:rect('scriptedLearn'),actions:rect('actions'),height:innerHeight,scroll:scrollY,hidden:document.getElementById('scriptedLearn').hidden}})()`);
}
try {
  await send('Page.enable');await send('Runtime.enable');
  for (const viewport of [{width:320,height:568,mobile:true},{width:360,height:640,mobile:true},{width:390,height:844,mobile:true},{width:768,height:1024,mobile:true},{width:1440,height:900,mobile:false}]) {
    await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
    await send('Emulation.setTouchEmulationEnabled',{enabled:viewport.mobile,maxTouchPoints:1});
    const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("lumenSound","off");localStorage.setItem("lumenTutorialSeen","1");localStorage.setItem("lumenPushChoice","later");localStorage.setItem("lumenInstallLater",String(Date.now()));'});
    await navigateAndWait({send,evaluate},'Page.navigate',{url});
    await sleep(1500);await ready();
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier}).catch(error=>{if(!String(error).includes('Script not found'))throw error});
    await sleep(100);
    let board=await snapshot();
    assert.equal(board.levelIndex,0);
    assert.equal(await evaluate('document.getElementById("attemptMask").hidden'),true,'First quest starts directly on the real cell');
    const untouched=JSON.stringify(board.state);
    // #1317: no reading step; the first Guardian of the one-cell territory at once.
    assert.equal(await evaluate('document.getElementById("board").dataset.learningStage'),'place');
    assert.equal(await evaluate('document.getElementById("scriptedLearnTitle").textContent'),'Un territoire, un Gardien');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("masteryLive")).visibility'),'hidden','No mastery line during the tutorial');
    await input(await point(0,0),viewport.mobile);
    assert.equal(JSON.stringify((await snapshot()).state),untouched,'Only the taught cell answers');
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("lumenActiveAttemptV1")).state'),'READY','Ignored taps cannot start the attempt');
    // #711: the tutorial blocks gameplay taps, never the full-screen account layers above it
    // (signed out on a learning account, account switch failure diagnostic).
    await evaluate('document.getElementById("signedOutScreen").hidden=false;document.body.classList.add("signed-out-neutral")');
    await control('signedOutLogin',viewport.mobile);
    assert.equal(await evaluate('document.getElementById("accountOptin").hidden'),false,'#711: Se connecter opens the sign-in dialog during the tutorial');
    await control('accountOptinClose',viewport.mobile);
    await evaluate('document.getElementById("signedOutScreen").hidden=true;document.body.classList.remove("signed-out-neutral");document.getElementById("accountSwitchHold").hidden=false;document.getElementById("accountSwitchHoldDiagnostic").hidden=false');
    await control('accountSwitchHoldDiagnostic',viewport.mobile);
    assert.equal(await evaluate('document.getElementById("accountSwitchHoldReport").hidden'),false,'#711: Diagnostic opens its report during the tutorial');
    await evaluate('document.getElementById("accountSwitchHold").hidden=true;document.getElementById("accountSwitchHoldReport").hidden=true');
    assert.equal(JSON.stringify((await snapshot()).state),untouched,'Account layers never change the learning board');
    await input(await point(2,2),viewport.mobile);
    assert.equal((await snapshot()).state[2][2],1,'The first tap marks the taught cell');
    await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await sleep(100);await ready();
    assert.equal((await snapshot()).state[2][2],1,'Half of the real cell cycle survives reload');
    await evaluate('document.getElementById("attemptMask").click()');
    const attemptId=await evaluate('JSON.parse(localStorage.getItem("lumenActiveAttemptV1")).attemptId');
    await evaluate('document.getElementById("new").click();document.getElementById("lumenConfirmYes").click()');
    assert.equal((await snapshot()).state.flat().every(value=>value===0),true,'Reset restores the first lesson step');
    assert.equal(await evaluate('JSON.parse(localStorage.getItem("lumenActiveAttemptV1")).attemptId'),attemptId,'Reset preserves the same attempt');
    assert.equal(await evaluate('document.getElementById("board").dataset.learningStage'),'place','Reset returns to the first Guardian');
    await input(await point(2,2),viewport.mobile);
    const stages=[];
    for(let action=0;action<80;action++){
      board=await snapshot();if(board.celebrated)break;
      const step=learningStep(board.puz,board.state);stages.push(step.phase);
      const forbidden=[];for(let r=0;r<5;r++)for(let c=0;c<5;c++)if(!step.cells.some(([y,x])=>r===y&&c===x))forbidden.push([r,c]);
      if(forbidden.length){const before=JSON.stringify(board.state);await input(await point(...forbidden[0]),viewport.mobile);assert.equal(JSON.stringify((await snapshot()).state),before,'Every guided step ignores out-of-zone taps');}
      const layout=await geometry();
      assert(!layout.hidden,'Guidance remains available through quest 1');
      assert(layout.coach.top>=0&&layout.coach.bottom<=layout.height+1,'Coach fits viewport');
      assert(layout.coach.bottom<=layout.board.top||layout.coach.top>=layout.board.bottom||layout.coach.right<=layout.board.left||layout.coach.left>=layout.board.right,'Coach cannot cover the board: '+JSON.stringify(layout));
      assert(layout.coach.bottom<=layout.actions.top||layout.coach.top>=layout.actions.bottom||layout.coach.right<=layout.actions.left||layout.coach.left>=layout.actions.right,'Normal controls remain visible: '+JSON.stringify(layout));
      if(step.phase==='drag'){
        const beforeScroll=layout.scroll,points=[];for(const cell of step.cells)points.push(await point(...cell));
        await evaluate('window.learningRebuild=false;window.learningObserver=new MutationObserver(r=>{if(r.some(x=>x.target.id==="board"))window.learningRebuild=true});learningObserver.observe(document.getElementById("board"),{childList:true})');
        if(viewport.mobile){
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});
          for(const p of points.slice(1)){await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p]});await sleep(30);}
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }else{
          await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...points[0]});
          for(const p of points.slice(1))await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,...p});
          await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...points.at(-1)});
        }
        await sleep(50);
        const after=await snapshot();for(const [r,c] of step.cells)assert.equal(after.state[r][c],1,'Real drag marks only expected cells');
        assert.equal(await evaluate('learningRebuild'),false);await evaluate('learningObserver.disconnect()');
        assert.equal((await geometry()).scroll,beforeScroll);
      }else{
        if(step.phase==='place'&&step.number===2&&output){const shot=await send('Page.captureScreenshot');fs.writeFileSync(path.join(path.dirname(output),`learning-${viewport.width}.png`),Buffer.from(shot.data,'base64'));}
        await input(await point(...step.cells[0]),viewport.mobile);
      }
    }
    assert.equal((await snapshot()).celebrated,true,'Normal victory ends the guided quest');
    assert.equal((await snapshot()).progress.solved[0],1);
    // #1317: the four badges are explained with the first victory, never before, and only once.
    for(let i=0;i<100&&await evaluate('document.getElementById("skyReveal").hidden');i++)await sleep(50);
    await evaluate('(()=>{const h=document.getElementById("skyReveal");if(h?.dataset.victoryPhase==="celebration")h.click()})()');await sleep(300);
    const badges=await evaluate(`(()=>{const e=document.getElementById('skyRevealBadgesIntro'),n=document.getElementById('skyRevealNext'),r=e.getBoundingClientRect(),q=n.getBoundingClientRect();return {hidden:e.hidden,text:e.textContent,left:r.left,right:r.right,height:r.height,fits:e.scrollWidth<=e.clientWidth+1,overlap:r.bottom>q.top&&q.bottom>r.top&&r.right>q.left&&q.right>r.left}})()`);
    assert(!badges.hidden&&badges.height>20&&badges.fits&&!badges.overlap&&badges.left>=0&&badges.right<=viewport.width,'Badge explanation is readable: '+JSON.stringify(badges));
    assert.match(badges.text,/Rapidité : moins de 60 secondes\. Autonomie.+Sans erreur.+Maîtrise/);
    if(output){const shot=await send('Page.captureScreenshot');fs.writeFileSync(path.join(path.dirname(output),`badges-${viewport.width}.png`),Buffer.from(shot.data,'base64'));}
    // #1316: the result screen shows at once; « Quête suivante » is its own button, as for a player.
    await evaluate('(()=>{const h=document.getElementById("skyReveal");if(h.hidden){document.getElementById("successNew").click();return}if(h.dataset.victoryPhase==="celebration")h.click();document.getElementById("skyRevealNext").click()})()');await sleep(150);
    assert.equal((await snapshot()).levelIndex,1);
    assert.equal(await evaluate('document.getElementById("attemptMask").hidden'),false,'Free quest 2 retains the ordinary start control');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("masteryLive")).visibility'),'visible','Outside the tutorial the mastery line is unchanged');
    assert.equal(await evaluate('document.getElementById("autoCross").checked'),false,'All following quests retain manual marking');
    await evaluate('document.getElementById("learningCoachDismiss").click();document.getElementById("autoCross").click();document.getElementById("manualCrossTip").hidden=true;document.getElementById("attemptMask").click()');
    await boardSettled(); // #1115: the V2 shell settles its layout after the guided quest; tap once the board stopped moving
    await input(await point(2,4),viewport.mobile);
    assert.equal((await snapshot()).state[2][4],1,'Quest 2 allows any normal first exclusion');
    await drag([[0,1],[0,2]],viewport.mobile);
    assert.equal((await snapshot()).state[0][1],1,'Real optional drag excludes cells');
    await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await ready();
    assert.equal((await snapshot()).state[0][1],1,'Free quest 2 marks survive reload');
    assert.equal(await evaluate('document.getElementById("autoCross").checked'),false,'Voluntary auto choice survives reload');
    await evaluate('document.getElementById("attemptMask").click()');
    await sleep(1200);
    await input(await point(2,4),viewport.mobile);
    assert.equal((await snapshot()).state[2][4],2,'Quest 2 free placement: '+JSON.stringify({viewport,board:await snapshot(),layout:await geometry()}));
    assert.equal(await evaluate('document.getElementById("verify").disabled'),false);
    assert.equal(await evaluate('document.getElementById("hint").getAttribute("aria-label")'),'Indice · +15 s','Quest 2 announces the only penalty');
    const shardsBeforeHint=await evaluate('lumenDiagnostics.snapshot().progress.shards||0');
    await evaluate('document.getElementById("hint").click()');await sleep(40);
    assert.equal(await evaluate('lumenDiagnostics.snapshot().progress.shards||0'),shardsBeforeHint,'Quest 2 hint never spends a shard');
    assert.match(await evaluate('document.getElementById("hintCopy").textContent'),/écarter la case surlignée.*explication plus précise/i);
    await evaluate('document.getElementById("learningCoachDismiss").click();document.getElementById("verify").click()');
    assert.match(await evaluate('document.getElementById("scriptedLearnCopy").textContent'),/5 secondes au chrono/);
    await evaluate('document.getElementById("learningCoachDismiss").click()');
    // Dismissing the verification coach after a hint changes the mobile board
    // layout. Let ResizeObserver and its following paint settle before measuring
    // native touch coordinates; otherwise the first guardian tap can miss.
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',true);
    board=await snapshot();
    for(let r=0;r<5;r++)if(board.state[r][board.puz.sol[r]]!==2){await input(await point(r,board.puz.sol[r]),viewport.mobile);await input(await point(r,board.puz.sol[r]),viewport.mobile);}
    assert.equal((await snapshot()).celebrated,true,'Quest 2 has normal victory');
    assert.equal(await evaluate('document.getElementById("successNew").textContent'),'Quête suivante');
    assert.equal(await evaluate('document.getElementById("skyRevealBadgesIntro").hidden'),true,'Explained once, not again at quest 2');
    for(let i=0;i<100&&await evaluate('document.getElementById("skyReveal").hidden');i++)await sleep(50);
    await evaluate('(()=>{const h=document.getElementById("skyReveal");if(h?.dataset.victoryPhase==="celebration")h.click();document.getElementById("skyRevealNext").click()})()');await sleep(100);
    assert.equal((await snapshot()).levelIndex,2,'Quest 3 opens without mandatory sky');
    assert.equal(await evaluate('document.getElementById("mapModal").hidden'),true);
    assert.equal(await evaluate('document.getElementById("badgeUnlockOverlay").hidden'),true,'Badge explanation is optional');
    await evaluate('document.getElementById("learningCoachDismiss").click()');
    for(const ordinal of [3,4,5]){
      assert.equal(await evaluate('document.getElementById("autoCross").checked'),false,'Voluntary choice survives each next quest');
      await evaluate('document.getElementById("learningCoachDismiss").click();document.getElementById("attemptMask").click()');
      if(ordinal===5)await evaluate('document.getElementById("autoCross").click()');
      board=await snapshot();
      for(let r=0;r<board.n;r++){
        for(let tries=0;tries<3;tries++){
          const current=await snapshot();if(current.state[r][current.puz.sol[r]]===2)break;
          await input(await point(r,current.puz.sol[r]),viewport.mobile);
        }
      }
      for(let i=0;i<100&&await evaluate('document.getElementById("skyReveal").hidden');i++)await sleep(50);
      assert.equal((await snapshot()).celebrated,true,'Normal quest '+ordinal+' victory');
      assert.equal(await evaluate('document.getElementById("mapModal").hidden'),true);
      const before=JSON.stringify((await snapshot()).progress);
      if(ordinal===4){
        await evaluate('(()=>{const h=document.getElementById("skyReveal");if(h?.dataset.victoryPhase==="celebration")h.click();document.getElementById("skyRevealSky").click()})()');
        assert.equal(await evaluate('document.getElementById("mapModal").hidden'),false,'Sky is available voluntarily');
        assert.equal(JSON.stringify((await snapshot()).progress),before,'Browsing cannot grant rewards');
        await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`); // #1115: back to the board through the V2 Jouer tab
      }else await evaluate('(()=>{const h=document.getElementById("skyReveal");if(h?.dataset.victoryPhase==="celebration")h.click();document.getElementById("skyRevealNext").click()})()');
      await sleep(120);
    }
    assert.equal((await snapshot()).levelIndex,5,'Direct chain reaches visible quest 6');
    if(await evaluate('!document.getElementById("questStart").hidden'))await control('questGo',viewport.mobile);
    assert.equal(await evaluate('document.getElementById("autoCross").checked'),false,'Quest 6 cannot revive marking');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("autoCrossWrap")).display'),'none','Retired option is invisible');
    if(await evaluate('!document.getElementById("attemptMask").hidden'))await control('attemptMask',viewport.mobile);
    await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',true);
    const sixthBefore=JSON.stringify((await snapshot()).state);
    await input(await point(0,0),viewport.mobile);
    assert.notEqual(JSON.stringify((await snapshot()).state),sixthBefore,'No obsolete checkbox lesson blocks the board');
    await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await ready();
    assert.equal(await evaluate('document.getElementById("autoCross").checked'),false,'Reload cannot reactivate a historical preference');
    // #695 through the shipped V2 Mon ciel (#1115): the completed quest row shows earned and missing badges, never a lock.
    await evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await wait(80);const sky=document.getElementById('v2Sky');if(sky.dataset.mode==='detail'){sky.querySelector('.v2-detail-back')?.click();await wait(60)}sky.querySelector('.v2-card')?.click();await wait(80)})()`,true);
    const doneRow=await evaluate(`(()=>{const r=document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]'),b=r?[...r.querySelectorAll('.v2-quest-badge')]:[];return r?{badges:b.length,locks:b.filter(x=>x.textContent.includes('🔒')).length}:null})()`);
    assert(doneRow&&doneRow.badges>0,'A completed quest row shows its badges '+JSON.stringify(doneRow));
    assert.equal(doneRow.locks,0,'Earned and missing early badges have no locks');
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]').click()`);await sleep(100);
    await evaluate(REPLAY_FROM_REVIEW);
    assert.equal(await evaluate('document.getElementById("replayCooldownModal").hidden'),false,'First-quest badges preserve the qualification cooldown');
    await evaluate('document.getElementById("replayCooldownPlay").click()');
    assert.equal((await snapshot()).replayMode,true);
    assert.equal(await evaluate('document.getElementById("scriptedLearn").hidden'),true,'Ordinary replay has no imposed lesson');

    assert.equal(await evaluate('document.getElementById("learningSkip").hidden'),true,'First-time learning never exposes skip');
    const returnQuest=(await snapshot()).levelIndex;
    await evaluate('localStorage.setItem("lumenTutorialCompletedV1","1");document.getElementById("replayLearning").click()');
    await sleep(80);
    const beforeSkip=await evaluate('JSON.stringify((()=>{const p=lumenDiagnostics.snapshot().progress;return {solved:p.solved,badges:p.badges,shards:p.shards}})())');
    assert.equal(await evaluate('document.getElementById("learningSkip").hidden'),false,'Completed learner may skip a voluntary learning replay');
    assert.notEqual(await evaluate('document.getElementById("board").dataset.learningStage'),'complete','Replay is actively teaching before skip');
    await evaluate('document.getElementById("learningSkip").click()');
    await sleep(80);
    const afterSkip=await snapshot();
    assert.equal(afterSkip.levelIndex,returnQuest,'Skip returns to the original quest');
    if(returnQuest<=1)assert.equal(afterSkip.replayMode,true,'Completed learning quests return as ordinary replays');
    assert.equal(await evaluate('document.getElementById("scriptedLearn").hidden'),true,'Skip exits the learning UI');
    assert.equal(await evaluate('JSON.stringify((()=>{const p=lumenDiagnostics.snapshot().progress;return {solved:p.solved,badges:p.badges,shards:p.shards}})())'),beforeSkip,'Skip must not award progress, badges or shards');
    // #1317: once the first-grid tutorial is skipped, quest 1 is an ordinary quest, after a reload too.
    const skipped=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("lumenSound","off");localStorage.setItem("lumenTutorialSeen","1");localStorage.setItem("lumenPushChoice","later");localStorage.setItem("lumenInstallLater",String(Date.now()));localStorage.setItem("lumenSkipFirstGridTutorial","1");'});
    await navigateAndWait({send,evaluate},'Page.navigate',{url});await sleep(800);await ready();
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:skipped.identifier}).catch(error=>{if(!String(error).includes('Script not found'))throw error});
    const skippedBoard=await snapshot();
    assert.equal(skippedBoard.levelIndex,0);assert.equal(skippedBoard.state.flat().every(value=>value===0),true);
    assert.equal(await evaluate('document.getElementById("scriptedLearn").hidden'),true,'Skipped tutorial: no coach');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("masteryLive")).visibility'),'visible','Skipped tutorial: usual mastery line');
    await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:true});await sleep(300);await ready();
    assert.equal(await evaluate('document.getElementById("scriptedLearn").hidden'),true,'Reload does not bring the coach back');
    assert.equal(await evaluate('document.querySelectorAll("#board .cell").length'),skippedBoard.state.flat().length,'Grid unchanged');
    results.push({viewport,stages,realDrag:true,reload:true,reset:true,optionalQuest2Drag:true,partialQuest2Reload:true,freeQuest2:true,directQuest3:true,freeReplay:true,firstTimerNoSkip:true,completedReplaySkip:true,skippedTutorial:true});

  }
  assert.deepEqual(errors,[]);
  const report={results,uncaughtErrors:errors};if(output)fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}
