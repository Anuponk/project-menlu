import {CONSTELLATIONS,CONSTELLATION_GRID_COUNTS,CONSTELLATION_QUESTS,CAMPAIGN_SIZE_SCHEDULE} from "./data.js";
import {cataloguePackForQuestId,publishedCatalogueQuests} from './catalogue-origin.js';
import generatedContentSnapshot from '../../content/generated/first-adventure.json' with {type:'json'};
import fifthAdventureConfig from '../../content/fifth-adventure-preview.json' with {type:'json'};
import remainingAdventures from '../../content/catalogue/remaining-adventures.json' with {type:'json'};
import chapterII from '../../content/catalogue/chapter-ii-staging.json' with {type:'json'};
import expansionPublication from '../../content/catalogue/expansion-publication.json' with {type:'json'};
import {expansionContent} from './expansion-content.js';

export const CONTENT_MODEL_VERSION=1;
export const BASE_SKY_ID="real-sky";
export const BASE_PACK_ID="base-real-sky";
// Product grouping, independent of the number of available constellations.
export const ADVENTURE_SIZE=10;
const adventureNames=["Premières lueurs","Horizons lointains","Au-delà de l’horizon"];
const adventureId=index=>index===0?BASE_PACK_ID:`real-adventure-${String(index+1).padStart(2,"0")}`;
export const BASE_CONSTELLATION_IDS=Object.freeze(CONSTELLATIONS.map((_,index)=>`real-${String(index+1).padStart(2,"0")}`));

export const BASE_CONSTELLATIONS=Object.freeze(CONSTELLATIONS.map((constellation,index)=>{
 const questIndices=Object.freeze([...(CONSTELLATION_QUESTS[index]||[])]),questStart=questIndices[0]??0;
 return Object.freeze({id:BASE_CONSTELLATION_IDS[index],legacyIndex:index,skyId:BASE_SKY_ID,packId:adventureId(Math.floor(index/ADVENTURE_SIZE)),label:constellation.name,questStart,questCount:questIndices.length,questIndices});
}));

export function baseCampaignQuestCount(){
 return Object.keys(CAMPAIGN_SIZE_SCHEDULE).length;
}
export function baseQuestId(index){
 const i=Number(index);
 return Number.isInteger(i)&&i>=0&&i<baseCampaignQuestCount()?`base-q${String(i+1).padStart(3,"0")}`:null;
}

// #1175: Chapter II, the Imaginary Sky. Its adventures are neither included nor sold:
// access 'premium' means « part of LUMEN Premium », with no product of its own.
export const IMAGINARY_SKY_ID="imaginary-sky";
export const PREMIUM_PACK_ACCESS="premium";
if(chapterII.schema!=='lumen-chapter-catalogue-v1'||chapterII.status!=='published'||chapterII.sky.id!==IMAGINARY_SKY_ID||chapterII.adventures.some(p=>p.skyId!==IMAGINARY_SKY_ID||p.access!==PREMIUM_PACK_ACCESS))throw Error('chapter-ii-staging.json');
// #1266: chapters III to X, read from the publication switch. While it holds no chapter
// (content/catalogue/expansion-publication.json), every list below is the one it was.
export const EXPANSION_CONTENT=expansionContent(expansionPublication);
export const CONTENT_SKIES=Object.freeze([
 Object.freeze({id:BASE_SKY_ID,kind:"real",label:"Le vrai ciel",order:0}),
 Object.freeze({id:chapterII.sky.id,kind:chapterII.sky.kind,label:chapterII.sky.label,order:chapterII.sky.order}),
 ...EXPANSION_CONTENT.skies
]);

