import {formatDailyDate} from './daily-view.js';
import {addDays} from '../campaign/daily-challenge.js';
import {createPodium} from './podium.js';

// V2 morning recap: at the first opening of a Paris day, a signed-in player sees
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
    if(top.length)card.append(createPodium(document,top.map(row=>({...row,place:row.rank})),{value:row=>formatDuration(row.score),t}));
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
export function setupDailyMorning({document,storage,context,readBoard,pushOffer=null,t,locale,formatDuration,onPlay=()=>{},onClosed=()=>{}}){
  let scope=null,busy=false,overlay=null,opener=null,pending=null;
  const keyFor=owner=>MORNING_KEY+':'+owner;
  const seen=(owner,day)=>{try{return storage.getItem(keyFor(owner))===day}catch{return false}};
  const mark=(owner,day)=>{try{storage.setItem(keyFor(owner),day)}catch{}};
  function close(){
    if(!overlay)return;
    overlay.remove();overlay=null;pushOffer?.releaseOffer();
    if(opener?.isConnected)opener.focus({preventScroll:true});
    onClosed();
  }
  async function show(board,c){
    const recap=createMorningRecap(document,board,{t,locale,formatDuration,onClose:close,onPlay});
    const offered=pushOffer?await pushOffer.morningOffer(recap.push).catch(()=>false):false;
    const latest=context();
    if(latest.owner!==c.owner||latest.client!==c.client||!latest.safe||overlay){if(offered)pushOffer.releaseOffer();return false}
    // Nothing to tell and nothing to offer: no pop-up for a bare « Jouer ».
    if(!morningHasResults(board)&&!offered){mark(c.owner,c.day);return true}
    mark(c.owner,c.day);
    opener=document.activeElement;overlay=recap.root;document.body.append(recap.root);recap.focus();
    return true;
  }
  async function wake(){
    const c=context();
    if(scope?.owner!==c.owner||scope?.client!==c.client){
      close();scope={owner:c.owner,client:c.client};busy=false;pending=null;
    }
    if(!c.owner||!c.day||!c.enabled||overlay||busy||seen(c.owner,c.day))return;
    if(c.localToday&&c.localToday!=='open'){mark(c.owner,c.day);return}
    if(!c.safe)return;
    busy=true;const requestScope=scope;
    try{
      let board=pending?.day===c.day?pending.board:null;
      if(!board){
        const today=await readBoard(c.day);
        if(scope!==requestScope)return;
        // Already started, finished or abandoned today (any device): yesterday can wait.
        if(today?.my_run){mark(c.owner,c.day);return}
        board=await readBoard(addDays(c.day,-1));
        if(scope!==requestScope)return;
      }
      pending=null;
      if(!await show(board,c))pending={day:c.day,board};
    }catch{
      // A transport error leaves the day open: the next foreground visit tries again.
    }finally{if(scope===requestScope)busy=false}
  }
  return {wake,close,open:()=>!!overlay};
}
