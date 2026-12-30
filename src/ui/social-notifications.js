// #898 (EPIC #881 Lot 4, PR B): sober in-app social notifications.
// Events are DERIVED from the existing server reads of #35/#18 (friend list,
// friend inbox, "Mes défis"); nothing new is stored on the server and no push
// is sent. The only local state, per account and per device, is the read state
// and the list of outgoing friend requests (to notice an acceptance).
// Counting rule (no double count): requests, received challenges and unread
// results are already counted by the validated #35 counters; this module only
// adds the acceptances not yet seen.

export const SOCIAL_NOTIFICATIONS_KEY='lumenSocialNotificationsV1';
export const ACCEPTED_TTL_MS=30*24*3600*1000;
// #1416: notifications already read stay reachable on this device, per account.
export const HISTORY_TTL_MS=30*24*3600*1000,HISTORY_MAX=50;
const norm=value=>String(value??'').trim().toLowerCase();

export function emptyNotificationState(){return {version:1,baseline:false,outgoing:[],accepted:[],seen:[]}}

export function readNotificationState(storage,owner){
 if(!owner)return emptyNotificationState();
 try{
  const raw=JSON.parse(storage?.getItem(SOCIAL_NOTIFICATIONS_KEY+':'+owner)||'null');
  if(!raw||raw.version!==1)return emptyNotificationState();
  const list=(value,check)=>Array.isArray(value)?value.filter(check):[];
  return {version:1,baseline:raw.baseline===true,
   outgoing:list(raw.outgoing,x=>typeof x==='string').slice(0,500),
   accepted:list(raw.accepted,x=>x&&typeof x.nickname==='string'&&Number.isFinite(x.at)).slice(0,100),
   seen:list(raw.seen,x=>typeof x==='string').slice(0,500),
   // #1101 (V2 only): notifications set aside from the active list; absent for V1 users.
   ...(Array.isArray(raw.dismissed)?{dismissed:list(raw.dismissed,x=>typeof x==='string').slice(-500)}:{}),
   ...(raw.podium&&typeof raw.podium==='object'&&!Array.isArray(raw.podium)?{podium:Object.fromEntries(Object.entries(raw.podium)
    .filter(([,mark])=>mark&&typeof mark==='object'&&[mark.read,mark.aside].every(v=>v===undefined||typeof v==='string')).slice(0,PODIUM_MARKS_MAX))}:{}),
   ...(Array.isArray(raw.history)?{history:list(raw.history,x=>x&&typeof x.id==='string'&&typeof x.text==='string'&&typeof x.kind==='string'&&Number.isFinite(x.read)).slice(0,HISTORY_MAX)}:{})};
 }catch{return emptyNotificationState()}
}
export function writeNotificationState(storage,owner,state){
 if(!owner)return;
 try{storage?.setItem(SOCIAL_NOTIFICATIONS_KEY+':'+owner,JSON.stringify(state))}catch{}
}

// Pure: next local state from the current friend list. The first observation is
// a silent baseline (no flood of old acceptances after an update or a new device).
export function trackFriendships(state,friends=[],now=Date.now()){
 const byName=new Map(friends.map(f=>[norm(f.nickname),f]));
 const accepted=state.baseline?state.outgoing
  .filter(name=>byName.get(name)?.state==='friends')
  .map(name=>({nickname:byName.get(name).nickname,at:Date.parse(byName.get(name).since)||now})):[];
 const kept=[...state.accepted,...accepted]
  .filter(a=>byName.get(norm(a.nickname))?.state==='friends'&&now-a.at<ACCEPTED_TTL_MS);
 const unique=[...new Map(kept.map(a=>[norm(a.nickname),a])).values()];
 return {...state,baseline:true,
  outgoing:friends.filter(f=>f.state==='outgoing').map(f=>norm(f.nickname)),
  accepted:unique};
}

