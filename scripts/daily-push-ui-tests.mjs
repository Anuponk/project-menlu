import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createDailyPushClient,setupDailyPushSettings,pushContext,capturePushSettingsReturn,canOpenAppSettings,SETTINGS_INTENT,PUSH_STEP_LIMITS_MS} from '../src/ui/daily-push.js';

const scope='https://lumen.example/src/ui/notifications/';
const key=Buffer.alloc(65,4).toString('base64url');
function fixture({permission='granted',available=true,preview=false,testStatuses=['sent'],systemGrant=null,settle=0}={}){
 const data=new Map(),calls=[],local=[],owner={id:'account-a'},clock={zone:'Europe/Paris',now:Date.now()};
 let registered=false,sub=null,promptCount=0,permissionState=permission,prompt=null,readsFail=false;
 const registration={scope,active:{state:'activated',postMessage(message,[port]){local.push(message.enabled);port.postMessage(true);port.close()}},
  pushManager:{getSubscription:async()=>sub,subscribe:async options=>{
   assert.equal(options.userVisibleOnly,true);
   assert.equal(options.applicationServerKey.length,65);
   sub={options,toJSON:()=>({endpoint:'https://fcm.googleapis.com/example'}),unsubscribe:async()=>{sub=null;return true}};
   return sub;
  }},
 };
 const win={
  navigator:{serviceWorker:{getRegistration:async()=>registered?registration:{scope:'https://lumen.example/'},
   register:async(path,options)=>{assert.equal(path,'/src/ui/daily-push-worker.js');assert.equal(options.scope,'/src/ui/notifications/');registered=true;return registration}}},
  PushManager:{},Notification:{get permission(){return permissionState},requestPermission:async()=>{promptCount++;if(prompt)return prompt();if(systemGrant)permissionState=systemGrant;return permissionState}},
  crypto:{randomUUID:()=> '00000000-0000-4000-8000-000000000001'},
  location:{origin:'https://lumen.example'},atob,MessageChannel,setTimeout,clearTimeout,
 };
 let enabled=false,revision=0,deviceRegistered=false;
 const client=createDailyPushClient({win,limits:{...PUSH_STEP_LIMITS_MS,settle},getOwner:()=>owner.id,locale:()=> 'fr',timeZone:()=>clock.zone,now:()=>clock.now,
  storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},
  rpc:async(name,args)=>{
   if(name==='lumen_daily_push_test_v1'){
    calls.push(args);
    assert.equal(args.p_expected_user_id,owner.id);
    assert.equal(args.p_device_id,'00000000-0000-4000-8000-000000000001');
    return {data:{status:testStatuses.shift()??'sent'}};
   }
   assert.equal(name,'lumen_daily_push_v1');assert.equal(args.p_expected_user_id,owner.id);
   calls.push(args);
   if(readsFail&&args.p_action==='read')return {error:{message:'offline'}};
   if(args.p_action==='enable'){enabled=deviceRegistered=true;revision++}
   if(args.p_action==='disable'){enabled=deviceRegistered=false;revision++}
   if(args.p_action==='unlink'){deviceRegistered=false;revision++}
   return {data:{version:1,available,preview,dailyEnabled:enabled,revision,reminderHour:18,deviceRegistered,vapidPublicKey:available?key:null}};
  }
 });
 return {client,local,calls,owner,clock,promptCount:()=>promptCount,setPermission:value=>{permissionState=value},
  setSystemGrant:value=>{systemGrant=value},setPrompt:value=>{prompt=value},failReads:value=>{readsFail=value},
  subscribed:()=>!!sub};
}

test('settings read no subscription or browser permission until an explicit enable',async()=>{
 const f=fixture();
 const state=await f.client.read();
 assert.equal(state.dailyEnabled,false);
 assert.equal(f.promptCount(),0);
 assert.deepEqual(f.local,[]);
 assert.equal(await f.client.enable(state),true);
 assert.equal(f.promptCount(),1);
 assert.equal(f.calls.at(-1).p_confirm_daily,true);
 assert.equal(f.calls.at(-1).p_expected_revision,0);
 assert.equal(f.calls.at(-1).p_locale,'fr');
 assert.deepEqual(f.local,[true]);
 assert.equal((await f.client.read()).deviceRegistered,true);
 await f.client.disable(await f.client.read());
 assert.deepEqual(f.local,[true,false]);
 assert.equal(f.calls.at(-1).p_action,'disable');
});

test('no permission prompt for an unavailable feature and no enrollment after denial',async()=>{
 const off=fixture({available:false});
 assert.equal(await off.client.enable(await off.client.read()),false);
 assert.equal(off.promptCount(),0);
 await off.client.read();
 assert.equal(off.calls.length,1,'a closed deployment is not probed at every account tap');
 const denied=fixture({permission:'denied'});
 assert.equal(await denied.client.enable(await denied.client.read()),false);
 assert.deepEqual(denied.calls.map(x=>x.p_action),['read']);
 assert.deepEqual(denied.local,[]);
});

