import test from 'node:test';
import assert from 'node:assert/strict';
import {commitQuestCommand,loadCommittedQuestAttempt} from '../src/persistence/quest-command.js';
import {applyQuestVictory} from '../src/campaign/quest-victory.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {cloudSafelyCoversLocal,reconcileCompatibleCloudProfiles} from '../src/persistence/cloud-profile.js';
const quest=canonicalQuestList().find(q=>q.legacyIndex===null);
const facts={seconds:45,assistanceUsed:false,mistakeCommitted:false,qualifying:true,hintUsed:false,challengeFailed:false,qualifiedDay:'2026-10-22',qualifiedAt:'2026-10-22T10:00:00.000Z'};

test('verified newer V2 replay restores across devices while preserving first-win and unknown evidence',async()=>{
 const local={xp:42,shards:7,skyScore:0,daily:{},solved:{},historyBackup:{},noHint:{},stars:{},challenges:{},performances:{},badges:{},legacyVictoryRevision:1,canonicalQuestState:{[quest.id]:{solved:true,stars:1,badges:{autonomy:true},performance:{seconds:80},future:{keep:true}}}};
 const remote=structuredClone(local);applyQuestVictory(remote,quest,{...facts,seconds:80});remote.legacyVictoryRevision=2;
 assert.equal(cloudSafelyCoversLocal(local,remote),true,'An old V1 cache may adopt a verified V2 summary');
 const old=structuredClone(remote);applyQuestVictory(remote,quest,{...facts,seconds:20,qualifiedAt:'2026-10-22T10:16:00.000Z'});remote.legacyVictoryRevision=3;
 assert.equal(cloudSafelyCoversLocal(old,remote),true,'Newer replay metadata may cover an older acknowledged run');
 const v1=JSON.parse(JSON.stringify(old));v1.canonicalQuestState[quest.id].badges.mastery=true;
 assert.equal(cloudSafelyCoversLocal(old,v1),true,'A recovered V1 badge may extend top-level awards without rewriting the V2 summary');
 assert.equal(cloudSafelyCoversLocal(remote,old),false,'Older server data never erases a newer local run');
 for(const field of ['performance','future']){const changed=structuredClone(remote);changed.canonicalQuestState[quest.id][field]={changed:true};assert.equal(cloudSafelyCoversLocal(local,changed),false,'Immutable/unknown evidence cannot be replaced');}
 const storage={getItem:()=>JSON.stringify(old)};
 const result=await reconcileCompatibleCloudProfiles({rpc(){throw Error('Dominant server restore must not write')}},storage,remote,{userId:'owner'});
 assert.equal(result.status,'cloud_dominant');assert.deepEqual(result.profile,remote);
});
// combined=false models a server before #697 (explicitly missing endpoint).
function fixture({combined=false}={}){
 let profile={xp:42,shards:7,autonomousWins:2,solved:{},badges:{},canonicalQuestState:{}},receipt=null,writes=0;
 const calls=[];
 const client={rpc:async(name,args)=>{
  calls.push(name);
  if(name==='lumen_commit_quest_command'){
   if(!receipt){const outcome=applyQuestVictory(profile,quest,args.p_facts);writes++;
    receipt={request:{version:2,operationId:args.p_operation_id,questId:args.p_quest_id,facts:structuredClone(args.p_facts)},outcome,recordedAt:'2026-10-22T10:01:00Z'};
   }
   throw Error('Lost response after commit');
  }
  if(name==='lumen_get_quest_command_verified'){
   if(!combined)return {data:null,error:{code:'PGRST202'},status:404};
   const own=receipt?.request.operationId===args.p_operation_id?receipt:null;
   return {data:{version:1,receipt:structuredClone(own),profile:own?structuredClone(profile):null}};
  }
  if(name==='lumen_get_quest_command')return {data:structuredClone(receipt)};
  if(name==='lumen_restore_profile')return {data:structuredClone(profile)};
  throw Error('Unexpected RPC '+name);
 }};
 return {client,calls,get profile(){return profile},set profile(v){profile=v},get receipt(){return receipt},set receipt(v){receipt=v},get writes(){return writes}};
}
test('lost write response uses exact independent receipt and current profile without a second reward',async()=>{
 const f=fixture(),reward={facts},options={userId:'owner'};
 const a=await commitQuestCommand(f.client,quest,reward,'run-reset-0',options);
 assert(a.newlyCompleted&&a.outcome.dailyQualified);assert.equal(a.profile.xp,57);assert.equal(a.profile.shards,8);
 f.profile.shards=2; // A newer, authoritative spend must survive receipt retry.
 const b=await commitQuestCommand(f.client,quest,reward,'run-reset-0',options);
 assert.equal(f.writes,1);assert.equal(b.profile.shards,2);
 assert.deepEqual(f.calls.slice(-3),['lumen_commit_quest_command','lumen_get_quest_command','lumen_restore_profile']);
 const recovered=await loadCommittedQuestAttempt(f.client,quest,'run-reset-0',options);
 assert.equal(recovered.newlyCompleted,false);assert.deepEqual(recovered.reward.facts,facts);assert.equal(recovered.profile.shards,2);
});
test('unconfirmed receipt, altered facts, solved-only projection and account change all retain the intention',async()=>{
 for(const mode of ['missing','altered','solved-only','account']){
  const f=fixture(),rpc=f.client.rpc;let valid=true;
  f.client.rpc=async(name,args)=>{
   const result=await rpc(name,args).catch(e=>{if(mode==='account')valid=false;throw e});
   if(name==='lumen_get_quest_command'){
    if(mode==='missing')return {data:null};
    if(mode==='altered')result.data.request.facts.seconds++;
   }
   if(name==='lumen_restore_profile'&&mode==='solved-only')result.data.canonicalQuestState[quest.id]={solved:true};
   return result;
  };
  await assert.rejects(commitQuestCommand(f.client,quest,{facts},'run-reset-0',{userId:'owner',sessionValid:()=>valid}));
  assert.equal(f.writes,1);
 }
});
test('missing read-only endpoint permits V1 recovery; ambiguous failure does not downgrade',async()=>{
 const options={userId:'owner'};
 assert.equal(await loadCommittedQuestAttempt({rpc:async()=>({data:null,error:{code:'PGRST202'},status:404})},quest,'old-run',options),null);
 await assert.rejects(loadCommittedQuestAttempt({rpc:async()=>{throw Error('offline')}},quest,'old-run',options));
 await assert.rejects(loadCommittedQuestAttempt({rpc:async()=>({data:[]})},quest,'old-run',options),'An unverified successful shape cannot downgrade');
});

