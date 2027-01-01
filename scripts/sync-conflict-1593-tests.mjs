// #1593 · One lost reply must not keep a whole session from saving and sending its wins.
// The real functions of the game screen run against a small server that can lose its reply.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { gameScreenSource } from './game-screen-source.mjs';
import { functionSource } from './source-tools.mjs';
import { sameCloudProfile } from '../src/persistence/cloud-profile.js';
import { createUnconfirmedWrites } from '../src/persistence/unconfirmed-writes.js';
import { ATTEMPT_STATES } from '../src/game/attempt-engine.js';

const source = gameScreenSource();
const clone = (value) => structuredClone(value);
const fail = (code) => Object.assign(Error(code), { code });

function session() {
  const server = { profile: { xp: 0 }, writes: 0, applied: 0, loseReply: false, offline: false };
  const events = [];
  const ctx = {
    console: { warn() {}, error() {} }, JSON, structuredClone,
    qaActive: false, lumenUser: { id: 'a' }, lumenSupabase: {}, authSessionPending: false,
    cloudProfileReady: true, cloudProfileBusy: false, cloudProfileDirty: false, cloudProfileInFlight: null,
    cloudProfileFailure: null, cloudProfileTimer: null, legacyCommandInFlight: false, outboxRetryWanted: false,
    lumenProgress: { xp: 0 }, cloudProfileBaseline: { xp: 0 }, unconfirmedWrites: createUnconfirmedWrites(),
    checkpoints: [], maintained: 0, sameCloudProfile,
    recordCloudDiagnostic: (event) => events.push(event),
    preserveUnsyncedCloudProgress: (reason) => ctx.checkpoints.push({ reason, progress: clone(ctx.lumenProgress) }),
    verifyLegacyProgressMirror: async () => ({ ok: true }),
    scheduleCloudProfile() {}, syncMobileAuthUI() {}, maintainBackupsSoon() { ctx.maintained++; },
    canonicalRecovery: { schedule() {} },
    compareAndSwapCloudProfile: async (client, next, expected) => {
      server.writes++;
      if (server.offline) throw fail('CLOUD_NETWORK');
      if (!sameCloudProfile(server.profile, expected)) throw fail('CLOUD_CAS_CONFLICT');
      server.profile = clone(next);
      server.applied++;
      if (server.loseReply) { server.offline = true; throw fail('CLOUD_NETWORK'); }
      return clone(next);
    },
    loadVerifiedProfile: async () => {
      if (server.offline) throw fail('CLOUD_NETWORK');
      return clone(server.profile);
    },
  };
  ctx.confirmVerifiedProfile = ctx.loadVerifiedProfile;
  vm.createContext(ctx);
  vm.runInContext(functionSource(source, 'flushCloudProfile'), ctx);
  return { ctx, server, events };
}
async function loseOneReply(s) {
  s.ctx.lumenProgress.xp = 10;
  s.server.loseReply = true;
  assert.equal(await s.ctx.flushCloudProfile(), false);
  assert.equal(s.server.profile.xp, 10, 'the server did apply it');
  Object.assign(s.server, { loseReply: false, offline: false });
}

test('after a lost reply the next save goes through, in the same session', async () => {
  const s = session();
  await loseOneReply(s);
  s.ctx.lumenProgress.xp = 20;
  assert.equal(await s.ctx.flushCloudProfile(), true);
  assert.equal(s.server.profile.xp, 20);
  assert.equal(s.ctx.cloudProfileFailure, null);
  assert(s.events.includes('flush_rebased') && !s.events.includes('flush_conflict'));
  s.ctx.lumenProgress.xp = 30;
  assert.equal(await s.ctx.flushCloudProfile(), true);
});

test('two replies lost in a row are recovered as well', async () => {
  const s = session();
  await loseOneReply(s);
  s.ctx.lumenProgress.xp = 20;
  s.server.loseReply = true;
  assert.equal(await s.ctx.flushCloudProfile(), false);
  Object.assign(s.server, { loseReply: false, offline: false });
  s.ctx.lumenProgress.xp = 30;
  assert.equal(await s.ctx.flushCloudProfile(), true);
  assert.equal(s.server.profile.xp, 30);
});

test('progress written by another device is never overwritten', async () => {
  const s = session();
  await loseOneReply(s);
  s.server.profile = { xp: 500 };
  s.ctx.lumenProgress.xp = 20;
  assert.equal(await s.ctx.flushCloudProfile(), false);
  assert.equal(s.server.profile.xp, 500);
  assert.equal(s.ctx.cloudProfileFailure.reason, 'conflict');
  assert.equal(s.ctx.checkpoints.at(-1).progress.xp, 20, 'the local copy is kept');
  assert(s.ctx.maintained > 0, 'the checkpoints are archived during the session');
});

test('a write proven long ago never justifies overwriting a restored profile', async () => {
  const s = session();
  await loseOneReply(s);
  s.ctx.lumenProgress.xp = 20;
  await s.ctx.flushCloudProfile();
  s.server.profile = { xp: 10 };
  s.ctx.lumenProgress.xp = 30;
  assert.equal(await s.ctx.flushCloudProfile(), false);
  assert.equal(s.server.profile.xp, 10);
});

