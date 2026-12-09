// #1175: the 1,000 grids of Chapter II, published in the registry after the Real Sky.
// Every grid is checked again here, independently of the run that produced it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  canonicalQuestById,
  canonicalQuestCount,
  canonicalQuestList,
} from '../src/campaign/canonical-quests.js';
import { currentCatalogueOrigin } from '../src/campaign/catalogue-origin.js';
import {
  CHAPTER_II_STAGING_CONSTELLATIONS,
  CHAPTER_II_STAGING_PACKS,
} from '../src/campaign/chapter-ii-staging.js';
import { DIFFICULTY_LABELS, qualifyDifficulty } from '../src/campaign/difficulty.js';
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { buildChapterIIGrids, chapterIIQuestId } from './build-chapter-ii-grids.mjs';
import { CHAPTER_II, auditCandidate, solutionMotif } from './chapter-ii-pilot.mjs';
import { connected, countSolutions } from './generate-diverse-grids.mjs';
import { canonicalSignature } from './grid-similarity.mjs';
import { hintSolvable } from './independent-grid-builder.mjs';

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const file = read('../content/generated/chapter-ii-grids.json');
const candidates = read('./generated/chapter-ii/dry-run-1000.json');
const quests = canonicalQuestList().filter((quest) =>
  quest.packId.startsWith('imaginary-adventure-'),
);
const questsOf = (constellationId) =>
  quests.filter((quest) => quest.constellationId === constellationId);

test('the published file is the committed candidates, quest for quest, with final ids', () => {
  assert.deepEqual(file, buildChapterIIGrids(candidates));
  assert.equal(file.status, 'proof-audited');
  assert.equal(
    candidates.adventures.every((adventure) => adventure.shortfall.length === 0),
    true,
  );
  assert.equal(quests.length, 1000);
  assert.equal(new Set(quests.map((quest) => quest.id)).size, 1000);
  assert.equal(chapterIIQuestId(10, 1, 1), 'pack-imaginary-adventure-10-q001');
  assert.equal(chapterIIQuestId(19, 10, 10), 'pack-imaginary-adventure-19-q100');
});

test('ten quests per constellation, in play order, after the 880 quests of the Real Sky', () => {
  assert.equal(CHAPTER_II_STAGING_PACKS.length, 10);
  let index = 0;
  for (const pack of CHAPTER_II_STAGING_PACKS)
    for (const constellationId of pack.constellationIds) {
      const own = questsOf(constellationId);
      assert.equal(own.length, 10, constellationId);
      own.forEach((quest, position) => {
        assert.equal(quest, quests[index], 'play order');
        assert.equal(quest.ordinal, 880 + ++index);
        assert.equal(quest.packId, pack.id);
        assert.equal(quest.position, position + 1);
        assert.equal(quest.legacyIndex, null);
      });
    }
  assert.equal(index, 1000);
  assert.equal(CHAPTER_II_STAGING_CONSTELLATIONS.length, 100);
});

test('every grid has one solution and is finished by deduction alone, without a guess', () => {
  for (const quest of quests) {
    assert.equal(quest.size, 8, quest.id);
    assert.equal(quest.reg.length, 8);
    assert.ok(
      quest.reg.every((row) => row.length === 8 && row.every((g) => g >= 0 && g < 8)),
      quest.id,
    );
    assert.equal(new Set(quest.reg.flat()).size, 8, quest.id + ': eight territories');
    assert.equal(connected(quest.reg), true, quest.id + ': territories in one piece');
    assert.equal(countSolutions(quest), 1, quest.id + ': one solution');
    assert.equal(hintSolvable(quest.reg), true, quest.id + ': deduction alone');
    // The stored solution is that solution: one Guardian per row, column and territory,
    // no two touching.
    assert.equal(new Set(quest.sol).size, 8, quest.id);
    assert.equal(new Set(quest.sol.map((column, row) => quest.reg[row][column])).size, 8, quest.id);
    assert.ok(
      quest.sol.every((column, row) => !row || Math.abs(column - quest.sol[row - 1]) > 1),
      quest.id,
    );
  }
});

test('the game’s own proof engine replays every grid, and the measured level is the stored one', () => {
  for (const quest of quests) {
    const audit = auditCandidate(quest);
    assert.equal(audit.ok, true, quest.id);
    assert.deepEqual(audit, quest.audit, quest.id);
    const rating = rateLogicalDifficulty(quest.reg, { trace: false });
    assert.equal(rating.solved, true, quest.id);
    assert.equal(rating.forcedBranches, 0, quest.id + ': no branch forced');
    assert.equal(rating.score, quest.logical.score, quest.id);
    assert.ok(rating.score <= CHAPTER_II.difficulty.peakCeiling + CHAPTER_II.difficulty.tolerance);
    assert.ok(DIFFICULTY_LABELS.includes(quest.difficulty.label), quest.id);
  }
});

