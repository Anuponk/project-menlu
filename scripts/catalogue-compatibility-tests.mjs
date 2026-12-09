import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {canonicalQuestList,originalCanonicalQuestList,canonicalCampaignQuestDecision} from '../src/campaign/canonical-quests.js';
import {currentCatalogueOrigin,catalogueOrigin,mergeCatalogueOrigin} from '../src/campaign/catalogue-origin.js';
import {createLocalPersistence} from '../src/persistence/local.js';
import {CONTENT_PACKS} from '../src/campaign/content.js';
import {revisionQuests} from './publish-expansion.mjs';
const history=JSON.parse(fs.readFileSync('content/catalogue/access-origins.json','utf8'));
assert.equal(history.version,1);
const hash=quest=>createHash('sha256').update(JSON.stringify({reg:quest.reg,sol:quest.sol})).digest('hex');
// Access-origin hashes remain immutable. Explicit gameplay revisions are audited
// separately (old hash -> new hash, scope, proof and restore) by logical-grid-tests.
const active=originalCanonicalQuestList().map(({id,legacyIndex,packId,constellationId,ordinal,...quest})=>({id,legacyIndex,packId,constellationId,ordinal,gridHash:hash(quest)}));
assert.equal(history.current,history.catalogues.at(-1).revision);
// #1266: the grouped opening is a revision that extends the last listed one with whole
// chapters; its quests are rebuilt from the chapters it names.
const listed=[...history.catalogues].reverse().find(revision=>Array.isArray(revision.quests));
const isExpansion=quest=>quest.packId.startsWith('expansion-');
assert.ok(isEqualQuests(listed.quests,active.filter(quest=>!isExpansion(quest))),'Catalogue changes require a new immutable revision before publishing');
const strip=({gridHash,...quest})=>quest;
assert.ok(isEqualQuests(revisionQuests(history,history.current),(listed.revision===history.current?active:active.map(quest=>isExpansion(quest)?strip(quest):quest))),'The current revision lists exactly the published quests');
// Compared field by field without a diff: a diff of 9,880 quests does not fit in memory.
function isEqualQuests(a,b){const key=quest=>JSON.stringify(Object.keys(quest).sort().map(name=>[name,quest[name]]));return a.length===b.length&&a.every((quest,i)=>key(quest)===key(b[i]))}
let previous=[];
let previousRevision=0;
for(const revision of history.catalogues){
 assert.ok(Number.isSafeInteger(revision.revision)&&revision.revision>previousRevision,'Published revisions are unique and strictly increasing');
 previousRevision=revision.revision;
 const quests=revisionQuests(history,revision.revision);
 assert.equal(new Set(quests.map(q=>q.id)).size,quests.length);
 assert.equal(revision.digest,createHash('sha256').update(JSON.stringify(quests)).digest('hex'),'Historical metadata must retain its recorded digest');
 const byId=new Map(quests.map(q=>[q.id,q]));
 for(const quest of previous){
  const current=byId.get(quest.id);
  assert.ok(current,'Removing a stable quest requires an explicit supported migration');
  assert.equal(current.packId,quest.packId,'Cross-pack moves require explicit rights migration');
  assert.equal(current.legacyIndex,quest.legacyIndex,'Never reinterpret a historical save key');
  if(quest.gridHash){
   assert.equal(current.gridHash,quest.gridHash,'An ID cannot be reused for another puzzle');
   assert.equal(current.constellationId,quest.constellationId,'Future constellation moves require explicit acquired-access migration');
  }
 }
 previous=quests;
}
const migrations=fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort();
const serverRevision=migrations.flatMap(file=>[...fs.readFileSync('supabase/migrations/'+file,'utf8').matchAll(/catalogue-origin-current: (\d+)/g)].map(match=>Number(match[1]))).at(-1);
assert.equal(serverRevision,currentCatalogueOrigin,'A catalogue revision also updates the server cohort guard in an additive migration');

let stored=null;
const storage={getItem:()=>stored,setItem:(_key,value)=>stored=value};
const local=createLocalPersistence(storage,()=>progress);
let progress=local.loadLumenProgress();
assert.equal(progress.catalogueOrigin,currentCatalogueOrigin,'Fresh guests are never treated as historical profiles');
const entitlements=CONTENT_PACKS.map(pack=>pack.id);
for(const [i,quest] of canonicalQuestList().entries()){
 assert.equal(canonicalCampaignQuestDecision(quest,progress,{entitlements}).status,'ready','Sequential new-player frontier');
 const next=canonicalQuestList()[i+1];
 if(next)assert.equal(canonicalCampaignQuestDecision(next,progress,{entitlements}).status,next.packId===quest.packId?'prerequisite':'ready','Ownership opens a different Adventure; prerequisites remain within the same Adventure (#783)');
 if(quest.legacyIndex===null){progress.canonicalQuestState??={};progress.canonicalQuestState[quest.id]={solved:true}}
 else progress.solved[quest.legacyIndex]=1;
 // Chapters III to X (#1266): one reload per adventure keeps the walk short.
 if(!isExpansion(quest)||!next||next.packId!==quest.packId){local.saveLumenProgress();progress=local.loadLumenProgress();
 assert.equal(progress.catalogueOrigin,currentCatalogueOrigin,'The cohort survives reload after every quest')}
}
assert.equal(catalogueOrigin({solved:{0:1}}),1,'Unversioned nonempty profiles retain the frozen legacy cohort');
assert.equal(catalogueOrigin({solved:{}}),currentCatalogueOrigin);
assert.throws(()=>catalogueOrigin({catalogueOrigin:999}),/Unsupported/);
assert.equal(mergeCatalogueOrigin({catalogueOrigin:2},{catalogueOrigin:1,solved:{0:1}}).ok,false,'Conflicting cohorts require review rather than guessed rights');
assert.deepEqual(mergeCatalogueOrigin({solved:{0:1}},{catalogueOrigin:2,solved:{0:1}}),{ok:true,value:2},'An old-client cache does not override the explicit server cohort');
console.log(JSON.stringify({catalogueRevisions:history.catalogues.length,questIdentities:active.length,newPlayerReloads:active.length,compatible:true}));
