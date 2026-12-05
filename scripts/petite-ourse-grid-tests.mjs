import assert from 'node:assert/strict';
import { canonicalQuestListForRevision, canonicalQuestAtGridRevision, canonicalScopeProgress } from '../src/campaign/canonical-quests.js';
import { resolveChallengeQuest } from '../src/campaign/canonical-challenges.js';
import { completedOfficialRecords } from '../src/campaign/official-time.js';
import { questReviewModel } from '../src/ui/quest-review.js';
import { questPerformanceRecord } from '../src/campaign/quest-rules.js';
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { auditCandidate, solutionMotif } from './chapter-ii-pilot.mjs';
import { canonicalSignature, compareGrids, deductionProfile } from './grid-similarity.mjs';

const prior = canonicalQuestListForRevision(2);
const current = canonicalQuestListForRevision(3);
const isTarget = q => q.constellationId === 'iau-umi';
const old = prior.filter(isTarget);
const next = current.filter(isTarget);
assert.equal(old.length, 10);
assert.equal(next.length, old.length);
assert.equal(new Set(old.map(q => solutionMotif(q.sol))).size, 5, 'Original repetition reproduced');
assert.equal(new Set(next.map(q => solutionMotif(q.sol))).size, 10, 'No repeated or mirrored Guardian arrangement');
assert.deepEqual(current.filter(q => !isTarget(q)), prior.filter(q => !isTarget(q)), 'Other 1,870 boards unchanged');
const historicalMotifs = new Set(old.map(q => solutionMotif(q.sol)));
const historicalLayouts = new Set(prior.filter(q => q.size === 8).map(q => canonicalSignature(q.reg)));
const neighboring = prior.filter(q => q.packId === old[0].packId && q.size === 8);
const pairMetrics = [];
const deductionSignatures = new Set();
const rating = q => rateLogicalDifficulty(q.reg, {trace:false});

for (const [i, q] of next.entries()) {
  const before = old[i];
  for (const key of ['id', 'packId', 'constellationId', 'position', 'ordinal', 'legacyIndex', 'size', 'rewards']) assert.deepEqual(q[key], before[key]);
  assert.equal(q.gridRevision, 3);
  assert(!historicalMotifs.has(solutionMotif(q.sol)));
  assert(!historicalLayouts.has(canonicalSignature(q.reg)));
  assert.equal(q.reg.flat().reduce((s, row) => s | (1 << row), 0), 255);
  for (let territory=0;territory<q.size;territory++) assert(q.reg.flat().filter(c => c===territory).length >= 2);
  assert.deepEqual(auditCandidate(q), q.audit, 'Unique and solved by the game hint engine');
  const logic=rating(q);
  assert(logic.solved);
  assert.equal(logic.score,q.logical.score);
  assert.equal(q.difficulty.label,'Maître');
  assert.deepEqual(canonicalQuestAtGridRevision(q.id,2), before);
  assert.deepEqual(resolveChallengeQuest({stable_quest_id:q.id,grid_revision:2}),before);
  assert.deepEqual(resolveChallengeQuest({stable_quest_id:q.id,grid_revision:3}),q);
  assert.throws(()=>resolveChallengeQuest({stable_quest_id:q.id,grid_revision:4}));
  const signature=deductionProfile(q.reg);
  const {locked,adjacency,pair,triple,deductionsBeforeFirst,dependencyDepth}=signature;
  deductionSignatures.add(JSON.stringify([locked,adjacency,pair,triple,deductionsBeforeFirst,dependencyDepth]));
  for (const neighbor of neighboring) assert.equal(compareGrids(q,neighbor,{profileA:signature}).kind,'distinct');
  for (const peer of next.slice(0,i)){
    const metric=compareGrids(q,peer,{profileA:signature});
    assert.equal(metric.kind,'distinct');
    assert(metric.combined<0.62);
    pairMetrics.push(metric.combined);
  }
}
assert.equal(deductionSignatures.size,10,'Different opening depth or mix of deductions');
const scores=next.map(q=>q.logical.score);
assert.equal(scores.at(-1),Math.max(...scores));
assert(scores.slice(1).filter((score,i)=>score<scores[i]).length>=3,'Relief between peaks');

const quest=next[0], saved={solved:true,version:2,gridRevision:2,badges:{speed:true,mastery:true},runPerformance:{officialTimes:{2:79}}};
const profile={canonicalQuestState:{[quest.id]:saved}};
const before=structuredClone(profile);
assert.deepEqual(canonicalScopeProgress(profile,{constellationId:'iau-umi'},prior),canonicalScopeProgress(profile,{constellationId:'iau-umi'},current));
const record=questPerformanceRecord(quest,profile);
const model=questReviewModel({quest,record,badges:saved.badges,format:String});
assert.equal(model.historicalTime,'');
assert.equal(model.time,'Record : 79');
assert(model.slots.some(s=>s.key==='speed'&&s.state==='owned'));
const replay=completedOfficialRecords(record,{seconds:108,timing:{version:1,gridRevision:3,helpUses:{}}});
assert.deepEqual(replay,{officialTimes:{2:79,3:108}});
const reviewAfterReplay=questReviewModel({quest,record:replay,badges:saved.badges,format:String});
assert.equal(reviewAfterReplay.historicalTime,model.historicalTime);
assert.equal(reviewAfterReplay.time,'Record : 79');
const better=completedOfficialRecords(replay,{seconds:65,timing:{version:1,gridRevision:3,helpUses:{}}});
assert.deepEqual(better,{officialTimes:{2:79,3:65}});
assert.equal(questReviewModel({quest,record:better,badges:saved.badges,format:String}).time,'Record : 65');
assert.deepEqual(profile,before,'Historical profile remains unchanged');
console.log(JSON.stringify({quests:next.length,uniqueGuardianMotifs:10,uniqueDeductionProfiles:10,maxPairSimilarity:Math.max(...pairMetrics),scores}));
