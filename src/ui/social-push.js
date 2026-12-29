// #1035: the optional pushes of the friends' notifications — a challenge received from
// a friend (lot 1), a duel result, a Défi du jour result, a weekly recap (lot 2).
// One accord per category, absent by default, revocable on its own. This module never
// touches the daily reminder (#1034): its own worker, scope, subscription and device
// identifier. The server answers `available: false` until the owner opens the
// `social_push` switch; the settings below then stay hidden and nothing is asked.
import {PUSH_STEP_LIMITS_MS,onPermissionChange,withinTime} from './daily-push.js';

const SCOPE_PATH='/src/ui/social-notifications/';
const WORKER_PATH='/src/ui/social-push-worker.js';
const DEVICE_KEY='lumenSocialPushDeviceV1';
const UNAVAILABLE_RETRY_MS=5*60_000;
const DEVICE_RENEWAL_MS=30*24*60*60_000;
const DEVICE_RETRY_MS=60*60_000;
const SEEN_EVERY_MS=30*60_000;
export const SOCIAL_PUSH_CATEGORY='friend_challenge';
// Category -> the part of its element ids and wording keys in Mon espace.
export const SOCIAL_PUSH_CATEGORIES={friend_challenge:'Friend',duel_result:'Duel',daily_result:'Daily',weekly_recap:'Weekly',virtual_challenge:'Virtual'};

const accepted=state=>Object.keys(state?.categories??{}).filter(category=>state.categories[category]===true).sort();