test('no grid is a copy, even turned or mirrored, of another one or of a Real Sky grid', () => {
  const all = canonicalQuestList();
  assert.equal(all.length, canonicalQuestCount());
  // Chapter II is published: its grids are compared with the Real Sky ones and with
  // one another, not with their own entry in the catalogue.
  // Chapters III to X, once published, are compared with these by their own audit
  // (docs/validation/expansion-grids).
  const published = all.filter(
    (quest) =>
      !quest.packId.startsWith('imaginary-adventure-') && !quest.packId.startsWith('expansion-'),
  );
  assert.equal(published.length, 880);
  const seen = new Map(published.map((quest) => [canonicalSignature(quest.reg), quest.id]));
  for (const quest of quests) {
    const signature = canonicalSignature(quest.reg);
    assert.equal(seen.get(signature), undefined, quest.id + ' copies ' + seen.get(signature));
    seen.set(signature, quest.id);
  }
  // Inside an adventure, no two grids share their Guardian layout either.
  for (const pack of CHAPTER_II_STAGING_PACKS) {
    const own = quests.filter((quest) => quest.packId === pack.id);
    assert.equal(new Set(own.map((quest) => solutionMotif(quest.sol))).size, 100, pack.id);
  }
});

test('the chapter is published as catalogue revision 5, after the Real Sky and without touching it', () => {
  const history = read('../content/catalogue/access-origins.json');
  // Revision 6, the grouped opening of chapters III to X (#1266), only extends revision 5.
  const opened = history.catalogues.at(-1).expansion ? 1 : 0;
  assert.equal(currentCatalogueOrigin, 5 + opened);
  const [before, after] = history.catalogues.slice(-2 - opened, history.catalogues.length - opened);
  assert.deepEqual([before.revision, after.revision], [4, 5]);
  assert.equal(before.quests.length, 880);
  assert.deepEqual(
    after.quests.slice(0, 880),
    before.quests,
    'the Real Sky keeps ids, ordinals and grids',
  );
  assert.deepEqual(
    after.quests.slice(880).map((quest) => [quest.id, quest.ordinal]),
    quests.map((quest) => [quest.id, quest.ordinal]),
  );
  for (const quest of quests) {
    assert.equal(canonicalQuestById(quest.id), quest, quest.id);
    assert.deepEqual(quest.reg, file.quests[quest.ordinal - 881].reg, quest.id);
    assert.deepEqual(quest.sol, file.quests[quest.ordinal - 881].sol, quest.id);
  }
  assert.equal(canonicalQuestCount(), 1880 + 8000 * opened);
});

test('the chapter has its own difficulty scale: Difficile, Expert, Maître', () => {
  const count = (list) =>
    ['Difficile', 'Expert', 'Maître'].map(
      (label) => list.filter((q) => q.difficulty.label === label).length,
    );
  assert.deepEqual(count(quests), [301, 339, 360]);
  assert.ok(quests.every((quest) => quest.difficulty.scale === 'chapter-02'));
  // The typical level rises: « Difficile » dominates the first adventure, « Maître » the last.
  assert.deepEqual(count(quests.slice(0, 100)), [57, 33, 10]);
  assert.deepEqual(count(quests.slice(900)), [8, 32, 60]);
  // Same measure, another reading: the cutoffs are 155 and 185.
  const grid = (score, packId) => ({
    packId,
    logical: { version: 'lumen-logic-v1', solved: true, score },
  });
  const label = (score) => qualifyDifficulty(grid(score, 'imaginary-adventure-10')).label;
  assert.deepEqual([93.5, 154.75, 155, 184.75, 185, 219].map(label), [
    'Difficile',
    'Difficile',
    'Expert',
    'Expert',
    'Maître',
    'Maître',
  ]);
  // The Real Sky keeps its own scale, unchanged.
  assert.equal(qualifyDifficulty(grid(160, 'real-adventure-09')).label, 'Maître');
  assert.equal(qualifyDifficulty(grid(120, 'real-adventure-09')).label, 'Intermédiaire');
  assert.equal(qualifyDifficulty(grid(160, 'real-adventure-09')).scale, undefined);
});
