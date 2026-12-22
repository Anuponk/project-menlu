// #1315 · #1318 · #1319 — fictitious saves for the four mastery states of Mon ciel V2
// and a fictitious ranking server with two distinct ranks (adventure, constellation).
// Shared by the browser suites and by the local demo (`scripts/serve-mastery-demo.mjs`).
// Nothing here reads or writes a real account: the page gets a fake `window.supabase`.
import { canonicalQuestList, realSkyQuestList } from '../../src/campaign/canonical-quests.js';
import { currentCatalogueOrigin } from '../../src/campaign/catalogue-origin.js';
import { SKY_TARGET } from '../../src/campaign/data.js';
import { authenticatedCampaignFixture } from './authenticated-campaign-browser.mjs';

export const MASTERY_STATES = Object.freeze(['quests', 'done', 'constellation', 'adventure', 'chapter', 'nav']);
// Adventures whose ranking has no place for the player (« Voir le classement »).
export const DEMO_UNRANKED = Object.freeze(['real-adventure-03']);
export const DEMO_RANKS = Object.freeze({ adventure: 12, constellation: 4 });
export const DEMO_PARTICIPANTS = Object.freeze({ adventure: 48, constellation: 31 });

const ALL = Object.freeze({ autonomy: true, speed: true, noError: true, mastery: true });
// Three badges earned on separate attempts (a slow clean one, then a fast helped one):
// the quest holds Autonomie, Sans erreur and Rapidité, and is not mastered.
const SPLIT = Object.freeze({ autonomy: true, noError: true, speed: true });

function record(profile, quest, badges, seconds) {
  const entry = { version: 3, badges: { ...badges }, officialTimes: { [quest.gridRevision ?? 0]: seconds } };
  if (quest.legacyIndex === null) profile.canonicalQuestState[quest.id] = { solved: true, ...entry };
  else {
    profile.solved[quest.legacyIndex] = 1;
    profile.performances[quest.legacyIndex] = entry;
  }
}

// quests        3/10 solved, 1/10 mastered (quest 2: three badges over several attempts).
// done          10/10 solved, 3/10 mastered: the constellation is finished, not mastered.
// constellation the first constellation fully mastered, the second one started.
// adventure     the first adventure fully mastered, the second one started.
// chapter       the whole chapter I mastered.
// nav           chapter I finished (its first adventure mastered), chapter II started:
//               two open adventures, the others locked, the next chapters closed.
export function masteryProfile(state = 'quests') {
  if (!MASTERY_STATES.includes(state)) throw Error('Unknown mastery state: ' + state);
  const chapter = realSkyQuestList();
  const packs = [...new Set(chapter.map((quest) => quest.packId))];
  const profile = {
    catalogueOrigin: currentCatalogueOrigin,
    legacyAdventureAccess: packs,
    solved: {},
    historyBackup: {},
    badges: {},
    stars: {},
    performances: {},
    noHint: {},
    canonicalQuestState: {},
    daily: { dates: {}, rewards: {} },
    challenges: {},
    xp: 100,
    shards: 100,
    walletRevision: 1,
    skyHistoryVersion: 4,
    speedBadgeIntroSeen: 1,
    fullBadgeIntroSeen: 1,
    autonomySeen: 1,
  };
  const adventure = chapter.filter((quest) => quest.packId === packs[0]);
  const constellations = [...new Set(adventure.map((quest) => quest.constellationId))];
  const first = adventure.filter((quest) => quest.constellationId === constellations[0]);
  const second = adventure.filter((quest) => quest.constellationId === constellations[1]);
  const time = (quest) => 28 + quest.position * 3;
  if (state === 'quests') {
    record(profile, first[0], ALL, 41);
    record(profile, first[1], SPLIT, 52);
    record(profile, first[2], {}, 118);
  } else if (state === 'done') {
    for (const quest of first)
      record(profile, quest, quest.position <= 3 ? ALL : quest.position <= 6 ? SPLIT : {}, time(quest) + (quest.position > 6 ? 60 : 0));
  } else {
    const mastered =
      state === 'constellation' ? first : state === 'adventure' || state === 'nav' ? adventure : chapter;
    for (const quest of mastered) record(profile, quest, ALL, time(quest));
    if (state === 'nav') {
      // Chapter I is finished, never fully mastered; chapter II has two open adventures.
      for (const quest of chapter.filter((quest) => quest.packId !== packs[0]))
        record(profile, quest, quest.packId === packs[1] ? SPLIT : {}, time(quest) + 40);
      const beyond = canonicalQuestList().filter((quest) => !chapter.includes(quest));
      const next = [...new Set(beyond.map((quest) => quest.packId))].slice(0, 2);
      profile.legacyAdventureAccess = [...packs, ...next];
      beyond
        .filter((quest) => quest.packId === next[0])
        .slice(0, 23)
        .forEach((quest, index) => record(profile, quest, index < 10 ? ALL : index < 14 ? SPLIT : {}, time(quest)));
    }
    // The next perimeter is only started: its name must stay clear.
    if (state === 'constellation') for (const quest of second.slice(0, 2)) record(profile, quest, {}, 95);
    if (state === 'adventure') {
      const next = chapter.filter((quest) => quest.packId === packs[1]);
      for (const quest of next.slice(0, 2)) record(profile, quest, {}, 95);
    }
  }
  // The first-visit hint about mastery is kept on the first state only.
  if (state !== 'quests') profile.badgesHintSeen = 1;
  profile.historyBackup = { ...profile.solved };
  // The value the application keeps (ensureSkyScore): any other one is rewritten on
  // load, and the save would then be reinstalled from the fake server for ever.
  profile.skyScore = Math.min(
    SKY_TARGET,
    Object.keys(profile.solved).length + Object.keys(profile.canonicalQuestState).length,
  );
  return profile;
}

