// #1175: a mirror, a rotation, a recolouring or one moved boundary must never
// pass for a new grid. The heavy all-pairs audit stays offline; this suite
// checks the comparison itself and that the committed baseline still matches.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canonicalQuestById,
  canonicalQuestListForRevision,
} from '../src/campaign/canonical-quests.js';
import { countSolutions, signature } from './generate-diverse-grids.mjs';
import {
  SIMILARITY_THRESHOLDS,
  SQUARE_SYMMETRIES,
  alignGrids,
  canonicalSignature,
  compareGrids,
  deductionProfile,
  exactSignature,
  profileSimilarity,
  transformGrid,
  transformSolution,
} from './grid-similarity.mjs';
import { auditDiversity, renderPair } from './catalogue-diversity-audit.mjs';

const source = canonicalQuestById('pack-real-adventure-05-q013'),
  other = canonicalQuestById('pack-real-adventure-09-q040');
assert.ok(source && other);
const recolour = (reg, shift) => reg.map((row) => row.map((value) => (value + shift) % reg.length));

assert.equal(SQUARE_SYMMETRIES.length, 8);
const images = new Set();
for (const symmetry of SQUARE_SYMMETRIES) {
  const reg = transformGrid(source.reg, symmetry),
    sol = transformSolution(source.sol, symmetry);
  images.add(JSON.stringify(reg));
  // The image is the same puzzle: its solution moves with it and stays unique.
  assert.equal(new Set(sol).size, sol.length);
  assert.equal(new Set(sol.map((column, row) => reg[row][column])).size, sol.length);
  assert.equal(countSolutions({ reg, sol }), 1);
  assert.equal(canonicalSignature(reg), canonicalSignature(source.reg), symmetry.id);
  for (const shift of [1, 3, 5]) {
    const painted = recolour(reg, shift),
      result = compareGrids(source, { reg: painted, sol });
    assert.equal(canonicalSignature(painted), canonicalSignature(source.reg));
    assert.equal(result.kind, symmetry.id === 'identity' ? 'exact' : 'symmetric', symmetry.id);
    assert.equal(result.differingCells, 0);
    assert.equal(result.sharedGuardians, sol.length);
    assert.equal(result.profile, 1, 'A mirrored grid keeps the deduction profile of its source');
  }
}
assert.equal(images.size, 8, 'The eight symmetries are different maps');
assert.equal(canonicalSignature(source.reg), signature(source.reg), 'One canonical signature');
assert.equal(exactSignature(recolour(source.reg, 2)), exactSignature(source.reg));
assert.notEqual(
  exactSignature(transformGrid(source.reg, SQUARE_SYMMETRIES[1])),
  exactSignature(source.reg),
);

// One boundary cell moved, then mirrored and recoloured: still the same grid to a player.
const moved = source.reg.map((row) => [...row]);
assert.notEqual(moved[0][5], moved[0][4]);
moved[0][5] = moved[0][4];
const disguised = {
  reg: recolour(transformGrid(moved, SQUARE_SYMMETRIES[4]), 3),
  sol: transformSolution(source.sol, SQUARE_SYMMETRIES[4]),
};
assert.notEqual(canonicalSignature(disguised.reg), canonicalSignature(source.reg));
const near = compareGrids(source, disguised);
assert.equal(near.kind, 'near');
assert.equal(near.differingCells, 1);
assert.equal(near.symmetry, 'mirror-columns');
assert.equal(near.sharedGuardians, 8);

// Known catalogue pair that the positional signature distance let through.
const twin = canonicalQuestById('pack-real-adventure-05-q092');
assert.deepEqual(alignGrids(source, twin), { cells: 1, guardians: 8, symmetry: 'identity' });
assert.equal(compareGrids(source, twin).kind, 'near');

const distinct = compareGrids(source, other);
assert.equal(distinct.kind, 'distinct');
assert.ok(distinct.layout < SIMILARITY_THRESHOLDS.layout);
assert.ok(distinct.combined < SIMILARITY_THRESHOLDS.combined);
assert.throws(() => alignGrids(source, canonicalQuestById('base-q007')), /different sizes/);
assert.throws(() => canonicalSignature([[0, 1], [0]]), /square/);

const profile = deductionProfile(source.reg);
assert.equal(profile.solved, true);
assert.equal(profileSimilarity(profile, profile), 1);
assert.ok(profileSimilarity(profile, deductionProfile(other.reg)) < 1);

// A layout change alone is not enough when guardians and deductions stay put,
// and the layout threshold alone catches a relaid solution.
const strict = { ...SIMILARITY_THRESHOLDS, layout: 1.01, combined: 1.01 };
assert.equal(compareGrids(source, disguised, { thresholds: strict }).kind, 'distinct');

const report = auditDiversity(
  [source, twin, disguised, other].map((q, i) => ({ ...q, id: 'g' + i })),
);
assert.equal(report.grids, 4);
assert.equal(report.sizes[8].pairs, 6);
assert.equal(report.families.distinct, 2);
assert.equal(report.families.largestCluster, 3);
assert.equal(report.nearDuplicates.gridsUnaffected, 1);
assert.equal(report.duplicates.redundantBySymmetry, 0);
const picture = renderPair(source, twin).split('\n');
assert.equal(picture.length, 8);
assert.equal(picture.join('').replace(/[^a-z]/g, '').length, 1, 'One differing cell is shown');

// This baseline was recorded at the Chapter II launch, before the #1226 and
// #1229 real-sky grid replacements. Keep the historical pairs as regression
// vectors; test the current replacement grids separately in the lot suites.
const baseline = JSON.parse(
  fs.readFileSync(new URL('../docs/validation/catalogue-diversity-1175.json', import.meta.url)),
);
// Chapters III to X (#1266) came long after this baseline: they are left out of it.
const baselineQuests = canonicalQuestListForRevision(2).filter(
  (quest) => !quest.packId.startsWith('expansion-'),
);
const baselineById = new Map(baselineQuests.map((quest) => [quest.id, quest]));
assert.equal(baseline.grids, baselineQuests.length);
assert.deepEqual(baseline.thresholds, JSON.parse(JSON.stringify(SIMILARITY_THRESHOLDS)));
assert.equal(
  Object.values(baseline.byPack).reduce((sum, pack) => sum + pack.grids, 0),
  baseline.grids,
);
for (const pair of baseline.closestPairs) {
  const { a, b, ...expected } = pair;
  assert.deepEqual(compareGrids(baselineById.get(a), baselineById.get(b)), expected, a + '/' + b);
}
console.log(
  'Grid similarity contract passed. Baseline:',
  baseline.grids,
  'grids,',
  baseline.nearDuplicates.gridsUnaffected,
  'without close neighbour.',
);
