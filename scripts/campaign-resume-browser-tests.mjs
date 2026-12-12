import {revealVictoryResults} from './cdp-client.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const offlineReadyMarker=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8').match(/const OFFLINE_READY_MARKER="([^"]+)"/)[1];
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {connectBrowser,navigateAndWait,acknowledgeLearningMilestones,PENDING_VICTORY_SHOWN,openV2Constellation,openV2Quest} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
const {send,evaluate,errors}=await connectBrowser();
// #1115: the shipped V2 Mon ciel; quest rows act through the same guards as the V1 tiles.
const skyTab=()=>evaluate(`(async()=>{document.querySelector('#v2Nav [data-v2-tab="sky"]').click();await new Promise(r=>setTimeout(r,80))})()`,true);
const playTab=()=>evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
const skyBack=()=>evaluate(`(async()=>{document.querySelector('#v2Sky .v2-detail-back')?.click();await new Promise(r=>setTimeout(r,60))})()`,true);
// #1255: one screen, the constellation is a slide of the carousel.
const v2Card=id=>`#v2Sky .v2-compact-slide[data-constellation-id="${id}"]`;
const v2Row=id=>`#v2Sky .v2-quest-row[data-quest-id="${id}"]`;
let offlineAssets=false;
const appRoot=path.resolve('.');
const appServer=http.createServer((req,res)=>{
 if(offlineAssets){req.socket.destroy();return}
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(appRoot,pathname==='/'?'index.html':pathname.replace(/^\//,''));
 if(path.relative(appRoot,file).startsWith('..')||!fs.existsSync(file)){res.writeHead(404);res.end();return}
 const mime={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
 fs.createReadStream(file).pipe(res);
});
const all=canonicalQuestList(),boundary=all.find(q=>q.id==='planned-real-24-q10'),next=all.find(q=>q.ordinal===boundary.ordinal+1);
const done=all.filter(q=>q.ordinal<=boundary.ordinal),solved=Object.fromEntries(done.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1]));
const profile={solved,historyBackup:solved,badges:{},stars:{},performances:{},noHint:{},canonicalQuestState:Object.fromEntries(done.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,stars:1,badges:{}}])),daily:{dates:{},rewards:{}},challenges:{},xp:1000,shards:3,walletRevision:1,skyScore:298,skyHistoryVersion:4};
const fixture=authenticatedCampaignFixture(profile);