const LEGACY_CONTENT_PACKS=Object.freeze(Array.from({length:Math.ceil(BASE_CONSTELLATIONS.length/ADVENTURE_SIZE)},(_,index)=>{
 const entries=BASE_CONSTELLATIONS.slice(index*ADVENTURE_SIZE,(index+1)*ADVENTURE_SIZE);
 const questIndices=Object.freeze(entries.flatMap(c=>c.questIndices||[]).sort((a,b)=>a-b));
 return Object.freeze({id:adventureId(index),skyId:BASE_SKY_ID,kind:index===0?"base":"addon",access:index===0?"included":"locked",order:index,displayName:adventureNames[index]||`Aventure ${index+1}`,shortDescription:index===0?"Tes premières constellations":"Une nouvelle aventure dans le vrai ciel",legacyQuestStart:questIndices[0]??0,questCount:questIndices.length,questIndices,constellationIds:Object.freeze(entries.map(c=>c.id))});
}));

// Read the published asset's descriptor. VM fixtures inject this same input;
// test loading constraints must never duplicate catalogue counts in production.
const generatedManifest=generatedContentSnapshot.manifest;
export const GENERATED_CONSTELLATIONS=Object.freeze(generatedManifest.constellations.map((c,index)=>Object.freeze({
 ...c,legacyIndex:BASE_CONSTELLATIONS.length+index,
 questStart:c.questIndices[0],questCount:c.questIndices.length
})));
// Reserved canonical identities for the six remaining constellations of adventure 3.
// These slots have audited canonical puzzles, but are not yet exposed by the legacy
// numeric gameplay engine. Keep historical quest indices and cloud save keys intact.
export const RESERVED_ADVENTURE_03_CONSTELLATIONS=Object.freeze([
 ["real-adventure-03-new-01","Dauphin","Del"],
 ["real-adventure-03-new-02","Petit Cheval","Equ"],
 ["real-adventure-03-new-03","Hercule","Her"],
 ["real-adventure-03-new-04","Lièvre","Lep"],
 ["real-adventure-03-new-05","Licorne","Mon"],
 ["real-adventure-03-new-06","Ophiuchus","Oph"]
].map(([id,label,iau],index)=>Object.freeze({
 id,label,iau,skyId:BASE_SKY_ID,packId:"real-adventure-03",
 legacyIndex:BASE_CONSTELLATIONS.length+GENERATED_CONSTELLATIONS.length+index,
 questStart:null,questCount:publishedCatalogueQuests().filter(q=>q.constellationId===id).length,questIndices:Object.freeze([]),
 canonicalOnly:true
})));

