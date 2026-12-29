import history from '../../content/catalogue/access-origins.json' with {type:'json'};
import {expansionQuestIdentities} from './expansion-quests.js';

export const currentCatalogueOrigin=history.current;
// #1266: a revision either lists its quests, or extends an earlier one with whole
// chapters III to X, whose identities are regular and therefore never listed
// ({revision, extends, expansion:{chapters}}). Both give the same kind of list.
const versions=new Map();
for(const entry of history.catalogues){
 if(Array.isArray(entry.quests)){versions.set(entry.revision,Object.freeze(entry.quests));continue}
 const base=versions.get(entry.extends),chapters=entry.expansion?.chapters;
 if(!base||!Array.isArray(chapters)||!chapters.length||entry.revision<=entry.extends)throw Error('catalogue-revision:'+entry.revision);
 versions.set(entry.revision,Object.freeze([...base,...expansionQuestIdentities(chapters).map((quest,index)=>Object.freeze({id:quest.id,ordinal:base.length+index+1,legacyIndex:null,packId:quest.packId,constellationId:quest.constellationId}))]));
}
// The chapters III to X of the current catalogue, in order ([] when none is published).
export const publishedExpansionChapters=Object.freeze([...(history.catalogues.find(entry=>entry.revision===history.current)?.expansion?.chapters??[])]);
export function publishedCatalogueQuests(){return versions.get(currentCatalogueOrigin)}
const currentPacks=new Map(versions.get(currentCatalogueOrigin).map(q=>[q.id,q.packId]));
export function cataloguePackForQuestId(id){return currentPacks.get(String(id))??null}
export function catalogueOrigin(profile={}){
 if(Object.hasOwn(profile,'catalogueOrigin')){
  if(!Number.isSafeInteger(profile.catalogueOrigin)||!versions.has(profile.catalogueOrigin))throw Error('Unsupported catalogue origin');
  return profile.catalogueOrigin;
 }
 const played=Object.values(profile.solved??{}).some(Boolean)||Object.values(profile.canonicalQuestState??{}).some(entry=>entry?.solved);
 return played?history.catalogues[0].revision:currentCatalogueOrigin;
}
export function originQuests(profile){return versions.get(catalogueOrigin(profile))}
export function pastCatalogues(profile){
 const origin=catalogueOrigin(profile);
 return history.catalogues.filter(entry=>entry.revision>=origin&&entry.revision<currentCatalogueOrigin).map(entry=>versions.get(entry.revision));
}
// An older origin preserves at least as much historical access. This metadata
// never proves pack ownership and never grants completion or economic rewards.
export function mergeCatalogueOrigin(local,cloud){
 try{
  if(local.catalogueOrigin===undefined&&cloud.catalogueOrigin===undefined)return {ok:true};
  const remote=catalogueOrigin(cloud);
  if(local.catalogueOrigin!==undefined&&catalogueOrigin(local)!==remote)return {ok:false};
  return {ok:true,value:cloud.catalogueOrigin??local.catalogueOrigin};
 }catch{return {ok:false}}
}
