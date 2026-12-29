// Access is derived from existing completion evidence, never written as a win.
// Catalogue identities and memberships, rather than displayed quest numbers,
// define the historical scope. No currency, reward or entitlement is inferred.
import {QUEST_MILESTONES} from './quest-rules.js';
export function questCompleted(quest,progress={}){
 return quest.legacyIndex!==null?!!progress.solved?.[quest.legacyIndex]:!!progress.canonicalQuestState?.[quest.id]?.solved;
}

// #1528: Mon ciel asks one decision per quest it draws, over catalogues of ten thousand quests and
// every past revision. A frozen catalogue is read once: quest by identity, quests by Adventure, in
// the same order. Any other list (a filtered one, a test's) is scanned as before.
const NONE=Object.freeze([]),indexes=new WeakMap();
function indexOf(quests){
 let index=indexes.get(quests);
 if(!index){
  // Frozen once, frozen for good: asked only at the first reading.
  if(!Object.isFrozen(quests))return null;
  index={byId:new Map(),byPack:new Map()};
  for(const quest of quests){
   if(!index.byId.has(quest.id))index.byId.set(quest.id,quest);
   const pack=index.byPack.get(quest.packId);
   if(pack)pack.push(quest);else index.byPack.set(quest.packId,[quest]);
  }
  indexes.set(quests,index);
 }
 return index;
}
function questOf(quests,id){const index=indexOf(quests);return index?index.byId.get(id):quests.find(q=>q.id===id)}
function packOf(quests,packId){const index=indexOf(quests);return index?index.byPack.get(packId)??NONE:quests.filter(q=>q.packId===packId)}

export function constellationCatchupAvailable(quest,progress={},quests,origin=quests.filter(q=>q.legacyIndex!==null)){
 if(!quest||quest.legacyIndex!==null)return false;
 const group=packOf(quests,quest.packId).filter(q=>q.constellationId===quest.constellationId);
 if(!group.some(q=>q.id===quest.id))return false;
 const adventureHistory=packOf(origin,quest.packId);
 const historical=adventureHistory.filter(q=>q.constellationId===quest.constellationId);
 // An entirely new constellation has no local legacy evidence. A completed
 // historical adventure supplies that evidence; merely starting it does not.
 // Canonical completions also preserve a constellation already being played.
 const originFrontier=adventureHistory.find(q=>!questCompleted(q,progress));
 const acquired=historical.some(q=>questCompleted(q,progress))||
  (originFrontier?.packId===quest.packId&&originFrontier?.constellationId===quest.constellationId)||
  (adventureHistory.length>0&&adventureHistory.every(q=>questCompleted(q,progress)))||
  group.some(q=>questCompleted(q,progress));
 return !!acquired&&group.filter(q=>q.ordinal<quest.ordinal).every(q=>questCompleted(q,progress));
}

// One decision for campaign map cards, lists, sky navigation and starts.
// Pack ownership and verified hydration are independent of historical access.
// A previously verified signed-in session may continue sequential play in airplane
// mode. A never-verified session must still hydrate online first. This is only an
// access-policy input: it does not acknowledge or mint any cloud rewards.
export function offlineVerifiedAccess(context={}){
 return context.offline===true&&context.signedIn===true&&context.verifiedSession===true;
}
export function catalogueQuestDecision(quest,progress={},quests=[],context={}){
 if(!quest||!questOf(quests,quest.id))return {status:'missing-content'};
 if(context.packAllowed===false)return {status:context.entitlementsState==='loading'?'entitlements-loading':context.entitlementsState==='error'?'entitlements-unavailable':'pack-locked'};
 // Only a current expected-account completion proof can isolate a replay from
 // a wallet-only hold. Pack ownership and real completion remain mandatory.
 const confirmedReplay=context.signedIn===true&&context.confirmedReplay===true&&questCompleted(quest,progress);
 if(quest.ordinal>QUEST_MILESTONES.discovery&&context.signedIn!==false&&context.cloudReady===false&&!confirmedReplay&&!offlineVerifiedAccess(context))return {status:'sync-required'};
 if(questCompleted(quest,progress))return {status:'ready',reason:'replay'};
 const attempt=context.attempt;
 if(attempt?.startedAt&&attempt.mode!=='challenge'&&
  (String(attempt.questId)===quest.id||(quest.legacyIndex!==null&&Number(attempt.questId)===quest.legacyIndex+1)))return {status:'ready',reason:'preserved-attempt'};
 // #1365: the campaign never requires an account. A guest plays on under its local
 // progress with the same order, packs and limits; an account still waits for its
 // verified cloud profile beyond the discovery quests, also while Auth has not yet
 // answered for a device whose cache belongs to an account (`accountPending`).
 if(quest.ordinal>QUEST_MILESTONES.discovery&&!offlineVerifiedAccess(context)&&
  (context.signedIn!==false&&context.cloudReady===false||context.signedIn===false&&context.accountPending===true))return {status:'sync-required'};
 // Ownership opens an Adventure independently; only its own sequence gates play.
 const adventure=packOf(quests,quest.packId),first=adventure.find(q=>!questCompleted(q,progress));
 if(first?.id===quest.id)return {status:'ready',reason:'sequential'};
 const origin=context.originQuests??quests.filter(q=>q.legacyIndex!==null);
 const frontier=packOf(origin,quest.packId).find(q=>!questCompleted(q,progress));
 if(frontier?.id===quest.id)return {status:'ready',reason:'preserved-frontier'};
 const original=questOf(origin,quest.id);
 if(original&&packOf(origin,original.packId).some(q=>q.ordinal>original.ordinal&&questCompleted(q,progress)))return {status:'ready',reason:'preserved-access'};
 // Preserve an unfinished frontier acquired in ANY intermediate publication,
 // not just the campaign's origin. Each old view is evaluated directly against
 // the same completion evidence; no recursive migration or player write.
 for(const past of context.pastCatalogues??[]){
  const previous=questOf(past,quest.id);
  if(previous&&catalogueQuestDecision(previous,progress,past,{...context,pastCatalogues:[]}).status==='ready')return {status:'ready',reason:'preserved-access'};
 }
 if(!original&&constellationCatchupAvailable(quest,progress,quests,origin))return {status:'ready',reason:'historical-access'};
 const preceding=adventure.filter(q=>q.constellationId===quest.constellationId&&q.ordinal<quest.ordinal);
 const prerequisite=preceding.find(q=>!questCompleted(q,progress))??first;
 return {status:'prerequisite',questId:prerequisite?.id??null};
}

export function insertedQuestDecision(quest,progress={},quests=[],context={}){
 return quest?.legacyIndex===null?catalogueQuestDecision(quest,progress,quests,context):{status:'missing-content'};
}
