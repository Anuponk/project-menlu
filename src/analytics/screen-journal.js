// #1078 screens opened (docs/ANALYTICS_1078.md). A counter, not a timeline: for the
// signed-in account, how many times each screen was opened per Europe/Paris day and
// from which screen. No timestamp of a visit, no grid gesture, no content. A screen
// re-rendered or shown again without leaving it is one opening. Counters are batched
// (≤ 20 per call), each batch carries its own identifier so a resent batch counts
// once, kept offline in a small bounded queue, and sent when the app goes to the
// background or 30 s after the last opening: no polling, and no retry loop after a failure
// (the next opening or the next background passage tries again).
export const SCREENS=Object.freeze(['play','sky','constellation','challenges','rankings','social','account']);
const BATCH=20,PENDING_LIMIT=60,OUTBOX_LIMIT=5,COUNT_LIMIT=500,KEY='lumenScreenJournalV1:';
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

export function createScreenJournal({rpc,storage=globalThis.localStorage,now=()=>Date.now(),randomId=()=>globalThis.crypto?.randomUUID?.()||String(Math.random()).slice(2)+String(now()),setTimer=globalThis.setTimeout,clearTimer=globalThis.clearTimeout,debounceMs=30000,day=parisDay}={}){
 // pending: counters still open; outbox: sealed batches waiting for the server.
 let owner=null,pending={},outbox=[],last=null,timer=null,sending=null;
 const read=o=>{
  try{
   const v=JSON.parse(storage?.getItem(KEY+o)||'null');
   return {pending:v?.pending&&typeof v.pending==='object'&&!Array.isArray(v.pending)?v.pending:{},outbox:Array.isArray(v?.outbox)?v.outbox.slice(-OUTBOX_LIMIT):[]};
  }catch{return {pending:{},outbox:[]}}
 };
 const write=()=>{
  if(!owner)return;
  try{
   if(Object.keys(pending).length||outbox.length)storage?.setItem(KEY+owner,JSON.stringify({pending,outbox}));
   else storage?.removeItem(KEY+owner);
  }catch{}
 };
 function use(nextOwner){
  nextOwner=nextOwner||null;
  if(nextOwner===owner)return;
  if(timer){clearTimer(timer);timer=null}
  owner=nextOwner;last=null;
  ({pending,outbox}=owner?read(owner):{pending:{},outbox:[]});
 }
 // Sent once the player has stopped changing screens for a while (or on background).
 function schedule(delay=debounceMs){if(!owner)return;if(timer)clearTimer(timer);timer=setTimer(()=>{timer=null;void flush()},delay)}
 // One opening per arrival on a screen; null means « no screen » (victory, tutorial,
 // dialog over the game) and does not break the chain of the previous screen.
 function view(screen){
  if(!owner||!SCREENS.includes(screen)||screen===last)return false;
  const key=day(now())+'|'+screen+'|'+(last??'none');
  if(!(key in pending)&&Object.keys(pending).length>=PENDING_LIMIT)seal();
  pending[key]=Math.min(COUNT_LIMIT,(pending[key]||0)+1);
  last=screen;write();schedule();return true;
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
  if(Object.keys(pending).length){seal();write()}
  if(!outbox.length)return {sent:0};
  const who=owner,batch=outbox[0];
  sending=(async()=>{
   let result;try{result=await rpc('lumen_track_screens',{p_batch_id:batch.id,p_views:batch.views})}catch(error){result={error}}
   if(owner!==who)return {sent:0};
   // Accepted, already applied, or refused as invalid: the batch is settled.
   const settled=!result?.error||result.error?.code==='22023';
   if(settled){outbox=outbox.filter(b=>b.id!==batch.id);write()}
   return {sent:result?.error?0:batch.views.length,more:settled&&outbox.length>0};
  })().finally(()=>{sending=null});
  const done=await sending;
  // Drain the next sealed batch only after a success: a failure waits for the next trigger.
  if(done.more&&owner===who)schedule(1000);
  return done;
 }
 return {use,view,flush,snapshot:()=>({owner,last,pending:{...pending},outbox:outbox.map(b=>({id:b.id,views:b.views.map(v=>({...v}))}))})};
}