// Pure: the notification list, newest first, deduplicated by id.
export function deriveSocialEvents({friends=[],received=[],sent=[],accepted=[],podium=[],reportReply=null,adventureName=()=>null,chapterName=()=>null,questLabel=row=>'',t=key=>key,now=Date.now()}={}){
 const events=[];
 for(const f of friends)if(f?.state==='incoming')events.push({
  id:'friend-request:'+norm(f.nickname)+':'+(f.since||''),kind:'friend-request',actionable:true,at:Date.parse(f.since)||0,
  text:t('social.event.friendRequest',{name:f.nickname}),target:{type:'friends'}});
 for(const r of received)if(r?.challenge_id&&(r.status||'pending')==='pending')events.push({
  id:'challenge-received:'+r.challenge_id,kind:'challenge-received',actionable:true,at:Date.parse(r.created_at)||0,
  text:t('social.event.challengeReceived',{name:r.sender||t('social.event.someone')})+(questLabel(r)?' · '+questLabel(r):''),target:{type:'challenge',id:r.challenge_id}});
 for(const s of sent){
  const unread=Number(s?.unread_count)||0;
  if(!s?.challenge_id||unread<=0)continue;
  const done=(Array.isArray(s.participants)?s.participants:[]).filter(p=>['completed','abandoned'].includes(p?.status));
  // #18 list contract: participants carry `name` and `completed_at`.
  const who=done.length===1&&done[0].name?t('social.event.resultBy',{name:done[0].name}):t('social.event.results',{count:unread});
  events.push({id:'challenge-result:'+s.challenge_id+':'+unread,kind:'challenge-result',actionable:true,
   at:Math.max(0,...done.map(p=>Date.parse(p.completed_at)||0),Date.parse(s.created_at)||0),
   text:who+(questLabel(s)?' · '+questLabel(s):''),target:{type:'my-challenges',id:s.challenge_id}});
 }
 for(const a of accepted)if(now-a.at<ACCEPTED_TTL_MS)events.push({
  id:'friend-accepted:'+norm(a.nickname)+':'+a.at,kind:'friend-accepted',actionable:false,at:a.at,
  text:t('social.event.accepted',{name:a.nickname}),target:{type:'friends'}});
 const podiumEvents=[];
 for(const event of podium){
  const move=podiumMove(event);if(!move)continue;
  const name=move.scope==='chapter'?chapterName(move.group):adventureName(move.group),at=Date.parse(event.at);
  if(!name||!Number.isFinite(at))continue;
  // #1413: the arrow says up or down; the text names the place reached.
  const rank=move.next,key=move.direction==='up'
   ?(rank===1?'social.event.podiumFirst':move.previous===4?'social.event.podiumEnter':'social.event.podiumUp')
   :(rank===4?'social.event.podiumExit':'social.event.podiumDrop');
  podiumEvents.push({id:'adventure-podium:'+event.id,kind:'adventure-podium',actionable:false,at,move:move.direction,
   text:t(key,{name,rank}),group:move.scope+':'+move.group,order:podiumOrder(at,event.id),
   target:{type:move.scope==='chapter'?'chapter-podium':'adventure-podium',id:move.group}});
 }
 // #1509: one card per ranking, up and down alike: its newest move. The older moves stay
 // on the server and never come back as alerts, whatever the order they arrive in.
 const newest=new Map();
 for(const e of podiumEvents)if(!newest.has(e.group)||newest.get(e.group).order<e.order)newest.set(e.group,e);
 events.push(...newest.values());
 // #1415: answers to the player's reports; the date of the latest one names the event,
 // so a later answer is a new notification even after this one was read.
 if(reportReply&&Number(reportReply.unread)>0&&Number.isFinite(Date.parse(reportReply.latestAt)))events.push({
  id:'report-reply:'+reportReply.latestAt,kind:'report-reply',actionable:false,at:Date.parse(reportReply.latestAt),
  text:t('social.event.reportReply',{count:Number(reportReply.unread)}),target:{type:'my-reports'}});
 return [...new Map(events.map(e=>[e.id,e])).values()].sort((x,y)=>y.at-x.at||x.id.localeCompare(y.id));
}

