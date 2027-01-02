import {createPodium,previousGridMark} from './podium.js';
import { createTranslator } from './i18n.js';
import { companionsAhead, comparisonPodium, comparisonRows } from './companions.js';

const fr = createTranslator().t;

// One compact podium travels with the existing victory surface (#682).
// Its slot is reserved from the first frame: loading, empty, offline and ready
// states share one geometry, so the late board never moves other zones.
// #851: the status of the current run, with its proven cause only.
export function rankingVerdict(reason,excluded,t=fr){
 if(reason==='cooldown')return t('ranking.verdictCooldown');
 if(reason==='not_qualifying')return t('ranking.verdictNotQualifying');
 if(reason==='not_better')return t('ranking.verdictNotBetter');
 if(reason==='improved')return t('ranking.verdictImproved');
 if(excluded||reason==='unknown')return t('ranking.verdictExcluded');
 return null;
}
// #1389: without a place, say why when the server knows it (the last finished run
// on this grid was refused), or at least that the personal record is not ranked.
// Right after a victory, the verdict of that very run (data.reason) already speaks.
export function unrankedKey(data,personalBest){
 if(!data?.reason&&data?.participating!==false){
  if(data?.personalReason==='cooldown')return 'ranking.unrankedCooldown';
  if(data?.personalReason==='not_qualifying')return 'ranking.unrankedNotQualifying';
  if(Number.isSafeInteger(personalBest))return 'ranking.recordUnranked';
 }
 return 'ranking.noCompetitiveTime';
}
// #984: a victory capture stays durable in the ranking outbox until the server
// answers. A transient failure is « still syncing », never a definitive failure:
// failed is shown only after RANKING_FAILED_AFTER consecutive failures for this
// view's capture; one early retry (RANKING_QUICK_RETRY_MS) shortens a blip, the
// existing 30 s wake and the online event do the rest (no new polling).
export const RANKING_FAILED_AFTER=3,RANKING_QUICK_RETRY_MS=5000;
// #1371: mergedElsewhere(owner) tells a guest merged into an account (in another
// browser) from a withdrawal by choice, asked only for a « withdrawn » board.
export function createRankingView({client,getContext,format,document=globalThis.document,onUpdate=()=>{},onGroups=null,t=fr,setTimer=(fn,ms)=>setTimeout(fn,ms),mergedElsewhere=null,loadCompanions=null}={}){
 const root=document.createElement('section');root.className='ranking';root.hidden=true;root.setAttribute('aria-label',t('ranking.board'));
 let generation=0,quest=null,owner=null,connection=null,operation=null,improvedForView=false,excludedForView=false,reasonForView=null,personalBest=null,animated=false,review=false,readBoard=null,failures=0;
 const reduced=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function clear(){generation++;root.hidden=true;root.replaceChildren();delete root.dataset.state;delete root.dataset.sync;delete root.dataset.rankingQuest;delete root.dataset.rankingRevision;failures=0;quest=null;improvedForView=false;excludedForView=false;reasonForView=null;personalBest=null;animated=false;review=false;readBoard=null}
 function element(tag,className,text){const e=document.createElement(tag);e.className=className;e.textContent=text;return e}
 function skeleton(){
  const list=element('ol','ranking-podium ranking-podium-skeleton','');list.setAttribute('aria-hidden','true');
  for(const position of [1,2,3])list.append(element('li','ranking-step-skeleton ranking-step-'+position,''));
  return list;
 }
 // Pending/offline/error: same podium footprint, neutral message, no rank claim.
 function status(text,state='pending',sync=null){
  root.dataset.state=state;if(sync)root.dataset.sync=sync;else delete root.dataset.sync;
  const message=element('p','ranking-status',text);message.setAttribute('role','status');
  root.replaceChildren(skeleton(),message);
  onUpdate({state,quest});
 }
 function rows(data){
  root.dataset.state='ready';delete root.dataset.sync;failures=0;root.replaceChildren();
  // Old backends return a window: never infer missing leaders or a total.
  const players=(data.top??data.rows??[]).filter(r=>r.position<=3).sort((a,b)=>a.position-b.position),marks=data.companions??[],mine=data.personal??data.rows?.find(r=>r.mine);
  // #974: shared LUMEN podium (2–1–3 steps, celestial medallions), compact on the victory screen.
  // #1580: the podium of the comparison, the head of the list that follows it. Ranks stay official.
  const top=comparisonPodium(comparisonRows(players,marks)).top,ahead=companionsAhead(mine,marks);
  const list=createPodium(document,top,{value:row=>format(row.score),t});
  for(const li of list.children){const row=top.find(r=>String(r.position)===li.dataset.position);if(row?.virtual)li.append(element('small','ranking-virtual',t('ranking.echo')))}
  root.append(list);
  const card=element('div','ranking-personal','');
  if(mine&&(mine.position>3||!top.some(r=>r.mine))){card.classList.add('ranking-mine');card.dataset.position=mine.position;card.append(element('strong','',t(ahead?'ranking.yourOfficialPlace':'ranking.yourPlace',{place:t('ranking.ordinal',{count:mine.place},{type:'ordinal'})})),element('span','ranking-time',format(mine.score)));
   const kept=previousGridMark(document,mine,t);if(kept)card.append(kept);
   const third=top.find(r=>r.position===3);if(third&&mine.score>third.score)card.append(element('small','',t('ranking.toPodium',{time:format(mine.score-third.score)})));
  }else if(!mine)card.append(element('span','',t(unrankedKey(data,personalBest))));
  // #761: a victory the server refused is never shown as if the podium were its result.
  // #974: one tap from the retained quest podium to its adventure ranking:
  // a small icon inside the personal card, outside the swipe area, no extra height.
  let groups=null;
  if(onGroups&&quest?.packId){const q=quest,b=groups=element('button','ranking-groups','🏆');b.type='button';b.setAttribute('aria-label',t('groupRanking.title'));b.title=t('groupRanking.title');b.onclick=()=>onGroups(q,b)}
  const bare=!card.childNodes.length;
  if(!bare&&groups)card.append(groups);
  if(!bare)root.append(card);
  // #851: the private record and the best ranked time are different facts.
  if(Number.isSafeInteger(personalBest)&&mine&&Number.isSafeInteger(mine.score)&&personalBest!==mine.score){
   const compare=element('p','ranking-compare','');compare.dataset.personal=String(personalBest);compare.dataset.ranked=String(mine.score);
   compare.append(element('span','',t('ranking.personalRecord',{time:format(personalBest)})),element('span','',t('ranking.bestRanked',{time:format(mine.score)})));
   if(bare&&groups){compare.append(groups);groups=null}
   root.append(compare);
  }
  if(bare&&groups){card.classList.add('ranking-personal-bare');card.append(groups);root.append(card)}
  const verdict=rankingVerdict(data.reason,data.excluded,t);
  if(verdict){const p=element('p','ranking-excluded',verdict);p.dataset.reason=data.reason||'excluded';root.append(p)}
  if(!data.participating)root.append(element('p','ranking-note',data.merged?t('ranking.mergedElsewhere'):data.withdrawn?t('ranking.withdrawing'):t('ranking.account')));
  if(!animated&&!reduced()){
   [...list.children].forEach((e,i)=>e.animate?.([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:450,delay:i*300,easing:'ease-out',fill:'backwards'}));
   list.querySelector('.ranking-mine')?.animate?.([{boxShadow:'0 0 0 0 rgba(255,225,160,0)'},{boxShadow:'0 0 22px 4px rgba(255,225,160,.75)'},{boxShadow:'0 0 12px 2px rgba(255,225,160,.45)'}],{duration:1400,delay:900,fill:'forwards'});
   animated=true;
  }
  onUpdate({state:'ready',quest,data});
 }
 async function refresh(results=[],{background=false}={}){
  const token=generation,q=quest;if(!q||getContext().owner!==owner||getContext().client!==connection)return;
  // #995 Free-first: the 30 s wake re-reads a ready podium only when a capture settled.
  if(background&&root.dataset.state==='ready'&&!results?.length)return;
  try{
   // Reconnect/timer updates must not replace a still-pending result with an old board.
   if(!review&&operation&&client.entries?.(owner).some(e=>e.operationId===operation)){
    status(t('ranking.syncing'),'pending','syncing');return;
   }
   const data=await (readBoard?readBoard(q):client.board(q));
   const companions=loadCompanions?await Promise.resolve().then(()=>loadCompanions(q,data)).then(list=>Array.isArray(list)?list:[],()=>[]):[];
   let merged=false;
   if(data?.participating===false&&data?.withdrawn===true&&typeof mergedElsewhere==='function')merged=await Promise.resolve().then(()=>mergedElsewhere(owner)).then(v=>v===true,()=>false);
   if(token===generation&&quest===q&&getContext().owner===owner&&getContext().client===connection){
    const captured=operation?client.takeResult?.(operation):null;
    improvedForView=improvedForView||!!captured?.improved||(!operation&&results.some(r=>r?.questId===q.id&&r.improved));
    excludedForView=excludedForView||captured?.status==='ineligible'||captured?.status==='refused'||captured?.status==='membership_required'; // #962
    reasonForView=captured?.reason??reasonForView;
    rows({...data,companions,merged,improved:improvedForView,excluded:excludedForView,reason:reasonForView});
   }
  }catch{if(token===generation)status(globalThis.navigator?.onLine===false?(review?t('ranking.offline'):t('ranking.offlineSaved')):(review?t('ranking.unavailable'):t('ranking.syncPending')),globalThis.navigator?.onLine===false?'offline':review?'error':'pending')}
 }
 function show(q,operationId=null,options={}){clear();root.setAttribute('aria-label',t('ranking.board'));quest=q;root.dataset.rankingQuest=q.id;root.dataset.rankingRevision=String(q.gridRevision??0);operation=operationId;personalBest=Number.isSafeInteger(options.personalBest)?options.personalBest:null;readBoard=typeof options.readBoard==='function'?options.readBoard:null;owner=getContext().owner;connection=getContext().client;root.hidden=false;const token=generation;
  // #695 review: read the board only; nothing is flushed or animated.
  if(options.review){review=true;animated=true;status(t('ranking.loading'));void refresh();return}
  status(t('ranking.loading'));
  // Do not silently show an old confirmed podium when this victory failed to sync.
  void client.flush().then(async results=>{
   if(operation&&typeof client.entries==='function'&&client.entries(owner).some(e=>e.operationId===operation)){
    if(quest===q&&generation===token)status(t('ranking.syncing'),'pending','syncing');
    return;
   }
   await refresh(results);
  }).catch(error=>{
   if(quest!==q||generation!==token)return;
   // An unrelated failed capture cannot hide this operation's terminal receipt.
   if(operation&&error?.results?.some(r=>r.operationId===operation&&['confirmed','ineligible','refused','membership_required'].includes(r.status))){void refresh(error.results);return}
   if(quest===q&&generation===token)noteFailure();
  })}
 // A capture that could not be sent yet: offline, retrying (transient) or failed
 // (still failing after RANKING_FAILED_AFTER tries). Never a rank claim.
 function noteFailure(){
  if(!quest||review||root.dataset.state==='ready')return;
  failures++;
  if(globalThis.navigator?.onLine===false){status(t('ranking.offlineSaved'),'offline','offline');return}
  if(failures>=RANKING_FAILED_AFTER){status(t('ranking.syncError'),'pending','failed');return}
  status(t('ranking.syncing'),'pending','retrying');
  if(failures===1){const token=generation;setTimer(()=>{if(token!==generation||root.dataset.state==='ready')return;void client.flush().then(results=>refresh(results)).catch(error=>{if(token!==generation)return;if(operation&&error?.results?.some(r=>r.operationId===operation&&['confirmed','ineligible','refused','membership_required'].includes(r.status))){void refresh(error.results);return}noteFailure()})},RANKING_QUICK_RETRY_MS)}
 }
 function mount(){if(owner&&(getContext().owner!==owner||getContext().client!==connection)){clear();return}const slot=document.getElementById('skyRevealPodium'),sky=document.getElementById('skyRevealResults'),normal=document.getElementById('successRecord');const visibleSky=sky&&!sky.hidden&&!document.getElementById('skyReveal')?.hidden;if(visibleSky&&slot)slot.prepend(root);else if(visibleSky)document.getElementById('skyRevealRecord')?.after(root);else normal?.after(root)}
 return {show,refresh,clear,mount,root,noteFailure};
}
