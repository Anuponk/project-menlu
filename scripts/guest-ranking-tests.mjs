// #1294: the guest's separate ranking session, its empty shadow profile and the
// one-time claim by the account that signs in on the same browser.
import assert from 'node:assert/strict';
import {createGuestRanking,guestShadowProfile,GUEST_AUTH_KEY,GUEST_TICKET_KEY,GUEST_VICTORIES_KEY,GUEST_TICKET_REFRESH_MS} from '../src/persistence/guest-ranking.js';

const memory=()=>{const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),key:i=>[...data.keys()][i]??null,get length(){return data.size},data}};
const ticket=n=>String(n).repeat(64).slice(0,64);
function world({open=true,anonymousError=null}={}){
 const calls=[],state={open,profile:null,tickets:0,signIns:0,signOuts:0,session:null,merged:new Set(),withdrawn:new Set()};
 const publicClient={rpc:async name=>{calls.push(['public',name]);if(name!=='lumen_guest_rankings_open')throw Error(name);return {data:state.open,error:null}}};
 const createClient=()=>{
  const storage=sharedStorage;
  const restore=()=>{const raw=storage.getItem(GUEST_AUTH_KEY);return raw?JSON.parse(raw):null};
  return {
   auth:{
    getSession:async()=>({data:{session:restore()},error:null}),
    signInAnonymously:async()=>{state.signIns++;if(anonymousError)return {data:{},error:anonymousError};const session={user:{id:'guest-'+state.signIns,is_anonymous:true}};storage.setItem(GUEST_AUTH_KEY,JSON.stringify(session));return {data:{user:session.user,session},error:null}},
    signOut:async()=>{state.signOuts++;storage.removeItem(GUEST_AUTH_KEY);return {error:null}}
   },
   rpc:async(name,args)=>{
    calls.push(['guest',name,args]);
    if(name==='lumen_profile_digest')return {data:null,error:{code:'PGRST202'},status:404};
    if(name==='lumen_restore_profile')return {data:state.profile,error:null};
    if(name==='lumen_initialize_profile'){state.profile??=structuredClone(args.p_payload);return {data:state.profile,error:null}}
    if(name==='lumen_guest_merge_ticket'){state.tickets++;return {data:ticket(state.tickets),error:null}}
    if(name==='lumen_guest_identity'){if(state.identityFails)return {data:null,error:{message:'unreachable'}};const id=restore()?.user?.id,merged=state.merged.has(id),withdrawn=merged||state.withdrawn.has(id);return {data:{open:true,pseudonym:merged?null:'gardien-4821',participating:!withdrawn,withdrawn,merged},error:null}}
    throw Error('unexpected '+name);
   }
  };
 };
 let sharedStorage;
 return {calls,state,publicClient,createClient,bind:storage=>{sharedStorage=storage}};
}

// Switch closed: nothing is created, nothing is stored.
{
 const w=world({open:false}),storage=memory();w.bind(storage);
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage});
 assert.equal(guest.signupTicket(),null,'no guest, no ticket in a signup');
 assert.equal(await guest.ensure(),null,'closed switch: no guest session');
 assert.equal(w.state.signIns,0);assert.equal(storage.data.size,0,'closed switch: nothing written');
 assert.equal(await guest.restore(),null,'no stored session, nothing restored');
}

// Switch open: one anonymous session, an EMPTY shadow profile (never the local
// progress) and a merge ticket; concurrent calls share one establishment.
{
 const w=world(),storage=memory();w.bind(storage);
 storage.setItem('lumenProgressV1',JSON.stringify({solved:{0:1},xp:45}));
 let clock=1000;
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>clock});
 const [a,b]=await Promise.all([guest.ensure(),guest.ensure()]);
 assert.equal(a.owner,'guest-1');assert.equal(b.owner,'guest-1');assert.equal(w.state.signIns,1,'one anonymous sign-in');
 assert.deepEqual(w.state.profile,guestShadowProfile(),'the shadow profile starts empty');
 assert.deepEqual(JSON.parse(storage.getItem(GUEST_TICKET_KEY)),{owner:'guest-1',profile:true,ticket:ticket(1),at:1000});
 assert.deepEqual((await guest.identity()).pseudonym,'gardien-4821');
 assert.equal(guest.signupTicket(),ticket(1),'a signup carries the live ticket');
 await guest.ensure();assert.equal(w.state.tickets,1,'a recent ticket is kept');
 clock+=GUEST_TICKET_REFRESH_MS;await guest.ensure();assert.equal(w.state.tickets,2,'an old ticket is renewed');
 assert.equal(w.calls.filter(c=>c[1]==='lumen_initialize_profile').length,1,'the profile is made once');

 // Next page load: the stored session is restored without a new sign-in.
 const again=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage});
 assert.equal((await again.restore()).owner,'guest-1');assert.equal(w.state.signIns,1);

 // An account signs in: it claims the guest, then the guest is forgotten.
 const sent=[];
 const account={rpc:async(name,args)=>{sent.push([name,args]);return {data:{status:'merged',scores:2,kept:1,replay:false},error:null}}};
 assert.deepEqual(await again.merge(account),{status:'merged',scores:2,kept:1,replay:false});
 assert.deepEqual(sent,[['lumen_guest_merge',{p_ticket:ticket(2)}]]);
 assert.equal(storage.getItem(GUEST_AUTH_KEY),null);assert.equal(storage.getItem(GUEST_TICKET_KEY),null);assert.equal(again.current(),null);
 assert.equal(await again.merge(account),null,'nothing left to claim');assert.equal(sent.length,1);
}

