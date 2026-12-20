import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FUNNEL_STEPS,FUNNEL_RESULTS,createSignupFunnel,signupResultDetail} from '../src/analytics/signup-funnel.js';
import {renderSignupFunnel,buildSignupFunnelModel,funnelRate,SMALL_SAMPLE} from '../src/ui/analytics-signup-funnel.js';

// #1360 · the guest journey at the account wall (docs/ANALYTICS_1360.md).
const guest=()=>{const calls=[];return {calls,session:{owner:'guest-a',client:{rpc:async(name,args)=>{calls.push({name,...args});return {data:null,error:null}}}}}};

const settle=()=>new Promise(r=>setTimeout(r,0));
// No guest session, or the audience opt-out: nothing leaves.
{
 const g=guest();
 createSignupFunnel({session:()=>null}).step('wall_shown','quest_milestone');
 assert.equal(createSignupFunnel({session:()=>g.session,optedOut:()=>true}).step('wall_shown','quest_milestone'),false,'opt-out');
 await settle();
 assert.deepEqual(g.calls,[]);
}
// A session still being read back after a reload: the step waits for it.
{
 const g=guest();
 createSignupFunnel({session:()=>new Promise(r=>setTimeout(()=>r(g.session),5))}).step('wall_shown','quest_milestone');
 await new Promise(r=>setTimeout(r,20));
 assert.deepEqual(g.calls.map(c=>c.p_step),['wall_shown'],'sent once the guest session is back');
}

// Closed lists: a step and, at most, a category; never free text.
{
 const g=guest(),f=createSignupFunnel({session:()=>g.session});
 assert.equal(f.step('wall_shown','quest_milestone'),true);
 assert.equal(f.step('request_result','player@example.test'),false,'no e-mail');
 assert.equal(f.step('request_result','Error: boom'),false,'no message');
 assert.equal(f.step('request_sent','facebook'),false);
 assert.equal(f.step('cta_signup','extra'),false);
 assert.equal(f.step('q7_entered'),false,'server steps are never sent');
 await settle();
 assert.deepEqual(g.calls,[{name:'lumen_signup_funnel_step',p_step:'wall_shown',p_detail:'quest_milestone'}]);
 for(const step of FUNNEL_STEPS)assert.match(step,/^[a-z_]+$/);
 for(const detail of FUNNEL_RESULTS)assert.match(detail,/^[a-z_]{1,32}$/);
}

// Bounded: three sends of the same step per page, forty steps per page.
{
 const g=guest(),f=createSignupFunnel({session:()=>g.session,limit:5});
 for(let i=0;i<5;i++)f.step('closed');
 await settle();
 assert.equal(g.calls.length,3,'a repeated step is sent three times at most');
 f.step('cta_signup');f.step('cta_signin');f.step('method_email');
 await settle();
 assert.equal(g.calls.length,5,'the page limit holds');
}

// A new e-mail request after a pending confirmation is a resend.
{
 const g=guest(),f=createSignupFunnel({session:()=>g.session});
 f.request('email_signup');f.step('request_result','pending_confirmation');f.request('email_signup');
 await settle();
 assert.deepEqual(g.calls.map(c=>c.p_step+':'+c.p_detail),['request_sent:email_signup','request_result:pending_confirmation','resend:','request_sent:email_signup']);
}

// A thrown client never reaches the game.
{
 let unhandled=0;const count=()=>unhandled++;process.on('unhandledRejection',count);
 createSignupFunnel({session:()=>{throw Error('boom')}}).step('closed');
 const g={owner:'x',client:{rpc:()=>{throw Error('offline')}}};
 createSignupFunnel({session:()=>g}).step('closed');
 createSignupFunnel({session:()=>Promise.reject(Error('restore failed'))}).step('closed');
 await new Promise(r=>setTimeout(r,10));
 process.off('unhandledRejection',count);
 assert.equal(unhandled,0,'nothing escapes to the game');
}

