// #1524 · L'audit du catalogue voit les défauts, ne prend pas un arrêt pour une preuve, reprend
// un lot coupé ; et l'aventure 1, les anciennes grilles et un vingtième des autres sont saines.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditAll, auditGrid, countSolutions, deliveredCatalogue, difficultyBreaks, duplicateGroups, openState, ruleProblems } from './catalogue-audit-1524.mjs';
import { SQUARE_SYMMETRIES, transformGrid, transformSolution } from './grid-similarity.mjs';

const { current, former } = await deliveredCatalogue();
const good = current.find((entry) => entry.quest.reg.length === 5).quest;
const change = (edit) => { const copy = { reg: good.reg.map((row) => [...row]), sol: [...good.sol], size: 5 }; edit(copy); return copy; };

/** Référence lente, sans aucune coupe : toutes les permutations. */
function everySolution(reg) {
  const n = reg.length, found = [];
  const visit = (left, chosen) => {
    if (!left.length) {
      if (new Set(chosen.map((c, r) => reg[r][c])).size === n && chosen.every((c, r) => !r || Math.abs(c - chosen[r - 1]) > 1)) found.push(chosen);
      return;
    }
    for (const c of left) visit(left.filter((other) => other !== c), [...chosen, c]);
  };
  visit([...Array(n).keys()], []);
  return found;
}

test('the solver agrees with a plain enumeration, on delivered and on random grids', () => {
  for (const { quest } of current.filter((entry) => entry.quest.reg.length <= 7).filter((_, index) => index % 12 === 0))
    assert.deepEqual(everySolution(quest.reg), countSolutions(quest.reg).solutions);
  let random = 7, kinds = new Set();
  const next = (max) => (random = (random * 48271) % 2147483647) % max;
  for (let i = 0; i < 300; i++) {
    const reg = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => next(6))), all = everySolution(reg), { solutions, complete } = countSolutions(reg);
    assert.equal(complete, true);
    assert.equal(solutions.length, Math.min(all.length, 2));
    kinds.add(solutions.length);
  }
  assert.deepEqual([...kinds].sort(), [0, 1, 2]);
});

test('each invalid or ambiguous grid gets its own proven anomaly', () => {
  assert.deepEqual(auditGrid({ ...good, size: 5 }).anomalies, []);
  assert.deepEqual(ruleProblems(change((q) => q.reg.pop())), ['grille non carrée']);
  assert(ruleProblems(change((q) => (q.size = 6))).includes('taille annoncée différente'));
  assert(ruleProblems(change((q) => (q.reg = q.reg.map((row) => row.map((id) => (id === 4 ? 3 : id)))))).includes('nombre de territoires différent de la taille'));
  assert(ruleProblems(change((q) => (q.sol = [0, 0, 0, 0, 0]))).includes('solution : deux gardiens dans une colonne'));
  assert(ruleProblems(change((q) => (q.sol = [0, 1, 2, 3, 4]))).includes('solution : deux gardiens se touchent'));
  assert(ruleProblems(change((q) => (q.sol = [1, 2]))).includes('solution enregistrée mal formée'));
  const split = [[0, 1, 1, 1, 0], [1, 1, 1, 1, 1], [2, 2, 2, 2, 2], [3, 3, 3, 3, 3], [4, 4, 4, 4, 4]];
  assert(ruleProblems({ reg: split, sol: good.sol }).includes('territoire en plusieurs morceaux'));
  const rows = Array.from({ length: 5 }, (_, r) => Array(5).fill(r));
  assert(auditGrid({ reg: rows, sol: [0, 2, 4, 1, 3] }).anomalies.includes('plusieurs solutions'));
  const impossible = [[0, 0, 1, 1, 1], [0, 0, 1, 1, 1], [2, 1, 1, 1, 1], [3, 1, 1, 1, 1], [4, 1, 1, 1, 1]];
  assert(auditGrid({ reg: impossible, sol: [0, 2, 4, 1, 3] }).anomalies.includes('aucune solution'));
  const other = everySolution(good.reg)[0].map((c) => 4 - c);
  assert(auditGrid({ ...good, size: 5, sol: other }).anomalies.includes('solution enregistrée différente de la vraie'));
});