async function until(expression){for(let i=0;i<120;i++){if(await evaluate(expression,true))return;await new Promise(r=>setTimeout(r,100))}throw Error('Timed out '+expression+' '+JSON.stringify(await evaluate(`({message:document.getElementById('msg')?.textContent,guardians:lumenDiagnostics.snapshot().state.flat().filter(v=>v===2).length,diagnostics:localStorage.getItem('lumenCloudDiagnosticsV1'),status:document.getElementById('mobileAuthStatus')?.textContent,attempt:(()=>{const a=JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null');return a&&{questId:a.questId,state:a.state,mode:a.mode,startedAt:a.startedAt}})(),legacyIndex:lumenDiagnostics.snapshot().levelIndex,owner:localStorage.getItem('lumenCloudOwnerId'),localPerformances:lumenDiagnostics.snapshot().progress.performances})`)))}
try{
 await new Promise(resolve=>appServer.listen(0,'127.0.0.1',resolve));
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase.co*']});
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:'http://127.0.0.1:'+appServer.address().port+'/'});
 await new Promise(r=>setTimeout(r,700));
 await until(`!!window.lumenDiagnostics&&JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_ready')`);
 await acknowledgeLearningMilestones(evaluate);
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`);
 await evaluate(`document.getElementById('mobileAccount').click();document.getElementById('showAccountSyncDiagnostic').click()`);
 assert.equal(await evaluate(`document.getElementById('accountSyncDiagnosticSummary').textContent===document.getElementById('mobileAuthStatus').textContent&&document.getElementById('accountSyncDiagnosticSummary').getClientRects().length>0`),true,'Diagnostic displays the current verdict above the historical journal');
 await evaluate(`document.getElementById('closeAccountSyncDiagnostic').click();document.getElementById('mobileAccount').click()`);
 assert.equal(await evaluate(`(async()=>{const client=window.supabase.createClient();const expected=structuredClone(window.__profile);expected.xp++;return (await client.rpc('lumen_cas_profile',{p_expected:expected,p_payload:structuredClone(window.__profile)})).data;})()`,true),false,'Fixture CAS must reject a stale baseline exactly as PostgreSQL does');
 assert.deepEqual(await evaluate('lumenDiagnostics.snapshot().puz.reg'),next.reg,'Verified startup resumes Dauphin directly');
 await skyTab();
 const browsingBefore=await evaluate(`({snapshot:lumenDiagnostics.snapshot(),attempt:localStorage.getItem('lumenActiveAttemptV1')})`);
 assert.equal(await openV2Constellation(evaluate,{constellationId:next.constellationId}),'detail');
 await skyBack();
 assert.equal(await evaluate(`document.querySelector(${JSON.stringify(v2Card(next.constellationId))}).dataset.state`),'new','An unstarted canonical constellation is « À découvrir »');
 const dauphinIds=all.filter(q=>q.constellationId===next.constellationId).map(q=>q.id);
 assert.equal(await openV2Constellation(evaluate,{constellationId:next.constellationId}),'detail');
 const rowIds=()=>evaluate(`[...document.querySelectorAll('#v2Sky .v2-quest-row')].map(r=>r.dataset.questId)`);
 assert.deepEqual(await rowIds(),dauphinIds,'Dauphin shows exactly its catalogue quests');
 assert.match(await evaluate(`document.querySelector('#v2Sky .v2-detail-meta').textContent`),new RegExp('(?:^|\\D)0\\s?/\\s?'+dauphinIds.length+'\\b'),'An unstarted canonical constellation has its actual nonzero total');
 await evaluate('lumenDiagnostics.refreshSky()');
 assert.deepEqual(await rowIds(),dauphinIds,'Refresh cannot substitute Grand Chien quests');
 const dauphinLayouts=[];
 const detailLayout=()=>evaluate(`(()=>{const rows=[...document.querySelectorAll('#v2Sky .v2-quest-row')],svg=document.querySelector('#v2Sky .v2-compact-slide[aria-current] svg');
  return {rows:rows.map(r=>{const b=r.getBoundingClientRect();return {width:b.width,height:b.height,state:r.dataset.state}}),drawing:svg?svg.getBoundingClientRect().height:0,
   name:document.querySelector('#v2Sky .v2-detail-name')?.textContent,overflow:document.documentElement.scrollWidth-innerWidth}})()`);
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:viewport.width<700});
  // The quest path refits its rows after a resize (ResizeObserver): measure once settled.
  await evaluate(`new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(done,120))))`,true);
  const layout=await detailLayout();
  assert.equal(layout.name,'Dauphin');assert(layout.drawing>=30,'The constellation drawing stays legible: '+JSON.stringify(layout));
  assert(layout.rows.some(r=>r.state==='locked'),'later quests are locked');assert(layout.rows.some(r=>r.state==='ready'),'the current quest is playable');
  assert(layout.overflow<=1,'No horizontal overflow');
  dauphinLayouts.push({viewport,layout});
  const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(tmpdir(),'lumen-dauphin-detail-'+viewport.width+'.png'),Buffer.from(shot.data,'base64'));
 }
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.deepEqual(await evaluate(`({snapshot:lumenDiagnostics.snapshot(),attempt:localStorage.getItem('lumenActiveAttemptV1')})`),browsingBefore,'Browsing Dauphin must preserve the live board, progression and attempt');
 await skyBack();
 assert.equal(await evaluate(`document.getElementById('v2Sky').dataset.mode`),'compact');

 assert.equal(await openV2Constellation(evaluate,{constellationId:'real-24'}),'detail','Grand Chien keeps its detail');
 for(const {viewport,layout} of dauphinLayouts){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:viewport.width<700});
  await evaluate(`new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(done,120))))`,true);
  const reference=(await detailLayout()).rows[0];
  // Same row grid (a solved row also carries its time and badges, hence its height).
  assert(Math.abs(reference.width-layout.rows[0].width)<2,'Dauphin rows match Grand Chien: '+JSON.stringify({viewport,reference,row:layout.rows[0]}));
 }
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});

 await evaluate(`document.querySelector(${JSON.stringify(v2Row(boundary.id))}).click()`);
 await acknowledgeLearningMilestones(evaluate);
 await revealVictoryResults(evaluate);
 await evaluate(`(document.getElementById('skyReveal').hidden?document.getElementById('successNew'):document.getElementById('skyRevealNext')).click()`);
 const actual=await evaluate(`({board:lumenDiagnostics.snapshot().puz.reg,status:document.getElementById('mobileAuthStatus').textContent,completed:!!lumenDiagnostics.snapshot().progress.canonicalQuestState[${JSON.stringify(next.id)}]?.solved})`);
 assert.deepEqual(actual.board,next.reg,'Actual authenticated next action must load Dauphin quest 241');assert.equal(actual.completed,false);
 await evaluate(`document.getElementById('attemptMask').click()`);
 const attemptBefore=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))`);
 assert.equal(await evaluate(`document.getElementById('challengeBanner').hidden`),true,'Dauphin cannot display the old Grand Chien finale');
 assert.deepEqual(await evaluate(`lumenDiagnostics.snapshot().progress.performances`,true),{},'Canonical start writes no numeric performance');
 const dormantIndex=await evaluate('lumenDiagnostics.snapshot().levelIndex');
 // Simulate the previous producer at the actual dormant legacy index.
 await evaluate(`(()=>{const p=JSON.parse(localStorage.getItem('lumenProgressV1'));p.performances[${dormantIndex}]={questIndex:${dormantIndex},lastQualifiedAt:'2026-10-20T08:45:02.000Z',lastQualifiedDay:'2026-10-20'};localStorage.setItem('lumenProgressV1',JSON.stringify(p));})()`);

 await navigateAndWait({send,evaluate},'Page.reload');await new Promise(r=>setTimeout(r,700));
 await until('!!window.lumenDiagnostics');
 const restored=await evaluate(`({board:lumenDiagnostics.snapshot().puz.reg,attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))})`);
 assert.deepEqual(restored.board,next.reg,'Reload must keep the next canonical constellation instead of returning to Grand Chien');
 assert.equal(restored.attempt.attemptId,attemptBefore.attemptId,'Reload must retain the started attempt identity');
 await until(`(()=>{const d=JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1'));const i=d.findLastIndex(e=>e.event==='canonical_start_metadata_archived');return i>=0&&d.slice(i+1).some(e=>e.event==='hydration_ready')})()`);
 assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('lumenProgressV1')).performances`,true),{});
 assert.equal(await evaluate(`Object.keys(localStorage).some(k=>k.startsWith('lumenBeforeCanonicalStartMetadataLocal_')&&JSON.parse(localStorage.getItem(k)).performances?.[${dormantIndex}]?.questIndex===${dormantIndex})`),true,'Keep original polluted bytes in a verified backup');

 await evaluate(`sessionStorage.setItem('grandChienOwner','other-synthetic')`);
 await navigateAndWait({send,evaluate},'Page.reload');await new Promise(r=>setTimeout(r,900));
 await until(`!!window.lumenDiagnostics&&localStorage.getItem('lumenCloudOwnerId')==='other-synthetic'`);
 const switched=await evaluate(`({attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')),backups:Object.keys(localStorage).filter(k=>k.startsWith('lumenBeforeAccountSwitchAttempt_')).map(k=>JSON.parse(localStorage.getItem(k)))})`);
 assert.ok(switched.backups.some(a=>a.attemptId===attemptBefore.attemptId),'The old owner retains the exact saved attempt in a verified backup');
 assert.notEqual(switched.attempt.attemptId,attemptBefore.attemptId,'The second account cannot inherit the old run');

 await until(`document.getElementById('mobileAuthAction').textContent==='D'+String.fromCharCode(233)+'connexion'&&document.getElementById('retryAccountSync').hidden===true`);
 // Signed-in controls appear before verified hydration; canonical access waits for it.
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`);
 // Account switching must isolate the old attempt; explicitly enter the target
 // canonical quest through the new owner's sky before testing victory/resume.
 assert.equal(await openV2Quest(evaluate,{constellationId:next.constellationId,questId:next.id}),'ok','Canonical fixture constellation not found');
 await acknowledgeLearningMilestones(evaluate);
 await evaluate(`document.getElementById('attemptMask').click()`);
 const beforeWin=await evaluate(`({xp:window.__profile.xp,legacy:JSON.stringify(window.__profile.solved),performances:JSON.stringify(window.__profile.performances),attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).attemptId,questId:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId})`);
 assert.equal(beforeWin.questId,next.id,'The second account must enter the canonical fixture before solving');
 // Persist a solved running board without rendering a victory, then cold-reload.
 // Auth is deliberately slower than board restoration (the reported phone sequence).
 await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();const solved=s.puz.reg.map(row=>row.map(()=>0));s.puz.sol.forEach((col,row)=>solved[row][col]=2);sessionStorage.setItem('solvedBoardOnLoad',JSON.stringify(solved));})()`);
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`!document.getElementById('skyReveal').hidden`);
 const afterWin=await evaluate(`({grants:window.__canonicalGrants,xp:window.__profile.xp,legacy:JSON.stringify(window.__profile.solved),performances:JSON.stringify(window.__profile.performances),saved:!!window.__profile.canonicalQuestState[${JSON.stringify(next.id)}]?.solved,attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).attemptId})`);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='canonical_victory_failed'&&e.stage==='context')`),false,'Startup session restoration is not a storage failure');
 assert.equal(afterWin.saved,true,JSON.stringify({beforeWin,afterWin}));assert.equal(afterWin.grants,1,'Concurrent render notifications grant once');
 assert.equal(afterWin.legacy,beforeWin.legacy);assert.equal(afterWin.performances,beforeWin.performances);assert.equal(afterWin.attempt,beforeWin.attempt);
 assert(afterWin.xp>beforeWin.xp);
 assert.equal(await evaluate(`document.getElementById('skyRevealResults').hidden`),false,'Confirmed canonical rewards must be visible during celebration');
 assert.equal(await evaluate(`document.querySelectorAll('#skyRevealRewards .success-reward').length>1`),true,'First canonical success celebrates its confirmed badges as well as its star');
 // Reproduce the old client's later capture under the same already committed ID.
 const regenerated=await evaluate(`(()=>{const attempt=JSON.parse(localStorage.getItem('lumenActiveAttemptV1'));attempt.state='RUNNING';attempt.activeDuration+=60000;const [receipt]=window.__canonicalReceipts.values();const request=receipt.request||receipt;const reward=request.version===2?{facts:{...request.facts,seconds:request.facts.seconds+60}}:{badges:receipt.badges,performance:{...receipt.performance,seconds:receipt.performance.seconds+60,bestTime:receipt.performance.bestTime+60},stars:1};const entry={version:2,userId:localStorage.getItem('lumenCloudOwnerId'),operationId:request.operationId,questId:request.questId,reward,createdAt:new Date().toISOString()};sessionStorage.setItem('recreatedCaptureOnLoad',JSON.stringify({attempt,entry}));return entry;})()`);
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`!document.getElementById('skyReveal').hidden`);
 assert.equal(await evaluate('window.__canonicalGrants'),1,'Restoring the original receipt never grants twice');
 assert.equal(await evaluate('window.__profile.xp'),afterWin.xp);
 const archive=await evaluate(`(async()=>{const {createIndexedOutboxStore}=await import('/src/persistence/indexed-outbox-store.js');const rows=await createIndexedOutboxStore(indexedDB).entries('lumenCanonicalRecreatedCaptureArchiveV1:');return rows.map(([,raw])=>JSON.parse(raw));})()`,true);
 assert(archive.some(record=>JSON.stringify(record.entry)===JSON.stringify(regenerated)),'Keep exact later capture bytes with the accepted receipt');
 assert.equal(await evaluate(`Object.keys(localStorage).some(key=>key.startsWith('lumenCanonicalVictoryOutboxV2:'))`),false);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).attemptId`),beforeWin.attempt);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')).some(e=>e.event==='canonical_attempt_receipt_recovered')`),true);
 // Leave the old committed quest behind while its recognized duplicate is paused.
 const following=all.find(q=>q.ordinal===next.ordinal+1);
 await revealVictoryResults(evaluate);
 await evaluate(`(document.getElementById('skyReveal').hidden?document.getElementById('successNew'):document.getElementById('skyRevealNext')).click()`);
 await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId===${JSON.stringify(following.id)}`);
 await evaluate(`document.getElementById('attemptMask').click();const d=lumenDiagnostics.snapshot();const cell=document.querySelectorAll('#board .cell')[d.puz.sol[0]];cell.click();cell.click()`);
 const active=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))`);
 assert.equal(active.questId,following.id);assert.equal(active.board[0].filter(v=>v===2).length,1);
 const oldCapture={...regenerated,createdAt:new Date().toISOString()};
 await evaluate(`sessionStorage.setItem('recreatedCaptureOnLoad',JSON.stringify({attempt:${JSON.stringify(active)},entry:${JSON.stringify(oldCapture)},paused:true}))`);
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')).some(e=>e.event==='canonical_queued_receipt_recovered')&&document.getElementById('retryAccountSync').hidden`);
 const resumed=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))`);
 assert.equal(resumed.attemptId,active.attemptId);assert.equal(resumed.questId,following.id);assert.deepEqual(resumed.board,active.board);
 assert.equal(await evaluate('window.__canonicalGrants'),1);assert.equal(await evaluate('window.__profile.xp'),afterWin.xp);
 assert.equal(await evaluate(`!!window.__profile.canonicalQuestState[${JSON.stringify(following.id)}]?.solved`),false);
 // Earned canonical badges use the same four-slot cards; periodic legacy
 // cooldown refresh must never replace them with a dormant numeric quest.
 assert.equal(await openV2Constellation(evaluate,{constellationId:next.constellationId}),'detail');
 const expectedBadges=await evaluate(`Object.values(window.__profile.canonicalQuestState[${JSON.stringify(next.id)}].badges).filter(Boolean).length`);
 const earnedCount=()=>evaluate(`document.querySelectorAll(${JSON.stringify(v2Row(next.id)+' .v2-quest-badge.is-earned')}).length`);
 assert.equal(await earnedCount(),expectedBadges);assert(expectedBadges>0);
 assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify(v2Row(next.id)+' .v2-quest-badge')}).length`),4);
 assert.match(await evaluate(`document.querySelector('#v2Sky .v2-detail-meta').textContent`),/(?:^|\D)1\s?\/\s?10\b/);
 await new Promise(resolve=>setTimeout(resolve,16000));
 assert.equal(await earnedCount(),expectedBadges,'Cooldown refresh preserves canonical badges');
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).attemptId`),active.attemptId);
 const earnedShot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(tmpdir(),'lumen-dauphin-detail-earned.png'),Buffer.from(earnedShot.data,'base64'));
 // Actual app and worker, native Cache API/IndexedDB and network disconnection.
 // Auth and server receipts remain synthetic: this is not physical Android QA.
 await playTab();
 await until(`(async()=>{const r=await navigator.serviceWorker.ready;return !!navigator.serviceWorker.controller&&!!(await caches.match(${JSON.stringify(offlineReadyMarker)}))})()`);
 assert.equal(await evaluate(`!!localStorage.getItem('lumenOfflineVerifiedOwnerV1')`),true);
 assert.equal(await evaluate(`(async()=>!!(await caches.match(location.href)))()`,true),true,'Public document is prepared before disconnection');
 await send('Network.setBypassServiceWorker',{bypass:false});
 // DevTools' page-only emulation is insufficient for worker fetches. Also
 // reject requests at the fixture server so every fallback is genuinely cached.
 offlineAssets=true;
 await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 try{await navigateAndWait({send,evaluate},'Page.reload',{ignoreCache:false})}catch(error){throw Error(error.message+' '+JSON.stringify({errors,page:await evaluate(`({url:location.href,title:document.title,text:document.body?.innerText.slice(0,250)})`)}))}
 await until(`navigator.onLine===false&&!!document.querySelector('#board .cell')`);
 const offlineWins=[];
 for(let i=0;i<3;i++){
  if(i===2){await navigateAndWait({send,evaluate},'Page.reload');await until(`!document.getElementById('authLogout').hidden`)}
  await acknowledgeLearningMilestones(evaluate);
  if(i===0){
   await until(`!document.getElementById('authLogout').hidden`);
   await evaluate(`document.getElementById('attemptMask').click();document.getElementById('verify').click();document.getElementById('verify').click()`);
   await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).helpUses.verify===2`);
   await evaluate(`(async()=>{
    const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');
    const {walletSpendIdentity}=await import('/src/persistence/wallet-command.js');
    const box=createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Wallet'});
    if((await box.pending('other-synthetic')).length)throw Error('New verification created a wallet reservation');
    const attempt=JSON.parse(localStorage.getItem('lumenActiveAttemptV1'));
    const {operationId,request}=walletSpendIdentity('verify',attempt,1);
    await box.enqueue('other-synthetic','wallet',{request},{operationId});
   })()`,true);
   await until(`(async()=>{const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');return (await createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Wallet'}).pending('other-synthetic')).length===1})()`);
    assert.equal(await evaluate(`lumenDiagnostics.snapshot().progress.shards`),3,'The historical request remains pending before any confirmed debit');
  }
  await evaluate(`(()=>{document.getElementById('attemptMask').click();const d=lumenDiagnostics.snapshot();const solved=d.puz.reg.map(row=>row.map(()=>0));d.puz.sol.forEach((col,row)=>solved[row][col]=2);lumenDiagnostics.setBoard(solved)})()`);
  await until(PENDING_VICTORY_SHOWN);
  const id=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId`);offlineWins.push(id);
  assert.equal(await evaluate(`!!window.__profile.canonicalQuestState[${JSON.stringify(id)}]?.solved`),false,'Offline win cannot manufacture a cloud acknowledgement');
  await evaluate(`document.getElementById('skyRevealNext').click()`);
  await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId!==${JSON.stringify(id)}`);
 }
 const offlineNext=await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId`);
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).questId===${JSON.stringify(offlineNext)}`);
 assert.equal(await evaluate(`window.__canonicalGrants`),1,'No grants while disconnected');
 const checkpointCount=()=>evaluate(`(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('lumen-canonical-outbox',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});const count=await new Promise(resolve=>{const r=db.transaction('intents').objectStore('intents').count();r.onsuccess=()=>resolve(r.result)});db.close();return count})()`,true);
 const countBeforeEviction=await checkpointCount();
 await evaluate(`(async()=>{for(const key of await caches.keys())if(key.startsWith('lumen-assets-'))await (await caches.open(key)).delete('/src/campaign/catalogue.js')})()`,true);
 await send('Network.clearBrowserCache');
 await send('Page.reload',{ignoreCache:false});
 await until(`document.getElementById('localPersistenceStatus')?.textContent.includes('Chargement de Lumen incomplet')`);
 assert.equal(await evaluate(`document.getElementById('localPersistenceStatus').hidden`),false,'An evicted dependency has an explicit recovery message');
 assert.equal(await checkpointCount(),countBeforeEviction,'An incomplete cache never deletes command checkpoints');
 offlineAssets=false;
 await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`${JSON.stringify(offlineWins)}.every(id=>window.__profile.canonicalQuestState[id]?.solved)`);
 assert.equal(await evaluate(`window.__canonicalGrants`),4,'Reconnection grants each durable offline win once');
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`document.getElementById('retryAccountSync').hidden`);
 assert.equal(await evaluate(`window.__canonicalGrants`),4,'Reload does not replay rewards');
  assert.equal(await evaluate(`Number(sessionStorage.getItem('walletDebits'))`),1,'Only the historical request is debited after reconnect');
 // Completed/partial canonical-only constellations use actual quest membership,
 // even when a historical numeric slot/drawing is absent. Read-only browsing
 // and refresh must preserve the running attempt and all reward balances.
 const completeGroup=all.filter(q=>q.constellationId===next.constellationId);
 const partialGroup=all.filter(q=>q.packId===next.packId&&q.constellationId!==next.constellationId&&q.legacyIndex===null).filter(q=>q.constellationId===all.find(q=>q.ordinal>completeGroup.at(-1).ordinal)?.constellationId);
 await evaluate(`(()=>{const p=JSON.parse(sessionStorage.getItem('grandChienFixture'));for(const q of ${JSON.stringify(completeGroup)})p.canonicalQuestState[q.id]={solved:true,stars:1,badges:{speed:true}};for(const q of ${JSON.stringify(partialGroup.slice(0,2))})p.canonicalQuestState[q.id]={solved:true,stars:1,badges:{speed:true}};sessionStorage.setItem('grandChienFixture',JSON.stringify(p));sessionStorage.setItem('progressOnLoad',JSON.stringify(p))})()`);
 // #1178: the fixture installs this progression in the reloaded document.
 // Hydration moves a READY (never started) attempt off a quest the fixture just completed:
 // measure once it targets a quest still to play, so only Mon ciel rendering is under test.
 const readyAfterReload=`(()=>{const a=JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null');return !!a&&!lumenDiagnostics.snapshot().progress.canonicalQuestState[a.questId]?.solved})()`;
 await navigateAndWait({send,evaluate},'Page.reload');
 await until(`document.getElementById('retryAccountSync').hidden`);
 await until(`${readyAfterReload}&&!!window.lumenDiagnostics?.uxArrived?.()`);
 const preserved=await evaluate(`JSON.stringify({progress:lumenDiagnostics.snapshot().progress,attempt:localStorage.getItem('lumenActiveAttemptV1')})`);
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:viewport.width<700});
  assert.equal(await openV2Constellation(evaluate,{constellationId:next.constellationId}),'detail');await skyBack();
  const card=await evaluate(`(()=>{const c=document.querySelector(${JSON.stringify(v2Card(next.constellationId))});return {state:c.dataset.state,stars:c.querySelectorAll('.sky-star').length,lit:c.querySelectorAll('.sky-star.on').length,lines:c.querySelectorAll('.sky-line').length,litLines:c.querySelectorAll('.sky-line.on').length}})()`);
  assert.equal(card.state,'complete','A completed canonical-only constellation is complete');
  assert(card.stars>0);assert.equal(card.lit,card.stars);assert.equal(card.litLines,card.lines);
  // #1315: Mon ciel shows one constellation at a time; the other one is shown on request.
  assert.equal(await openV2Constellation(evaluate,{constellationId:partialGroup[0].constellationId}),'detail');
  const partial=await evaluate(`document.querySelector(${JSON.stringify(v2Card(partialGroup[0].constellationId))}).dataset.state`);
  assert.equal(partial,'active','A partly completed canonical-only constellation is in progress');
  await evaluate('lumenDiagnostics.refreshSky()');await playTab();
 }
 assert.equal(await evaluate(`JSON.stringify({progress:lumenDiagnostics.snapshot().progress,attempt:localStorage.getItem('lumenActiveAttemptV1')})`),preserved,'Rendering cannot rewrite rewards or attempt data');
 assert.deepEqual(errors,[]);
  const report={authenticatedMobile:true,grandChienToDauphin:true,canonicalReload:true,attemptIdentityPreserved:true,accountSwitchIsolated:true,canonicalBannerIsolated:true,canonicalStartMetadataArchived:true,canonicalVictoryConfirmed:true,oneGrant:true,quest:next.ordinal,solvedBoardResumedAfterAuth:true,committedReceiptResumed:true,recreatedCaptureArchived:true,oldQuestRecoveryPreservesActiveBoard:true,canonicalRewardCelebration:true,offlineWins:3,offlineReload:true,offlineVerification:true,legacyWalletDebitOnce:true,assetServerDisconnected:true,cacheEvictionFeedback:true,checkpointsPreserved:true};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{appServer.closeAllConnections();await new Promise(resolve=>appServer.close(resolve));await send('Browser.close').catch(()=>{})}

import {authenticatedCampaignFixture} from './fixtures/authenticated-campaign-browser.mjs';
