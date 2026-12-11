import test from 'node:test';
import assert from 'node:assert/strict';
import {createDurableCanonicalVictoryOutbox} from '../src/persistence/durable-canonical-outbox.js';
import {replayCanonicalVictoryOutbox} from '../src/persistence/canonical-outbox.js';
import {replayLegacyVictoryOutbox} from '../src/persistence/legacy-command.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {classifyCanonicalRecoveryError} from '../src/persistence/canonical-recovery-errors.js';

function local(){const data=new Map();return {data,get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};}
function indexed(){const data=new Map();return {data,entries:async prefix=>[...data].filter(([key])=>key.startsWith(prefix)),get:async key=>data.get(key)??null,put:async(key,raw)=>{if(data.has(key)&&data.get(key)!==raw)throw Error('immutable');data.set(key,raw)},remove:async(key,raw)=>{if(data.has(key)&&data.get(key)!==raw)throw Error('changed');data.delete(key)}};}
const unavailable={entries:async()=>{throw Error('denied')},get:async()=>{throw Error('denied')},put:async()=>{throw Error('denied')},remove:async()=>{throw Error('denied')}};
const reward={badges:{autonomy:true},stars:1};
test('legacy dominated captures archive against a verified receipt regardless of capture chronology',async()=>{
 const quest=canonicalQuestList().find(q=>q.legacyIndex===73);
 for(const variant of ['valid','better-time','changed-flags','unknown-fact','wrong-operation','wrong-owner','missing-projection','missing-badge','missing-receipt','early-capture','early-better-time','early-changed-flags','archive-denied','account-change']){
  const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{namespace:'Legacy',fallback,now:()=>variant.startsWith('early-')?'2026-10-24T06:40:00Z':'2026-10-24T06:45:00Z'});
  const facts={seconds:37,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-10-24',qualifiedAt:'2026-10-24T06:41:12Z'};
  const later={...facts,seconds:variant.includes('better-time')?36:41};if(variant.includes('changed-flags'))later.hintUsed=true;
  if(variant==='unknown-fact')later.future=true;
  const entry=await box.enqueue('a',quest.id,{facts:later},{operationId:'run-reset-0'});
  await box.pause('a',entry,{code:'22023'});
  const receipt={request:{version:1,operationId:variant==='wrong-operation'?'other':entry.operationId,questId:quest.id,facts},outcome:{firstCompletion:false,attempts:4,savedPerformance:{badges:{autonomy:true,speed:true,noError:true,mastery:true}}},recordedAt:'2026-10-24T06:41:13Z'};
  const profile={solved:{73:1},performances:{73:{attempts:variant==='missing-projection'?3:4,badges:{autonomy:true,speed:true,noError:true,mastery:true}}}};
  const committed={userId:variant==='wrong-owner'?'b':'a',quest,receipt,profile};
  if(variant==='missing-badge')profile.performances[73].badges.mastery=false;
  let active=true,commits=0;
  if(variant==='archive-denied'){fallback.put=async()=>{throw Error('quota')};storage.setItem=()=>{throw Error('quota')}}
  if(variant==='account-change'){const put=fallback.put;fallback.put=async(k,v)=>{await put(k,v);active=false}}
  const recovered=await replayLegacyVictoryOutbox(box,'a',async()=>{commits++;throw Error('must not resend')},{sessionValid:()=>active,recoverCommitted:async e=>{if(variant==='missing-receipt')return null;await box.archiveRecreatedCapture('a',e,committed,{sessionValid:()=>active});return committed}});
  assert.equal(commits,0,variant);
  if(variant==='valid'||variant==='early-capture'){
   assert.equal(recovered.length,1);assert.deepEqual(await box.pending('a'),[]);
   assert.equal((await box.inspect('a')).paused.length,0);
   const archived=[...fallback.data].find(([k])=>k.startsWith('lumenLegacyRecreatedCaptureArchiveV1:'));
   assert.ok(archived);assert.deepEqual(JSON.parse(archived[1]).entry,entry);assert.deepEqual(JSON.parse(archived[1]).receipt,receipt);
  }else{assert.equal(recovered.length,0,variant);assert.deepEqual(await box.pending('a'),[entry],variant)}
 }
});
const saved=id=>({profile:{canonicalQuestState:{[id]:{solved:true,badges:{autonomy:true,speed:true}}}}});
const legacy=(userId,questId)=>({userId,questId,reward,createdAt:'2026-10-18T00:00:00.000Z'});

