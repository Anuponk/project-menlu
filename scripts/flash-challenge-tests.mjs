// #1584 · Flash challenges last about a minute, and never longer than the server accepts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';
import { FLASH_RULE, flashSeconds, playedBonus } from '../src/campaign/flash-challenge.js';
import { createAttemptEngine } from '../src/game/attempt-engine.js';

const flash = canonicalQuestList().filter((q) => q.rewards.bonus?.type === 1);
const limit = (q) => flashSeconds(q, q.rewards.bonus.seconds);
const memory = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
};

test('every flash challenge of the catalogue is short, from the first to the last quest', () => {
  assert(flash.length > 500);
  for (const q of flash) {
    const seconds = limit(q);
    assert(seconds >= 55 && seconds <= 120 && seconds % 5 === 0, q.id + ': ' + seconds);
    assert(seconds <= q.rewards.bonus.seconds, q.id + ': never above what the server accepts');
  }
  const sorted = flash.map(limit).sort((a, b) => a - b);
  assert(sorted[sorted.length >> 1] <= 75, 'the usual challenge stays close to a minute');
  // The case reported on 01/01/2027: 625 s.
  for (const ordinal of [1374, 1392]) {
    const q = flash.find((x) => x.ordinal === ordinal);
    assert.equal(q.rewards.bonus.seconds, 625);
    assert(limit(q) <= 80, q.id);
  }
});

test('the limit itself wins the bonus, one second more does not, on the device as on the server', () => {
  const q = flash.find((x) => x.ordinal === 1374);
  const seconds = limit(q);
  const play = (time) => {
    const progress = { xp: 0, shards: 0, solved: {}, performances: {}, badges: {}, stars: {}, challenges: {}, canonicalQuestState: {}, skyScore: 0 };
    const facts = { seconds: time, assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: time > seconds, qualifiedDay: '2027-01-01', qualifiedAt: '2027-01-01T10:00:00.000Z' };
    const outcome = applyQuestVictory(progress, q, facts);
    // commit_quest, the SQL authority: not challengeFailed and seconds <= stored seconds.
    const server = !facts.challengeFailed && time <= q.rewards.bonus.seconds;
    assert.equal(!!outcome.questPassed, server, time + ' s');
    return server;
  };
  assert.deepEqual([seconds - 1, seconds, seconds + 1].map(play), [true, true, false]);
});

test('an attempt begun before the rule keeps the time it was promised', () => {
  const q = flash.find((x) => x.ordinal === 1374);
  const bonus = q.rewards.bonus;
  const storage = memory();
  const engine = createAttemptEngine({ storage });
  engine.create({ questId: q.id, board: [[0]] });
  engine.start();
  assert.equal(engine.snapshot().flashRule, FLASH_RULE);
  assert.equal(playedBonus(q, bonus, engine.snapshot()).seconds, limit(q));
  const restarted = createAttemptEngine({ storage });
  assert.equal(playedBonus(q, bonus, restarted.restore({ questId: q.id })).seconds, limit(q));

  const old = JSON.parse(storage.getItem(engine.storageKey));
  delete old.flashRule;
  storage.setItem(engine.storageKey, JSON.stringify(old));
  const resumed = createAttemptEngine({ storage }).restore({ questId: q.id });
  assert.equal(playedBonus(q, bonus, resumed).seconds, 625);
});

test('the other bonuses are untouched', () => {
  for (const type of [2, 3]) {
    const q = canonicalQuestList().find((x) => x.rewards.bonus?.type === type);
    assert.equal(playedBonus(q, q.rewards.bonus), q.rewards.bonus);
  }
  assert.equal(playedBonus(flash[0], null), null);
});
