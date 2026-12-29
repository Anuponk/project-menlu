import {escapeDaily,formatDailyDate,formatWeekRange,formatDayRange,renderDailyBoard} from './daily-view.js';
import {addDays} from '../campaign/daily-challenge.js';
import {createPodium} from './podium.js';

// #1101: « La semaine est terminée ! » — shown once per account after the Monday
// 0 h (Paris) closure, on Mon ciel. Frozen podium of cumulated official times and
// the personal rank when ranked; a week without podium invents nothing.
export function createWeekClosure(document,recap,{t,locale,formatDuration,onClose,onPlay}) {
  const board=recap.board||{},top=Array.isArray(board.top)?board.top:[];
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const root=el('div');root.classList.add('daily-celebration','daily-closure');
  root.id='dailyWeekClosure';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','dailyClosureTitle');
  const card=el('div');card.classList.add('daily-celebration-card','daily-closure-card');
  const close=el('button','daily-closure-close','\u00d7');
  close.type='button';close.setAttribute('aria-label',t('app.close'));close.dataset.action='close';
  const art=document.createElementNS?document.createElementNS('http://www.w3.org/2000/svg','svg'):el('span');
  art.setAttribute('class','daily-closure-art');art.setAttribute('viewBox','0 0 160 64');art.setAttribute('aria-hidden','true');
  if(document.createElementNS){
    const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    line.setAttribute('points','8,58 44,44 80,52 120,16 152,50');art.append(line);
    for(const [x,y] of [[8,58],[44,44],[80,52],[120,16],[152,50]]){const star=document.createElementNS('http://www.w3.org/2000/svg','circle');star.setAttribute('cx',x);star.setAttribute('cy',y);star.setAttribute('r',x===120?5:4);art.append(star)}
  }
  const title=el('h2','',t('daily.closureTitle'));title.id='dailyClosureTitle';
  const period=el('p','daily-closure-period',formatDayRange(recap.day,addDays(recap.day,6),locale()));
  card.append(close,art,title,period);
  // #1324: a week ranked from the first finished challenge shows « 7/7 · 12:40 ».
  const counted=board.rule==='count';
  const value=row=>counted&&Number.isInteger(row.completed)?t('v2.compWeekValue',{completed:row.completed,required:7,time:formatDuration(row.score)}):formatDuration(row.score);
  const rank=Number(board.me?.rank);
  if(rank>0)card.append(el('p','daily-closure-rank',t('daily.closureRank',{rank:t('daily.ordinal',{count:rank},{type:'ordinal'})})));
  if(top.length){
    card.append(createPodium(document,top.map(row=>({...row,place:row.rank})),{value,t,players:false}));
    card.append(el('p','daily-closure-note',t(counted?'daily.closureCountNote':'daily.closureNote')));
  }else card.append(el('p','daily-closure-note',t(counted?'daily.closureCountEmpty':'daily.closureEmpty')));
  const play=el('button','daily-closure-play',t('daily.closurePlay'));play.type='button';play.dataset.action='play';
  card.append(play);root.append(card);
  root.addEventListener('click',event=>{
    const action=event.target.closest('button')?.dataset.action;
    if(action==='close'||event.target===root)onClose();
    if(action==='play'){onClose();onPlay()}
  });
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose()}
    if(event.key==='Tab'){
      const buttons=[close,play],index=buttons.indexOf(document.activeElement);
      if(event.shiftKey&&index<=0){event.preventDefault();play.focus()}
      else if(!event.shiftKey&&index===buttons.length-1){event.preventDefault();close.focus()}
    }
  });
  return {root,focus:()=>play.focus({preventScroll:true})};
}