// #1509: sortable position of a move (time, then server id for the same instant).
export function podiumOrder(at,id){return String(at).padStart(15,'0')+':'+String(id).replace(/^m/,'').padStart(20,'0')}
// #1509: per ranking, the last move read (`read`) and set aside (`aside`) on this device.
// A read that comes back without the newest move (late or partial answer) must not
// present an older one, or that same one later, as new.
const PODIUM_MARKS_MAX=200;
function markPodium(state,events,field){
 const marks={...(state.podium||{})};
 for(const e of events)if(e.group&&e.order&&!(marks[e.group]?.[field]>=e.order))marks[e.group]={...marks[e.group],[field]:e.order};
 const order=mark=>[mark.read||'',mark.aside||''].sort()[1],keys=Object.keys(marks).sort((a,b)=>order(marks[b]).localeCompare(order(marks[a])));
 return keys.length?{...state,podium:Object.fromEntries(keys.slice(0,PODIUM_MARKS_MAX).map(k=>[k,marks[k]]))}:state;
}
export function settlePodium(state,events){
 const upTo=field=>events.filter(e=>e.group&&state.podium?.[e.group]?.[field]>=e.order).map(e=>e.id);
 const read=upTo('read'),aside=upTo('aside');
 return {...state,...(read.length?{seen:[...new Set([...state.seen,...read])].slice(-500)}:{}),
  ...(aside.length?{dismissed:[...new Set([...(state.dismissed||[]),...aside])].slice(-500)}:{})};
}

// #1413: one podium event of the server, read defensively. A #1388 alert (no oldPlace)
// is always a move down; 4 stands for « outside the podium ».
export function podiumMove(event){
 if(typeof event?.id!=='string'||!/^m?\d+$/.test(event.id))return null;
 const scope=event.scope==='chapter'?'chapter':'adventure',group=scope==='chapter'?event.chapterId:event.adventureId;
 if(typeof group!=='string'||!group)return null;
 const place=value=>value===null?4:[1,2,3].includes(value)?value:0;
 const next=place(event.newPlace??null);
 if(!next)return null;
 if(!Object.hasOwn(event,'oldPlace'))return next===1?null:{scope,group,previous:null,next,direction:'down'};
 const previous=place(event.oldPlace??null);
 if(!previous||previous===next)return null;
 return {scope,group,previous,next,direction:next<previous?'up':'down'};
}

// Extra badge units: acceptances not seen yet (everything else is #35's).
export function unseenAcceptedCount(events,seen=[]){
 const read=new Set(seen);
 return events.filter(e=>(e.kind==='friend-accepted'||e.kind==='adventure-podium'||e.kind==='report-reply')&&!read.has(e.id)).length;
}
// Mark the given events read; forget ids that no longer exist (bounded store).
export function markSeen(state,events,ids=events.map(e=>e.id)){
 const live=new Set(events.map(e=>e.id)),read=new Set(ids);
 return {...markPodium(state,events.filter(e=>read.has(e.id)),'read'),seen:[...new Set([...state.seen.filter(id=>live.has(id)),...ids])].slice(-500)};
}

// #1101 (V2): set a notification aside without acting on its object. Ids carry their
// version (request date, challenge id, unread count), so a new event is active again.
export function dismissNotification(state,events,id){
 const live=new Set(events.map(e=>e.id));
 return {...markPodium(state,events.filter(e=>e.id===id),'aside'),dismissed:[...new Set([...(state.dismissed||[]).filter(x=>live.has(x)),id])].slice(-500)};
}
// #1416: the copy kept once a notification leaves the active list (opened or set aside):
// newest read first, 30 days, 50 entries, the same id only once.
export function recordHistory(state,event,now=Date.now()){
 if(!event?.id)return state;
 const entry={id:event.id,kind:event.kind,text:event.text,at:Number(event.at)||0,read:now,...(event.target?{target:event.target}:{}),...(event.move==='up'||event.move==='down'?{move:event.move}:{})};
 // #1509: a podium entry replaces the older entries of the same ranking.
 const group=historyGroup(entry);
 return {...state,history:pruneHistory([entry,...(state.history||[]).filter(h=>h.id!==event.id&&!(group&&historyGroup(h)===group))],now)};
}
// #1509: the ranking a podium entry is about (stored entries have no group, their target names it).
export function historyGroup(entry){
 const target=entry?.kind==='adventure-podium'?entry.target:null;
 return target&&typeof target.id==='string'&&target.id?(target.type==='chapter-podium'?'chapter':'adventure')+':'+target.id:null;
}
export function pruneHistory(history=[],now=Date.now()){
 return history.filter(h=>now-h.read<HISTORY_TTL_MS).slice(0,HISTORY_MAX);
}
// What « Déjà lues » shows: kept entries, minus any that is active again.
// #1509: one entry per ranking, its newest move, and none while that ranking has an active
// card, entries stored before the grouping included. Nothing is erased from the state.
export function readHistory(state,events=[],now=Date.now()){
 const shown=activeNotifications(events,state.dismissed),active=new Set(shown.map(e=>e.id));
 const ranked=new Set(shown.map(e=>e.kind==='adventure-podium'?e.group:null).filter(Boolean));
 const kept=pruneHistory(state.history,now).filter(h=>!active.has(h.id)&&!ranked.has(historyGroup(h)));
 const newest=new Map();
 for(const h of kept){const g=historyGroup(h);if(g&&(!newest.has(g)||newest.get(g).at<h.at))newest.set(g,h)}
 return kept.filter(h=>{const g=historyGroup(h);return !g||newest.get(g)===h});
}
// #1416: a sign-out forgets the history of that account on this device.
export function forgetNotificationHistory(storage,owner){
 if(!owner)return;
 const state=readNotificationState(storage,owner);
 if(!state.history)return;
 const {history,...rest}=state;writeNotificationState(storage,owner,rest);
}
export function activeNotifications(events,dismissed=[]){
 const aside=new Set(dismissed);
 return events.filter(e=>!aside.has(e.id));
}
// Pure: horizontal stroke long enough to set a row aside (vertical scroll and taps keep theirs).
export const DISMISS_SWIPE_MIN=64;
export function isDismissSwipe(dx,dy){return Math.abs(dx)>=DISMISS_SWIPE_MIN&&Math.abs(dx)>1.5*Math.abs(dy)}

