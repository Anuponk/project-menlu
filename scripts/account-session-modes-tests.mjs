import {gameScreenSource} from './game-screen-source.mjs';
import {createTranslator} from '../src/ui/i18n.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createCloudPersistence} from '../src/persistence/cloud.js';
function harness({session=null,readSession,verifyError=null}={}){
 let callback;const queue=[],events=[],calls=[];
 const model={lumenUser:null,lumenSupabase:{auth:{
  onAuthStateChange:fn=>{callback=fn},
  getSession:async()=>readSession?readSession():{data:{session}},
  verifyOtp:async value=>{calls.push(['verify',value]);if(!verifyError)callback('PASSWORD_RECOVERY',{user:{id:'recovering'}});return {error:verifyError}},
  signOut:async value=>{calls.push(['signOut',value]);return {error:null}}
 },rpc:async name=>{calls.push([name]);return {data:[],error:null}}}};
 const api=createCloudPersistence(model,{onAccountChanged:e=>events.push(e.type),refreshJourney:()=>{},renderDaily:()=>{},holdLegacyMergeForFullRestore:async()=>true,afterAuthCloudSync:async()=>calls.push(['hydrate',model.lumenUser.id])},{console:{warn:()=>{}},setTimeout:fn=>queue.push(fn)});
 return {api,model,calls,events,queue,event:(...args)=>callback(...args),drain:async()=>{while(queue.length)await queue.shift()()}};
}
let resolveRead;
const h=harness({readSession:()=>new Promise(resolve=>resolveRead=resolve)});
const loading=h.api.initLumenCloud();
while(!resolveRead)await Promise.resolve();
h.event('SIGNED_IN',{user:{id:'player'}});
resolveRead({data:{session:null}});await loading;await h.drain();
assert.equal(h.model.lumenUser.id,'player');
assert.equal(h.calls.filter(c=>c[0]==='hydrate').length,1);
h.event('SIGNED_IN',{user:{id:'other'}});h.event('SIGNED_OUT',null);await h.drain();
assert.equal(h.model.lumenUser,null);
assert.equal(h.calls.filter(c=>c[0]==='hydrate').length,1);
globalThis.window={location:{href:'https://lumen.nopuna.fr/?lumen_confirm='+('a'.repeat(64))+'&type=recovery'},history:{replaceState(){},state:null}};
const recovery=harness({session:{user:{id:'recovering'}}});
await recovery.api.initLumenCloud();await recovery.drain();
assert.ok(recovery.events.includes('password_recovery'));
assert.equal(recovery.calls.some(c=>c[0]==='signOut'),false);
assert.equal(recovery.model.lumenUser.id,'recovering');
const expired=harness({session:{user:{id:'existing'}},verifyError:{message:'expired'}});
await expired.api.initLumenCloud();
assert.equal(expired.model.lumenUser.id,'existing');
assert.equal(expired.calls.some(c=>c[0]==='signOut'),false);
delete globalThis.window;
await recovery.api.signOut();assert.deepEqual(recovery.calls.at(-1),['signOut',{scope:'local'}]);
const cloud=fs.readFileSync('src/persistence/cloud.js','utf8'),ui=gameScreenSource(),html=fs.readFileSync('index.html','utf8');
assert.doesNotMatch(cloud,/sendEmailOtp|verifyEmailOtp|requestLumenAuthMail\("magiclink"/);
assert.doesNotMatch(html,/id="account(?:LegacyOtp|Otp|EmailSend)/);
assert.match(html,/id="accountOptinLater"[^>]*>Retour au jeu/);assert.match(html,/Continuer avec Google/);
assert.match(cloud,/signInWithPassword/);assert.match(ui,/requestPasswordRecovery\(email\)/);
// #820: recovery opens the dedicated password screen (no longer the account editor).
assert.match(ui,/if\(event\?\.type==="password_recovery"\)openPasswordRecovery\(\)/);
assert.match(ui,/renderDaily\(\);\s*refreshJourney\(\);updateAuthUI\(\)/);
console.log('Account session regressions passed: startup race, sign-out before deferred restore, recovery, failed-link preservation, local-only logout and two public modes.');

// Exercise the real menu renderer while the SDK has not finished restoration.
const {default:vm}=await import('node:vm');
const {functionSource}=await import('./source-tools.mjs');
const {gameplayDomainState}=await import('../src/persistence/gameplay-sync.js');
const authNodes=new Map();
for(const id of ['mobileAuthStatus','mobileAuthAction','mobileAccount','mobileAuthPopover','guestSaveExplainer','accountProfileEditor','editAccountProfile','retryAccountSync'])authNodes.set(id,{textContent:'',disabled:false,hidden:false,dataset:{},classList:{toggle(){}},setAttribute(){}});
const recoveryState=new Map([['lumenPasswordRecoveryPending','1']]);
// #1177: the same session action moves between the guest header and the account section.
const menuHeader=authNodes.get('mobileAuthPopover'),sessionAction=authNodes.get('mobileAuthAction');
const accountBody={append(node){node.parentElement=this}};
menuHeader.insertBefore=function(node,before){assert.equal(before,authNodes.get('retryAccountSync'));node.parentElement=this};
sessionAction.parentElement=menuHeader;
const menuContext=vm.createContext({t:createTranslator().t,v2Shell:{active:()=>true},document:{getElementById:id=>authNodes.get(id),querySelector:selector=>{assert.equal(selector,'#mySpaceAccount .my-space-body');return accountBody}},sessionStorage:{getItem:k=>recoveryState.get(k)??null,removeItem:k=>recoveryState.delete(k)},
 gameplayDomainState,qaActive:false,cloudHydrationGeneration:0,canonicalRecoveryContext:null,
 syncAdministrationMenu(){},voyager:null,lumenUser:null,lumenSupabase:{},authSessionPending:true,canonicalOutboxNotice:null,cloudProfileReady:false,cloudProfileFailure:null,lumenNickname:'',cloudProfileBusy:false,cloudProfileDirty:false,navigator:{onLine:true}});
vm.runInContext(functionSource(ui,'cloudReconciliationMessage'),menuContext);
vm.runInContext(functionSource(ui,'gameplaySyncState'),menuContext);
menuContext.updateAccountSwitchHold=()=>{};
const recoveryScreen={opened:0,missing:0,phase:'idle'};
menuContext.openPasswordRecovery=()=>{recoveryScreen.opened++};
menuContext.passwordRecoveryFlow=()=>({state:{phase:recoveryScreen.phase},sessionMissing(){recoveryScreen.missing++}});
for(const name of ['passwordRecoveryPending','renderMobileAuthCopy','syncMobileAuthUI'])vm.runInContext(functionSource(ui,name),menuContext);menuContext.syncMobileAuthUI();
assert.equal(authNodes.get('mobileAuthAction').disabled,true,'No sign-in prompt while an existing session is still loading');
assert(!authNodes.get('mobileAuthAction').textContent.includes('Se connecter'));
assert.equal(authNodes.get('guestSaveExplainer').hidden,true);
assert.equal(recoveryState.get('lumenPasswordRecoveryPending'),'1','Pending restore must not clear password-recovery state');
assert.equal(recoveryScreen.opened,0,'No recovery screen before the session is known');
menuContext.authSessionPending=false;menuContext.lumenUser={id:'restored-player'};menuContext.syncMobileAuthUI();
assert.equal(sessionAction.parentElement,accountBody,'Restored account offers sign-out inside Account');
assert.equal(recoveryScreen.opened,1,'A restored recovery session reopens the dedicated screen');
assert.equal(authNodes.get('mobileAuthAction').disabled,false);assert(!authNodes.get('mobileAuthAction').textContent.includes('Se connecter'));
recoveryScreen.phase='form';menuContext.lumenUser=null;menuContext.syncMobileAuthUI();
assert.equal(sessionAction.parentElement,menuHeader,'Sign-in returns to the guest header');
assert.equal(recoveryScreen.missing,1,'Losing the session ends an open recovery form');recoveryScreen.phase='idle';
assert.equal(authNodes.get('mobileAuthAction').disabled,false);assert(authNodes.get('mobileAuthAction').textContent.includes('Se connecter'));
console.log('The mobile account menu distinguishes pending restoration, a restored account and a confirmed guest');

// A hung restore keeps the previous account covered and exposes a single retry
// diagnostic, even when the UI is refreshed by other account events.
{
 const nodes=new Map(),observed=[];
 let fire,scheduled=0;
 const holdContext=vm.createContext({t:createTranslator().t,
  document:{body:{classList:{toggle(){}}},getElementById:id=>{
   if(!nodes.has(id))nodes.set(id,{});
   return nodes.get(id);
  }},
  navigator:{onLine:true},sessionStorage:{setItem(){},removeItem(){}},
  profileHoldOwner:undefined,profileHoldTimer:null,profileHoldTimedOut:false,
  lumenUser:{id:'confirmed'},authSessionPending:false,cloudProfileFailure:null,
  refreshAdventureOffer:null,updateSignedOutScreen(){},accountSwitchPending:()=>true,
  setTimeout(fn,ms){assert.equal(ms,15000);fire=fn;return ++scheduled},clearTimeout(){},
  recordCloudDiagnostic:(event,detail)=>observed.push({event,...detail})});
 vm.runInContext(functionSource(ui,'updateAccountSwitchHold'),holdContext);
 holdContext.updateAccountSwitchHold();holdContext.updateAccountSwitchHold();
 assert.equal(nodes.get('accountSwitchHold').hidden,false);
 assert.equal(nodes.get('accountSwitchHoldRetry').hidden,true);
 assert.equal(scheduled,1);
 fire();holdContext.updateAccountSwitchHold();
 assert.equal(nodes.get('accountSwitchHold').hidden,false);
 assert.equal(nodes.get('accountSwitchHoldRetry').hidden,false);
 assert.equal(scheduled,1);
 assert.deepEqual(observed,[{event:'profile_hold_timeout',signedIn:true,sessionPending:false}]);
}

// A nickname must never replace the actual sync verdict.
recoveryState.clear();menuContext.lumenUser={id:'restored-player'};menuContext.lumenNickname='Anupon';menuContext.cloudProfileReady=true;
menuContext.cloudProfileBusy=false;menuContext.cloudProfileDirty=false;menuContext.navigator={onLine:true};
menuContext.syncMobileAuthUI();
assert.match(authNodes.get('mobileAuthStatus').textContent,/Progression synchronis/,'Healthy named accounts need an explicit success verdict');
for(const change of ['busy','dirty','offline','failure','pending']){
 menuContext.cloudProfileBusy=change==='busy';menuContext.cloudProfileDirty=change==='dirty';menuContext.navigator.onLine=change!=='offline';
 menuContext.cloudProfileFailure=change==='failure'?{reason:'legacy_mirror'}:null;menuContext.canonicalOutboxNotice=change==='pending'?'pending':null;
 menuContext.syncMobileAuthUI();assert.doesNotMatch(authNodes.get('mobileAuthStatus').textContent,/Progression synchronis/,change+' must not announce successful synchronization');
}

// Finishing a flush refreshes a diagnostic already open, after clearing busy.
menuContext.canonicalOutboxNotice=null;
for(const detail of ['canonical_reward_conflict','storage_quota','backup_unverified']){
 menuContext.cloudProfileFailure={reason:'partial_reconciliation',detail};menuContext.syncMobileAuthUI();
 assert.match(authNodes.get('mobileAuthStatus').textContent,/conservées/);
 assert.doesNotMatch(authNodes.get('mobileAuthStatus').textContent,/Progression synchronis/);
 assert.equal(authNodes.get('retryAccountSync').hidden,false,'Held reconciliation offers a safe retry');
}
const verdicts=[];
const flushContext=vm.createContext({legacyCommandInFlight:false,cloudProfileBusy:false,cloudProfileDirty:false,cloudProfileReady:true,
 lumenUser:{id:'a'},lumenSupabase:{},qaActive:false,authSessionPending:false,lumenProgress:{solved:{},badges:{}},cloudProfileBaseline:{solved:{},badges:{}},cloudProfileInFlight:null,unconfirmedWrites:{clear(){}},cloudProfileFailure:null,
 compareAndSwapCloudProfile:async()=>({solved:{},badges:{}}),verifyLegacyProgressMirror:async()=>({ok:true}),recordCloudDiagnostic(){},
 syncMobileAuthUI(){verdicts.push(flushContext.cloudProfileBusy)}});
vm.runInContext(functionSource(ui,'flushCloudProfile'),flushContext);
assert.equal(await flushContext.flushCloudProfile(),true);assert.deepEqual(verdicts,[false],'Refresh the visible verdict after releasing the busy state');
