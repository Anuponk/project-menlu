// Canonical campaign view for #222. Stable quest IDs are authoritative here;
// the legacy numeric index remains the key in existing cloud saves.
import staged from "../../content/generated/issue-222-additions.json" with {type:"json"};
import diverse from "../../content/generated/diverse-adventures-3-4.json" with {type:"json"};
import fifth from '../../content/generated/fifth-adventure-candidates.json' with {type:'json'};
import completion from '../../content/generated/remaining-adventures.json' with {type:'json'};
import imaginary from '../../content/generated/chapter-ii-grids.json' with {type:'json'};
import logicalReplacements from '../../content/generated/logical-grids-v1.json' with {type:'json'};
import mixedReplacements from '../../content/generated/logical-grids-v2.json' with {type:'json'};
import targetedRealSkyLot1 from '../../content/generated/targeted-diversity-lot-1.json' with {type:'json'};
import petiteOurseReplacements from '../../content/generated/petite-ourse-grids-v3.json' with {type:'json'};
import onboardingReplacements from '../../content/generated/onboarding-grids-650.json' with {type:'json'};
import expansionPlay from '../../content/generated/expansion-play.json' with {type:'json'};
import continuityReplacements from '../../content/generated/quest-grid-continuity-1568.json' with {type:'json'};
const diverseById=new Map(diverse.puzzles.map(q=>[q.id,q]));
if(diverse.schema!=="lumen-grid-overrides-v1"||diverseById.size!==diverse.puzzles.length)throw Error("Invalid diversity override manifest");
import {CONTENT_PACKS,CONTENT_CONSTELLATIONS,EXPANSION_CONTENT,REAL_SKY_PACKS,hasPackAccess} from "./content.js";
import {playableQuest,playableQuestCount} from "./playable-quests.js";
import {qualifyDifficulty} from "./difficulty.js";
import {constellationCatchupAvailable,catalogueQuestDecision,questCompleted} from "./catalogue-access.js";
import {originQuests,pastCatalogues,publishedCatalogueQuests,publishedExpansionChapters} from './catalogue-origin.js';
import {expansionPlayIndex} from './expansion-quests.js';
import {buildQuestDefinitions} from './quest-definition.js';
import {questRewardDefinition} from './quest-rewards.js';