test('official timing survives lost response, read-back and receipt replay; missing projection is never confirmed',async()=>{
 const f=fixture(),timed={...facts,seconds:60,assistanceUsed:true,hintUsed:true,timing:{version:1,gridRevision:quest.gridRevision??0,helpUses:{hint:5,verify:0,guided:0}}};
 const saved=await commitQuestCommand(f.client,quest,{facts:timed},'official-reset-0',{userId:'owner'});
 assert.equal(saved.profile.canonicalQuestState[quest.id].runPerformance.officialTimes[quest.gridRevision??0],135);
 const recovered=await loadCommittedQuestAttempt(f.client,quest,'official-reset-0',{userId:'owner'});
 assert.deepEqual(recovered.reward.facts,timed);assert.equal(f.writes,1);
 delete f.profile.canonicalQuestState[quest.id].runPerformance.officialTimes;
 await assert.rejects(loadCommittedQuestAttempt(f.client,quest,'official-reset-0',{userId:'owner'}),/Official time projection unconfirmed/);
});

test('#697: combined verified read replaces the receipt and profile round trips with identical checks',async()=>{
 const f=fixture({combined:true}),options={userId:'owner'};
 const a=await commitQuestCommand(f.client,quest,{facts},'combined-0',options);
 assert(a.newlyCompleted);assert.equal(a.profile.xp,57);
 assert.deepEqual(f.calls,['lumen_commit_quest_command','lumen_get_quest_command_verified']);
 f.profile.shards=2; // A newer authoritative spend still wins over the receipt.
 const recovered=await loadCommittedQuestAttempt(f.client,quest,'combined-0',options);
 assert.equal(recovered.profile.shards,2);assert.deepEqual(recovered.reward.facts,facts);assert.equal(f.writes,1);
 assert.deepEqual(f.calls.slice(-1),['lumen_get_quest_command_verified']);
 assert.equal(await loadCommittedQuestAttempt(f.client,quest,'never-sent',options),null);
});
test('#697: combined read keeps every refusal (altered facts, solved-only, missing receipt, malformed shape)',async()=>{
 for(const mode of ['missing','altered','solved-only','no-profile','profile-without-receipt','array']){
  const f=fixture({combined:true}),rpc=f.client.rpc;
  f.client.rpc=async(name,args)=>{
   const result=await rpc(name,args);
   if(name==='lumen_get_quest_command_verified'){
    if(mode==='missing')return {data:{version:1,receipt:null,profile:null}};
    if(mode==='altered')result.data.receipt.request.facts.seconds++;
    if(mode==='solved-only')result.data.profile.canonicalQuestState[quest.id]={solved:true};
    if(mode==='no-profile')result.data.profile=null;
    if(mode==='profile-without-receipt')result.data.receipt=null;
    if(mode==='array')return {data:[]};
   }
   return result;
  };
  await assert.rejects(commitQuestCommand(f.client,quest,{facts},'run-reset-0',{userId:'owner'}),undefined,mode);
  assert.equal(f.writes,1,mode);
 }
});
test('#697: an explicitly missing combined endpoint falls back once to the two independent reads',async()=>{
 const f=fixture(),options={userId:'owner'};
 await commitQuestCommand(f.client,quest,{facts},'fallback-0',options);
 await loadCommittedQuestAttempt(f.client,quest,'fallback-0',options);
 assert.deepEqual(f.calls,['lumen_commit_quest_command','lumen_get_quest_command_verified','lumen_get_quest_command','lumen_restore_profile',
  'lumen_get_quest_command','lumen_restore_profile'],'the missing endpoint is not probed again on this client');
 const failing={rpc:async name=>name==='lumen_get_quest_command_verified'?{data:null,error:{code:'57014'},status:500}:Error('must not fall back')};
 await assert.rejects(loadCommittedQuestAttempt(failing,quest,'x',options),'A server failure never selects another read path');
});

