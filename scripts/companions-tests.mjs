// #1545 / #1580: the virtual companions in a comparison. Pure presentation: official ranks
// and headcount always come from the human ranking.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  companionList,
  companionScope,
  companionsAhead,
  comparisonPodium,
  comparisonRows,
  mayHaveCompanions,
  readCompanions,
} from '../src/ui/companions.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { companionCsv } from './companion-export.mjs';
import { createPodium, createRankRow, htmlDocument } from '../src/ui/podium.js';

const thirty = companionList({
  version: 1,
  companions: Array.from({ length: 30 }, (_, i) => ({ id: i, nickname: 'C' + i, score: 60 + i * 7 })),
});
const humans = (n, step = 10) =>
  Array.from({ length: n }, (_, i) => ({ position: i + 1, place: i + 1, nickname: 'H' + i, score: 50 + i * step }));
// The pages exactly as the screen asks for them: 13 rows, then 10 by 10.
function pages(rows, companions) {
  const result = [];
  let previous = null;
  for (let offset = 0; ; ) {
    const page = rows.slice(offset, offset + (offset ? 10 : 13));
    const more = offset + page.length < rows.length;
    result.push(comparisonRows(page, companions, { previous, more }));
    previous = page.at(-1);
    if (!more) return result;
    offset += page.length;
  }
}
// The server's rule: equal times share a place.
const ranked = (scores) =>
  [...scores]
    .sort((a, b) => a - b)
    .map((score, i, all) => ({ position: i + 1, place: all.indexOf(score) + 1, nickname: 'H' + i, score }));

test('over the pages: every row once, in time order, with its place in the comparison', () => {
  for (const n of [0, 1, 2, 3, 4, 7, 10, 13, 14, 23, 31, 60])
    for (const step of [0, 1, 7, 10, 300]) {
      const players = ranked(humans(n, step).map((r) => r.score));
      const all = pages(players, thirty).flat();
      const name = n + ' players, step ' + step;
      assert.equal(new Set(all.filter((r) => r.companion).map((r) => r.id)).size, 30, name);
      assert.equal(all.length, n + 30, name);
      assert.deepEqual(
        all.filter((r) => !r.companion).map((r) => [r.position, r.place]),
        players.map((r) => [r.position, r.place]),
        name + ': the official order and places are untouched',
      );
      const scores = all.map((r) => r.score);
      assert.deepEqual(scores, [...scores].sort((a, b) => a - b), name + ': times in order');
      assert.deepEqual(all.map((r) => r.line), scores.map((s) => scores.indexOf(s) + 1), name + ': places');
      assert(!all.some((r) => r.companion && ('place' in r || 'position' in r || r.mine)));
    }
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

test('#1580: a simulated time has the row and the podium step of a player, without a badge', () => {
  const options = { value: (r) => r.score + ' s', t: (k) => k };
  // Same structure and same texts: only the data behind the tap differs.
  const shape = (html) => html.replace(/ data-[a-z-]+="[^"]*"/g, '').replace(' is-companion', '');
  const mark = { ...thirty[0], nickname: '<b>', line: 2 };
  const player = { place: 2, nickname: '<b>', score: 60 };
  const row = createRankRow(htmlDocument(), mark, options).outerHTML;
  assert.match(row, /<span class="lumen-rank">2<\/span>/);
  assert(!/data-place|data-player=|is-mine|virtual|✧|<small/i.test(row), row);
  assert.equal(shape(row), shape(createRankRow(htmlDocument(), player, options).outerHTML));
  const step = (r) => shape(createPodium(htmlDocument(), [{ ...r, position: 1 }], options).outerHTML);
  assert.equal(step(mark), step(player));
});

test('#1580: 0 to 11 players: ten lines, and a full podium that continues into the list', () => {
  for (const n of [0, 1, 2, 3, 4, 9, 10, 11])
    for (const first of [30, 75, 9000]) {
      const marks = thirty.slice(0, Math.max(0, 10 - n));
      const all = comparisonRows(ranked(Array.from({ length: n }, (_, i) => first + i * 9)), marks);
      const { top, rest } = comparisonPodium(all);
      const name = n + ' players from ' + first;
      assert.equal(top.length + rest.length, Math.max(10, n), name);
      assert.deepEqual(top.map((r) => r.position), [1, 2, 3], name);
      const scores = [...top, ...rest].map((r) => r.score);
      assert.deepEqual(scores, [...scores].sort((a, b) => a - b), name);
      assert.equal(new Set([...top, ...rest].map((r) => r.nickname)).size, scores.length, name + ': no duplicate');
    }
});

test('#1580: a companion holds the 1st, 2nd, 3rd or 4th time; an equal time shares the place', () => {
  const players = ranked([50, 60, 70, 80]);
  const mark = (score) => [{ id: 1, nickname: 'C', score, companion: true }];
  for (const [score, place] of [[40, 1], [55, 2], [65, 3], [75, 4], [85, 5]]) {
    const all = comparisonRows(players, mark(score));
    assert.equal(all.findIndex((r) => r.companion) + 1, place);
    assert.deepEqual(all.map((r) => r.line), [1, 2, 3, 4, 5]);
    assert.equal(comparisonPodium(all).top.some((r) => r.companion), place <= 3);
  }
  assert.deepEqual(comparisonRows(players, mark(60)).map((r) => r.line), [1, 2, 2, 4, 5]);
  // A player with the official place 1 keeps it, whatever the comparison shows.
  const shifted = comparisonRows(players, mark(40)).find((r) => r.nickname === 'H0');
  assert.deepEqual([shifted.place, shifted.line], [1, 2]);
  assert.equal(companionsAhead(players[0], mark(40)), true);
  assert.equal(companionsAhead(players[0], mark(50)), false);
  assert.equal(companionsAhead(null, mark(40)), false);
});

test('#1580: equal times across two pages keep one place; no read is made for a full ranking', () => {
  const players = ranked([10, 20, 30, 40, 40, 50]);
  const marks = [{ id: 1, score: 40, companion: true }, { id: 2, score: 45, companion: true }];
  const first = comparisonRows(players.slice(0, 4), marks, { more: true });
  const second = comparisonRows(players.slice(4), marks, { previous: players[3] });
  assert.deepEqual([...first, ...second].map((r) => r.line), [1, 2, 3, 4, 4, 4, 7, 8]);
  assert.equal(mayHaveCompanions({ realParticipants: 15 }), false);
  assert.equal(mayHaveCompanions({ participants: 14 }), true);
  assert.equal(mayHaveCompanions({}), true);
});

test('#1580: the game rules say, in every language, that a ranking can include simulated times', async () => {
  const word = { fr: /simulés/, en: /simulated/, es: /simulados/, de: /simulierte/, it: /simulati/, pt: /simulados/ };
  for (const [locale, pattern] of Object.entries(word)) {
    const file = ['fr', 'en', 'es'].includes(locale) ? locale + '/board' : locale;
    const { default: messages } = await import('../src/ui/locales/' + file + '.js');
    assert.match(messages['rules.rankings'], pattern, locale);
  }
  assert.match(fs.readFileSync('index.html', 'utf8'), /id="helpRankings".*data-game-text="rules\.rankings"/);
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
