// #1175: the independent builder and the committed Abysses pilot. The pilot is
// a candidate file: these checks never read or write the published catalogue
// except to compare against it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canonicalQuestListForRevision } from '../src/campaign/canonical-quests.js';

// The saved pilot compared its candidates with the pre-revision-3 Real Sky.
const pilotReference = new Map(canonicalQuestListForRevision(2).map((q) => [q.id, q]));
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { connected, countSolutions, generate, replay, rng } from './generate-diverse-grids.mjs';
import { SQUARE_SYMMETRIES, compareGrids, transformSolution } from './grid-similarity.mjs';
import {
  BUILDER_VERSION,
  LINEAGE_FAMILIES,
  buildLineage,
  hintSolvable,
  layoutFeatures,
  makeUnique,
} from './independent-grid-builder.mjs';
import {
  CHAPTER_II,
  auditCandidate,
  describeCurve,
  slotTargets,
  solutionMotif,
} from './chapter-ii-pilot.mjs';

// The fast deduction check answers exactly like a replay of the game's proof engine.
const random = rng(1175);
let checked = 0,
  solvable = 0;
for (const size of [6, 7, 8])
  for (let i = 0; checked < (size - 5) * 60; i++) {
    const puzzle = generate(size, Object.keys(LINEAGE_FAMILIES)[i % 5], random);
    if (!puzzle) continue;
    const before = puzzle.sol.join(',');
    if (makeUnique(puzzle, random) < 0 || !connected(puzzle.reg)) continue;
    checked++;
    assert.equal(puzzle.sol.join(','), before, 'Repair keeps the intended solution');
    assert.equal(countSolutions(puzzle), 1, 'Repair leaves exactly one solution');
    const proof = replay(puzzle);
    assert.equal(hintSolvable(puzzle.reg), !!proof, 'Deduction check and proof replay agree');
    if (proof) solvable++;
  }
assert.ok(solvable > 20 && solvable < checked, 'Both outcomes are exercised');
// A grid that needs a guess is refused, whatever its uniqueness.
assert.equal(
  hintSolvable([
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [2, 2, 3, 3],
    [2, 2, 3, 3],
  ]),
  false,
);

const options = { size: 8, family: 'mosaic', seed: 11750042, target: 150 };
const grid = buildLineage(options);
assert.deepEqual(buildLineage(options), grid, 'Same seed, same grid');
assert.notDeepEqual(buildLineage({ ...options, seed: 11750043 }).reg, grid.reg);
assert.equal(grid.reached, true);
assert.ok(Math.abs(grid.logical.score - 150) <= 4);
assert.deepEqual(grid.logical, rateLogicalDifficulty(grid.reg, { trace: false }));
assert.equal(grid.logical.forcedBranches, 0);
assert.equal(auditCandidate(grid).ok, true);
assert.ok(grid.features.smallest >= 2, 'No single-cell territory');
assert.ok(grid.features.largestShare <= LINEAGE_FAMILIES.mosaic + 0.02);
assert.equal(layoutFeatures(grid.reg).shape, grid.features.shape);
assert.throws(() => buildLineage({ ...options, family: 'unknown' }), /Unknown lineage family/);
assert.equal(
  auditCandidate({
    reg: [
      [0, 0, 1],
      [0, 1, 1],
      [2, 2, 2],
    ],
    sol: [0, 2, 1],
  }).ok,
  false,
);

for (const symmetry of SQUARE_SYMMETRIES)
  assert.equal(solutionMotif(transformSolution(grid.sol, symmetry)), solutionMotif(grid.sol));

// Difficulty plan: a rising chapter, never a sorted one.
const first = slotTargets(10),
  last = slotTargets(19),
  middle = (slots) => slots.map((s) => s.target).sort((a, b) => a - b)[50];
