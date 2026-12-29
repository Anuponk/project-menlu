/* #1035: dedicated registration of the social push (a challenge received from a friend,
   a duel result, a Défi du jour result, a weekly recap). The daily reminder keeps its
   own worker, scope and subscription; nothing is shared. */
const STATE_CACHE='lumen-social-push-local-v1';
const STATE_URL=new URL('/src/ui/social-notifications/device-state',self.location.origin).href;
const UUID=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DAY=/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const CATEGORIES=['friend_challenge','duel_result','daily_result','weekly_recap','virtual_challenge'];
// Message type -> accord it needs, tag, and the address it opens. The address is built
// here from a checked identifier, never taken from the message. null: not deliverable.
const MESSAGES={
 // One challenge opens that challenge; several open the friends' challenges.
 'friend-challenge':{category:'friend_challenge',grouped:true,
  path:data=>data.count===1&&UUID.test(data.challengeId)?'/?challenge='+data.challengeId:'/?friends=challenges'},
 // One duel opens its result; several open « Mes défis ».
 'duel-result':{category:'duel_result',grouped:true,
  path:data=>data.count===1&&UUID.test(data.challengeId)?'/?myChallenges='+data.challengeId+'&duel=1':'/?myChallenges=all'},
 'daily-result':{category:'daily_result',path:data=>DAY.test(data.day)?'/?dailyResult='+data.day:null},
 'weekly-recap':{category:'weekly_recap',path:data=>DAY.test(data.monday)?'/?dailyWeek='+data.monday:null},
 // #1548: the training duel prepared for this player.
 'virtual-challenge':{category:'virtual_challenge',path:data=>UUID.test(data.duelId)?'/?duel='+data.duelId:null}
};
const PATH=/^\/\?((challenge|duel)=[a-f0-9-]{36}|friends=challenges|myChallenges=([a-f0-9-]{36}&duel=1|all)|daily(Result|Week)=20\d{2}-\d{2}-\d{2})$/;
const localState=()=>caches.open(STATE_CACHE);

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
// The page tells which categories are accepted on this device (an empty list: none).
self.addEventListener('message',event=>{
 if(event.data?.type!=='LUMEN_SOCIAL_PUSH_LOCAL'||!Array.isArray(event.data.categories)||!event.ports[0])return;
 event.waitUntil((async()=>{
  const cache=await localState();
  const accepted=event.data.categories.filter(category=>CATEGORIES.includes(category));
  if(accepted.length)await cache.put(STATE_URL,new Response(JSON.stringify(accepted)));
  else await cache.delete(STATE_URL);
  event.ports[0].postMessage(true);
 })());
});
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  const cache=await localState();
  const stored=await cache.match(STATE_URL);
  if(!stored)return;
  let accepted,data;
  try{accepted=await stored.json();data=event.data?.json()}catch{return}
  const message=Object.hasOwn(MESSAGES,data?.type)?MESSAGES[data.type]:null;
  if(!message||!Array.isArray(accepted)||!accepted.includes(message.category))return;
  const count=message.grouped?data.count:1;
  if(typeof data.id!=='string'||!UUID.test(data.id)||!Number.isInteger(count)||count<1||count>99||
     !Number.isFinite(data.expiresAt)||data.expiresAt<=Date.now()||
     typeof data.title!=='string'||typeof data.body!=='string'||!data.title||!data.body||
     data.title.length>80||data.body.length>200)return;
  const path=message.path({...data,count,challengeId:typeof data.challengeId==='string'?data.challengeId:'',
   day:typeof data.day==='string'?data.day:'',monday:typeof data.monday==='string'?data.monday:'',duelId:typeof data.duelId==='string'?data.duelId:''});
  if(!path||!PATH.test(path))return;
  await self.registration.showNotification(data.title,{
   body:data.body,icon:'/icon.svg',badge:'/src/ui/notification-badge.png',tag:'lumen-'+data.type+'-'+data.id,
   data:{path}
  });
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const path=event.notification.data?.path;
 if(typeof path!=='string'||!PATH.test(path))return;
 event.waitUntil(self.clients.openWindow(new URL(path,self.location.origin).href));
});
