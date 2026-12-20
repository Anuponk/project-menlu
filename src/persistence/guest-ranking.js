// #1294: a player without an account in the campaign rankings, under a temporary
// pseudonym the server assigns (Gardien-4821...). Kept apart from the account
// session: its own anonymous Supabase session (own storage key, never reads the
// URL), opened only while the server switch is on and only for a ranked attempt.
// Its cloud profile starts empty and only receives this guest's server-verified
// wins, which the ranking needs as evidence; the guest's game progress stays on
// this device and reaches an account through the #876 signup handoff. When an
// account signs in here, it claims the guest's performances with a one-time
// ticket, then this browser forgets the guest session.
import {initializeCloudProfile,loadVerifiedProfile} from './cloud-profile.js';
import {currentCatalogueOrigin} from '../campaign/catalogue-origin.js';

export const GUEST_AUTH_KEY='lumenGuestAuthV1';
export const GUEST_TICKET_KEY='lumenGuestMergeV1';
export const GUEST_VICTORIES_KEY='lumenGuestVictoriesV1';
const VICTORY_LIMIT=24,VICTORY_TRIES=20;
// The server keeps a ticket 30 days; a fresh one is asked well before.
export const GUEST_TICKET_REFRESH_MS=7*86400000;
const OPEN_CACHE_MS=10*60000,CLOSED_RETRY_MS=60000;
// Terminal merge answers: the ticket can never do anything more.
const SETTLED=new Set(['merged','same','unknown','claimed']);

export function guestShadowProfile(){
 return {solved:{},historyBackup:{},badges:{},stars:{},performances:{},noHint:{},
  daily:{dates:{},rewards:{}},challenges:{},xp:0,skyScore:0,skyHistoryVersion:4,shards:3,catalogueOrigin:currentCatalogueOrigin};
}