assert.equal(first.length, 100);
assert.ok(Math.abs(middle(first) - CHAPTER_II.difficulty.firstMedian) <= 6);
assert.ok(middle(last) - middle(first) >= 40, 'The typical level rises over the chapter');
// Peaks are capped for the 8×8 format; the opening adventure is below the cap.
for (let adventure = 10; adventure <= 19; adventure++)
  assert.ok(
    slotTargets(adventure).every((s) => s.target <= CHAPTER_II.difficulty.peakCeiling),
    'No target above the peak ceiling',
  );
assert.ok(Math.max(...first.map((s) => s.target)) < CHAPTER_II.difficulty.peakCeiling);
assert.equal(Math.max(...last.map((s) => s.target)), CHAPTER_II.difficulty.peakCeiling);
for (const slots of [first, last]) {
  const drops = slots.filter((s, i) => i && slots[i - 1].target - s.target >= 25).length;
  assert.ok(drops >= 15, 'Reliefs are spread over the whole adventure');
  assert.ok(
    slots.slice(90).some((s, i, tail) => i && tail[i - 1].target - s.target >= 25),
    'Even at the end',
  );
  assert.ok(
    slots.every((s, i) => !i || s.family !== slots[i - 1].family),
    'Neighbours differ in build',
  );
}
assert.ok(Math.min(...last.map((s) => s.target)) < Math.max(...first.map((s) => s.target)));

// The committed pilot: 100 candidates, each provable by deduction alone and distinct.
const pilot = JSON.parse(
  fs.readFileSync(new URL('./generated/chapter-ii/abysses-pilot.json', import.meta.url)),
);
assert.equal(pilot.schema, CHAPTER_II.schema);
assert.equal(pilot.status, 'candidate-not-published');
assert.equal(pilot.builder, BUILDER_VERSION);
const [abysses] = pilot.adventures,
  quests = abysses.quests;
assert.equal(abysses.adventure, 10);
assert.equal(quests.length, 100);
assert.equal(abysses.shortfall.length, 0);
assert.equal(new Set(quests.map((q) => q.id)).size, 100);
assert.equal(new Set(quests.map((q) => solutionMotif(q.sol))).size, 100);
for (const quest of quests) {
  const audit = auditCandidate(quest);
  assert.equal(audit.ok, true, quest.id);
  assert.deepEqual(audit, quest.audit, quest.id);
  const rating = rateLogicalDifficulty(quest.reg, { trace: false });
  assert.equal(rating.solved, true);
  assert.equal(rating.score, quest.logical.score);
  assert.ok(Math.abs(rating.score - quest.target) <= CHAPTER_II.difficulty.tolerance, quest.id);
  const nearest = compareGrids(quest, pilotReference.get(quest.closestReference.id));
  assert.equal(nearest.kind, 'distinct', quest.id);
  assert.equal(nearest.combined, quest.closestReference.combined);
}
for (let i = 0; i < quests.length; i++)
  for (let j = i + 1; j < quests.length; j++) {
    const result = compareGrids(quests[i], quests[j]),
      neighbours = quests[i].constellation === quests[j].constellation || j === i + 1;
    assert.equal(result.kind, 'distinct', quests[i].id + '/' + quests[j].id);
    if (neighbours) assert.ok(result.combined < CHAPTER_II.neighbourCombined);
  }
// Reproducible from seed and version.
for (const quest of [quests[0], quests[57]]) {
  const again = buildLineage({
    size: quest.size,
    family: quest.family,
    seed: quest.seed,
    target: quest.target,
    tolerance: CHAPTER_II.difficulty.tolerance,
  });
  assert.deepEqual(again.reg, quest.reg, quest.id);
  assert.deepEqual(again.sol, quest.sol, quest.id);
}
const curve = describeCurve(quests);
assert.deepEqual(curve, abysses.curve);
assert.ok(curve.reliefs.length >= 10, 'Reliefs after peaks are measured, not only planned');
assert.ok(curve.risingSteps > 20 && curve.fallingSteps > 20, 'No global ascending sort');
console.log(
  'Chapter II pilot contract passed.',
  quests.length,
  'candidates, median',
  curve.median,
  'reliefs',
  curve.reliefs.length,
);