// A lost or refused reply keeps the ticket for the next sign-in.
{
 const w=world(),storage=memory();w.bind(storage);
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage});
 await guest.ensure();
 assert.equal(await guest.merge({rpc:async()=>{throw TypeError('Failed to fetch')}}),null);
 assert.equal(await guest.merge({rpc:async()=>({data:null,error:{code:'42501'}})}),null);
 assert.ok(JSON.parse(storage.getItem(GUEST_TICKET_KEY)).ticket,'ticket kept after a failure');
 assert.ok(storage.getItem(GUEST_AUTH_KEY),'guest session kept after a failure');
 for(const status of ['same','unknown','claimed']){
  const w2=world(),s2=memory();w2.bind(s2);
  const g2=createGuestRanking({publicClient:w2.publicClient,createClient:w2.createClient,storage:s2});
  await g2.ensure();
  assert.equal((await g2.merge({rpc:async()=>({data:{status},error:null})})).status,status);
  assert.equal(s2.getItem(GUEST_TICKET_KEY),null,status+' settles the ticket');
 }
}

// A failed anonymous sign-in (provider disabled, quota) leaves the game untouched.
{
 const w=world({anonymousError:{message:'Anonymous sign-ins are disabled'}}),storage=memory();w.bind(storage);
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage});
 assert.equal(await guest.ensure(),null);assert.equal(storage.getItem(GUEST_TICKET_KEY),null);
}

// A non-anonymous session under the guest key is never used as a guest.
{
 const w=world(),storage=memory();w.bind(storage);
 storage.setItem(GUEST_AUTH_KEY,JSON.stringify({user:{id:'account',is_anonymous:false}}));
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage});
 assert.equal(await guest.restore(),null);
}

// Wins wait in a small local queue until the server holds their receipt; a transport
// failure keeps them, a server refusal holds them for review, and a merge forgets the guest's
// captures (never another owner's).
{
 const w=world(),storage=memory();w.bind(storage);
 let clock=100;
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>clock});
 const g=await guest.ensure();
 const sent=[];let mode='down';
 const commit=async(client,questId,facts,operationId,{userId,sessionValid})=>{
  assert.equal(client,g.client);assert.equal(userId,g.owner);assert.equal(sessionValid(),true);
  sent.push(operationId);
  if(mode==='down')throw Object.assign(Error('offline'),{recoveryKind:'retry'});
  if(mode==='refuse'&&operationId==='op-b')throw Object.assign(Error('refused'),{recoveryKind:'review'});
  return {receipt:{}};
 };
 assert.equal(await guest.victory('q1',{seconds:40},'op-a',commit),0);
 assert.equal(JSON.parse(storage.getItem(GUEST_VICTORIES_KEY))[0].tries,1,'kept after a transport failure');
 await guest.resume(commit);
 assert.deepEqual(sent,['op-a'],'immediate retry held');
 clock+=30000;
 mode='refuse';
 assert.equal(await guest.victory('q2',{seconds:50},'op-b',commit),1,'the earlier win is delivered');
 assert.equal(JSON.parse(storage.getItem(GUEST_VICTORIES_KEY))[0].review,true);
 mode='down';
 await guest.victory('q3',{seconds:60},'op-c',commit);
 for(let i=0;i<20;i++){clock+=1800000;await guest.resume(commit)}
 assert.equal(guest.pending(g.owner,'op-c'),true,'no eviction after twenty attempts');
 assert.equal(sent.filter(op=>op==='op-b').length,1,'review stops retries');
 const server=new Set();
 const lost=async(client,id,facts,op)=>{
  assert.equal(facts.seconds,60);
  const duplicate=server.has(op);server.add(op);
  if(!duplicate)throw Error('response lost');
  return {receipt:{operationId:op}};
 };
 clock+=1800000;
 await Promise.all([guest.resume(lost),guest.resume(lost)]);
 assert.equal(guest.pending(g.owner,'op-c'),true);
 clock+=1800000;
 const reopened=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>clock});
 await reopened.ensure();
 assert.equal(await reopened.resume(lost),1);
 assert.deepEqual([...server],['op-c']);
 assert.equal(reopened.pending(g.owner,'op-c'),false);
 storage.setItem('lumenRankingPendingV1:'+g.owner+':op-a','{}');storage.setItem('lumenRankingObsoleteV1:'+g.owner+':op-z','{}');
 storage.setItem('lumenRankingPendingV1:account-1:op-x','{}');
 await guest.merge({rpc:async()=>({data:{status:'merged',scores:1,kept:0,replay:false},error:null})});
 assert.deepEqual([...storage.data.keys()],['lumenRankingPendingV1:account-1:op-x'],'only the guest keys are removed');
 assert.equal(await guest.victory('q4',{},'op-d',commit),0,'no guest, no queue');
}

