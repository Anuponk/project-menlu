import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  completionPercent,
  constellationState,
  neighbourConstellation,
  questDots,
  questJourneyRows,
  questJourneyShapes,
  skyOverviewModel,
  skyPlace,
} from '../src/ui/v2-sky.js';
import { BASE_SKY_ID } from '../src/campaign/content.js';
import { PERFORMANCE_BADGES } from '../src/campaign/performance.js';
import { IMAGINARY_SKY_ID } from '../src/campaign/chapters.js';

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

test('#1238 · #1255: the filter skips mastered constellations across adventures, no wrap', () => {
  const a = { id: 'a', constellations: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] };
  const b = { id: 'b', constellations: [{ id: 'b1' }] };
  const packs = [a, b];
  const visible = (entry) => entry.id === 'a1' || entry.id === 'a3';
  assert.equal(neighbourConstellation(packs, 'a1', 1, visible).entry.id, 'a3');
  assert.equal(neighbourConstellation(packs, 'a3', -1, visible).entry.id, 'a1');
  assert.equal(
    neighbourConstellation(packs, 'a3', 1, visible),
    null,
    'a fully filtered last adventure is the end of the sky',
  );
  assert.equal(neighbourConstellation(packs, 'a1', -1, visible), null);
});

test('#1255: one continuous carousel crosses empty or filtered adventures and chapters', () => {
  const packs = [
    { id: 'r1', skyId: 'real', constellations: [{ id: 'r1a' }, { id: 'r1b' }] },
    { id: 'r2', skyId: 'real', constellations: [] },
    { id: 'r3', skyId: 'real', constellations: [{ id: 'r3a' }] },
    { id: 'i1', skyId: 'imaginary', accessible: false, constellations: [{ id: 'i1a' }, { id: 'i1b' }] },
  ];
  const walk = (id, delta, visible) => {
    const seen = [];
    for (let at = id; ; ) {
      const next = neighbourConstellation(packs, at, delta, visible);
      if (!next) return seen;
      seen.push(next.pack.id + ':' + next.entry.id);
      at = next.entry.id;
    }
  };
  assert.deepEqual(walk('r1a', 1), ['r1:r1b', 'r3:r3a', 'i1:i1a', 'i1:i1b'], 'empty adventure crossed');
  assert.deepEqual(walk('i1b', -1), ['i1:i1a', 'r3:r3a', 'r1:r1b', 'r1:r1a'], 'symmetric');
  const visible = (entry) => entry.id !== 'r3a';
  assert.equal(neighbourConstellation(packs, 'r1b', 1, visible).entry.id, 'i1a');
  assert.equal(neighbourConstellation(packs, 'i1a', -1, visible).entry.id, 'r1b');
  assert.equal(neighbourConstellation(packs, 'r1a', 0), null);
  // Growth: adding adventures at the end only extends the walk, never wraps.
  const grown = [...packs, { id: 'i2', constellations: [{ id: 'i2a' }] }];
  assert.equal(neighbourConstellation(grown, 'i1b', 1).entry.id, 'i2a');
  assert.equal(neighbourConstellation(grown, 'i2a', 1), null);
});

test('#1255: the header place comes from the chapter of the map model, never a fixed count', () => {
  const pack = (id) => ({ id, constellations: [{ id: id + '-c' }] });
  const real = [pack('r1'), pack('r2'), pack('r3')];
  const imaginary = [pack('i1'), pack('i2')];
  const model = {
    skies: [
      { id: BASE_SKY_ID, packs: real },
      { id: IMAGINARY_SKY_ID, packs: imaginary },
    ],
  };
  assert.deepEqual(skyPlace(model, real[2]), {
    chapter: skyPlace(model, real[0]).chapter,
    position: 3,
    total: 3,
  });
  assert.equal(skyPlace(model, real[0]).chapter.id, 'chapter-01');
  const second = skyPlace(model, imaginary[1]);
  assert.equal(second.chapter.id, 'chapter-02');
  assert.deepEqual([second.position, second.total], [2, 2]);
  const grown = { skies: [{ id: BASE_SKY_ID, packs: [...real, pack('r4')] }] };
  assert.deepEqual([skyPlace(grown, real[0]).position, skyPlace(grown, real[0]).total], [1, 4]);
  assert.deepEqual(skyPlace({ skies: [{ id: 'other', packs: [pack('x')] }] }, { id: 'x' }), {
    chapter: null,
    position: 1,
    total: 1,
  });
});

test('#1255: four badge dots in a fixed order; gold only at 4/4, blue when solved', () => {
  const order = ['speed', 'autonomy', 'noError', 'mastery'];
  // The four existing categories of the real model, shown in the V2 order.
  assert.deepEqual([...order].sort(), [...PERFORMANCE_BADGES].sort());
  const cases = [
    [{}, 0],
    [{ speed: true }, 1],
    [{ speed: true, noError: true }, 2],
    [{ speed: true, autonomy: true, noError: true }, 3],
    [all, 4],
  ];
  for (const [held, earned] of cases) {
    const solved = questDots(held, true);
    assert.deepEqual(solved.dots.map((dot) => dot.key), order, 'always four dots, same order');
    assert.equal(solved.earned, earned);
    assert.deepEqual(
      solved.dots.map((dot) => dot.earned),
      order.map((key) => !!held[key]),
    );
    assert.equal(solved.tone, earned === 4 ? 'gold' : 'blue', earned + '/4');
    assert.equal(questDots(held, false).tone, 'none', 'unplayed or locked keep their state');
  }
  // Mastery alone (a grandfathered award) is not 4/4.
  assert.equal(questDots({ mastery: true }, true).tone, 'blue');
});

test('#1255 · the quest path takes as many rows as fit: 5 × 2, then 4 · 3 · 3, then 2 × 5', () => {
  // The row counts to try, most rows first; never more than five quests on a row.
  assert.deepEqual(questJourneyShapes(10), [5, 3, 2]);
  assert.deepEqual(questJourneyShapes(10, { single: true }), [5, 3, 2, 1], 'one row on a wide panel');
  assert.deepEqual(questJourneyShapes(7), [4, 3, 2]);
  assert.deepEqual(questJourneyShapes(4), [2, 1]);
  assert.deepEqual(questJourneyShapes(1), [1]);
  assert.deepEqual(questJourneyShapes(0), []);
  assert.deepEqual(questJourneyRows(10, 5), [2, 2, 2, 2, 2]);
  assert.deepEqual(questJourneyRows(10, 3), [4, 3, 3], 'the longer row first');
  assert.deepEqual(questJourneyRows(10, 2), [5, 5]);
  assert.deepEqual(questJourneyRows(7, 3), [3, 2, 2]);
  for (let count = 1; count <= 12; count++)
    for (const rows of questJourneyShapes(count)) {
      const shape = questJourneyRows(count, rows);
      assert.equal(shape.reduce((sum, n) => sum + n, 0), count, 'every quest is placed once');
      assert.ok(shape.every((n) => n >= 1), 'no empty row');
    }
});
