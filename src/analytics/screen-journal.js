// #1078 screens opened (docs/ANALYTICS_1078.md). A counter, not a timeline: for the
// signed-in account, how many times each screen was opened per Europe/Paris day and
// from which screen. No timestamp of a visit, no grid gesture, no content. A screen
// re-rendered or shown again without leaving it is one opening.
//
// Footprint, on purpose minimal: openings are counted in memory only. Nothing is
// written to local storage while the player navigates. Counters are sealed into a
// batch (≤ 20 per call, own identifier so a resent batch counts once) when the app
// goes to the background or 30 s after the last opening. Only a batch whose sending
// failed is kept locally (bounded) for the next attempt. No polling and no retry
// loop after a failure: the next opening or the next background passage tries again.
// Counters still in memory when the app is killed are lost; that is accepted.
//
// #1251 (docs/ANALYTICS_1251.md): each call also carries the platform (web,
// android_app, ios_pwa) and, when there are some, the closures of non-won attempts
// (≤ 10 per call). A closure is written to local storage once, when the attempt ends,
// so that it survives offline and a killed app; it leaves storage once the server
// answered (idempotent on the attempt: a resent closure counts once). The journal
// does nothing, and forgets what it holds, while the device objects (enabled()).
export const SCREENS=Object.freeze(['play','sky','constellation','challenges','rankings','social','account']);
const BATCH=20,PENDING_LIMIT=60,OUTBOX_LIMIT=5,COUNT_LIMIT=500,KEY='lumenScreenJournalV1:';
const CLOSURE_BATCH=10,CLOSURE_LIMIT=30,CLOSURE_KEY='lumenAttemptClosuresV1:';
const parisDay=at=>{
 try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at))}
 catch{return new Date(at).toISOString().slice(0,10)}
};

// Which counted screen the V2 navigation shows. Mon espace is a panel over any tab;
// a victory, a tutorial or a quest prompt over the game is no screen at all.
export function screenFor(state,{skyDetail=false,competitionMode=null,accountOpen=false}={}){
 if(accountOpen)return 'account';
 if(!state||!state.navVisible)return null;
 if(state.tab==='sky')return skyDetail?'constellation':'sky';
 if(state.tab==='rankings')return competitionMode==='challenges'?'challenges':'rankings';
 return state.tab==='social'?'social':state.tab==='play'?'play':null;
}

