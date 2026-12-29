// #1035: the optional pushes of the friends' notifications — a challenge received from a
// friend (lot 1), a duel result, a Défi du jour result, a weekly recap (lot 2). Synthetic
// browser APIs and a synthetic transport: no real subscription, no provider call.
import {gameScreenSource} from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createSocialPushClient,setupSocialPushSettings,createInboxSeenMarker} from '../src/ui/social-push.js';
import {friendChallengePayload,friendChallengePushDispatcher} from '../supabase/functions/_shared/lumen-friend-challenge-push.js';
import {socialResultPayload,socialResultPushDispatcher} from '../supabase/functions/_shared/lumen-social-result-push.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const scope='https://lumen.example/src/ui/social-notifications/';
const key=Buffer.alloc(65,4).toString('base64url');
const DEVICE='00000000-0000-4000-8000-000000000001';
const ALL=['friend_challenge','duel_result','daily_result','weekly_recap'];
function fixture({permission='default',grant='granted',available=true,supported=true,consented=false,offered=ALL,registered:known=false}={}){
 const data=new Map(),calls=[],names=[],local=[],owner={id:'account-a'},clock={zone:'Europe/Paris',now:Date.now()};
 let registered=false,sub=null,prompts=0,permissionState=permission;
 const categories=Object.fromEntries((consented===true?['friend_challenge']:consented||[]).map(category=>[category,true]));
 let deviceRegistered=known;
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
  if(args.p_action==='disable'){delete categories[args.p_category];if(!Object.keys(categories).length)deviceRegistered=false}
  return {data:{version:1,available,offered,categories:{...categories},quietHours:{from:21,until:9},
   vapidPublicKey:available?key:null,deviceRegistered}};
 };
 const client=createSocialPushClient({win,getOwner:()=>owner.id,locale:()=>'fr',timeZone:()=>clock.zone,now:()=>clock.now,
  storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},rpc});
 return {client,rpc,calls,names,local,owner,clock,data,categories,prompts:()=>prompts,subscribed:()=>!!sub,
  setPermission:value=>{permissionState=value},loseSubscription(){sub=null},loseDevice(){deviceRegistered=false}};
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
 await mark(['weekly_recap']);await push(one);assert.equal(events.length,0,'the accord of another category shows nothing');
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