test('a different signed-in account stops the prior device transport',async()=>{
 const f=fixture();
 const state=await f.client.read();
 await f.client.enable(state);
 f.owner.id='account-b';
 await f.client.ownerChanged();
 assert.deepEqual(f.local,[true,false]);
 assert.equal(await f.client.enable(state),false);
 assert(!f.calls.some(x=>x.p_expected_user_id==='account-b'));
});

test('#1034 an enrolled device asks for its reminder worker update once per visit',async()=>{
 const updates=[];
 const make=found=>createDailyPushClient({
  win:{navigator:{serviceWorker:{getRegistration:async()=>found?{scope,update:async()=>{updates.push(1)}}:undefined}},
   PushManager:{},Notification:{permission:'granted'},crypto:{randomUUID:()=> 'x'},location:{origin:'https://lumen.example'},setTimeout,clearTimeout},
  storage:{getItem:()=>null,setItem(){}},getOwner:()=> 'account-a',locale:()=> 'fr',
  rpc:async()=>({data:{version:1,available:true,dailyEnabled:false},error:null})});
 const client=make(true);
 await client.read({fresh:true});await client.read({fresh:true});await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(updates.length,1,'one update check per visit');
 await make(false).read({fresh:true});await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(updates.length,1,'no registration: nothing to update, nothing registered');
});
test('travel refreshes the same device without re-enrolling it or requesting permission',async()=>{
 const f=fixture();
 await f.client.enable(await f.client.read());
 const enrollment=f.calls.at(-1);
 await f.client.refreshDevice();
 assert.equal(f.calls.at(-1),enrollment,'unchanged devices do not make an extra call');
 f.clock.zone='America/Chicago';
 await f.client.refreshDevice();
 const update=f.calls.at(-1);
 assert.equal(update.p_action,'refresh');
 assert.equal(update.p_device_id,enrollment.p_device_id);
 assert.equal(update.p_timezone,'America/Chicago');
 assert.equal(update.p_expected_revision,1);
 assert(!Object.hasOwn(update,'p_confirm_daily')&&!Object.hasOwn(update,'p_subscription'));
 assert.equal(f.promptCount(),1);
 await f.client.refreshDevice();assert.equal(f.calls.at(-1),update);
 f.clock.now+=31*24*60*60_000;
 await f.client.refreshDevice();
 assert.notEqual(f.calls.at(-1),update,'an active older registration is renewed');
 assert.equal(f.calls.at(-1).p_action,'refresh');
});

test('result invitation is contextual, deferrable and silent by default',async()=>{
 const f=fixture();
 const elements=new Map();
 const settings=setupDailyPushSettings({client:f.client,t:k=>k,document:{getElementById(id){
  if(!elements.has(id))elements.set(id,{hidden:false});
  return elements.get(id);
 }}});
 await settings.presentResult(false);
 assert.equal(elements.get('dailyPushOffer').hidden,true);
 assert.equal(f.calls.length,0);
 await settings.presentResult(true);
 assert.equal(elements.get('dailyPushOffer').hidden,false);
 elements.get('dailyPushOfferLater').onclick();
 await settings.presentResult(true);
 assert.equal(elements.get('dailyPushOffer').hidden,true);
 assert.equal(f.promptCount(),0);
 assert.equal(f.calls.length,1);
});

test('private menu is visible before consent and test requires this account and enrolled device',async()=>{
 const f=fixture({preview:true}),elements=new Map();
 const settings=setupDailyPushSettings({client:f.client,t:k=>k,document:{getElementById(id){
  if(!elements.has(id))elements.set(id,{hidden:false});return elements.get(id);
 }}});
 await settings.presentResult(true);
 assert.equal(elements.get('dailyPushSettings').hidden,false);
 assert.equal(elements.get('dailyPushEnable').hidden,false);
 assert.equal(elements.get('dailyPushTest').hidden,true);
 await assert.rejects(f.client.sendTest(await f.client.read()));
 await elements.get('dailyPushEnable').onclick();
 assert.equal(elements.get('dailyPushTest').hidden,false);
 assert.equal(f.calls.filter(c=>c.p_action==='send').length,0,'enrollment never sends a test implicitly');
 await elements.get('dailyPushTest').onclick();
 assert.equal(elements.get('dailyPushStatus').textContent,'daily.pushTestSent');
 const previous=await f.client.read();f.owner.id='account-b';
 await assert.rejects(f.client.sendTest(previous));
 const ordinary=fixture();await ordinary.client.enable(await ordinary.client.read());
 await assert.rejects(ordinary.client.sendTest(await ordinary.client.read()));
 const unavailable=fixture({available:false}),hidden=new Map();
 const closed=setupDailyPushSettings({client:unavailable.client,t:k=>k,document:{getElementById(id){
  if(!hidden.has(id))hidden.set(id,{});return hidden.get(id);
 }}});
 await closed.presentResult(true);
 assert.equal(hidden.get('dailyPushSettings').hidden,true);
});

