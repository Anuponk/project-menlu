import assert from "node:assert/strict";
import {canonicalQuestList} from "../src/campaign/canonical-quests.js";
import {adminCanonicalCatalogueTree} from "../src/campaign/admin-catalogue.js";
import {qualifyDifficulty,DIFFICULTY_LABELS} from "../src/campaign/difficulty.js";
const quests=canonicalQuestList();
// The catalogue owns the total (#1431): never hardcode it here.
assert.ok(quests.length>0);
assert.equal(new Set(quests.map(q=>q.id)).size,quests.length);
for(const quest of quests){
 assert.ok(DIFFICULTY_LABELS.includes(quest.difficulty?.label),quest.id);
 assert.deepEqual(quest.difficulty,qualifyDifficulty(quest),quest.id);
}
const admin=adminCanonicalCatalogueTree().flatMap(p=>p.constellations.flatMap(c=>c.quests));
assert.equal(admin.length,quests.length);
const byId=new Map(quests.map(q=>[q.id,q]));
for(const row of admin)assert.equal(row.difficulty,byId.get(row.id)?.difficulty.label,row.id);
for(const [score,label] of [[10,"Facile"],[30,"Intermédiaire"],[50,"Difficile"],[100,"Expert"]]){
 const q={size:5,audit:{proofSteps:score,rules:{}}};
 assert.equal(qualifyDifficulty(q).label,label);
}
assert.ok(DIFFICULTY_LABELS.includes(qualifyDifficulty({reg:Array.from({length:6},()=>[0,1,2,3,4,5])}).label));
console.log(`${quests.length}/${quests.length} canonical difficulties, admin parity, tiers and fallback OK`);
