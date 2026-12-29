import { canonicalQuestList, realSkyQuestList } from '../src/campaign/canonical-quests.js';
export const OWNER = '00000000-0000-4000-8000-000001081002';
export const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
export const DAY = '2026-11-28';
export const dailyQuest = canonicalQuestList().find((quest) => quest.gridRevision === 2);
const solved = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 1]));
export const profile = (n) => ({
  solved: solved(n),
  historyBackup: solved(n),
  badges: {},
  stars: {},
  performances: {},
  noHint: {},
  canonicalQuestState: {},
  xp: 100,
  shards: 10,
  skyScore: 10,
  skyHistoryVersion: 4,
  walletRevision: 1,
  daily: { dates: {}, rewards: {} },
  challenges: {},
});
// #1115 lot 1: every suite using this fixture runs the shipped V2 (no local legacy
// harness, no LUMEN Lab). `grant` only simulates a former private-preview holder,
// which must no longer change anything nor read lumen_ux_v2_access.
export function fixture(grant, daily, variant, controlled, locale = 'fr', accessiblePacks = []) {
  const count = variant === 'mastered' ? 100 : variant === 'mixed' ? 34 : 12;
  const p = profile(count);
  if (variant) {
    const marks = ['autonomy', 'speed', 'noError', 'mastery'];
    p.solved = {};
    const quests = canonicalQuestList();
    const pack = quests.filter((q) => q.packId === quests[0].packId);
    const entries = [...new Set(pack.map((q) => q.constellationId))];
    for (const q of pack) {
      const index = entries.indexOf(q.constellationId);
      if (variant === 'complete' && index > 0) continue;
      if (variant === 'journey' && (index > 0 || q.position > 4)) continue;
      if (variant === 'mixed' && (index > 3 || (index === 3 && q.position > 4))) continue;
      const earned =
        ['mastered', 'almost-mastered'].includes(variant) ||
        (index === 0 && !['journey', 'complete'].includes(variant))
          ? 4
          : index === 1
            ? q.position <= 7
              ? 3
              : 2
            : index === 2
              ? 3
              : q.position <= 2
                ? 3
                : 2;
      const badges = Object.fromEntries(marks.slice(0, earned).map((key) => [key, true]));
      if (q.legacyIndex === null)
        p.canonicalQuestState[q.id] = {
          solved: true,
          version: 3,
          badges,
          officialTimes: { [q.gridRevision ?? 0]: q.position === 3 ? null : 23 + q.position * 7 },
        };
      else {
        p.solved[q.legacyIndex] = 1;
        p.performances[q.legacyIndex] = {
          version: 3,
          badges,
          officialTimes: { [q.gridRevision ?? 0]: q.position === 3 ? null : 23 + q.position * 7 },
        };
      }
    }
    p.historyBackup = { ...p.solved };
  }
  const chapterFinished = ['chapter-complete', 'chapter-premium', 'chapter-started'].includes(
    variant,
  );
  if (variant === 'frontier' || chapterFinished) {
    // #1175: the frontier of the Real Sky. Chapter II belongs to Premium and is not owned
    // through this historical access list.
    const quests = realSkyQuestList();
    const packs = [...new Set(quests.map((q) => q.packId))];
    const target = quests.find((q) => q.packId === packs.at(-1));
    p.catalogueOrigin = 3;
    p.legacyAdventureAccess = packs;
    p.solved = {};
    p.canonicalQuestState = {};
    for (const q of quests.filter((q) => chapterFinished || q.ordinal < target.ordinal)) {
      if (q.legacyIndex !== null) p.solved[q.legacyIndex] = 1;
      else
        p.canonicalQuestState[q.id] = {
          solved: true,
          version: 3,
          badges: {},
          officialTimes: { [q.gridRevision ?? 0]: 42 },
        };
    }
    p.historyBackup = { ...p.solved };
  }
  if (variant === 'chapter-started') {
    const next = canonicalQuestList()[realSkyQuestList().length];
    p.canonicalQuestState[next.id] = { solved: true, version: 3, badges: {} };
  }
  if (variant === 'almost-mastered') {
    const last = canonicalQuestList()
      .filter((q) => q.packId === canonicalQuestList()[0].packId)
      .at(-1);
    delete (
      last.legacyIndex === null ? p.canonicalQuestState[last.id] : p.performances[last.legacyIndex]
    ).badges.speed;
  }
  if (accessiblePacks.length) {
    p.catalogueOrigin = 3;
    p.legacyAdventureAccess = accessiblePacks;
  }
  return `localStorage.clear();localStorage.setItem("lumenWelcomeDayV1",new Date().toLocaleDateString("en-CA"));localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
  localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(p))});for(const k of ['lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
  localStorage.setItem('lumenCloudOwnerId',${JSON.stringify(OWNER)});
  ${daily === 'done' ? `localStorage.setItem('lumenDailyDoneV1', JSON.stringify({day:'${DAY}',owner:'${OWNER}'}));` : ''}
  window.__startupGridShown=false;
  {
   const watch=()=>{const core=document.querySelector('.game-core'),map=document.getElementById('mapModal');if(core&&core.getClientRects().length&&getComputedStyle(core).visibility!=='hidden'&&map?.hidden)window.__startupGridShown=true;if(document.documentElement.dataset.ux==='v2'&&map&&!map.hidden)return;requestAnimationFrame(watch)};requestAnimationFrame(watch);
  }
  window.__controlRank=${!!controlled};window.__labReads=0;if(window.__controlRank){window.__rankClockOffset=0;window.__realNow=Date.now;Date.now=()=>window.__realNow()+window.__rankClockOffset};window.__rankPending=[];window.__rankTargets=[];
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:${JSON.stringify(OWNER)}}}}}),
   getUser:async()=>({data:{user:{id:${JSON.stringify(OWNER)}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc:async(name,args)=>{if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true}};
    if(name==='lumen_get_commerce_config'&&${chapterFinished})return {data:{premiumEnabled:true,shopPremium:true,premiumProductActive:true,premiumPriceCents:499}};
    if(name==='lumen_get_commerce_state'&&${chapterFinished})return {data:{premium:{active:${variant === 'chapter-premium'}}}};
    if(name==='lumen_daily_today'&&${!!daily})return {data:{enabled:true,day:'${DAY}',quest_id:'${dailyQuest.id}',grid_revision:${dailyQuest.gridRevision},server_now:'${DAY}T12:00:00Z',closes_at:'${DAY}T23:00:00Z'}};
    if(name==='lumen_competition_ranking'){
      (window.__competitionRequests??=[]).push(args);
      const all=Array.from({length:20},(_,i)=>({position:i+1,place:i+1,points:100-i,score:50+i,nickname:'QA '+(i+1),mine:i===19,virtual:false}));
      return {data:{scoringVersion:2,participating:true,participants:20,realParticipants:20,top:all.slice(0,3),personal:all[19],rows:all.slice(args.p_offset,args.p_offset+args.p_limit),offset:args.p_offset,more:args.p_offset+args.p_limit<20}};
    }
    if(name==='lumen_companions')return {data:{version:1,virtual:true,companions:window.__companions??[]}};
    if(name==='lumen_group_ranking'){
      window.__rankingReads=(window.__rankingReads||0)+1;
      window.__rankTargets.push(args.p_id);
      if(window.__controlRank)return new Promise(resolve=>window.__rankPending.push({id:args.p_id,kind:args.p_kind,resolve}));
      const rows=Array.from({length:20},(_,i)=>({place:i+1,points:100-i,nickname:'QA '+(i+1),mine:i===19}));
      return {data:{scoringVersion:2,participating:true,participants:rows.length,questTotal:100,top:args.p_limit?[]:rows.slice(0,3),personal:args.p_limit?null:rows[19],rows:args.p_limit?rows.slice(args.p_offset,args.p_offset+args.p_limit):[],more:args.p_offset+args.p_limit<rows.length}};
    }
    if(name==='lumen_my_quest_places'&&window.__delayQuestPlaces)await new Promise(resolve=>window.__lateQuestPlaces=resolve);
    if(name==='lumen_my_quest_places')return {data:${!!variant}?Object.fromEntries(${JSON.stringify(canonicalQuestList().map((q) => [q.id, q.constellationId, q.position]))}.filter(q=>q[1]===args.p_constellation&&q[2]!==3).map(q=>[q[0],q[2]%3+1])):{}};
    if(name==='lumen_get_internal_capabilities')return {data:${grant ? "['ux_v2_preview']" : '[]'}};
    if(name==='lumen_ux_v2_access'){window.__labReads++;return {data:${grant}}}
    if(name==='lumen_restore_profile')return {data:${JSON.stringify(p)}};if(name==='lumen_get_progress')return {data:${JSON.stringify(Object.keys(p.solved).map((i) => ({ puzzle_id: Number(i) + 1 })))}};
    if(name==='lumen_get_engagement')return {data:[{rewarded_days:{}}]};if(name==='lumen_cas_profile')return {data:true};
    if(name==='lumen_canonical_command_version'||name==='lumen_legacy_command_version')return {error:{code:'PGRST202'},status:404};return {data:[]}}})};`;
}
