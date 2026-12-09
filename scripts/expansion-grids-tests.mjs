// #1267: candidate grids of chapters III to X. These checks read the candidate files
// and the published catalogue; they never write either of them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canonicalSignature } from './grid-similarity.mjs';
import { LINEAGE_FAMILIES, buildLineage } from './independent-grid-builder.mjs';
import { slotTargets } from './chapter-ii-pilot.mjs';
import { CATALOGUE_ROOT } from './build-expansion-catalogue.mjs';
import {
  EXPANSION_GRIDS_SCHEMA,
  buildExpansionGrids,
  serializeExpansionGrids,
  stagedGridsFile,
} from './build-expansion-grids.mjs';
import {
  EXPANSION,
  adventureNumber,
  auditChapters,
  auditQuest,
  chapterMarkdown,
  chapterOfAdventure,
  chapterPlan,
  chapterSummary,
  expansionQuestId,
  lineageCache,
  planDigest,
  positionFile,
  positionOfAdventure,
  readPosition,
  serializePosition,
} from './expansion-grids.mjs';

// Numbering: Chapter II ended at adventure 19, Chapter III opens at 20.
assert.equal(adventureNumber(3, 1), 20);
assert.equal(adventureNumber(10, 10), 99);
const ids = new Set();
for (const chapter of EXPANSION.chapters)
  for (let position = 1; position <= EXPANSION.positions; position++) {
    const number = adventureNumber(chapter, position);
    assert.equal(chapterOfAdventure(number), chapter);
    assert.equal(positionOfAdventure(number), position);
    for (const slot of slotTargets(number, chapterPlan(chapter)))
      ids.add(expansionQuestId(number, slot));
  }
assert.equal(ids.size, 8000, '8 000 distinct quest identifiers');
assert.ok(ids.has('expansion-c03-p01-k01-q01') && ids.has('expansion-c10-p10-k10-q10'));

// Difficulty plan: every chapter opens a little higher, climbs, and never passes the ceiling.
let previousOpening = 0,
  highest = 0;
for (const chapter of EXPANSION.chapters) {
  const plan = chapterPlan(chapter);
  assert.ok(plan.difficulty.firstMedian > previousOpening);
  previousOpening = plan.difficulty.firstMedian;
  for (let position = 1; position <= EXPANSION.positions; position++) {
    const targets = slotTargets(adventureNumber(chapter, position), plan).map((s) => s.target);
    assert.equal(targets.length, 100);
    assert.ok(Math.max(...targets) <= EXPANSION.difficulty.peakCeiling);
    highest = Math.max(highest, ...targets);
  }
  assert.match(planDigest(chapter), /^[0-9a-f]{16}$/);
}
assert.equal(chapterPlan(3).difficulty.firstMedian, 150);
assert.equal(chapterPlan(10).difficulty.firstMedian, 157);
assert.equal(highest, EXPANSION.difficulty.peakCeiling);
assert.throws(() => chapterPlan(2), /3 to 10/);
assert.notEqual(planDigest(3), planDigest(4), 'a file of one chapter is never read as another');

