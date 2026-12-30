const SCOPE_PATH='/src/ui/notifications/';
const WORKER_PATH='/src/ui/daily-push-worker.js';
const DEVICE_KEY='lumenDailyPushDeviceV1';
const DISMISS_KEY='lumenDailyPushDismissedV1';
const UNAVAILABLE_RETRY_MS=5*60_000;
const DEVICE_RENEWAL_MS=30*24*60*60_000;
const DEVICE_RETRY_MS=60*60_000;

const TWA_KEY='lumenAndroidAppV1';
// #1034: « Autoriser les notifications » in the Android app opens the system switch for
// Lumen (native bridge from 1.0.8, code 9), which relaunches the game with this marker.
export const PUSH_SETTINGS_RETURN='lumen-push=settings';
// Since 1.0.9 the app adds Android's own switch to the return (« on » / « off »).
export const PUSH_ANDROID_STATE='lumen-android-notifications';
export const SETTINGS_INTENT='intent://notifications#Intent;scheme=lumen-app;package=com.nopuna.lumen;end';
export const SETTINGS_BRIDGE_CODE=9;
const RESUME_KEY='lumenDailyPushResumeV1';
const RESUME_MS=15*60_000;
// #1544: below this, the browser answered from its own memory without asking the app.
const APP_ANSWER_MS=100;
// Reads the return marker once and removes it from the address bar.
export function capturePushSettingsReturn({location,history}={}){
 try{
  const parts=String(location?.hash||'').replace(/^#/,'').split('&').filter(Boolean);
  if(!parts.includes(PUSH_SETTINGS_RETURN))return false;
  const android=parts.find(part=>part.startsWith(PUSH_ANDROID_STATE+'='))?.slice(PUSH_ANDROID_STATE.length+1);
  const tail=parts.filter(part=>part!==PUSH_SETTINGS_RETURN&&!part.startsWith(PUSH_ANDROID_STATE+'=')).join('&');
  history?.replaceState?.(history.state??null,'',location.pathname+location.search+(tail?'#'+tail:''));
  return {android:['on','off'].includes(android)?android:null};
 }catch{return false}
}
// The native bridge exists from the given versionCode (« 1.0.8+9 »).
export function canOpenAppSettings(where,nativeVersion){
 const code=Number(String(nativeVersion||'').split('+')[1]);
 return where==='android-app'&&Number.isInteger(code)&&code>=SETTINGS_BRIDGE_CODE;
}
// #1034: where the player must look to unblock notifications. The Android app (TWA)
// is only visible from its launch referrer, so the tab remembers it.
export function pushContext(win){
 let app=false;
 try{
  app=win.document?.referrer?.startsWith('android-app://')||win.sessionStorage?.getItem(TWA_KEY)==='1';
  if(app)win.sessionStorage?.setItem(TWA_KEY,'1');
 }catch{}
 const ua=win.navigator?.userAgent||'';
 const installed=!!(win.matchMedia?.('(display-mode: standalone)')?.matches||win.navigator?.standalone);
 if(/Android/i.test(ua))return app?'android-app':'android-browser';
 if(/iPhone|iPad|iPod/i.test(ua)||/Macintosh/i.test(ua)&&win.navigator?.maxTouchPoints>1)return installed?'ios-app':'ios-browser';
 return 'desktop';
}

// #1381: the longest wait for each browser step of an enrolment. In the Android app the
// permission goes through the app and the subscription through Chrome: a promise that never
// answers left the screen « in progress » for good, without a code. The permission leaves
// time to answer Android's dialog; the other steps are local or one network exchange.
export const PUSH_STEP_LIMITS_MS=Object.freeze({permission:120_000,worker:15_000,subscription:10_000,subscribe:30_000,request:20_000,settle:4_000});
// A step that does not answer in time fails with its own name (shown with the failure code).
export function withinTime(win,promise,ms,code){
 let timer;
 const late=new Promise((_,reject)=>{timer=win.setTimeout(()=>reject(new Error(code)),ms)});
 return Promise.race([Promise.resolve(promise),late]).finally(()=>win.clearTimeout(timer));
}

export function createDailyPushClient({win,storage=win.localStorage,getOwner,rpc,locale,
 timeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',now=Date.now,limits=PUSH_STEP_LIMITS_MS}){
 const workers=win.navigator.serviceWorker,scope=new URL(SCOPE_PATH,win.location.origin).href;
 const step=(name,promise)=>withinTime(win,promise,limits[name],'daily_push_'+name+'_timeout');
 const clock=()=>win.performance?.now?.()??Date.now();
 // #1544: how the browser answered the last request, and how fast. In the Android app a
 // « denied » within a few milliseconds is Chrome's own memory: Lumen was never asked.
 let lastRequest=null;
 async function askPermission(){
  const begin=clock();
  const answer=await step('permission',win.Notification.requestPermission());
  lastRequest={answer,ms:Math.round(clock()-begin)};
  return answer;
 }
 const subscriptionOf=registration=>step('subscription',registration.pushManager.getSubscription());
 const supported=!!(workers&&win.PushManager&&win.Notification&&win.crypto?.randomUUID);
 const permission=()=>supported?win.Notification.permission:'unsupported';
 let discovery=null,lastDeviceRefresh=null,workerChecked=false,lastRestoreCheck=null;
 // #1034: nothing navigates inside the worker's scope, so the browser would keep an old
 // reminder worker for a long time. Ask for its update once per visit (one conditional
 // request); the new worker takes over by itself. Best effort.
 function refreshWorker(){
  if(workerChecked||!supported)return;
  workerChecked=true;
  void existingRegistration().then(registration=>registration?.update?.()).catch(()=>{});
 }
 const readDevice=()=>{
  try{return JSON.parse(storage.getItem(DEVICE_KEY))}catch{return null}
 };
 // #1349: this browser completed an enrolment for this account and the player did not
 // remove it since (« Retirer cet appareil »). Only such a phone is ever repaired by itself.
 const enrolledFor=owner=>{
  const device=readDevice();
  return !!owner&&device?.owner===owner&&typeof device.timezone==='string'&&!device.removed;
 };
 async function request(owner,action,args={}){
  if(!owner||owner!==getOwner())throw new Error('daily_push_account_changed');
  const {data,error}=await step('request',rpc('lumen_daily_push_v1',{p_expected_user_id:owner,p_action:action,...args}));
  if(error||data?.version!==1||owner!==getOwner())throw new Error('daily_push_unavailable');
  return {...data,owner};
 }
 async function existingRegistration(){
  const registration=await step('worker',workers.getRegistration(scope));
  return registration?.scope===scope?registration:null;
 }
 // This browser holds no subscription on the reminder's own registration.
 async function subscriptionLost(){
  const registration=await existingRegistration();
  return !(registration&&await subscriptionOf(registration));
 }
 async function registrationForDevice(){
  const registration=await existingRegistration()||await step('worker',workers.register(WORKER_PATH,{scope:SCOPE_PATH,updateViaCache:'none'}));
  for(let elapsed=0;elapsed<8000;elapsed+=100){
   if(registration.active?.state==='activated')return registration;
   await new Promise(resolve=>win.setTimeout(resolve,100));
  }
  throw new Error('daily_push_worker_unavailable');
 }
 function setLocalDelivery(registration,enabled){
  if(!registration?.active)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const channels=new win.MessageChannel();
   const timer=win.setTimeout(()=>finish(false),2000);
   function finish(ok){
    win.clearTimeout(timer);channels.port1.close();
    if(ok)resolve();else reject(new Error('daily_push_device_state'));
   }
   channels.port1.onmessage=event=>finish(event.data===true);
   registration.active.postMessage({type:'LUMEN_DAILY_PUSH_LOCAL',enabled},[channels.port2]);
  });
 }
 async function stopLocalDelivery(){
  if(!supported)return;
  const registration=await existingRegistration();
  if(!registration)return;
  try{await setLocalDelivery(registration,false)}
  finally{
   const subscription=await subscriptionOf(registration);
   if(subscription)await step('subscription',subscription.unsubscribe());
  }
 }

 // Subscribes this browser and records it for the account, once the permission is granted.
 // One registration at a time: two interleaved ones could leave the server with an
 // endpoint the browser has already replaced.
 let registering=Promise.resolve(),restoring=null;
 function register(owner,state,options){
  const run=registering.then(()=>enrol(owner,state,options));
  registering=run.catch(()=>{});
  return run;
 }
 async function enrol(owner,state,{renew=false}={}){
   let device=readDevice();
   if(device?.owner!==owner){
    if(device)await stopLocalDelivery();
    if(owner!==getOwner())return false;
    device={owner,id:win.crypto.randomUUID()};
    storage.setItem(DEVICE_KEY,JSON.stringify(device));
   }
   const registration=await registrationForDevice();
   const key=Uint8Array.from(win.atob(state.vapidPublicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
   if(owner!==getOwner())return false;
   const existing=await subscriptionOf(registration);
   if(existing&&(renew||existing.options?.applicationServerKey&&
      !new Uint8Array(existing.options.applicationServerKey).every((value,index)=>value===key[index]))){
    // This is the dedicated registration. The root worker's subscription is independent.
    await step('subscription',existing.unsubscribe());
   }
   const subscription=await subscriptionOf(registration)||
    await step('subscribe',registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key}));
   const timezone=timeZone(),language=locale();
   try{
    const result=await request(owner,'enable',{
     p_device_id:device.id,p_expected_revision:state.revision,p_confirm_daily:true,
     p_timezone:timezone,p_locale:language,p_subscription:subscription.toJSON()
    });
    if(!result.dailyEnabled||!result.deviceRegistered)throw new Error('daily_push_not_enabled');
    if(owner!==getOwner())throw new Error('daily_push_account_changed');
    await setLocalDelivery(registration,true);
    if(owner===getOwner()){
     storage.setItem(DEVICE_KEY,JSON.stringify({owner,id:device.id,timezone,language,refreshedAt:now()}));
     return true;
    }
    await stopLocalDelivery();
    return false;
   }catch(error){
    await stopLocalDelivery().catch(()=>{});
    throw error;
   }
 }
 return {
  supported,permission,
  async read({fresh=false}={}){
   const owner=getOwner(),device=readDevice();
   if(!owner)return null;
   refreshWorker();
   if(!fresh&&discovery?.owner===owner&&now()<discovery.until)return discovery.promise;
   const memo={owner,until:Infinity,promise:null};
   memo.promise=request(owner,'read',device?.owner===owner?{p_device_id:device.id}:{})
    .then(state=>{
     memo.until=state.available||state.dailyEnabled?0:now()+UNAVAILABLE_RETRY_MS;
     return state;
    },()=>{
     // The frontend can be published before the additive database migration.
     memo.until=now()+UNAVAILABLE_RETRY_MS;
     return null;
    });
   discovery=memo;
   return memo.promise;
  },
  async enable(state){
   const owner=getOwner();
   if(!supported||!state?.available||state.owner!==owner||!state.vapidPublicKey)return false;
   // Called from the explicit click handler, before any asynchronous setup.
   if(await askPermission()!=='granted'||owner!==getOwner())return false;
   return register(owner,state);
  },
  enrolledHere(){return enrolledFor(getOwner())},
  // « Ne plus recevoir sur ce téléphone » was chosen here for this account.
  removedHere(){const device=readDevice();return !!getOwner()&&device?.owner===getOwner()&&!!device.removed},
  // #1349: the account's reminder is on and this phone was enrolled for it, but the server
  // no longer knows it or the browser lost its subscription (sign-out, expired endpoint).
  async deviceLost(state){
   const owner=getOwner();
   if(!supported||!owner||state?.owner!==owner||!state.available||!state.dailyEnabled||
      permission()!=='granted'||!enrolledFor(owner))return false;
   if(!state.deviceRegistered)return true;
   return subscriptionLost();
  },
  // #1349: repairs this phone's registration: same device identifier, never a permission
  // request (it must already be granted). The account's accord is neither asked again nor
  // changed: the server keeps the date and the revision of an existing accord, and refuses
  // a revision that moved (a reminder cut elsewhere is never switched back on from here).
  async restoreDevice(state){
   const owner=getOwner();
   if(!supported||!owner||state?.owner!==owner||!state.available||!state.dailyEnabled||
      !state.vapidPublicKey||permission()!=='granted'||!enrolledFor(owner))return false;
   // An endpoint the server dropped may be dead for the provider: take a new one.
   restoring??=register(owner,state,{renew:!state.deviceRegistered}).finally(()=>{restoring=null});
   return restoring;
  },
  async refreshDevice(){
   const owner=getOwner(),device=readDevice(),timestamp=now();
   if(!owner||device?.owner!==owner||permission()!=='granted')return;
   // #1349: an enrolled phone whose browser lost its subscription (sign-out, then the same
   // account back) is repaired here, once per visit and at most once an hour: one read,
   // and one registration only while the account's reminder is still on.
   if(enrolledFor(owner)&&!device.off&&await subscriptionLost()){
    if(owner!==getOwner()||lastRestoreCheck?.owner===owner&&timestamp-lastRestoreCheck.at<DEVICE_RETRY_MS)return;
    lastRestoreCheck={owner,at:timestamp};
    const state=await this.read();
    if(state&&!state.dailyEnabled&&readDevice()?.id===device.id)storage.setItem(DEVICE_KEY,JSON.stringify({...device,off:true}));
    if(await this.deviceLost(state))await this.restoreDevice(state);
    return;
   }
   const timezone=timeZone(),language=locale();
   if(device.timezone===timezone&&device.language===language&&timestamp-device.refreshedAt<DEVICE_RENEWAL_MS)return;
   const key=[owner,device.id,timezone,language].join('/');
   if(lastDeviceRefresh?.key===key&&timestamp-lastDeviceRefresh.at<DEVICE_RETRY_MS)return;
   lastDeviceRefresh={key,at:timestamp};
   if(await subscriptionLost()||owner!==getOwner())return;
   const state=await this.read();
   if(!state?.available||!state.dailyEnabled||!state.deviceRegistered)return;
   await request(owner,'refresh',{
    p_device_id:device.id,p_expected_revision:state.revision,p_timezone:timezone,p_locale:language
   });
   if(owner===getOwner()&&readDevice()?.id===device.id)
    storage.setItem(DEVICE_KEY,JSON.stringify({...device,timezone,language,refreshedAt:timestamp}));
  },
  async disable(state){
   const owner=getOwner(),device=readDevice();
   if(!owner||state?.owner!==owner)return;
   await request(owner,'disable',{
    p_expected_revision:state.revision,
    ...(device?.owner===owner?{p_device_id:device.id}:{})
   });
   if(device?.owner===owner){
    storage.setItem(DEVICE_KEY,JSON.stringify({...device,off:true}));
    await stopLocalDelivery();
   }
  },
  // #1544: Chrome links a reinstalled app and reads Android's switch a moment AFTER the
  // page has started: the first answer read on return may be the former one. Waits for the
  // change, never asks anything.
  async settled(){
   for(let left=limits.settle??0;permission()!=='granted'&&left>0;left-=200)
    await new Promise(resolve=>win.setTimeout(resolve,200));
   return permission()==='granted';
  },
  // Chrome tells the page when its answer changes, without a reload.
  onPermission(listener){if(supported)onPermissionChange(win,listener)},
  lastRequest(){return lastRequest},
  // #1544: what each layer says on this phone, for a player who reports a block. Yes/no and
  // durations only: no token, no address, no account. Nothing is sent.
  async diagnostic(state){
   const flag=value=>value===undefined||value===null?'?':value?'1':'0',safe=async read=>{try{return await read()}catch{return null}};
   const queried=await safe(async()=>(await win.navigator.permissions.query({name:'notifications'})).state);
   const registration=supported?await safe(existingRegistration):null;
   const subscribed=registration?await safe(async()=>!!await subscriptionOf(registration)):false;
   return ['chrome='+permission(),'query='+(queried??'?'),
    'asked='+(lastRequest?lastRequest.answer+'/'+lastRequest.ms+'ms':'no'),
    'daily: worker='+flag(!!registration?.active),'sub='+flag(subscribed),'server='+flag(state?.deviceRegistered),
    'account='+flag(state?.dailyEnabled),'enrolled='+flag(enrolledFor(getOwner()))].join(' ');
  },
  // « Vérifier à nouveau »: an explicit click only. In the Android app the page asks
  // again; since 1.0.9 the app answers from Android's own switch. An older « blocked »
  // kept by the browser answers immediately, without any prompt or retry loop.
  async recheck(where=pushContext(win)){
   if(supported&&win.Notification.permission!=='granted'&&where==='android-app'){
    try{await askPermission()}catch{}
   }
   return permission();
  },
  // Removes only this device; the account choice and other devices are kept.
  async unlinkDevice(state){
   const owner=getOwner(),device=readDevice();
   if(!owner||state?.owner!==owner||device?.owner!==owner)return false;
   await request(owner,'unlink',{p_device_id:device.id,p_expected_revision:state.revision});
   storage.setItem(DEVICE_KEY,JSON.stringify({...device,removed:true}));
   await stopLocalDelivery().catch(()=>{});
   return true;
  },
  async testStatus(state){
   const owner=getOwner(),device=readDevice();
   if(!owner||state?.owner!==owner||device?.owner!==owner)throw new Error('daily_push_test_unavailable');
   const {data,error}=await rpc('lumen_daily_push_test_v1',{p_expected_user_id:owner,p_device_id:device.id,p_action:'read'});
   if(error||owner!==getOwner()||typeof data?.status!=='string')throw new Error('daily_push_test_unavailable');
   return data.status;
  },
  async sendTest(state){
   const owner=getOwner(),device=readDevice();
   if(!owner||state?.owner!==owner||!state.preview||!state.available||!state.dailyEnabled||
      !state.deviceRegistered||device?.owner!==owner||permission()!=='granted')throw new Error('daily_push_test_unavailable');
   const {data,error}=await rpc('lumen_daily_push_test_v1',{
    p_expected_user_id:owner,p_device_id:device.id,p_action:'send'
   });
   if(error||owner!==getOwner()||typeof data?.status!=='string')throw new Error('daily_push_test_unavailable');
   return data.status;
  },
  // The signed-in account this client acts for (null for guests and QA).
  owner(){return getOwner()},
  // #1349: this phone stops receiving when another account is signed in here, or when
  // its own account signed out. A page that merely acts for no account (QA session, a
  // session not restored yet or whose refresh failed at start-up) leaves it untouched:
  // it used to unsubscribe the browser, and the phone was then « not recognised ».
  async ownerChanged({signedOut=false}={}){
   const device=readDevice(),owner=getOwner();
   if(device&&device.owner!==owner&&(owner||signedOut))await stopLocalDelivery();
  },
  dismissed(){
   try{return !!getOwner()&&storage.getItem(DISMISS_KEY+':'+getOwner())==='1'}catch{return false}
  },
  dismiss(){
   try{if(getOwner())storage.setItem(DISMISS_KEY+':'+getOwner(),'1')}catch{}
  },
 };
}

