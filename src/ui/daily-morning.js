import {formatDailyDate} from './daily-view.js';
import {addDays} from '../campaign/daily-challenge.js';
import {createPodium} from './podium.js';
import {withTimeout} from './daily-popups.js';

// V2 morning recap: at the first visit of a Paris day (start-up or return to a page
// kept alive, #1323), a signed-in player sees
// yesterday's Défi du jour (own result and podium), an invitation to enable the
// reminder on this device, then « Jouer le défi du jour ». Shown at most once per
// account, device and Paris day, and never once today's daily is started or done.
export const MORNING_KEY='lumenDailyMorningV1';

// Yesterday's own line: completed (time and rank when ranked), unfinished or missed.
export function morningLine(board,{t,formatDuration}){
  const run=board?.my_run,me=board?.general?.me;
  if(me&&Number.isFinite(Number(me.score))){
    const time=formatDuration(me.score),rank=Number(me.rank),total=Number(board.general?.participants);
    if(rank>0&&total>0)return t('daily.morningRanked',{time,rank:t('daily.ordinal',{count:rank},{type:'ordinal'}),total});
    return t('daily.morningDone',{time});
  }
  // A completed catch-up run is timed but not ranked.
  if(run?.status==='completed'&&Number.isFinite(Number(run.score)))return t('daily.morningDone',{time:formatDuration(run.score)});
  return t(run?.status?'daily.morningUnfinished':'daily.morningMissed');
}

// Results are shown when the day had a podium or the player took part; otherwise the
// recap keeps only the reminder band and « Jouer » (an empty day invents nothing).
export const morningHasResults=board=>!!board&&((Array.isArray(board.general?.top)&&board.general.top.length>0)||!!board.my_run);

export function createMorningRecap(document,board,{t,locale,formatDuration,onClose,onPlay}){
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const root=el('div');root.classList.add('daily-celebration','daily-closure','daily-morning');
  root.id='dailyMorningRecap';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','dailyMorningTitle');
  const card=el('div');card.classList.add('daily-celebration-card','daily-closure-card','daily-morning-card');
  const close=el('button','daily-closure-close','×');
  close.type='button';close.setAttribute('aria-label',t('app.close'));close.dataset.action='close';
  card.append(close);
  if(morningHasResults(board)){
    const title=el('h2','',t('daily.morningTitle'));title.id='dailyMorningTitle';
    card.append(title,el('p','daily-closure-period',formatDailyDate(board.day,locale())));
    const mine=el('p','daily-closure-rank',morningLine(board,{t,formatDuration}));mine.classList.add('daily-morning-mine');
    card.append(mine);
    const top=Array.isArray(board.general?.top)?board.general.top:[];
    if(top.length)card.append(createPodium(document,top.map(row=>({...row,place:row.rank})),{value:row=>formatDuration(row.score),t,players:false}));
    if(!board.final)card.append(el('p','daily-closure-note',t('daily.morningProvisional')));
  }else{
    const title=el('h2','',t('daily.morningTodayTitle'));title.id='dailyMorningTitle';
    card.append(title);
  }
  const push=el('div','daily-morning-push');
  const play=el('button','daily-closure-play',t('daily.closurePlay'));play.type='button';play.dataset.action='play';
  card.append(push,play);root.append(card);
  root.addEventListener('click',event=>{
    const action=event.target.closest?.('button')?.dataset.action;
    if(action==='close'||event.target===root)onClose();
    if(action==='play'){onClose();onPlay()}
  });
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose()}
    if(event.key==='Tab'){
      const buttons=[...root.querySelectorAll('button')].filter(b=>!b.hidden&&!b.closest('[hidden]'));
      const index=buttons.indexOf(document.activeElement);
      if(event.shiftKey&&index<=0){event.preventDefault();buttons.at(-1)?.focus()}
      else if(!event.shiftKey&&index===buttons.length-1){event.preventDefault();buttons[0]?.focus()}
    }
  });
  return {root,push,focus:()=>play.focus({preventScroll:true})};
}