// #1425: the light command answers with the receipt and the changed entries since the
// base the device proved; nothing else is read when the rebuilt profile has exactly the
// stored digest. Any doubt reads the receipt and the full profile as before.
import {jsonbDigest} from '../src/persistence/jsonb-digest.js';
function lightFixture({mode='ok'}={}){
 const base={xp:42,shards:7,autonomousWins:2,solved:{},badges:{},canonicalQuestState:{}};
 let profile=structuredClone(base),receipt=null,writes=0;const calls=[];
 const client={rpc:async(name,args)=>{
  calls.push([name,Object.hasOwn(args||{},'p_base_sha256')]);
  if(name==='lumen_commit_quest_command'){
   if(mode==='old-server'&&Object.hasOwn(args,'p_base_sha256'))return {data:null,error:{code:'PGRST202'},status:404};
   const before=structuredClone(profile);
   if(!receipt){const outcome=applyQuestVictory(profile,quest,args.p_facts);writes++;
    receipt={request:{version:2,operationId:args.p_operation_id,questId:args.p_quest_id,facts:structuredClone(args.p_facts)},outcome,recordedAt:'2026-12-22T14:00:00Z'}}
   if(mode==='error')return {error:{code:'57014'},status:500};
   if(!Object.hasOwn(args,'p_base_sha256'))return {data:{profile:structuredClone(profile),...structuredClone(receipt)}};
   const patch=[];
   for(const key of new Set([...Object.keys(before),...Object.keys(profile)])){
    const a=before[key],b=profile[key];if(JSON.stringify(a)===JSON.stringify(b))continue;
    if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
     for(const sub of new Set([...Object.keys(a),...Object.keys(b)]))if(JSON.stringify(a[sub])!==JSON.stringify(b[sub]))
      patch.push(b[sub]===undefined?{op:'remove',path:[key,sub]}:{op:'set',path:[key,sub],value:b[sub]});
    }else patch.push(b===undefined?{op:'remove',path:[key]}:{op:'set',path:[key],value:b});
   }
   const sha=mode==='bad-digest'?'0'.repeat(64):await jsonbDigest(profile);
   const proved=args.p_base_sha256===await jsonbDigest(before);
   return {data:{version:2,...structuredClone(receipt),sha256:sha,patch:proved?patch:null}};
  }
  if(name==='lumen_get_quest_command_verified')return {data:{version:1,receipt:structuredClone(receipt),profile:receipt?structuredClone(profile):null}};
  throw Error('Unexpected RPC '+name);
 }};
 return {client,calls,base,get profile(){return profile},get writes(){return writes}};
}
test('#1425: light command installs the rebuilt profile without any read',async()=>{
 const f=lightFixture(),options={userId:'owner',base:f.base};
 const result=await commitQuestCommand(f.client,quest,{facts},'light-1',options);
 assert.deepEqual(f.calls,[['lumen_commit_quest_command',true]],'one call, no receipt or profile read');
 assert.deepEqual(result.profile,f.profile);assert.equal(result.newlyCompleted,true);assert.equal(result.alreadySaved,false);
 assert.equal(f.writes,1);
});
test('#1425: an unproved base, a wrong digest or an error read the receipt and the full profile',async()=>{
 for(const [mode,base] of [['ok',{other:true,solved:{},badges:{}}],['bad-digest','same'],['error','same'],['ok',null]]){
  const f=lightFixture({mode});
  const result=await commitQuestCommand(f.client,quest,{facts},'light-'+mode,{userId:'owner',base:base==='same'?f.base:base});
  assert.deepEqual(f.calls.map(c=>c[0]),['lumen_commit_quest_command','lumen_get_quest_command_verified'],mode);
  assert.deepEqual(result.profile,f.profile,mode);assert.equal(f.writes,1,mode);
 }
});
test('#1425: a server without the light overload keeps the four-argument command',async()=>{
 const f=lightFixture({mode:'old-server'});
 const first=await commitQuestCommand(f.client,quest,{facts},'light-old',{userId:'owner',base:f.base});
 assert.deepEqual(f.calls,[['lumen_commit_quest_command',true],['lumen_commit_quest_command',false],['lumen_get_quest_command_verified',false]]);
 assert.deepEqual(first.profile,f.profile);assert.equal(f.writes,1);
 f.calls.length=0;
 await commitQuestCommand(f.client,quest,{facts},'light-old',{userId:'owner',base:f.base});
 assert.deepEqual(f.calls.map(c=>c[1]),[false,false],'not asked again on this client');
});
