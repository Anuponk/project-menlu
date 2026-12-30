// #1570 « Mes défis » : un seul historique pour les défis envoyés et relevés.
// Lecture seule des contrats existants : la liste des défis créés (#18/#889), la boîte
// de réception des défis ciblés (#35) et les défis relevés (lumen_list_played_challenges_v1,
// absent d'un serveur plus ancien). Le verdict reste celui de duel-view (#896) ; aucun
// score n'est déduit d'une partie inachevée.
import {duelFromChallenge,duelFromSentRow,duelOutcome,duelPerformance,participantForRecipient} from './duel-view.js';

export const ARCHIVE_AFTER_DAYS=30;
export const ARCHIVE_LIMIT=200;
export const FINISHED_PAGE=10;
const DAY=86400e3;
const when=value=>{const n=Date.parse(value||'');return Number.isFinite(n)?n:0};
const status=value=>String(value||'pending').toLowerCase();
const closed=value=>['completed','abandoned'].includes(status(value));
const newestFirst=(a,b)=>b.at-a.at||String(a.key).localeCompare(String(b.key));

// Une invitation envoyée sans aucune participation, ni commencée ni terminée, est rangée
// dans « Archivés » à la main ou au bout de 30 jours ; elle revient dès qu'un joueur la relève.
export function archiveState(row,marks={},now=Date.now()){
 if((row?.participants||[]).length)return null;
 const mark=marks[row?.challenge_id];
 if(mark==='a')return 'manual';
 if(mark==='k')return null;
 return now-when(row?.created_at)>=ARCHIVE_AFTER_DAYS*DAY&&when(row?.created_at)>0?'auto':null;
}

export function buildChallengeHistory({sent=[],inbox=null,played=null,details=new Map(),marks={},now=Date.now()}={}){
 const entries=[],own=new Set((sent||[]).map(r=>r.challenge_id)),invites=new Map();
 for(const inv of inbox?.sent||[])invites.set(inv.challenge_id,[...(invites.get(inv.challenge_id)||[]),inv]);
 for(const row of sent||[]){
  const id=row.challenge_id,parts=Array.isArray(row.participants)?row.participants:[],asked=invites.get(id)||[];
  if(!parts.length){
   const names=asked.map(i=>String(i.recipient||'').trim()).filter(Boolean),archived=archiveState(row,marks,now);
   entries.push({key:'s:'+id,challengeId:id,direction:'sent',name:names.join(', '),quest:row,state:'pending',
    duel:duelFromSentRow(row,{name:names[0]||'',status:'pending'}),section:archived?'archived':'waiting',archived,unanswered:true,
    at:when(row.created_at),openable:false});
   continue;
  }
  parts.forEach((p,index)=>{
   const duel=duelFromSentRow(row,p),done=closed(p.status);
   entries.push({key:'s:'+id+'|'+index,challengeId:id,direction:'sent',name:String(p.name||''),quest:row,duel,state:duelOutcome(duel).state,
    section:done?'finished':'waiting',at:done?when(p.completed_at)||when(row.created_at):when(row.created_at),openable:done});
  });
  // Une personne invitée qui n'a pas encore joué, sur un défi déjà relevé par d'autres.
  for(const inv of asked)if(status(inv.status)==='pending'&&!participantForRecipient(inv,row))
   entries.push({key:'s:'+id+'~'+inv.recipient,challengeId:id,direction:'sent',name:String(inv.recipient||''),quest:row,state:'pending',
    duel:duelFromSentRow(row,{name:inv.recipient,status:'pending'}),section:'waiting',at:when(inv.created_at)||when(row.created_at),openable:false});
 }
 // Invitations dont le défi n'est pas dans la liste rendue : rien n'est inventé.
 for(const [id,asked] of invites)if(!own.has(id))for(const inv of asked){
  const done=closed(inv.status),duel=duelFromSentRow({challenge_id:id,puzzle_id:inv.puzzle_id,stable_quest_id:inv.stable_quest_id,grid_revision:inv.grid_revision},
   {name:inv.recipient,status:inv.status,duration_seconds:done?inv.duration_seconds:null});
  duel.mine=duelPerformance({status:'completed'});
  entries.push({key:'s:'+id+'~'+inv.recipient,challengeId:id,direction:'sent',name:String(inv.recipient||''),quest:duel.quest,duel,state:duelOutcome(duel).state,
   section:done?'finished':'waiting',at:when(inv.created_at),openable:false});
 }
 const seen=new Set();
 for(const row of Array.isArray(played)?played:[]){
  const id=row?.challenge_id;if(!id||own.has(id)||seen.has(id))continue;seen.add(id);
  const duel=duelFromChallenge(row),done=closed(row.participant_status);
  entries.push({key:'r:'+id,challengeId:id,direction:'received',name:String(row.sender_display_name||''),quest:row,duel,state:duelOutcome(duel).state,
   section:done?'finished':'play',at:done?when(row.participant_completed_at)||when(row.participant_started_at):when(row.participant_started_at)||when(row.created_at),
   openable:done,playStatus:status(row.participant_status)});
 }
 const missing=[];
 for(const inv of inbox?.received||[]){
  const id=inv?.challenge_id;if(!id||own.has(id)||seen.has(id))continue;seen.add(id);
  const st=status(inv.status);
  if(!closed(st)){
   const duel={challengeId:id,role:'participant',quest:inv,mine:duelPerformance({status:st}),theirs:duelPerformance({name:inv.sender,status:'completed',firstPlay:inv.source_first_play})};
   entries.push({key:'r:'+id,challengeId:id,direction:'received',name:String(inv.sender||''),quest:inv,duel,state:duelOutcome(duel).state,
    section:'play',at:when(inv.created_at),openable:false,playStatus:st});
   continue;
  }
  const detail=details.get(id);
  if(detail&&typeof detail==='object'){
   const duel=duelFromChallenge(detail);
   entries.push({key:'r:'+id,challengeId:id,direction:'received',name:String(inv.sender||detail.sender_display_name||''),quest:detail,duel,state:duelOutcome(duel).state,
    section:'finished',at:when(detail.participant_completed_at)||when(detail.participant_started_at)||when(inv.created_at),openable:true});
  }else{
   if(detail===undefined)missing.push(id);
   entries.push({key:'r:'+id,challengeId:id,direction:'received',name:String(inv.sender||''),quest:inv,duel:null,state:detail==='error'?'error':'loading',
    section:'finished',at:when(inv.created_at),openable:false});
  }
 }
 const pick=section=>entries.filter(e=>e.section===section).sort(newestFirst);
 const waiting=pick('waiting');
 return {play:pick('play'),finished:pick('finished'),waiting,archived:pick('archived'),
  unanswered:waiting.filter(e=>e.unanswered).map(e=>e.challengeId),missing,entries:new Map(entries.map(e=>[e.key,e]))};
}