// Free-first: at most two bounded reads per account, device and Paris day (today's own
// run, then yesterday's board), none when this device already knows today is started.
// context(): {owner,client,day,safe,enabled,localToday:'open'|'started'|'done'}.
// wake() tells the scheduler (daily-popups.js) what happened: 'done' (settled for this
// day, the closure may follow), 'open', 'wait' (Mon ciel not free) or 'retry' (a read
// failed; nothing is marked as seen).
export const PENDING_BOARD_MS=5*60_000;
export function setupDailyMorning({document,storage,context,readBoard,pushOffer=null,t,locale,formatDuration,onPlay=()=>{},onClosed=()=>{},now=()=>Date.now()}){
  let scope=null,busy=false,overlay=null,overlayDay=null,opener=null,pending=null;
  const keyFor=owner=>MORNING_KEY+':'+owner;
  const seen=(owner,day)=>{try{return storage.getItem(keyFor(owner))===day}catch{return false}};
  const mark=(owner,day)=>{try{storage.setItem(keyFor(owner),day)}catch{}};
  function dismiss(){
    if(!overlay)return false;
    overlay.remove();overlay=null;overlayDay=null;pushOffer?.releaseOffer();
    if(opener?.isConnected)opener.focus({preventScroll:true});
    return true;
  }
  function close(){if(dismiss())onClosed()}
  // The band is an extra: a read that never answers must not hold the recap back.
  async function offerBand(host){
    if(!pushOffer)return false;
    const offer=Promise.resolve(pushOffer.morningOffer(host));
    try{return await withTimeout(offer)}
    catch{offer.then(late=>{if(late)pushOffer.releaseOffer()},()=>{});return false}
  }
  async function show(board,c){
    const recap=createMorningRecap(document,board,{t,locale,formatDuration,onClose:close,onPlay});
    const offered=await offerBand(recap.push);
    const latest=context();
    if(latest.owner!==c.owner||latest.client!==c.client||latest.day!==c.day||!latest.enabled||!latest.safe||overlay){if(offered)pushOffer.releaseOffer();return false}
    // Nothing to tell and nothing to offer: no pop-up for a bare « Jouer ».
    if(!morningHasResults(board)&&!offered){mark(c.owner,c.day);return true}
    opener=document.activeElement;overlay=recap.root;overlayDay=c.day;document.body.append(recap.root);
    mark(c.owner,c.day);recap.focus();
    return true;
  }
  function sync(c=context()){
    if(scope?.owner!==c.owner||scope?.client!==c.client){
      close();scope={owner:c.owner,client:c.client};busy=false;pending=null;
    }
  }
  async function wake(){
    let c=context();
    sync(c);
    if(!c.owner||!c.day||!c.enabled)return 'done';
    // A recap left open overnight gives way to the new day's; they never queue up.
    if(overlay&&overlayDay!==c.day){dismiss();c=context()}
    if(overlay)return 'open';
    if(busy)return 'wait';
    if(seen(c.owner,c.day))return 'done';
    if(c.localToday&&c.localToday!=='open'){mark(c.owner,c.day);return 'done'}
    if(!c.safe)return 'wait';
    busy=true;const requestScope=scope;
    try{
      // A board kept while Mon ciel was not free is only trusted for a few minutes:
      // today's challenge may have been started on another device since.
      const age=pending?now()-pending.at:0;
      let board=pending?.day===c.day&&age>=0&&age<PENDING_BOARD_MS?pending.board:null,at=pending?.at;
      if(!board){
        pending=null;
        const today=await withTimeout(readBoard(c.day));
        if(scope!==requestScope)return 'wait';
        // Already started, finished or abandoned today (any device): yesterday can wait.
        if(today?.my_run){mark(c.owner,c.day);return 'done'}
        board=await withTimeout(readBoard(addDays(c.day,-1)));at=now();
        if(scope!==requestScope)return 'wait';
      }
      pending=null;
      // Started here while the reads were under way: nothing to announce any more.
      const local=context();
      if(local.day===c.day&&local.localToday&&local.localToday!=='open'){mark(c.owner,c.day);return 'done'}
      if(await show(board,c))return overlay?'open':'done';
      pending={day:c.day,board,at};
      return 'wait';
    }catch{
      // A transport error leaves the day open: the scheduler tries again.
      return scope===requestScope?'retry':'wait';
    }finally{if(scope===requestScope)busy=false}
  }
  return {wake,sync,close,open:()=>!!overlay};
}