export const FIFTH_ADVENTURE_PACK=Object.freeze({
 id:fifthAdventureConfig.id,skyId:fifthAdventureConfig.skyId,kind:'addon',access:fifthAdventureConfig.access,order:fifthAdventureConfig.order,
 displayName:fifthAdventureConfig.displayName,shortDescription:'Dix nouvelles constellations du ciel réel',
 questCount:fifthAdventureConfig.constellations.length*fifthAdventureConfig.questsPerConstellation,questIndices:Object.freeze([]),
 constellationIds:Object.freeze(fifthAdventureConfig.constellations.map(c=>c.id)),canonicalOnly:true
});
export const FIFTH_ADVENTURE_CONSTELLATIONS=Object.freeze(fifthAdventureConfig.constellations.map((c,index)=>Object.freeze({
 id:c.id,label:c.name,iau:c.iau,skyId:fifthAdventureConfig.skyId,packId:fifthAdventureConfig.id,
 legacyIndex:null,questStart:null,questCount:fifthAdventureConfig.questsPerConstellation,
 questIndices:Object.freeze([]),canonicalOnly:true,displayOrder:index
})));
const completionPacks=remainingAdventures.adventures.map(p=>Object.freeze({
 id:p.id,skyId:p.skyId,kind:p.kind,access:p.access,order:p.order,displayName:p.displayName,
 shortDescription:p.shortDescription,narrative:p.narrative,finale:p.finale,
 questCount:p.constellations.length*p.questsPerConstellation,questIndices:Object.freeze([]),
 constellationIds:Object.freeze(p.constellations.map(c=>c.id)),canonicalOnly:true
}));
const completionConstellations=remainingAdventures.adventures.flatMap(p=>p.constellations.map((c,index)=>Object.freeze({
 id:c.id,label:c.name,iau:c.iau,skyId:p.skyId,packId:p.id,legacyIndex:null,questStart:null,
 questCount:p.questsPerConstellation,questIndices:Object.freeze([]),canonicalOnly:true,displayOrder:index
})));
const chapterIIPacks=chapterII.adventures.map(p=>Object.freeze({
 id:p.id,skyId:p.skyId,kind:p.kind,access:p.access,order:p.order,displayName:p.displayName,
 shortDescription:p.shortDescription,
 questCount:p.constellations.length*p.questsPerConstellation,questIndices:Object.freeze([]),
 constellationIds:Object.freeze(p.constellations.map(c=>c.id)),canonicalOnly:true
}));
const chapterIIConstellations=chapterII.adventures.flatMap(p=>p.constellations.map((c,index)=>Object.freeze({
 id:c.id,label:c.name,skyId:p.skyId,packId:p.id,legacyIndex:null,questStart:null,
 questCount:p.questsPerConstellation,questIndices:Object.freeze([]),canonicalOnly:true,displayOrder:index
})));
export const CONTENT_PACKS=Object.freeze([...LEGACY_CONTENT_PACKS.map(pack=>pack.id==="real-adventure-03"
 ?Object.freeze({...pack,constellationIds:Object.freeze([...pack.constellationIds,...RESERVED_ADVENTURE_03_CONSTELLATIONS.map(c=>c.id)])})
 :pack),Object.freeze({...generatedManifest.pack,legacyQuestStart:generatedManifest.pack.questIndices[0]}),FIFTH_ADVENTURE_PACK,...completionPacks,...chapterIIPacks,...EXPANSION_CONTENT.packs]);
export const CONTENT_CONSTELLATIONS=Object.freeze([...BASE_CONSTELLATIONS,...GENERATED_CONSTELLATIONS,...RESERVED_ADVENTURE_03_CONSTELLATIONS,...FIFTH_ADVENTURE_CONSTELLATIONS,...completionConstellations,...chapterIIConstellations,...EXPANSION_CONTENT.constellations]);

// #1175: what LUMEN Premium opens beyond the Real Sky. A Premium account holds these
// adventures as long as it is Premium; one it has started stays open afterwards, like
// every started adventure (hasPackAccess).
export const PREMIUM_PACK_IDS=Object.freeze(CONTENT_PACKS.filter(pack=>pack.access===PREMIUM_PACK_ACCESS).map(pack=>pack.id));
export function withPremiumPacks(entitlements=[],premium=false){
 return premium?[...(Array.isArray(entitlements)?entitlements:[...entitlements]),...PREMIUM_PACK_IDS]:entitlements;
}

// The Real Sky alone: astronomy, facts and the shop never reach beyond it.
export const REAL_SKY_PACKS=Object.freeze(CONTENT_PACKS.filter(pack=>pack.skyId===BASE_SKY_ID));
export const REAL_SKY_CONSTELLATIONS=Object.freeze(CONTENT_CONSTELLATIONS.filter(c=>c.skyId===BASE_SKY_ID));

export function normalizeEntitlements(rows=[]){
 return new Set((rows instanceof Set?[...rows]:Array.isArray(rows)?rows:[])
  .map(row=>typeof row==="string"?row:(row?.entitlement??row?.pack_id??row?.packId??row?.content_id??row?.contentId??row?.id))
  .filter(Boolean)
  .map(String));
}