// A guest already merged into an account elsewhere (the signup confirmation opened in
// another browser) is left behind here: the server withdrew it from the rankings for
// good. The next ranked attempt drops it and plays under a new guest, never under the
// merged one (« Participation désactivée »). A guest that withdrew by itself keeps it.
{
 const w=world(),storage=memory();w.bind(storage);
 storage.setItem(GUEST_AUTH_KEY,JSON.stringify({user:{id:'guest-old',is_anonymous:true}}));
 storage.setItem(GUEST_TICKET_KEY,JSON.stringify({owner:'guest-old',profile:true,ticket:ticket(7),at:1000}));
 storage.setItem(GUEST_VICTORIES_KEY,JSON.stringify([{owner:'guest-old',questId:'q1',facts:{},operationId:'op-old'}]));
 storage.setItem('lumenRankingPendingV1:guest-old:op-old','{}');
 w.state.merged.add('guest-old');
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>2000});
 const g=await guest.ensure();
 assert.equal(g?.owner,'guest-1','a merged guest is replaced by a new guest');
 assert.equal(w.state.signOuts,1,'the merged session is signed out');
 assert.equal(storage.getItem(GUEST_VICTORIES_KEY),null,'its unsent wins go with it');
 assert.equal(storage.getItem('lumenRankingPendingV1:guest-old:op-old'),null,'and its ranking captures');
 assert.equal(JSON.parse(storage.getItem(GUEST_TICKET_KEY)).owner,'guest-1','the new guest has its own ticket');
 assert.equal((await guest.identity()).participating,true,'the new guest is ranked');
 const checks=()=>w.calls.filter(c=>c[1]==='lumen_guest_identity').length,before=checks();
 await guest.ensure();await guest.ensure();
 assert.equal(checks(),before,'a live session is checked once, not at every attempt');
}
{
 const w=world(),storage=memory();w.bind(storage);
 storage.setItem(GUEST_AUTH_KEY,JSON.stringify({user:{id:'guest-own',is_anonymous:true}}));
 storage.setItem(GUEST_TICKET_KEY,JSON.stringify({owner:'guest-own',profile:true,ticket:ticket(8),at:1000}));
 w.state.withdrawn.add('guest-own');
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>2000});
 assert.equal((await guest.ensure())?.owner,'guest-own','a withdrawal by choice stands');
 assert.equal(w.state.signIns,0);assert.equal(w.state.signOuts,0);
}

{
 const w=world(),storage=memory();w.bind(storage);
 storage.setItem(GUEST_AUTH_KEY,JSON.stringify({user:{id:'guest-old',is_anonymous:true}}));
 storage.setItem(GUEST_TICKET_KEY,JSON.stringify({owner:'guest-old',profile:true,ticket:ticket(9),at:1000}));
 w.state.merged.add('guest-old');w.state.identityFails=true;
 const guest=createGuestRanking({publicClient:w.publicClient,createClient:w.createClient,storage,now:()=>2000});
 assert.equal((await guest.ensure())?.owner,'guest-old','a failed check never blocks the attempt');
 w.state.identityFails=false;
 assert.equal((await guest.ensure())?.owner,'guest-1','the check is asked again at the next attempt');
}

console.log('guest ranking tests passed');
