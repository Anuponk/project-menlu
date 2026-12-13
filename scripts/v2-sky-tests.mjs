import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adventureCardPlace,
  constellationState,
  neighbourConstellation,
  progressShares,
  questDots,
  questJourneyRows,
  questJourneyShapes,
  questMark,
  sharePercent,
  skyOverviewModel,
  skyPlace,
} from '../src/ui/v2-sky.js';
import {
  celestialMastered,
  celestialScope,
  masteredRevealSteps,
  questMastered,
  questNeedsCompletion,
} from '../src/ui/celestial-progress.js';
import {
  masteryAttemptLine,
  masteryAttemptNote,
  masteryAttemptSummary,
} from '../src/ui/mastery-attempt.js';
import { BASE_SKY_ID } from '../src/campaign/content.js';
import {
  BADGE_COOLDOWN_MS,
  PERFORMANCE_BADGES,
  badgeCooldownRemaining,
  mergeEarnedBadges,
  performanceAttempt,
} from '../src/campaign/performance.js';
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

test('#1318: two separate counters, never one composite percentage', () => {
  const quests = [quest('a'), quest('b'), quest('c')];
  const model = skyOverviewModel({
    pack: { id: 'p', accessible: true, constellations: [{ id: 'c' }] },
    progress: progressOf({ a: all, b: { speed: true } }),
    questsOf: () => quests,
    packQuests: () => quests,
  });
  assert.equal('percent' in model, false, 'no percentage mixing quests and badges');
  assert.deepEqual(
    [model.scope.completed, model.scope.mastered, model.scope.total],
    [2, 1, 3],
    'a mastered quest also counts among the solved ones',
  );
  // 3/3 solved: the constellation is finished, even though it is not mastered.
  const done = celestialScope(progressOf({ a: all, b: {}, c: { speed: true } }), quests);
  assert.deepEqual([done.completed, done.mastered, done.complete], [3, 1, true]);
  assert.equal(celestialMastered(done), false);
  assert.equal(constellationState(done), 'complete');
  const mastered = celestialScope(progressOf({ a: all, b: all, c: all }), quests);
  assert.deepEqual([mastered.completed, mastered.mastered], [3, 3]);
  assert.equal(constellationState(mastered), 'mastered');
});

test('#1318: mastery is the three conditions on one same attempt, never a sum of badges', () => {
  // The strict threshold of active time: 59 s is fast, 60 s is not.
  assert.equal(performanceAttempt({ questIndex: 0, seconds: 59 }).speed, true);
  assert.equal(performanceAttempt({ questIndex: 0, seconds: 59 }).mastery, true);
  assert.equal(performanceAttempt({ questIndex: 0, seconds: 60 }).speed, false);
  assert.equal(performanceAttempt({ questIndex: 0, seconds: 60 }).mastery, false);
  // « Vérifier » is an aid like a hint: no Autonomie, no Sans erreur, no Maîtrise.
  const helped = performanceAttempt({ questIndex: 0, seconds: 20, assistanceUsed: true });
  assert.deepEqual(
    [helped.autonomy, helped.noError, helped.speed, helped.mastery],
    [false, false, true, false],
  );
  // Two attempts: a slow clean one, then a fast helped one. Three badges, no mastery.
  const eligibility = performanceAttempt({ questIndex: 0, seconds: 0 }).eligibility;
  const slow = performanceAttempt({ questIndex: 0, seconds: 90 });
  const first = mergeEarnedBadges({}, slow, eligibility);
  const second = mergeEarnedBadges(first, helped, eligibility);
  assert.deepEqual(second, { autonomy: true, speed: true, noError: true, mastery: false });
  const q = quest('a');
  const progress = progressOf({ a: second });
  assert.equal(questMastered(progress, q), false, 'badges of several attempts do not master');
  assert.equal(questNeedsCompletion(progress, q), true, 'it stays in « À maîtriser »');
  assert.equal(questMark('solved', questMastered(progress, q)), 'solved');
  // A weaker replay never removes what was earned.
  const kept = mergeEarnedBadges(all, performanceAttempt({ questIndex: 0, seconds: 300, assistanceUsed: true }), eligibility);
  assert.deepEqual(kept, all);
  assert.equal(questMastered(progressOf({ a: kept }), q), true);
  assert.equal(questMark('solved', true), 'mastered');
  assert.equal(questMark('ready'), 'ready');
  assert.equal(questMark('locked', true), 'locked');
});