// #1266: the adventures a stable-quest store has started, read once per store. A store is
// never changed in place (every write replaces it), and reading all of it again for each
// adventure cost seconds once a save held a thousand quests.
const startedPacks=new WeakMap();
function canonicalStartedPacks(rows){
 if(!rows||typeof rows!=="object")return new Set();
 let packs=startedPacks.get(rows);
 if(!packs){
  packs=new Set();
  for(const [id,value] of Object.entries(rows))if(value?.solved){const packId=cataloguePackForQuestId(id);if(packId)packs.add(packId)}
  startedPacks.set(rows,packs);
 }
 return packs;
}
export function hasPackAccess(pack,entitlements=[],progress={},attempt=null){
 if(!pack)return false;
 if(pack.access==="included"||pack.kind==="base")return true;
 const questIndices=pack.questIndices||[];
 const started=questIndices.length>0&&Object.keys(progress.solved||{}).some(key=>progress.solved[key]&&questIndices.includes(Number(key)));
 const canonicalStarted=canonicalStartedPacks(progress.canonicalQuestState).has(pack.id);
 const active=attempt?.startedAt&&attempt.mode!=="challenge"&&(questIndices.includes(Number(attempt.questId)-1)||cataloguePackForQuestId(attempt.questId)===pack.id);
 return normalizeEntitlements(entitlements).has(pack.id)||!!started||canonicalStarted||!!active||(Array.isArray(progress.legacyAdventureAccess)&&progress.legacyAdventureAccess.includes(pack.id));
}

export function preserveStartedAdventureAccess(progress,attempt=null,packs=CONTENT_PACKS){
 const prior=Array.isArray(progress.legacyAdventureAccess)?progress.legacyAdventureAccess:[],next=new Set(prior);
 for(const pack of packs)if(pack.access!=="included"&&hasPackAccess(pack,[],progress,attempt))next.add(pack.id);
 if(next.size===prior.length)return false;
 progress.legacyAdventureAccess=[...next];return true;
}

export function packForLegacyQuest(index,packs=CONTENT_PACKS){
 const i=Number(index);if(!Number.isInteger(i)||i<0)return null;
 return packs.find(pack=>{
  if(Array.isArray(pack.questIndices))return pack.questIndices.includes(i);
  const start=Number(pack.legacyQuestStart),count=Number(pack.questCount);
  return Number.isInteger(start)&&Number.isInteger(count)&&i>=start&&i<start+count;
 })||null;
}

export function contentAccessForLegacyQuest(index,entitlements=[],packs=CONTENT_PACKS,progress={},attempt=null){
 const pack=packForLegacyQuest(index,packs);
 return {pack,accessible:hasPackAccess(pack,entitlements,progress,attempt)};
}

export function contentRegistrySnapshot({skies=CONTENT_SKIES,packs=CONTENT_PACKS}={}){
 return {
  version:CONTENT_MODEL_VERSION,
  skies:skies.map(x=>({...x})),
  packs:packs.map(x=>({...x,constellationIds:[...(x.constellationIds||[])]}))
 };
}


export function contentMapModel(entitlements=[],{
 skies=CONTENT_SKIES,
 packs=CONTENT_PACKS,
 constellations=CONTENT_CONSTELLATIONS,progress={},attempt=null,entitlementsState='ready'
}={}){
 const entitlementSet=normalizeEntitlements(entitlements);
 return {
  version:CONTENT_MODEL_VERSION,
  skies:skies.map(sky=>{
   const skyPacks=packs.filter(pack=>pack.skyId===sky.id).sort((a,b)=>(a.order||0)-(b.order||0));
   const packViews=skyPacks.map(pack=>{
    const accessible=hasPackAccess(pack,entitlementSet,progress,attempt);
    return {
     ...pack,
     accessible,
     accessStatus:accessible?'ready':entitlementsState,
     ...(!accessible&&entitlementsState==='loading'?{lockReason:'Vérification des droits en cours…'}:!accessible&&entitlementsState==='error'?{lockReason:'Droits indisponibles pour le moment. Réessaie en ligne.'}:{}),
     constellations:constellations.filter(c=>c.packId===pack.id).sort((a,b)=>(a.legacyIndex??999999)-(b.legacyIndex??999999)).map(c=>({...c,accessible}))
    };
   });
   return {...sky,packs:packViews,constellations:packViews.flatMap(pack=>pack.constellations)};
  })
 };
}