const slots=buildQuestDefinitions(publishedCatalogueQuests(),CONTENT_PACKS,CONTENT_CONSTELLATIONS);
const added=new Map([...staged.quests,...fifth.quests,...completion.quests,...imaginary.quests].map(q=>[q.id,q]));
if(imaginary.schema!=='lumen-chapter-ii-grids-v1'||imaginary.status!=='proof-audited'||imaginary.questCount!==imaginary.quests.length)throw Error('chapter-ii-grids.json');
if(staged.status!=="staged-only"||fifth.status!=='staging-proof-audited'||completion.schema!=='lumen-iau-completion-grids-v1'||completion.status!=='proof-audited'||completion.questCount!==completion.quests.length||added.size!==staged.quests.length+fifth.quests.length+completion.quests.length+imaginary.quests.length)throw Error("Invalid staged content");
// One pass each: the catalogue grows by whole chapters, so nothing below may compare
// every quest with every other one (#1266).
const constellationTotals=new Map();
for(const slot of slots)constellationTotals.set(slot.constellationId,(constellationTotals.get(slot.constellationId)??0)+1);
// #1266: chapters III to X. The catalogue revision, the content model and the grids
// must name the same chapters (none today). A quest of these chapters is a full
// catalogue entry from the start; its grid is decoded at its first reading only.
const expansionGrids=expansionPlayIndex(expansionPlay);
if(String(expansionGrids.chapters)!==String(publishedExpansionChapters)||String(EXPANSION_CONTENT.numbers)!==String(publishedExpansionChapters))throw Error('expansion-publication-mismatch');
function expansionQuest(slot){
 const read=()=>{const grid=expansionGrids.grid(slot.id);if(!grid)throw Error('expansion-grid-missing:'+slot.id);return grid};
 let difficulty=null;
 const lazy=key=>({enumerable:true,get:()=>read()[key]});
 return Object.freeze(Object.defineProperties({...slot,rewards:questRewardDefinition(slot,{total:constellationTotals.get(slot.constellationId)})},{
  size:lazy('size'),reg:lazy('reg'),sol:lazy('sol'),audit:lazy('audit'),logical:lazy('logical'),
  difficulty:{enumerable:true,get:()=>difficulty??=qualifyDifficulty({packId:slot.packId,logical:read().logical})},
  family:lazy('family')}));
}
const originalAll=Object.freeze(slots.map(slot=>{
 if(slot.legacyIndex===null&&!added.has(slot.id)&&slot.id.startsWith('expansion-c'))return expansionQuest(slot);
 const original=slot.legacyIndex===null?added.get(slot.id):playableQuest(slot.legacyIndex);
 if(!original||original.id!==slot.id)throw Error("Missing canonical grid "+slot.id);
 if(slot.legacyIndex===null&&(!original.audit?.ok||original.audit.solutions!==1))throw Error("Unaudited grid "+slot.id);
 const replacement=diverseById.get(slot.id);
 if(replacement&&(replacement.packId!==slot.packId||replacement.ordinal!==slot.ordinal))throw Error("Invalid diversity override target "+slot.id);
 const grid=replacement||original;
 return Object.freeze({...slot,rewards:questRewardDefinition(slot,{total:constellationTotals.get(slot.constellationId)}),size:grid.size??grid.reg.length,reg:grid.reg,sol:grid.sol,audit:grid.audit??null,...(grid.logical?{logical:grid.logical}:{}),difficulty:qualifyDifficulty(grid),family:grid.family??null});
}));
// Gameplay revisions are separate from immutable membership/access origins.
// Existing completion/rewards keep their stable IDs; only active boards expire.
const originalIds=new Set(originalAll.map(q=>q.id));
const logicalById=new Map(logicalReplacements.quests.map(q=>[q.id,q]));
if(logicalReplacements.schema!=='lumen-logical-grid-replacements-v1'||logicalById.size!==logicalReplacements.quests.length||[...logicalById.keys()].some(id=>!originalIds.has(id)))throw Error('Invalid logical grid revisions');
// #650/#692: owner-approved onboarding boards for Adventure 1 quests 3-7. Soft
// revision 1 keeps completion, badges, stars and times; revision 0 keeps the
// original boards for historical links. The displayed label is unchanged.
// Quest 7 (#692) is the only non-legacy entry; it is never in the v1/v2 layers.
const onboardingById=new Map(onboardingReplacements.quests.map(q=>[q.id,q]));
if(onboardingReplacements.schema!=='lumen-onboarding-grid-revision-v1'||onboardingById.size!==onboardingReplacements.quests.length||[...onboardingById.keys()].some(id=>logicalById.has(id)||!originalIds.has(id)))throw Error('Invalid onboarding grid revision manifest');
function onboardingRevision(original){
 const replacement=onboardingById.get(original.id);if(!replacement)return original;
 if(replacement.legacyIndex!==original.legacyIndex||replacement.packId!==original.packId||replacement.constellationId!==original.constellationId||replacement.ordinal!==original.ordinal||replacement.size!==original.size||replacement.previousGridRevision!==0||replacement.gridRevision!==1)throw Error('Invalid onboarding replacement '+original.id);
 return Object.freeze({...original,reg:replacement.reg,sol:replacement.sol,gridRevision:1});
}
const revisionOne=Object.freeze(originalAll.map(original=>{
 const replacement=logicalById.get(original.id);if(!replacement)return onboardingRevision(original);
 if(replacement.packId!==original.packId||replacement.constellationId!==original.constellationId||replacement.ordinal!==original.ordinal||replacement.gridRevision!==1||!replacement.logical?.solved)throw Error('Invalid logical replacement '+original.id);
 const grid={...original,size:replacement.size,reg:replacement.reg,sol:replacement.sol,audit:replacement.audit,family:replacement.family,logical:replacement.logical,logicalTier:replacement.logicalTier,gridRevision:replacement.gridRevision};
 return Object.freeze({...grid,difficulty:qualifyDifficulty(grid)});
}));
const mixedById=new Map(mixedReplacements.quests.map(q=>[q.id,q]));
if(mixedReplacements.schema!=='lumen-logical-grid-replacements-v2'||mixedById.size!==mixedReplacements.quests.length||[...mixedById.keys()].some(id=>!originalIds.has(id)))throw Error('Invalid mixed grid revision manifest');
const revisionTwo=Object.freeze(revisionOne.map(previous=>{
 const replacement=mixedById.get(previous.id);if(!replacement)return previous;
 if(replacement.packId!==previous.packId||replacement.constellationId!==previous.constellationId||replacement.ordinal!==previous.ordinal||replacement.previousGridRevision!==(previous.gridRevision??0)||!replacement.logical?.solved||replacement.gridRevision!==(replacement.gridHash===replacement.previousGridHash?replacement.previousGridRevision:2))throw Error('Invalid mixed replacement '+previous.id);
 const grid={...previous,size:replacement.size,reg:replacement.reg,sol:replacement.sol,audit:replacement.audit,family:replacement.family,logical:replacement.logical,logicalTier:replacement.logicalTier,gridRevision:replacement.gridRevision};
 return Object.freeze({...grid,difficulty:qualifyDifficulty(grid)});
}));
// #1226: a board revision only. Keep the revision-2 puzzle for existing
// daily entries and social links. Do not reset progress or migrate player data.
const petiteOurseById=new Map(petiteOurseReplacements.quests.map(q=>[q.id,q]));
const petiteOurse=revisionTwo.filter(q=>q.constellationId==='iau-umi');
if(petiteOurseReplacements.schema!=='lumen-petite-ourse-grid-replacements-v1'
 ||petiteOurseById.size!==petiteOurseReplacements.quests.length
 ||petiteOurseById.size!==petiteOurse.length
 ||petiteOurse.some(q=>!petiteOurseById.has(q.id)))throw Error('petite-ourse-manifest');
