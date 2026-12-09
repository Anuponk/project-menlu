// QA scenarios: prepared local profiles for the administrator's acceptance tests.
// They live only in the QA profile of this device (keys « lumenQa… »): no account is
// created, nothing is written to the server and the real profile is not touched.
import {canonicalQuestList} from './canonical-quests.js';
import {CONTENT_PACKS,REAL_SKY_PACKS} from './content.js';
import {CHAPTERS} from './chapters.js';

export const QA_SCENARIO_KEY='lumenQaScenario';
// End of Chapter I: every Real Sky quest solved except the very last one.
export const QA_SCENARIOS=Object.freeze(['chapter-end-premium','chapter-end-standard']);
// #1266: four moments of every published chapter from II, Premium always simulated.
//   start          the chapters before are finished, the announcement is still to see;
//   constellation  nine quests of the first constellation solved: the tenth ends it;
//   adventure      the first adventure solved but its last quest: constellation and adventure end;
//   end            the whole chapter solved but its last quest: every ending, in order.
export const QA_CHAPTER_MOMENTS=Object.freeze(['start','constellation','adventure','end']);
const CHAPTER_SCENARIO=/^chapter-(\d\d)-(start|constellation|adventure|end)$/;
const two=number=>String(number).padStart(2,'0');
export function qaChapterScenario(id,chapters=CHAPTERS){
 const match=CHAPTER_SCENARIO.exec(String(id??''));
 const chapter=match&&chapters.find(entry=>entry.number===Number(match[1])&&entry.number>=2);
 return chapter?{id,chapter,moment:match[2]}:null;
}
export function qaChapterScenarios(chapters=CHAPTERS){
 return chapters.filter(chapter=>chapter.number>=2).flatMap(chapter=>
  QA_CHAPTER_MOMENTS.map(moment=>({id:'chapter-'+two(chapter.number)+'-'+moment,chapter,moment})));
}
export const isQaScenario=id=>QA_SCENARIOS.includes(id)||!!qaChapterScenario(id);
export const qaScenarioPremium=id=>id==='chapter-end-premium'||!!qaChapterScenario(id);
// Chapters whose ending a scenario holds as already shown: all those finished, except
// the one whose ending announces the chapter under test when the scenario is its start.
export function qaScenarioSeenChapters(id,chapters=CHAPTERS){
 const scenario=qaChapterScenario(id,chapters);
 if(!scenario)return [];
 const last=scenario.chapter.number-(scenario.moment==='start'?2:1);
 return chapters.filter(chapter=>chapter.number<=last).map(chapter=>chapter.id);
}
function chapterScenarioProgress(scenario){
 const skyOf=new Map(CONTENT_PACKS.map(pack=>[pack.id,pack.skyId]));
 const numberOf=new Map(CHAPTERS.map(chapter=>[chapter.skyId,chapter.number]));
 const quests=canonicalQuestList(),chapterOf=quest=>numberOf.get(skyOf.get(quest.packId));
 const own=quests.filter(quest=>chapterOf(quest)===scenario.chapter.number);
 const first=own[0];
 const part=scenario.moment==='start'?[]:
  scenario.moment==='constellation'?own.filter(quest=>quest.constellationId===first.constellationId).slice(0,-1):
  scenario.moment==='adventure'?own.filter(quest=>quest.packId===first.packId).slice(0,-1):own.slice(0,-1);
 const progress={catalogueOrigin:3,legacyAdventureAccess:REAL_SKY_PACKS.map(pack=>pack.id),solved:{},canonicalQuestState:{},
  performances:{},badges:{},challenges:{},xp:0,shards:0};
 for(const q of [...quests.filter(quest=>chapterOf(quest)<scenario.chapter.number),...part]){
  if(q.legacyIndex!==null)progress.solved[q.legacyIndex]=1;
  else progress.canonicalQuestState[q.id]={solved:true,version:3,badges:{}};
 }
 progress.historyBackup={...progress.solved};
 return progress;
}

export function qaScenarioProgress(id){
 if(!isQaScenario(id))return null;
 const scenario=qaChapterScenario(id);
 if(scenario)return chapterScenarioProgress(scenario);
 const packs=new Set(REAL_SKY_PACKS.map(pack=>pack.id));
 const quests=canonicalQuestList().filter(q=>packs.has(q.packId));
 const progress={catalogueOrigin:3,legacyAdventureAccess:[...packs],solved:{},canonicalQuestState:{},
  performances:{},badges:{},challenges:{},xp:0,shards:0};
 for(const q of quests.slice(0,-1)){
  if(q.legacyIndex!==null)progress.solved[q.legacyIndex]=1;
  else progress.canonicalQuestState[q.id]={solved:true,version:3,badges:{}};
 }
 progress.historyBackup={...progress.solved};
 return progress;
}

// Installs the scenario in the QA profile. The caller has just cleared the QA keys.
export function installQaScenario(storage,id){
 const progress=qaScenarioProgress(id);
 if(!progress)return false;
 storage.setItem('lumenQaProgressV1',JSON.stringify(progress));
 storage.setItem(QA_SCENARIO_KEY,id);
 for(const key of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1'])storage.setItem(key,'1');
 return true;
}
export function activeQaScenario(storage){
 try{const id=storage.getItem(QA_SCENARIO_KEY);return isQaScenario(id)?id:null}catch{return null}
}