test('pending Android permission explains why enable is temporarily disabled and unlocks after failure',async()=>{
 const f=fixture({preview:true}),elements=new Map();
 let rejectPermission;
 f.client.enable=()=>new Promise((resolve,reject)=>{rejectPermission=reject});
 const settings=setupDailyPushSettings({client:f.client,t:k=>k,document:{getElementById(id){
  if(!elements.has(id))elements.set(id,{});return elements.get(id);
 }}});
 await settings.presentResult(true);
 assert.equal(elements.get('dailyPushEnable').disabled,false);
 const operation=elements.get('dailyPushEnable').onclick();
 assert.equal(elements.get('dailyPushEnable').disabled,true);
 assert.equal(elements.get('dailyPushStatus').textContent,'daily.pushWorking');
 rejectPermission(new Error('native_permission_unavailable'));
 await operation;
 assert.equal(elements.get('dailyPushEnable').disabled,false);
 // #1034: the failing step is shown on the device as a short code.
 assert.equal(elements.get('dailyPushStatus').textContent,'daily.pushError (daily.pushCode)');
});

test('dedicated service worker fails closed and opens only the current daily route',async()=>{
 const handlers={},events=[],entries=new Map();
 const context={
  self:{location:{origin:'https://lumen.example'},addEventListener:(name,cb)=>{handlers[name]=cb},
   registration:{showNotification:(...args)=>events.push(args)},clients:{openWindow:url=>events.push(url)}},
  caches:{open:async()=>({put:(k,v)=>entries.set(k,v),match:k=>entries.get(k),delete:k=>entries.delete(k)})},
  URL,Response,Date
 };
 vm.createContext(context);
 vm.runInContext(readFileSync(new URL('../src/ui/daily-push-worker.js',import.meta.url),'utf8'),context);
 const send=async (name,event)=>{let task;handlers[name]({...event,waitUntil:p=>{task=p}});await task};
 const payload={type:'daily-challenge',day:'2026-11-25',expiresAt:Date.now()+100_000,title:'Daily Challenge',body:'A new grid is available.',url:'https://outside.example/'};
 const push=data=>send('push',{data:{json:()=>data}});
 await push(payload);assert.equal(events.length,0);
 const mark=enabled=>send('message',{data:{type:'LUMEN_DAILY_PUSH_LOCAL',enabled},ports:[{postMessage(){}}]});
 await mark(true);
 await push({...payload,expiresAt:0});assert.equal(events.length,0);
 await push(payload);assert.equal(events[0][1].tag,'lumen-daily-2026-11-25');
 // The status-bar mark is Lumen's own white shape, not the browser's logo.
 assert.equal(events[0][1].badge,'/src/ui/notification-badge.png');
 assert.equal(readFileSync(new URL('../src/ui/notification-badge.png',import.meta.url)).subarray(1,4).toString(),'PNG');
 assert.ok(readFileSync(new URL('../sw.js',import.meta.url),'utf8').includes('badge:"/src/ui/notification-badge.png"'));
 await send('notificationclick',{notification:{close(){},data:events[0][1].data}});
 assert.equal(events[1],'https://lumen.example/?daily=1');
 await push({...payload,type:'daily-challenge-test',testId:'invalid'});assert.equal(events.length,2);
 await push({...payload,type:'daily-challenge-test',testId:'00000000-0000-4000-8000-000000000001'});
 assert.equal(events[2][1].tag,'lumen-daily-test-00000000-0000-4000-8000-000000000001');
 await mark(false);await push(payload);assert.equal(events.length,3);
});