const HELP_KEYS={'android-app':'daily.pushHelpAndroidApp','android-browser':'daily.pushHelpAndroidBrowser',
 'ios-app':'daily.pushHelpIosApp','ios-browser':'daily.pushUnsupportedIos',desktop:'daily.pushHelpDesktop'};
const TEST_CHECKS_MS=[5000,15000];
const testCopy=status=>status==='sent'?'daily.pushTestSent':status==='reserved'||status==='dispatching'?'daily.pushTestPending':
 status==='none'?'':'daily.pushTestFailed';

// #1349: what the V2 Notifications screen shows. `account` is the account's choice, carried
// by the one switch (« loading » and « failed » show neither a switch nor an invitation);
// `phone` is this device's own state, shown as technical information with its action.
export function reminderModel({owner,phase,state,permission,blocked=false,lost=false,enrolled=false}={}){
 const account=!owner?'guest':state?(state.dailyEnabled?'on':state.available?'off':'closed'):phase==='failed'?'failed':'loading';
 let phone='none';
 if(account==='on'||account==='off'){
  const reached=!!state.deviceRegistered&&permission==='granted'&&!lost;
  if(permission==='unsupported')phone='unsupported';
  else if(blocked)phone='blocked';
  else if(account==='on'&&reached)phone='ready';
  else if(account==='on'&&state.available)phone=permission!=='granted'?'allow':enrolled?'repair':'missing';
 }
 return {account,phone};
}