test('quota or denied localStorage still persists through the asynchronous durable store and restart',async()=>{
 const fallback=indexed();
 const denied={get length(){throw Error('denied')},getItem(){throw Error('denied')},setItem(){throw Error('quota')}};
 const box=createDurableCanonicalVictoryOutbox(denied,{fallback});
 const entry=await box.enqueue('a','q',reward);
 assert.ok(fallback.data.size);
 const restarted=createDurableCanonicalVictoryOutbox(denied,{fallback});
 assert.deepEqual(await restarted.pending('a'),[entry]);
 await replayCanonicalVictoryOutbox(restarted,'a',async id=>saved(id));
 assert.deepEqual(await restarted.pending('a'),[]);
});

test('denied IndexedDB falls back to verified localStorage, while denial of both never claims durability',async()=>{
 const storage=local(),box=createDurableCanonicalVictoryOutbox(storage,{fallback:unavailable});
 const entry=await box.enqueue('a','q',reward);
 assert.deepEqual(await createDurableCanonicalVictoryOutbox(storage,{fallback:unavailable}).pending('a'),[entry]);
 const quota={...storage,setItem(){throw Error('quota')}};
 await assert.rejects(createDurableCanonicalVictoryOutbox(quota,{fallback:unavailable}).enqueue('a','other',reward),/durably recorded/);
 assert.equal((await box.pending('a')).length,1);
});

test('corrupt old entries are preserved and reported without blocking another valid victory',async()=>{
 const storage=local(),fallback=indexed(),issues=[];
 const bad='lumenCanonicalVictoryOutboxV1:a:broken';storage.setItem(bad,'{broken');
 const box=createDurableCanonicalVictoryOutbox(storage,{fallback,onIssue:issue=>issues.push(issue.kind)});
 const pending=await box.enqueue('a','independent',reward);
 assert.equal((await box.inspect('a')).pending[0].operationId,pending.operationId);
 const results=await replayCanonicalVictoryOutbox(box,'a',async id=>saved(id));
 assert.equal(results.length,1);assert.equal(storage.getItem(bad),'{broken');
 assert.ok(issues.includes('invalid_entry'));
});

test('old V1 records survive upgrade and account isolation, including a lost response',async()=>{
 const storage=local(),fallback=indexed();
 for(const user of ['a','b'])storage.setItem('lumenCanonicalVictoryOutboxV1:'+user+':q',JSON.stringify(legacy(user,'q')));
 const box=createDurableCanonicalVictoryOutbox(storage,{fallback});
 await replayCanonicalVictoryOutbox(box,'a',async()=>{throw Error('response lost')});
 assert.equal((await box.pending('a')).length,1);assert.equal((await box.pending('b')).length,1);
 await replayCanonicalVictoryOutbox(box,'a',async id=>saved(id));
 assert.equal((await box.pending('a')).length,0);assert.equal((await box.pending('b')).length,1);
});

test('separate runs for one quest retain separate immutable operation identities and evidence',async()=>{
 const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{fallback});
 const first=await box.enqueue('a','q',reward,{operationId:'run-a'});
 assert.deepEqual(await box.enqueue('a','q',reward,{operationId:'run-a'}),first,'retry reuses the same immutable operation');
 const nextReward={badges:{speed:true},stars:1};
 await box.enqueue('a','q',nextReward,{operationId:'run-b'});
 assert.equal((await box.pending('a')).length,2);
 await assert.rejects(box.enqueue('a','q',nextReward,{operationId:first.operationId}),/different evidence/);
 await box.acknowledge('a','q',reward,'run-a');
 assert.deepEqual((await box.pending('a')).map(entry=>entry.reward),[nextReward]);
});

test('refused same-quest predecessor prevents reordering that quest but independent work proceeds',async()=>{
 const box=createDurableCanonicalVictoryOutbox(local(),{fallback:indexed(),now:()=> '2026-10-18T00:00:00.000Z'});
 await box.enqueue('a','q',reward,{operationId:'a'});await box.enqueue('a','q',reward,{operationId:'b'});
 await box.enqueue('a','other',reward,{operationId:'c'});
 const calls=[];
 await replayCanonicalVictoryOutbox(box,'a',async id=>{calls.push(id);if(id==='q')throw Error('refused');return saved(id)});
 assert.deepEqual(calls,['q','other']);assert.equal((await box.pending('a')).length,2);
});

