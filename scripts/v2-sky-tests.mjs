import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  completionPercent,
  constellationState,
  neighbourConstellation,
  skyOverviewModel,
} from '../src/ui/v2-sky.js';

const quest = (id, ordinal = 1) => ({ id, ordinal, legacyIndex: null });
const all = { autonomy: true, speed: true, noError: true, mastery: true };
const progressOf = (records) => ({
  solved: {},
  performances: {},
  canonicalQuestState: Object.fromEntries(
    Object.entries(records).map(([id, badges]) => [id, { solved: true, version: 2, badges }]),
  ),
});

test('D15: quests and badges count alike, floored, 100 % only when mastered', () => {
  const quests = [quest('a'), quest('b')];
  assert.equal(completionPercent({ total: 0, possible: 0 }), 0);
  const half = skyOverviewModel({
    pack: { id: 'p', accessible: true, constellations: [{ id: 'c' }] },
    progress: progressOf({ a: { speed: true } }),
    questsOf: () => quests,
    packQuests: () => quests,
  });
  // (1 quest + 1 badge) / (2 quests + 8 badges) = 20 %
  assert.equal(half.percent, 20);
  assert.equal(
    completionPercent({ total: 1, completed: 1, possible: 4, earned: 3, complete: true }),
    80,
  );
  assert.equal(
    completionPercent({ total: 1, completed: 1, possible: 4, earned: 4, complete: true }),
    100,
  );
  assert.equal(
    completionPercent({ total: 3, completed: 3, possible: 1, earned: 0, complete: true }),
    75,
  );
});

test('D3/D20: each card has one state, locked adventures win over progress', () => {
  const quests = [quest('a'), quest('b')];
  const states = (records, accessible = true) =>
    skyOverviewModel({
      pack: { id: 'p', accessible, constellations: [{ id: 'c' }] },
      progress: progressOf(records),
      questsOf: () => quests,
      packQuests: () => quests,
    }).cards[0].state;
  assert.equal(states({}), 'new');
  assert.equal(states({ a: {} }), 'active');
  assert.equal(states({ a: {}, b: {} }), 'complete');
  assert.equal(states({ a: all, b: all }), 'mastered');
  assert.equal(states({ a: all, b: all }, false), 'locked');
  assert.equal(constellationState({ total: 0, completed: 0 }), 'new');
});

test('cards follow the catalogue order and keep the V1 unlock decision', () => {
  const entries = [{ id: 'c1' }, { id: 'c2' }];
  const model = skyOverviewModel({
    pack: { id: 'p', accessible: true, constellations: entries },
    progress: progressOf({}),
    questsOf: (entry) => [quest(entry.id + '-q')],
    packQuests: () => entries.map((entry) => quest(entry.id + '-q')),
    unlocked: (entry) => entry.id === 'c1',
  });
  assert.deepEqual(
    model.cards.map((card) => [card.entry.id, card.open]),
    [
      ['c1', true],
      ['c2', false],
    ],
  );
  assert.equal(skyOverviewModel({ pack: null }), null);
});

test('#1101 §6: one pair of arrows crosses into the neighbouring adventure, no wrap', () => {
  const packs = [
    { id: 'a', accessible: true, constellations: [{ id: 'a1' }, { id: 'a2' }] },
    { id: 'b', accessible: true, constellations: [{ id: 'b1' }, { id: 'b2' }] },
    { id: 'c', accessible: false, constellations: [{ id: 'c1' }] },
  ];
  const go = (id, delta) => {
    const next = neighbourConstellation(packs, id, delta);
    return next && next.pack.id + ':' + next.entry.id;
  };
  assert.equal(go('a1', 1), 'a:a2');
  assert.equal(
    go('a2', 1),
    'b:b1',
    'the last one leads to the next adventure, first constellation',
  );
  assert.equal(
    go('b1', -1),
    'a:a2',
    'the first one leads back to the previous adventure, last one',
  );
  assert.equal(go('b2', 1), 'c:c1', 'a locked adventure is returned; the caller opens its offer');
  assert.equal(go('a1', -1), null, 'no wrap at the global start');
  assert.equal(go('c1', 1), null, 'no wrap at the global end');
  assert.equal(go('missing', 1), null);
});

test('#1238: detail navigation skips mastered constellations and keeps empty adventure boundaries', () => {
  const a = { id: 'a', constellations: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] };
  const b = { id: 'b', constellations: [{ id: 'b1' }] };
  const packs = [a, b];
  const visible = (entry) => entry.id === 'a1' || entry.id === 'a3';
  assert.equal(neighbourConstellation(packs, 'a1', 1, visible).entry.id, 'a3');
  assert.equal(neighbourConstellation(packs, 'a3', -1, visible).entry.id, 'a1');
  assert.deepEqual(neighbourConstellation(packs, 'a3', 1, visible), { entry: undefined, pack: b });
  assert.equal(neighbourConstellation(packs, 'a1', -1, visible), null);
});