function screen(f,{context='desktop',timers=[],bridge=false,storage=null,opened=[],now=Date.now}={}){
 const elements=new Map();
 const settings=setupDailyPushSettings({client:f.client,t:k=>k,context:()=>context,setTimer:(fn,ms)=>timers.push({fn,ms}),
  canOpenSettings:()=>bridge,storage,openUrl:url=>opened.push(url),now,
  document:{getElementById(id){if(!elements.has(id))elements.set(id,{hidden:id==='dailyPushOffer'});return elements.get(id)}}});
 const el=id=>elements.get(id);
 return {settings,el,timers};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

test('#1034 blocked panel offers help and re-check, then activation once allowed again, without prompting',async()=>{
 const f=fixture({permission:'denied',preview:true}),{settings,el}=screen(f);
 el('dailyPushSettings').open=true;settings.accountOpened();await tick();
 assert.equal(el('dailyPushBlocked').hidden,false);
 assert.equal(el('dailyPushEnable').hidden,true,'no inoperative enable button while blocked');
 assert.equal(el('dailyPushRecheck').hidden,false);
 assert.equal(el('dailyPushTest').hidden,true);
 assert.equal(el('dailyPushHelp').textContent,'daily.pushHelpDesktop');
 assert.equal(el('dailyPushStatus').textContent,'','the blocked panel is not repeated in the status line');
 f.setPermission('default');
 settings.foreground();await tick();
 assert.equal(el('dailyPushBlocked').hidden,true);
 assert.equal(el('dailyPushEnable').hidden,false,'activation is offered again after the settings change');
 assert.equal(el('dailyPushStatus').textContent,'daily.pushOff');
 assert.equal(f.promptCount(),0,'returning to the app never prompts');
 assert(!f.calls.some(c=>c.p_action==='enable'),'no automatic enrollment');
});

test('#1034 re-check asks the Android app once per click, browsers are never re-prompted',async()=>{
 const app=fixture({permission:'denied',systemGrant:'granted'}),a=screen(app,{context:'android-app'});
 a.settings.accountOpened();await tick();
 await a.el('dailyPushRecheck').onclick();
 assert.equal(app.promptCount(),1);
 assert.equal(a.el('dailyPushEnable').hidden,false,'the synced permission unlocks activation');
 assert(!app.calls.some(c=>c.p_action==='enable'),'re-check never enrolls');
 const web=fixture({permission:'denied'}),b=screen(web,{context:'android-browser'});
 b.settings.accountOpened();await tick();
 await b.el('dailyPushRecheck').onclick();
 assert.equal(web.promptCount(),0);
 assert.equal(b.el('dailyPushStatus').textContent,'daily.pushStillBlocked');
 assert.equal(b.el('dailyPushHelp').textContent,'daily.pushHelpAndroidBrowser');
});

test('#1034 removing this device keeps the account reminder and other devices',async()=>{
 const f=fixture({preview:true}),{settings,el}=screen(f);
 settings.accountOpened();await tick();
 await el('dailyPushEnable').onclick();
 assert.equal(el('dailyPushUnlink').hidden,false);
 assert.equal(el('dailyPushDisable').hidden,false);
 await el('dailyPushUnlink').onclick();
 const unlink=f.calls.find(c=>c.p_action==='unlink');
 assert.equal(unlink.p_device_id,'00000000-0000-4000-8000-000000000001');
 assert(!f.calls.some(c=>c.p_action==='disable'),'the account choice is untouched');
 assert.deepEqual(f.local,[true,false]);assert.equal(f.subscribed(),false);
 assert.equal(el('dailyPushStatus').textContent,'daily.pushOtherDevice');
 assert.equal(el('dailyPushEnable').hidden,false);assert.equal(el('dailyPushTest').hidden,true);
});

test('#1034 a pending test is followed by reads only: accepted is not shown as received',async()=>{
 const f=fixture({preview:true,testStatuses:['reserved','dispatching','sent']}),timers=[],{settings,el}=screen(f,{timers});
 settings.accountOpened();await tick();
 await el('dailyPushEnable').onclick();
 await el('dailyPushTest').onclick();
 assert.equal(el('dailyPushStatus').textContent,'daily.pushTestPending');
 await timers.shift().fn();assert.equal(el('dailyPushStatus').textContent,'daily.pushTestPending');
 await timers.shift().fn();assert.equal(el('dailyPushStatus').textContent,'daily.pushTestSent');
 assert.equal(timers.length,0,'bounded: two reads at most');
 assert.equal(f.calls.filter(c=>c.p_action==='send').length,1,'never resent');
 assert.equal(f.calls.filter(c=>c.p_action==='read'&&c.p_device_id&&!('p_expected_revision' in c)).length>=2,true);
});

test('#1034 victory invitation: short ask, or help instead of a dead button when blocked',async()=>{
 const f=fixture(),{settings,el}=screen(f);
 await settings.presentResult(true);
 assert.equal(el('dailyPushOffer').hidden,false);
 assert.equal(el('dailyPushOfferAsk').hidden,false);assert.equal(el('dailyPushOfferBlocked').hidden,true);
 const blocked=fixture({permission:'denied'}),b=screen(blocked,{context:'android-app'});
 await b.settings.presentResult(true);
 assert.equal(b.el('dailyPushOffer').hidden,false);
 assert.equal(b.el('dailyPushOfferAsk').hidden,true,'no enable while blocked');
 assert.equal(b.el('dailyPushOfferBlocked').hidden,false);
 assert.equal(b.el('dailyPushOfferHelp').textContent,'daily.pushHelpAndroidApp');
 b.el('dailyPushOfferLater').onclick();assert.equal(b.el('dailyPushOffer').hidden,true);
 await b.settings.presentResult(true);assert.equal(b.el('dailyPushOffer').hidden,true,'Plus tard is remembered');
 assert.equal(blocked.promptCount(),0);
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const offer=html.slice(html.indexOf('id="dailyPushOffer"'),html.indexOf('id="dailyPushOfferStatus"'));
 assert(!offer.includes('daily.pushSchedule')&&!/18 h/.test(offer),'no technical 18 h mention on the victory screen');
});

test('#1034 help context follows the Android app launch for the whole tab',()=>{
 const store=new Map(),session={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const android={userAgent:'Mozilla/5.0 (Linux; Android 15)'};
 assert.equal(pushContext({document:{referrer:'android-app://com.nopuna.lumen/'},sessionStorage:session,navigator:android}),'android-app');
 assert.equal(pushContext({document:{referrer:''},sessionStorage:session,navigator:android}),'android-app');
 assert.equal(pushContext({document:{referrer:''},navigator:android}),'android-browser');
 assert.equal(pushContext({document:{referrer:''},navigator:{userAgent:'iPhone',standalone:true}}),'ios-app');
 assert.equal(pushContext({document:{referrer:''},navigator:{userAgent:'iPhone'}}),'ios-browser');
 assert.equal(pushContext({document:{referrer:''},navigator:{userAgent:'Windows NT 10.0'}}),'desktop');
});

test('#1034 the Android app 1.0.8+ opens the system switch, older builds and browsers keep the help',()=>{
 assert.equal(canOpenAppSettings('android-app','1.0.8+9'),true);
 assert.equal(canOpenAppSettings('android-app','1.0.7+8'),false,'no dead button before the native bridge');
 assert.equal(canOpenAppSettings('android-app',null),false);
 assert.equal(canOpenAppSettings('android-browser','1.0.8+9'),false,'a Chrome tab never claims the app');
 assert.match(SETTINGS_INTENT,/^intent:\/\/notifications#Intent;scheme=lumen-app;package=com\.nopuna\.lumen;end$/);
});

test('#1034 the return marker is read once and removed from the address',()=>{
 const replaced=[];
 const history={state:null,replaceState:(s,t,url)=>replaced.push(url)};
 assert.deepEqual(capturePushSettingsReturn({location:{hash:'#lumen-push=settings&lumen-app-language=fr',pathname:'/',search:''},history}),{android:null});
 assert.deepEqual(replaced,['/#lumen-app-language=fr']);
 // 1.0.9 adds Android's own switch; it is read and removed with the marker.
 assert.deepEqual(capturePushSettingsReturn({location:{hash:'#lumen-push=settings&lumen-android-notifications=on&lumen-app-language=fr&lumen-native=1.0.9+11',pathname:'/',search:''},history}),{android:'on'});
 assert.equal(replaced.at(-1),'/#lumen-app-language=fr&lumen-native=1.0.9+11');
 assert.deepEqual(capturePushSettingsReturn({location:{hash:'#lumen-push=settings&lumen-android-notifications=maybe',pathname:'/',search:''},history}),{android:null});
 assert.equal(capturePushSettingsReturn({location:{hash:'#lumen-push=settingsX',pathname:'/',search:''},history}),false);
 assert.equal(capturePushSettingsReturn({location:{hash:'',pathname:'/',search:''},history}),false);
});

test('#1034 blocked in the app: one button to the system switch, then the same request completes once',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const f=fixture({permission:'denied',preview:true}),opened=[];
 const {settings,el}=screen(f,{context:'android-app',bridge:true,storage,opened});
 el('dailyPushSettings').open=true;settings.accountOpened();await tick();
 assert.equal(el('dailyPushOpenSettings').hidden,false,'a single direct button');
 assert.equal(el('dailyPushHowTo').hidden,true,'no manual steps when the app can open the switch');
 assert.equal(el('dailyPushRecheck').hidden,true);
 await el('dailyPushOpenSettings').onclick();
 assert.equal(f.promptCount(),1,'the tap first asks the browser again (it re-reads Android)');
 assert.deepEqual(opened,[SETTINGS_INTENT],'still blocked: the system switch opens');
 assert(data.has('lumenDailyPushResumeV1'),'the tap is remembered for the return');
 // Relaunched by the app after the player allowed notifications.
 f.setPermission('granted');
 settings.returnFromSettings();await tick();await tick();await tick();
 assert(f.calls.some(c=>c.p_action==='enable'),'the request started by the tap completes');
 assert.equal(data.has('lumenDailyPushResumeV1'),false,'used once');
 // enable() reads the already granted permission (no dialog when granted).
});

test('#1034 a stale browser block in the app: the tap re-reads Android and enrols at once',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 // The browser kept « denied » from an older build while Android allows Lumen.
 const f=fixture({permission:'denied',preview:true,systemGrant:'granted'}),opened=[];
 const {settings,el}=screen(f,{context:'android-app',bridge:true,storage,opened});
 el('dailyPushSettings').open=true;settings.accountOpened();await tick();
 assert.equal(el('dailyPushOpenSettings').hidden,false);
 await el('dailyPushOpenSettings').onclick();await tick();await tick();
 assert.deepEqual(opened,[],'no settings screen when Android already allows Lumen');
 assert(f.calls.some(c=>c.p_action==='enable'),'this device enrols from the same tap');
 assert.equal(data.has('lumenDailyPushResumeV1'),false,'nothing left to resume');
});

test('#1034 a return without the player request, too late or still blocked never enrols',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const f=fixture({permission:'granted',preview:true});
 let {settings}=screen(f,{context:'android-app',bridge:true,storage});
 settings.returnFromSettings();await tick();await tick();
 assert(!f.calls.some(c=>c.p_action==='enable'),'no stored request: nothing is enabled');
 let clock=1_000_000;
 data.set('lumenDailyPushResumeV1',JSON.stringify({owner:'account-a',at:clock-16*60_000}));
 ({settings}=screen(f,{context:'android-app',bridge:true,storage,now:()=>clock}));
 settings.returnFromSettings();await tick();await tick();
 assert(!f.calls.some(c=>c.p_action==='enable'),'an old request expires');
 const blocked=fixture({permission:'denied',preview:true});
 data.set('lumenDailyPushResumeV1',JSON.stringify({owner:'account-a',at:clock}));
 const b=screen(blocked,{context:'android-app',bridge:true,storage,now:()=>clock});
 b.settings.returnFromSettings();await tick();await tick();
 assert(!blocked.calls.some(c=>c.p_action==='enable'));
 assert.equal(blocked.promptCount(),1,'back from the switch: the browser is asked once more');
 assert.equal(b.el('dailyPushStatus').textContent,'daily.pushStillBlocked');
});

