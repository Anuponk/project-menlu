import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAttemptEngine, attemptOperationId } from '../src/game/attempt-engine.js';
import {
  createDailyAttemptStorage,
  CAMPAIGN_ATTEMPT_KEY,
  dailyAttemptKey,
} from '../src/persistence/daily-attempt-storage.js';
const store = () => {
  const data = new Map();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
};
test('V2 official/training/reload/back preserve the paused campaign run and its evidence', () => {
  const storage = store();
  let scope = null,
    tick = 0;
  const isolated = createDailyAttemptStorage(storage, () => scope);
  const engine = () =>
    createAttemptEngine({ storage: isolated, now: () => 1000 + tick, perfNow: () => tick });
  let game = engine();
  game.create({
    questId: 'campaign-id',
    mode: 'replay',
    qualifying: true,
    board: [[0, 0]],
    gridRevision: 2,
  });
  game.start();
  tick = 17000;
  game.recordAssistanceUse('hint');
  game.updateBoard([[2, 1]]);
  game.pause();
  const campaign = JSON.parse(storage.getItem(CAMPAIGN_ATTEMPT_KEY));
  scope = { owner: 'account_a', day: '2026-11-29', training: false, challengeId: 'daily-a' };
  assert.equal(game.restore({ mode: 'challenge', challengeId: 'daily-a' }), null);
  game.create({
    questId: 'daily-grid',
    mode: 'challenge',
    challengeId: 'daily-a',
    board: [[0, 0]],
    gridRevision: 2,
  });
  game.start();
  tick += 5000;
  game.updateBoard([[1, 2]]);
  game.pause();
  const official = game.snapshot();
  assert.equal(storage.getItem(CAMPAIGN_ATTEMPT_KEY), JSON.stringify(campaign));
  game = engine();
  assert.deepEqual(
    game.restore({ mode: 'challenge', challengeId: 'daily-a' }).board,
    official.board,
  );
  scope = { ...scope, training: true, challengeId: 'daily-a-training' };
  assert.equal(game.restore({ mode: 'challenge', challengeId: scope.challengeId }), null);
  game.create({
    questId: 'daily-grid',
    mode: 'challenge',
    challengeId: scope.challengeId,
    board: [[0, 0]],
    gridRevision: 2,
  });
  game.start();
  game.pause();
  game.clear();
  scope = { ...scope, training: false, challengeId: 'daily-a' };
  assert.equal(game.restore({ challengeId: 'daily-a' }).attemptId, official.attemptId);
  scope = { ...scope, owner: 'account_b' };
  assert.equal(game.restore({ challengeId: 'daily-a' }), null);
  scope = null;
  const restored = game.restore({ questId: 'campaign-id', mode: 'replay', gridRevision: 2 });
  for (const key of [
    'attemptId',
    'startedAt',
    'activeDuration',
    'qualifying',
    'assistanceUsed',
    'helpUses',
    'board',
    'runSegment',
  ])
    assert.deepEqual(restored[key], campaign[key], key);
  assert.equal(attemptOperationId(restored), attemptOperationId(campaign));
});
test('failed daily storage and a stale campaign callback cannot overwrite the campaign', () => {
  const storage = store();
  storage.setItem(CAMPAIGN_ATTEMPT_KEY, 'campaign');
  let scope = { owner: 'a', day: '2026-11-29', training: false, challengeId: 'daily-a' };
  const isolated = createDailyAttemptStorage(storage, () => scope);
  assert.throws(
    () => isolated.setItem(CAMPAIGN_ATTEMPT_KEY, JSON.stringify({ mode: 'campaign' })),
    /identity/,
  );
  const original = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === dailyAttemptKey(scope)) throw Error('quota');
    original(key, value);
  };
  assert.throws(
    () =>
      isolated.setItem(
        CAMPAIGN_ATTEMPT_KEY,
        JSON.stringify({ mode: 'challenge', challengeId: 'daily-a' }),
      ),
    /quota/,
  );
  assert.equal(storage.getItem(CAMPAIGN_ATTEMPT_KEY), 'campaign');
});
test('V1 delegates its original key unchanged; daily keys require a bound owner', () => {
  const storage = store(),
    isolated = createDailyAttemptStorage(storage, () => null);
  isolated.setItem(CAMPAIGN_ATTEMPT_KEY, 'legacy');
  assert.equal(storage.getItem(CAMPAIGN_ATTEMPT_KEY), 'legacy');
  assert.equal(isolated.key(), CAMPAIGN_ATTEMPT_KEY);
  assert.throws(() => dailyAttemptKey({ day: '2026-11-29' }), /scope/);
});