// One latest recap per account. Keep a received recap until the player returns to
// an idle sky, including when a request finishes late.
// #1393: read() no longer consumes it; seen(recap) acknowledges it once displayed,
// or refused by the screen. A lost answer, a reload or a changed session only costs
// another read (at most READ_ATTEMPTS per account and day), never the recap itself.
export const READ_ATTEMPTS=3;
export function setupDailyRecaps({document,context,read,seen=async()=>{},t,locale,formatDuration,openBoard,celebrate,ownerChanged,playDaily=()=>{},accept=()=>true,onClosed=()=>{}}) {
  let scope=null,attempted=null,failures={key:null,count:0},busy=false,pending=null,overlay=null,opener=null;
  // Acknowledged at most once; a failure only means the recap may come back later.
  const acknowledge=recap=>{try{Promise.resolve(seen(recap)).catch(()=>{})}catch{}};
  const close=()=>{
    const was=!!overlay;
    overlay?.remove();overlay=null;
    if(opener?.isConnected)opener.focus({preventScroll:true});
    if(was)onClosed();
  };
  function show(recap) {
    if(recap.kind==='week_closure'){
      const closure=createWeekClosure(document,recap,{t,locale,formatDuration,onClose:close,onPlay:playDaily});
      opener=document.activeElement;overlay=closure.root;document.body.append(closure.root);closure.focus();
      acknowledge(recap);celebrate?.();
      return;
    }
    const weekly=recap.kind==='week',board=recap.board;
    const card=document.createElement('div');
    card.classList.add('daily-celebration','daily-recap');
    const place=Number(board.general?.me?.rank);
    if(place>0&&place<=3)card.classList.add('daily-recap-podium');
    card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');
    card.setAttribute('aria-labelledby','dailyRecapTitle');
    const title=t(weekly?'daily.recapWeek':'daily.recapDay');
    const date=weekly?formatWeekRange(recap.day,addDays(recap.day,6),{t,locale:locale()}):formatDailyDate(recap.day,locale());
    card.innerHTML='<div class="daily-celebration-card"><div class="daily-celebration-glow" aria-hidden="true">✦</div>'+
      '<h2 id="dailyRecapTitle">'+escapeDaily(title)+'</h2><p>'+escapeDaily(date)+'</p>'+
      '<div class="daily-tabs" role="tablist" aria-label="'+escapeDaily(t('daily.boards'))+'">'+
      '<button type="button" role="tab" data-scope="general" aria-selected="true" aria-controls="dailyRecapBoard">'+escapeDaily(t('daily.general'))+'</button>'+
      '<button type="button" role="tab" data-scope="friends" aria-selected="false" aria-controls="dailyRecapBoard">'+escapeDaily(t('daily.friends'))+'</button></div>'+
      '<div id="dailyRecapBoard" role="tabpanel" aria-live="polite"></div><div class="social-actions">'+
      '<button type="button" data-action="board">'+escapeDaily(t('daily.recapBoard'))+'</button>'+
      '<button type="button" data-action="close">'+escapeDaily(t('daily.close'))+'</button></div></div>';
    const render=selected=>{
      for(const tab of card.querySelectorAll('[data-scope]'))tab.setAttribute('aria-selected',String(tab.dataset.scope===selected));
      card.querySelector('#dailyRecapBoard').innerHTML=renderDailyBoard(board[selected],{scope:selected,weekly,t,formatDuration});
    };
    card.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(button?.dataset.scope)render(button.dataset.scope);
      if(button?.dataset.action==='close')close();
      if(button?.dataset.action==='board'){close();void openBoard(recap)}
    });
    card.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}
      if(event.key==='Tab'){
        const buttons=[...card.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
        if(event.shiftKey&&index<=0){event.preventDefault();buttons.at(-1).focus()}
        else if(!event.shiftKey&&index===buttons.length-1){event.preventDefault();buttons[0].focus()}
      }
    });
    opener=document.activeElement;overlay=card;render('general');
    document.body.append(card);card.querySelector('[data-action="close"]').focus({preventScroll:true});
    acknowledge(recap);celebrate?.();
  }
  function sync(c=context()) {
    if(scope?.owner!==c.owner||scope?.client!==c.client){
      close();scope={owner:c.owner,client:c.client};attempted=null;failures={key:null,count:0};pending=null;busy=false;
      ownerChanged?.();
    }
  }
  async function wake() {
    const c=context(),key=c.owner?c.owner+':'+c.day:null;
    sync(c);
    if(!key||!c.safe||overlay)return;
    if(pending){const recap=pending;pending=null;show(recap);return}
    if(busy||attempted===key)return;
    attempted=key;busy=true;
    const requestScope=scope;
    try {
      const recap=await read();
      if(scope!==requestScope)return;
      const latest=context();
      if(latest.owner!==c.owner||latest.client!==c.client)return;
      if(!recap||!['day','week','week_closure'].includes(recap.kind)||!recap.board?.final)return;
      // Refused by this screen (#1151): consumed silently, as before.
      if(!accept(recap)){acknowledge(recap);return}
      if(latest.safe)show(recap);else pending=recap;
    } catch {
      // Nothing was consumed: a later event (Mon ciel, foreground) may read again,
      // a few times per account and day. Never a timer, never polling.
      if(scope===requestScope){if(failures.key!==key)failures={key,count:0};if(++failures.count<READ_ATTEMPTS)attempted=null}
    } finally {if(scope===requestScope)busy=false}
  }
  return {wake,sync};
}
