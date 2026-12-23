import {gameScreenSource} from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AUDIENCE_OPT_OUT_KEY,audienceOptedOut,setAudienceOptOut,audiencePlatform,audienceProperties,attemptClosure} from '../src/analytics/audience.js';
import {createAnalytics} from '../src/analytics/events.js';
import {createScreenJournal} from '../src/analytics/screen-journal.js';
import {createAttemptEngine,ATTEMPT_STATES} from '../src/game/attempt-engine.js';

// #1251 · audience measurement exempt from consent (docs/ANALYTICS_1251.md).
const memory=()=>{const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>void m.set(k,String(v)),removeItem:k=>void m.delete(k)}};

// Opposition: per device, and the Global Privacy Control signal counts as one.
{
 const storage=memory();
 assert.equal(audienceOptedOut({storage,navigator:{}}),false,'measured by default');
 setAudienceOptOut(true,{storage});
 assert.equal(storage.getItem(AUDIENCE_OPT_OUT_KEY),'1');
 assert.equal(audienceOptedOut({storage,navigator:{}}),true);
 setAudienceOptOut(false,{storage});
 assert.equal(audienceOptedOut({storage,navigator:{}}),false);
 assert.equal(audienceOptedOut({storage,navigator:{globalPrivacyControl:true}}),true,'GPC objects');
 assert.equal(audienceOptedOut({storage:{getItem(){throw Error('denied')}},navigator:{}}),false);
}

// Platform: web, android_app, ios_pwa only.
{
 const win=(ua,{standalone=false,display=false,referrer='',native=false,play=false}={})=>({navigator:{userAgent:ua,standalone},document:{referrer},
  matchMedia:()=>({matches:display}),LUMEN_NATIVE_APP:native,sessionStorage:{getItem:k=>play&&k==='lumenPlayAppLaunch'?'1':null}});
 const iphone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',android='Mozilla/5.0 (Linux; Android 15)';
 assert.equal(audiencePlatform(win(android)),'web','Chrome Android is the web');
 assert.equal(audiencePlatform(win(android,{display:true})),'web','an Android PWA is the web');
 assert.equal(audiencePlatform(win(android,{referrer:'android-app://fr.nopuna.lumen'})),'android_app');
 assert.equal(audiencePlatform(win(android,{play:true})),'android_app','Play app launch remembered for the tab');
 assert.equal(audiencePlatform(win(android),{native:true}),'android_app','native version captured');
 assert.equal(audiencePlatform(win(iphone)),'web','Safari iOS is the web');
 assert.equal(audiencePlatform(win(iphone,{standalone:true})),'ios_pwa');
 assert.equal(audiencePlatform(win('Mozilla/5.0 (Windows NT 10.0)')),'web');
}

// Properties: a closed list, never the free or identifying ones.
{
 const p=audienceProperties({attempt_id:'a1',stable_quest_id:'q1',quest_ordinal:3,constellation_name:'Lyra',email:'x@y',acquisition_channel:'video',
  active_seconds:12.5,assistance_used:true,qualifying:true,progress_solved:4,entry_point:'campaign',nested:{a:1},app_version:'1.2.3'},'ios_pwa');
 assert.deepEqual(p,{basis:'audience',platform:'ios_pwa',attempt_id:'a1',entry_point:'campaign',stable_quest_id:'q1',quest_ordinal:3,
  active_seconds:12.5,assistance_used:true,app_version:'1.2.3'});
 assert.equal(audienceProperties({},'tv').platform,'web');
}

// Closure: non-won campaign/replay attempts only, bounded.
{
 const base={attemptId:'a-1',questId:'q-7',mode:'campaign',state:'PAUSED',startedAt:1,activeDuration:95_400,helpUses:{hint:2,verify:1},mistakeCommitted:true};
 const c=attemptClosure(base,'abandoned',{now:Date.parse('2026-12-06T10:00:00Z'),platform:'android_app',version:'1.2.3+9'});
 assert.deepEqual(c,{attempt_id:'a-1',quest_id:'q-7',kind:'new',outcome:'abandoned',active_seconds:95,hints:2,verifies:1,guided:0,mistake:true,
  closed_at:'2026-12-06T10:00:00.000Z',platform:'android_app',version:'1.2.3+9'});
 assert.equal(attemptClosure({...base,mode:'replay'},'replaced').kind,'replay');
 assert.equal(attemptClosure({...base,activeDuration:99_999_999},'replaced').active_seconds,21600,'6 h at most');
 assert.equal(attemptClosure({...base,mode:'challenge'},'replaced'),null,'challenges are measured elsewhere');
 assert.equal(attemptClosure({...base,state:'COMPLETED'},'replaced'),null,'a victory is never a closure');
 assert.equal(attemptClosure({...base,startedAt:null},'replaced'),null,'an unstarted grid is no attempt');
 assert.equal(attemptClosure(base,'solved'),null);
 assert.equal(attemptClosure({...base,attemptId:'bad id!'},'replaced'),null);
}

