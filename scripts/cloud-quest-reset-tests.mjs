import {gameScreenSource} from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import {cloudSafelyCoversLocal,restoreRicherCloudProfile} from '../src/persistence/cloud-profile.js';
import {alignQuestResets,obsoleteQuestIntent} from '../src/persistence/quest-reset.js';
import {installVerifiedQuestResets} from '../src/persistence/quest-reset-install.js';
import {createDurableCanonicalVictoryOutbox} from '../src/persistence/durable-canonical-outbox.js';
import {replayCanonicalVictoryOutbox} from '../src/persistence/canonical-outbox.js';
import {createAttemptEngine} from '../src/game/attempt-engine.js';
import {canonicalAttemptToResume} from '../src/campaign/campaign-resume.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {applyQuestVictory} from '../src/campaign/quest-victory.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createPersistenceCoordinator} from '../src/persistence/persistence-coordinator.js';
const local={solved:{},badges:{},canonicalQuestState:{q:{solved:true,badges:{mastery:true},performance:{bestTime:1}}}};
const remote={solved:{},badges:{},canonicalQuestState:{q:{solved:false,badges:{},runPerformance:{},resetRevision:1,resetAt:'2026-11-08T00:00:00Z',rewardedBeforeReset:true}}};
assert.equal(cloudSafelyCoversLocal(local,remote),true,'explicit server reset supersedes obsolete local achievements');
const data=new Map([['lumenProgressV1',JSON.stringify(local)]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
assert.equal(restoreRicherCloudProfile(storage,remote).changed,true);
assert.deepEqual(JSON.parse(data.get('lumenProgressV1')),remote);
assert([...data.values()].includes(JSON.stringify(local)),'exact obsolete save is archived');
assert.equal(cloudSafelyCoversLocal(remote,local),false,'stale cloud cannot remove reset epoch');
console.log('PASS explicit quest reset and exact local archive');
function memory(){
 const map=new Map();return {map,get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
function indexed(){const map=new Map();return {map,entries:async prefix=>[...map].filter(([k])=>k.startsWith(prefix)),get:async k=>map.get(k)??null,put:async(k,v)=>{if(map.has(k)&&map.get(k)!==v)throw Error('Conflict');map.set(k,v)},remove:async(k,v)=>{assert.equal(map.get(k),v);map.delete(k)}}}
const unaffected={solved:true,badges:{autonomy:true},performance:{bestTime:9}},richLocal={...local,shards:7,xp:400,canonicalQuestState:{...local.canonicalQuestState,untouched:unaffected}};
const aligned=alignQuestResets(richLocal,remote);
assert.deepEqual(aligned.profile.canonicalQuestState.untouched,unaffected);
assert.equal(aligned.profile.shards,7);assert.equal(aligned.profile.xp,400);
assert.deepEqual(richLocal.canonicalQuestState.q,local.canonicalQuestState.q,'pure alignment');
assert.equal(alignQuestResets(aligned.profile,remote).changed,false,'idempotent epoch');
assert.throws(()=>alignQuestResets(remote,local),/stale/);
assert.throws(()=>alignQuestResets(local,{canonicalQuestState:{q:{resetRevision:-1}}}),/Invalid/);
const denied=memory();denied.setItem('lumenProgressV1',JSON.stringify(local));
denied.setItem('lumenCloudOwnerId','player');
denied.setItem=()=>{throw Error('quota')};
await assert.rejects(installVerifiedQuestResets(denied,remote,{userId:'player'}),/quota/);
assert.equal(denied.getItem('lumenProgressV1'),JSON.stringify(local));
const switched=memory();switched.setItem('lumenProgressV1',JSON.stringify(local));
await assert.rejects(installVerifiedQuestResets(switched,remote,{userId:'player',sessionValid:()=>false}),/session/);
for(const device of [memory(),memory()]){
 device.setItem('lumenProgressV1',JSON.stringify(local));device.setItem('lumenCloudOwnerId','player');assert(await installVerifiedQuestResets(device,remote,{userId:'player'}));
 assert.equal(JSON.parse(device.getItem('lumenProgressV1')).canonicalQuestState.q.solved,false);
}
const s=memory(),fallback=indexed(),outbox=createDurableCanonicalVictoryOutbox(s,{fallback});
const old=await outbox.enqueue('player','q',{facts:{seconds:1}},{operationId:'old'});
const oldKey='lumenCanonicalVictoryOutboxV2:player:old';s.setItem(oldKey,JSON.stringify(old));
await outbox.enqueue('player','q',{facts:{seconds:120}},{operationId:'qr1.current'});
await outbox.enqueue('player','untouched',{facts:{seconds:5}},{operationId:'other-quest'});
await outbox.enqueue('other-player','q',{facts:{seconds:2}},{operationId:'other-player'});
assert.equal(await outbox.retireQuestResets('player',remote),1);
assert.deepEqual((await outbox.pending('player')).map(e=>e.operationId).sort(),['other-quest','qr1.current']);
assert.equal((await outbox.pending('other-player')).length,1);
const archive=[...fallback.map].find(([k])=>k.startsWith('lumenQuestResetIntentArchiveV1:'));
assert.deepEqual(JSON.parse(archive[1]).copies.map(c=>c.raw),[JSON.stringify(old),JSON.stringify(old)]);
assert.equal(await outbox.retireQuestResets('player',remote),0);
assert.equal(obsoleteQuestIntent({questId:'q',operationId:'qr10.wrong'},remote),true,'prefix must match full epoch');
const blockedStore=memory(),blockedIndexed=indexed(),blockedOutbox=createDurableCanonicalVictoryOutbox(blockedStore,{fallback:blockedIndexed});
await blockedOutbox.enqueue('player','q',{facts:{seconds:1}},{operationId:'stale'});
blockedIndexed.put=async()=>{throw Error('quota')};blockedStore.setItem=()=>{throw Error('quota')};
await assert.rejects(blockedOutbox.retireQuestResets('player',remote),/quota/);
assert.equal((await blockedOutbox.pending('player')).length,1,'no archive means no retirement');
// A new catalogue grid is not a new account-reset epoch. The first replay
// is queued with the live grid version while the cloud still shows the old win.
const revisedQuest=canonicalQuestList().find(q=>q.id==='pack-real-adventure-09-q071');
assert.equal(revisedQuest.gridRevision,3);
const priorWin={solved:true,badges:{mastery:true},performance:{bestTime:42},gridRevision:2,resetRevision:2,resetAt:'2026-11-08T00:00:00Z'};
const migratedCloud={canonicalQuestState:{[revisedQuest.id]:priorWin}};
const liveGridRevision=id=>id===revisedQuest.id?revisedQuest.gridRevision:undefined;
for(const unavailableRead of [false,true]){
 const cache=memory(),disk=indexed(),queue=createDurableCanonicalVictoryOutbox(cache,{fallback:disk});
 const victory=await queue.enqueue('player',revisedQuest.id,{facts:{seconds:60}},{operationId:'qr2.gv3.pending'});
 const key='lumenCanonicalVictoryOutboxV2:player:qr2.gv3.pending';
 cache.setItem(key,JSON.stringify(victory));
 if(unavailableRead)disk.entries=async()=>{throw Error('Temporary IndexedDB read failure')};
 assert.equal(await queue.retireQuestResets('player',migratedCloud,{gridRevisionForQuest:liveGridRevision}),0,
  'The current grid victory must never be treated as revoked during hydration');
 assert.deepEqual(await queue.pending('player'),[victory]);
 assert.equal(cache.getItem(key),JSON.stringify(victory));
 assert.equal([...disk.map.keys()].some(k=>k.startsWith('lumenQuestResetIntentArchiveV1:')),false);
 // Manual retry unpauses the original intent, then the authoritative
 // command can confirm the same immutable operation and retain its badges.
 let sent=0;
 const confirmed=await replayCanonicalVictoryOutbox(queue,'player',async (id,reward,options)=>{
  assert.equal(id,revisedQuest.id);assert.equal(options.operationId,victory.operationId);
  assert.deepEqual(reward,victory.reward);sent++;
  return {profile:{canonicalQuestState:{[id]:{...priorWin,gridRevision:3}}}};
 });
 assert.equal(sent,1);assert.equal(confirmed.length,1);
 assert.equal(confirmed[0].profile.canonicalQuestState[revisedQuest.id].performance.bestTime,42);
 assert.equal(confirmed[0].profile.canonicalQuestState[revisedQuest.id].badges.mastery,true);
}
assert.equal(obsoleteQuestIntent({questId:revisedQuest.id,operationId:'qr1.gv3.old-reset'},migratedCloud,3),true);
assert.equal(obsoleteQuestIntent({questId:revisedQuest.id,operationId:'qr2.gv2.previous-grid'},migratedCloud,3),false,'Earlier-grid receipt recovery is unchanged');
assert.equal(obsoleteQuestIntent({questId:revisedQuest.id,operationId:'qr2.gv3.current'},migratedCloud,1),true,'stale client catalogue does not lower a cloud revision');
assert.deepEqual(migratedCloud.canonicalQuestState[revisedQuest.id],priorWin);
console.log('PASS current-grid win survives the previous-grid cloud state and can be replayed');
const quest=canonicalQuestList().find(q=>q.legacyIndex===null),attemptStore=memory(),engine=createAttemptEngine({storage:attemptStore});
const board=quest.reg.map(row=>row.map(()=>0)),oldAttempt=engine.create({questId:quest.id,board,gridRevision:quest.gridRevision??0});
assert.equal(engine.restore({questId:quest.id,questResetRevision:1}),null);
assert([...attemptStore.map.values()].some(raw=>JSON.parse(raw).attemptId===oldAttempt.attemptId),'old active attempt archived');
const newAttempt=engine.create({questId:quest.id,board,questResetRevision:1,gridRevision:quest.gridRevision??0});
assert.match(newAttempt.attemptId,/^qr1\./);
const progress={canonicalQuestState:{[quest.id]:{...remote.canonicalQuestState.q}},xp:400,shards:7,autonomousWins:2,stars:{},challenges:{}};
assert.equal(canonicalAttemptToResume(oldAttempt,[quest],{ownerId:'player',progress}),null);
assert.equal(canonicalAttemptToResume(newAttempt,[quest],{ownerId:'player',progress}),quest);
const facts={seconds:120,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:true,qualifiedDay:'2026-11-08',qualifiedAt:'2026-11-08T12:00:00Z'};
const result=applyQuestVictory(progress,quest,facts);
assert.equal(result.firstCompletion,true);assert.equal(progress.xp,400);assert.equal(progress.shards,7);assert.equal(progress.autonomousWins,2);
assert.equal(progress.canonicalQuestState[quest.id].runPerformance.bestTime,120);
assert.equal(progress.canonicalQuestState[quest.id].badges.speed,false,'old fast record is gone');
console.log('PASS two-device reset, scoped outbox retirement, archive failure, attempts and no duplicate rewards');

// Exercise the actual hydration hook: reset retirement precedes any replay or
// wallet work, the obsolete profile is archived, and stale in-memory play reloads.
const source=gameScreenSource();
const start=source.indexOf('afterAuthCloudSync:async()=>{')+'afterAuthCloudSync:async()=>{'.length;
const end=source.indexOf('},holdLegacyMergeForFullRestore',start);assert(end>start);
for(const changeSession of [false,true]){
 const cache=memory(),store=indexed(),queue=createDurableCanonicalVictoryOutbox(cache,{fallback:store});
 cache.setItem('lumenProgressV1',JSON.stringify(local));cache.setItem('lumenCloudOwnerId','player');
 await queue.enqueue('player','q',{facts:{seconds:1}},{operationId:'old-device'});
 let reloads=0,context;
 context=vm.createContext({cloudHydrationGeneration:0,qaActive:false,lumenUser:{id:'player'},lumenSupabase:{},
  canonicalRecoveryContext:null,canonicalRecovery:{cancel(){}},sessionStorage:{getItem:()=>null},
  cloudProfileReady:false,cloudProfileBaseline:null,localStorage:cache,lumenProgress:local,
  confirmVerifiedProfile:(...args)=>context.loadVerifiedProfile(...args),
  loadVerifiedProfile:async()=>{if(changeSession)context.lumenUser={id:'replacement'};return structuredClone(remote)},
  currentCatalogueOrigin:{},canonicalQuestById:id=>canonicalQuestList().find(q=>q.id===id),canonicalVictoryOutbox:queue,installVerifiedQuestResets,
  location:{reload:()=>reloads++},console:{warn:()=>assert.fail('Reset hydration unexpectedly failed')},
  recordCloudDiagnostic:()=>{},updateAuthUI:()=>assert.fail('Reset must reload before UI hydration')});
 await vm.runInContext('(async()=>{'+source.slice(start,end)+'})()',context);
 assert.equal(reloads,changeSession?0:1);
 assert.equal(JSON.parse(cache.getItem('lumenProgressV1')).canonicalQuestState.q.solved,changeSession);
 assert.equal((await queue.pending('player')).length,changeSession?1:0);
 assert.equal(context.cloudProfileReady,false,'no stale ready profile published');
}
console.log('PASS production hydration reset ordering and session switch');
const coordinatedStorage=memory(),coordinatedStore=indexed(),rawBox=createDurableCanonicalVictoryOutbox(coordinatedStorage,{fallback:coordinatedStore});
await rawBox.enqueue('player','q',{facts:{seconds:1}},{operationId:'stale-coordinated'});
let session={userId:'player',client:{},generation:1};
const facade=createPersistenceCoordinator({session:()=>session}).register(rawBox),write=coordinatedStore.put;
coordinatedStore.put=async(key,raw)=>{await write(key,raw);session={...session,generation:2}};
await assert.rejects(facade.retireQuestResets('player',remote),/session|changed/i);
assert.equal((await rawBox.pending('player')).length,1,'coordinator generation prevents stale cleanup');
const shadow=createPersistenceCoordinator({mode:'shadow'}).register(rawBox);
assert.throws(()=>shadow.retireQuestResets('player',remote),/Read-only/);
console.log('PASS coordinator generation and read-only reset guards');
for(const changedPart of ['session','owner','cache']){
 const guarded=memory(),original=JSON.stringify(local);guarded.setItem('lumenCloudOwnerId','player');guarded.setItem('lumenProgressV1',original);
 let valid=true;
 await assert.rejects(installVerifiedQuestResets(guarded,remote,{userId:'player',sessionValid:()=>valid,preserveSnapshot:async(_storage,_prefix,raw)=>{
  assert.equal(raw,original);
  if(changedPart==='session')valid=false;
  else if(changedPart==='owner')guarded.setItem('lumenCloudOwnerId','replacement');
  else guarded.setItem('lumenProgressV1','newer local bytes');
 }}),/changed/);
 assert.equal(guarded.getItem('lumenProgressV1'),changedPart==='cache'?'newer local bytes':original);
}
const unavailable=memory(),unavailableRaw=JSON.stringify(local);unavailable.setItem('lumenCloudOwnerId','player');unavailable.setItem('lumenProgressV1',unavailableRaw);
await assert.rejects(installVerifiedQuestResets(unavailable,remote,{userId:'player',preserveSnapshot:async()=>{throw Error('archive unavailable')}}),/archive unavailable/);
assert.equal(unavailable.getItem('lumenProgressV1'),unavailableRaw);
console.log('PASS asynchronous reset archive failures preserve original, newer local state and account/session ownership');
const larger=memory(),largerRaw=JSON.stringify(local),largerSet=larger.setItem;let roomCalls=0,refused=false;
larger.setItem('lumenCloudOwnerId','player');larger.setItem('lumenProgressV1',largerRaw);
larger.setItem=(key,value)=>{if(key==='lumenProgressV1'&&!refused){refused=true;throw new DOMException('Synthetic larger projection quota','QuotaExceededError')}largerSet(key,value)};
assert(await installVerifiedQuestResets(larger,remote,{userId:'player',makeRoom:async(_storage,{sessionValid})=>{assert(sessionValid());assert.equal(larger.getItem('lumenProgressV1'),largerRaw);roomCalls++;return {archived:1,failed:false,interrupted:false}}}));
assert.equal(roomCalls,1,'Larger cache gets one bounded maintenance attempt');
assert([...larger.map.values()].includes(largerRaw),'Original is still retained after freeing space');
const full=memory(),fullRaw=JSON.stringify(local);full.setItem('lumenCloudOwnerId','player');full.setItem('lumenProgressV1',fullRaw);
full.setItem=()=>{throw new DOMException('Synthetic full local storage','QuotaExceededError')};
await assert.rejects(installVerifiedQuestResets(full,remote,{userId:'player'}),error=>error.code==='RECOVERY_STORAGE_UNAVAILABLE');
assert.equal(full.getItem('lumenProgressV1'),fullRaw,'Both stores unavailable cannot authorize a reset');
console.log('PASS reset cache growth retry and both-stores-unavailable preservation');
const challengeStorage=memory(),challengeEngine=createAttemptEngine({storage:challengeStorage});
const challengeAttempt=challengeEngine.create({questId:quest.id,mode:'challenge',challengeId:'social-only',board,gridRevision:1,questResetRevision:1});
assert.equal(challengeAttempt.questResetRevision,undefined,'campaign reset does not version a social attempt');
challengeEngine.start();challengeEngine.markAssistance();challengeEngine.commitMistake();
const restoredChallenge=createAttemptEngine({storage:challengeStorage}).restore({questId:quest.id,mode:'challenge',gridRevision:1,questResetRevision:2});
assert.equal(restoredChallenge.attemptId,challengeAttempt.attemptId);
assert.equal(restoredChallenge.assistanceUsed,true);assert.equal(restoredChallenge.mistakeCommitted,true);
console.log('PASS personal campaign reset preserves social challenge attempt identity and facts');