test('#1318: what this attempt met, from the run really evaluated', () => {
  const t = (key, params = {}) =>
    key +
    Object.entries(params)
      .map(([name, value]) => '[' + name + '=' + value + ']')
      .join('');
  const run = (seconds, facts = {}) => performanceAttempt({ questIndex: 0, seconds, ...facts });
  assert.equal(masteryAttemptSummary({ run: null }), null, 'a pending victory has no evaluated attempt');
  const mastered = masteryAttemptSummary({ run: run(59), qualifying: true });
  assert.deepEqual(
    [mastered.admissible, mastered.mastered, mastered.missing],
    [true, true, []],
  );
  assert.equal(masteryAttemptLine(mastered, t), 'mastery.line.mastered');
  assert.equal(masteryAttemptNote(mastered, t), 'mastery.mastered');
  // 60 s: Rapidité alone is missing, and the advice names the real target.
  const slow = masteryAttemptSummary({ run: run(60), qualifying: true });
  assert.deepEqual(slow.missing, ['speed']);
  assert.equal(slow.mastered, false);
  assert.deepEqual(
    slow.conditions,
    [
      { key: 'autonomy', met: true },
      { key: 'noError', met: true },
      { key: 'speed', met: false },
    ],
  );
  assert.equal(
    masteryAttemptLine(slow, t),
    'mastery.line.missing[conditions=mastery.cond.speed[seconds=60]]',
  );
  assert.equal(
    masteryAttemptNote(slow, t),
    'mastery.missing[advice=mastery.advice.speed[seconds=60]]',
  );
  // An aid: Sans aide and Sans erreur are both missing; the advice names the aid once.
  const helped = masteryAttemptSummary({ run: run(20, { assistanceUsed: true }), qualifying: true });
  assert.deepEqual(helped.missing, ['autonomy', 'noError']);
  const advice = masteryAttemptNote(helped, t);
  assert.match(advice, /mastery\.advice\.autonomy/);
  assert.doesNotMatch(advice, /mastery\.advice\.noError/);
  // An error left in place, without any aid.
  const wrong = masteryAttemptSummary({ run: run(20, { mistakeCommitted: true }), qualifying: true });
  assert.deepEqual(wrong.missing, ['noError']);
  // A replay inside the window is not admissible, whatever it met: nothing is earned,
  // nothing is removed, and the wait is the one of the rule.
  const last = new Date(Date.now() - 5 * 60000).toISOString();
  const cooldownMs = badgeCooldownRemaining({ lastQualifiedAt: last });
  const replay = masteryAttemptSummary({ run: run(30), qualifying: false, prior: all, cooldownMs });
  assert.deepEqual(
    [replay.admissible, replay.mastered, replay.kept, replay.waitMinutes, replay.windowMinutes],
    [false, false, true, 10, BADGE_COOLDOWN_MS / 60000],
  );
  assert.equal(masteryAttemptLine(replay, t), 'mastery.line.notAdmissible');
  assert.equal(
    masteryAttemptNote(replay, t),
    'mastery.notAdmissible[minutes=15] badges.retryIn[minutes=10]. mastery.kept',
  );
  // A weaker admissible replay of a mastered quest: it stays mastered and says so.
  const weaker = masteryAttemptSummary({ run: run(200), qualifying: true, prior: all });
  assert.equal(masteryAttemptLine(weaker, t), 'mastery.line.kept');
  assert.match(masteryAttemptNote(weaker, t), /^mastery\.kept /);
});

test('#1315: each mastered quest colours its own step of the drawing, nothing else', () => {
  const quests = [quest('a', 1), quest('b', 2), quest('c', 3), quest('d', 4)];
  // b is not solved: the third quest solved owns the second revealed step.
  const steps = masteredRevealSteps(progressOf({ a: all, c: all, d: {} }), quests);
  assert.deepEqual([...steps], [1, 2]);
  assert.deepEqual([...masteredRevealSteps(progressOf({ a: {}, b: {} }), quests)], []);
});

test('#1315 · #1329: a share of quests is a whole number, 0 for none and 100 for all only', () => {
  assert.equal(sharePercent(0, 0), 0, 'an empty scope: neither NaN nor a false 100 %');
  assert.equal(sharePercent(3, 0), 0);
  assert.equal(sharePercent(0, 1000), 0);
  assert.equal(sharePercent(23, 1000), 2, 'whole number, rounded down');
  assert.equal(sharePercent(80, 1000), 8);
  assert.equal(sharePercent(879, 880), 99, 'never 100 % before the last quest');
  assert.equal(sharePercent(880, 880), 100);
  assert.equal(sharePercent(3, 1000), 1, 'a first quest counts: never 0 % once started');
  assert.equal(sharePercent(1, 3), 33);
});