// P1: attempt events reach the server only for a signed-in account that did not
// object, reduced, once per attempt; other events stay behind the opt-in.
{
 let signedIn=false,optOut=false;const calls=[];const store=memory();let seq=0;
 const api=createAnalytics(()=>({rpc:async(name,args)=>{calls.push({name,args})}}),{localStorage:store,crypto:{randomUUID:()=>'id-'+(++seq)+'-0000'},
  location:{hostname:'lumen.nopuna.fr',search:''},console:{warn(){}},audienceAllowed:()=>signedIn&&!optOut,platform:()=>'ios_pwa',version:()=>'9.9.9'});
 const props={attempt_id:'att-1',stable_quest_id:'q1',constellation_name:'Lyra',progress_solved:3};
 await api.trackLumenEvent('attempt_started',1,props);
 assert.equal(calls.length,0,'guests are never measured');
 signedIn=true;
 await api.trackLumenEvent('session_start',null,{});
 await api.trackLumenEvent('hint_used',1,props);
 await api.trackLumenEvent('attempt_completed',1,props);
 assert.equal(calls.length,0,'only attempt_started / attempt_abandoned are audience events');
 await api.trackLumenEvent('attempt_started',1,props);
 await api.trackLumenEvent('attempt_started',1,props);
 assert.equal(calls.length,1,'once per attempt');
 const {args}=calls[0];
 assert.equal(calls[0].name,'lumen_track_event');
 assert.deepEqual(args.p_properties,{basis:'audience',platform:'ios_pwa',attempt_id:'att-1',stable_quest_id:'q1',app_version:'9.9.9',traffic_type:'human'});
 await api.trackLumenEvent('attempt_abandoned',1,{...props,reason:'explicit'});
 assert.equal(calls.length,2);
 optOut=true;
 await api.trackLumenEvent('attempt_started',1,{...props,attempt_id:'att-2'});
 assert.equal(calls.length,2,'opposition stops it');
 optOut=false;
 await api.trackLumenEvent('attempt_started',1,{stable_quest_id:'q1'});
 assert.equal(calls.length,2,'no attempt identifier, no event');
 // Automated local traffic is never sent.
 const local=createAnalytics(()=>({rpc:async()=>calls.push('x')}),{localStorage:memory(),crypto:{randomUUID:()=>'r-0000000'},location:{hostname:'localhost'},console,audienceAllowed:()=>true});
 await local.trackLumenEvent('attempt_started',1,{attempt_id:'att-3'});
 assert.equal(calls.length,2);
}

// P2 + P3: closures stored once, sent with the screen call (platform attached),
// removed once answered; resend-safe; opposition forgets them; old servers.
function setup({respond=()=>({data:{}}),enabled=()=>true}={}){
 const storage=memory(),calls=[],timers=[];let id=0;
 const journal=createScreenJournal({rpc:async(name,args)=>{calls.push({name,args:structuredClone(args)});return respond(args,calls.length)},storage,
  now:()=>Date.parse('2026-12-06T10:00:00Z'),randomId:()=>'batch-'+String(++id).padStart(4,'0'),setTimer:(fn)=>{timers.push(fn);return timers.length},clearTimer:()=>{},
  platform:()=>'android_app',enabled});
 return {storage,calls,timers,journal};
}
const closure=(id,extra={})=>({attempt_id:id,quest_id:'q1',kind:'new',outcome:'replaced',active_seconds:30,hints:0,verifies:0,guided:0,mistake:false,closed_at:'2026-12-06T09:59:00.000Z',platform:'web',...extra});
{
 const {storage,calls,journal}=setup();
 assert.equal(journal.close(closure('c1')),false,'guest: nothing');
 journal.use('user-a');
 assert.equal(journal.close(closure('c1')),true);
 assert.equal(journal.close(closure('c1')),false,'one closure per attempt');
 assert.ok(storage.getItem('lumenAttemptClosuresV1:user-a').includes('c1'),'kept on the device until answered (offline, killed app)');
 journal.view('sky');journal.view('play');
 const r=await journal.flush();
 assert.equal(calls.length,1,'counters and closures in one call');
 assert.deepEqual(Object.keys(calls[0].args).sort(),['p_batch_id','p_closures','p_platform','p_views']);
 assert.equal(calls[0].args.p_platform,'android_app');
 assert.equal(calls[0].args.p_closures.length,1);
 assert.equal(r.closed,1);
 assert.equal(storage.getItem('lumenAttemptClosuresV1:user-a'),null,'forgotten once answered');
 assert.equal(journal.snapshot().closures.length,0);
}
{
 // Offline: the closure stays; a reopened app (new journal) sends it, alone.
 let offline=true;
 const first=setup({respond:()=>offline?{error:{code:'NETWORK'}}:{data:{}}});
 first.journal.use('user-a');first.journal.close(closure('c2'));
 await first.journal.flush();
 assert.equal(first.journal.snapshot().closures.length,1,'kept after a failure');
 const again=createScreenJournal({rpc:async(n,args)=>{first.calls.push({args});return {data:{}}},storage:first.storage,randomId:()=>'batch-zzzz',setTimer:()=>0,clearTimer:()=>{}});
 again.use('user-a');
 assert.equal(again.snapshot().closures.length,1,'survives a restart');
 await again.flush();
 assert.deepEqual(first.calls.at(-1).args.p_views,[],'closures travel alone when no counter is due');
 assert.equal(again.snapshot().closures.length,0);
 // Bounded per call.
 const many=setup();many.journal.use('user-b');
 for(let i=0;i<25;i++)many.journal.close(closure('m'+i));
 await many.journal.flush();
 assert.equal(many.calls[0].args.p_closures.length,10,'≤ 10 closures per call');
 assert.equal(many.journal.snapshot().closures.length,15);
}
{
 // A server without #1251: counters still go through the (batch, views) call, closures wait.
 const {calls,journal}=setup({respond:args=>'p_platform' in args?{error:{code:'PGRST202'}}:{data:{}}});
 journal.use('user-a');journal.view('sky');journal.close(closure('c3'));
 await journal.flush();
 assert.equal(calls.length,2);
 assert.deepEqual(Object.keys(calls[1].args).sort(),['p_batch_id','p_views']);
 assert.equal(journal.snapshot().closures.length,1,'closures kept for an updated server');
 assert.equal(journal.snapshot().outbox.length,0,'counters settled');
}
{
 // Opposition: nothing counted, and what was waiting is forgotten.
 let allowed=true;
 const {storage,calls,journal}=setup({enabled:()=>allowed});
 journal.use('user-a');journal.view('sky');journal.close(closure('c4'));
 allowed=false;
 assert.equal(journal.view('play'),false);
 assert.equal(journal.close(closure('c5')),false);
 await journal.flush();
 assert.equal(calls.length,0);
 assert.equal(storage.getItem('lumenAttemptClosuresV1:user-a'),null);
 assert.deepEqual(journal.snapshot().pending,{});
}

