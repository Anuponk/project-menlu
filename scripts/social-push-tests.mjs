// #1035 lot 1: the optional push « a friend sent you a challenge ». Synthetic browser
// APIs and a synthetic transport: no real subscription, no provider call.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createSocialPushClient,setupSocialPushSettings,createInboxSeenMarker} from '../src/ui/social-push.js';
import {friendChallengePayload,friendChallengePushDispatcher} from '../supabase/functions/_shared/lumen-friend-challenge-push.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const scope='https://lumen.example/src/ui/social-notifications/';
const key=Buffer.alloc(65,4).toString('base64url');
const DEVICE='00000000-0000-4000-8000-000000000001';
function fixture({permission='default',grant='granted',available=true,supported=true,consented=false}={}){
 const data=new Map(),calls=[],names=[],local=[],owner={id:'account-a'},clock={zone:'Europe/Paris',now:Date.now()};
 let registered=false,sub=null,prompts=0,permissionState=permission;
 const categories=consented?{friend_challenge:true}:{};
 let deviceRegistered=false;
 const registration={scope,active:{state:'activated',postMessage(message,[port]){
   assert.equal(message.type,'LUMEN_SOCIAL_PUSH_LOCAL');local.push(message.categories);port.postMessage(true);port.close()}},
  pushManager:{getSubscription:async()=>sub,subscribe:async options=>{
   assert.equal(options.userVisibleOnly,true);
   sub={options,toJSON:()=>({endpoint:'https://fcm.googleapis.com/example'}),unsubscribe:async()=>{sub=null;return true}};
   return sub;
  }},
 };
 const win={
  navigator:supported?{serviceWorker:{getRegistration:async()=>registered?registration:{scope:'https://lumen.example/'},
   register:async(path,options)=>{
    assert.equal(path,'/src/ui/social-push-worker.js','its own worker, never the reminder’s');
    assert.equal(options.scope,'/src/ui/social-notifications/');registered=true;return registration}}}:{},
  PushManager:{},Notification:{get permission(){return permissionState},requestPermission:async()=>{prompts++;permissionState=grant;return permissionState}},
  crypto:{randomUUID:()=>DEVICE},location:{origin:'https://lumen.example'},atob,MessageChannel,setTimeout,clearTimeout,
 };
 const rpc=async(name,args={})=>{
  names.push(name);
  if(name==='lumen_challenge_inbox_seen')return {data:1};
  assert.equal(name,'lumen_social_push_v1','the daily reminder is never called');
  assert.equal(args.p_expected_user_id,owner.id);
  calls.push(args);
  if(args.p_action==='enable'){categories[args.p_category]=true;deviceRegistered=true}
  if(args.p_action==='disable'){delete categories[args.p_category];deviceRegistered=false}
  return {data:{version:1,available,offered:['friend_challenge'],categories:{...categories},quietHours:{from:21,until:9},
   vapidPublicKey:available?key:null,deviceRegistered}};
 };
 const client=createSocialPushClient({win,getOwner:()=>owner.id,locale:()=>'fr',timeZone:()=>clock.zone,now:()=>clock.now,
  storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},rpc});
 return {client,rpc,calls,names,local,owner,clock,data,prompts:()=>prompts,subscribed:()=>!!sub,
  setPermission:value=>{permissionState=value}};
}
function screen(f){
 const elements=new Map();
 const settings=setupSocialPushSettings({client:f.client,t:k=>k,
  document:{getElementById(id){if(!elements.has(id))elements.set(id,{hidden:true,textContent:''});return elements.get(id)}}});
 return {settings,el:id=>elements.get(id)};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

test('nothing is asked or registered until the player turns the category on',async()=>{
 const f=fixture();
 const state=await f.client.read();
 assert.deepEqual(state.categories,{});
 assert.equal(f.prompts(),0);
 assert.equal(f.subscribed(),false);
 assert.deepEqual(f.local,[]);
 assert.equal(await f.client.enable(state),true);
 assert.equal(f.prompts(),1);
 const sent=f.calls.at(-1);
 assert.equal(sent.p_action,'enable');
 assert.equal(sent.p_category,'friend_challenge');
 assert.equal(sent.p_confirm,true,'an explicit accord');
 assert.equal(sent.p_device_id,DEVICE);
 assert.equal(sent.p_timezone,'Europe/Paris');
 assert.equal(sent.p_locale,'fr');
 assert.deepEqual(f.local,[['friend_challenge']]);
 assert.equal(JSON.parse(f.data.get('lumenSocialPushDeviceV1')).id,DEVICE);
 assert.equal(f.data.has('lumenDailyPushDeviceV1'),false,'the reminder’s device is not touched');
 assert.ok(f.names.every(name=>name==='lumen_social_push_v1'));
});

test('closed service, refused permission or unsupported device: no accord, no registration',async()=>{
 const closed=fixture({available:false});
 assert.equal(await closed.client.enable(await closed.client.read()),false);
 assert.equal(closed.prompts(),0,'a closed service never prompts');
 assert.equal(closed.calls.filter(c=>c.p_action==='enable').length,0);
 assert.equal(await closed.client.active(),false);
 const refused=fixture({grant:'denied'});
 assert.equal(await refused.client.enable(await refused.client.read()),false);
 assert.equal(refused.calls.filter(c=>c.p_action==='enable').length,0);
 assert.equal(refused.subscribed(),false);
 const old=fixture({supported:false});
 assert.equal(old.client.supported,false);
 assert.equal(old.client.permission(),'unsupported');
 assert.equal(await old.client.enable(await old.client.read()),false);
});

test('revocation ends the accord and removes this device’s subscription',async()=>{
 const f=fixture();
 await f.client.enable(await f.client.read());
 assert.equal(f.subscribed(),true);
 await f.client.disable(await f.client.read());
 assert.equal(f.calls.at(-1).p_action,'disable');
 assert.equal(f.calls.at(-1).p_category,'friend_challenge');
 assert.deepEqual(f.local.at(-1),[]);
 assert.equal(f.subscribed(),false);
 assert.deepEqual((await f.client.read()).categories,{});
});

test('the device keeps its time zone current for the quiet hours; another account stops delivery here',async()=>{
 const f=fixture();
 await f.client.enable(await f.client.read());
 const before=f.calls.length;
 await f.client.refreshDevice();
 assert.equal(f.calls.length,before,'nothing changed: no call');
 f.clock.zone='America/Chicago';
 await f.client.refreshDevice();
 assert.equal(f.calls.at(-1).p_action,'refresh');
 assert.equal(f.calls.at(-1).p_timezone,'America/Chicago');
 f.owner.id='account-b';
 await f.client.ownerChanged();
 assert.deepEqual(f.local.at(-1),[]);
 assert.equal(f.subscribed(),false);
});

test('settings: hidden while the service is closed, one switch when open, off by default',async()=>{
 const closed=fixture({available:false}),hidden=screen(closed);
 hidden.settings.accountOpened();await tick();
 assert.equal(hidden.el('socialPushSettings').hidden,true);
 assert.equal(closed.prompts(),0);

 const f=fixture(),{settings,el}=screen(f);
 assert.equal(el('socialPushSettings').hidden,true,'hidden before the account answer');
 settings.accountOpened();await tick();
 assert.equal(el('socialPushSettings').hidden,false);
 assert.equal(el('socialPushStatus').textContent,'socialPush.friendOff');
 assert.equal(el('socialPushFriendEnable').hidden,false);
 assert.equal(el('socialPushFriendDisable').hidden,true);
 assert.equal(f.prompts(),0,'showing the switch asks nothing');
 await el('socialPushFriendEnable').onclick();
 assert.equal(el('socialPushStatus').textContent,'socialPush.friendOn');
 assert.equal(el('socialPushFriendEnable').hidden,true);
 assert.equal(el('socialPushFriendDisable').hidden,false);
 await el('socialPushFriendDisable').onclick();
 assert.equal(el('socialPushStatus').textContent,'socialPush.friendOff');
 assert.equal(el('socialPushFriendDisable').hidden,true);
});

test('settings: blocked permission is said plainly; an accord can always be ended, even with the service closed',async()=>{
 const blocked=fixture({permission:'denied',grant:'denied'}),b=screen(blocked);
 b.settings.accountOpened();await tick();
 assert.equal(b.el('socialPushStatus').textContent,'socialPush.blocked');
 assert.equal(b.el('socialPushFriendEnable').hidden,true);

 const f=fixture({available:false,consented:true}),{settings,el}=screen(f);
 settings.accountOpened();await tick();
 assert.equal(el('socialPushSettings').hidden,false,'an existing accord stays visible so it can be ended');
 assert.equal(el('socialPushFriendEnable').hidden,true,'no new accord while closed');
 assert.equal(el('socialPushFriendDisable').hidden,false);
 assert.equal(el('socialPushStatus').textContent,'socialPush.friendOtherDevice');
 await el('socialPushFriendDisable').onclick();
 assert.equal(f.calls.filter(c=>c.p_action==='disable').length,1);
 assert.equal(el('socialPushSettings').hidden,true);
});

test('received challenges shown in Lumen are marked read only when a push may exist',async()=>{
 const closed=fixture({available:false});
 const quiet=createInboxSeenMarker({client:closed.client,rpc:closed.rpc});
 assert.equal(await quiet(),false);
 assert.equal(closed.names.includes('lumen_challenge_inbox_seen'),false,'closed service: no read state sent');
 const f=fixture(),clock={now:1_000_000};
 const mark=createInboxSeenMarker({client:f.client,rpc:f.rpc,now:()=>clock.now});
 assert.equal(await mark(),true);
 assert.equal(await mark(),false,'at most once per half minute');
 clock.now+=31_000;
 assert.equal(await mark(),true);
 assert.equal(f.names.filter(name=>name==='lumen_challenge_inbox_seen').length,2);
});

test('the worker shows only an accepted, valid, unexpired message and opens the right screen',async()=>{
 const handlers={},events=[],entries=new Map();
 const context={
  self:{location:{origin:'https://lumen.example'},addEventListener:(name,cb)=>{handlers[name]=cb},
   registration:{showNotification:(...args)=>events.push(args)},clients:{openWindow:url=>events.push(url)}},
  // As the real cache: every read gets a fresh response.
  caches:{open:async()=>({put:(k,v)=>entries.set(k,v),match:k=>entries.get(k)?.clone(),delete:k=>entries.delete(k)})},
  URL,Response,Date,JSON,Number,Array
 };
 vm.createContext(context);
 vm.runInContext(read('../src/ui/social-push-worker.js'),context);
 const send=async(name,event)=>{let task;handlers[name]({...event,waitUntil:p=>{task=p}});await task};
 const push=data=>send('push',{data:{json:()=>data}});
 const mark=categories=>send('message',{data:{type:'LUMEN_SOCIAL_PUSH_LOCAL',categories},ports:[{postMessage(){}}]});
 const id='11111111-1111-4111-8111-111111111111',challenge='22222222-2222-4222-8222-222222222222';
 const one={type:'friend-challenge',id,count:1,challengeId:challenge,expiresAt:Date.now()+100_000,
  title:'Nouveau défi ✦',body:'Alex te lance un défi. Relève-le dans Lumen.',url:'https://outside.example/'};
 await push(one);assert.equal(events.length,0,'no accord on this device: nothing shown');
 await mark(['weekly_recap']);await push(one);assert.equal(events.length,0,'a category of a later lot is not accepted');
 await mark(['friend_challenge']);
 for(const bad of [{...one,expiresAt:0},{...one,type:'daily-challenge'},{...one,id:'x'},{...one,count:0},{...one,count:1.5},
  {...one,title:''},{...one,body:'b'.repeat(201)}]){await push(bad)}
 assert.equal(events.length,0,'invalid or expired messages are dropped');
 await push(one);
 assert.equal(events[0][0],'Nouveau défi ✦');
 assert.equal(events[0][1].tag,'lumen-friend-challenge-'+id);
 assert.equal(events[0][1].badge,'/src/ui/notification-badge.png');
 assert.equal(events[0][1].data.path,'/?challenge='+challenge);
 await send('notificationclick',{notification:{close(){},data:events[0][1].data}});
 assert.equal(events[1],'https://lumen.example/?challenge='+challenge,'one challenge opens that challenge');
 await push({...one,count:3,challengeId:null,body:'Alex t’a envoyé 3 nouveaux défis.'});
 assert.equal(events[2][1].data.path,'/?friends=challenges');
 await send('notificationclick',{notification:{close(){},data:events[2][1].data}});
 assert.equal(events[3],'https://lumen.example/?friends=challenges','several open the friends’ challenges');
 // The address never comes from the message.
 await send('notificationclick',{notification:{close(){},data:{path:'https://outside.example/'}}});
 assert.equal(events.length,4);
 await mark([]);await push(one);assert.equal(events.length,4,'revoked on this device: nothing shown');
 // The reminder's worker is a different file and is not changed by this lot.
 assert.ok(!read('../src/ui/daily-push-worker.js').includes('friend'));
});

test('the message of an authorized ticket, in three languages; anything else is refused',()=>{
 const now=Date.parse('2027-06-15T12:00:00Z');
 const ticket={reservationId:'11111111-1111-4111-8111-111111111111',category:'friend_challenge',count:1,sender:'Alex',
  challengeId:'22222222-2222-4222-8222-222222222222',expiresAt:'2027-06-15T19:00:00Z',locale:'fr'};
 assert.deepEqual(friendChallengePayload(ticket,now),{type:'friend-challenge',id:ticket.reservationId,count:1,
  challengeId:ticket.challengeId,expiresAt:Date.parse(ticket.expiresAt),title:'Nouveau défi ✦',
  body:'Alex te lance un défi. Relève-le dans Lumen.'});
 assert.equal(friendChallengePayload({...ticket,locale:'en'},now).body,'Alex challenges you. Take it on in Lumen.');
 assert.equal(friendChallengePayload({...ticket,locale:'es'},now).body,'Alex te lanza un desafío. Acéptalo en Lumen.');
 const many={...ticket,count:3,challengeId:null};
 assert.equal(friendChallengePayload(many,now).body,'Alex t’a envoyé 3 nouveaux défis.');
 assert.equal(friendChallengePayload(many,now).challengeId,null);
 assert.equal(friendChallengePayload({...many,locale:'en'},now).body,'Alex sent you 3 new challenges.');
 assert.equal(friendChallengePayload({...many,locale:'es'},now).body,'Alex te ha enviado 3 nuevos desafíos.');
 for(const bad of [{...ticket,category:'daily_result'},{...ticket,count:0},{...ticket,locale:'de'},{...ticket,sender:''},
  {...ticket,challengeId:null},{...ticket,expiresAt:'2027-06-15T11:59:00Z'},{...ticket,reservationId:'x'},null])
  assert.equal(friendChallengePayload(bad,now),null);
});

test('the sender (not deployed by this lot) makes one provider call per authorized ticket and reports honestly',async()=>{
 const secret='s'.repeat(40),now=Date.parse('2027-06-15T12:00:00Z');
 const ticket=id=>({reservationId:id,category:'friend_challenge',count:1,sender:'Alex',
  challengeId:'22222222-2222-4222-8222-222222222222',expiresAt:'2027-06-15T19:00:00Z',locale:'fr',vapidPublicKey:key,
  subscription:{endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'p',auth:'a'}}});
 const ids=['11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];
 const sent=[],settled=[];
 let cleaned=0;
 const handler=friendChallengePushDispatcher({secret,configured:true,publicKey:key,now:()=>now,
  reserve:async limit=>{assert.equal(limit,20);return ids.map(reservationId=>({reservationId}))},
  // Second ticket: no longer authorized (read, revoked, quiet hours). Fourth: unknown provider.
  start:async claim=>claim.reservationId===ids[1]?null:
   claim.reservationId===ids[3]?{...ticket(ids[3]),subscription:{endpoint:'https://outside.example/x'}}:ticket(claim.reservationId),
  send:async(subscription,payload,ttl)=>{sent.push({payload,ttl});return payload.id===ids[2]?410:201},
  settle:async(claim,outcome)=>settled.push([claim.reservationId,outcome]),
  cleanup:async()=>{cleaned++}});
 const call=(headers={},url='https://job.example/')=>handler(new Request(url,{method:'POST',headers}));
 assert.equal((await handler(new Request('https://job.example/'))).status,405);
 assert.equal((await call()).status,401);
 assert.equal((await call({Authorization:'Bearer wrong'})).status,401);
 assert.equal(sent.length,0,'no call without the job secret');
 const response=await call({Authorization:'Bearer '+secret});
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{reserved:4,sent:1,skipped:1,expired:1,rejected:1,ambiguous:0,failed:0});
 assert.equal(sent.length,2,'only authorized tickets with a known provider are sent');
 assert.equal(sent[0].ttl,7*3600,'the message ends with the evening of the device');
 assert.deepEqual(settled.sort(),[[ids[0],'sent'],[ids[2],'expired'],[ids[3],'rejected']].sort());
 assert.equal((await call({Authorization:'Bearer '+secret},'https://job.example/?action=cleanup')).status,200);
 assert.equal(cleaned,1);
 assert.equal((await call({Authorization:'Bearer '+secret},'https://job.example/?action=test')).status,400);
 const off=friendChallengePushDispatcher({secret,configured:false,publicKey:key});
 assert.equal((await off(new Request('https://job.example/',{method:'POST',headers:{Authorization:'Bearer '+secret}}))).status,503);
});