const revisionThree=Object.freeze(revisionTwo.map(previous=>{
 const replacement=petiteOurseById.get(previous.id);
 if(!replacement)return previous;
 if(replacement.packId!==previous.packId||replacement.constellationId!==previous.constellationId
  ||replacement.ordinal!==previous.ordinal||replacement.position!==previous.position
  ||replacement.previousGridRevision!==previous.gridRevision||replacement.gridRevision!==3
  ||replacement.size!==previous.size||!replacement.logical?.solved
  ||!replacement.audit?.ok||replacement.audit.solutions!==1)throw Error('petite-ourse-replacement:'+previous.id);
 const grid={...previous,reg:replacement.reg,sol:replacement.sol,audit:replacement.audit,family:replacement.family,
  logical:replacement.logical,gridRevision:replacement.gridRevision,previousGridRevision:previous.gridRevision};
 return Object.freeze({...grid,difficulty:qualifyDifficulty(grid)});
}));
// #1229: keep original quest identities and the recorded revision-0/2 grids.
const targetedOrdinals=new Set([32,33,34,37,73,74,76,77,78,831,834,835,836,837,838,839]);
const targetedEntries=new Map(targetedRealSkyLot1.quests.map(q=>[q.id,q]));
if(targetedRealSkyLot1.schema!=='lumen-targeted-real-sky-candidates-v1'||targetedRealSkyLot1.status!=='release-versioned'
 ||targetedEntries.size!==targetedOrdinals.size||targetedEntries.size!==targetedRealSkyLot1.quests.length
 ||revisionThree.filter(q=>targetedOrdinals.has(q.ordinal)&&targetedEntries.has(q.id)).length!==targetedOrdinals.size)
 throw Error('real-sky-targeted-lot-1');
