// QA scenarios: prepared local profiles for the administrator's acceptance tests.
// They live only in the QA profile of this device (keys « lumenQa… »): no account is
// created, nothing is written to the server and the real profile is not touched.
import {canonicalQuestList} from './canonical-quests.js';
import {REAL_SKY_PACKS} from './content.js';

export const QA_SCENARIO_KEY='lumenQaScenario';
// End of Chapter I: every Real Sky quest solved except the very last one.
export const QA_SCENARIOS=Object.freeze(['chapter-end-premium','chapter-end-standard']);
export const isQaScenario=id=>QA_SCENARIOS.includes(id);
export const qaScenarioPremium=id=>id==='chapter-end-premium';

export function qaScenarioProgress(id){
 if(!isQaScenario(id))return null;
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