// Confirms the victories of historical quests like the server does (same model as
// quest-parity-browser-tests.mjs) and answers the rankings with fictitious rows.
// `sessionStorage.lumenDemoRank === 'none'` simulates a player without any rank.
const demoServer = `(()=>{const make=window.supabase.createClient;
 window.supabase.createClient=function(){const client=make.apply(this,arguments),rpc=client.rpc;
  const receipts=()=>JSON.parse(sessionStorage.getItem('legacyReceipts')||'{}');
  const RANKS=${JSON.stringify(DEMO_RANKS)},PEOPLE=${JSON.stringify(DEMO_PARTICIPANTS)};
  const names=['Vega','Altaïr','Deneb','Rigel','Sirius','Capella','Antarès','Spica','Mira','Pollux','Castor','Régulus'];
  const UNRANKED=${JSON.stringify(DEMO_UNRANKED)};
  // One place per perimeter: the first adventure and the first constellation keep the
  // reference places; the others get their own, so that no two cards agree by accident.
  const placeOf=(kind,id)=>{const base=RANKS[kind]??7,first=kind==='adventure'?'base-real-sky':'real-01';if(!id||id===first)return base;let sum=0;for(const c of String(id))sum=(sum*31+c.charCodeAt(0))%997;return 2+sum%(kind==='constellation'?24:36)};
  const board=(kind,id)=>{const ranked=sessionStorage.getItem('lumenDemoRank')!=='none'&&!UNRANKED.includes(id),total=PEOPLE[kind]??40,mine=ranked?placeOf(kind,id):0;
   return Array.from({length:total},(_,i)=>({position:i+1,place:i+1,points:(kind==='constellation'?40:400)-i*(kind==='constellation'?1:7),score:60+i*3,nickname:i+1===mine?'Toi (démo)':names[i%names.length]+' '+(i+1),mine:i+1===mine,virtual:false}))};
  window.__demoRankingReads=[];
  client.rpc=async(name,args)=>{
   if(name==='lumen_commit_legacy_command'){
    const all=receipts();
    if(!all[args.p_operation_id]){
     const {applyLegacyVictory}=await import('/src/campaign/legacy-victory.js');
     const {canonicalQuestList}=await import('/src/campaign/canonical-quests.js');
     const quest=canonicalQuestList().find(q=>q.id===args.p_quest_id&&q.legacyIndex!==null);
     if(!quest)return {data:null,error:{code:'22023'},status:400};
     const outcome=applyLegacyVictory(window.__profile,quest.legacyIndex,args.p_facts);
     all[args.p_operation_id]={request:{version:1,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts},outcome,recordedAt:new Date().toISOString()};
     sessionStorage.setItem('legacyReceipts',JSON.stringify(all));
     sessionStorage.setItem('grandChienFixture',JSON.stringify(window.__profile));
    }
    return {data:null,error:null};
   }
   if(name==='lumen_legacy_command_version')return {data:1,error:null};
   if(name==='lumen_get_legacy_command')return {data:receipts()[args.p_operation_id]??null,error:null};
   if(name==='lumen_ranking_account')return {data:{nicknameRequired:false,withdrawn:false,participating:true},error:null};
   if(name==='lumen_group_ranking'||name==='lumen_competition_ranking'){
    window.__demoRankingReads.push({name,kind:args.p_kind,id:args.p_id});
    if(window.__demoRankDelay)await new Promise(resolve=>setTimeout(resolve,window.__demoRankDelay));
    const rows=board(args.p_kind,args.p_id),personal=rows.find(row=>row.mine)??null,offset=args.p_offset??0,limit=args.p_limit??0;
    const page=name==='lumen_competition_ranking'?rows.slice(offset,offset+(limit||20)):limit?rows.slice(offset,offset+limit):[];
    return {data:{scoringVersion:2,participating:!!personal,participants:rows.length,realParticipants:rows.length,questTotal:args.p_kind==='constellation'?10:100,
     top:name==='lumen_group_ranking'&&limit?[]:rows.slice(0,3),personal:name==='lumen_group_ranking'&&limit?null:personal,rows:page,offset,more:offset+page.length<rows.length},error:null};
   }
   return rpc(name,args);
  };
  return client;
 };
})();`;