// Sanitised result categories of the e-mail answer.
assert.equal(signupResultDetail({ok:true,pendingConfirmation:true}),'pending_confirmation');
assert.equal(signupResultDetail({ok:true}),'connected');
assert.equal(signupResultDetail({ok:false,reason:'email'}),'invalid_email');
assert.equal(signupResultDetail({ok:false,reason:'password'}),'password');
assert.equal(signupResultDetail({ok:false,reason:'signup_rate_limited'}),'rate_limited');
assert.equal(signupResultDetail({ok:false,reason:'signup_unavailable'}),'unavailable');
assert.equal(signupResultDetail({ok:false,reason:'whatever the server said'}),'signup_failed');
assert.equal(signupResultDetail({ok:false},{createUser:false}),'signin_failed');
assert.equal(signupResultDetail(null,{thrown:true}),'unreachable');

// Cockpit model: screen steps over measured journeys, server steps over the cohort,
// no percentage under the small sample, never 0 for « not measured ».
{
 assert.deepEqual(buildSignupFunnelModel(null),{available:false});
 assert.equal(funnelRate(3,SMALL_SAMPLE-1),null,'small sample: counts only');
 assert.equal(funnelRate(5,20),25);
 const m=buildSignupFunnelModel({days:30,windowHours:168,measuredSince:'2026-12-20T09:00:00Z',cohort:20,instrumented:12,notInstrumented:8,windowOpen:2,
  steps:{wall_shown:12,cta_signup:5,method_google:3,request_sent:4,closed:6},requests:{google:3,email_signup:1},results:{pending_confirmation:1,'connected':2},
  merged:3,mergedNew:2,mergedExisting:1,confirmed:3,enteredQ7:2,pendingConfirmation:1,medianMinutesToMerge:4.24,medianMinutesToQ7:9});
 assert.equal(m.available,true);
 assert.equal(m.screen.find(s=>s.step==='wall_shown').rate,100,'over the 12 measured journeys');
 assert.equal(m.screen.find(s=>s.step==='closed').rate,50);
 assert.equal(m.server.find(s=>s.field==='merged').rate,15,'over the whole cohort of 20');
 assert.deepEqual(m.results.map(r=>r.detail),['pending_confirmation','connected']);
 assert.equal(m.medianToMerge,4.2);
 const none=buildSignupFunnelModel({cohort:4,instrumented:0,notInstrumented:4,steps:{},merged:1});
 assert.equal(none.screen.every(s=>s.rate===null),true,'nothing measured is never shown as 0 %');
}

// The client module and the cockpit never handle an identifier or an e-mail.
for(const file of ['src/analytics/signup-funnel.js','src/ui/analytics-signup-funnel.js']){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 assert.doesNotMatch(source,/localStorage|email\s*:|user_id|nickname/,file+' handles no identifier');
}
console.log('signup-funnel-1360-tests passed');

// Every result category has its cockpit label in each catalogue (the key is built at render).
for(const locale of ['fr','en','es']){
 const {default:cat}=await import(`../src/ui/locales/${locale}/admin-activity.js`);
 for(const r of FUNNEL_RESULTS)assert.equal(typeof cat[`admin.activity.sfResult_${r}_label`],'string',`${locale}: label for ${r}`);
}
console.log('signup funnel #1360 labels: ok');

// #1386: a zero-win window can still contain a measured invitation.
{
 const host={querySelector:()=>null,querySelectorAll:()=>[]};
 const data={cohort:0,q6Unconfirmed:1};
 renderSignupFunnel(host,{data});
 assert.match(host.innerHTML,/victoire non confirmée après 1 h · 1/);
 assert.equal(buildSignupFunnelModel(data).cohort,0);
 renderSignupFunnel(host,{data:{cohort:0}});
 assert.doesNotMatch(host.innerHTML,/victoire non confirmée/,'older RPC has no measurement');
}