test('#1329: « Terminé » and « Maîtrisé » of a chapter or an adventure, and their single bar', () => {
  const shares = (completed, mastered, total = 10) => progressShares({ total, completed, mastered });
  // The four cases of the ticket, on ten quests.
  assert.deepEqual(shares(0, 0), { done: 0, mastered: 0, parts: { mastered: 0, solved: 0, rest: 1 } });
  assert.deepEqual(shares(5, 2), { done: 50, mastered: 20, parts: { mastered: 0.2, solved: 0.3, rest: 0.5 } });
  assert.deepEqual(shares(10, 3), { done: 100, mastered: 30, parts: { mastered: 0.3, solved: 0.7, rest: 0 } });
  assert.deepEqual(shares(10, 10), { done: 100, mastered: 100, parts: { mastered: 1, solved: 0, rest: 0 } });
  // No quest at all: no NaN and no false 100 %.
  assert.deepEqual(progressShares({ total: 0, completed: 0, mastered: 0 }), {
    done: 0,
    mastered: 0,
    parts: { mastered: 0, solved: 0, rest: 1 },
  });
  assert.deepEqual(progressShares(null).parts, { mastered: 0, solved: 0, rest: 1 });
  // Always 0 ≤ mastered ≤ solved ≤ total, and the three parts make the whole bar.
  for (const [total, completed, mastered] of [[1000, 23, 10], [880, 879, 878], [100, 99, 99], [7, 7, 6], [3, 1, 1], [1000, 3, 1]]) {
    const { done, mastered: gold, parts } = progressShares({ total, completed, mastered });
    assert(gold <= done && done <= 100 && gold >= 0, JSON.stringify({ total, completed, mastered, done, gold }));
    assert.equal(done === 100, completed === total);
    assert.equal(gold === 100, mastered === total);
    assert(Math.abs(parts.mastered + parts.solved + parts.rest - 1) < 1e-9);
    // The bar keeps the exact proportions, whatever the rounding of the labels.
    assert.equal(parts.mastered, mastered / total);
    assert.equal(parts.solved, (completed - mastered) / total);
  }
  // A chapter adds up quests, never the percentages of its adventures: 10/10 and 0/90.
  assert.equal(progressShares({ total: 100, completed: 10, mastered: 10 }).done, 10);
  // A scope that would break the order is read as mastered ≤ solved ≤ total.
  assert.deepEqual(progressShares({ total: 10, completed: 12, mastered: 15 }).parts, { mastered: 1, solved: 0, rest: 0 });
  // The real scope: Maîtrise is the existing mastery of a quest, on one qualifying
  // attempt; three badges earned over several attempts are not a mastered quest.
  const quests = [quest('a'), quest('b'), quest('c'), quest('d')];
  const split = { speed: true, autonomy: true, noError: true };
  assert.deepEqual(
    (({ done, mastered }) => ({ done, mastered }))(progressShares(celestialScope(progressOf({ a: all, b: split, c: {} }), quests))),
    { done: 75, mastered: 25 },
  );
});

test('#1315 navigation: the adventure cards follow a two-column path', () => {
  const places = Array.from({ length: 10 }, (_, index) => adventureCardPlace(index, 10));
  assert.deepEqual(
    places.map((place) => [place.row, place.column]),
    [
      [1, 1],
      [1, 2],
      [2, 2],
      [2, 1],
      [3, 1],
      [3, 2],
      [4, 2],
      [4, 1],
      [5, 1],
      [5, 2],
    ],
    '01 02 / 04 03 / 05 06 / 08 07 / 09 10',
  );
  assert.deepEqual(
    places.map((place) => place.next),
    ['right', 'down', 'left', 'down', 'right', 'down', 'left', 'down', 'right', null],
  );
  // Nine adventures: the last one stands alone at the start of its row.
  assert.deepEqual(adventureCardPlace(8, 9), { row: 5, column: 1, next: null });
  assert.deepEqual(adventureCardPlace(0, 1), { row: 1, column: 1, next: null });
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

test('#1255 · #1315 the quest path aims at three rows (4 · 3 · 3), then 2 × 5', () => {
  // The row counts to try, most rows first; never more than five quests on a row.
  assert.deepEqual(questJourneyShapes(10), [3, 2]);
  assert.deepEqual(questJourneyShapes(10, { single: true }), [3, 2, 1], 'one row on a wide panel');
  assert.deepEqual(questJourneyShapes(7), [3, 2]);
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