test('wiring: a hidden switch in Mon espace, apart from the reminder; nothing deployed or scheduled',()=>{
 const html=read('../index.html'),screenSource=read('../src/ui/game-screen.js');
 assert.match(html,/<details id="socialPushSettings" hidden>/);
 assert.match(html,/id="socialPushFriendEnable" type="button" hidden/);
 assert.match(html,/id="socialPushFriendDisable" type="button" hidden/);
 assert.ok(html.indexOf('id="socialPushSettings"')>html.indexOf('id="dailyPushSettings"'));
 assert.match(screenSource,/createSocialPushClient\(\{win:window,getOwner:\(\)=>qaActive\?null:lumenUser\?\.id/);
 assert.match(screenSource,/dailyPushSettings\?\.accountOpened\(\);socialPushSettings\?\.accountOpened\(\);/);
 assert.match(screenSource,/searchParams\.get\('friends'\)==='challenges'/);
 assert.match(screenSource,/void markChallengeInboxSeen\(\)/);
 // The reminder's client, worker and sender are byte-for-byte what they were.
 const client=read('../src/ui/social-push.js');
 assert.ok(!client.includes('lumen_daily_push_v1')&&!client.includes('lumenDailyPushDeviceV1'));
 const migration=read('../supabase/migrations/20261212120000_friend_challenge_push_1035.sql');
 assert.match(migration,/values\('social_push',false\)/,'the switch ships closed');
 assert.ok(!/cron\.schedule|net\.http_post/.test(migration),'no scheduler, no sender call');
 assert.ok(!/push_preferences|push_daily_dispatches|daily_push_v1/.test(migration.replace(/--.*$/gm,'')),
  'the reminder’s tables and functions are not referenced');
 const sender=read('../supabase/functions/lumen-friend-challenge-push/index.ts');
 assert.match(sender,/NOT deployed and NOT scheduled/);
 for(const language of ['fr','en','es']){
  const words=read('../src/ui/locales/'+language+'/social.js');
  for(const name of ['title','friendCopy','friendEnable','friendDisable','friendOn','friendOff','friendOtherDevice','blocked','unsupported','working','error'])
   assert.ok(words.includes("'socialPush."+name+"'"),language+' '+name);
 }
});