const revisionFour=Object.freeze(revisionThree.map(previous=>{
 const replacement=targetedEntries.get(previous.id);
 if(!replacement)return previous;
 if(replacement.packId!==previous.packId||replacement.constellationId!==previous.constellationId
  ||replacement.ordinal!==previous.ordinal||replacement.position!==previous.position||replacement.legacyIndex!==previous.legacyIndex
  ||replacement.previousGridRevision!==(previous.gridRevision??0)||replacement.size!==previous.size
  ||!replacement.logical?.solved||!replacement.audit?.ok||replacement.audit.solutions!==1)
  throw Error('real-sky-targeted-grid:'+previous.id);
 const grid={...previous,reg:replacement.reg,sol:replacement.sol,audit:replacement.audit,
  family:replacement.family,gridRevision:4,previousGridRevision:previous.gridRevision??0};
 return Object.freeze(previous.legacyIndex===null
  ? {...grid,logical:replacement.logical,difficulty:qualifyDifficulty({...grid,logical:replacement.logical})}
  : grid); // Legacy display band and reward policy remain the original ones.
}));
// #1568: quest 5 of Adventure 1 only, from soft revision 1 to revision 5. Same
// identity, label, rewards and display band; revision 1 stays readable for old
// links. Its leaderboard keeps the revision-1 times (server continuity), so the
// switch needs the matching migration applied first (GRID_CATALOG #1568).
const continuityById=new Map(continuityReplacements.quests.map(q=>[q.id,q]));
if(continuityReplacements.schema!=='lumen-quest-grid-continuity-v1'||continuityById.size!==1||!continuityById.has('base-q005'))throw Error('quest-grid-continuity-manifest');
const all=Object.freeze(revisionFour.map(previous=>{
 const replacement=continuityById.get(previous.id);
 if(!replacement)return previous;
 if(replacement.legacyIndex!==previous.legacyIndex||replacement.packId!==previous.packId||replacement.constellationId!==previous.constellationId
  ||replacement.ordinal!==previous.ordinal||replacement.size!==previous.size||replacement.previousGridRevision!==(previous.gridRevision??0)
  ||replacement.gridRevision!==5||replacement.proof?.solutions!==1||!(replacement.logical?.advancedDeductions===0))
  throw Error('quest-grid-continuity:'+previous.id);
 return Object.freeze({...previous,reg:replacement.reg,sol:replacement.sol,gridRevision:5,previousGridRevision:previous.gridRevision??0});
}));
export function canonicalQuestListForRevision(revision){
 const list=revision===0?originalAll:revision===1?revisionOne:revision===2?revisionTwo:revision===3?revisionThree:revision===4?revisionFour:revision===5?all:null;
 if(!list)throw Error('Unknown catalogue grid revision');return [...list];
}
export function canonicalQuestAtGridRevision(id,revision){
 const quest=canonicalQuestListForRevision(revision).find(q=>q.id===id);
 return quest&&(quest.gridRevision??0)===revision?quest:null;
}
// Audit/rollback tooling only: frozen original grid contracts remain verifiable.
export function originalCanonicalQuestList(){return [...originalAll]}
const byId=new Map(all.map(q=>[q.id,q]));
if(byId.size!==all.length||all.filter(q=>q.legacyIndex!==null).length!==playableQuestCount()||[...added.keys()].some(id=>!byId.has(id))||[...diverseById.keys()].some(id=>!byId.has(id)))throw Error("Inconsistent canonical catalogue");
const byLegacy=new Map(all.filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,q]));
export function canonicalQuestCount(){return all.length}
export function canonicalQuestByOrdinal(number){return all[number-1]??null}
export function canonicalQuestById(id){return byId.get(String(id))??null}
export function canonicalQuestForLegacy(index){return byLegacy.get(Number(index))??null}
export function canonicalQuestList(){return [...all]}
// Presentation reads the same stable identities as access/completion. It never
// derives counts from historical drawing slots or changes persisted rewards.
// #1266: the quests of an adventure or of a constellation of the whole catalogue are
// indexed once; the screens ask for them for every card they draw.
const byPack=new Map(),byConstellation=new Map();
for(const q of all){
 if(!byPack.has(q.packId))byPack.set(q.packId,[]);byPack.get(q.packId).push(q);
 if(!byConstellation.has(q.constellationId))byConstellation.set(q.constellationId,[]);byConstellation.get(q.constellationId).push(q);
}
// Copies in catalogue order, as canonicalQuestList().filter(...) gave them.
export function canonicalPackQuests(packId){return [...(byPack.get(packId)??[])]}
export function canonicalConstellationQuests(constellationId){return [...(byConstellation.get(constellationId)??[])]}
function scopeMembers(scope,quests){
 if(quests!==all)return quests.filter(q=>(!scope.constellationId||q.constellationId===scope.constellationId)&&(!scope.packId||q.packId===scope.packId));
 if(scope.constellationId){const members=byConstellation.get(scope.constellationId)??[];return scope.packId?members.filter(q=>q.packId===scope.packId):members}
 return scope.packId?byPack.get(scope.packId)??[]:all;
}
export function canonicalScopeProgress(progress={},scope={},quests=all){
 const members=scopeMembers(scope,quests);
 const badges={autonomy:0,speed:0,noError:0,mastery:0};
 for(const quest of members){
  const record=quest.legacyIndex!==null?progress.performances?.[quest.legacyIndex]:progress.canonicalQuestState?.[quest.id];
  const earned=quest.legacyIndex!==null&&!(record?.version>=2)?{}:record?.badges||{};
  for(const key of Object.keys(badges))if(earned[key])badges[key]++;
 }
 const completed=members.filter(q=>questCompleted(q,progress)).length,total=members.length;
 return {total,completed,complete:total>0&&completed===total,badges,mastered:total>0&&badges.mastery===total};
}
// #1175: « the campaign » is the Real Sky (Chapter I). Its end keeps its own celebration
// and statistics whatever is published after it; later chapters are announced by the
// chapter transition, never by a longer campaign.
const realSkyPackIds=new Set(REAL_SKY_PACKS.map(pack=>pack.id));
const realSky=Object.freeze(all.filter(q=>realSkyPackIds.has(q.packId)));
export function realSkyQuestList(){return [...realSky]}
export function canonicalCampaignComplete(progress={},quests=realSky){
 return canonicalScopeProgress(progress,{},quests).complete;
}
export function canonicalQuestMilestone(quest,quests=all){
 if(!quest)return null;
 const members=quests.filter(q=>q.constellationId===quest.constellationId),position=members.findIndex(q=>q.id===quest.id);
 if(position<0)return null;
 const label=CONTENT_CONSTELLATIONS.find(c=>c.id===quest.constellationId)?.label||quest.constellationId;
 if(position===members.length-1)return {kind:'boss',title:'✹ Défi final · '+label.replace(' · Grand Chariot',''),copy:'Dernière quête de la constellation.'};
 if(position===Math.floor((members.length-1)/2))return {kind:'mid',title:'✦ Défi de constellation',copy:'Étape intermédiaire de la constellation.'};
 return null;
}
export function canonicalNextUnsolved(solvedLegacy={},solvedIds={}){
 return all.find(q=>!(q.legacyIndex!==null?solvedLegacy[q.legacyIndex]:solvedIds[q.id]))??null;
}