export function createGuestRanking({publicClient,createClient,storage,now=()=>Date.now()}={}){
 let client=null,owner=null,flight=null,openCache=null,generation=0,checked=null;
 const readTicket=()=>{try{const v=JSON.parse(storage.getItem(GUEST_TICKET_KEY)||'null');return v&&typeof v==='object'?v:null}catch{return null}};
 const writeTicket=value=>storage.setItem(GUEST_TICKET_KEY,JSON.stringify(value));
 const shadow=()=>client??=createClient();
 async function open(){
  if(openCache&&now()<openCache.until)return openCache.value;
  let value=false;
  try{const r=await publicClient?.rpc('lumen_guest_rankings_open');value=!r?.error&&r?.data===true}catch{}
  openCache={value,until:now()+(value?OPEN_CACHE_MS:CLOSED_RETRY_MS)};
  return value;
 }
 // A session already in this browser: reused, never created here.
 async function restore(){
  if(owner)return current();
  if(storage.getItem(GUEST_AUTH_KEY)===null)return null;
  const g=generation;
  try{
   const {data}=await shadow().auth.getSession();
   if(g!==generation)return null;
   const user=data?.session?.user;
   if(user?.id&&user.is_anonymous===true)owner=user.id;
  }catch{}
  return current();
 }
 async function establish(){
  const g=generation;
  if(!(await open())||g!==generation)return null;
  await restore();
  if(g!==generation)return null;
  // A stored guest may have been merged into an account elsewhere (the signup
  // confirmation opened in another browser): the server withdrew it for good, so it
  // is dropped and a new guest plays on. Checked once per session; a guest that
  // withdrew by itself (not merged) keeps its choice.
  if(owner&&checked!==owner){
   const id=owner,r=await client.rpc('lumen_guest_identity').catch(()=>null);
   if(g!==generation||owner!==id)return null;
   // A failed check never blocks the attempt: it is asked again next time.
   if(r&&!r.error){
    if(r.data?.merged===true){await forget();return establish()}
    checked=id;
   }
  }
  if(!owner){
   const {data,error}=await shadow().auth.signInAnonymously();
   if(g!==generation)return null;
   if(error||!data?.user?.id)return null;
   owner=checked=data.user.id;
  }
  const id=owner,same=()=>g===generation&&owner===id;
  const saved=readTicket();
  if(saved?.owner!==id||!saved.profile){
   const existing=await loadVerifiedProfile(client,{userId:id});
   if(!same())return null;
   if(!existing)await initializeCloudProfile(client,guestShadowProfile(),{userId:id,sessionValid:same});
   if(!same())return null;
   writeTicket({owner:id,profile:true});
  }
  const ticket=readTicket();
  if(!ticket?.ticket||!(now()-(ticket.at||0)<GUEST_TICKET_REFRESH_MS)){
   const r=await client.rpc('lumen_guest_merge_ticket');
   if(!same())return null;
   if(!r.error&&typeof r.data==='string'&&/^[0-9a-f]{64}$/.test(r.data))writeTicket({owner:id,profile:true,ticket:r.data,at:now()});
  }
  return current();
 }
 function current(){return owner&&client?{owner,client}:null}
 const readVictories=()=>{try{const v=JSON.parse(storage.getItem(GUEST_VICTORIES_KEY)||'[]');return Array.isArray(v)?v:[]}catch{return []}};
 const writeVictories=list=>list.length?storage.setItem(GUEST_VICTORIES_KEY,JSON.stringify(list)):storage.removeItem(GUEST_VICTORIES_KEY);
 // The guest's ranking captures and unsent wins die with the guest: the account
 // has claimed what the server confirmed, the rest can no longer be proven.
 function purge(id){
  if(!id||!Number.isInteger(storage.length))return;
  const doomed=[];
  for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith('lumenRankingPendingV1:'+id+':')||k?.startsWith('lumenRankingObsoleteV1:'+id+':'))doomed.push(k)}
  for(const k of doomed)storage.removeItem(k);
 }
 async function forget(){
  generation++;
  const c=client,id=owner??readTicket()?.owner;owner=null;client=null;flight=null;
  try{await c?.auth.signOut({scope:'local'})}catch{}
  storage.removeItem(GUEST_AUTH_KEY);storage.removeItem(GUEST_TICKET_KEY);storage.removeItem(GUEST_VICTORIES_KEY);
  purge(id);
 }
 // A win is kept until the server holds its receipt (the ranking needs it).
 // commit(client,questId,facts,operationId,{userId,sessionValid}) is the legacy
 // victory command; a server refusal (review) or 20 failed tries drop the entry.
 async function resume(commit){
  const c=current();if(!c)return 0;
  let sent=0;
  for(const entry of readVictories().filter(e=>e.owner===c.owner)){
   const same=()=>current()?.owner===c.owner;
   let settled=false;
   try{await commit(c.client,entry.questId,entry.facts,entry.operationId,{userId:c.owner,sessionValid:same});sent++;settled=true}
   catch(error){settled=error?.recoveryKind==='review'||(entry.tries||0)+1>=VICTORY_TRIES}
   if(!same())return sent;
   const rest=readVictories().filter(e=>e.operationId!==entry.operationId);
   writeVictories(settled?rest:[...rest,{...entry,tries:(entry.tries||0)+1}]);
  }
  return sent;
 }
 return {
  open,restore,current,forget,resume,
  // The ticket an email signup carries, so that the account claims this guest even
  // when the confirmation opens in another browser. Never sent outside a signup.
  signupTicket(){const t=readTicket();return typeof t?.ticket==='string'&&/^[0-9a-f]{64}$/.test(t.ticket)?t.ticket:null},
  async victory(questId,facts,operationId,commit){
   const c=current();if(!c)return 0;
   const list=readVictories().filter(e=>e.owner===c.owner&&e.operationId!==operationId);
   writeVictories([...list,{owner:c.owner,questId,facts,operationId}].slice(-VICTORY_LIMIT));
   return resume(commit);
  },
  // One establishment at a time; null when the switch is closed or anything fails.
  ensure(){return flight??=establish().catch(()=>null).finally(()=>{flight=null})},
  async identity(){const c=current();if(!c)return null;const r=await c.client.rpc('lumen_guest_identity');return r.error?null:r.data},
  // The signed-in account claims this browser's guest, once. A lost reply keeps
  // the ticket for the next sign-in; the server answers a replay identically.
  async merge(accountClient){
   const saved=readTicket();
   if(!saved?.ticket){if(storage.getItem(GUEST_AUTH_KEY)!==null||saved)await forget();return null}
   let reply;
   try{reply=await accountClient.rpc('lumen_guest_merge',{p_ticket:saved.ticket})}catch{return null}
   if(reply?.error||!SETTLED.has(reply?.data?.status))return null;
   await forget();
   return reply.data;
  }
 };
}