test('the sent profiles belong to one account', () => {
  const writes = createUnconfirmedWrites();
  writes.add('a', { xp: 1 });
  assert(writes.includes('a', { xp: 1 }) && !writes.includes('b', { xp: 1 }) && !writes.includes('a', null));
  writes.add('b', { xp: 2 });
  assert(!writes.includes('a', { xp: 1 }) && !writes.includes('b', { xp: 1 }));
});

test('a refused save no longer holds a win back; a network failure still does', () => {
  const canonical = functionSource(source, 'celebrateCanonicalSuccess');
  const line = canonical.split('\n').find((x) => x.includes('cloudProfileDirty&&!(await confirmCloudReward'));
  const held = async (reason) => {
    const ctx = { cloudProfileDirty: true, cloudProfileFailure: { reason }, confirmCloudReward: async () => false };
    vm.createContext(ctx);
    return vm.runInContext('(async()=>{' + line + '})().then(()=>false,()=>true)', ctx);
  };
  return Promise.all([held('conflict'), held('network')]).then((r) => assert.deepEqual(r, [false, true]));
});

function replaySession({ state = ATTEMPT_STATES.COMPLETED, ...over } = {}) {
  const pending = [{ questId: 'q1', operationId: 'o1' }, { questId: 'q2', operationId: 'o2' }];
  const ctx = {
    ATTEMPT_STATES, structuredClone, attemptEngine: { snapshot: () => ({ state }) },
    legacyVictoryBusy: false, qaActive: false, lumenUser: { id: 'a' }, lumenSupabase: {}, authSessionPending: false,
    cloudProfileReady: true, cloudProfileBusy: false, cloudProfileDirty: false, cloudProfileTimer: null, cloudProfileFailure: null,
    canonicalActiveQuest: { id: 'q3' }, pendingVictoryView: null, canonicalVictoryInFlight: null, canonicalOutboxRetryInFlight: false,
    document: { visibilityState: 'visible' }, navigator: { onLine: true }, sessionStorage: { getItem: () => null },
    location: { reload() { ctx.reloads++; } }, reloads: 0, saves: 0, sent: [],
    lumenProgress: { solved: [] }, cloudProfileBaseline: { solved: [] },
    cloneConfirmedProfile: structuredClone, refreshJourney() {}, updateAuthUI() {}, recordCloudDiagnostic() {},
    saveLumenProgress() { assert.equal(ctx.cloudProfileReady, false, 'the cache only, no new cloud write'); ctx.saves++; },
    canonicalVictoryOutbox: { pending: async () => pending }, recoverQueuedCanonicalReceipt: async () => null,
    commitCanonicalVictory: async () => {},
    replayCanonicalVictoryOutbox: async (box, user, commit, { sessionValid }) => {
      const done = [];
      for (const entry of await box.pending(user)) {
        if (!sessionValid()) break;
        ctx.sent.push(entry.questId);
        ctx.onSent?.();
        done.push({ profile: { solved: [...ctx.sent] } });
      }
      return done;
    },
    ...over,
  };
  vm.createContext(ctx);
  for (const name of ['confirmedQuestSettled', 'nothingUnsaved', 'canReplayCanonicalOutbox', 'adoptVerifiedProfile', 'retryPendingCanonicalOutboxOnReconnect'])
    vm.runInContext(functionSource(source, name), ctx);
  return ctx;
}

test('the waiting wins leave on a confirmed result screen, without a reload', async () => {
  const ctx = replaySession();
  await ctx.retryPendingCanonicalOutboxOnReconnect();
  assert.deepEqual(ctx.sent, ['q1', 'q2']);
  assert.equal(ctx.reloads, 0);
  assert.deepEqual([...ctx.lumenProgress.solved], ['q1', 'q2'], 'the verified profile is installed');
  assert.deepEqual(ctx.cloudProfileBaseline, ctx.lumenProgress);
  assert.equal(ctx.cloudProfileReady, true);
  assert.equal(ctx.saves, 1);
});

test('they wait during play, with a save pending, or with a refused one', async () => {
  for (const over of [
    { state: ATTEMPT_STATES.RUNNING }, { state: ATTEMPT_STATES.PAUSED }, { state: ATTEMPT_STATES.READY },
    { pendingVictoryView: {} }, { canonicalVictoryInFlight: {} }, { cloudProfileTimer: 1 }, { cloudProfileDirty: true },
    { cloudProfileFailure: { reason: 'conflict' } }, { navigator: { onLine: false } },
  ]) {
    const ctx = replaySession(over);
    await ctx.retryPendingCanonicalOutboxOnReconnect();
    assert.deepEqual(ctx.sent, [], JSON.stringify(over));
  }
});

test('a newer confirmed profile is never replaced by the one of the replay', async () => {
  const ctx = replaySession();
  ctx.onSent = () => { ctx.cloudProfileBaseline = { solved: ['newer'] }; ctx.lumenProgress = { solved: ['newer'] }; };
  await ctx.retryPendingCanonicalOutboxOnReconnect();
  assert.deepEqual(ctx.lumenProgress.solved, ['newer']);
});

test('a save scheduled during the replay stops it and keeps the local progress', async () => {
  const ctx = replaySession();
  ctx.onSent = () => { ctx.cloudProfileTimer = 1; };
  await ctx.retryPendingCanonicalOutboxOnReconnect();
  assert.deepEqual(ctx.sent, ['q1']);
  assert.deepEqual(ctx.lumenProgress.solved, []);
});