export function createScreenJournal({rpc,storage=globalThis.localStorage,now=()=>Date.now(),randomId=()=>globalThis.crypto?.randomUUID?.()||String(Math.random()).slice(2)+String(now()),setTimer=globalThis.setTimeout,clearTimer=globalThis.clearTimeout,debounceMs=30000,day=parisDay,platform=()=>'web',enabled=()=>true}={}){
 // pending: counters in memory; outbox: sealed batches waiting for the server;
 // closures: attempt closures waiting for the server (always mirrored in storage).
 let owner=null,pending={},outbox=[],stored=false,last=null,timer=null,sending=null,closures=[],legacy=false;
 const allowed=()=>{try{return enabled()!==false}catch{return false}};
 const valid=b=>b&&typeof b.id==='string'&&Array.isArray(b.views)&&b.views.length<=BATCH;
 const validClosure=c=>c&&typeof c.attempt_id==='string'&&typeof c.outcome==='string';
 const read=o=>{try{const v=JSON.parse(storage?.getItem(KEY+o)||'null');return Array.isArray(v?.outbox)?v.outbox.filter(valid).slice(-OUTBOX_LIMIT):[]}catch{return []}};
 const readClosures=o=>{try{const v=JSON.parse(storage?.getItem(CLOSURE_KEY+o)||'null');return Array.isArray(v)?v.filter(validClosure).slice(-CLOSURE_LIMIT):[]}catch{return []}};
 const persistClosures=()=>{
  if(!owner)return;
  try{if(closures.length)storage?.setItem(CLOSURE_KEY+owner,JSON.stringify(closures));else storage?.removeItem(CLOSURE_KEY+owner)}catch{}
 };
 // Local storage only ever holds batches that could not be sent.
 const persist=()=>{
  if(!owner)return;
  try{
   if(outbox.length){storage?.setItem(KEY+owner,JSON.stringify({outbox}));stored=true}
   else if(stored){storage?.removeItem(KEY+owner);stored=false}
  }catch{}
 };
 function use(nextOwner){
  nextOwner=nextOwner||null;
  if(nextOwner===owner)return;
  if(timer){clearTimer(timer);timer=null}
  owner=nextOwner;last=null;pending={};
  outbox=owner?read(owner):[];stored=outbox.length>0;
  closures=owner?readClosures(owner):[];
  if(owner&&!allowed())forget();
  else if(closures.length)schedule();
 }
 // Opposition: nothing in memory or on this device is kept for later sending.
 function forget(){
  if(timer){clearTimer(timer);timer=null}
  pending={};last=null;
  if(owner&&(outbox.length||stored||closures.length)){
   outbox=[];closures=[];
   try{storage?.removeItem(KEY+owner);storage?.removeItem(CLOSURE_KEY+owner)}catch{}
   stored=false;
  }
  outbox=[];closures=[];
 }
 // #1251 P2: one closure per attempt, kept until the server answered.
 function close(item){
  if(!owner||!allowed()||!validClosure(item))return false;
  if(closures.some(c=>c.attempt_id===item.attempt_id))return false;
  closures.push(item);
  if(closures.length>CLOSURE_LIMIT)closures=closures.slice(-CLOSURE_LIMIT);
  persistClosures();schedule();return true;
 }
 // Sent once the player has stopped changing screens for a while (or on background).
 function schedule(delay=debounceMs){if(!owner)return;if(timer)clearTimer(timer);timer=setTimer(()=>{timer=null;void flush()},delay)}
 // One opening per arrival on a screen; null means « no screen » (victory, tutorial,
 // dialog over the game) and does not break the chain of the previous screen.
 function view(screen){
  if(!owner||!SCREENS.includes(screen)||screen===last)return false;
  if(!allowed()){forget();return false}
  const key=day(now())+'|'+screen+'|'+(last??'none');
  if(!(key in pending)&&Object.keys(pending).length>=PENDING_LIMIT)seal();
  pending[key]=Math.min(COUNT_LIMIT,(pending[key]||0)+1);
  last=screen;schedule();return true;
 }
 function seal(){
  const items=Object.entries(pending).map(([key,count])=>{const [d,screen,previous]=key.split('|');return {day:d,screen,previous,count}});
  pending={};
  for(let i=0;i<items.length;i+=BATCH)outbox.push({id:randomId(),views:items.slice(i,i+BATCH)});
  if(outbox.length>OUTBOX_LIMIT)outbox=outbox.slice(-OUTBOX_LIMIT);
 }
 async function flush(){
  if(sending)return sending;
  if(!owner||typeof rpc!=='function')return {sent:0};
  if(!allowed()){forget();return {sent:0}}
  if(Object.keys(pending).length)seal();
  const carried=legacy?[]:closures.slice(0,CLOSURE_BATCH);
  if(!outbox.length&&!carried.length)return {sent:0};
  // Closures alone travel in a batch without counters (own identifier as well).
  const who=owner,batch=outbox[0]||{id:randomId(),views:[],bare:true};
  sending=(async()=>{
   const call=args=>rpc('lumen_track_screens',args).then(r=>r,error=>({error}));
   let result=await call({p_batch_id:batch.id,p_views:batch.views,p_platform:platform(),p_closures:carried});
   // A server without #1251 knows only (batch, views): counters go, closures wait.
   if(result?.error?.code==='PGRST202'){
    legacy=true;
    result=batch.bare?{error:result.error}:await call({p_batch_id:batch.id,p_views:batch.views});
   }
   if(owner!==who)return {sent:0};
   // Accepted, already applied, or refused as invalid: the batch is settled.
   const settled=!result?.error||result.error?.code==='22023';
   if(settled&&!batch.bare)outbox=outbox.filter(b=>b.id!==batch.id);
   if(settled&&!legacy&&carried.length){
    const done=new Set(carried.map(c=>c.attempt_id));
    closures=closures.filter(c=>!done.has(c.attempt_id));persistClosures();
   }
   persist();
   return {sent:result?.error?0:batch.views.length,closed:settled&&!legacy?carried.length:0,more:settled&&(outbox.length>0||(!legacy&&closures.length>0))};
  })().finally(()=>{sending=null});
  const done=await sending;
  // Drain the next sealed batch only after a success: a failure waits for the next trigger.
  if(done.more&&owner===who)schedule(1000);
  return done;
 }
 return {use,view,close,flush,forget,snapshot:()=>({owner,last,pending:{...pending},outbox:outbox.map(b=>({id:b.id,views:b.views.map(v=>({...v}))})),closures:closures.map(c=>({...c}))})};
}