const KIND_ICONS={'friend-request':'👥','challenge-received':'⚔','challenge-result':'🏁','friend-accepted':'🤝','adventure-podium':'🏅','report-reply':'✉'};
export function relativeTime(at,now=Date.now(),t=key=>key){
 if(!at)return '';
 const minutes=Math.max(0,Math.floor((now-at)/60000));
 if(minutes<1)return t('social.time.now');
 if(minutes<60)return t('social.time.minutes',{count:minutes});
 const hours=Math.round(minutes/60);if(hours<24)return t('social.time.hours',{count:hours});
 const days=Math.round(hours/24);return days<=1?t('social.time.yesterday'):t('social.time.days',{count:days});
}

// Screen controller: fetches through the existing clients, renders the panel
// list, keeps the read state and refreshes on reconnection. Never shows a toast.
export function createSocialNotifications({doc=globalThis.document,t=key=>key,storage=globalThis.localStorage,getOwner=()=>null,
 fetchFriends,fetchInbox,fetchSent,fetchPodium=async()=>[],reportReply=()=>null,adventureName=()=>null,chapterName=()=>null,questLabel=()=>'',open=()=>{},onChange=()=>{},now=()=>Date.now(),minInterval=30000,dismissible=()=>false}={}){
 let events=[],status='idle',lastFetch=0,pending=null,owner=null,highlight=new Set(),inputs=null,historyOpen=false;
 const state=()=>readNotificationState(storage,owner);
 async function refresh({force=false}={}){
  // #1101: a reload starts before the session is known; the first read for an account
  // (or another account) is never skipped by the interval, nor shows another owner's list.
  const next=getOwner(),changed=next!==owner;owner=next;
  if(changed){events=[];highlight=new Set();status='idle';inputs=null;historyOpen=false}
  if(!owner){events=[];highlight=new Set();status='guest';onChange();return events}
  if(pending)return pending;
  if(!force&&!changed&&now()-lastFetch<minInterval)return events;
  pending=(async()=>{
   const requestedOwner=owner;
   try{
    const [friends,inbox,sent,podium]=await Promise.all([fetchFriends(),fetchInbox(),fetchSent(),fetchPodium({force}).catch(()=>[])]);
    if(getOwner()!==requestedOwner||owner!==requestedOwner)return events;
    const next=trackFriendships(state(),friends||[],now());
    inputs={owner,friends:friends||[],received:inbox?.received||[],sent:sent||[],podium};
    events=deriveSocialEvents({...inputs,accepted:next.accepted,reportReply:reportReply(),adventureName,chapterName,questLabel,t,now:now()});
    const kept=settlePodium(markSeen(next,events,[]),events);
    if(Array.isArray(kept.dismissed)){const live=new Set(events.map(e=>e.id));kept.dismissed=kept.dismissed.filter(id=>live.has(id))}
    writeNotificationState(storage,owner,kept);
    status='ready';lastFetch=now();
   }catch{status=events.length?'stale':'error'}
   finally{pending=null;onChange()}
   return events;
  })();
  return pending;
 }
 function extraCount(){return owner&&owner===getOwner()?unseenAcceptedCount(events,state().seen):0}
 function render(list,{empty,error}={}){
  if(!list)return;
  const current=state(),read=new Set(current.seen),stamp=now(),aside=dismissible();
  const shown=aside?activeNotifications(events,current.dismissed):events;
  list.replaceChildren(...shown.map(event=>{
   const b=doc.createElement('button');b.type='button';b.classList.add('social-hub-item','social-notification');
   b.dataset.notificationId=event.id;b.dataset.kind=event.kind;b.setAttribute('role','listitem');
   const fresh=!read.has(event.id)||highlight.has(event.id);if(fresh)b.classList.add('unread');
   const icon=doc.createElement('span');icon.className='social-hub-icon';icon.setAttribute('aria-hidden','true');
   icon.textContent=KIND_ICONS[event.kind]||'✦';
   const label=doc.createElement('span');label.className='social-hub-label';
   const strong=doc.createElement('strong');strong.textContent=event.text;
   const small=doc.createElement('small');small.textContent=[event.actionable?t('social.toDo'):null,relativeTime(event.at,stamp,t)].filter(Boolean).join(' · ');
   label.append(strong,small);b.append(icon,label);
   // #1413: green up arrow or red down arrow, named for screen readers.
   if(event.move){const arrow=doc.createElement('span');arrow.className='social-podium-move';arrow.dataset.move=event.move;
    arrow.textContent=event.move==='up'?'▲':'▼';arrow.setAttribute('role','img');
    arrow.setAttribute('aria-label',t(event.move==='up'?'social.podiumUp':'social.podiumDown'));b.insertBefore(arrow,label)}
   if(fresh){const chip=doc.createElement('span');chip.className='social-new';chip.textContent=t('social.new');b.append(chip)}
   if(aside){
    // #1101 (V2): opening consults the notification and leaves the active list; a
    // horizontal swipe sets it aside unopened. Neither accepts, declines nor deletes.
    b.addEventListener('click',()=>{dismiss(event.id);open(event)});
    attachDismissSwipe(b,event.id);
    // Accessible equivalent of the swipe: a named « Écarter » button beside the row.
    const row=doc.createElement('div');row.className='social-notification-row';row.setAttribute('role','listitem');b.removeAttribute('role');
    const setAside=doc.createElement('button');setAside.type='button';setAside.className='social-notification-dismiss';setAside.dataset.notificationDismiss=event.id;
    setAside.setAttribute('aria-label',t('social.dismiss',{text:event.text}));setAside.textContent='×';
    setAside.addEventListener('click',()=>{const rows=[...list.querySelectorAll('.social-notification-dismiss')],at=rows.indexOf(setAside);dismiss(event.id);
     const left=list.querySelectorAll('.social-notification-dismiss');(left[Math.min(at,left.length-1)]||list.closest('[role=dialog]')?.querySelector('button'))?.focus()});
    row.append(b,setAside);return row;
   }else b.addEventListener('click',()=>open(event));
   return b;
  }));
  if(aside)list.append(...historyRows(current,stamp));
  if(empty)empty.hidden=!!shown.length||status==='guest'||status==='error';
  // #1416: the empty message is about the active list; the history stays reachable.
  if(error){error.hidden=!(status==='error'||status==='stale');error.textContent=t(status==='stale'?'social.stale':'social.error')}
 }
 // Opening the list reads it; opening « Mes amis » reads acceptances too.
 // Unread items stay highlighted during the current viewing, then read.
 function dismiss(id){const event=events.find(e=>e.id===id);if(!owner||!event)return;writeNotificationState(storage,owner,recordHistory(dismissNotification(state(),events,id),event,now()));onChange()}
 // #1416 (V2): « Déjà lues (n) », folded by default, under the active notifications. An
 // entry opens what it pointed to; it is never dismissed again nor counted on the bell.
 function historyRows(current,stamp){
  const kept=readHistory(current,events,stamp);
  if(!kept.length)return [];
  const row=doc.createElement('div');row.className='social-history-row';row.setAttribute('role','listitem');
  const toggle=doc.createElement('button');toggle.type='button';toggle.className='social-history-toggle';
  toggle.textContent=t('social.history',{count:kept.length});
  toggle.setAttribute('aria-expanded',String(historyOpen));
  const panel=doc.createElement('div');panel.className='social-history';panel.id='socialNotificationsHistory';panel.setAttribute('role','list');panel.hidden=!historyOpen;
  toggle.setAttribute('aria-controls',panel.id);
  toggle.addEventListener('click',()=>{historyOpen=!historyOpen;toggle.setAttribute('aria-expanded',String(historyOpen));panel.hidden=!historyOpen});
  panel.append(...kept.map(entry=>{
   const b=doc.createElement('button');b.type='button';b.classList.add('social-hub-item','social-history-item');
   b.dataset.historyId=entry.id;b.dataset.kind=entry.kind;b.setAttribute('role','listitem');
   const icon=doc.createElement('span');icon.className='social-hub-icon';icon.setAttribute('aria-hidden','true');
   icon.textContent=KIND_ICONS[entry.kind]||'✦';
   const label=doc.createElement('span');label.className='social-hub-label';
   const strong=doc.createElement('strong');strong.textContent=entry.text;
   const small=doc.createElement('small');small.textContent=relativeTime(entry.at,stamp,t);
   label.append(strong,small);b.append(icon,label);
   if(entry.move){const arrow=doc.createElement('span');arrow.className='social-podium-move';arrow.dataset.move=entry.move;
    arrow.textContent=entry.move==='up'?'▲':'▼';arrow.setAttribute('role','img');
    arrow.setAttribute('aria-label',t(entry.move==='up'?'social.podiumUp':'social.podiumDown'));b.insertBefore(arrow,label)}
   b.addEventListener('click',()=>open({...entry,fromHistory:true}));
   return b;
  }));
  row.append(toggle,panel);
  return [row];
 }
 function activeCount(){return owner&&owner===getOwner()?activeNotifications(events,state().dismissed).length:0}
 function attachDismissSwipe(row,id){
  let start=null,swiped=false;
  row.style.touchAction='pan-y';
  row.addEventListener('pointerdown',event=>{start={x:event.clientX,y:event.clientY,id:event.pointerId};swiped=false});
  row.addEventListener('pointermove',event=>{if(!start||event.pointerId!==start.id)return;const dx=event.clientX-start.x;if(Math.abs(dx)>Math.abs(event.clientY-start.y))row.style.transform='translateX('+dx+'px)'});
  const end=event=>{
   if(!start||event.pointerId!==start.id)return;
   const dx=event.clientX-start.x,dy=event.clientY-start.y;start=null;row.style.transform='';
   if(event.type==='pointerup'&&isDismissSwipe(dx,dy)){swiped=true;dismiss(id)}
  };
  row.addEventListener('pointerup',end);row.addEventListener('pointercancel',end);
  // The click that ends a swipe never opens the notification.
  row.addEventListener('click',event=>{if(!swiped)return;swiped=false;event.preventDefault();event.stopImmediatePropagation()},true);
 }
 function markAllSeen(){if(!owner)return;const read=new Set(state().seen);highlight=new Set(events.filter(e=>!read.has(e.id)).map(e=>e.id));writeNotificationState(storage,owner,markSeen(state(),events));onChange()}
 function markKindSeen(kind){if(!owner)return;writeNotificationState(storage,owner,markSeen(state(),events,events.filter(e=>e.kind===kind).map(e=>e.id)));onChange()}
 // #1101: called by the V2 bell: picks up a session that became known after boot.
 function syncOwner(){if(getOwner()!==owner)void refresh()}
 // #1415: derive again from the last reads and what the page already knows, no network.
 function recompute(){
  if(!owner||owner!==getOwner()||!inputs||inputs.owner!==owner)return events;
  events=deriveSocialEvents({...inputs,accepted:state().accepted,reportReply:reportReply(),adventureName,chapterName,questLabel,t,now:now()});
  onChange();return events;
 }
 return {recompute,refresh,extraCount,render,markAllSeen,markKindSeen,dismiss,activeCount,syncOwner,events:()=>events,status:()=>status};
}
