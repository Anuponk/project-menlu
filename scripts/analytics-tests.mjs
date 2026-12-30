import {gameScreenSource} from './game-screen-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {functionSource} from './source-tools.mjs';
import {createAnalytics,attemptAnalyticsProperties} from '../src/analytics/events.js';
const baseline='dcd9f3c872e623541be698edc212b64589d3b164';
const source=(process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):execFileSync('git',['show',baseline+':index.html'],{encoding:'utf8'})).replace(/\r/g,'');
async function fixture(search,legacy,offline){
 const values=new Map(),calls=[],warnings=[];let sequence=0,client=null;
 const environment={localStorage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)},crypto:{randomUUID:()=>++sequence===1?'anonymous-id':'session-id'},location:{search},console:{warn:(...args)=>warnings.push(String(args[0]))},analyticsAllowed:()=>true};
 let api,context;
 if(legacy){context={...environment,URLSearchParams,lumenSupabase:null};vm.createContext(context);vm.runInContext(functionSource(source,'lumenId')+'\nconst lumenAnonymousId=lumenId("lumenAnonymousIdV1");const lumenSessionId=crypto.randomUUID();\n'+functionSource(source,'trackLumenEvent')+'\n'+functionSource(source,'captureReferral'),context);api=context}
 else api=createAnalytics(()=>client,environment);
 await api.trackLumenEvent('ignored_before_client');
 client={async rpc(name,args){calls.push({name,args});if(offline)throw Error('fixture offline');return {error:null}}};
 if(legacy)context.lumenSupabase=client;
 await api.trackLumenEvent('session_start',null,{standalone:false});await api.trackLumenEvent('puzzle_start',3,{sector:0});await api.trackLumenEvent('hint_used',3);api.captureReferral();await new Promise(resolve=>setTimeout(resolve,0));
 return {values:[...values].filter(([key])=>!['lumenAnalyticsSessionV2','lumenAnalyticsSessionStartV1'].includes(key)),calls:JSON.parse(JSON.stringify(calls)),warnings:[...warnings]};
}
// #316/#170: optional analytics is opt-in, never inferred from a login or a
// functional guest identifier. The family launch has no opt-in provider yet.
{
 const values=new Map(),calls=[];let allowed=false,id=0;
 const env={localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},crypto:{randomUUID:()=>String(++id)},location:{hostname:'lumen.nopuna.fr',search:'?ref=friend'},console:{warn:()=>{}}};
 const client={rpc:async (...args)=>calls.push(args)};
 const api=createAnalytics(()=>client,env);
 await api.trackLumenEvent('session_start');api.captureReferral();
 assert.equal(calls.length,0,'no optional analytics without an explicit permission provider');
 for(const key of ['lumenAnalyticsSessionV2','lumenAnalyticsSessionStartV1','lumenReferral'])assert.equal(values.has(key),false,'no optional tracking storage before permission: '+key);
 assert.ok(values.has('lumenAnonymousIdV1'),'functional guest identity is retained for challenges/feedback/migration');
 env.analyticsAllowed=()=>allowed;
 await api.trackLumenEvent('puzzle_start',1);assert.equal(calls.length,0);
 allowed=true;
 await api.trackLumenEvent('session_start');await api.trackLumenEvent('session_start');
 assert.equal(calls.length,1,'explicit permission retains session deduplication');
 allowed=false;
 const before=JSON.stringify([...values]);
 await api.trackLumenEvent('puzzle_complete',1);api.captureReferral();
 assert.equal(calls.length,1,'revocation is checked for every event');
 assert.equal(JSON.stringify([...values]),before,'no optional storage touched after revocation');
 env.analyticsAllowed=()=>{throw Error('permission unavailable')};
 await api.trackLumenEvent('session_start');assert.equal(calls.length,1,'permission failures must fail closed');
}
for(const search of ['', '?ref=friend_123','?ref=%3Cbad%3E%20reference','?ref='+('x'.repeat(100))])for(const offline of [false,true]){
 const modern=await fixture(search,false,offline),legacy=await fixture(search,true,offline);
 for(const call of modern.calls)assert.equal(call.args.p_properties.traffic_type,'human');
 for(const call of modern.calls)delete call.args.p_properties.traffic_type;
 assert.deepEqual(modern,legacy);
}
console.log(JSON.stringify({baseline,fixtures:8,identityStorage:'identical',eventsAndPayloads:'identical',referralSanitization:'identical',liveWrites:false}));


{
 const props=attemptAnalyticsProperties({
  attempt:{attemptId:"a-1",mode:"campaign",activeDuration:12345,resetCount:2,assistanceUsed:true,mistakeCommitted:false,qualifying:true},
  questIndex:19,gridSize:7,constellationIndex:2,constellationName:"Orion",solvedCount:19,questAttemptNumber:3,guidedEnabled:true,autoMarkingEnabled:false
 },{outcome:"success"});
 assert.deepEqual(props,{
  attempt_id:"a-1",attempt_mode:"campaign",run_index:3,active_seconds:12.3,reset_count:2,assistance_used:true,mistake_committed:false,qualifying:true,
  quest_index:19,grid_size:7,constellation_index:2,constellation_name:"Orion",progress_solved:19,quest_attempt_number:3,guided_enabled:true,auto_marking_enabled:false,outcome:"success"
 });
}

