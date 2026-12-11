/* #1035: dedicated registration of the social push (a challenge received from a friend).
   The daily reminder keeps its own worker, scope and subscription; nothing is shared. */
const STATE_CACHE='lumen-social-push-local-v1';
const STATE_URL=new URL('/src/ui/social-notifications/device-state',self.location.origin).href;
const UUID=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const CATEGORIES=['friend_challenge'];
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
  if(data?.type!=='friend-challenge'||!Array.isArray(accepted)||!accepted.includes('friend_challenge'))return;
  if(typeof data.id!=='string'||!UUID.test(data.id)||!Number.isInteger(data.count)||data.count<1||data.count>99||
     !Number.isFinite(data.expiresAt)||data.expiresAt<=Date.now()||
     typeof data.title!=='string'||typeof data.body!=='string'||!data.title||!data.body||
     data.title.length>80||data.body.length>200)return;
  // One challenge opens that challenge; several open the friends' challenges. The
  // address is built here from a checked identifier, never taken from the message.
  const single=data.count===1&&typeof data.challengeId==='string'&&UUID.test(data.challengeId);
  await self.registration.showNotification(data.title,{
   body:data.body,icon:'/icon.svg',badge:'/src/ui/notification-badge.png',tag:'lumen-friend-challenge-'+data.id,
   data:{path:single?'/?challenge='+data.challengeId:'/?friends=challenges'}
  });
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const path=event.notification.data?.path;
 if(typeof path!=='string'||!/^\/\?(challenge=[a-f0-9-]{36}|friends=challenges)$/.test(path))return;
 event.waitUntil(self.clients.openWindow(new URL(path,self.location.origin).href));
});