// A player who already finished a constellation's original quests may catch up
// on newly inserted quests there without being held behind additions elsewhere.
// Never grant a completion: each inserted quest still requires earlier quests
// within its own constellation, including earlier inserted ones.
export function canonicalConstellationCatchupAvailable(quest,progress={},quests=all){
 return constellationCatchupAvailable(quest,progress,quests,quests===all?originQuests(progress):undefined);
}

export function canonicalInsertedQuestDecision(quest,progress={},context={}){
 return quest?.legacyIndex===null?canonicalCampaignQuestDecision(quest,progress,context):{status:'missing-content'};
}
export function canonicalCampaignQuestDecision(quest,progress={},context={}){
 const pack=CONTENT_PACKS.find(p=>p.id===quest?.packId);
 const packAllowed=!!pack&&hasPackAccess(pack,context.entitlements??[],progress,context.attempt??null);
 let origin;
 try{origin=originQuests(progress)}catch{return {status:'catalogue-incompatible'}}
 return catalogueQuestDecision(quest,progress,all,{...context,packAllowed,originQuests:origin,pastCatalogues:pastCatalogues(progress)});
}

// User-facing catalogue numbering is deliberately separate from legacy save keys.
// This view is safe for preview/admin surfaces before a gameplay cutover.
export function canonicalDisplayForLegacy(index){
 const quest=canonicalQuestForLegacy(index);
 return quest?Object.freeze({number:quest.ordinal,total:all.length,id:quest.id,
  constellationId:quest.constellationId,adventureId:quest.packId,legacyNumber:quest.legacyIndex+1}):null;
}
export function canonicalAdventureSummary(progress={}){
 const solved=progress.solved||{},newState=progress.canonicalQuestState||{};
 return CONTENT_PACKS.map(pack=>{
  const quests=all.filter(q=>q.packId===pack.id);
  const completed=quests.filter(q=>q.legacyIndex!==null?!!solved[q.legacyIndex]:!!newState[q.id]?.solved).length;
  return Object.freeze({id:pack.id,title:pack.displayName,firstQuest:quests[0]?.ordinal??null,
   lastQuest:quests.at(-1)?.ordinal??null,quests:quests.length,completed,
   constellations:new Set(quests.map(q=>q.constellationId)).size});
 });
}

/** Visible campaign progress: count distinct completed canonical quests only in accessible adventures. */
export function unlockedAdventureProgress(progress={},entitlements=[],attempt=null,packs=CONTENT_PACKS,quests=all){
 const unlocked=new Set(packs.filter(pack=>hasPackAccess(pack,entitlements,progress,attempt)).map(pack=>pack.id));
 const solved=progress.solved||{},canonical=progress.canonicalQuestState||{};
 const accessible=quests.filter(quest=>unlocked.has(quest.packId));
 return Object.freeze({completed:accessible.filter(quest=>quest.legacyIndex!==null?!!solved[quest.legacyIndex]:!!canonical[quest.id]?.solved).length,total:accessible.length});
}