test('conflicting durable copies are kept for recovery and neither is acknowledged',async()=>{
 const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{fallback});
 const entry=await box.enqueue('a','q',reward,{operationId:'run'});
 const key='lumenCanonicalVictoryOutboxV2:a:run';storage.setItem(key,JSON.stringify({...entry,reward:{badges:{speed:true}}}));
 assert.deepEqual(await box.pending('a'),[]);
 assert.ok((await box.inspect('a')).issues.includes('conflicting_copies'));
 await assert.rejects(box.acknowledge('a','q',reward,'run'),/requires recovery/);
 assert.equal(storage.data.size,1);assert.equal(fallback.data.size,1);
});

test('cleanup failure reports a verified win but preserves the immutable intent for idempotent retry',async()=>{
 const fallback=indexed(),issues=[];fallback.remove=async()=>{throw Error('aborted')};
 const box=createDurableCanonicalVictoryOutbox(local(),{fallback});await box.enqueue('a','q',reward);
 const results=await replayCanonicalVictoryOutbox(box,'a',async id=>saved(id),{onIssue:issue=>issues.push(issue.kind)});
 assert.equal(results.length,1);assert.equal((await box.pending('a')).length,1);assert.deepEqual(issues,['cleanup']);
});

test('an unreadable store is not proof of an empty queue; its intents recover when access returns',async()=>{
 const storage=local(),fallback=indexed();let readable=true;
 const entries=fallback.entries;fallback.entries=async prefix=>{if(!readable)throw Error('temporarily blocked');return entries(prefix)};
 const box=createDurableCanonicalVictoryOutbox(storage,{fallback});
 const entry=await box.enqueue('a','q',reward,{operationId:'persisted'});
 readable=false;
 const uncertain=await box.inspect('a');
 assert.equal(uncertain.pending.length,0);assert.equal(uncertain.complete,false);
 assert.ok(uncertain.issues.includes('indexed_unavailable'));
 assert.equal(fallback.data.size,1,'Unreadable does not mean missing or acknowledged');
 readable=true;
 const recovered=await box.inspect('a');
 assert.equal(recovered.complete,true);assert.deepEqual(recovered.pending,[entry]);
 await replayCanonicalVictoryOutbox(box,'a',async id=>saved(id));
 assert.equal((await box.inspect('a')).pending.length,0);
});


test('a later regenerated capture is archived only with exact operation receipt and covered reward proof',async()=>{
 for(const variant of ['valid','better-time','new-badge','other-operation','other-quest','unknown-field','missing-solved','account-changed','account-during-archive','archive-denied']){
  const storage=local(),fallback=indexed();
  const box=createDurableCanonicalVictoryOutbox(storage,{fallback,now:()=> '2026-10-20T15:00:00Z'});
  const original={badges:{autonomy:true,speed:true,noError:true,mastery:true},performance:{seconds:20,bestTime:20,assisted:false},stars:1};
  const later=structuredClone(original);later.performance.seconds=later.performance.bestTime=100;
  if(variant==='better-time')later.performance.seconds=later.performance.bestTime=19;
  if(variant==='new-badge')original.badges.mastery=false;
  if(variant==='unknown-field')later.newEvidence=true;
  const entry=await box.enqueue('a','q',later,{operationId:'attempt-reset-0'});
  const receipt={version:1,operationId:entry.operationId,questId:'q',badges:original.badges,performance:original.performance,newlyCompleted:true,recordedAt:'2026-10-20T08:46:00Z'};
  const committed={userId:'a',receipt,profile:{canonicalQuestState:{q:{solved:true,badges:original.badges}}}};
  if(variant==='other-operation')receipt.operationId='another-reset-0';
  if(variant==='other-quest')receipt.questId='other';
  if(variant==='missing-solved')committed.profile.canonicalQuestState.q.solved=false;
  let session=true;const put=fallback.put;if(variant==='account-during-archive')fallback.put=async(key,raw)=>{await put(key,raw);session=false};
  if(variant==='archive-denied'){fallback.put=async()=>{throw Error('quota')};storage.setItem=()=>{throw Error('quota')}}
  if(variant==='valid'){
   await box.archiveRecreatedCapture('a',entry,committed,{sessionValid:()=>true});
   assert.equal((await box.pending('a')).length,0);
   const raw=[...fallback.data].find(([key])=>key.startsWith('lumenCanonicalRecreatedCaptureArchiveV1:'))?.[1];
   assert(raw);assert.deepEqual(JSON.parse(raw).entry,entry);assert.deepEqual(JSON.parse(raw).receipt,receipt);assert.equal(JSON.parse(raw).copies[0].raw,JSON.stringify(entry));
  }else{
   await assert.rejects(box.archiveRecreatedCapture('a',entry,committed,{sessionValid:()=>session&&variant!=='account-changed'}),variant);
   assert.deepEqual(await box.pending('a'),[entry],variant);
  }
 }
});