// The lineage cache answers like the builder, and a second reader finds the line.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-expansion-'));
try {
  const request = {
      size: 8,
      family: Object.keys(LINEAGE_FAMILIES)[0],
      seed: 12490000001,
      target: 150,
      tolerance: 5,
    },
    fresh = JSON.parse(JSON.stringify(buildLineage(request))),
    first = lineageCache(scratch, 20),
    built = first.build(request);
  assert.deepEqual(built, fresh);
  assert.deepEqual(first.stats, { hits: 0, misses: 1 });
  const second = lineageCache(scratch, 20);
  assert.deepEqual(second.build(request), fresh);
  assert.deepEqual(second.stats, { hits: 1, misses: 0 });
  assert.equal(lineageCache(null, 21).build, buildLineage, 'no directory, no cache');
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

// Committed candidate files, when present.
let audited = 0;
for (const chapter of EXPANSION.chapters) {
  const files = Array.from({ length: EXPANSION.positions }, (_, i) => readPosition(chapter, i + 1));
  if (files.some((data) => !data)) continue;
  const plan = chapterPlan(chapter),
    signatures = new Set();
  files.forEach((data, i) => {
    const position = i + 1;
    assert.equal(data.status, 'candidate-not-published');
    assert.equal(data.shortfall.length, 0);
    assert.equal(data.quests.length, 100);
    assert.equal(
      serializePosition(data),
      fs.readFileSync(positionFile(chapter, position), 'utf8'),
      'the file is exactly what the writer produces',
    );
    data.quests.forEach((quest, index) => {
      signatures.add(canonicalSignature(quest.reg));
      // Every tenth grid is proved again here; the `audit` command proves them all.
      if (index % 10 === (position + chapter) % 10) {
        assert.deepEqual(auditQuest(quest, { chapter, position, index, plan }), [], quest.id);
        audited++;
      }
    });
  });
  assert.equal(signatures.size, 1000, `chapter ${chapter}: 1 000 grids distinct under symmetry`);

  // The audit sees what a damaged file would hide.
  const sample = files[0].quests[0],
    context = { chapter, position: 1, index: 0, plan },
    broken = (change) => {
      const copy = JSON.parse(JSON.stringify(sample));
      change(copy);
      return auditQuest(copy, context);
    };
  assert.ok(
    broken((q) => {
      const row = q.reg.findIndex((cells) => cells[0] !== cells[1]);
      q.reg[row][0] = q.reg[row][1];
    }).length,
  );
  assert.ok(broken((q) => q.sol.reverse()).length);
  assert.ok(broken((q) => (q.seed += 1)).some((p) => p.startsWith('seed')));
  assert.ok(broken((q) => (q.id = 'expansion-c03-p01-k01-q02')).some((p) => p.startsWith('id')));
  assert.ok(broken((q) => (q.logical.score += 1)).some((p) => p.startsWith('score-record')));

  // A grid rebuilt from its recorded seed is the retained grid.
  const rebuilt = buildLineage({
    size: sample.size,
    family: sample.family,
    seed: sample.seed,
    target: sample.target,
    tolerance: plan.difficulty.tolerance,
  });
  assert.deepEqual(rebuilt.reg, sample.reg);
  assert.deepEqual(rebuilt.sol, sample.sol);

  const summary = chapterSummary(chapter);
  assert.equal(summary.quests, 1000);
  const medians = summary.positions.map((p) => p.median);
  assert.ok(
    medians.every((value, i) => !i || value > medians[i - 1]),
    `chapter ${chapter}: medians rise at every adventure`,
  );
  assert.match(chapterMarkdown(summary, null), /Non exécuté/);
}

// Staged grids: for every chapter that has one, the file is what the builder makes of
// the audited candidates, under the identities of the staged catalogue.
for (const chapter of EXPANSION.chapters) {
  const target = stagedGridsFile(chapter);
  if (!fs.existsSync(target)) continue;
  const text = fs.readFileSync(target, 'utf8');
  assert.equal(text, serializeExpansionGrids(buildExpansionGrids(chapter)), target);
  const staged = JSON.parse(text),
    catalogue = JSON.parse(
      fs.readFileSync(
        path.join(CATALOGUE_ROOT, 'chapter-' + String(chapter).padStart(2, '0') + '.json'),
        'utf8',
      ),
    ),
    owner = new Map(catalogue.adventures.flatMap((a) => a.constellations.map((c) => [c.id, a.id])));
  assert.equal(staged.schema, EXPANSION_GRIDS_SCHEMA);
  assert.equal(staged.status, 'staging-only');
  assert.equal(staged.questCount, 1000);
  assert.equal(new Set(staged.quests.map((q) => q.id)).size, 1000);
  for (const quest of staged.quests) {
    assert.equal(owner.get(quest.constellationId), quest.packId, quest.id);
    assert.ok(quest.id.startsWith(quest.constellationId + '-q'));
    assert.ok(quest.audit.ok && quest.audit.solutions === 1 && quest.logical.solved);
  }
  // Ten quests per constellation, in play order.
  staged.quests.forEach((quest, i) =>
    assert.ok(quest.id.endsWith('-q' + String((i % 10) + 1).padStart(2, '0'))),
  );
}

// A missing chapter is a problem, never a silent pass.
const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-expansion-empty-'));
try {
  const report = await auditChapters({ chapters: [3], root: emptyRoot });
  assert.equal(report.ok, false);
  assert.equal(report.chapters[0].problems.length, 10);
} finally {
  fs.rmSync(emptyRoot, { recursive: true, force: true });
}

console.log(`expansion grids: plan, cache and audit verified (${audited} committed grids proved)`);