// Date du résultat (ou de l'envoi) : l'heure tant qu'elle aide à retrouver un duel récent.
export function historyWhen(at,{t,locale='fr',now=Date.now()}={}){
 if(!at)return '';
 const d=new Date(at),n=new Date(now),start=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
 // English as elsewhere in Lumen: day before month, 24-hour clock (en-GB).
 let lang=locale==='en'?'en-GB':locale;try{new Intl.DateTimeFormat(lang)}catch{lang='fr'}
 const time=new Intl.DateTimeFormat(lang,{hour:'2-digit',minute:'2-digit'}).format(d);
 const days=Math.round((start(n)-start(d))/DAY);
 if(days===0)return t('history.today',{time});
 if(days===1)return t('history.yesterday',{time});
 const date=new Intl.DateTimeFormat(lang,{day:'numeric',month:'short',...(d.getFullYear()===n.getFullYear()?{}:{year:'numeric'})}).format(d);
 return days>1&&days<7?t('history.dateTime',{date,time}):date;
}

// Archivage manuel, propre à cet appareil et à ce compte : aucune donnée de partie, aucun
// appel au serveur, taille bornée. « a » = archivé, « k » = gardé malgré l'ancienneté.
export function createChallengeArchive({storage,owner=()=>null,now=()=>Date.now()}={}){
 const key=()=>'lumenChallengeArchiveV1:'+(owner()||'guest');
 function load(){
  try{const raw=JSON.parse(storage?.getItem(key())||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch{return {}}
 }
 function save(all){
  const kept=Object.entries(all).filter(([,v])=>v&&(v.s==='a'||v.s==='k')).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,ARCHIVE_LIMIT);
  try{storage?.setItem(key(),JSON.stringify(Object.fromEntries(kept)))}catch{}
 }
 const marks=()=>Object.fromEntries(Object.entries(load()).map(([id,v])=>[id,v?.s]));
 function archive(ids){const all=load(),at=now();for(const id of [].concat(ids))if(id)all[id]={s:'a',at};save(all)}
 // Remettre une invitation dans la liste : elle y reste, même après 30 jours.
 function restore(id){const all=load();all[id]={s:'k',at:now()};save(all)}
 return {marks,archive,restore};
}
