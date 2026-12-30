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
const MAX_DELAY=30*60000;
// The server keeps a ticket 30 days; a fresh one is asked well before.
export const GUEST_TICKET_REFRESH_MS=7*86400000;
const OPEN_CACHE_MS=10*60000,CLOSED_RETRY_MS=60000;
// #1371: once its ticket has left with an email signup, the guest can be merged in
// another browser at any time. Asked again at a ranked start, at most once a minute,
// while the server can still bind that ticket (30 days).
export const GUEST_MERGE_RECHECK_MS=60000;
const SIGNUP_BIND_MS=30*86400000;
// Terminal merge answers: the ticket can never do anything more.
const SETTLED=new Set(['merged','same','unknown','claimed']);

export function guestShadowProfile(){
 return {solved:{},historyBackup:{},badges:{},stars:{},performances:{},noHint:{},
  daily:{dates:{},rewards:{}},challenges:{},xp:0,skyScore:0,skyHistoryVersion:4,shards:3,catalogueOrigin:currentCatalogueOrigin};
}

export function createGuestRanking({publicClient,createClient,storage,now=()=>Date.now()}={}){
 let client=null,owner=null,flight=null,openCache=null,generation=0,checked=null,checkedAt=0,rankedStart=false,retired=null,cause=null;
 const readTicket=()=>{try{const v=JSON.parse(storage.getItem(GUEST_TICKET_KEY)||'null');return v&&typeof v==='object'?v:null}catch{return null}};
 const writeTicket=value=>storage.setItem(GUEST_TICKET_KEY,JSON.stringify(value));
 const shadow=()=>client??=createClient();
 async function open(){
  if(openCache&&now()<openCache.until)return openCache.value;
  let value=false,closed=false;
  try{const r=await publicClient?.rpc('lumen_guest_rankings_open');value=!r?.error&&r?.data===true;closed=!r?.error&&r?.data===false}catch{}
  openCache={value,closed,until:now()+(value?OPEN_CACHE_MS:CLOSED_RETRY_MS)};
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
  // A guest whose result already read « merged elsewhere » (#1371) is dropped
  // without asking again.
  if(owner&&owner===retired){await forget();return establish()}
  // A stored guest may have been merged into an account elsewhere (the signup
  // confirmation opened in another browser): the server withdrew it for good, so it
  // is dropped and a new guest plays on. Checked once per session, and again at a
  // ranked start while its ticket is out with a signup (#1371: the merge can come
  // after the first check). A guest that withdrew by itself keeps its choice.
  const ranked=rankedStart;rankedStart=false;
  if(owner&&(checked!==owner||ranked&&handedOff(owner)&&!(now()-checkedAt<GUEST_MERGE_RECHECK_MS))){
   const id=owner,r=await client.rpc('lumen_guest_identity').catch(()=>null);
   if(g!==generation||owner!==id)return null;
   // A failed check never blocks the attempt: it is asked again next time.
   if(r&&!r.error){
    if(r.data?.merged===true){await forget();return establish()}
    checked=id;checkedAt=now();
   }
  }
  if(!owner){
   const {data,error}=await shadow().auth.signInAnonymously();
   if(g!==generation)return null;
   if(error||!data?.user?.id)return null;
   owner=checked=data.user.id;checkedAt=now();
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
   // The signup mark stays: the server can still bind the ticket that left with it.
   if(!r.error&&typeof r.data==='string'&&/^[0-9a-f]{64}$/.test(r.data))writeTicket({owner:id,profile:true,ticket:r.data,at:now(),...(Number.isFinite(ticket?.signupAt)?{signupAt:ticket.signupAt}:{})});
  }
  return current();
 }
 function current(){return owner&&client?{owner,client}:null}
 function handedOff(id){const t=readTicket();return t?.owner===id&&Number.isFinite(t.signupAt)&&now()-t.signupAt<SIGNUP_BIND_MS}
 function readVictories(){
  const list=JSON.parse(storage.getItem(GUEST_VICTORIES_KEY)??'[]');
  if(!Array.isArray(list))throw Error('Unreadable guest victory queue');
  return list;
 }
 function writeVictories(list){
  const raw=list.length?JSON.stringify(list):null;
  if(raw===null)storage.removeItem(GUEST_VICTORIES_KEY);
  else storage.setItem(GUEST_VICTORIES_KEY,raw);
  if(storage.getItem(GUEST_VICTORIES_KEY)!==raw)throw Error('Guest victory queue unverified');
 }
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
 // Save before ensure() can touch the network. A first anonymous sign-in
 // may still be in flight. Bind that capture once, before the first send.
 function enqueue(questId,facts,operationId,capture){
  if(openCache?.closed&&now()<openCache.until)return false;
  const list=readVictories();
  if(list.some(e=>e.operationId===operationId))return true;
  const id=owner??readTicket()?.owner??null;
  writeVictories([...list,{owner:id,questId,facts,operationId,capture}]);
  return true;
 }
 function pending(id,op){return readVictories().some(e=>(!e.owner||e.owner===id)&&e.operationId===op)}
 // #1504: wins still waiting for the server, and how many times the oldest one failed.
 function queue(){const list=readVictories();return {pending:list.length,failures:Math.max(0,...list.map(e=>e.tries||0))}}
 function due(){return readVictories().some(e=>!e.review&&(!e.nextAt||e.nextAt<=now()))}
 let sending=null;
 async function drain(commit,stage,active){
  const c=current(),g=generation;
  if(!c)return 0;
  const same=()=>g===generation&&current()?.owner===c.owner&&active();
  let sent=0;
  for(const entry of readVictories()){
   if(!same())break;
   if((entry.owner&&entry.owner!==c.owner)||entry.review||entry.nextAt>now())continue;
   const update=change=>writeVictories(readVictories().flatMap(e=>e.operationId===entry.operationId&&(!e.owner||e.owner===c.owner)?change(e):[e]));
   if(!entry.owner)update(e=>[{...e,owner:c.owner}]);
   try{
    if(entry.capture)stage(entry);
    const result=await commit(c.client,entry.questId,entry.facts,entry.operationId,{userId:c.owner,sessionValid:same});
    if(!same())break;
    if(!result?.receipt)throw Error('Missing guest receipt');
    update(()=>[]);sent++;
   }catch(error){
    if(!same())break;
    const tries=(entry.tries||0)+1;
    update(e=>[{...e,tries,review:error?.recoveryKind==='review',nextAt:now()+Math.min(MAX_DELAY,30000*2**Math.min(tries-1,6))}]);
   }
  }
  return sent;
 }
 function resume(commit,stage,active=()=>true){
  return sending??=drain(commit,stage,active).finally(()=>{sending=null});
 }
 return {
  open,restore,current,forget,resume,enqueue,pending,due,queue,
  reconnect(){if(openCache&&!openCache.closed&&!openCache.value)openCache=null},
  // The ticket an email signup carries, so that the account claims this guest even
  // when the confirmation opens in another browser. Never sent outside a signup.
  // #1371: the ticket is marked as handed off, so that ranked starts ask again whether
  // the guest was merged (in this browser or another one).
  signupTicket(){
   const t=readTicket();if(!(typeof t?.ticket==='string'&&/^[0-9a-f]{64}$/.test(t.ticket)))return null;
   try{writeTicket({...t,signupAt:now()})}catch{}
   return t.ticket;
  },
  async victory(questId,facts,operationId,commit){
   const c=current();if(!c)return 0;
   enqueue(questId,facts,operationId);
   return resume(commit);
  },
  // One establishment at a time; null when the switch is closed or anything fails.
  // ranked: the start of a ranked attempt, where a handed-off guest is asked again.
  ensure({ranked=false}={}){if(ranked)rankedStart=true;return flight??=establish().catch(()=>null).finally(()=>{flight=null})},
  // #1371: a result of this guest reads « withdrawn ». Merged elsewhere (true) or
  // withdrawn by choice (false), asked once per guest; an unreachable answer is false
  // and asked again. A merged guest keeps its session for the result on screen and is
  // replaced at the next ranked start.
  async mergedElsewhere(id){
   if(!id||owner!==id||!client)return false;
   if(cause?.id===id)return cause.merged;
   const c=client,r=await c.rpc('lumen_guest_identity').catch(()=>null);
   if(!r||r.error||typeof r.data?.merged!=='boolean'||owner!==id)return false;
   cause={id,merged:r.data.merged};if(cause.merged)retired=id;
   return cause.merged;
  },
  async identity(){const c=current();if(!c)return null;const r=await c.client.rpc('lumen_guest_identity');return r.error?null:r.data},
  // The signed-in account claims this browser's guest, once. A lost reply keeps
  // the ticket for the next sign-in; the server answers a replay identically.
  async merge(accountClient){
   const saved=readTicket();
   if(!saved?.ticket){if(storage.getItem(GUEST_AUTH_KEY)!==null||saved||storage.getItem(GUEST_VICTORIES_KEY)!==null)await forget();return null}
   let reply;
   try{reply=await accountClient.rpc('lumen_guest_merge',{p_ticket:saved.ticket})}catch{return null}
   if(reply?.error||!SETTLED.has(reply?.data?.status))return null;
   await forget();
   return reply.data;
  }
 };
}
