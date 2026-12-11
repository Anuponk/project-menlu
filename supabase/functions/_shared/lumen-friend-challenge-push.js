// #1035 lot 1: sender of the optional push « a friend sent you a challenge ».
// Not deployed and not scheduled by this lot. Every delivery rule (consent, quiet hours,
// read state, grouping, friendship) is decided by the database when it authorizes a
// reservation; this module only turns an authorized ticket into one provider call.
import {timingSafeEqual} from 'node:crypto';

const encode=new TextEncoder();
const BATCH_LIMIT=20;
const PARALLEL_SENDS=4;
const UUID=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const providers=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
const copy={
 fr:{title:'Nouveau défi ✦',one:name=>`${name} te lance un défi. Relève-le dans Lumen.`,
  many:(name,count)=>`${name} t’a envoyé ${count} nouveaux défis.`},
 en:{title:'New challenge ✦',one:name=>`${name} challenges you. Take it on in Lumen.`,
  many:(name,count)=>`${name} sent you ${count} new challenges.`},
 es:{title:'Nuevo desafío ✦',one:name=>`${name} te lanza un desafío. Acéptalo en Lumen.`,
  many:(name,count)=>`${name} te ha enviado ${count} nuevos desafíos.`}
};
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

// Pure: the message of an authorized ticket, or null when the ticket is not one this
// sender may deliver. One challenge opens that challenge; several open the inbox (the
// worker builds the address itself from `challengeId`, never from free text).
export function friendChallengePayload(ticket,now=Date.now()){
 const {reservationId,category,count,sender,challengeId,expiresAt,locale}=ticket??{};
 const expiry=typeof expiresAt==='number'?expiresAt:Date.parse(expiresAt);
 const name=typeof sender==='string'?sender.trim():'';
 if(category!=='friend_challenge'||typeof reservationId!=='string'||!UUID.test(reservationId)||
    !Number.isInteger(count)||count<1||count>99||!Object.hasOwn(copy,locale)||
    name.length<2||name.length>24||!Number.isFinite(expiry)||expiry<=now)return null;
 const single=count===1;
 if(single&&(typeof challengeId!=='string'||!UUID.test(challengeId)))return null;
 const words=copy[locale];
 return {type:'friend-challenge',id:reservationId,count,challengeId:single?challengeId:null,expiresAt:expiry,
  title:words.title,body:single?words.one(name):words.many(name,count)};
}

function approvedEndpoint(endpoint){
 try{
  const url=new URL(endpoint);
  return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&!url.hash&&providers.has(url.hostname);
 }catch{return false}
}
function accepts(header,secret){
 if(typeof secret!=='string'||secret.length<32)return false;
 const actual=encode.encode(header||''),expected=encode.encode('Bearer '+secret);
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
// The token of a well-formed Bearer header, or null. Nothing else is ever forwarded.
const BEARER=/^Bearer ([A-Za-z0-9_-]{32,128})$/;
const bearerOf=header=>BEARER.exec(header||'')?.[1]??null;

// `payload` turns an authorized ticket into a message; lot 2 reuses this dispatcher
// with its own (lumen-social-result-push.js).
// The caller is the scheduled job. Either the function holds the job token (`secret`),
// or it holds none and asks the database whether the token it received is the one of
// the vault (`authorized`, the mode in service: the token never leaves the database).
export function friendChallengePushDispatcher({secret,authorized,configured,publicKey,reserve,start,settle,cleanup,send,now=Date.now,
 payload:messageOf=friendChallengePayload}){
 const fixed=typeof secret==='string'&&secret.length>=32;
 return async request=>{
  if(request.method!=='POST')return reply(405,{status:'method_not_allowed'});
  if(!configured||(!fixed&&typeof authorized!=='function'))return reply(503,{status:'unavailable'});
  const header=request.headers.get('Authorization');
  let allowed=false;
  if(fixed)allowed=accepts(header,secret);
  else{
   const token=bearerOf(header);
   try{allowed=!!token&&await authorized(token)===true}catch{return reply(503,{status:'unavailable'})}
  }
  if(!allowed)return reply(401,{status:'unauthorized'});
  const params=new URL(request.url).searchParams;
  const cleanupOnly=params.get('action')==='cleanup';
  if(params.size&&(!cleanupOnly||params.size!==1))return reply(400,{status:'invalid_action'});
  const counts={reserved:0,sent:0,skipped:0,expired:0,rejected:0,ambiguous:0,failed:0};
  try{
   if(cleanupOnly){await cleanup();return reply(200,{status:'cleaned'})}
   const claims=await reserve(BATCH_LIMIT);
   counts.reserved=claims.length;
   const dispatch=async claim=>{
    let outcome='ambiguous';
    try{
     // Only a reservation that enters the sending state can make a provider call.
     const delivery=await start(claim);
     if(!delivery){counts.skipped++;return}
     const payload=messageOf(delivery,now());
     if(!payload||delivery.reservationId!==claim.reservationId||delivery.vapidPublicKey!==publicKey||
        !approvedEndpoint(delivery.subscription?.endpoint))outcome='rejected';
     else{
      // The provider drops the message itself once the evening (or the day) is over.
      const ttl=Math.floor((payload.expiresAt-now())/1000);
      const status=await send(delivery.subscription,payload,Math.min(12*3600,ttl));
      outcome=status===404||status===410?'expired':status>=200&&status<300?'sent':'ambiguous';
     }
    }catch{}
    try{await settle(claim,outcome);counts[outcome]++}catch{counts.failed++}
   };
   for(let i=0;i<claims.length;i+=PARALLEL_SENDS)
    await Promise.all(claims.slice(i,i+PARALLEL_SENDS).map(dispatch));
   return reply(counts.failed?503:200,counts);
  }catch{
   return reply(503,{status:'batch_unavailable'});
  }
 };
}
