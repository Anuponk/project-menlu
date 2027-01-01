// #1545: the virtual companions in the lists. Pure presentation: ranks, podium and
// headcount always come from the human ranking.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  companionList,
  companionScope,
  comparisonLines,
  comparisonPodium,
  mergeCompanions,
  readCompanions,
} from '../src/ui/companions.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { companionCsv } from './companion-export.mjs';
import { createCompanionRow, createRankRow, htmlDocument } from '../src/ui/podium.js';

const thirty = companionList({
  version: 1,
  companions: Array.from({ length: 30 }, (_, i) => ({ id: i, nickname: 'C' + i, score: 60 + i * 7 })),
});
const humans = (n, step = 10) =>
  Array.from({ length: n }, (_, i) => ({ position: i + 1, place: i + 1, nickname: 'H' + i, score: 50 + i * step }));
// The pages exactly as the screen asks for them: 13 rows, then 10 by 10.
function pages(rows, companions) {
  const result = [];
  let after = null;
  for (let offset = 0; ; ) {
    const page = rows.slice(offset, offset + (offset ? 10 : 13));
    const more = offset + page.length < rows.length;
    result.push(mergeCompanions(page, companions, { after, more }));
    after = page.filter((r) => r.position > 3).at(-1)?.score ?? null;
    if (!more) return result;
    offset += page.length;
  }
}

test('every companion is reachable exactly once, whatever the number of players', () => {
  for (const n of [0, 1, 2, 3, 4, 7, 10, 13, 14, 23, 31, 60])
    for (const step of [0, 1, 7, 10, 300]) {
      const all = pages(humans(n, step), thirty).flat();
      const name = n + ' players, step ' + step;
      assert.equal(all.filter((r) => r.companion).length, 30, name);
      assert.equal(new Set(all.filter((r) => r.companion).map((r) => r.id)).size, 30, name);
      assert.deepEqual(
        all.filter((r) => !r.companion).map((r) => r.position),
        humans(n).slice(3).map((r) => r.position),
        name + ': the human order and ranks are untouched',
      );
      const scores = all.map((r) => r.score);
      assert.deepEqual(scores, [...scores].sort((a, b) => a - b), name + ': times in order');
      assert(!all.some((r) => r.companion && ('place' in r || 'position' in r || r.mine)));
    }
});

test('a companion comes after a player with the same time, never on the podium', () => {
  const rows = humans(4, 10);
  const merged = mergeCompanions(rows, [{ id: 1, score: 1, companion: true }, { id: 2, score: 80, companion: true }]);
  assert.deepEqual(
    merged.map((r) => r.id ?? r.nickname),
    [1, 'H3', 2],
  );
});

test('only the general list of a quest or of a day is read; a refusal leaves the ranking alone', async () => {
  const calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    return { data: { version: 1, companions: [{ id: 3, nickname: 'Capella', score: 42 }] } };
  };
  for (const args of [
    { p_kind: 'week', p_scope: 'general' },
    { p_kind: 'adventure', p_scope: 'general' },
    { p_kind: 'quest', p_scope: 'friends' },
    { p_kind: 'daily', p_scope: 'friends' },
  ]) {
    assert.equal(companionScope(args), false);
    assert.deepEqual(await readCompanions(rpc, args), []);
  }
  assert.equal(calls.length, 0);
  const quest = { p_kind: 'quest', p_id: 'base-q001', p_grid_revision: 4, p_scope: 'general' };
  assert.equal((await readCompanions(rpc, quest)).length, 1);
  assert.deepEqual(calls[0], [
    'lumen_companions',
    { p_kind: 'quest', p_id: 'base-q001', p_grid_revision: 4, p_day: null },
  ]);
  assert.deepEqual(await readCompanions(async () => ({ error: { code: 'PGRST202' } }), quest), []);
  assert.deepEqual(await readCompanions(async () => Promise.reject(Error('offline')), quest), []);
  assert.deepEqual(companionList({ version: 2, companions: [{ id: 1 }] }), []);
  assert.deepEqual(
    companionList({ version: 1, companions: [{ id: 1, nickname: 'A', score: 0 }, { id: 2, score: 5 }, null] }),
    [],
  );
});