test('the sender makes one provider call per authorized ticket and reports honestly',async()=>{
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

test('wiring: a hidden switch in Mon espace, apart from the reminder; lot 1 schedules nothing',()=>{
 const html=read('../index.html'),screenSource=gameScreenSource();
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
 assert.match(sender,/authorized:\(token:string\)=>rpc\('lumen_social_push_job_v1',\{p_token:token\}\)/);
 for(const language of ['fr','en','es']){
  const words=read('../src/ui/locales/'+language+'/social.js');
  for(const name of ['title','friendCopy','friendEnable','friendDisable','friendOn','friendOff','friendOtherDevice','blocked','unsupported','working','error'])
   assert.ok(words.includes("'socialPush."+name+"'"),language+' '+name);
 }
});

// ---- Lot 2: duel result, Défi du jour result, weekly recap ----

test('settings: four switches, each on its own; a server that only knows lot 1 shows one',async()=>{
 const old=fixture({offered:['friend_challenge']}),o=screen(old);
 o.settings.accountOpened();await tick();
 assert.equal(o.el('socialPushFriend').hidden,false);
 for(const name of ['Duel','Daily','Weekly']){
  assert.equal(o.el('socialPush'+name).hidden,true,name+' is not offered by an older server');
  assert.equal(o.el('socialPush'+name+'Enable').hidden,true);
 }
 const f=fixture(),{settings,el}=screen(f);
 settings.accountOpened();await tick();
 for(const name of ['Friend','Duel','Daily','Weekly']){
  assert.equal(el('socialPush'+name).hidden,false);
  assert.equal(el('socialPush'+name+'Enable').hidden,false);
  assert.equal(el('socialPush'+name+'Disable').hidden,true,'off by default');
 }
 assert.equal(el('socialPushDuelStatus').textContent,'socialPush.friendOff');
 assert.equal(f.prompts(),0,'showing the switches asks nothing');
 await el('socialPushDailyEnable').onclick();
 assert.equal(f.calls.at(-2).p_action,'enable');
 assert.equal(f.calls.at(-2).p_category,'daily_result');
 assert.equal(f.calls.at(-2).p_confirm,true);
 assert.deepEqual(f.categories,{daily_result:true},'one accord, one category');
 assert.equal(el('socialPushDailyStatus').textContent,'socialPush.dailyOn');
 assert.equal(el('socialPushDailyDisable').hidden,false);
 for(const name of ['Friend','Duel','Weekly']){
  assert.equal(el('socialPush'+name+'Disable').hidden,true,name+' stays off');
  assert.equal(el('socialPush'+name+'Enable').hidden,false);
 }
 assert.deepEqual(f.local.at(-1),['daily_result']);
 await el('socialPushWeeklyEnable').onclick();
 assert.equal(el('socialPushWeeklyStatus').textContent,'socialPush.weeklyOn');
 assert.deepEqual(f.local.at(-1),['daily_result','weekly_recap']);
 await el('socialPushDuelEnable').onclick();
 assert.equal(el('socialPushDuelStatus').textContent,'socialPush.duelOn');
 // Ending one accord leaves the others and this device's subscription.
 await el('socialPushDailyDisable').onclick();
 assert.deepEqual(f.categories,{weekly_recap:true,duel_result:true});
 assert.equal(f.subscribed(),true);
 assert.deepEqual(f.local.at(-1),['duel_result','weekly_recap']);
 assert.equal(el('socialPushDailyStatus').textContent,'socialPush.friendOff');
 assert.equal(el('socialPushWeeklyStatus').textContent,'socialPush.weeklyOn');
 await el('socialPushWeeklyDisable').onclick();
 await el('socialPushDuelDisable').onclick();
 assert.deepEqual(f.categories,{});
 assert.equal(f.subscribed(),false,'no accord left: no subscription kept');
 assert.deepEqual(f.local.at(-1),[]);
 assert.ok(f.names.every(name=>name==='lumen_social_push_v1'),'the daily reminder is never called');
});

test('a category accepted from another device is delivered on a registered device, told once',async()=>{
 const f=fixture();
 await f.client.enable(await f.client.read(),'duel_result');
 assert.deepEqual(f.local,[['duel_result']]);
 await f.client.read({fresh:true});await tick();
 assert.equal(f.local.length,1,'nothing changed: the worker is not told again');
 // The weekly recap is accepted elsewhere on the same account.
 f.categories.weekly_recap=true;
 const state=await f.client.read({fresh:true});await tick();
 assert.deepEqual(state.categories,{duel_result:true,weekly_recap:true});
 assert.deepEqual(f.local.at(-1),['duel_result','weekly_recap']);
 await f.client.read({fresh:true});await tick();
 assert.equal(f.local.length,2);
 // A device that never registered here is told nothing.
 const other=fixture({consented:['weekly_recap'],permission:'granted'});
 await other.client.read();await tick();
 assert.deepEqual(other.local,[]);
});

test('the worker: each result message needs its own accord and opens its own screen',async()=>{
 const handlers={},events=[],entries=new Map();
 const context={
  self:{location:{origin:'https://lumen.example'},addEventListener:(name,cb)=>{handlers[name]=cb},
   registration:{showNotification:(...args)=>events.push(args)},clients:{openWindow:url=>events.push(url)}},
  caches:{open:async()=>({put:(k,v)=>entries.set(k,v),match:k=>entries.get(k)?.clone(),delete:k=>entries.delete(k)})},
  URL,Response,Date,JSON,Number,Array,Object
 };
 vm.createContext(context);
 vm.runInContext(read('../src/ui/social-push-worker.js'),context);
 const send=async(name,event)=>{let task;handlers[name]({...event,waitUntil:p=>{task=p}});await task};
 const push=data=>send('push',{data:{json:()=>data}});
 const mark=categories=>send('message',{data:{type:'LUMEN_SOCIAL_PUSH_LOCAL',categories},ports:[{postMessage(){}}]});
 const click=async()=>{await send('notificationclick',{notification:{close(){},data:events.at(-1)[1].data}});return events.pop()};
 const id='11111111-1111-4111-8111-111111111111',challenge='22222222-2222-4222-8222-222222222222';
 const base={id,expiresAt:Date.now()+100_000,title:'Titre',body:'Texte',url:'https://outside.example/',path:'/?admin=1'};
 const duel={...base,type:'duel-result',count:1,challengeId:challenge};
 const daily={...base,type:'daily-result',day:'2026-12-14'};
 const weekly={...base,type:'weekly-recap',monday:'2026-12-14'};
 await mark(['friend_challenge']);
 for(const message of [duel,daily,weekly])await push(message);
 assert.equal(events.length,0,'the accord for friends’ challenges shows no result');
 await mark(['duel_result']);
 await push(daily);await push(weekly);
 assert.equal(events.length,0,'one accord, one category');
 await push(duel);
 assert.equal(events[0][1].tag,'lumen-duel-result-'+id);
 assert.equal(events[0][1].data.path,'/?myChallenges='+challenge+'&duel=1');
 assert.equal(await click(),'https://lumen.example/?myChallenges='+challenge+'&duel=1','one duel opens its result');
 events.length=0;
 await push({...duel,count:3,challengeId:null});
 assert.equal(events[0][1].data.path,'/?myChallenges=all');
 assert.equal(await click(),'https://lumen.example/?myChallenges=all','several duels open « Mes défis »');
 events.length=0;
 for(const bad of [{...duel,count:0},{...duel,count:100},{...duel,expiresAt:Date.now()-1},{...duel,id:'x'},{...duel,title:'t'.repeat(81)}])await push(bad);
 assert.equal(events.length,0);
 // A single duel without a valid identifier falls back to the list, never to a free address.
 await push({...duel,challengeId:'../../x'});
 assert.equal(events[0][1].data.path,'/?myChallenges=all');
 events.length=0;
 await mark(['daily_result','weekly_recap']);
 await push(duel);assert.equal(events.length,0);
 await push(daily);
 assert.equal(events[0][1].tag,'lumen-daily-result-'+id);
 assert.equal(await click(),'https://lumen.example/?dailyResult=2026-12-14','the final ranking of that day');
 events.length=0;
 await push(weekly);
 assert.equal(await click(),'https://lumen.example/?dailyWeek=2026-12-14','the week that closed');
 events.length=0;
 for(const bad of [{...daily,day:'2026-13-01'},{...daily,day:'1&admin=1'},{...daily,day:undefined},{...weekly,monday:'next'},{...weekly,monday:null}])await push(bad);
 assert.equal(events.length,0,'a result without a valid date is dropped');
 await mark([]);
 for(const message of [duel,daily,weekly])await push(message);
 assert.equal(events.length,0,'revoked on this device: nothing shown');
});

test('result messages of an authorized ticket, in three languages; anything else is refused',()=>{
 const now=Date.parse('2026-12-15T12:00:00Z'),expiresAt='2026-12-15T20:00:00Z';
 const reservationId='11111111-1111-4111-8111-111111111111',challengeId='22222222-2222-4222-8222-222222222222';
 const duel={reservationId,category:'duel_result',count:1,detail:{challengeId,opponent:'Alex'},expiresAt,locale:'fr'};
 assert.deepEqual(socialResultPayload(duel,now),{type:'duel-result',id:reservationId,expiresAt:Date.parse(expiresAt),count:1,
  challengeId,title:'Résultat du duel ✦',body:'Alex a joué ton défi. Découvre le résultat.'});
 assert.equal(socialResultPayload({...duel,locale:'en'},now).body,'Alex played your challenge. See the result.');
 assert.equal(socialResultPayload({...duel,locale:'es'},now).body,'Alex ha jugado tu desafío. Descubre el resultado.');
 const many=socialResultPayload({...duel,count:3,detail:null},now);
 assert.equal(many.body,'3 duels sont terminés. Découvre les résultats.');
 assert.equal(many.challengeId,null);
 assert.equal(socialResultPayload({...duel,count:2,detail:null,locale:'en'},now).body,'2 duels are over. See the results.');
 assert.equal(socialResultPayload({...duel,count:2,detail:null,locale:'es'},now).body,'2 duelos han terminado. Descubre los resultados.');

 const daily={reservationId,category:'daily_result',count:1,detail:{day:'2026-12-14',rank:3,total:42},expiresAt,locale:'fr'};
 assert.deepEqual(socialResultPayload(daily,now),{type:'daily-result',id:reservationId,expiresAt:Date.parse(expiresAt),
  day:'2026-12-14',title:'Classement du Défi du jour ✦',body:'Le classement est définitif : tu es n° 3 sur 42.'});
 assert.equal(socialResultPayload({...daily,locale:'en'},now).body,'The ranking is final: you are #3 of 42.');
 assert.equal(socialResultPayload({...daily,locale:'es'},now).body,'La clasificación es definitiva: eres el n.º 3 de 42.');
 assert.equal(socialResultPayload({...daily,locale:'es'},now).title,'Clasificación del Reto del día ✦');
 // Outside the public ranking: no rank is invented.
 for(const detail of [{day:'2026-12-14',rank:null,total:0},{day:'2026-12-14',rank:5,total:3},{day:'2026-12-14',rank:'1',total:9}])
  assert.equal(socialResultPayload({...daily,detail},now).body,'Le classement est définitif. Découvre ton résultat.');
 assert.notEqual(socialResultPayload(daily,now).title,'Défi du jour','not the wording of the daily reminder');

 const weekly={reservationId,category:'weekly_recap',count:1,detail:{monday:'2026-12-14',rank:2,total:10},expiresAt,locale:'fr'};
 assert.deepEqual(socialResultPayload(weekly,now),{type:'weekly-recap',id:reservationId,expiresAt:Date.parse(expiresAt),
  monday:'2026-12-14',title:'Bilan de la semaine ✦',body:'La semaine est terminée : tu es n° 2 sur 10.'});
 assert.equal(socialResultPayload({...weekly,locale:'en'},now).body,'The week is over: you are #2 of 10.');
 assert.equal(socialResultPayload({...weekly,locale:'es'},now).body,'La semana ha terminado: eres el n.º 2 de 10.');
 assert.equal(socialResultPayload({...weekly,detail:{monday:'2026-12-14',rank:null,total:null}},now).body,
  'La semaine est terminée. Découvre le podium.');

 for(const bad of [{...duel,category:'friend_challenge'},{...duel,category:'daily_reminder'},{...duel,count:0},{...duel,locale:'de'},
  {...duel,detail:{challengeId,opponent:''}},{...duel,detail:{challengeId:'x',opponent:'Alex'}},{...duel,detail:null},
  {...duel,expiresAt:'2026-12-15T11:59:00Z'},{...duel,reservationId:'x'},
  {...daily,count:2},{...daily,detail:{day:'14/12/2026'}},{...daily,detail:null},
  {...weekly,detail:{monday:'2026-12-15'}},{...weekly,count:2},{...weekly,detail:{}},null])
  assert.equal(socialResultPayload(bad,now),null,JSON.stringify(bad));
 // The lot 1 wording never delivers a result ticket, and conversely.
 assert.equal(friendChallengePayload(duel,now),null);
});

test('the result sender reuses the job contract of lot 1',async()=>{
 const secret='s'.repeat(40),now=Date.parse('2026-12-15T12:00:00Z');
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:'p',auth:'a'}};
 const tickets={
  '11111111-1111-4111-8111-111111111111':{category:'duel_result',count:1,detail:{challengeId:'22222222-2222-4222-8222-222222222222',opponent:'Alex'}},
  '33333333-3333-4333-8333-333333333333':{category:'daily_result',count:1,detail:{day:'2026-12-14',rank:3,total:42}},
  '44444444-4444-4444-8444-444444444444':{category:'weekly_recap',count:1,detail:{monday:'2026-12-14',rank:null,total:null}},
  // A ticket of lot 1 is not this sender's to deliver.
  '55555555-5555-4555-8555-555555555555':{category:'friend_challenge',count:1,sender:'Alex',challengeId:'22222222-2222-4222-8222-222222222222'}
 };
 const sent=[],settled=[];
 const handler=socialResultPushDispatcher({secret,configured:true,publicKey:key,now:()=>now,
  reserve:async()=>[...Object.keys(tickets),'66666666-6666-4666-8666-666666666666'].map(reservationId=>({reservationId})),
  // The last reservation is no longer authorized (read in Lumen, revoked, quiet hours).
  start:async claim=>tickets[claim.reservationId]?{...tickets[claim.reservationId],reservationId:claim.reservationId,
   expiresAt:'2026-12-15T20:00:00Z',locale:'fr',vapidPublicKey:key,subscription}:null,
  send:async(target,payload,ttl)=>{sent.push({payload,ttl});return 201},
  settle:async(claim,outcome)=>settled.push([claim.reservationId,outcome]),cleanup:async()=>{}});
 const call=(headers={})=>handler(new Request('https://job.example/',{method:'POST',headers}));
 assert.equal((await call()).status,401);
 assert.equal(sent.length,0,'no call without the job secret');
 const response=await call({Authorization:'Bearer '+secret});
 assert.deepEqual(await response.json(),{reserved:5,sent:3,skipped:1,expired:0,rejected:1,ambiguous:0,failed:0});
 assert.deepEqual(sent.map(s=>s.payload.type).sort(),['daily-result','duel-result','weekly-recap']);
 assert.ok(sent.every(s=>s.ttl===8*3600),'the message ends with the evening of the device');
 assert.ok(sent.every(s=>!('url' in s.payload)&&!('path' in s.payload)),'no address travels in a message');
});

