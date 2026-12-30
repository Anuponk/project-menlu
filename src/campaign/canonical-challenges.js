// Adapter for existing social challenge links and canonical future challenges.
// Historic links with numeric puzzle_id ALWAYS resolve against the original
// immutable legacy index (not the new visible quest ordinal).
import {canonicalQuestById,canonicalQuestForLegacy,canonicalQuestByOrdinal,originalCanonicalQuestList,canonicalQuestAtGridRevision} from "./canonical-quests.js";
const originalById=new Map(originalCanonicalQuestList().map(q=>[q.id,q]));

export function resolveChallengeQuest(challenge){
 if(!challenge||typeof challenge!=="object")throw Error("Invalid challenge");
 const stable=challenge.stable_quest_id??challenge.stableQuestId;
 const legacy=challenge.puzzle_id??challenge.questId;
 if(stable!=null){
  const quest=canonicalQuestById(String(stable));
  if(!quest)throw Error("Unknown stable challenge quest ID: "+stable);
  if(legacy!=null){
   const index=Number(legacy)-1;
   if(!Number.isSafeInteger(index)||quest.legacyIndex!==index)throw Error("Challenge stable ID / legacy ID mismatch");
  }
  const revision=challenge.grid_revision??challenge.gridRevision??0;
  if(revision===(quest.gridRevision??0))return quest;
  if(revision===0)return originalById.get(quest.id);
  if(revision===1||revision===quest.previousGridRevision){const historical=canonicalQuestAtGridRevision(quest.id,revision);if(historical)return historical;}
  throw Error('Unknown challenge grid revision');
 }
 if(legacy==null)throw Error("Challenge has no quest identity");
 const index=Number(legacy)-1;
 if(!Number.isSafeInteger(index)||index<0)throw Error("Invalid challenge legacy number");
 const quest=canonicalQuestForLegacy(index);
 if(!quest)throw Error("Unresolvable historical challenge quest: "+legacy);
 // #1568: a numeric link that names the revision-1 board keeps it; others follow the live board as before.
 if(quest.gridRevision===5&&quest.previousGridRevision===1&&(challenge.grid_revision??challenge.gridRevision)===1)
  return canonicalQuestAtGridRevision(quest.id,1);
 if(quest.gridRevision===4&&quest.previousGridRevision===0){
  const revision=challenge.grid_revision??challenge.gridRevision??0;
  if(revision===0)return originalById.get(quest.id);
  if(revision!==quest.gridRevision)throw Error('unknown-challenge-grid-revision');
 }
 return quest;
}
export function challengeIdentityForQuest(stableQuestId){
 const quest=canonicalQuestById(stableQuestId);
 if(!quest)throw Error("Unknown quest ID "+stableQuestId);
 return quest.legacyIndex!==null?
  {puzzle_id:quest.legacyIndex+1,stable_quest_id:quest.id}:
  {stable_quest_id:quest.id,...(quest.gridRevision?{grid_revision:quest.gridRevision}:{})};
}
export function canonicalOrdinalForChallenge(challenge){
 return resolveChallengeQuest(challenge).ordinal;
}
// #883: inbox label. puzzle_id is the frozen legacy index (null for stable-only
// quests), never the visible number; an unknown row stays readable.
export function challengeQuestLabel(challenge){
 try{return "Quête "+canonicalOrdinalForChallenge(challenge)}catch{return "Quête inconnue"}
}