const cockpitMigration=fs.readFileSync('supabase/migrations/20261005_lumen_admin_cockpit.sql','utf8');
// A restored/challenge attempt describes the board actually played, even when
// the catalogue already advertises a different replacement revision.
{
 const ctx={attemptEngine:{snapshot:()=>({gridRevision:2})},canonicalActiveQuest:{gridRevision:3},canonicalQuestForLegacy:()=>null,
  readQuestView:()=>({id:'q',ordinal:1}),lumenProgress:{},canonicalQuestList:()=>[],canonicalConstellationQuests:()=>[],CONTENT_CONSTELLATIONS:[],
  attemptAnalyticsProperties:(_facts,extra)=>extra,canonicalScopeProgress:()=>({completed:0}),guidedErrorsEnabled:()=>false,
  document:{getElementById:()=>null},n:5,levelIndex:0,socialChallenge:null};
 vm.createContext(ctx);vm.runInContext(functionSource(gameScreenSource(),'currentAttemptAnalytics'),ctx);
 assert.equal(ctx.currentAttemptAnalytics().grid_revision,2,'played attempt revision owns analytics, not a newer catalogue grid');
 assert.equal('daily_day' in ctx.currentAttemptAnalytics(),false,'campaign attempts carry no daily field');
 // #882: a daily attempt stays attempt_mode=challenge and is told apart by daily fields.
 ctx.socialChallenge={daily:true,training:false,day:'2026-11-23'};
 assert.deepEqual([ctx.currentAttemptAnalytics().daily_day,ctx.currentAttemptAnalytics().daily_training],['2026-11-23',false]);
 ctx.socialChallenge={daily:true,training:true,day:'2026-11-23'};assert.equal(ctx.currentAttemptAnalytics().daily_training,true);
}
// Inactivity while the page stays open starts a fresh browser session.
{
 const values=new Map(),calls=[];let sequence=0,now=1800000000000;
 const original=Date.now;
 try{
  Date.now=()=>now;
  const api=createAnalytics(()=>({rpc:async(name,args)=>calls.push(args)}),{analyticsAllowed:()=>true,localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},crypto:{randomUUID:()=>String(++sequence)},location:{hostname:'lumen.nopuna.fr'},console});
  await api.trackLumenEvent('session_start');const first=api.lumenSessionId;
  now+=31*60*1000;await api.trackLumenEvent('session_start');
  assert.notEqual(api.lumenSessionId,first,'idle open page must renew its analytics session');
  assert.equal(calls.length,2,'new session gets its own opening event');
 }finally{Date.now=original}
}
assert.match(cockpitMigration,/analytics_cockpit/,'cockpit RPCs must be capability protected');
assert.match(cockpitMigration,/attempt_completed/,'canonical attempt completion must be accepted');
assert.match(cockpitMigration,/p_puzzle_id between 1 and 10000/,'analytics must not retain historical 100 quest ceiling');
assert.match(cockpitMigration,/p_puzzle_id,null,greatest/,'feedback backend must discard board state');
assert.match(cockpitMigration,/revoke all on function public\.lumen_admin_cockpit\(integer\) from public,anon/,'anonymous users must not read cockpit');
assert.match(fs.readFileSync('src/analytics/events.js','utf8'),/lumenAnalyticsSessionV2/,'analytics session must survive reload inside inactivity window');

// Local/browser quality gates must never write to production analytics.
const analyticsSource=fs.readFileSync('src/analytics/events.js','utf8');

assert.match(analyticsSource,/traffic_type:trafficType/,'analytics events must carry an explicit traffic type');
assert.match(analyticsSource,/localTestHost\?'automated_test':'human'/,'local browser tests must be classified separately from humans');
assert.match(analyticsSource,/test_run_id/,'automated analytics supports a test run id');

const adminAccountsMigration=fs.readFileSync('supabase/migrations/20261007_lumen_admin_accounts.sql','utf8');
assert.match(adminAccountsMigration,/from auth\.users u/,'admin account directory must use the authentication source of truth');
assert.match(adminAccountsMigration,/capability='analytics_cockpit'/,'account emails require the analytics cockpit capability');
assert.match(adminAccountsMigration,/revoke all on function public\.lumen_admin_accounts\(integer\) from public,anon/,'anonymous users must never list account emails');
assert.doesNotMatch(fs.readFileSync('src/analytics/events.js','utf8'),/\bemail\b/i,'analytics client must not collect email');
// #1566: the in-game window that listed the account directory is gone; the RPC stays guarded above.
assert.doesNotMatch(gameScreenSource(),/lumen_admin_accounts/,'the game no longer reads the account directory');

// Production isolation: localhost automation never sends events to the live RPC.
{
 const calls=[];const values=new Map();let id=0;
 const env={localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},crypto:{randomUUID:()=>String(++id)},location:{hostname:'localhost',search:''},console:{warn:()=>{}}};
 const api=createAnalytics(()=>({rpc:async (...args)=>{calls.push(args)}}),env);
 await api.trackLumenEvent('puzzle_start',1);
 await api.trackLumenEvent('session_start');
 assert.equal(calls.length,0,'automated browser tests must not write analytics to production');
}
// Reloading within a session must not count as a new session.
{
 const calls=[];const values=new Map();let id=0;
 const env={localStorage:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},crypto:{randomUUID:()=>String(++id)},location:{hostname:'lumen.nopuna.fr',search:''},console:{warn:()=>{}},analyticsAllowed:()=>true};
 const client={rpc:async (...args)=>{calls.push(args)}};
 await createAnalytics(()=>client,env).trackLumenEvent('session_start');
 await createAnalytics(()=>client,env).trackLumenEvent('session_start');
 assert.equal(calls.length,1,'reloading within an analytics session must not emit a second session_start');
}
