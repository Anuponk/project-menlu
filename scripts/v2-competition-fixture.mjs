import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { fixture, DAY, dailyQuest } from './v2-browser-fixture.mjs';
export function competitionFixture(locale = 'fr', grant = true, today = DAY) {
  const packs = [...new Set(canonicalQuestList().map((q) => q.packId))].slice(0, 2);
  let source = fixture(grant, 'open', 'journey', false, locale, packs);
  const cut = source.indexOf('window.__controlRank');
  source =
    `if(!localStorage.getItem('__competitionSeeded')){${source.slice(0, cut)}localStorage.setItem('__competitionSeeded','1');}` +
    source.slice(cut);
  const pages = `
    if(name==='lumen_competition_ranking'){
      (window.__competitionRequests??=[]).push(args);
      const total=args.p_scope==='friends'?15:args.p_kind==='quest'?window.__questPlayers??27:27;
      const rows=Array.from({length:total},(_,i)=>({position:i+1,place:i+1,nickname:(args.p_scope==='friends'?'Friend ':'All ')+(i+1),score:50+i*3,points:1000-i*10,quests:4,mine:args.p_kind!=='quest'&&i===(args.p_scope==='friends'?3:19),virtual:false}));
      const result={kind:args.p_kind,scope:args.p_scope,scoringVersion:2,participating:true,participants:total,realParticipants:total,top:rows.slice(0,3),personal:rows.find(r=>r.mine),rows:rows.slice(args.p_offset,args.p_offset+args.p_limit),offset:args.p_offset,more:args.p_offset+args.p_limit<total};
      if(window.__delayCompetition)return new Promise(resolve=>(window.__competitionPending??=[]).push({args,answer:()=>resolve({data:result})}));
      return {data:result};
    }
    if(name==='lumen_daily_board'){
      const day=args.p_day||'${DAY}',run=day==='${DAY}'?JSON.parse(localStorage.getItem('__dailyRun')||'null'):day.endsWith('25')?null:{day,status:'completed',score:107};
      const part=(scope,total,rank)=>({participants:total,top:[1,2,3].map(i=>({rank:i,nickname:scope+' '+i,score:47+i*3,mine:false})),me:run?.status==='completed'?{rank,score:107}:null});
      return {data:{day,final:day<'${DAY}',closes_at:'${DAY}T23:00:00Z',my_run:run,general:part('All',27,20),friends:part('Friend',15,4)}};
    }
    if(name==='lumen_daily_begin'){
      if(window.__failDailyBegin)return {error:{message:'cloud_unavailable'}};
      const old=JSON.parse(localStorage.getItem('__dailyRun')||'null');
      const run=old??{day:'${DAY}',status:'started',operation_id:args.p_operation_id,started_at:new Date().toISOString()};
      localStorage.setItem('__dailyRun',JSON.stringify(run));localStorage.setItem('__dailyBegins',String(Number(localStorage.getItem('__dailyBegins')||0)+1));
      return {data:{...run,server_now:new Date().toISOString(),resumed:!!old}};
    }
    if(name==='lumen_daily_finish'){
      const run={...JSON.parse(localStorage.getItem('__dailyRun')),status:args.p_status,score:args.p_seconds+15*args.p_hint+5*args.p_verify+5*args.p_guided};
      localStorage.setItem('__dailyRun',JSON.stringify(run));
      return {data:run};
    }
    if(name==='lumen_daily_week')return {data:{monday:'2026-11-23',days:Array.from({length:7},(_,i)=>{const day='2026-11-'+(23+i);return {day,state:i===6?'future':i===2?'missed':'completed',final:i<5,run:i===2||i===6?null:{score:107},general_rank:i===2||i===6?null:20,general_total:27,friends_rank:4,friends_total:15}})}};
    if(name==='lumen_daily_archive')return {data:{day:args.p_day,quest_id:'${dailyQuest.id}',grid_revision:${dailyQuest.gridRevision}}};
    if(name==='lumen_get_commerce_config')return {data:{premium_enabled:true,archives:true,premiumEnabled:true}};
    if(name==='lumen_get_commerce_state')return {data:{premium:{active:true,source:'fixture'},preview:true,counts:{},activatedAt:'2026-11-20T00:00:00Z'}};
  `;
  source = source.replace(
    "if(name==='lumen_competition_ranking'){",
    pages + "if(name==='lumen_competition_ranking'){",
  );
  return source.replaceAll(DAY, today);
}