// #1544: tells when the browser's answer changes. Absent or refused: nothing happens.
export function onPermissionChange(win,listener){
 try{void Promise.resolve(win.navigator.permissions?.query?.({name:'notifications'})).then(status=>{if(status)status.onchange=()=>listener()}).catch(()=>{})}catch{}
}

export function setupDailyPushSettings({client,document,t,context=()=>'desktop',setTimer=(fn,ms)=>setTimeout(fn,ms),
 canOpenSettings=()=>false,storage=null,openUrl=url=>{document.defaultView.location.href=url},now=Date.now}){
 const element=id=>document.getElementById(id);
 const openSettings=element('dailyPushOpenSettings'),offerOpenSettings=element('dailyPushOfferOpenSettings');
 let resumePending=false;
 // #1544: the player's own request, kept in this page while the browser has not caught up.
 let request=null;
 // #1034 (1.0.9): this tab's request was refused in the Android app (the browser then
 // says « default », not « denied »); Android's switch as reported by the last return.
 let appRefused=false,androidSwitch=null,chromeHeld=false;
 const settings=element('dailyPushSettings'),offer=element('dailyPushOffer');
 const enable=element('dailyPushEnable'),disable=element('dailyPushDisable'),unlink=element('dailyPushUnlink');
 const test=element('dailyPushTest'),recheck=element('dailyPushRecheck');
 const blocked=element('dailyPushBlocked'),howTo=element('dailyPushHowTo'),help=element('dailyPushHelp');
 const offerAsk=element('dailyPushOfferAsk'),offerBlocked=element('dailyPushOfferBlocked');
 const offerHowTo=element('dailyPushOfferHowTo'),offerHelp=element('dailyPushOfferHelp');
 const offerEnable=element('dailyPushOfferEnable'),later=element('dailyPushOfferLater');
 const status=element('dailyPushStatus'),offerStatus=element('dailyPushOfferStatus');
 let state=null,requestId=0,working=false,shown=false,testRun=0;
 // #1349: « idle » until this account is read, then « loading », « ready » or « failed ».
 // `lost`: this phone was enrolled, its registration is gone and could not be repaired.
 // `restoredFor`: the one automatic repair of a visit. `notice`: the last action's own
 // message. `watching`: the V2 screen is open.
 let phase='idle',lost=false,restoredFor=null,notice='',watching=false;
 const listeners=new Set();
 const emit=()=>{for(const listener of listeners)try{listener()}catch{}};
 const say=(text,target=status)=>{target.textContent=text;if(target===status){notice=text;emit()}};
 const offerTitle=element('dailyPushOfferTitle'),offerText=element('dailyPushOfferText');
 // A text that names the device is not a static label: the page-wide translation of
 // `data-game-text` nodes (language change) would print it without its device.
 const label=(node,key,params)=>{
  if(!node)return;
  const text=t(key,params);node.textContent=text;
  if(!node.dataset)return;
  if(text===t(key))node.dataset.gameText=key;else delete node.dataset.gameText;
 };
 // « ce téléphone » on a phone, « cet appareil » elsewhere.
 const device=()=>t(context()==='desktop'?'notif.thisDevice':'notif.thisPhone');
 const isBlocked=()=>client.permission()==='denied'||appRefused&&context()==='android-app';
 const model=()=>reminderModel({owner:client.owner?.()??null,phase,state,permission:client.permission(),
  blocked:isBlocked(),lost,enrolled:!!client.enrolledHere?.()});
 // while the morning recap holds the invitation band, « Plus tard » only hides it
 // for today (the recap is shown once a day) instead of the account-wide dismissal.
 let morning=null,enabledFrom=null;
 context(); // remembers the Android app launch for this tab before any navigation
 const helpKey=()=>HELP_KEYS[context()]??HELP_KEYS.desktop;
 // #1034: one screen state from the account answer and this device's own permission.
 // « Allowed by the system » is never shown as « enabled in Lumen ».
 function view(){
  const permission=client.permission();
  if(permission==='unsupported')return 'unsupported';
  if(!state)return 'unavailable';
  if(permission==='granted')appRefused=false;
  if(permission==='denied'||appRefused&&context()==='android-app')return 'blocked';
  if(state.dailyEnabled&&state.deviceRegistered&&permission==='granted'&&!lost)return 'on';
  if(!state.available)return 'unavailable';
  return state.dailyEnabled?'otherDevice':'off';
 }
 function render(){
  const current=view();
  shown||=!!(state?.available||state?.dailyEnabled);
  settings.hidden=!shown;
  enable.hidden=!['off','otherDevice'].includes(current);
  blocked.hidden=current!=='blocked';
  const direct=current==='blocked'&&canOpenSettings();
  // App 1.0.8+: one button opens the system switch; older builds keep the guided help.
  if(openSettings)openSettings.hidden=!direct;
  label(openSettings,stale()?'notif.retry':'daily.pushOpenSettings');
  howTo.hidden=direct;if(direct)help.hidden=true;
  recheck.hidden=!['blocked','unavailable'].includes(current)||direct;
  unlink.hidden=!(state?.deviceRegistered&&['on','blocked'].includes(current));
  disable.hidden=!state?.dailyEnabled;
  test.hidden=!(current==='on'&&state?.preview&&state?.available);
  // « Plus tard » is never held back: in the Android app a permission can take two minutes.
  for(const button of [enable,disable,unlink,test,recheck,offerEnable,openSettings,offerOpenSettings])if(button)button.disabled=working;
  help.textContent=t(helpKey());
  const copy=working?'daily.pushWorking':{unsupported:context()==='ios-browser'?'daily.pushUnsupportedIos':'daily.pushUnsupported',
   unavailable:'daily.pushUnavailable',blocked:'',on:'daily.pushOn',otherDevice:'daily.pushOtherDevice',off:'daily.pushOff'}[current];
  // The blocked panel carries its own title and help; no duplicate status line.
  status.textContent=copy?t(copy):'';notice='';
  if(!offer.hidden){
   // Since 1.0.9 the app reports a refusal as « ask »: the band must then show the way to
   // Android's switch, as the panel does, not its first question again (a dead button).
   const denied=isBlocked();
   const done=!!(morning&&current==='on');
   offerAsk.hidden=denied||done;offerBlocked.hidden=!denied||done;if(done)later.hidden=true;offerHelp.textContent=t(helpKey());
   const directOffer=denied&&canOpenSettings();
   if(offerOpenSettings)offerOpenSettings.hidden=!directOffer;
   label(offerOpenSettings,stale()?'notif.retry':'daily.pushOpenSettings');
   offerHowTo.hidden=directOffer;if(directOffer)offerHelp.hidden=true;
   if(current==='on'&&!morning)offer.hidden=true;
   // #1349: the same words as the setting. An account whose reminder is already on is
   // never invited to « activate a reminder »: only this phone is missing.
   // An account that could not be read again keeps the words already on screen.
   if(!state){emit();return}
   const phone=model().phone,pending=['allow','missing','repair'].includes(phone);
   label(offerTitle,pending?{allow:'notif.phoneAllow',missing:'notif.phoneMissing',repair:'notif.phoneRepair'}[phone]:'daily.pushOfferTitle',{device:device()});
   label(offerText,'daily.pushOfferText');if(offerText)offerText.hidden=pending;
   label(offerEnable,pending?(phone==='allow'?'daily.pushOpenSettings':phone==='repair'?'notif.phoneRepairAction':'notif.phoneEnrol'):'daily.pushOfferEnable',{device:device()});
  }
  emit();
 }
 async function refresh(options){
  const id=++requestId;
  if(!state&&phase!=='loading'){phase='loading';emit()}
  let next=null,gone=false;
  try{
   next=await client.read(options);
   // #1349: an enrolled phone whose registration was lost (sign-out, expired endpoint)
   // is repaired before anything is shown or offered: once per account and per visit,
   // never with a permission request. A failure leaves the manual action on screen.
   if(next&&id===requestId&&(gone=!!await client.deviceLost?.(next))&&restoredFor!==next.owner){
    restoredFor=next.owner;
    if(await client.restoreDevice(next).catch(()=>false)){
     next=await client.read({fresh:true})??{...next,deviceRegistered:true};
     gone=!!await client.deviceLost(next);
    }
   }
  }catch{next=null}
  if(id!==requestId)return false;
  state=next;lost=gone;phase=next?'ready':client.owner?.()?'failed':'idle';
  render();resumeAfterSettings();await finishRequest();
  return true;
 }
 // Back from the system switch: the player's own tap on « Autoriser » (same account,
 // < 15 min) continues into enabling this device once; nothing else enrols a device.
 function resumeAfterSettings(){
  if(!resumePending||!state?.owner||working)return;
  resumePending=false;
  let intent=null;
  try{intent=JSON.parse(storage?.getItem(RESUME_KEY)||'null');storage?.removeItem(RESUME_KEY)}catch{}
  if(!intent||intent.owner!==state.owner||!(now()-intent.at>=0&&now()-intent.at<RESUME_MS))return;
  request={owner:state.owner,at:now()};
  void (async()=>{
   working=true;render();
   try{
    // #1544: Android says yes; leave Chrome the time to link this installation and read it.
    if(androidSwitch==='on')await client.settled?.();
    // Back from the system switch: ask again so the browser re-reads it (#1034).
    if(client.permission()!=='granted')await client.recheck(context());
    if(client.permission()!=='granted'&&androidSwitch==='on')await client.settled?.();
   }catch{}
   working=false;
   if(client.permission()!=='granted'){appRefused=true;render();say(t(stillBlockedCopy()));return}
   render();void finishRequest();
  })();
 }
 // #1544: the player asked for notifications less than 15 minutes ago and the browser now
 // allows them (late answer, return to the foreground): this phone is enrolled, once.
 function finishRequest(){
  if(!request||working||!state?.owner||client.permission()!=='granted')return;
  const {owner,at,fromOffer=false}=request;request=null;
  if(owner!==state.owner||!(now()-at>=0&&now()-at<RESUME_MS))return;
  if(!(state.dailyEnabled&&state.deviceRegistered&&!lost))return change('enable',fromOffer);
 }
 client.onPermission?.(()=>{if(request||watching||settings.open||!offer.hidden)void refresh()});
 // #1034: Android allows Lumen but the browser still answers from its old copy (it
 // re-reads Android only when its own process restarts): a phone restart finishes it.
 const stale=()=>androidSwitch==='on'&&client.permission()==='denied'&&context()==='android-app';
 // #1544: « Réessayer » was answered « denied » too fast for Lumen to have been asked. Chrome
 // decided alone, from its own setting for the site when it has not linked this installation
 // (Chromium: provider order, NotificationChannelPreserver). Its site settings show which.
 const held=()=>chromeHeld&&stale();
 function stillBlockedCopy(){return stale()?held()?'daily.pushChromeHeld':'daily.pushRestartPhone':'daily.pushStillBlocked'}
 // #1544: Android's switch is already on: opening it again only brought the player back to
 // the same message. « Réessayer » asks the browser once more and waits for its answer.
 async function retryStale(fromOffer=false){
  request={owner:state.owner,at:now(),fromOffer};
  await run(async()=>{
   await client.recheck(context());
   if(client.permission()!=='granted')await client.settled?.();
   if(client.permission()==='granted')return '';
   const asked=client.lastRequest?.();
   // Lumen itself was asked and Android said no: the switch has changed since.
   if((asked?.ms??0)>=APP_ANSWER_MS){androidSwitch=null;appRefused=true}
   else chromeHeld=asked?.answer==='denied';
   failureCode=await diagnostic();
   return stillBlockedCopy();
  },fromOffer?offerStatus:status);
 }
 // What each layer answers, shown on this phone only after a failed retry.
 async function diagnostic(){return 'android='+(androidSwitch??'?')+' '+(await client.diagnostic?.(state)??'')}
 // #1034: in the Android app the browser keeps an old « blocked » answer for the site
 // until the page asks again; asking re-reads Android's own switch. So the tap first
 // asks (within the gesture): when Android already allows Lumen, this device enrols at
 // once; otherwise the system switch opens and the return asks again.
 async function goToSettings(fromOffer=false){
  if(working)return;
  if(!state?.owner)return fromOffer?rereadOffer():undefined;
  if(stale())return retryStale(fromOffer);
  const owner=state.owner;
  if(await client.recheck(context())==='granted'&&state?.owner===owner){
   if(!(state.dailyEnabled&&state.deviceRegistered))return change('enable',fromOffer);
   return refresh({fresh:true});
  }
  request={owner,at:now(),fromOffer};
  try{storage?.setItem(RESUME_KEY,JSON.stringify({owner,at:now()}))}catch{}
  openUrl(SETTINGS_INTENT);
 }
 // #1034: a failed attempt shows a short technical code on this device only (nothing is
 // sent), so a real test tells which step failed: the permission or the push subscription.
 let failureCode='',runs=0;
 async function run(task,target=status){
  if(working)return;
  const id=++runs;
  working=true;render();
  if(target===offerStatus)say(t('daily.pushWorking'),target);
  let message='';failureCode='';enabledFrom=null;
  try{message=await task()??''}catch(error){message='daily.pushError';failureCode=String(error?.name||'Error')+': '+String(error?.message||'').slice(0,80)}
  working=false;await refresh({fresh:true});
  // The player's pending request was finished meanwhile: it has said its own result.
  if(id!==runs)return;
  if(!message&&target===offerStatus&&!state)message='daily.pushUnavailable';
  if(message)say(t(message)+(failureCode?' ('+t('daily.pushCode',{code:failureCode})+')':''),target);
  else if(target===offerStatus)say('',target);
  // Told once everything is settled, to the host that still holds the band.
  if(enabledFrom&&enabledFrom===morning)morning.onEnabled?.();
 }
 // The band is on screen but the account could not be read again (network): the tap reads
 // it once more instead of doing nothing. No permission request without the account.
 function rereadOffer(){return run(async()=>'',offerStatus)}
 function change(action,fromOffer=false){
  if(!state)return;
  request=null;
  return run(async()=>{
   if(action==='enable'||action==='repair'){
    // #1349: « Réparer l'inscription » re-registers an already allowed phone without any
    // permission request; every other enrolment starts from the player's tap as before.
    const changed=action==='repair'&&await client.restoreDevice(state)||await client.enable(state);
    // The morning recap (V2) keeps its band and confirms in place; the V1 result hides it.
    if(changed&&fromOffer&&morning){offerAsk.hidden=true;later.hidden=true;enabledFrom=morning;return 'daily.pushOn'}
    if(changed&&fromOffer)offer.hidden=true;
    if(!changed&&client.permission()!=='granted'&&context()==='android-app'){appRefused=true;return ''}
    if(!changed)failureCode='permission='+client.permission()+' support='+(client.supported?1:0)+' key='+(state?.vapidPublicKey?1:0)+' available='+(state?.available?1:0);
    return changed?'':client.permission()==='denied'?'daily.pushDenied':'daily.pushError';
   }
   if(action==='unlink')await client.unlinkDevice(state);
   else await client.disable(state);
  },fromOffer?offerStatus:status);
 }
 // A pending test is re-read twice at most, while this account is shown; never resent.
 function followTest(owner,run,index=0){
  if(index>=TEST_CHECKS_MS.length)return;
  setTimer(async()=>{
   if(run!==testRun||state?.owner!==owner||settings.hidden&&!watching)return;
   let outcome;
   try{outcome=await client.testStatus(state)}catch{return}
   if(run!==testRun||state?.owner!==owner)return;
   say(t(testCopy(outcome)));
   if(outcome==='reserved'||outcome==='dispatching')followTest(owner,run,index+1);
  },TEST_CHECKS_MS[index]);
 }
 settings.ontoggle=()=>{if(settings.open)void refresh()};
 enable.onclick=()=>change('enable');
 disable.onclick=()=>change('disable');
 unlink.onclick=()=>change('unlink');
 howTo.onclick=()=>{help.hidden=!help.hidden;howTo.setAttribute?.('aria-expanded',String(!help.hidden))};
 offerHowTo.onclick=()=>{offerHelp.hidden=!offerHelp.hidden;offerHowTo.setAttribute?.('aria-expanded',String(!offerHelp.hidden))};
 recheck.onclick=()=>run(async()=>{
  await client.recheck(context());
  return client.permission()!=='granted'?stillBlockedCopy():'';
 });
 test.onclick=async()=>{
  if(working||test.hidden)return;
  const owner=state?.owner,current=++testRun;
  let outcome='Error';
  await run(async()=>{
   try{outcome=await client.sendTest(state)}catch{outcome='Error'}
   return '';
  });
  if(state?.owner!==owner)return;
  say(t(outcome==='Error'?'daily.pushError':testCopy(outcome)));
  if(outcome==='reserved'||outcome==='dispatching')followTest(owner,current);
 };
 offerEnable.onclick=()=>state?change(model().phone==='repair'?'repair':'enable',true):rereadOffer();
 if(openSettings)openSettings.onclick=()=>goToSettings();
 if(offerOpenSettings)offerOpenSettings.onclick=()=>goToSettings(true);
 later.onclick=()=>{const onLater=morning?.onLater;if(!morning)client.dismiss();offer.hidden=true;onLater?.()};
 return {
  accountOpened(){void refresh()},
  refreshDevice(){void client.refreshDevice().catch(()=>{})},
  // Back from the system or browser settings: re-render what is on screen, no polling.
  foreground(){if(watching||settings.open||!offer.hidden)void refresh()},
  // The game relaunched from Android's notification settings: show the panel and
  // finish the player's own request once the account is known.
  returnFromSettings(android=null){
   resumePending=true;androidSwitch=android;chromeHeld=false;
   // V1 shows its folding panel; in V2 the Notifications screen is already open (#1349).
   if(!watching)for(let node=settings;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
   void refresh({fresh:true});
  },
  // the V2 morning recap borrows the invitation band. It is offered when this
  // device can still be enrolled (off, other device or blocked), never on an unsupported
  // device or while the service is unavailable. One read, no permission request.
  // `accept(model,state)`: a host with its own rule (reminder-invite.js, #1520).
  async morningOffer(host,{accept=()=>true,onLater=null,onEnabled=null}={}){
   if(morning||!host||client.permission()==='unsupported')return false;
   if(!await refresh())return false;
   if(!state?.available||!['off','otherDevice','blocked'].includes(view()))return false;
   if(!accept({...model(),direct:canOpenSettings()},state))return false;
   morning={onLater,onEnabled,parent:offer.parentElement??null,next:offer.nextSibling??null};
   host.append?.(offer);
   offerStatus.textContent='';offerHelp.hidden=true;later.hidden=false;offer.hidden=false;render();
   return true;
  },
  releaseOffer(){
   if(!morning)return;
   const {parent,next}=morning;morning=null;
   offer.hidden=true;offerStatus.textContent='';later.hidden=false;
   if(parent)parent.insertBefore?.(offer,next?.parentNode===parent?next:null);
   render();
  },
  async presentResult(eligible){
   if(morning)return;
   offer.hidden=true;offerStatus.textContent='';
   if(!eligible||client.permission()==='unsupported'||client.dismissed())return;
   if(!await refresh()||!state?.available||state.dailyEnabled)return;
   offerHelp.hidden=true;offer.hidden=false;render();
  },
  // #1034: an account event for the SAME account (token refresh, metadata re-read
  // at launch, #1021) keeps the panel and re-reads it once if visible. Only a real
  // change of account resets it. A visible Mon espace re-reads after the reset, so
  // the section never stays hidden while the account still has access.
  // #1349: `signedOut` is the auth layer's own SIGNED_OUT. Only then, or when another
  // account is signed in here, does this phone stop receiving (client.ownerChanged).
  ownerChanged({signedOut=false}={}){
   const visible=watching||settings.open||!settings.parentElement?.closest?.('[hidden]');
   if(state?.owner&&state.owner===client.owner?.()){
    if(visible)void refresh({fresh:true});
    return;
   }
   offer.hidden=true;state=null;shown=false;lost=false;phase='idle';restoredFor=null;requestId++;testRun++;render();
   void client.ownerChanged({signedOut}).catch(()=>{});
   if(visible)void refresh();
   // The same account back on its enrolled phone: its registration is checked at once
   // (local checks first; a read only when the browser lost its subscription).
   else if(client.owner?.())void client.refreshDevice().catch(()=>{});
  },
  // #1349: the V2 Notifications screen (notification-settings.js) renders this model and
  // drives these actions; the panel above stays the V1 presentation of the same state.
  model(){
   const current=model();
   return {...current,working,notice,device:device(),helpKey:helpKey(),
    direct:current.phone==='blocked'&&canOpenSettings(),
    // #1034: the restart is only named once Android itself has answered « on » (back from its
    // switch) while the browser still refuses. Before that, one short sentence and one button.
    stale:current.phone==='blocked'&&stale(),
    held:current.phone==='blocked'&&held(),
    canTest:current.phone==='ready'&&!!state?.preview&&!!state?.available,
    removable:current.account==='on'&&!!state?.deviceRegistered&&current.phone==='ready'};
  },
  onChange(listener){listeners.add(listener);return()=>listeners.delete(listener)},
  // The screen is open: account events and returns to the foreground re-read it.
  watch(on){watching=!!on;if(watching)void refresh()},
  retry(){return refresh({fresh:true})},
  // The one switch: the account's choice. Turning it on asks this phone's permission.
  setReminder(on){return state&&!!state.dailyEnabled!==!!on?change(on?'enable':'disable'):undefined},
  // « Autoriser », « Recevoir sur ce téléphone », « Réparer l'inscription »: this phone
  // only. The account's accord exists already; the server leaves it as it is.
  enrolPhone(){return state?.dailyEnabled?change(model().phone==='repair'?'repair':'enable'):undefined},
  removePhone(){return state?.dailyEnabled?change('unlink'):undefined},
  recheck(){return recheck.onclick()},
  openSystemSettings(){return goToSettings()},
  sendTest(){return test.onclick()},
 };
}
