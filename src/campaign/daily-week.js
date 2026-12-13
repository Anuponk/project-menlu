// Défi du jour (#882) — weekly summary « Ta semaine dans les étoiles ».
// Pure: input is the lumen_daily_week payload (the player's own days only),
// output never contains another player's data.
import {addDays,DAILY_SCHEDULE_START} from './daily-challenge.js';

const LETTERS=['L','M','M','J','V','S','D'];
const STATES=new Set(['future','missed','started','abandoned','completed']);

export function weekMonday(day){
 const [y,m,d]=String(day).split('-').map(Number);
 const isoDow=(new Date(Date.UTC(y,m-1,d)).getUTCDay()+6)%7;
 return addDays(day,-isoDow);
}
export const FIRST_DAILY_WEEK=weekMonday(DAILY_SCHEDULE_START);

const rankOf=v=>Number.isInteger(v)&&v>0?v:null;
function better(a,b){return !b||a.rank<b.rank||(a.rank===b.rank&&a.day<b.day)}

export function summarizeWeek(week){
 const monday=String(week?.monday||'');
 const source=new Map((Array.isArray(week?.days)?week.days:[]).map(d=>[String(d?.day),d]));
 const days=LETTERS.map((letter,i)=>{
  const day=addDays(monday,i),raw=source.get(day)||{state:'future'};
  const state=STATES.has(raw.state)?raw.state:'missed';
  const score=state==='completed'&&Number.isFinite(Number(raw.run?.score))?Number(raw.run.score):null;
  const generalRank=state==='completed'?rankOf(raw.general_rank):null,friendsTotal=state==='completed'?Number(raw.friends_total)||0:0;
  const friendsRank=state==='completed'?rankOf(raw.friends_rank):null;
  return {day,letter,state,final:raw.final===true,score,generalRank,generalTotal:generalRank?Number(raw.general_total)||null:null,
   friendsRank,friendsTotal,podium:!!generalRank&&generalRank<=3,friendsWin:friendsRank===1&&friendsTotal>=2};
 });
 const played=days.filter(d=>['completed','abandoned','started'].includes(d.state));
 const completed=days.filter(d=>d.state==='completed');
 let bestGeneral=null,bestFriends=null,bestTime=null;
 for(const d of completed){
  if(d.generalRank&&better({rank:d.generalRank,day:d.day},bestGeneral))bestGeneral={rank:d.generalRank,total:d.generalTotal,day:d.day};
  if(d.friendsRank&&d.friendsTotal>=2&&better({rank:d.friendsRank,day:d.day},bestFriends))bestFriends={rank:d.friendsRank,total:d.friendsTotal,day:d.day};
  if(d.score!==null&&(!bestTime||d.score<bestTime.score))bestTime={score:d.score,day:d.day};
 }
 return {monday,sunday:addDays(monday,6),days,
  participations:played.length,completed:completed.length,
  openDays:days.filter(d=>d.state!=='future').length,
  podiums:days.filter(d=>d.podium).length,friendsWins:days.filter(d=>d.friendsWin).length,
  bestGeneral,bestFriends,bestTime,
  provisional:completed.some(d=>!d.final),
  frozen:days.every(d=>d.state!=='future'&&d.final)};
}

// #1101 Ma semaine V2: one mark per day (green check when done, red cross when
// missed or abandoned, nothing for today still open or a future day), catch-up
// offers and the progress towards the weekly chrono ranking.
// #1324: from the week the server marks « count », one finished official challenge
// is enough to be ranked (more challenges first, then the smallest cumulated time).
// Earlier weeks keep the rule they were played under: every opened challenge.
export function weekBoardState(week,today){
 const monday=String(week?.monday||'');
 const source=new Map((Array.isArray(week?.days)?week.days:[]).map(d=>[String(d?.day),d]));
 const premium=week?.premium===true,closed=week?.closed===true;
 const days=Array.from({length:7},(_,i)=>{
  const day=addDays(monday,i),raw=source.get(day)||{state:'future'};
  const state=STATES.has(raw.state)?raw.state:'missed';
  const past=day<today||closed;
  const mark=state==='completed'?'done':(state==='abandoned'||(state==='missed'&&past))?'missed':null;
  const open=raw.catchup_open===true&&!closed&&day<today;
  const catchup=open?(state==='started'?'resume':premium?'premium':'offer'):null;
  return {day,state,mark,catchup,catchupRun:raw.run?.catchup===true};
 });
 const opened=days.filter(d=>d.day<=today||closed);
 const required=Number.isInteger(week?.required)?week.required:opened.length;
 const completed=Number.isInteger(week?.completed)?week.completed:days.filter(d=>d.state==='completed').length;
 const missing=days.slice(0,required).filter(d=>d.state!=='completed').map(d=>d.day);
 const rule=week?.ranking_rule==='count'?'count':'all';
 return {monday,days,premium,closed,scoring:week?.scoring==='points'?'points':'chrono',rule,required,completed,missing,
  ranked:rule==='count'?completed>=1:required>0&&completed>=required};
}

// Past-week navigation: never before the first scheduled week, never after
// the current week.
export function weekNavigation(monday,today){
 const current=weekMonday(today);
 return {previous:monday>FIRST_DAILY_WEEK?addDays(monday,-7):null,next:monday<current?addDays(monday,7):null,current:monday===current};
}
