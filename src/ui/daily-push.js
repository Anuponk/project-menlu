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

export function createDailyPushClient({win,storage=win.localStorage,getOwner,rpc,locale,
 timeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',now=Date.now}){
 const workers=win.navigator.serviceWorker,scope=new URL(SCOPE_PATH,win.location.origin).href;
 const supported=!!(workers&&win.PushManager&&win.Notification&&win.crypto?.randomUUID);
 const permission=()=>supported?win.Notification.permission:'unsupported';
 let discovery=null,lastDeviceRefresh=null,workerChecked=false;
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
 async function request(owner,action,args={}){
  if(!owner||owner!==getOwner())throw new Error('daily_push_account_changed');
  const {data,error}=await rpc('lumen_daily_push_v1',{p_expected_user_id:owner,p_action:action,...args});
  if(error||data?.version!==1||owner!==getOwner())throw new Error('daily_push_unavailable');
  return {...data,owner};
 }
 async function existingRegistration(){
  const registration=await workers.getRegistration(scope);
  return registration?.scope===scope?registration:null;
 }
 async function registrationForDevice(){
  const registration=await existingRegistration()||await workers.register(WORKER_PATH,{scope:SCOPE_PATH,updateViaCache:'none'});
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
   const subscription=await registration.pushManager.getSubscription();
   if(subscription)await subscription.unsubscribe();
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
   if(await win.Notification.requestPermission()!=='granted'||owner!==getOwner())return false;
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
   const existing=await registration.pushManager.getSubscription();
   if(existing?.options?.applicationServerKey&&
      !new Uint8Array(existing.options.applicationServerKey).every((value,index)=>value===key[index])){
    // This is the dedicated registration. The root worker's subscription is independent.
    await existing.unsubscribe();
   }
   const subscription=await registration.pushManager.getSubscription()||
    await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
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
     storage.setItem(DEVICE_KEY,JSON.stringify({...device,timezone,language,refreshedAt:now()}));
     return true;
    }
    await stopLocalDelivery();
    return false;
   }catch(error){
    await stopLocalDelivery().catch(()=>{});
    throw error;
   }
  },
  async refreshDevice(){
   const owner=getOwner(),device=readDevice(),timestamp=now();
   if(!owner||device?.owner!==owner||permission()!=='granted')return;
   const timezone=timeZone(),language=locale();
   if(device.timezone===timezone&&device.language===language&&timestamp-device.refreshedAt<DEVICE_RENEWAL_MS)return;
   const key=[owner,device.id,timezone,language].join('/');
   if(lastDeviceRefresh?.key===key&&timestamp-lastDeviceRefresh.at<DEVICE_RETRY_MS)return;
   lastDeviceRefresh={key,at:timestamp};
   const registration=await existingRegistration();
   if(!await registration?.pushManager.getSubscription()||owner!==getOwner())return;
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
   if(device?.owner===owner)await stopLocalDelivery();
  },
  // « Vérifier à nouveau »: an explicit click only. In the Android app the page asks
  // again; since 1.0.9 the app answers from Android's own switch. An older « blocked »
  // kept by the browser answers immediately, without any prompt or retry loop.
  async recheck(where=pushContext(win)){
   if(supported&&win.Notification.permission!=='granted'&&where==='android-app'){
    try{await win.Notification.requestPermission()}catch{}
   }
   return permission();
  },
  // Removes only this device; the account choice and other devices are kept.
  async unlinkDevice(state){
   const owner=getOwner(),device=readDevice();
   if(!owner||state?.owner!==owner||device?.owner!==owner)return false;
   await request(owner,'unlink',{p_device_id:device.id,p_expected_revision:state.revision});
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
  async ownerChanged(){
   const device=readDevice();
   if(device&&device.owner!==getOwner())await stopLocalDelivery();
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

export function setupDailyPushSettings({client,document,t,context=()=>'desktop',setTimer=(fn,ms)=>setTimeout(fn,ms),
 canOpenSettings=()=>false,storage=null,openUrl=url=>{document.defaultView.location.href=url},now=Date.now}){
 const element=id=>document.getElementById(id);
 const openSettings=element('dailyPushOpenSettings'),offerOpenSettings=element('dailyPushOfferOpenSettings');
 let resumePending=false;
 // #1034 (1.0.9): this tab's request was refused in the Android app (the browser then
 // says « default », not « denied »); Android's switch as reported by the last return.
 let appRefused=false,androidSwitch=null;
 const settings=element('dailyPushSettings'),offer=element('dailyPushOffer');
 const enable=element('dailyPushEnable'),disable=element('dailyPushDisable'),unlink=element('dailyPushUnlink');
 const test=element('dailyPushTest'),recheck=element('dailyPushRecheck');
 const blocked=element('dailyPushBlocked'),howTo=element('dailyPushHowTo'),help=element('dailyPushHelp');
 const offerAsk=element('dailyPushOfferAsk'),offerBlocked=element('dailyPushOfferBlocked');
 const offerHowTo=element('dailyPushOfferHowTo'),offerHelp=element('dailyPushOfferHelp');
 const offerEnable=element('dailyPushOfferEnable'),later=element('dailyPushOfferLater');
 const status=element('dailyPushStatus'),offerStatus=element('dailyPushOfferStatus');
 let state=null,requestId=0,working=false,shown=false,testRun=0;
 // while the morning recap holds the invitation band, « Plus tard » only hides it
 // for today (the recap is shown once a day) instead of the account-wide dismissal.
 let morning=null;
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
  if(state.dailyEnabled&&state.deviceRegistered&&permission==='granted')return 'on';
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
  howTo.hidden=direct;if(direct)help.hidden=true;
  recheck.hidden=!['blocked','unavailable'].includes(current)||direct;
  unlink.hidden=!(state?.deviceRegistered&&['on','blocked'].includes(current));
  disable.hidden=!state?.dailyEnabled;
  test.hidden=!(current==='on'&&state?.preview&&state?.available);
  for(const button of [enable,disable,unlink,test,recheck,offerEnable,later,openSettings,offerOpenSettings])if(button)button.disabled=working;
  help.textContent=t(helpKey());
  const copy=working?'daily.pushWorking':{unsupported:context()==='ios-browser'?'daily.pushUnsupportedIos':'daily.pushUnsupported',
   unavailable:'daily.pushUnavailable',blocked:'',on:'daily.pushOn',otherDevice:'daily.pushOtherDevice',off:'daily.pushOff'}[current];
  // The blocked panel carries its own title and help; no duplicate status line.
  status.textContent=copy?t(copy):'';
  if(!offer.hidden){
   const denied=client.permission()==='denied';
   const done=!!(morning&&state?.dailyEnabled&&state.deviceRegistered&&client.permission()==='granted');
   offerAsk.hidden=denied||done;offerBlocked.hidden=!denied||done;if(done)later.hidden=true;offerHelp.textContent=t(helpKey());
   const directOffer=denied&&canOpenSettings();
   if(offerOpenSettings)offerOpenSettings.hidden=!directOffer;
   offerHowTo.hidden=directOffer;if(directOffer)offerHelp.hidden=true;
   if(state?.dailyEnabled&&state.deviceRegistered&&client.permission()==='granted'&&!morning)offer.hidden=true;
  }
 }
 async function refresh(options){
  const id=++requestId;
  try{const next=await client.read(options);if(id===requestId)state=next}
  catch{if(id===requestId)state=null}
  if(id===requestId)render();
  if(id===requestId)resumeAfterSettings();
  return id===requestId;
 }
 // Back from the system switch: the player's own tap on « Autoriser » (same account,
 // < 15 min) continues into enabling this device once; nothing else enrols a device.
 function resumeAfterSettings(){
  if(!resumePending||!state?.owner||working)return;
  resumePending=false;
  let intent=null;
  try{intent=JSON.parse(storage?.getItem(RESUME_KEY)||'null');storage?.removeItem(RESUME_KEY)}catch{}
  if(!intent||intent.owner!==state.owner||!(now()-intent.at>=0&&now()-intent.at<RESUME_MS))return;
  void (async()=>{
   // Back from the system switch: ask again so the browser re-reads it (#1034).
   if(client.permission()!=='granted')await client.recheck(context());
   if(client.permission()!=='granted'){appRefused=true;render();status.textContent=t(stillBlockedCopy());return}
   if(!(state.dailyEnabled&&state.deviceRegistered))void change('enable');
  })();
 }
 // #1034: Android allows Lumen but the browser still answers from its old copy (it
 // re-reads Android only when its own process restarts): a phone restart finishes it.
 function stillBlockedCopy(){
  return androidSwitch==='on'&&client.permission()==='denied'?'daily.pushRestartPhone':'daily.pushStillBlocked';
 }
 // #1034: in the Android app the browser keeps an old « blocked » answer for the site
 // until the page asks again; asking re-reads Android's own switch. So the tap first
 // asks (within the gesture): when Android already allows Lumen, this device enrols at
 // once; otherwise the system switch opens and the return asks again.
 async function goToSettings(){
  if(working||!state?.owner)return;
  const owner=state.owner;
  if(await client.recheck(context())==='granted'&&state?.owner===owner){
   if(!(state.dailyEnabled&&state.deviceRegistered))return change('enable');
   return refresh({fresh:true});
  }
  try{storage?.setItem(RESUME_KEY,JSON.stringify({owner,at:now()}))}catch{}
  openUrl(SETTINGS_INTENT);
 }
 // #1034: a failed attempt shows a short technical code on this device only (nothing is
 // sent), so a real test tells which step failed: the permission or the push subscription.
 let failureCode='';
 async function run(task,target=status){
  if(working)return;
  working=true;render();
  let message='';failureCode='';
  try{message=await task()??''}catch(error){message='daily.pushError';failureCode=String(error?.name||'Error')+': '+String(error?.message||'').slice(0,80)}
  working=false;await refresh({fresh:true});
  if(message)target.textContent=t(message)+(failureCode?' ('+t('daily.pushCode',{code:failureCode})+')':'');
 }
 function change(action,fromOffer=false){
  if(!state)return;
  return run(async()=>{
   if(action==='enable'){
    const changed=await client.enable(state);
    // The morning recap (V2) keeps its band and confirms in place; the V1 result hides it.
    if(changed&&fromOffer&&morning){offerAsk.hidden=true;later.hidden=true;return 'daily.pushOn'}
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
   if(run!==testRun||state?.owner!==owner||settings.hidden)return;
   let outcome;
   try{outcome=await client.testStatus(state)}catch{return}
   if(run!==testRun||state?.owner!==owner)return;
   status.textContent=t(testCopy(outcome));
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
  status.textContent=t(outcome==='Error'?'daily.pushError':testCopy(outcome));
  if(outcome==='reserved'||outcome==='dispatching')followTest(owner,current);
 };
 offerEnable.onclick=()=>change('enable',true);
 if(openSettings)openSettings.onclick=goToSettings;
 if(offerOpenSettings)offerOpenSettings.onclick=goToSettings;
 later.onclick=()=>{if(!morning)client.dismiss();offer.hidden=true};
 return {
  accountOpened(){void refresh()},
  refreshDevice(){void client.refreshDevice().catch(()=>{})},
  // Back from the system or browser settings: re-render what is on screen, no polling.
  foreground(){if(settings.open||!offer.hidden)void refresh()},
  // The game relaunched from Android's notification settings: show the panel and
  // finish the player's own request once the account is known.
  returnFromSettings(android=null){
   resumePending=true;androidSwitch=android;
   for(let node=settings;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
   void refresh({fresh:true});
  },
  // the V2 morning recap borrows the invitation band. It is offered when this
  // device can still be enrolled (off, other device or blocked), never on an unsupported
  // device or while the service is unavailable. One read, no permission request.
  async morningOffer(host){
   if(morning||!host||client.permission()==='unsupported')return false;
   if(!await refresh())return false;
   if(!state?.available||!['off','otherDevice','blocked'].includes(view()))return false;
   morning={parent:offer.parentElement??null,next:offer.nextSibling??null};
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
  ownerChanged(){
   const visible=settings.open||!settings.parentElement?.closest?.('[hidden]');
   if(state?.owner&&state.owner===client.owner?.()){
    if(visible)void refresh({fresh:true});
    return;
   }
   offer.hidden=true;state=null;shown=false;requestId++;testRun++;render();
   void client.ownerChanged().catch(()=>{});
   if(visible)void refresh();
  },
 };
}