test('a computation stopped by its budget is never reported as an anomaly', () => {
  const result = auditGrid({ ...good, size: 5 }, { budget: 3 });
  assert.equal(result.interrupted, true);
  assert.deepEqual(result.anomalies, []);
});

test('batches: an interrupted run resumes, a cut line is redone, a larger budget retries', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-1524-')), 'state.jsonl'), some = current.slice(0, 30);
  const first = auditAll(some, { state: openState(file), batch: 12 });
  assert.deepEqual([first.computed, first.pending.length], [12, 18]);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').slice(0, -20));
  const second = auditAll(some, { state: openState(file) });
  assert.deepEqual([second.computed, second.pending.length], [19, 0]);
  assert.deepEqual(auditAll(some, { state: openState(file) }), { ...auditAll(some), computed: 0 });
  const short = file + '2';
  assert(auditAll(some, { state: openState(short, 3), budget: 3 }).results.every((entry) => entry.interrupted));
  assert.equal(auditAll(some, { state: openState(short, 3), budget: 3 }).computed, 0);
  assert.equal(auditAll(some, { state: openState(short, 1e6), budget: 1e6 }).computed, 30);
});

test('a copy is found under the eight symmetries and any colours', () => {
  for (const symmetry of SQUARE_SYMMETRIES) {
    const reg = transformGrid(good.reg, symmetry).map((row) => row.map((id) => (id + 2) % 5));
    const copy = { id: 'copie', ordinal: 9, ...auditGrid({ reg, sol: transformSolution(good.sol, symmetry) }) };
    assert.deepEqual(copy.anomalies, [], symmetry.id);
    assert.equal(copy.fair, auditGrid(good).fair, 'the same difficulty in every orientation');
    assert.deepEqual(duplicateGroups([{ id: 'a', ordinal: 2, ...auditGrid(good) }, copy]), [{ quests: ['a', 'copie'], ordinals: [2, 9], closest: 7 }]);
  }
});

test('difficulty: a planted peak and dip are found, an even slope is not', () => {
  const chapter = (number, edit = {}) => Array.from({ length: 40 }, (_, i) => ({ id: number + '-' + i, ordinal: i + 1, packId: 'p' + number, chapter: number, solved: true, range: 0, fair: edit[i] ?? 50 + i }));
  assert.deepEqual(difficultyBreaks(chapter(1)).breaks, []);
  assert.deepEqual(difficultyBreaks(chapter(1, { 20: 130, 30: 10 })).breaks.map(({ id, kind }) => id + kind), ['1-20pic', '1-30creux']);
  const wave = (i) => 100 + (i % 10) * 12, waves = (number, edit = {}) => chapter(number, Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i, edit[i] ?? wave(i)])));
  assert.deepEqual(difficultyBreaks([2, 3, 4, 5].flatMap((number) => waves(number))).breaks, [], 'the waves shared by the chapters are not breaks');
  assert.deepEqual(difficultyBreaks([waves(2), waves(3), waves(4, { 5: 100 }), waves(5)].flat()).breaks.map(({ id, kind }) => id + kind), ['4-5creux']);
});

test('the delivered grids: Adventure 1, former boards and one in twenty of the others', () => {
  assert.equal(new Set(current.map((entry) => entry.id)).size, current.length);
  assert(current.every((entry, index) => entry.ordinal === index + 1));
  const { results } = auditAll([...current.filter((entry, index) => index < 100 || index % 20 === 0), ...former]);
  assert(results.length > 1100);
  assert.deepEqual(results.filter((entry) => entry.anomalies.length || entry.interrupted || (entry.revision !== 0 && !entry.solved)).map((entry) => entry.id), []);
});