test('#1034 app 1.0.9: a refusal reported as « ask » still leads to the Android switch',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 // 1.0.9 never lets the browser store « blocked »: a refusal leaves « default ».
 const f=fixture({permission:'default',preview:true,systemGrant:'default'}),opened=[];
 const {settings,el}=screen(f,{context:'android-app',bridge:true,storage,opened});
 el('dailyPushSettings').open=true;settings.accountOpened();await tick();
 await el('dailyPushEnable').onclick();await tick();
 assert.equal(f.promptCount(),1,'one request, from the tap');
 assert.equal(el('dailyPushOpenSettings').hidden,false,'the refusal shows the single « Autoriser » button');
 assert.equal(el('dailyPushEnable').hidden,true);
 assert.equal(el('dailyPushStatus').textContent,'','no technical error for a refusal');
 await el('dailyPushOpenSettings').onclick();
 assert.equal(f.promptCount(),2,'the tap asks the app again first (it reads Android)');
 assert.deepEqual(opened,[SETTINGS_INTENT],'still refused: the system switch opens');
 // The player allows Lumen in Android; the app relaunches the game with « on ».
 f.setPermission('default');
 const back=fixture({permission:'default',preview:true,systemGrant:'granted'});
 const r=screen(back,{context:'android-app',bridge:true,storage});
 r.settings.returnFromSettings('on');await tick();await tick();await tick();
 assert.equal(back.promptCount()>=1,true,'back from the switch: the page asks once more');
 assert(back.calls.some(c=>c.p_action==='enable'),'the request started by the tap completes');
});