test('wiring of lot 2: three more hidden switches, existing screens as targets; lot 2 schedules nothing',()=>{
 const html=read('../index.html'),screenSource=gameScreenSource();
 for(const name of ['Duel','Daily','Weekly']){
  assert.match(html,new RegExp('<div id="socialPush'+name+'" hidden>'));
  assert.match(html,new RegExp('id="socialPush'+name+'Status" role="status"'));
  assert.match(html,new RegExp('id="socialPush'+name+'Enable" type="button" hidden'));
  assert.match(html,new RegExp('id="socialPush'+name+'Disable" type="button" hidden'));
 }
 assert.ok(html.indexOf('id="socialPushWeekly"')<html.indexOf('id="forceAppUpdate"'),'inside the friends’ notifications block');
 // Targets: the duel result of #896, the day and the week of Défis (#1151).
 assert.match(screenSource,/openMyChallenges\(focus,\{duel:new URL\(location\.href\)\.searchParams\.get\('duel'\)==='1'\}\)/);
 assert.match(screenSource,/searchParams\.get\('dailyResult'\),week=url\.searchParams\.get\('dailyWeek'\)/);
 assert.match(screenSource,/if\(v2Shell\.active\(\)\)openChallengesAt\(target,\{weekly:!day\}\)/);
 const migration=read('../supabase/migrations/20261212140000_social_push_results_1035.sql'),code=migration.replace(/--.*$/gm,'');
 assert.ok(!/cron\.schedule|net\.http_post/.test(code),'no scheduler, no sender call');
 assert.ok(!/push_preferences|push_daily_dispatches|push_devices\b|daily_push_v1/.test(code.replace(/push_social_devices/g,'')),
  'the reminder’s tables and functions are not referenced');
 assert.ok(!/update\s+lumen_commands\.feature_flags|insert\s+into\s+lumen_commands\.feature_flags/.test(code),'the switch is not touched: it stays closed');
 assert.match(code,/lumen_privacy\.install_guards\(\)/);
 assert.match(code,/'push_social_result_dispatches','user_id'/,'erasure and export cover the new table');
 // The read states are the existing ones.
 for(const state of ['pp.sender_read_at is null','seen.day<s.day','seen.closure_monday<w.monday'])assert.ok(code.includes(state),state);
 const sender=read('../supabase/functions/lumen-social-result-push/index.ts');
 assert.match(sender,/authorized:\(token:string\)=>rpc\('lumen_social_push_job_v1',\{p_token:token\}\)/);
 assert.ok(!sender.includes('friend_challenge_push_v1'));
 for(const language of ['fr','en','es']){
  const words=read('../src/ui/locales/'+language+'/social.js');
  for(const name of ['duelCopy','duelDisable','duelOn','dailyCopy','dailyDisable','dailyOn','weeklyCopy','weeklyDisable','weeklyOn'])
   assert.ok(words.includes("'socialPush."+name+"'"),language+' '+name);
 }
 assert.ok(!/Desafío del día/i.test(read('../src/ui/locales/es/social.js')+read('../supabase/functions/_shared/lumen-social-result-push.js')));
});