test('V2 recreated captures preserve the original receipt and reject changed facts or unseen awards',async()=>{
 for(const variant of ['valid','better-time','changed-hint','wrong-id','unknown-field','unconfirmed-summary']){
  const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{fallback,now:()=> '2026-10-22T15:00:00Z'});
  const facts={seconds:20,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-10-22',qualifiedAt:'2026-10-22T14:00:00Z'};
  const later={facts:{...facts,seconds:80}};
  if(variant==='better-time')later.facts.seconds=19;
  if(variant==='changed-hint')later.facts.hintUsed=true;
  if(variant==='unknown-field')later.facts.future=true;
  const entry=await box.enqueue('a','q',later,{operationId:'run-reset-0'});
  const receipt={request:{version:2,operationId:variant==='wrong-id'?'other':entry.operationId,questId:'q',facts},outcome:{firstCompletion:true,attempts:1,savedPerformance:{badges:{speed:true}}},recordedAt:'2026-10-22T14:01:00Z'};
  const committed={userId:'a',receipt,profile:{canonicalQuestState:{q:{solved:true,badges:{speed:true},runPerformance:{attempts:variant==='unconfirmed-summary'?0:1}}}}};
  if(variant==='valid'){
   await box.archiveRecreatedCapture('a',entry,committed);
   assert.equal((await box.pending('a')).length,0);
   const archive=[...fallback.data].find(([key])=>key.startsWith('lumenCanonicalRecreatedCaptureArchiveV1:'));
   assert.deepEqual(JSON.parse(archive[1]).receipt,receipt);assert.deepEqual(JSON.parse(archive[1]).entry,entry);
  }else{await assert.rejects(box.archiveRecreatedCapture('a',entry,committed),variant);assert.equal((await box.pending('a')).length,1);}
 }
});

// #700: since the official timer (#653) every V2 request carries facts.timing.
// A queued victory already committed on the server must archive against that
// receipt; otherwise it stays pending forever although the cloud saved it.
test('V2 recreated captures accept the official timing only when it matches the receipt',async()=>{
 const timing={version:1,gridRevision:1,helpUses:{hint:0,verify:0,guided:0}};
 for(const variant of ['same-capture','dominated','changed-timing','missing-timing','added-timing','unseen-badge']){
  // A dominated (slower) recapture is only archived when made after the receipt.
  const laterCapture=['dominated','unseen-badge'].includes(variant);
  const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{fallback,now:()=>laterCapture?'2026-11-14T22:26:00Z':'2026-11-14T22:25:00Z'});
  const facts={seconds:42,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-11-14',qualifiedAt:'2026-11-14T22:24:00Z',timing};
  const later={badges:{speed:true},performance:{bestTime:42,assisted:false,seconds:42},stars:1,facts:{...facts}};
  if(laterCapture)Object.assign(later,{performance:{bestTime:50,assisted:false,seconds:50},facts:{...facts,seconds:50}});
  if(variant==='unseen-badge')later.badges.autonomy=true;
  if(variant==='changed-timing')later.facts.timing={...timing,helpUses:{hint:1,verify:0,guided:0}};
  if(variant==='missing-timing')delete later.facts.timing;
  const requestFacts=variant==='added-timing'?(({timing:_,...rest})=>rest)(facts):facts;
  const entry=await box.enqueue('a','q',later,{operationId:'run-reset-0'});
  const receipt={request:{version:2,operationId:entry.operationId,questId:'q',facts:requestFacts},outcome:{firstCompletion:true,attempts:1,savedPerformance:{badges:{speed:true}}},recordedAt:'2026-11-14T22:25:01Z'};
  const committed={userId:'a',receipt,profile:{canonicalQuestState:{q:{solved:true,badges:{speed:true},runPerformance:{attempts:1}}}}};
  if(variant==='same-capture'||variant==='dominated'){
   await box.archiveRecreatedCapture('a',entry,committed);
   assert.equal((await box.pending('a')).length,0,variant);
   const archive=[...fallback.data].find(([key])=>key.startsWith('lumenCanonicalRecreatedCaptureArchiveV1:'));
   assert.deepEqual(JSON.parse(archive[1]).receipt,receipt);
  }else{
   const code=variant==='unseen-badge'?'CAPTURE_RECEIPT_PROOF_UNCONFIRMED':'CAPTURE_V2_PROOF_UNCONFIRMED';
   await assert.rejects(box.archiveRecreatedCapture('a',entry,committed),error=>error.code===code,variant);
   assert.equal((await box.pending('a')).length,1,variant);
  }
 }
});