// The script to run before the application: a signed-in fictitious player in `state`.
// `locale` only seeds the first visit. The state follows reloads of the same tab.
// #1428: the seed is tied to its parameters. The previous page can still write this tab's
// sessionStorage after a test cleared it (its own saves), which used to skip the seed of
// the next fixture: the page then kept the previous language (French legend in the
// Spanish pass). A fixture with other parameters now always starts from a clean tab.
export function masteryFixture(state = 'quests', { locale = 'fr', rank = 'ranked' } = {}) {
  const seedId = JSON.stringify(['mastery', state, locale, rank]);
  // The ending of a finished chapter was already shown; it can be seen again from the list.
  const seen = ['chapter', 'nav'].includes(state)
    ? "for(const owner of ['synthetic-frontier','guest'])localStorage.setItem('lumenChapterTransitionSeen:chapter-01:'+owner,'1');"
    : '';
  const seed = `if(sessionStorage.getItem('lumenFixtureSeed')!==${JSON.stringify(seedId)}){sessionStorage.clear();sessionStorage.setItem('lumenFixtureSeed',${JSON.stringify(seedId)});}
if(!sessionStorage.getItem('grandChienFixture')){localStorage.clear();${seen}localStorage.setItem('lumen.locale',${JSON.stringify(locale)});
 localStorage.setItem('lumenWelcomeDayV1',new Date().toLocaleDateString('en-CA'));
 for(const [k,v] of [['lumenSkyTourSeen','1'],['lumenSkyWelcomeV1','done'],['lumenPushChoice','off'],['lumenInstallLater',String(Date.now())],['lumenAutoCross','0']])localStorage.setItem(k,v);
 sessionStorage.setItem('lumenDemoState',${JSON.stringify(state)});sessionStorage.setItem('lumenDemoRank',${JSON.stringify(rank)});}`;
  return seed + authenticatedCampaignFixture(masteryProfile(state)) + ';' + demoServer;
}