test('#1034 Android allows Lumen but the browser kept its old « blocked »: restart the phone',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 data.set('lumenDailyPushResumeV1',JSON.stringify({owner:'account-a',at:Date.now()}));
 const stale=fixture({permission:'denied',preview:true});
 const a=screen(stale,{context:'android-app',bridge:true,storage});
 a.settings.returnFromSettings('on');await tick();await tick();
 assert.equal(stale.promptCount(),1);
 assert(!stale.calls.some(c=>c.p_action==='enable'));
 assert.equal(a.el('dailyPushStatus').textContent,'daily.pushRestartPhone','Android is on: only a restart re-reads it');
 data.set('lumenDailyPushResumeV1',JSON.stringify({owner:'account-a',at:Date.now()}));
 const off=fixture({permission:'denied',preview:true});
 const b=screen(off,{context:'android-app',bridge:true,storage});
 b.settings.returnFromSettings('off');await tick();await tick();
 assert.equal(b.el('dailyPushStatus').textContent,'daily.pushStillBlocked','Android still off: the usual message');
});

test('#1034 an account event for the same account never hides the panel; a new account re-reads it',async()=>{
 const f=fixture({permission:'granted',preview:true}),{settings,el}=screen(f);
 settings.accountOpened();await tick();await tick();
 assert.equal(el('dailyPushSettings').hidden,false,'shown for the account with access');
 const reads=f.calls.filter(c=>c.p_action==='read').length;
 // Launch-time metadata re-read (#1021) or token refresh: same account.
 settings.ownerChanged();await tick();
 assert.equal(el('dailyPushSettings').hidden,false,'still shown after a same-account event');
 await tick();
 assert.equal(f.calls.filter(c=>c.p_action==='read').length,reads+1,'one fresh re-read while visible');
 // A real change of account resets, then re-reads the new account while Mon espace is visible.
 f.owner.id='account-b';
 settings.ownerChanged();
 assert.equal(el('dailyPushSettings').hidden,true,'the previous account state is cleared at once');
 await tick();await tick();
 assert.equal(el('dailyPushSettings').hidden,false,'the new account is read again, without reopening Mon espace');
});

