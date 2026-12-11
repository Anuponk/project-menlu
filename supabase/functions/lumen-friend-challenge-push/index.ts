// #1035 lot 1: sender of « a friend sent you a challenge ». Called by the scheduled job
// `lumen-social-push-dispatch`, only when a message is due. The database decides who is
// served: the public switch `social_push` (an owner decision), or the private capability
// `social_push_preview` of a named test account.
// Deploy with --no-verify-jwt. The job has its own Bearer token and no user API. The
// token lives in the database vault: this function holds no copy and asks the database
// whether the one it received matches (`LUMEN_SOCIAL_PUSH_JOB_TOKEN` is an optional
// override, unset in service).
// The Web Push keys are the ones of the daily reminder (same push_configuration row).
import webpush from 'npm:web-push@3.6.7';
import {friendChallengePushDispatcher} from '../_shared/lumen-friend-challenge-push.js';

const endpoint=Deno.env.get('SUPABASE_URL');
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const secret=Deno.env.get('LUMEN_SOCIAL_PUSH_JOB_TOKEN');
const subject=Deno.env.get('LUMEN_DAILY_PUSH_VAPID_SUBJECT')??'';
const publicKey=Deno.env.get('LUMEN_DAILY_PUSH_VAPID_PUBLIC_KEY')??'';
const privateKey=Deno.env.get('LUMEN_DAILY_PUSH_VAPID_PRIVATE_KEY')??'';
let validKeys=false;
try{webpush.setVapidDetails(subject,publicKey,privateKey);validKeys=true}catch{}

async function rpc(name:string,args:Record<string,unknown>={}){
 const response=await fetch(endpoint+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:serviceKey??'',Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
  body:JSON.stringify(args),signal:AbortSignal.timeout(5000)
 });
 if(!response.ok)throw new Error('social_push_rpc');
 return response.json();
}

type Reservation = {reservationId:string};
type Subscription = {endpoint:string;keys:{p256dh:string;auth:string}};

Deno.serve(friendChallengePushDispatcher({
 secret,publicKey,configured:!!(endpoint&&serviceKey&&validKeys),
 authorized:(token:string)=>rpc('lumen_social_push_job_v1',{p_token:token}),
 reserve:(limit:number)=>rpc('lumen_reserve_friend_challenge_push_v1',{p_limit:limit}),
 start:(claim:Reservation)=>rpc('lumen_authorize_friend_challenge_push_v1',{p_reservation_id:claim.reservationId}),
 settle:(claim:Reservation,outcome:string)=>rpc('lumen_finish_friend_challenge_push_v1',{p_reservation_id:claim.reservationId,p_outcome:outcome}),
 cleanup:()=>rpc('lumen_cleanup_friend_challenge_push_v1'),
 send:async(subscription:Subscription,payload:Record<string,unknown>,ttl:number)=>{
  try{
   const result=await webpush.sendNotification(subscription,JSON.stringify(payload),{TTL:ttl,timeout:4000});
   return result.statusCode;
  }catch(error){
   if(error&&typeof error==='object'&&'statusCode' in error&&typeof error.statusCode==='number')return error.statusCode;
   throw new Error('social_push_provider_unavailable');
  }
 }
}));
