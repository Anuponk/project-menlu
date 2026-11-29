import assert from 'node:assert/strict';
import { test } from 'node:test';
import { competitionPage } from '../src/ui/competition-ranking.js';
const page = {
  scoringVersion: 2,
  participants: 4,
  more: false,
  top: [],
  rows: [{ position: 4, place: 1, nickname: 'Tie' }],
};
test('pages keep server ties and positions; a tied podium rank is not a duplicate player', () => {
  assert.equal(competitionPage(page, 3, 10).rows[0].place, 1);
});
test('legacy top+personal response cannot masquerade as a full page', () => {
  assert.throws(() => competitionPage({ top: [], personal: null }, 0, 13), /unavailable/);
});
test('duplicate/out-of-window rows and an empty more page are refused', () => {
  assert.throws(
    () => competitionPage({ ...page, rows: [...page.rows, ...page.rows] }, 3, 10),
    /invalid/,
  );
  assert.throws(() => competitionPage(page, 5, 10), /invalid/);
  assert.throws(() => competitionPage({ ...page, rows: [], more: true }, 3, 10), /incomplete/);
});