// Morning recap on the owner's phone (28/12/2026): the reminder is on for the account, the app was
// reinstalled, so Android no longer allows Lumen and the app answers « ask » (1.0.9+).
async function morningBand({systemGrant='default',bridge=true,opened=[]}={}){
 const f=fixture({permission:'granted'});
 await f.client.enable(await f.client.read()); // the account's reminder is on
 f.setPermission('default');
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 f.setSystemGrant(systemGrant);
 const {settings,el}=screen(f,{context:'android-app',bridge,storage,opened});
 assert.equal(await settings.morningOffer({append(){}}),true);
 return {f,settings,el,opened};
}

test('morning band: a refusal reported as « ask » shows the way out, never the first question again',async()=>{
 const {f,el,opened}=await morningBand();
 await el('dailyPushOfferEnable').onclick();
 assert.equal(el('dailyPushOffer').hidden,false);
 assert.equal(el('dailyPushOfferAsk').hidden,true,'no dead « Activer »');
 assert.equal(el('dailyPushOfferBlocked').hidden,false);
 assert.equal(el('dailyPushOfferOpenSettings').hidden,false);
 await el('dailyPushOfferOpenSettings').onclick();
 assert.deepEqual(opened,[SETTINGS_INTENT]);
 assert.equal(f.promptCount(),3);
 assert.equal(!!el('dailyPushOfferLater').disabled,false);
 el('dailyPushOfferLater').onclick();
 assert.equal(el('dailyPushOffer').hidden,true);
});

test('morning band: « Plus tard » answers while Android has not, and the late answer does not reopen it',async()=>{
 const {f,el}=await morningBand();
 let answer;f.setPrompt(()=>new Promise(resolve=>{answer=resolve}));
 const pending=el('dailyPushOfferEnable').onclick();await tick();
 assert.equal(el('dailyPushOfferEnable').disabled,true,'one request at a time');
 assert.equal(el('dailyPushOfferStatus').textContent,'daily.pushWorking','the wait is visible');
 assert.equal(!!el('dailyPushOfferLater').disabled,false,'« Plus tard » is never held back');
 el('dailyPushOfferLater').onclick();
 assert.equal(el('dailyPushOffer').hidden,true);
 answer('default');await pending;await tick();
 assert.equal(el('dailyPushOffer').hidden,true);
});

test('morning band: an account that could not be read again says so instead of a dead button',async()=>{
 const {f,el}=await morningBand();
 f.failReads(true);
 await el('dailyPushOfferEnable').onclick();
 assert.equal(el('dailyPushOfferStatus').textContent,'daily.pushUnavailable');
 f.failReads(false);f.clock.now+=10*60_000;
 const prompts=f.promptCount();
 await (el('dailyPushOfferAsk').hidden?el('dailyPushOfferOpenSettings'):el('dailyPushOfferEnable')).onclick();
 assert.equal(f.promptCount(),prompts,'without the account, the tap only reads it again');
 assert.equal(el('dailyPushOfferStatus').textContent,'');
 el('dailyPushOfferLater').onclick();assert.equal(el('dailyPushOffer').hidden,true);
});

test('#1520 a host with its own rule: refused without touching the band, told of « Plus tard » and of success',async()=>{
 const f=fixture({permission:'default',systemGrant:'granted'}),{settings,el}=screen(f),host={append(){}},told=[];
 assert.equal(await settings.morningOffer(host,{accept:(model,state)=>{told.push(model.account,state.revision);return false}}),false);
 assert.deepEqual([el('dailyPushOffer').hidden,...told.splice(0)],[true,'off',0]);
 const hooks={onLater:()=>{told.push('later');settings.releaseOffer()},onEnabled:()=>{told.push('enabled');settings.releaseOffer()}};
 assert.equal(await settings.morningOffer(host,hooks),true);
 el('dailyPushOfferLater').onclick();assert.deepEqual(told.splice(0),['later']);
 assert.equal(await settings.morningOffer(host,hooks),true);
 await el('dailyPushOfferEnable').onclick();
 assert.deepEqual(told.splice(0),['enabled'],'told once, after the registration');
 assert(f.calls.some(c=>c.p_action==='enable'));
 assert.equal(f.client.removedHere(),false);
 await f.client.unlinkDevice(await f.client.read());assert.equal(f.client.removedHere(),true);
});

