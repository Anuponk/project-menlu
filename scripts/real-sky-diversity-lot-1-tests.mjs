import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalQuestList, canonicalQuestListForRevision } from '../src/campaign/canonical-quests.js';
import { resolveChallengeQuest } from '../src/campaign/canonical-challenges.js';
import { canonicalQuestAtGridRevision } from '../src/campaign/canonical-quests.js';
import { completedOfficialRecords } from '../src/campaign/official-time.js';
import { questReviewModel } from '../src/ui/quest-review.js';
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { auditCandidate, solutionMotif } from './chapter-ii-pilot.mjs';
import { canonicalSignature, compareGrids, deductionProfile } from './grid-similarity.mjs';

const expected = [32, 33, 34, 37, 73, 74, 76, 77, 78, 831, 834, 835, 836, 837, 838, 839];
const file = new URL('../content/generated/targeted-diversity-lot-1.json', import.meta.url);
const data = JSON.parse(readFileSync(file, 'utf8'));
assert.equal(data.schema, 'lumen-targeted-real-sky-candidates-v1');
assert.equal(data.status, 'release-versioned');
assert.deepEqual(data.quests.map(q => q.ordinal), expected);
const reference = canonicalQuestListForRevision(3);
const live = new Map(canonicalQuestList().map(q => [q.id,q]));
const byId = new Map(reference.map(q => [q.id, q]));
const changed = new Map(data.quests.map(q => [q.id, q]));
const exact = new Set(reference.map(q => q.size + ':' + canonicalSignature(q.reg)));
for (const q of data.quests) {
 const before = byId.get(q.id);
 for (const key of ['id', 'packId', 'constellationId', 'ordinal', 'position', 'legacyIndex', 'size'])
  assert.deepEqual(q[key], before[key]);
 assert.equal(q.previousGridRevision, before.gridRevision ?? 0);
 assert.equal(live.get(q.id).gridRevision,4);
 assert.deepEqual(live.get(q.id).reg,q.reg);
 assert.deepEqual(live.get(q.id).rewards,before.rewards);
 assert.deepEqual(canonicalQuestAtGridRevision(q.id,q.previousGridRevision),before);
 assert.deepEqual(resolveChallengeQuest({stable_quest_id:q.id,grid_revision:q.previousGridRevision}),before);
 assert.deepEqual(resolveChallengeQuest({stable_quest_id:q.id,grid_revision:4}),live.get(q.id));
 if(q.legacyIndex!==null){
  assert.deepEqual(resolveChallengeQuest({puzzle_id:q.legacyIndex+1}),before);
  assert.deepEqual(resolveChallengeQuest({puzzle_id:q.legacyIndex+1,grid_revision:4}),live.get(q.id));
 }
 const historical={officialTimes:{[q.previousGridRevision]:73}};
 const newTime=completedOfficialRecords(historical,{seconds:108,timing:{version:1,gridRevision:4,helpUses:{}}});
 assert.deepEqual(newTime.officialTimes,{[q.previousGridRevision]:73,4:108});
 const view=questReviewModel({quest:live.get(q.id),badges:{speed:true},record:newTime,format:String});
 assert.equal(view.time,'Record : 73');
 assert.equal(view.historicalTime,'');
 assert(view.slots.some(s=>s.key==='speed'&&s.state==='owned'));

 assert.equal(q.reg.length, q.size);
 assert(!exact.has(q.size + ':' + canonicalSignature(q.reg)), q.id + ' duplicates a historical grid');
 exact.add(q.size + ':' + canonicalSignature(q.reg));
 assert.deepEqual(auditCandidate(q), q.audit);
 assert(q.audit.ok);
 const score = rateLogicalDifficulty(q.reg, {trace:false});
 assert(score.solved && score.initialSingles === 0);
 assert.equal(q.logical.score, score.score);
 assert(Math.abs(q.logical.score - rateLogicalDifficulty(before.reg, {trace:false}).score) <= (q.size === 8 ? 4 : 6));
}
// Verify all original conflicts in these three constellations disappear in the simulated
// set. Repeated layouts whose territories were not close are not silently replaced.
const groups = {};
const issuePairs = group => {
 let count = 0;
 const profiles = group.map(q => deductionProfile(q.reg));
 for (let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
  const a=group[i], b=group[j];
  if(a.size!==b.size)continue;
  const match=solutionMotif(a.sol)===solutionMotif(b.sol);
  const close=compareGrids(a,b,{profileA:profiles[i],profileB:profiles[j]}).kind!=='distinct';
  if(changed.has(a.id)||changed.has(b.id))assert(!match&&!close,a.id+' / '+b.id);
  if(match&&close)count++;
 }
 return count;
};
for(const id of new Set(data.quests.map(q=>q.constellationId))){
 const group=reference.filter(q=>q.constellationId===id);
 let oldPairs=0;
 for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
  const a=group[i],b=group[j];
  if(a.size===b.size&&solutionMotif(a.sol)===solutionMotif(b.sol)&&compareGrids(a,b).kind!=='distinct')oldPairs++;
 }
 groups[id]={original:oldPairs,candidates:issuePairs(group.map(q=>changed.get(q.id)??q))};
 assert.equal(groups[id].candidates,0);
}
assert.deepEqual(Object.values(groups).map(x=>x.original),[11,15,22]);
// Revision 4 is this lot's own list; #1568 later changed quest 5 only (its own suite).
const revisionFour = new Map(canonicalQuestListForRevision(4).map(q => [q.id, q]));
assert(reference.filter(q=>!changed.has(q.id)).every(q=>revisionFour.get(q.id)===q));
assert(canonicalQuestList().every(q=>q.id==='base-q005'||revisionFour.get(q.id)===q));
console.log(JSON.stringify({candidates:expected.length,groups}));
