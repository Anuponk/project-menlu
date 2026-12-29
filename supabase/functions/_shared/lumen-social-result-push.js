// #1035 lot 2: sender of the optional pushes « duel result », « Défi du jour result »
// and « weekly recap ». Not deployed and not scheduled by this lot. Every delivery rule
// (consent, quiet hours, read state, grouping, participation) is decided by the database
// when it authorizes a reservation; this module only words an authorized ticket and
// reuses the lot 1 dispatcher for the provider call.
import {friendChallengePushDispatcher} from './lumen-friend-challenge-push.js';

const UUID=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DAY=/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const copy={
 fr:{
  duel:{title:'Résultat du duel ✦',one:name=>`${name} a joué ton défi. Découvre le résultat.`,
   many:count=>`${count} duels sont terminés. Découvre les résultats.`},
  daily:{title:'Classement du Défi du jour ✦',ranked:(rank,total)=>`Le classement est définitif : tu es n° ${rank} sur ${total}.`,
   plain:'Le classement est définitif. Découvre ton résultat.'},
  weekly:{title:'Bilan de la semaine ✦',ranked:(rank,total)=>`La semaine est terminée : tu es n° ${rank} sur ${total}.`,
   plain:'La semaine est terminée. Découvre le podium.'},
  virtual:{title:name=>`Défi virtuel de ${name} ✦`,body:time=>`Peux-tu battre son temps de ${time} ? Une grille que tu connais t’attend.`}
 },
 en:{
  duel:{title:'Duel result ✦',one:name=>`${name} played your challenge. See the result.`,
   many:count=>`${count} duels are over. See the results.`},
  daily:{title:'Daily Challenge ranking ✦',ranked:(rank,total)=>`The ranking is final: you are #${rank} of ${total}.`,
   plain:'The ranking is final. See your result.'},
  weekly:{title:'Weekly recap ✦',ranked:(rank,total)=>`The week is over: you are #${rank} of ${total}.`,
   plain:'The week is over. See the podium.'},
  virtual:{title:name=>`Virtual challenge from ${name} ✦`,body:time=>`Can you beat its time of ${time}? A grid you know is waiting.`}
 },
 es:{
  duel:{title:'Resultado del duelo ✦',one:name=>`${name} ha jugado tu desafío. Descubre el resultado.`,
   many:count=>`${count} duelos han terminado. Descubre los resultados.`},
  daily:{title:'Clasificación del Reto del día ✦',ranked:(rank,total)=>`La clasificación es definitiva: eres el n.º ${rank} de ${total}.`,
   plain:'La clasificación es definitiva. Descubre tu resultado.'},
  weekly:{title:'Resumen de la semana ✦',ranked:(rank,total)=>`La semana ha terminado: eres el n.º ${rank} de ${total}.`,
   plain:'La semana ha terminado. Descubre el podio.'},
  virtual:{title:name=>`Desafío virtual de ${name} ✦`,body:time=>`¿Puedes batir su tiempo de ${time}? Te espera una cuadrícula que conoces.`}
 }
};
// « 1 min 32 s », the same in the three languages.
const spoken=seconds=>seconds<60?`${seconds} s`:`${Math.floor(seconds/60)} min${seconds%60?` ${String(seconds%60).padStart(2,'0')} s`:''}`;
// A rank is worded only when it is a real place in a real ranking.
const placed=(rank,total)=>Number.isInteger(rank)&&Number.isInteger(total)&&rank>=1&&total>=rank&&total<=10_000_000;

// Pure: the message of an authorized ticket, or null when the ticket is not one this
// sender may deliver. The worker builds the address itself from the checked identifier
// (`challengeId`, `day`, `monday`), never from free text.
export function socialResultPayload(ticket,now=Date.now()){
 const {reservationId,category,count,detail,expiresAt,locale}=ticket??{};
 const expiry=typeof expiresAt==='number'?expiresAt:Date.parse(expiresAt);
 if(typeof reservationId!=='string'||!UUID.test(reservationId)||!Number.isInteger(count)||count<1||count>99||
    !Object.hasOwn(copy,locale)||!Number.isFinite(expiry)||expiry<=now)return null;
 const words=copy[locale],base={id:reservationId,expiresAt:expiry};
 if(category==='duel_result'){
  if(count>1)return {type:'duel-result',...base,count,challengeId:null,title:words.duel.title,body:words.duel.many(count)};
  const name=typeof detail?.opponent==='string'?detail.opponent.trim():'';
  if(name.length<2||name.length>24||typeof detail.challengeId!=='string'||!UUID.test(detail.challengeId))return null;
  return {type:'duel-result',...base,count:1,challengeId:detail.challengeId,title:words.duel.title,body:words.duel.one(name)};
 }
 // One day, one week: never grouped.
 if(count!==1)return null;
 if(category==='daily_result'){
  if(typeof detail?.day!=='string'||!DAY.test(detail.day))return null;
  return {type:'daily-result',...base,day:detail.day,title:words.daily.title,
   body:placed(detail.rank,detail.total)?words.daily.ranked(detail.rank,detail.total):words.daily.plain};
 }
 if(category==='weekly_recap'){
  if(typeof detail?.monday!=='string'||!DAY.test(detail.monday)||new Date(detail.monday+'T00:00:00Z').getUTCDay()!==1)return null;
  return {type:'weekly-recap',...base,monday:detail.monday,title:words.weekly.title,
   body:placed(detail.rank,detail.total)?words.weekly.ranked(detail.rank,detail.total):words.weekly.plain};
 }
 // #1548: a virtual companion, named as such; the duel is a training one, already prepared.
 if(category==='virtual_challenge'){
  const name=typeof detail?.companion==='string'?detail.companion.trim():'';
  if(name.length<2||name.length>24||typeof detail.duelId!=='string'||!UUID.test(detail.duelId)||
     !Number.isInteger(detail.seconds)||detail.seconds<1||detail.seconds>86400)return null;
  return {type:'virtual-challenge',...base,duelId:detail.duelId,title:words.virtual.title(name),body:words.virtual.body(spoken(detail.seconds))};
 }
 return null;
}

// Same job contract as lot 1 (POST, Bearer secret, `?action=cleanup`, bounded batch).
export function socialResultPushDispatcher(options){
 return friendChallengePushDispatcher({...options,payload:socialResultPayload});
}
