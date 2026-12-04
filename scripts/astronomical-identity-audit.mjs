import {REAL_SKY_CONSTELLATIONS,REAL_SKY_PACKS} from "../src/campaign/content.js";
import {canonicalQuestList} from "../src/campaign/canonical-quests.js";

// Explicit reference identities; never infer IAU IDs from translated display names.
export const IAU_BY_LEGACY_INDEX=Object.freeze([
 "UMa","Cas","Cru","Lyr","Cyg","Leo","Sco","Gem","Tau","Aql",
 "And","Ori","Peg","Per","Dra","Cep","Boo","CrB","Sgr","Cap",
 "Aqr","Psc","Vir","CMa"
]);
const IAU_GENERATED=Object.freeze({ant:"Ant",aps:"Aps",ara:"Ara",ari:"Ari",aur:"Aur",cae:"Cae",cam:"Cam",cnc:"Cnc",cvn:"CVn",cmi:"CMi"});
// Stable IDs emitted by the existing 400-quest planner. Do not rename these IDs:
// canonical quest identities (and existing cloud progress) depend on them.
// Assign astronomical identities without changing quest ordering or catalogue IDs.
export const IAU_BY_RESERVED_CONSTELLATION=Object.freeze({
 "real-adventure-03-new-01":"Del", // Delphinus
 "real-adventure-03-new-02":"Equ", // Equuleus
 "real-adventure-03-new-03":"Her", // Hercules
 "real-adventure-03-new-04":"Lep", // Lepus
 "real-adventure-03-new-05":"Mon", // Monoceros
 "real-adventure-03-new-06":"Oph"  // Ophiuchus
});
// The astronomical identity concerns the Real Sky; the Imaginary Sky (#1175) has none.
const realPackIds=new Set(REAL_SKY_PACKS.map(p=>p.id));
export function astronomicalIdentityAudit({constellations=REAL_SKY_CONSTELLATIONS,packs=REAL_SKY_PACKS,quests=canonicalQuestList().filter(q=>realPackIds.has(q.packId))}={}){
 const mapped=constellations.map(c=>{
  const iau=c.iau??(c.id.startsWith("iau-")?IAU_GENERATED[c.id.slice(4)]??null:IAU_BY_LEGACY_INDEX[c.legacyIndex]||null);
  return {id:c.id,label:c.label,iau,packId:c.packId,questCount:quests.filter(q=>q.constellationId===c.id).length};
 });
 const knownIds=new Set(mapped.map(c=>c.id));
 const unregistered=[...new Set(quests.filter(q=>!knownIds.has(q.constellationId)).map(q=>q.constellationId))];
 const reserved=unregistered.map(id=>({id,label:id,iau:IAU_BY_RESERVED_CONSTELLATION[id]||null,packId:quests.find(q=>q.constellationId===id)?.packId,questCount:quests.filter(q=>q.constellationId===id).length,reserved:true}));
 const allMapped=[...mapped,...reserved];
 const unknown=allMapped.filter(c=>!c.iau);
 const repeated=allMapped.filter((c,i)=>allMapped.findIndex(other=>other.iau===c.iau)!==i);
 return {adventures:packs.length,quests:quests.length,registeredConstellations:mapped.length,
  canonicalConstellations:new Set(quests.map(q=>q.constellationId)).size,
  mapped:allMapped,unregistered,unknown,repeated,reserved};
}