export function createSocialPushClient({win,storage=win.localStorage,getOwner,rpc,locale,
 timeZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',now=Date.now,limits=PUSH_STEP_LIMITS_MS}){
 const workers=win.navigator?.serviceWorker,scope=new URL(SCOPE_PATH,win.location.origin).href;
 // #1381: every browser step has a limit; a step that never answers fails with its name.
 const step=(name,promise)=>withinTime(win,promise,limits[name],'social_push_'+name+'_timeout');
 const subscriptionOf=registration=>step('subscription',registration.pushManager.getSubscription());
 const supported=!!(workers&&win.PushManager&&win.Notification&&win.crypto?.randomUUID);
 const permission=()=>supported?win.Notification.permission:'unsupported';
 let discovery=null,lastDeviceRefresh=null,restoring=null,restoredFor=null,lastSeen=null;
 const readDevice=()=>{
  try{return JSON.parse(storage.getItem(DEVICE_KEY))}catch{return null}
 };
 async function request(owner,action,args={}){
  if(!owner||owner!==getOwner())throw new Error('social_push_account_changed');
  const {data,error}=await step('request',rpc('lumen_social_push_v1',{p_expected_user_id:owner,p_action:action,...args}));
  if(error||data?.version!==1||owner!==getOwner())throw new Error('social_push_unavailable');
  return {...data,owner};
 }
 async function existingRegistration(){
  const registration=await step('worker',workers.getRegistration(scope));
  return registration?.scope===scope?registration:null;
 }
 async function registrationForDevice(){
  const registration=await existingRegistration()||await step('worker',workers.register(WORKER_PATH,{scope:SCOPE_PATH,updateViaCache:'none'}));
  for(let elapsed=0;elapsed<8000;elapsed+=100){
   if(registration.active?.state==='activated')return registration;
   await new Promise(resolve=>win.setTimeout(resolve,100));
  }
  throw new Error('social_push_worker_unavailable');
 }
 // The worker shows a message only for the categories accepted on this device.
 function setLocalDelivery(registration,categories){
  if(!registration?.active)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const channels=new win.MessageChannel();
   const timer=win.setTimeout(()=>finish(false),2000);
   function finish(ok){
    win.clearTimeout(timer);channels.port1.close();
    if(ok)resolve();else reject(new Error('social_push_device_state'));
   }
   channels.port1.onmessage=event=>finish(event.data===true);
   registration.active.postMessage({type:'LUMEN_SOCIAL_PUSH_LOCAL',categories},[channels.port2]);
  });
 }
 // A category accepted from another device of the account is delivered here too once
 // this device is registered: the worker only shows what this page listed. One message
 // to the worker, and only when the list changed.
 async function syncLocalDelivery(state){
  const device=readDevice(),list=accepted(state);
  if(!supported||permission()!=='granted'||device?.owner!==state.owner||!state.deviceRegistered||!list.length||
     JSON.stringify(device.categories??null)===JSON.stringify(list))return;
  const registration=await existingRegistration();
  if(!registration||state.owner!==getOwner())return;
  await setLocalDelivery(registration,list);
  if(readDevice()?.id===device.id)storage.setItem(DEVICE_KEY,JSON.stringify({...readDevice(),categories:list}));
 }
 async function stopLocalDelivery(){
  if(!supported)return;
  const registration=await existingRegistration();
  if(!registration)return;
  try{await setLocalDelivery(registration,[])}
  finally{
   const subscription=await subscriptionOf(registration);
   if(subscription)await step('subscription',subscription.unsubscribe());
  }
 }
 // Registers this phone for one category; the permission is already granted.
 async function register(owner,state,category,{renew=false}={}){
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
   await step('subscription',existing.unsubscribe());
  }
  const subscription=await subscriptionOf(registration)||
   await step('subscribe',registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key}));
  const timezone=timeZone(),language=locale();
  try{
   const result=await request(owner,'enable',{
    p_category:category,p_device_id:device.id,p_confirm:true,
    p_timezone:timezone,p_locale:language,p_subscription:subscription.toJSON()
   });
   if(result.categories?.[category]!==true||!result.deviceRegistered)throw new Error('social_push_not_enabled');
   if(owner!==getOwner())throw new Error('social_push_account_changed');
   await setLocalDelivery(registration,accepted(result));
   storage.setItem(DEVICE_KEY,JSON.stringify({...device,timezone,language,refreshedAt:now(),categories:accepted(result)}));
   return true;
  }finally{discovery=null}
 }
 // #1544: this phone was enrolled by its player (it lists what it shows).
 const enrolled=owner=>{const device=readDevice();return !!(device?.owner===owner&&device.categories?.length)};
 async function subscriptionLost(){
  const registration=await existingRegistration();
  return !(registration&&await subscriptionOf(registration));
 }
 return {
  supported,permission,
  onPermission(listener){if(supported)onPermissionChange(win,listener)},
  // #1544: a phone enrolled earlier whose registration was lost (application reinstalled,
  // permission withdrawn then given back, expired endpoint) is registered again: same
  // device identifier, no permission request, at most once per account and per visit. The
  // accord is re-read just before and must still exist: nothing refused is switched on.
  async restoreDevice(){
   const owner=getOwner();
   if(!supported||!owner||permission()!=='granted'||!enrolled(owner)||restoredFor===owner)return false;
   restoring??=(async()=>{
    const lost=await subscriptionLost();
    let state=await this.read();
    if(!state||!lost&&state.deviceRegistered)return false;
    state=await this.read({fresh:true});
    const category=accepted(state).find(name=>(state.offered??[]).includes(name));
    if(!state?.available||!state.vapidPublicKey||!category||state.owner!==owner||owner!==getOwner())return false;
    restoredFor=owner;
    return register(owner,state,category,{renew:!state.deviceRegistered});
   })().finally(()=>{restoring=null});
   return restoring;
  },
  // One read per account and per visit; an unavailable service is asked again at most
  // every five minutes (the page can be published before the database migration).
  async read({fresh=false}={}){
   const owner=getOwner(),device=readDevice();
   if(!owner)return null;
   if(!fresh&&discovery?.owner===owner&&now()<discovery.until)return discovery.promise;
   const memo={owner,until:Infinity,promise:null};
   memo.promise=request(owner,'read',device?.owner===owner?{p_device_id:device.id}:{})
    .then(state=>{
     memo.until=state.available||accepted(state).length?Infinity:now()+UNAVAILABLE_RETRY_MS;
     void syncLocalDelivery(state).catch(()=>{});
     return state;
    },()=>{
     memo.until=now()+UNAVAILABLE_RETRY_MS;
     return null;
    });
   discovery=memo;
   return memo.promise;
  },
  // True when Lumen may have a push to avoid: the service is open or an accord exists.
  async active(){
   const state=await this.read();
   return !!(state&&(state.available||accepted(state).length));
  },
  // Called from the explicit click of the player, for one category.
  async enable(state,category=SOCIAL_PUSH_CATEGORY){
   const owner=getOwner();
   if(!supported||!state?.available||state.owner!==owner||!state.vapidPublicKey)return false;
   if(!(state.offered??[]).includes(category))return false;
   if(await step('permission',win.Notification.requestPermission())!=='granted'||owner!==getOwner())return false;
   return register(owner,state,category);
  },
  // Revocation: the account's accord for this category ends at once, on every device.
  async disable(state,category=SOCIAL_PUSH_CATEGORY){
   const owner=getOwner();
   if(!owner||state?.owner!==owner)return;
   const result=await request(owner,'disable',{p_category:category});
   discovery=null;
   if(!supported)return;
   const left=accepted(result);
   const device=readDevice();
   if(!left.length){
    // Ended by the player: this phone is no longer enrolled, nothing registers it again.
    if(device?.owner===owner)storage.setItem(DEVICE_KEY,JSON.stringify({...device,categories:[]}));
    await stopLocalDelivery();return;
   }
   const registration=await existingRegistration();
   if(!registration)return;
   await setLocalDelivery(registration,left);
   if(device?.owner===owner)storage.setItem(DEVICE_KEY,JSON.stringify({...device,categories:left}));
  },
  // Keeps the time zone and language of this device current (quiet hours, wording).
  async refreshDevice(){
   const owner=getOwner(),timestamp=now();
   if(!owner||readDevice()?.owner!==owner||permission()!=='granted')return;
   if(enrolled(owner)&&restoredFor!==owner&&await subscriptionLost()){await this.restoreDevice();return}
   const device=readDevice();
   const timezone=timeZone(),language=locale();
   if(device.timezone===timezone&&device.language===language&&timestamp-device.refreshedAt<DEVICE_RENEWAL_MS)return;
   const key=[owner,device.id,timezone,language].join('/');
   if(lastDeviceRefresh?.key===key&&timestamp-lastDeviceRefresh.at<DEVICE_RETRY_MS)return;
   lastDeviceRefresh={key,at:timestamp};
   const registration=await existingRegistration();
   if(!(registration&&await subscriptionOf(registration))||owner!==getOwner())return;
   const state=await this.read();
   if(!state?.available||!accepted(state).length||!state.deviceRegistered)return;
   await request(owner,'refresh',{p_device_id:device.id,p_timezone:timezone,p_locale:language});
   if(owner===getOwner()&&readDevice()?.id===device.id)
    storage.setItem(DEVICE_KEY,JSON.stringify({...device,timezone,language,refreshedAt:timestamp}));
  },
  owner(){return getOwner()},
  // #1548: the player is back, on a visible page. Said only by a phone that accepted the
  // companions' invitations, at most every half hour; `duel` is the invitation opened.
  async cameBack(duel=null){
   const owner=getOwner(),device=readDevice();
   if(!owner||!duel&&!(device?.owner===owner&&device.categories?.includes('virtual_challenge')))return false;
   if(!duel&&lastSeen?.owner===owner&&now()-lastSeen.at<SEEN_EVERY_MS)return false;
   lastSeen={owner,at:now()};
   const {data,error}=await step('request',rpc('lumen_virtual_comeback_seen',{p_duel:duel}));
   return !error&&data===true;
  },
  // Another account on this device, or this account signed out: its messages stop here,
  // its accord is untouched. #1349: a page that merely acts for no account (QA session,
  // session not restored yet) no longer unsubscribes this device.
  async ownerChanged({signedOut=false}={}){
   discovery=null;
   const device=readDevice(),owner=getOwner();
   if(device&&device.owner!==owner&&(owner||signedOut)){restoredFor=null;await stopLocalDelivery()}
  },
 };
}

