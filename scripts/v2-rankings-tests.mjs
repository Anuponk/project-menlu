import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankingAdventure } from '../src/ui/v2-rankings.js';

const packs = [
  { id: 'a', accessible: true },
  { id: 'b', accessible: false },
  { id: 'c', accessible: true },
];

test('D22: ranking arrows step through accessible adventures only', () => {
  assert.equal(rankingAdventure(packs, 'a', 1).id, 'c');
  assert.equal(rankingAdventure(packs, 'c', -1).id, 'a');
  assert.equal(rankingAdventure(packs, 'c', 1), null);
  assert.equal(rankingAdventure(packs, 'a', -1), null);
});

test('an unknown or locked selection falls back to the first accessible adventure', () => {
  assert.equal(rankingAdventure(packs, 'b', 0).id, 'a');
  assert.equal(rankingAdventure(packs, null, 0).id, 'a');
  assert.equal(rankingAdventure([], null, 0), null);
});