test('replay uses the server badge verdict for an exact timed victory without resending the command',async()=>{
 const storage=local(),fallback=indexed(),box=createDurableCanonicalVictoryOutbox(storage,{fallback,now:()=> '2026-11-14T22:25:00Z'});
 const facts={seconds:42,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-11-14',qualifiedAt:'2026-11-14T22:24:00Z',timing:{version:1,gridRevision:0,helpUses:{hint:0,verify:0,guided:0}}};
 const entry=await box.enqueue('a','q',{badges:{speed:true,autonomy:true},performance:{bestTime:42,assisted:false,seconds:42},stars:1,facts},{operationId:'run-reset-0'});
 const receipt={request:{version:2,operationId:entry.operationId,questId:'q',facts},outcome:{firstCompletion:true,attempts:1,savedPerformance:{badges:{speed:true}}},recordedAt:'2026-11-14T22:25:01Z'};
 const committed={userId:'a',receipt,reward:{badges:{speed:true}},profile:{canonicalQuestState:{q:{solved:true,badges:{speed:true},runPerformance:{attempts:1}}}}};
 let commits=0;
 const confirmed=await replayCanonicalVictoryOutbox(box,'a',async()=>{commits++;throw Error('must not resend')},{recoverCommitted:async e=>{await box.archiveRecreatedCapture('a',e,committed);return committed}});
 assert.equal(confirmed.length,1);assert.equal(commits,0);
 assert.equal((await box.pending('a')).length,0,'A server-committed victory no longer stays pending');
 const archive=[...fallback.data].find(([key])=>key.startsWith('lumenCanonicalRecreatedCaptureArchiveV1:'));
 assert.deepEqual(JSON.parse(archive[1]).entry,entry);
 assert.deepEqual(JSON.parse(archive[1]).receipt,receipt);
});

test('replay reports a safe receipt recovery failure and keeps the victory queued',async()=>{
 const entry={questId:'q',operationId:'run-reset-0',reward:{}};
 const issues=[];
 const outbox={pending:()=>[entry],acknowledge:()=>assert.fail('Unverified operation')};
 const confirmed=await replayCanonicalVictoryOutbox(outbox,'a',()=>assert.fail('Must not resend after a failed receipt check'),{
  recoverCommitted:()=>{throw Object.assign(Error('private error details'),{code:'CAPTURE_V2_PROOF_UNCONFIRMED'})},
  onIssue:issue=>issues.push(issue)
 });
 assert.deepEqual(confirmed,[]);
 assert.deepEqual(issues,[{kind:'commit',stage:'receipt_recovery',errorCode:'CAPTURE_V2_PROOF_UNCONFIRMED'}]);
 assert.deepEqual(outbox.pending(),[entry]);
});

test('archive failure codes reach diagnostics but never pause a victory',()=>{
 for(const code of ['CAPTURE_V2_PROOF_UNCONFIRMED','CAPTURE_RECEIPT_ORDER_CONFLICT','CAPTURE_ARCHIVE_WRITE_FAILED'])
  assert.deepEqual(classifyCanonicalRecoveryError({code}),{kind:'retry',code});
 assert.equal(classifyCanonicalRecoveryError({code:'CAPTURE_<script>'}).code,'UNKNOWN');
 assert.equal(classifyCanonicalRecoveryError({code:'capture_x'}).code,'UNKNOWN');
});