test('#1580: a simulated time has the row of a player, without a badge nor an official place', () => {
  const options = { value: (r) => r.score + ' s', t: (k) => k };
  const html = createCompanionRow(htmlDocument(), { ...thirty[0], nickname: '<b>', line: 4 }, options).outerHTML;
  const player = createRankRow(htmlDocument(), { place: 4, nickname: '<b>', score: 60 }, options).outerHTML;
  assert.match(html, /<span class="lumen-rank">4<\/span>/);
  assert(!/data-place|data-player=|is-mine|virtual|✧|<small/i.test(html), html);
  // Same structure and same texts: only the data behind the tap differs.
  const shape = (row) => row.replace(/ data-[a-z-]+="[^"]*"/g, '').replace(' is-companion', '');
  assert.equal(shape(html), shape(player));
});

test('#1580: the comparison has ten lines; the podium is completed only when players are missing', () => {
  for (const n of [0, 1, 2, 3, 4, 9, 10, 11]) {
    const players = humans(n);
    const marks = thirty
      .slice(0, Math.max(0, 10 - n))
      .map((c, i) => ({ ...c, score: (players[Math.min(n, 3) - 1]?.score ?? 0) + 4 + i * 6 }));
    const { top, rest } = comparisonPodium(players.slice(0, 3), marks);
    assert.equal(top.length, 3, n + ' players');
    assert.deepEqual(top.slice(0, n).map((r) => r.nickname), players.slice(0, 3).map((r) => r.nickname), 'players first');
    assert.deepEqual(top.map((r) => r.position), [1, 2, 3]);
    const list = comparisonLines(mergeCompanions(players, rest), marks, n);
    assert.equal(top.length + list.length, Math.max(10, n), n + ' players');
    assert.deepEqual(list.map((r) => r.line), list.map((_, i) => i + 4), n + ' players: lines in order');
    // The official data of a player is never rewritten.
    assert.deepEqual(list.filter((r) => !r.companion).map((r) => r.place), players.slice(3).map((r) => r.place));
  }
});

test('#1580: lines follow shared places and continue on the next page', () => {
  const rows = [4, 5, 6, 7].map((p) => ({ position: p, place: p === 5 ? 4 : p, nickname: 'H' + p, score: p === 5 ? 80 : p * 20 }));
  const marks = [{ id: 1, score: 90, companion: true }, { id: 2, score: 130, companion: true }];
  const lines = (page, after, more) => comparisonLines(mergeCompanions(page, marks, { after, more }), marks, 7).map((r) => r.line);
  assert.deepEqual(lines(rows, null, false), [4, 4, 6, 7, 8, 9]);
  assert.deepEqual([...lines(rows.slice(0, 2), null, true), ...lines(rows.slice(2), 80, false)], [4, 4, 6, 7, 8, 9]);
});

test('the export has one line per published grid and refuses an incomplete one', () => {
  const quests = canonicalQuestList();
  const rows = quests.map((q) => ({
    quest_id: q.id, grid_revision: 0, companions: 30, theory_seconds: 61, players: null, median_players: null,
    source: 'theory', reference_seconds: 61, min_seconds: 74, median_seconds: 153, max_seconds: 305,
  }));
  const lines = companionCsv(rows, quests).trim().split('\r\n');
  assert.equal(lines.length, quests.length + 1);
  assert(lines.every((line) => line.replace(/"[^"]*"/g, '').split(';').length === 15));
  assert(!lines.some((line) => /;;.*;30;/.test(line)), 'chapter, adventure and constellation are named');
  assert.throws(() => companionCsv(rows.slice(1), quests), /sans ses 30/);
});