// Mon espace → « Notifications des amis »: one switch per category, each on its own.
// A category is shown while the server offers it or an accord exists; the whole block
// stays hidden while the service is closed and no accord exists.
export function setupSocialPushSettings({client,document,t}){
 const element=id=>document.getElementById(id);
 const settings=element('socialPushSettings');
 // The friend's challenge keeps its lot 1 status element.
 const rows=Object.entries(SOCIAL_PUSH_CATEGORIES).map(([category,name])=>({category,name,row:element('socialPush'+name),
  status:element(category===SOCIAL_PUSH_CATEGORY?'socialPushStatus':'socialPush'+name+'Status'),
  enable:element('socialPush'+name+'Enable'),disable:element('socialPush'+name+'Disable')}))
  .filter(row=>row.status&&row.enable&&row.disable);
 if(!settings||!rows.some(row=>row.category===SOCIAL_PUSH_CATEGORY))return {accountOpened(){},refreshDevice(){},invitationOpened(){},ownerChanged(){},
  model:()=>({rows:[]}),onChange:()=>()=>{},toggle(){},enrol(){}};
 let state=null,requestId=0,working=null,notice=null;
 // #1349: the V2 Notifications screen shows the same accords, one switch each. `lastNotice`
 // keeps an action's own message for it until the next action.
 let lastNotice=null;
 const listeners=new Set();
 const emit=()=>{for(const listener of listeners)try{listener()}catch{}};
 const on=category=>state?.categories?.[category]===true;
 // An accord is offered only while the service is open and the server knows the category.
 const offered=category=>!!state?.available&&(state.offered??[]).includes(category);
 function view(category){
  if(!state)return 'hidden';
  const accepted=on(category);
  if(!offered(category)&&!accepted)return 'hidden';
  const permission=client.permission();
  if(permission==='unsupported')return accepted?'otherDevice':'unsupported';
  if(accepted&&state.deviceRegistered&&permission==='granted')return 'on';
  if(permission==='denied')return 'blocked';
  return accepted?'otherDevice':'off';
 }
 function render(){
  let visible=false;
  for(const row of rows){
   const current=view(row.category);
   visible||=current!=='hidden';
   if(row.row)row.row.hidden=current==='hidden';
   row.enable.hidden=!offered(row.category)||!['off','otherDevice'].includes(current);
   // Ending an accord is always possible.
   row.disable.hidden=!on(row.category);
   row.enable.disabled=row.disable.disabled=!!working;
   const copy=working===row.category?'socialPush.working':notice?.category===row.category?notice.key:
    {on:'socialPush.'+row.name.toLowerCase()+'On',off:'socialPush.friendOff',
     otherDevice:'socialPush.friendOtherDevice',blocked:'socialPush.blocked',unsupported:'socialPush.unsupported'}[current];
   row.status.textContent=copy?t(copy):'';
  }
  settings.hidden=!visible;
  emit();
 }
 async function refresh(options){
  const id=++requestId;
  let next=null;
  try{
   next=await client.read(options);
   if(next&&id===requestId&&await client.restoreDevice?.().catch(()=>false))next=await client.read({fresh:true});
  }catch{}
  if(id!==requestId)return;
  state=next;render();
 }
 async function change(action,category){
  if(working||!state)return;
  working=category;notice=lastNotice=null;render();
  let message='';
  try{
   if(action==='enable'){
    const changed=await client.enable(state,category);
    if(!changed)message=client.permission()==='denied'?'socialPush.blocked':'socialPush.error';
   }else await client.disable(state,category);
  }catch{message='socialPush.error'}
  working=null;
  notice=lastNotice=message?{category,key:message}:null;
  await refresh({fresh:true});
  notice=null;
 }
 for(const row of rows){
  row.enable.onclick=()=>change('enable',row.category);
  row.disable.onclick=()=>change('disable',row.category);
 }
 settings.ontoggle=()=>{if(settings.open)void refresh()};
 // #1544: allowed again while the settings are on screen: the rows follow without a reload.
 client.onPermission?.(()=>{if(state)void refresh()});
 render();
 return {
  accountOpened(){void refresh()},
  refreshDevice(){void client.refreshDevice().catch(()=>{});void client.cameBack?.().catch(()=>{})},
  invitationOpened(duel){void client.cameBack?.(duel).catch(()=>{})},
  ownerChanged({signedOut=false}={}){
   if(state?.owner&&state.owner===client.owner())return;
   state=null;lastNotice=null;requestId++;render();
   void client.ownerChanged({signedOut}).catch(()=>{});
  },
  // #1349 / #1035: the same four accords in the V2 Notifications screen. A category is
  // listed while the server offers it or an accord exists, exactly as above.
  model(){
   return {rows:rows.map(row=>({category:row.category,name:row.name,view:view(row.category),on:on(row.category),
    offered:offered(row.category),working:working===row.category,busy:!!working,
    notice:lastNotice?.category===row.category?lastNotice.key:''}))};
  },
  onChange(listener){listeners.add(listener);return()=>listeners.delete(listener)},
  // One switch per category: on asks this device's permission and records the accord,
  // off ends the accord for the account.
  toggle(category,value){return on(category)===!!value?undefined:change(value?'enable':'disable',category)},
  // An accord given elsewhere: this device only joins it.
  enrol(category){return on(category)?change('enable',category):undefined},
 };
}

// Lumen showed the received challenges: they are read for the push too, so nothing
// already seen is announced. Best effort, at most one call per half minute, and only
// when the social push may exist for this account.
export function createInboxSeenMarker({client,rpc,now=Date.now}){
 let last=-Infinity;
 return async function markSeen(){
  if(now()-last<30_000)return false;
  last=now();
  try{
   if(!await client.active())return false;
   const {error}=await rpc('lumen_challenge_inbox_seen',{});
   return !error;
  }catch{return false}
 };
}