// Attempt engine: one closure when a started attempt is abandoned, or when its slot
// is really overwritten by another attempt; never for a victory or a clear().
{
 const data=new Map();let wall=1_000_000,mono=10_000;const closed=[];
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const make=()=>createAttemptEngine({storage,now:()=>wall,perfNow:()=>mono,onClose:(a,o)=>closed.push({id:a.attemptId,o,ms:a.activeDuration,state:a.state})});
 const e=make();
 const a=e.create({questId:'q1',board:[[0]]});
 e.create({questId:'q2',board:[[0]]});
 assert.equal(closed.length,0,'an unstarted grid is never closed');
 const b=e.snapshot();e.start();mono+=4000;
 e.create({questId:'q3',board:[[0]]});
 assert.deepEqual(closed.map(c=>[c.id,c.o,c.ms]),[[b.attemptId,'replaced',4000]],'replaced with its active time');
 assert.notEqual(a.attemptId,b.attemptId);
 // Background/pause time is excluded.
 e.start();mono+=1000;e.pause();mono+=60_000;e.resume();mono+=500;
 e.abandon();
 assert.equal(closed.at(-1).o,'abandoned');assert.equal(closed.at(-1).ms,1500);
 e.create({questId:'q4',board:[[0]]});
 assert.equal(closed.length,2,'an abandoned attempt is not closed twice');
 // Victory.
 e.start();e.complete();e.create({questId:'q5',board:[[0]]});
 assert.equal(closed.length,2,'a victory is never a closure');
 // A review grid that does not persist before start leaves the previous attempt
 // resumable: no closure until its slot is overwritten.
 e.start();const started=e.snapshot();
 const e2=make();
 e2.create({questId:'review',board:[[0]],persistBeforeStart:false});
 assert.equal(closed.length,2,'slot not overwritten yet');
 assert.equal(e2.restore({questId:'q5'})?.attemptId,started.attemptId,'still resumable');
 assert.equal(closed.length,2);
 e2.create({questId:'review',board:[[0]],persistBeforeStart:false});
 e2.start();
 assert.deepEqual(closed.at(-1),{id:started.attemptId,o:'replaced',ms:0,state:ATTEMPT_STATES.PAUSED});
 // clear() closes nothing.
 mono+=10;e2.clear();e2.create({questId:'q6',board:[[0]]});
 assert.equal(closed.length,3);
}

// Wiring and privacy pages.
{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/<input id="audienceMeasure" type="checkbox" checked>/,'opposition switch in Mon espace');
 const game=gameScreenSource();
 assert.match(game,/onClose:closeAudienceAttempt/);
 assert.match(game,/audienceAllowed:audienceOn/);
 assert.match(game,/function audienceOn\(\)\{return commerceSignedIn\(\)&&!audienceOptedOut\(\)\}/,'signed-in accounts only, opposition respected');
 for(const page of ['confidentialite.html','privacy-policy.html','politica-privacidad.html']){
  const text=readFileSync(new URL('../'+page,import.meta.url),'utf8');
  assert.match(text,/id="audience-measurement"/,page+' describes the audience measurement');
  assert.match(text,/13/,page+' states the retention');
 }
}
console.log('audience-1251-tests passed');