// Private commissioning (#1035): the job token lives in the database vault only.
test('in service the senders hold no job token: the database says whether the one received matches',async()=>{
 const token='0123456789abcdef'.repeat(4),asked=[];
 let down=false,reserved=0;
 const options={configured:true,publicKey:key,
  authorized:async value=>{asked.push(value);if(down)throw new Error('rpc');return value===token},
  reserve:async()=>{reserved++;return []},start:async()=>null,settle:async()=>{},cleanup:async()=>{},send:async()=>201};
 for(const dispatcher of [friendChallengePushDispatcher,socialResultPushDispatcher]){
  asked.length=0;reserved=0;down=false;
  const handler=dispatcher(options);
  const call=(headers={})=>handler(new Request('https://job.example/',{method:'POST',headers}));
  // Malformed or missing: refused here, the database is not even asked.
  for(const header of [undefined,'Bearer short','Basic '+token,'Bearer '+token+' x','Bearer '+token+'!','bearer '+token])
   assert.equal((await call(header===undefined?{}:{Authorization:header})).status,401,String(header));
  assert.deepEqual(asked,[],'only a well-formed token is submitted');
  assert.equal((await call({Authorization:'Bearer '+'f'.repeat(64)})).status,401);
  assert.equal(reserved,0,'nothing is reserved for a token the vault does not know');
  const response=await call({Authorization:'Bearer '+token});
  assert.equal(response.status,200);
  assert.deepEqual(asked,['f'.repeat(64),token]);
  assert.equal(reserved,1);
  // The database cannot answer: unavailable, never accepted.
  down=true;
  assert.equal((await call({Authorization:'Bearer '+token})).status,503);
  assert.equal(reserved,1);
 }
 // Neither a held token nor a verifier: the function refuses to run.
 const bare=friendChallengePushDispatcher({configured:true,publicKey:key});
 assert.equal((await bare(new Request('https://job.example/',{method:'POST',headers:{Authorization:'Bearer '+token}}))).status,503);
 // A verifier that answers anything but `true` accepts nobody.
 const loose=friendChallengePushDispatcher({...options,authorized:async()=>'yes'});
 assert.equal((await loose(new Request('https://job.example/',{method:'POST',headers:{Authorization:'Bearer '+token}}))).status,401);
});

