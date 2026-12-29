// Isolated browser + simulated Auth/RPC. No real accounts or mail requests.
import {REPLAY_FROM_REVIEW} from './cdp-client.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {verifyWalletAndOfflineFlow} from './wallet-flow-browser.mjs';
import {verifyPrivacyRequests,verifyBundledLibraries} from './privacy-browser.mjs';
import {verifyCompletedQuestHold} from './completed-quest-hold-browser.mjs';
import {verifyQuotaRecovery} from './quota-recovery-browser.mjs';
import {verifyTransactionalCommandCache} from './transactional-command-cache-browser.mjs';
import {verifyDomainReplay} from './domain-replay-browser.mjs';
import {verifyHistoricalClaim} from './historical-claim-browser.mjs';
import {verifyPlayerFavorableRecovery} from './player-favorable-browser.mjs';
import {connectBrowser,navigateAndWait,acknowledgeLearningMilestones,openV2Quest} from './cdp-client.mjs';
const {send,evaluate,errors}=await connectBrowser();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const navigate=(method,params)=>navigateAndWait({send,evaluate},method,params);
// A sign-out or reload can swap the document between two polls: retry a transient
// evaluation error instead of failing; the condition must still hold before the deadline.
async function until(expression){let lastError=null;for(let i=0;i<100;i++){try{if(await evaluate(expression))return;lastError=null}catch(error){lastError=error}await sleep(100)}if(lastError)throw lastError;throw Error('Timed out: '+expression+' '+JSON.stringify(await evaluate(`({calls:window.__authCalls,status:document.getElementById('mobileAuthStatus')?.textContent,emailStatus:document.getElementById('accountEmailStatus')?.textContent,diagnostics:localStorage.getItem('lumenCloudDiagnosticsV1')})`)))}
const url=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');
const fixture=`
localStorage.setItem('lumenSound','off');
window.__authCalls=[];
window.__fixtureLedgerWrites=0;window.__fixtureSnapshotWrites=0;
window.__fixtureLedgerAttempts=0;
window.__diagnosticRows=JSON.parse(sessionStorage.getItem('fixtureDiagnosticRows')||'[]');
window.__fixtureCommandReceipts=new Map();
window.__fixtureLegacyReceipts=new Map();window.__fixtureLegacyWrites=0;window.__fixtureLegacyAttempts=0;
const isolatedRecovery=sessionStorage.getItem('fixtureIsolatedRecovery')==='1';
const confirmedSignup=sessionStorage.getItem('fixtureSignupSnapshotUnavailable')==='1';
window.__fixtureProfile={solved:{},historyBackup:{},badges:{},stars:{},noHint:{},performances:{},canonicalQuestState:{},daily:{},challenges:{},shards:3,xp:0,skyScore:0,skyHistoryVersion:4,legacyReceipt:'cloud'};
const savedRetryServer=JSON.parse(sessionStorage.getItem('fixtureRetryServer')||'null');
if(savedRetryServer){
 window.__fixtureProfile=savedRetryServer.profile;
 window.__fixtureLegacyReceipts=new Map(savedRetryServer.legacyReceipts);
 window.__fixtureCommandReceipts=new Map(savedRetryServer.canonicalReceipts);
 window.__fixtureLegacyWrites=savedRetryServer.legacyWrites;
 window.__fixtureLedgerWrites=savedRetryServer.canonicalWrites;
}
window.__persistFixtureServer=()=>{
 if(sessionStorage.getItem('fixtureRetryPersist')==='1')sessionStorage.setItem('fixtureRetryServer',JSON.stringify({
  profile:window.__fixtureProfile,legacyReceipts:[...window.__fixtureLegacyReceipts],canonicalReceipts:[...window.__fixtureCommandReceipts],
  legacyWrites:window.__fixtureLegacyWrites,canonicalWrites:window.__fixtureLedgerWrites
 }));
};
if(isolatedRecovery){
 if(!savedRetryServer)window.__fixtureProfile.legacyVictoryRevision=1;
 sessionStorage.setItem('fixtureIsolatedLoads',String(Number(sessionStorage.getItem('fixtureIsolatedLoads')||0)+1));
 localStorage.setItem('lumenCloudOwnerId','fixture-player');
 // Isolate the historical authority refusal. Unreceipted currency differences
 // have an earlier protected hold and their own wallet regression coverage.
 if(!savedRetryServer)localStorage.setItem('lumenProgressV1',JSON.stringify({...window.__fixtureProfile,solved:{1:1}}));
}
window.supabase={createClient(url,key,options){
 // Model the SDK's default writable-storage probe: a full but readable store
 // otherwise falls back to memory and hides an existing persisted session.
 const memory=new Map(),storage=options?.auth?.storage||(sessionStorage.getItem('fixtureAuthQuota')==='1'?{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}:localStorage);
 let session=JSON.parse(storage.getItem('fixtureAuthSession')||'null'),callback=()=>{};
 const set=(event,value)=>{session=value;storage.setItem('fixtureAuthSession',JSON.stringify(value));callback(event,value)};
 window.__emitAuthEvent=event=>set(event,session);
 return {rpc:async(name,args)=>{
  if(name==='lumen_diagnostic_preference'){
   if(typeof args?.p_enabled==='boolean')sessionStorage.setItem('fixtureDiagnosticConsent',String(args.p_enabled));
   const enabled=sessionStorage.getItem('fixtureDiagnosticConsent')==='true';
   if(!enabled){window.__diagnosticRows=[];sessionStorage.removeItem('fixtureDiagnosticRows')}
   return {data:{enabled,since:new Date().toISOString(),purpose:'534-v1'},error:null};
  }
  if(name==='lumen_record_diagnostics'){
   const allowed=sessionStorage.getItem('fixtureDiagnosticConsent')==='true';
   if(allowed)for(const event of args.p_events)if(!window.__diagnosticRows.some(row=>row.id===event.id))window.__diagnosticRows.push(structuredClone(event));
   sessionStorage.setItem('fixtureDiagnosticRows',JSON.stringify(window.__diagnosticRows));
   return {data:{disabled:!allowed,accepted:allowed?args.p_events.map(e=>e.id):[]},error:null};
  }
  if(name==='lumen_wallet_command_version')return {error:{code:'PGRST202'},status:404};
  if(confirmedSignup&&args?.p_expected_user_id==='fixture-signup'){
   if(name==='lumen_restore_profile')return {data:JSON.parse(sessionStorage.getItem('fixtureSignupProfile')),error:null};
   if(name==='lumen_initialize_profile'){
    const count=Number(sessionStorage.getItem('fixtureSignupInitializations')||0)+1;
    sessionStorage.setItem('fixtureSignupInitializations',String(count));
    if(!sessionStorage.getItem('fixtureSignupProfile'))sessionStorage.setItem('fixtureSignupProfile',JSON.stringify(args.p_payload));
    return {data:JSON.parse(sessionStorage.getItem('fixtureSignupProfile')),error:null};
   }
  }
  if(!isolatedRecovery)return name==='lumen_restore_profile'?{data:null,error:{message:'simulated restore outage'}}:{data:[],error:null};
  if(name==='lumen_restore_profile')return {data:structuredClone(window.__fixtureProfile),error:null};
  if(name==='lumen_reconcile_acquisitions')return {error:{code:'PGRST202'},status:404};
  if(['lumen_commit_legacy_command','lumen_get_legacy_command'].includes(name)&&args.p_expected_user_id!=='fixture-player')return {data:null,error:{code:'42501'},status:403};
  if(name==='lumen_legacy_command_version')return {data:1,error:null};
  if(name==='lumen_get_legacy_command')return {data:window.__fixtureLegacyReceipts.get(args.p_operation_id)??null,error:null};
  if(name==='lumen_commit_legacy_command'){
   window.__fixtureLegacyAttempts++;
   if(window.__fixtureLegacyError)return {data:null,error:{code:window.__fixtureLegacyError},status:401};
   const request={version:1,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts};
   const prior=window.__fixtureLegacyReceipts.get(args.p_operation_id);
   if(prior&&JSON.stringify(prior.request)!==JSON.stringify(request))return {data:null,error:{code:'22023'},status:400};
   if(!prior){
    const {applyLegacyVictory,legacyVictoryRules}=await import('/src/campaign/legacy-victory.js');
    const index=legacyVictoryRules().find(q=>q.questId===args.p_quest_id).index;
    const outcome=applyLegacyVictory(window.__fixtureProfile,index,args.p_facts);
    window.__fixtureProfile.legacyVictoryRevision=(window.__fixtureProfile.legacyVictoryRevision||0)+1;
    window.__fixtureLegacyReceipts.set(args.p_operation_id,{request,outcome,recordedAt:new Date().toISOString()});
    window.__fixtureLegacyWrites++;window.__persistFixtureServer();
   }
   if(window.__fixtureLegacyLost)throw Error('simulated lost response after commit');
   return {data:window.__fixtureLegacyReceipts.get(args.p_operation_id),error:null};
  }
  if(['lumen_commit_canonical_command','lumen_get_canonical_command','lumen_commit_quest_command','lumen_get_quest_command','lumen_get_quest_command_verified'].includes(name)&&args.p_expected_user_id!=='fixture-player')return {data:null,error:{code:'42501'},status:403};
  if(name==='lumen_get_quest_command_verified'){
   const receipt=window.__fixtureCommandReceipts.get(args.p_operation_id);
   const data=receipt?.request?receipt:receipt?{request:receipt,outcome:{newlyCompleted:receipt.newlyCompleted},recordedAt:receipt.recordedAt}:null;
   return {data:{version:1,receipt:data,profile:data?structuredClone(window.__fixtureProfile):null},error:null};
  }
  if(name==='lumen_get_quest_command'){
   const receipt=window.__fixtureCommandReceipts.get(args.p_operation_id);
   return {data:receipt?.request?receipt:receipt?{request:receipt,outcome:{newlyCompleted:receipt.newlyCompleted},recordedAt:receipt.recordedAt}:null,error:null};
  }
  if(name==='lumen_commit_quest_command'){
   window.__fixtureLedgerAttempts++;
   if(window.__fixtureLedgerError)return {data:null,error:{code:window.__fixtureLedgerError},status:401};
   if(!window.__fixtureCommandReceipts.has(args.p_operation_id)){
    const {applyQuestVictory}=await import('/src/campaign/quest-victory.js');
    const {canonicalQuestById}=await import('/src/campaign/canonical-quests.js');
    const outcome=applyQuestVictory(window.__fixtureProfile,canonicalQuestById(args.p_quest_id),args.p_facts);
    window.__fixtureCommandReceipts.set(args.p_operation_id,{request:{version:2,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts},outcome,recordedAt:new Date().toISOString()});
    window.__fixtureLedgerWrites++;window.__persistFixtureServer();
   }
   return {data:{profile:structuredClone(window.__fixtureProfile)},error:null};
  }
  if(name==='lumen_canonical_command_version')return {data:1,error:null};
  if(name==='lumen_get_canonical_command')return {data:window.__fixtureCommandReceipts.get(args.p_operation_id)??null,error:null};
  if(name==='lumen_cas_profile'){window.__fixtureSnapshotWrites++;return {data:null,error:{code:'22023',message:'legacy victory command required; preserve pending data and update client'}};}
  if(name==='lumen_commit_canonical_victory'||name==='lumen_commit_canonical_command'){
   window.__fixtureLedgerAttempts++;
   if(window.__fixtureLedgerError)return {data:null,error:{code:window.__fixtureLedgerError,message:'simulated rejection'},status:401};
   window.__fixtureLedgerWrites++;
   const fresh=!window.__fixtureProfile.canonicalQuestState[args.p_quest_id]?.solved;
   const prior=window.__fixtureProfile.canonicalQuestState[args.p_quest_id];
   window.__fixtureProfile.canonicalQuestState[args.p_quest_id]={...prior,solved:true,stars:1,badges:{...prior?.badges,...args.p_badges},performance:prior?.performance??args.p_performance};
   if(fresh)window.__fixtureProfile.xp+=15;
   if(name==='lumen_commit_canonical_command')window.__fixtureCommandReceipts.set(args.p_operation_id,{version:1,operationId:args.p_operation_id,questId:args.p_quest_id,badges:args.p_badges,performance:args.p_performance,newlyCompleted:fresh,recordedAt:new Date().toISOString()});
   return {data:{profile:structuredClone(window.__fixtureProfile),newlyCompleted:fresh},error:null};
  }
  return {data:[],error:null};
 },auth:{
 getSession:async()=>{
  if(sessionStorage.getItem('fixtureDelaySessionRestore')==='1'||
     (confirmedSignup&&window.__authCalls.includes('signup'))){
   window.__sessionRestoreWaiting=true;
   await new Promise(resolve=>{window.__completeSessionRestore=resolve});
  }
  return {data:{session}};
 },onAuthStateChange(fn){callback=fn},
 // #876: the direct Google sign-in hands an identity token and a nonce to Supabase.
 signInWithIdToken:async(args)=>{(window.__idTokenCalls??=[]).push({provider:args.provider,token:args.token,nonce:args.nonce,keys:Object.keys(args).sort().join()});
  if(sessionStorage.getItem('fixtureIdTokenRefused')==='1')return {data:{session:null},error:{message:'refused',status:400}};
  window.__authCalls.push('id_token');set('SIGNED_IN',{user:{id:'fixture-player'}});return {data:{session},error:null}},
 signInWithOAuth:async(args)=>{window.__authCalls.push('oauth:'+args.provider);return {error:null}},
 signInWithPassword:async()=>{window.__authCalls.push('password');set('SIGNED_IN',{user:{id:'fixture-player'}});return {data:{session},error:null}},
 verifyOtp:async(args)=>{
  if(sessionStorage.getItem('fixtureVerifyExpired')==='1'){window.__authCalls.push('expired');return {error:{code:'otp_expired',message:'Email link is invalid or has expired',status:403}}}
  if(args?.type==='signup'){window.__authCalls.push('signup');set('SIGNED_IN',{user:{id:confirmedSignup?'fixture-signup':'fixture-player'}});return {data:{session},error:null}}
  window.__authCalls.push('recovery');set('PASSWORD_RECOVERY',{user:{id:'fixture-player'}});return {error:null}},
 updateUser:async(value)=>{
  if(sessionStorage.getItem('fixtureUpdateFailOnce')==='1'){sessionStorage.removeItem('fixtureUpdateFailOnce');window.__authCalls.push('password_update_failed');return {error:{name:'AuthRetryableFetchError',status:0}}}
  window.__authCalls.push('password_update');return {error:null}},
 signOut:async(options)=>{window.__authCalls.push(options.scope);set('SIGNED_OUT',null);return {error:null}}
 }};
}};
`;
const results=[];
// Wins still queued on this device for the fixture player, read from both durable stores.
const queuedWins=()=>evaluate(`(async()=>{
 const {createDurableCanonicalVictoryOutbox:outbox}=await import('/src/persistence/durable-canonical-outbox.js');
 const ids=async options=>(await outbox(localStorage,options).pending('fixture-player')).map(entry=>entry.questId);
 return {legacy:await ids({namespace:'Legacy'}),canonical:await ids()};
})()`,true);
async function verifyIsolatedRecovery(){
 const quest=canonicalQuestList().find(q=>q.legacyIndex===null);assert.ok(quest);
 // #1541: this simulated server forgets its receipts at each load, unlike the real database. A win still
 // queued from an earlier scenario would be granted again here and change what the two profiles share.
 assert.deepEqual(await queuedWins(),{legacy:[],canonical:[]},'No queued win may enter the isolated recovery');
 await evaluate(`sessionStorage.setItem('fixtureIsolatedRecovery','1');localStorage.setItem('fixtureAuthSession',JSON.stringify({user:{id:'fixture-player'}}));localStorage.removeItem('lumenCloudDiagnosticsV1')`);
 await navigate('Page.reload');
 await until(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_partial_reconciliation_pending')`);
 const before=await evaluate(`({local:localStorage.getItem('lumenProgressV1'),loads:sessionStorage.getItem('fixtureIsolatedLoads'),snapshots:window.__fixtureSnapshotWrites})`);
 assert.equal(before.snapshots,1,'The protected CAS is refused once without a fallback write');
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='hydration_reconciliation'&&e.reason==='legacy_command_required')`),true);
 const recorded=JSON.parse(await evaluate(`localStorage.getItem('lumenCloudDiagnosticsV1')`));
 // #1476: sometimes without its field in CI, cause unknown. The whole sequence is told next time.
 // #1541: the field names come from the two profiles compared at that moment. With the sequence, the next
 // failure also tells which fields differ between this device and the simulated server (names only).
 if(!recorded.find(e=>e.event==='hydration_reconciliation'&&e.reason==='legacy_command_required').fields?.length)console.log('diagnostics:',JSON.stringify(recorded.map(({event,reason,fields,stage,result,at})=>({event,reason,fields,stage,result,at}))),
  'differences:',await evaluate(`(()=>{const local=JSON.parse(localStorage.getItem('lumenProgressV1')||'{}'),server=window.__fixtureProfile||{};return JSON.stringify({differ:[...new Set([...Object.keys(local),...Object.keys(server)])].filter(key=>JSON.stringify(local[key])!==JSON.stringify(server[key])),snapshots:window.__fixtureSnapshotWrites,loads:sessionStorage.getItem('fixtureIsolatedLoads'),owner:localStorage.getItem('lumenCloudOwnerId')})})()`));
 assert.deepEqual(recorded.find(e=>e.event==='hydration_reconciliation'&&e.reason==='legacy_command_required').fields,['solved'],'Mobile diagnostic identifies the protected difference without including progress values');
 await evaluate(`(async()=>{
  const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');
  await createDurableCanonicalVictoryOutbox(localStorage).enqueue('fixture-player',${JSON.stringify(quest.id)},{badges:{autonomy:true},performance:{seconds:20,assisted:false}},{operationId:'isolated-browser-'+Date.now()});
  window.dispatchEvent(new Event('online'));
 })()`,true);
 await until(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='canonical_outbox_isolated_recovered')`);
 const after=await evaluate(`(async()=>({local:localStorage.getItem('lumenProgressV1'),loads:sessionStorage.getItem('fixtureIsolatedLoads'),snapshots:window.__fixtureSnapshotWrites,commits:window.__fixtureLedgerWrites,serverXp:window.__fixtureProfile.xp,serverReceipt:window.__fixtureProfile.legacyReceipt,status:document.getElementById('mobileAuthStatus').textContent,pending:(await (await import('/src/persistence/durable-canonical-outbox.js')).createDurableCanonicalVictoryOutbox(localStorage).pending('fixture-player')).length}))()`,true);
 assert.equal(after.local,before.local,'Preserve the divergent local save byte for byte');
 assert.equal(after.loads,before.loads,'No full-hydration reload loop');
 assert.equal(after.snapshots,before.snapshots,'No full-profile write during isolated recovery');
 assert.equal(after.commits,1);assert.equal(after.pending,0);assert.equal(after.serverXp,15);assert.equal(after.serverReceipt,'cloud');
 assert.equal(await evaluate('window.__fixtureCommandReceipts.size'),1,'V2 recovery uses the receipt protocol');
 assert.ok(await evaluate("[...window.__fixtureCommandReceipts.keys()][0].startsWith('isolated-browser-')"),'Preserve queued operation identity through the UI adapter');
 assert.ok(after.status.includes('sauvegarde à resynchroniser'),'Do not label a partial recovery fully synced');
 // An expired session pauses the persisted badge replay; a verified token
 // refresh must release only auth holds, without a full-profile replacement.
 await evaluate(`(async()=>{
  window.__fixtureLedgerError='PGRST301';
  const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');
  await createDurableCanonicalVictoryOutbox(localStorage).enqueue('fixture-player',${JSON.stringify(quest.id)},{badges:{speed:true},performance:{seconds:15}},{operationId:'auth-browser-'+Date.now()});
  window.dispatchEvent(new Event('online'));
 })()`,true);
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('Session à renouveler')`);
 const attempts=await evaluate('window.__fixtureLedgerAttempts');
 await evaluate(`window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('online'))`);await sleep(200);
 assert.equal(await evaluate('window.__fixtureLedgerAttempts'),attempts,'No automatic RPC loop while auth is paused');
 await evaluate(`window.__fixtureLedgerError=null;window.__emitAuthEvent('TOKEN_REFRESHED')`);
 await until('window.__fixtureLedgerWrites===2');
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('sauvegarde à resynchroniser')`);
 assert.equal(await evaluate('window.__fixtureProfile.xp'),15,'Badge replay cannot award XP again');
 assert.equal(await evaluate(`localStorage.getItem('lumenProgressV1')`),before.local);
 assert.equal(await evaluate('window.__fixtureSnapshotWrites'),before.snapshots);
 assert.equal(await evaluate(`sessionStorage.getItem('fixtureIsolatedLoads')`),before.loads);
 // Historical commands now share the same isolated recovery boundary. This is
 // a simulated transaction transport; SQL behavior has its own real-PG gate.
 const legacy=canonicalQuestList().find(q=>q.legacyIndex===0);assert.ok(legacy);
 await evaluate(`(async()=>{
  window.__fixtureLegacyLost=true;
  const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');
  const facts={seconds:45,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-10-19',qualifiedAt:'2026-10-19T10:00:00.000Z'};
  await createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Legacy'}).enqueue('fixture-player',${JSON.stringify(legacy.id)},{facts},{operationId:'isolated-legacy-browser-reset-0'});
  window.dispatchEvent(new Event('online'));
 })()`,true);
 await until(`JSON.parse(localStorage.getItem('lumenCloudDiagnosticsV1')||'[]').some(e=>e.event==='legacy_outbox_isolated_recovered')`);
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('sauvegarde à resynchroniser')`);
 assert.equal(await evaluate('window.__fixtureLegacyWrites'),1);
 assert.equal(await evaluate('window.__fixtureLegacyReceipts.size'),1);
 assert.equal(await evaluate('window.__fixtureProfile.performances[0].attempts'),1);
 assert.equal(await evaluate('window.__fixtureProfile.xp'),30);
 assert.equal(await evaluate(`(async()=> (await (await import('/src/persistence/durable-canonical-outbox.js')).createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Legacy'}).pending('fixture-player')).length)()`,true),0);
 await evaluate(`(async()=>{
  window.__fixtureLegacyLost=false;window.__fixtureLegacyError='PGRST301';
  const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');
  const facts={seconds:65,assistanceUsed:true,mistakeCommitted:false,qualifying:false,hintUsed:true,challengeFailed:false,qualifiedDay:'2026-10-19',qualifiedAt:'2026-10-19T10:00:00.000Z'};
  await createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Legacy'}).enqueue('fixture-player',${JSON.stringify(legacy.id)},{facts},{operationId:'isolated-legacy-browser-reset-1'});
  window.dispatchEvent(new Event('online'));
 })()`,true);
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('Session à renouveler')`);
 const legacyAttempts=await evaluate('window.__fixtureLegacyAttempts');
 await evaluate(`window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('online'))`);await sleep(200);
 assert.equal(await evaluate('window.__fixtureLegacyAttempts'),legacyAttempts);
 await evaluate(`window.__fixtureLegacyError=null;window.__emitAuthEvent('TOKEN_REFRESHED')`);
 await until('window.__fixtureLegacyWrites===2');
 await until(`document.getElementById('mobileAuthStatus').textContent.includes('sauvegarde à resynchroniser')`);
 assert.equal(await evaluate('window.__fixtureLegacyReceipts.size'),2);
 assert.equal(await evaluate('window.__fixtureProfile.performances[0].attempts'),2);
 assert.equal(await evaluate('window.__fixtureProfile.xp'),30);
 assert.equal(await evaluate(`localStorage.getItem('lumenProgressV1')`),before.local);
 assert.equal(await evaluate('window.__fixtureSnapshotWrites'),before.snapshots);
 assert.equal(await evaluate(`sessionStorage.getItem('fixtureIsolatedLoads')`),before.loads);
 // The end-of-grid button must recover a blocked baseline through the same
 // durable, fresh-hydration path as the account menu.
 // This scenario crosses reloads: its simulated server must keep receipts, just like the real database.
 const writesBeforeRetry=await evaluate(`sessionStorage.setItem('fixtureRetryPersist','1');window.__persistFixtureServer();window.__fixtureLegacyWrites`);
 const receiptsBeforeRetry=await evaluate('window.__fixtureLegacyReceipts.size');
 const retryIndex=await evaluate(`lumenDiagnostics.setupQuest(5);document.getElementById('attemptMask').click();lumenDiagnostics.snapshot().levelIndex`);
 const retryQuest=canonicalQuestList().find(q=>q.legacyIndex===retryIndex);assert(retryQuest);
 // Respect the catalogue/access gate: setupQuest may redirect a locked quest.
 await evaluate(`const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.reg.map((row,r)=>row.map((_,c)=>s.puz.sol[r]===c?2:0)))`);
 await until(`!!document.querySelector('#msg button')`);
 const pendingWin=await evaluate(`(async()=>{const {createDurableCanonicalVictoryOutbox}=await import('/src/persistence/durable-canonical-outbox.js');return (await createDurableCanonicalVictoryOutbox(localStorage,{namespace:'Legacy'}).pending('fixture-player')).find(e=>e.questId===${JSON.stringify(retryQuest.id)})})()`,true);
 assert(pendingWin,'The solved board is durable before retry');
 const epoch=await evaluate('performance.timeOrigin');
 await evaluate(`document.querySelector('#msg button').click()`);
 await until(`performance.timeOrigin!==${epoch}&&!!window.lumenDiagnostics`);
 await until(`window.__fixtureLegacyReceipts?.has(${JSON.stringify(pendingWin.operationId)})`);
 const restoredWin=await evaluate(`({receipts:[...window.__fixtureLegacyReceipts.values()],writes:window.__fixtureLegacyWrites,performance:window.__fixtureProfile.performances[${retryIndex}]})`);
 assert.equal(restoredWin.writes,writesBeforeRetry+1);assert.equal(restoredWin.receipts.length,receiptsBeforeRetry+1);
 const confirmedWin=restoredWin.receipts.find(receipt=>receipt.request.operationId===pendingWin.operationId);assert(confirmedWin);
 assert.deepEqual(confirmedWin.request.facts,pendingWin.reward.facts);
 assert.equal(confirmedWin.request.operationId,pendingWin.operationId);
 assert.equal(restoredWin.performance.attempts,1,'End-of-grid retry grants and counts the saved run once');
 // #1541, the cause of the rare failure: the server receipt comes before the device has erased its two
 // copies of the queued win (localStorage, then IndexedDB). Leaving now could keep the second copy, which
 // the next viewport replayed on a fresh simulated server: quest 2 solved on both sides, no field to name.
 for(let i=0;i<100&&(await queuedWins()).legacy.length;i++)await sleep(50);
 assert.deepEqual((await queuedWins()).legacy,[],'The restored win is acknowledged in both local stores');
 await evaluate(`sessionStorage.removeItem('fixtureIsolatedRecovery');localStorage.removeItem('fixtureAuthSession');sessionStorage.removeItem('fixtureRetryPersist');sessionStorage.removeItem('fixtureRetryServer');`);
 return true;
}
// #876: direct Google sign-in in the real page, as a guest. Google's script is replaced
// by a stand-in that records what Lumen asks of it; no request leaves for Google.
async function verifyGoogleDirect(){
 const earlier=await evaluate('JSON.stringify(window.__authCalls)');
 const state=()=>evaluate(`(()=>{const id=x=>document.getElementById(x);return {box:!id('accountOptin').hidden,panel:!id('accountGoogleDirect').hidden,
  own:!id('accountOptinEnable').hidden,ownShown:getComputedStyle(id('accountOptinEnable')).display!=='none',official:!!id('fakeGoogleButton'),status:id('accountGoogleStatus').textContent,
  scripts:[...document.scripts].filter(x=>x.src.includes('google')).length,overflow:document.documentElement.scrollWidth>innerWidth,
  fits:!id('fakeGoogleButton')||id('fakeGoogleButton').getBoundingClientRect().bottom<=innerHeight}})()`);
 const ask=()=>evaluate(`document.getElementById('mobileAuthAction').click();document.getElementById('accountOptinEnable').click()`);
 const answer=token=>evaluate(`window.__gis.at(-1).callback({credential:${JSON.stringify(token)}})`,true);
 await evaluate(`delete window.__idTokenCalls;window.__authCalls.length=0;window.__gis=[];window.__gisCancelled=0;
  window.google={accounts:{id:{initialize(o){window.__gis.push(o)},cancel(){window.__gisCancelled++},
   renderButton(host,o){const b=document.createElement('div');b.id='fakeGoogleButton';b.style.cssText='height:44px;width:'+o.width+'px';host.append(b);window.__gisButton=o}}}}`);
 // Explicit fallback (`?googleDirect=0` on this page): the usual redirect sign-in,
 // nothing asked of Google.
 const original=await evaluate(`(()=>{const here=location.href,off=new URL(here);off.searchParams.set('googleDirect','0');history.replaceState(history.state,'',off);return here})()`);
 assert.equal(new URL(original).searchParams.has('googleDirect'),false,'the page under test carries no flag of its own');
 await ask();
 await until(`window.__authCalls.includes('oauth:google')`);
 assert.equal(await evaluate('window.__gis.length'),0,'?googleDirect=0: Google Identity Services is never initialised');
 assert.equal((await state()).box,false,'the redirect path closes the dialog as before');
 // Back to the original address, without the device preference of a test.
 await evaluate(`history.replaceState(history.state,'',${JSON.stringify(original)});window.__authCalls.length=0;sessionStorage.removeItem('lumenAccountOfferSignInPending');localStorage.removeItem('lumenGoogleDirectV1')`);
 assert.deepEqual(await evaluate(`[location.href,new URLSearchParams(location.search).has('googleDirect'),localStorage.getItem('lumenGoogleDirectV1')]`),[original,false,null]);
 // Neither flag nor preference (the shipped default): Google's own button appears after the tap.
 await ask();
 await until(`!!document.getElementById('fakeGoogleButton')`);
 let s=await state();
 assert.deepEqual([s.box,s.panel,s.own,s.official,s.scripts,s.overflow,s.fits],[true,true,false,true,0,false,true],JSON.stringify(s));
 assert.equal(s.ownShown,false,"Lumen's own Google button is really out of sight while Google's button is shown");
 assert.match(s.status,/Touche le bouton Google/);
 const first=await evaluate('({nonce:window.__gis[0].nonce,client:window.__gis[0].client_id,auto:window.__gis[0].auto_select,text:window.__gisButton.text})');
 assert.match(first.nonce,/^[0-9a-f]{64}$/);
 assert.match(first.client,/apps[.]googleusercontent[.]com$/);
 assert.deepEqual([first.auto,first.text],[false,'continue_with']);
 assert.deepEqual(await evaluate('window.__authCalls'),[],'no sign-in before Google answers');
 // The player closes the dialog: a late answer from Google signs nobody in.
 await evaluate(`document.getElementById('accountOptinClose').click()`);
 await until(`document.getElementById('accountGoogleDirect').hidden`);
 s=await state();
 assert.deepEqual([s.box,s.own,s.official],[false,true,false],'the surface is gone and the usual button is back');
 assert.equal(await evaluate('window.__gisCancelled')>=1,true);
 await answer('late-token');await sleep(150);
 assert.equal(await evaluate('window.__idTokenCalls??null'),null,'a late token is not sent');
 // Supabase refuses: clear message, new nonce, still a guest.
 await evaluate(`sessionStorage.setItem('fixtureIdTokenRefused','1')`);
 await ask();
 await until(`!!document.getElementById('fakeGoogleButton')&&window.__gis.length===2`);
 await answer('token-refused');
 await until(`document.getElementById('accountGoogleStatus').textContent.includes('Connexion Google impossible')`);
 const refused=await evaluate(`(async()=>{const c=window.__idTokenCalls[0],h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c.nonce));
  return {...c,hashed:[...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join(''),asked:window.__gis[1].nonce,next:window.__gis.length,nextNonce:window.__gis.at(-1).nonce}})()`,true);
 assert.deepEqual([refused.provider,refused.token,refused.keys],['google','token-refused','nonce,provider,token']);
 assert.equal(refused.hashed,refused.asked,'Supabase gets the raw nonce whose SHA-256 Google got');
 assert.notEqual(refused.asked,first.nonce,'a new nonce for a new attempt');
 assert.equal(refused.next,3,'the refused attempt is replaced by a fresh one');
 assert.notEqual(refused.nextNonce,refused.asked);
 assert.deepEqual(await evaluate('window.__authCalls'),[],'still a guest');
 assert.equal(await evaluate(`sessionStorage.getItem('lumenAccountOfferSignInPending')`),null);
 // The other Google sign-in stays one tap away.
 await evaluate(`document.getElementById('accountGoogleFallback').click()`);
 await until(`window.__authCalls.includes('oauth:google')`);
 assert.equal((await state()).box,false);
 // Success: one identity-token sign-in, the account arrives without a reload.
 await evaluate(`sessionStorage.removeItem('fixtureIdTokenRefused');sessionStorage.removeItem('lumenAccountOfferSignInPending');window.__authCalls.length=0;window.__idTokenCalls.length=0`);
 const armed=await evaluate('window.__gis.length');
 await ask();
 await until(`!!document.getElementById('fakeGoogleButton')&&window.__gis.length>${armed}`);
 await answer('token-accepted');
 await until(`document.getElementById('mobileAuthAction').textContent==='Déconnexion'`);
 await until(`document.getElementById('accountOptin').hidden`);
 assert.deepEqual(await evaluate('window.__authCalls'),['id_token']);
 assert.deepEqual(await evaluate('window.__idTokenCalls.map(c=>c.token)'),['token-accepted']);
 await answer('token-accepted');await sleep(100);
 assert.equal(await evaluate('window.__idTokenCalls.length'),1,'the same answer twice signs in once');
 // Leave the page as it was found: guest, no device preference, no stand-in.
 await evaluate(`document.getElementById('mobileAuthAction').click()`);
 await until(`document.getElementById('mobileAuthAction').textContent.includes('Se connecter')`);
 await evaluate(`localStorage.removeItem('lumenGoogleDirectV1');delete window.google;window.__authCalls.splice(0,Infinity,...${earlier})`);
 return true;
}
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 // Keep both the real SDK and project APIs out of the isolated fixture.
 await send('Network.setBlockedURLs',{urls:['*supabase*']});
 const {identifier:authFixtureId}=await send('Page.addScriptToEvaluateOnNewDocument',{source:fixture});
 for(const viewport of [{width:390,height:844,mobile:true},{width:1440,height:900,mobile:false}]){
  await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1});
  await navigate('Page.navigate',{url:url.href});
  await evaluate(`localStorage.setItem('fixtureAuthSession',JSON.stringify({user:{id:'fixture-player'}}));sessionStorage.setItem('fixtureDelaySessionRestore','1');`);
  await navigate('Page.reload');
  await until('window.__sessionRestoreWaiting===true');
  assert.equal(await evaluate(`document.getElementById('mobileAuthAction').disabled`),true,'No second login while the saved session is restoring');
  assert.equal(await evaluate(`document.getElementById('mobileAuthAction').textContent.includes('Se connecter')`),false);
  await evaluate(`document.getElementById('mobileAuthAction').click()`);
  assert.deepEqual(await evaluate('window.__authCalls',true),[],'Restoration requires neither password nor logout');
  await evaluate(`sessionStorage.removeItem('fixtureDelaySessionRestore');window.__completeSessionRestore()`);
  await until(`!document.getElementById('mobileAuthAction').disabled && !document.getElementById('mobileAuthAction').textContent.includes('Se connecter')`);
  assert.deepEqual(await evaluate('window.__authCalls',true),[],'Saved account returns without another login');

  await evaluate(`localStorage.removeItem('fixtureAuthSession');sessionStorage.removeItem('fixtureAuthQuota');sessionStorage.removeItem('lumenPasswordRecoveryPending');`);
  await navigate('Page.reload');
  // #1365: the quest 6 milestone through a real guest victory. The invitation never stops
  // the campaign: « Continuer à jouer », Escape, or « J'ai déjà un compte » then closing
  // the account screen all lead to quest 7, with every reward kept and no Auth call.
  const originalGuest=await evaluate("localStorage.getItem('lumenProgressV1')");
  const q7=canonicalQuestList().find(q=>q.ordinal===7);
  for(const leave of ['continue','escape','signin']){
    // Seed after the outgoing document's pagehide has persisted its live attempt.
    // Cold resume now correctly preserves that attempt; it must not replace this
    // independent six-quest discovery fixture.
    const discoveryFixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('lumenProgressV1',JSON.stringify({solved:{0:1,1:1,2:1,3:1,4:1},badges:{historical:1}}));localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');localStorage.removeItem('lumenAccountInviteV1');localStorage.setItem('lumenTutorialSeen','1');localStorage.setItem('lumenTutorialCompletedV1','1')`});
   await navigate('Page.reload');
   await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:discoveryFixture.identifier});
   await acknowledgeLearningMilestones(evaluate);
    assert.equal(await evaluate('lumenDiagnostics.snapshot().levelIndex'),5);
    assert.equal(await evaluate(`document.getElementById('accountInvite').hidden&&document.getElementById('accountOptin').hidden`),true,'nothing opens on arrival');
    await evaluate(`if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()`);
   await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
   await until(`!document.getElementById('skyReveal').hidden && !document.getElementById('skyRevealResults').hidden`);
   assert.equal(await evaluate(`document.getElementById('accountInvite').hidden`),true,'never during the victory itself');
   await evaluate(`(()=>{const h=document.getElementById('skyReveal');if(h?.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealNext').click()})()`);
   await until(`!document.getElementById('accountInvite').hidden`,'the invitation follows the quest 6 victory');
   assert.deepEqual(await evaluate(`[...document.querySelectorAll('#accountInvite button')].map(b=>b.dataset.invite+':'+b.textContent)`),
    ['signup:Créer mon compte gratuitement','continue:Continuer à jouer','signin:J’ai déjà un compte']);
   assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),true,'no account screen on top of it');
   assert.equal(await evaluate(`JSON.parse(localStorage.getItem('lumenAccountInviteV1')).source`),'quest_milestone','the 72 h pacing is kept');
   const before=await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress.solved)`);
   if(leave==='continue')await evaluate(`document.querySelector('#accountInvite [data-invite="continue"]').click()`);
   else if(leave==='escape')await evaluate(`document.getElementById('accountInvite').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
   else{
    await evaluate(`document.querySelector('#accountInvite [data-invite="signin"]').click()`);
    await until(`!document.getElementById('accountOptin').hidden`,'« J’ai déjà un compte » opens the sign-in');
    assert.equal(await evaluate(`document.getElementById('accountPassword').autocomplete`),'current-password');
    await evaluate(`document.getElementById('accountOptinClose').click()`);
   }
   await until(`document.getElementById('accountInvite').hidden&&document.getElementById('accountOptin').hidden`);
   // The campaign goes on past quest 6 exactly as for an account with this progress: this
   // historical profile continues its own numbering (#522), a new one gets quest 7.
   await until(`lumenDiagnostics.snapshot().levelIndex===6||JSON.stringify(lumenDiagnostics.snapshot().puz?.sol)===${JSON.stringify(JSON.stringify(q7.sol))}`,'the next quest is on the board ('+leave+')');
   assert.equal(await evaluate(`document.getElementById('msg').textContent`),'','no account requirement');
   assert.equal(await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress.solved)`),before,'Leaving the invitation preserves earned victories');
   assert.deepEqual(await evaluate('window.__authCalls'),[],'Continuing as guest must not authenticate');
  }
  const guestOwner=await evaluate(`localStorage.getItem('lumenCloudOwnerId')`);
  for(const quest of [canonicalQuestList().find(q=>q.legacyIndex!==null&&q.ordinal>6),canonicalQuestList().find(q=>q.legacyIndex===null)]){
   const progress={solved:Object.fromEntries(canonicalQuestList().filter(q=>q.ordinal<=6&&q.legacyIndex!==null).map(q=>[q.legacyIndex,1])),badges:{historical:1},xp:42,shards:7,autonomySeen:1,fullBadgeIntroSeen:1,speedBadgeIntroSeen:1,autoCrossUnlockSeen:1};
   // The held attempt carries its quest grid revision, as attempt-engine writes it
   // (#692 moved quest 7 to revision 1; a revision-0 attempt is archived, not resumed).
   const saved={attemptId:'guest-held-'+quest.id,questId:quest.legacyIndex===null?quest.id:quest.legacyIndex+1,...(quest.gridRevision?{gridRevision:quest.gridRevision}:{}),mode:'campaign',state:'PAUSED',startedAt:Date.now()-5000,activeDuration:5000,qualifying:true,assistanceUsed:false,mistakeCommitted:false,resetCount:0,board:quest.reg.map(row=>row.map(()=>0))};
   const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('lumenCloudOwnerId','guest-held-owner');localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(progress))});localStorage.setItem('lumenActiveAttemptV1',${JSON.stringify(JSON.stringify(saved))});`});
   await navigate('Page.reload');await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier});
   await until(`!document.getElementById('mobileAuthAction').disabled`);
   await evaluate(`if(!document.getElementById('accountOptin').hidden)document.getElementById('accountOptinClose').click()`);
   const before=await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress)`);
   const solved=quest.sol.map(c=>Array.from({length:quest.size},(_,i)=>i===c?2:0));
   await evaluate(`document.getElementById('attemptMask').click();lumenDiagnostics.setBoard(${JSON.stringify(solved)})`);
   // #1365: beyond discovery a guest's win is confirmed on the device like an account's.
   await until(`!document.getElementById('skyReveal').hidden||document.getElementById('successOverlay').classList.contains('show')`,'the win is celebrated');
   const done=quest.legacyIndex===null?`!!lumenDiagnostics.snapshot().progress.canonicalQuestState?.[${JSON.stringify(quest.id)}]?.solved`:`!!lumenDiagnostics.snapshot().progress.solved[${quest.legacyIndex}]`;
   await until(done,'the guest keeps the victory of '+quest.id);
   assert.notEqual(await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress)`),before,'the rewards are granted');
   assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),true,'no account screen in the way');
   assert.doesNotMatch(await evaluate(`document.getElementById('msg').textContent`),/compte/,'no account requirement');
   const kept=await evaluate(`JSON.stringify(lumenDiagnostics.snapshot().progress)`);
   await navigate('Page.reload');await until(`!document.getElementById('mobileAuthAction').disabled`);
   assert.equal(await evaluate(`${done}&&JSON.stringify(lumenDiagnostics.snapshot().progress.xp)===${JSON.stringify(JSON.stringify(JSON.parse(kept).xp))}`),true,'kept after a reload');
   assert.deepEqual(await evaluate('window.__authCalls'),[]);
  }
  await evaluate(`localStorage.setItem('lumenProgressV1',${JSON.stringify(originalGuest)});${guestOwner===null?"localStorage.removeItem('lumenCloudOwnerId')":`localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(guestOwner)})`};localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');localStorage.removeItem('lumenAccountOfferNextMilestone')`);
  await navigate('Page.reload');
  // #356: both dismissal actions work repeatedly from signup and login,
  // preserving guest achievements and avoiding any Auth call.
  const guestProgress=()=>evaluate(`JSON.stringify((()=>{const p=lumenDiagnostics.snapshot().progress;return {solved:p.solved,canonicalQuestState:p.canonicalQuestState,performances:p.performances,xp:p.xp,shards:p.shards,badges:p.badges}})())`);
  for(const mode of ['signup','login'])for(const dismiss of ['accountOptinClose','accountOptinLater']){
   const before=await guestProgress();
   await evaluate(`document.getElementById('mobileAuthAction').click();${mode==='login'?"document.getElementById('accountAuthSwitch').click();":''}`);
   assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),false);
   await evaluate(`document.getElementById('${dismiss}').click()`);
   assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),true);
   assert.equal(await guestProgress(),before,'Dismissing account UI preserves all guest achievements');
   assert.deepEqual(await evaluate('window.__authCalls'),[]);
   assert.equal(await evaluate(`document.getElementById('mobileAuthAction').textContent.includes('Se connecter')`),true);
  }
  await evaluate(`document.getElementById('mobileAuthAction').click()`);
  assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),false);
  assert.equal(await evaluate(`!!document.getElementById('accountOtp')`),false);
  await evaluate(`document.getElementById('accountOptinLater').click()`);
  assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),true);

  // #814: issue only mocked mail requests. The player remains a guest.
  const beforeSignup=await guestProgress();
  await evaluate(`(() => {
    const original=window.fetch;
    window.__signupCalls=0;
    window.__restoreSignupFetch=()=>{window.fetch=original};
    window.fetch=(url,init)=>!String(url).endsWith('/functions/v1/lumen-auth-mail')?original(url,init):
      new Promise((resolve,reject)=>{
        window.__signupCalls++;
        window.__finishSignup=(status,ok=true)=>status
          ?resolve(new Response(JSON.stringify({ok,reason:'private@invalid.test'}),{status}))
          :reject(new TypeError('private@invalid.test'));
      });
    document.getElementById('mobileAuthAction').click();
    document.getElementById('accountEmail').value='fixture@example.test';
    document.getElementById('accountPassword').value='test-password-only';
  })()`);
  const submitSignup="document.getElementById('accountPasswordSubmit').click()";
  const signupPanel="document.getElementById('accountSignupConfirmation')";
  const signupButton="document.getElementById('accountPasswordSubmit')";
  const signupStatus="document.getElementById('accountEmailStatus').textContent";
  for(const [status,ok,message] of [
    [502,false,'n’a pas pu être confirmée'],[0,false,'n’a pas pu être confirmée'],
    [429,false,'Trop de demandes'],[200,false,'n’a pas pu être confirmée'],
  ]){
   const calls=await evaluate('window.__signupCalls');
   await evaluate(submitSignup+';'+submitSignup);
   assert.equal(await evaluate('window.__signupCalls'),calls+1,'A double click cannot send a second mail');
   assert.equal(await evaluate(signupButton+'.disabled'),true);
   assert.match(await evaluate(signupStatus),/Envoi de la demande/);
   await evaluate(`window.__finishSignup(${status},${ok})`);
   await until(signupStatus+'.includes('+JSON.stringify(message)+')');
   assert.equal(await evaluate(signupPanel+'.hidden'),true);
   assert.doesNotMatch(await evaluate(signupStatus),/@|envoyé/,'The error exposes no provider detail or delivery claim');
  }
  await evaluate(submitSignup);
  const switchingCalls=await evaluate('window.__signupCalls');
  await evaluate("document.getElementById('accountAuthSwitch').click();document.getElementById('accountSignupTab').click();"+submitSignup);
  assert.equal(await evaluate('window.__signupCalls'),switchingCalls,'Changing tabs cannot restart a pending submission');
  await evaluate('window.__finishSignup(200)');
  await until('!'+signupButton+'.disabled');
  assert.equal(await evaluate(signupPanel+'.hidden'),true,'A response from the old view cannot replace the active form');
  await evaluate(submitSignup);
  await evaluate('window.__finishSignup(200)');
  await until('!'+signupPanel+'.hidden');
  const confirmation=await evaluate(`(()=>{
    const panel=${signupPanel},card=panel.closest('.account-optin-card'),r=panel.getBoundingClientRect();
    const announcement=document.getElementById('accountEmailStatus');
    return {text:panel.textContent,announced:announcement.getAttribute('role')==='status'&&announcement.textContent.includes('courriers indésirables'),
      password:document.getElementById('accountPassword').value,
      fits:r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&card.scrollHeight<=card.clientHeight+1,
      pageStill:document.documentElement.scrollTop===0};
  })()`);
  assert.match(confirmation.text,/demande de confirmation a été prise en compte/);
  assert.match(confirmation.text,/spams ou courriers indésirables/);
  assert.doesNotMatch(confirmation.text,/@|avons envoyé/);
  assert.equal(confirmation.announced,true,'The live status announces the successful confirmation');
  assert.equal(confirmation.password,'');
  assert.equal(confirmation.fits&&confirmation.pageStill,true,'Confirmation fits without extra scrolling');
  assert.equal(await guestProgress(),beforeSignup,'Confirmation is not an Auth session or cloud save');
  await evaluate("window.__restoreSignupFetch();document.getElementById('accountOptinClose').click()");
  await evaluate(`document.getElementById('mobileAuthAction').click();document.getElementById('accountAuthSwitch').click();document.getElementById('accountEmail').value='fixture@example.test';document.getElementById('accountPassword').value='test-password-only';document.getElementById('accountPasswordSubmit').click()`);
  await until(`document.getElementById('mobileAuthStatus').textContent.includes('sauvegarde à resynchroniser')`);
  assert.equal(await evaluate(`document.getElementById('accountOptin').hidden`),true);
  assert.equal(await evaluate(`document.getElementById('retryAccountSync').hidden`),false);
  const progressBeforeDiagnostic=await evaluate("localStorage.getItem('lumenProgressV1')");
  if(viewport.mobile)await evaluate("if(document.getElementById('mobileAuthPopover').hidden)document.getElementById('mobileAccount').click()");
  await evaluate("document.getElementById('showAccountSyncDiagnostic').click()");
  assert.equal(await evaluate("document.getElementById('accountSyncDiagnosticPanel').hidden"),false);
  assert.equal(await evaluate("document.getElementById('accountSyncDiagnosticText').readOnly"),true);
  assert.equal(await evaluate("JSON.parse(document.getElementById('accountSyncDiagnosticText').value).app"),'Lumen');
  if(viewport.mobile)assert.equal(await evaluate("document.getElementById('accountSyncDiagnosticText').getClientRects().length>0"),true);
  assert.equal(await evaluate("localStorage.getItem('lumenProgressV1')"),progressBeforeDiagnostic,'Diagnostic viewing preserves the local save');
  await until(`!document.getElementById('diagnosticConsent').disabled`);
  assert.equal(await evaluate(`document.getElementById('diagnosticConsent').checked`),false,'Optional diagnostics start disabled');
  await evaluate(`document.getElementById('diagnosticConsent').click()`);
  await until(`document.getElementById('diagnosticConsentStatus').textContent.includes('Partage activé')`);
  await evaluate(`window.dispatchEvent(new ErrorEvent('error',{message:'forbidden@example.invalid',filename:'https://private/?token=secret',error:{stack:'Bearer secret'}}))`);
  await until(`window.__diagnosticRows.some(e=>e.code==='runtime_exception')`);
  assert.equal(await evaluate(`JSON.stringify(window.__diagnosticRows).includes('secret')||JSON.stringify(window.__diagnosticRows).includes('@')`),false);
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await evaluate(`const resource=document.createElement('script');document.body.append(resource);resource.dispatchEvent(new Event('error',{bubbles:true}));resource.remove()`);
  await until(`JSON.parse(localStorage.getItem('lumenDiagnosticQueueV1')||'{}').events?.some(e=>e.code==='resource_failed')`);
  await navigate('Page.reload');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await evaluate(`window.dispatchEvent(new Event('online'))`);
  await until(`window.__diagnosticRows.some(e=>e.code==='resource_failed')`);
  if(viewport.mobile)await evaluate(`if(document.getElementById('mobileAuthPopover').hidden)document.getElementById('mobileAccount').click()`);
  await evaluate(`document.getElementById('showAccountSyncDiagnostic').click()`);
  await until(`document.getElementById('diagnosticConsent').checked&&!document.getElementById('diagnosticConsent').disabled`);
  await evaluate(`document.getElementById('diagnosticConsent').click()`);
  await until(`document.getElementById('diagnosticConsentStatus').textContent.includes('effacés')`);
  assert.equal(await evaluate(`window.__diagnosticRows.length`),0);
  assert.equal(await evaluate("localStorage.getItem('lumenProgressV1')"),progressBeforeDiagnostic,'Optional telemetry/offline/restart/withdrawal preserve the live save');
  await until(`!!JSON.parse(document.getElementById('accountSyncDiagnosticText').value).storage?.local?.available`);
  assert.equal(await evaluate(`document.getElementById('accountStorageSummary').textContent.includes('ne permettent pas de connaître')`),true);
  await evaluate(`for(const stamp of [100,200,300])localStorage.setItem('lumenBeforeCloudRestore_'+stamp,'storage-fixture-'+stamp)`);
  if(viewport.mobile){
   const point=await evaluate(`(()=>{const b=document.getElementById('archiveAccountStorage');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
   assert(point.y>0&&point.y<viewport.height,'Storage maintenance stays reachable on mobile');
   // Click the verified reachable control directly: synthetic touch coordinates can
   // target a transient overlay while mobile layout is still settling.
   await evaluate(`document.getElementById('archiveAccountStorage').click()`);
  }else await evaluate(`document.getElementById('archiveAccountStorage').click()`);
  await until(`localStorage.getItem('lumenBeforeCloudRestore_100')===null`);
  assert.equal(await evaluate(`localStorage.getItem('lumenBeforeCloudRestore_100')`),null);
  assert.equal(await evaluate(`localStorage.getItem('lumenBeforeCloudRestore_300')`),'storage-fixture-300');
  assert.equal(await evaluate(`document.getElementById('accountStorageStatus').textContent.includes('exportables')`),true);
  assert.equal(await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.open('lumenCloudRecoveryV1',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('snapshots','readonly').objectStore('snapshots').get('localStorage:lumenBeforeCloudRestore_100');q.onsuccess=()=>{db.close();resolve(q.result)}}})`,true),'storage-fixture-100');
  assert.equal(await evaluate("localStorage.getItem('lumenProgressV1')"),progressBeforeDiagnostic,'Archival never replaces the live profile');
  await until(`JSON.parse(document.getElementById('accountSyncDiagnosticText').value).storage?.indexed?.available`);
  await evaluate(`document.getElementById('accountStorageSummary').scrollIntoView({block:'center'})`);
  const storageScreenshot=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync((process.env.TEMP||'/tmp')+'/lumen-storage-'+viewport.width+'.png',Buffer.from(storageScreenshot.data,'base64'));
  await evaluate(`localStorage.removeItem('lumenBeforeCloudRestore_200');localStorage.removeItem('lumenBeforeCloudRestore_300')`);
  await evaluate("document.getElementById('closeAccountSyncDiagnostic').click()");
  assert.equal(await evaluate("document.getElementById('accountSyncDiagnosticPanel').hidden"),true);
  await navigate('Page.reload');
  await until(`document.getElementById('mobileAuthAction').textContent==='Déconnexion'`);
  await evaluate(`sessionStorage.setItem('fixtureAuthQuota','1')`);
  await navigate('Page.reload');
  assert.equal(await evaluate(`document.getElementById('mobileAuthAction').textContent`),'Déconnexion','A readable persisted session must survive a failed SDK write probe');
  await evaluate(`sessionStorage.removeItem('fixtureAuthQuota')`);
  const recovery=new URL(url);recovery.searchParams.set('lumen_confirm','a'.repeat(64));recovery.searchParams.set('type','recovery');
  await navigate('Page.navigate',{url:recovery.href});await until(`window.__authCalls?.includes('recovery')`);
  // #820 (20/11 field test): a dedicated screen, not the sign-in form nor the account menu.
  await until(`document.getElementById('passwordRecoveryNew').getClientRects().length>0`);
  assert.equal(await evaluate(`document.getElementById('passwordRecoveryTitle').textContent`),'Choisis ton nouveau mot de passe');
  assert.match(await evaluate(`document.getElementById('passwordRecoveryText').textContent`),/Ton lien de réinitialisation a été vérifié/);
  assert.equal(await evaluate(`document.getElementById('passwordRecoveryConfirm').getClientRects().length>0`),true);
  assert.equal(await evaluate(`document.getElementById('accountOptin').hidden&&document.getElementById('mobileAuthPopover').hidden`),true,'Neither sign-in nor the account menu is shown');
  assert.equal(await evaluate(`location.search.includes('lumen_confirm')`),false);
  await navigate('Page.reload');
  await until(`document.getElementById('passwordRecoveryNew').getClientRects().length>0`);
  const fill=(a,b)=>evaluate(`document.getElementById('passwordRecoveryNew').value='${a}';document.getElementById('passwordRecoveryConfirm').value='${b}';document.getElementById('passwordRecoverySave').click()`);
  // Different entries: clear error, form kept, provider untouched.
  await fill('new-test-password','other-test-password');
  await until(`document.getElementById('passwordRecoveryError').hidden===false`);
  assert.match(await evaluate(`document.getElementById('passwordRecoveryError').textContent`),/ne correspondent pas/);
  assert.equal(await evaluate(`window.__authCalls.some(c=>c.startsWith('password_update'))`),false);
  // A first network failure keeps the form; the retry succeeds and the verdict stays readable.
  await evaluate(`sessionStorage.setItem('fixtureUpdateFailOnce','1');window.__recoveryNoReload=true`);
  await fill('new-test-password','new-test-password');
  await until(`window.__authCalls.includes('password_update_failed')&&document.getElementById('passwordRecoverySave').disabled===false`);
  assert.match(await evaluate(`document.getElementById('passwordRecoveryError').textContent`),/n’a pas été modifié/);
  assert.equal(await evaluate(`sessionStorage.getItem('lumenPasswordRecoveryPending')`),'1');
  await fill('new-test-password','new-test-password');
  await until(`document.getElementById('passwordRecoveryTitle').textContent==='Mot de passe modifié !'`);
  await new Promise(resolve=>setTimeout(resolve,400));
  assert.equal(await evaluate(`window.__recoveryNoReload===true&&document.getElementById('passwordRecovery').hidden===false`),true,'No reload hides the success');
  assert.equal(await evaluate(`window.__authCalls.filter(c=>c==='password_update').length`),1);
  assert.equal(await evaluate(`document.getElementById('passwordRecoveryAction').textContent`),'Continuer mon aventure');
  assert.equal(await evaluate(`sessionStorage.getItem('lumenPasswordRecoveryPending')`),null);
  // Continue reloads. The signed-in button already exists in the old document:
  // wait for the new, fully loaded page before delivering the next native link.
  const continuedAt=await evaluate('performance.timeOrigin');
  await evaluate(`document.getElementById('passwordRecoveryAction').click()`);
  await until(`performance.timeOrigin!==${continuedAt}&&document.readyState==='complete'`);
  await until(`document.getElementById('mobileAuthAction').textContent==='Déconnexion'`);
  assert.equal(await evaluate(`document.getElementById('passwordRecovery').hidden`),true);
  // #820: a native link captured by the already open window changes only the
  // fragment; the page reloads so the recovery is handled like a fresh opening.
  const openedAt=await evaluate('performance.timeOrigin');
  await evaluate(`location.hash='access_token=t&refresh_token=r&type=recovery'`);
  await until(`performance.timeOrigin!==${openedAt}&&document.readyState==='complete'`);
  await until(`sessionStorage.getItem('lumenPasswordRecoveryPending')==='1'`);
  await until(`document.getElementById('passwordRecovery').hidden===false`);
  await evaluate(`sessionStorage.removeItem('lumenPasswordRecoveryPending')`);
  await navigate('Page.navigate',{url:url.href});
  await until(`document.getElementById('mobileAuthAction').textContent==='Déconnexion'`);
  // #820/#1037: confirmation supplies the session even when a second Auth
  // snapshot cannot complete. The sky opens without a manual restart.
  const signupLink=new URL(url);signupLink.searchParams.set('lumen_confirm','b'.repeat(64));signupLink.searchParams.set('type','signup');
  // The preceding scenarios keep a historical profile. Give it an explicit
  // owner so it cannot be mistaken for transferable guest progress.
  await evaluate(`sessionStorage.setItem('fixtureSignupSnapshotUnavailable','1');localStorage.removeItem('fixtureAuthSession');localStorage.setItem('lumenCloudOwnerId','fixture-previous')`);
  await navigate('Page.navigate',{url:signupLink.href});
  await until(`localStorage.getItem('lumenCloudOwnerId')==='fixture-signup'&&document.getElementById('accountSwitchHold').hidden&&document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`);
  assert.equal(await evaluate(`sessionStorage.getItem('fixtureSignupInitializations')`),'1','The newly confirmed profile is initialized once');
  assert.equal(await evaluate(`location.search.includes('lumen_confirm')`),false,'The token hash leaves the address bar');
  await evaluate(`for(const key of ['fixtureSignupSnapshotUnavailable','fixtureSignupProfile','fixtureSignupInitializations'])sessionStorage.removeItem(key)`);
  // #820: separately exercise the verdict in a document that stays open.
  await navigate('Page.navigate',{url:signupLink.href});await until(`window.__authCalls?.includes('signup')`);
  await until(`document.getElementById('authLinkResult').hidden===false`);
  assert.equal(await evaluate(`document.getElementById('authLinkResultTitle').textContent`),'Adresse e-mail confirmée !');
  assert.equal(await evaluate(`document.getElementById('authLinkResultText').textContent`),'Ton compte Lumen est prêt.');
  assert.equal(await evaluate(`document.getElementById('authLinkResultAction').textContent`),'Continuer mon aventure');
  assert.equal(await evaluate(`location.search.includes('lumen_confirm')`),false,'The token hash leaves the address bar');
  await evaluate(`document.getElementById('authLinkResultAction').click()`);
  assert.equal(await evaluate(`document.getElementById('authLinkResult').hidden`),true);
  // An expired or reused link never claims success.
  await evaluate(`sessionStorage.setItem('fixtureVerifyExpired','1')`);
  await navigate('Page.navigate',{url:signupLink.href});await until(`window.__authCalls?.includes('expired')`);
  await until(`document.getElementById('authLinkResult').hidden===false`);
  assert.equal(await evaluate(`document.getElementById('authLinkResultTitle').textContent`),'Ce lien n’est plus valide');
  assert.equal(await evaluate(`document.getElementById('authLinkResult').textContent.includes('confirmée')`),false);
  await evaluate(`sessionStorage.removeItem('fixtureVerifyExpired');document.getElementById('authLinkResultAction').click()`);
  // Supabase's native redirect error: same verdict, error parameters removed.
  const nativeExpired=new URL(url);nativeExpired.searchParams.set('from','mail');nativeExpired.hash='error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  await navigate('Page.navigate',{url:nativeExpired.href});
  await until(`document.getElementById('authLinkResult').hidden===false`);
  assert.equal(await evaluate(`document.getElementById('authLinkResultTitle').textContent`),'Ce lien n’est plus valide');
  assert.equal(await evaluate(`location.hash.includes('error')`),false,'The provider error leaves the address bar');
  await evaluate(`document.getElementById('authLinkResultAction').click()`);
  await until(`document.getElementById('mobileAuthAction').textContent==='Déconnexion'`);
  await evaluate(`document.getElementById('mobileAuthAction').click()`);
  await until(`document.getElementById('mobileAuthAction').textContent.includes('Se connecter')`);
  const googleDirect=await verifyGoogleDirect();
  const isolatedCanonicalRecovery=await verifyIsolatedRecovery();
  results.push({viewport,googleDirect,guestDismiss:true,automaticOfferDismiss:true,repeatedSignupLoginDismiss:true,passwordLogin:true,reload:true,readableSessionWithQuota:true,recoveryVisible:true,recoveryReload:true,passwordSet:true,recoveryMismatch:true,recoveryRetry:true,recoveryVerdictReadable:true,signupLinkVerdict:true,expiredLinkVerdict:true,nativeErrorVerdict:true,restoreFailureVisible:true,isolatedCanonicalRecovery,isolatedLegacyRecovery:true,optionalDiagnostics:{defaultOff:true,sanitised:true,offlineRestartReconnect:true,withdrawalErases:true,profilePreserved:true}});
 }
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:authFixtureId});
 const walletFlow=await verifyWalletAndOfflineFlow({send,evaluate,navigate,url});
 const deletionRequests=await verifyPrivacyRequests({send,evaluate},url);
 const bundledLibraries=await verifyBundledLibraries({evaluate});
 assert.equal(errors.length,0,JSON.stringify(errors));
 const completedQuestHold=await verifyCompletedQuestHold({send,evaluate,navigate,url});
 const domainReplay=await verifyDomainReplay({send,evaluate,navigate,url});
 const quotaRecovery=await verifyQuotaRecovery({evaluate,navigate,url});
 const transactionalCache=await verifyTransactionalCommandCache({evaluate,navigate,url});
 const historicalClaim=await verifyHistoricalClaim({evaluate,navigate,url});
 const favorableRecovery=await verifyPlayerFavorableRecovery({send,evaluate,navigate,url});
 const favorableLostReply=await verifyPlayerFavorableRecovery({send,evaluate,navigate,url,loseReply:true});
 const favorableGuestStart=await verifyPlayerFavorableRecovery({send,evaluate,navigate,url,guestStarted:true});
 const favorableHistoricalFrontier=await verifyPlayerFavorableRecovery({send,evaluate,navigate,url,historicalFrontier:true});
 assert.equal(errors.length,0,JSON.stringify(errors));
 const report={simulatedAuth:true,liveCloudWrites:false,results,walletFlow,deletionRequests,bundledLibraries,completedQuestHold,domainReplay,quotaRecovery,transactionalCache,historicalClaim,favorableRecovery,favorableLostReply,favorableGuestStart,favorableHistoricalFrontier,exceptions:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await send('Browser.close').catch(()=>{})}