// #1544: a reinstalled app. Chrome links the new installation to the site after the page
// has started, or keeps its former answer: discordant states, one after the other.
const intentStorage=()=>{
 const data=new Map([['lumenDailyPushResumeV1',JSON.stringify({owner:'account-a',at:Date.now()})]]);
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
const enrolments=f=>f.calls.filter(c=>c.p_action==='enable').length;
const until=async check=>{for(let i=0;i<60&&!check();i++)await new Promise(resolve=>setTimeout(resolve,20))};

test('#1544 back from Android « on »: a late browser answer enrols once, without a restart advice',async()=>{
 const f=fixture({permission:'denied',preview:true,settle:1000});
 const s=screen(f,{context:'android-app',bridge:true,storage:intentStorage()});
 s.settings.returnFromSettings('on');
 setTimeout(()=>{f.setPermission('granted');f.setSystemGrant('granted')},250);
 await until(()=>enrolments(f));await tick();await tick();
 assert.equal(enrolments(f),1);
 assert.equal(s.el('dailyPushStatus').textContent,'daily.pushOn');
 s.settings.foreground();await tick();await tick();
 assert.equal(enrolments(f),1,'no loop, no duplicate');
});

test('#1544 Android « on », browser still « denied »: « Réessayer » asks again instead of reopening Android',async()=>{
 const opened=[],f=fixture({permission:'denied',preview:true});
 const s=screen(f,{context:'android-app',bridge:true,storage:intentStorage(),opened});
 s.settings.returnFromSettings('on');await tick();await tick();await tick();
 assert.equal(s.el('dailyPushOpenSettings').textContent,'notif.retry');
 assert.equal(s.el('dailyPushStatus').textContent,'daily.pushRestartPhone','before the retry: try again, then restart');
 await s.el('dailyPushOpenSettings').onclick();
 assert.deepEqual(opened,[],'the switch is already on: it is not opened again');
 // Chrome answered at once, without asking Lumen: its own setting for the site decides.
 const shown=s.el('dailyPushStatus').textContent;
 assert.match(shown,/^daily\.pushChromeHeld \(daily\.pushCode\)$/);
 assert.equal(enrolments(f),0,'never shown as solved');
 // The browser catches up: the next tap finishes the request.
 f.setSystemGrant('granted');
 await s.el('dailyPushOpenSettings').onclick();
 assert.equal(enrolments(f),1);
 assert.equal(s.el('dailyPushStatus').textContent,'daily.pushOn');
});

test('#1544 the Chrome site setting is named only when Chrome answered without asking Lumen',async()=>{
 // Lumen was asked (a slow answer) and Android said no: the switch changed, no Chrome advice.
 const f=fixture({permission:'denied',preview:true});
 const s=screen(f,{context:'android-app',bridge:true,storage:intentStorage()});
 s.settings.returnFromSettings('on');await tick();await tick();await tick();
 f.setPrompt(()=>new Promise(resolve=>setTimeout(()=>resolve('denied'),150)));
 await s.el('dailyPushOpenSettings').onclick();
 assert.match(s.el('dailyPushStatus').textContent,/^daily\.pushStillBlocked/);
 // Chrome held: named after the fast answer, forgotten when Android's switch is read again.
 f.setPrompt(null);
 s.settings.returnFromSettings('on');await tick();await tick();await tick();
 await s.el('dailyPushOpenSettings').onclick();
 assert.match(s.el('dailyPushStatus').textContent,/^daily\.pushChromeHeld/);
 assert.equal(s.settings.model().held,true);
 s.settings.returnFromSettings('on');await tick();await tick();await tick();
 assert.equal(s.settings.model().held,false,'a new return from Android starts over');
 assert.equal(enrolments(f),0,'never shown as solved');
});

test('#1544 the technical line names each layer and carries no token, address or account',async()=>{
 const f=fixture({permission:'granted'}),state=await f.client.read();
 await f.client.enable(state);
 const line=await f.client.diagnostic(await f.client.read());
 assert.match(line,/^chrome=granted query=\? asked=granted\/\d+ms daily: worker=1 sub=1 server=1 account=1 enrolled=1$/);
 assert.doesNotMatch(line,/https|fcm|account-a|00000000/);
});

test('#1544 a request is finished on return to the foreground, never after the player said no',async()=>{
 const make=async()=>{
  const f=fixture({permission:'denied',preview:true}),s=screen(f,{context:'android-app',bridge:true,storage:intentStorage()});
  s.el('dailyPushSettings').open=true;s.settings.returnFromSettings('on');await tick();await tick();await tick();
  return {f,s};
 };
 const a=await make();a.f.setPermission('granted');
 a.s.settings.foreground();await until(()=>enrolments(a.f));
 assert.equal(enrolments(a.f),1);
 const b=await make();await b.s.el('dailyPushDisable').onclick();b.f.setPermission('granted');
 b.s.settings.foreground();await tick();await tick();await tick();
 assert.equal(enrolments(b.f),0,'the reminder turned off meanwhile stays off');
});