test('wiring of the private commissioning: switch untouched, capability granted to nobody, one job that calls only when due',()=>{
 const migration=read('../supabase/migrations/20261212150000_social_push_private_1035.sql'),code=migration.replace(/--.*$/gm,'');
 assert.ok(!/update\s+lumen_commands\.feature_flags|insert\s+into\s+lumen_commands\.feature_flags/.test(code),'the public switch is not touched');
 assert.ok(!/insert\s+into\s+lumen\.internal_capabilities/.test(code),'the private capability is granted to nobody');
 assert.ok(!/create\s+table|alter\s+table/.test(code),'functions only');
 assert.ok(!/push_preferences|push_daily_dispatches|push_devices\b|daily_push_v1|lumen_daily_push_job_token/.test(code.replace(/push_social_devices/g,'')),
  'the reminder’s tables, functions and token are not referenced');
 assert.match(code,/c\.capability='social_push_preview'\s+and \(c\.expires_at is null or c\.expires_at>statement_timestamp\(\)\)/);
 // The job reads its token and calls a sender only after finding work.
 const job=code.slice(code.indexOf('function lumen_commands.run_social_push_job'),code.indexOf('function lumen_commands.social_push_job_authorized'));
 assert.ok(job.indexOf('if cardinality(v_due)=0 then return 0; end if;')<job.indexOf('vault.decrypted_secrets')
  &&job.indexOf('vault.decrypted_secrets')<job.indexOf('net.http_post'),'nothing due: no token read, no call');
 assert.equal((code.match(/cron\.schedule\(/g)||[]).length,2);
 assert.match(code,/cron\.schedule\('lumen-social-push-dispatch','2-59\/5 \* \* \* \*'/);
 // The token is drawn in the database and never written in the repository.
 assert.match(code,/vault\.create_secret\(\s*replace\(gen_random_uuid\(\)::text\|\|gen_random_uuid\(\)::text,'-',''\)/);
 assert.match(code,/grant execute on function public\.lumen_social_push_job_v1\(text\) to service_role;/);
});

// #1544: the application reinstalled, or its permission withdrawn then given back.
const enables=f=>f.calls.filter(c=>c.p_action==='enable').length;
const settled=async()=>{for(let i=0;i<20;i++)await new Promise(resolve=>setTimeout(resolve,0))};
test('#1544 a phone enrolled earlier is registered again once, without a permission request',async()=>{
 for(const lose of ['loseSubscription','loseDevice']){
  const f=fixture(),{settings}=screen(f);
  settings.accountOpened();await settled();
  await settings.toggle('friend_challenge',true);
  assert.equal(enables(f),1);const prompts=f.prompts();
  f[lose]();
  await f.client.read({fresh:true});
  settings.accountOpened();await settled();
  assert.equal(enables(f),2,lose);
  assert.equal(f.subscribed(),true);assert.equal(f.prompts(),prompts);
  assert.equal(f.calls.filter(c=>c.p_action==='enable').at(-1).p_device_id,DEVICE,'same device, no duplicate');
  f[lose]();await f.client.read({fresh:true});
  settings.accountOpened();await settled();
  assert.equal(enables(f),2,'once per visit: no loop');
 }
});
test('#1544 nothing is registered again without permission, without accord, or on a phone never enrolled',async()=>{
 const refused=fixture(),a=screen(refused).settings;
 a.accountOpened();await settled();await a.toggle('friend_challenge',true);
 refused.loseSubscription();refused.setPermission('denied');
 a.accountOpened();a.refreshDevice();await settled();
 assert.equal(enables(refused),1);
 const ended=fixture(),b=screen(ended).settings;
 b.accountOpened();await settled();await b.toggle('friend_challenge',true);await b.toggle('friend_challenge',false);
 ended.categories.friend_challenge=true; // accepted again, from another phone
 await ended.client.read({fresh:true});b.accountOpened();b.refreshDevice();await settled();
 assert.equal(enables(ended),1,'ended here: this phone waits for its own tap');
 const other=fixture({permission:'granted',consented:true}),c=screen(other).settings;
 c.accountOpened();c.refreshDevice();await settled();
 assert.equal(enables(other),0,'an accord given elsewhere never enrols this phone');
});

// #1548: invitations of the virtual companions to an absent player.
const DUEL='33333333-3333-4333-8333-333333333333';
test('#1548 the invitation says it is virtual, names the time, and opens its own duel only',()=>{
 const now=Date.parse('2026-12-29T12:00:00Z'),ticket={reservationId:DEVICE,category:'virtual_challenge',count:1,locale:'fr',expiresAt:'2026-12-29T14:00:00Z',
  detail:{duelId:DUEL,companion:'LunaBleue',seconds:92}};
 assert.deepEqual(socialResultPayload(ticket,now),{type:'virtual-challenge',id:DEVICE,expiresAt:Date.parse(ticket.expiresAt),duelId:DUEL,
  title:'Défi virtuel de LunaBleue ✦',body:'Peux-tu battre son temps de 1 min 32 s ? Une grille que tu connais t’attend.'});
 assert.match(socialResultPayload({...ticket,locale:'en',detail:{...ticket.detail,seconds:45}},now).title,/^Virtual challenge/);
 assert.match(socialResultPayload({...ticket,locale:'es',detail:{...ticket.detail,seconds:120}},now).body,/de 2 min\?/);
 for(const bad of [{count:2},{detail:{}},{detail:{...ticket.detail,duelId:'x'}},{detail:{...ticket.detail,seconds:0}},{detail:{...ticket.detail,companion:''}},{expiresAt:'2026-12-29T11:00:00Z'}])
  assert.equal(socialResultPayload({...ticket,...bad},now),null);
});
test('#1548 the worker shows it only with its own accord and builds the address itself',async()=>{
 const handlers={},shown=[],store=new Map(),opened=[];
 const self={location:{origin:'https://lumen.example'},addEventListener:(name,fn)=>{handlers[name]=fn},skipWaiting(){},
  registration:{showNotification:async(title,options)=>shown.push([title,options])},clients:{openWindow:async url=>opened.push(url)}};
 const cache={match:async key=>store.get(key),put:async(key,value)=>store.set(key,value),delete:async key=>store.delete(key)};
 vm.runInNewContext(read('../src/ui/social-push-worker.js'),{self,URL,Response:class{constructor(b){this.b=b}async json(){return JSON.parse(this.b)}},caches:{open:async()=>cache},Date,Number,Object,Array,JSON});
 const run=async(name,event)=>{let done;handlers[name]({...event,waitUntil:p=>{done=p}});await done};
 const accept=categories=>run('message',{data:{type:'LUMEN_SOCIAL_PUSH_LOCAL',categories},ports:[{postMessage(){}}]});
 const push=data=>run('push',{data:{json:()=>data}});
 const message={type:'virtual-challenge',id:DEVICE,expiresAt:Date.now()+60_000,duelId:DUEL,title:'Défi virtuel de Capella ✦',body:'…'};
 await accept(['friend_challenge']);await push(message);assert.equal(shown.length,0,'friends’ challenges never open the companions’');
 await accept(['virtual_challenge']);await push(message);
 assert.equal(shown[0][1].data.path,'/?duel='+DUEL);
 for(const duelId of ['x','../admin',null])await push({...message,duelId});
 assert.equal(shown.length,1);
 await run('notificationclick',{notification:{close(){},data:shown[0][1].data}});
 assert.deepEqual(opened,['https://lumen.example/?duel='+DUEL]);
});
test('#1548 the return is said only by a phone that accepted, twice an hour at most, or for the opened duel',async()=>{
 const calls=[],data=new Map(),clock={now:1e9};
 const client=createSocialPushClient({win:{navigator:{},location:{origin:'https://lumen.example'},setTimeout,clearTimeout},getOwner:()=>'account-a',locale:()=>'fr',now:()=>clock.now,
  storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},rpc:async(name,args)=>{calls.push([name,args]);return {data:true}}});
 assert.equal(await client.cameBack(),false);
 const device=(owner,categories)=>data.set('lumenSocialPushDeviceV1',JSON.stringify({owner,id:DEVICE,categories}));
 device('account-a',['friend_challenge']);assert.equal(await client.cameBack(),false);
 device('account-b',['virtual_challenge']);assert.equal(await client.cameBack(),false);
 assert.deepEqual(calls,[]);
 device('account-a',['virtual_challenge']);
 assert.equal(await client.cameBack(),true);await client.cameBack();assert.equal(calls.length,1);
 clock.now+=31*60_000;await client.cameBack();assert.equal(calls.length,2);
 assert.equal(await client.cameBack(DUEL),true);assert.deepEqual(calls.at(-1),['lumen_virtual_comeback_seen',{p_duel:DUEL}]);
});
test('#1548 its own switch: hidden until the service offers it, never implied by another accord',async()=>{
 const closed=fixture({consented:true,permission:'granted'}),a=screen(closed);
 a.settings.accountOpened();for(let i=0;i<10;i++)await new Promise(r=>setTimeout(r,0));
 assert.equal(a.settings.model().rows.find(r=>r.name==='Virtual').view,'hidden');
 const f=fixture({offered:[...ALL,'virtual_challenge']}),{settings}=screen(f);
 settings.accountOpened();for(let i=0;i<10;i++)await new Promise(r=>setTimeout(r,0));
 const row=()=>settings.model().rows.find(r=>r.category==='virtual_challenge');
 assert.deepEqual([row().view,row().on],['off',false]);
 await settings.toggle('virtual_challenge',true);
 assert.deepEqual(f.categories,{virtual_challenge:true});
 await settings.toggle('virtual_challenge',false);
 assert.deepEqual(f.categories,{});
});