// Format trial (Jalon 2, point 5): same builder and same independent checks at 9×9.
const { FORMAT_TRIAL, screenFit, tryFormat } = await import('./chapter-ii-format-trial.mjs');
const nine = tryFormat({ size: 9, target: 150, lineages: 3, seed: 117559 }),
  nineAgain = tryFormat({ size: 9, target: 150, lineages: 3, seed: 117559 });
assert.equal(nine.retained + nine.noStart + nine.offTarget + nine.refused, 3);
assert.equal(nine.refused, 0, 'A 9×9 grid the builder reaches is finished by the proof engine');
for (const key of ['retained', 'noStart', 'offTarget', 'evaluations', 'medianProofSteps'])
  assert.equal(nine[key], nineAgain[key], 'The trial is reproducible: ' + key);
assert.equal(screenFit(9).distinctColours, true);
assert.equal(screenFit(10).distinctColours, false, 'A tenth territory would reuse a colour');
assert.equal(screenFit(8).cells[0].cell, 22.9);
const trial = JSON.parse(
  fs.readFileSync(new URL('./generated/chapter-ii/format-trial.json', import.meta.url), 'utf8'),
);
assert.equal(trial.schema, FORMAT_TRIAL.schema);
assert.equal(trial.status, 'trial-not-published');
assert.equal(trial.cells.length, FORMAT_TRIAL.sizes.length * FORMAT_TRIAL.targets.length);
for (const cell of trial.cells) {
  assert.equal(cell.retained + cell.noStart + cell.offTarget + cell.refused, cell.lineages);
  assert.equal(cell.refused, 0);
}
console.log('Chapter II format trial: 9×9 reproducible, colours and committed trial coherent');

// Dry run at scale (Jalon 2, point 6): the committed 1,000 candidates.
const dryRun = JSON.parse(
    fs.readFileSync(new URL('./generated/chapter-ii/dry-run-1000.json', import.meta.url), 'utf8'),
  ),
  thousand = dryRun.adventures.flatMap((adventure) => adventure.quests);
assert.equal(dryRun.status, 'candidate-not-published');
assert.deepEqual(dryRun.plan, JSON.parse(JSON.stringify(CHAPTER_II)));
assert.equal(dryRun.adventures.length, 10);
assert.equal(thousand.length, 1000);
assert.equal(new Set(thousand.map((q) => q.id)).size, 1000);
assert.equal(dryRun.diversity.duplicates.redundantBySymmetry, 0);
assert.equal(dryRun.diversity.nearDuplicates.pairs, 0);
for (const adventure of dryRun.adventures) {
  assert.equal(adventure.quests.length, 100, adventure.name);
  assert.equal(adventure.shortfall.length, 0, adventure.name);
  assert.ok(adventure.curve.reliefs.length >= 15, 'Reliefs remain in ' + adventure.name);
}
for (const quest of thousand) {
  assert.equal(quest.size, 8);
  assert.equal(countSolutions(quest), 1, quest.id + ' has one solution');
  assert.ok(hintSolvable(quest.reg), quest.id + ' is finished by deduction alone');
  assert.ok(Math.abs(quest.logical.score - quest.target) <= CHAPTER_II.difficulty.tolerance);
  assert.ok(quest.target <= CHAPTER_II.difficulty.peakCeiling);
  assert.equal(quest.closestReference.combined < 0.75, true);
}
const medians = dryRun.adventures.map((adventure) => adventure.curve.median);
assert.ok(
  medians.every((value, i) => !i || value > medians[i - 1]),
  'The typical level rises at every adventure',
);
// The first adventure of the dry run is the committed pilot, grid for grid.
assert.deepEqual(
  dryRun.adventures[0].quests.map((q) => [q.id, q.reg, q.sol]),
  quests.map((q) => [q.id, q.reg, q.sol]),
);
console.log('Chapter II dry run: 1000 candidates, unique, deduction-only, rising medians');
