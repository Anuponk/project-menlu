// #1410: lighter saves. No write when nothing changed (the server confirms it), only
// the changed entries otherwise; any doubt keeps the usual compare-and-swap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProfileDelta, buildProfilePatch, compareAndSwapCloudProfile } from '../src/persistence/cloud-profile.js';
import { jsonbDigest } from '../src/persistence/jsonb-digest.js';

const quests = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`q${i}`, { solved: true, runPerformance: { bestTime: i } }]));
const baseline = { xp: 1, shards: 0, solved: { 0: 1 }, badges: {}, stars: { a: 1 }, catalogueOrigin: 4, canonicalQuestState: quests };
const next = structuredClone(baseline);
next.xp = 2;
next.stars = { b: 1 };
next.canonicalQuestState.q7 = { solved: true, runPerformance: { bestTime: 3 } };
const user = { userId: 'u' };
function client(answers) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => {
      calls.push(name);
      assert.ok(answers[name], `unexpected call ${name}`);
      return typeof answers[name] === 'function' ? answers[name](args) : answers[name];
    },
  };
}
const missing = { error: { code: 'PGRST202' }, status: 404 };
const applied = { data: { version: 1, matched: true, applied: true } };

test('the patch holds only the changed entries and rebuilds the exact profile', async () => {
  const patch = buildProfilePatch(baseline, next);
  assert.deepEqual(patch.map((s) => `${s.op} ${s.path.join('.')}`).sort(), ['remove stars.a', 'set canonicalQuestState.q7', 'set stars.b', 'set xp']);
  assert.equal(await jsonbDigest(applyProfileDelta(baseline, patch)), await jsonbDigest(next));
  assert.equal(buildProfilePatch({ xp: 1 }, { xp: 2 }), null, 'a small profile keeps the usual write');
  const rewritten = structuredClone(baseline);
  for (const q of Object.values(rewritten.canonicalQuestState)) q.runPerformance.bestTime++;
  assert.equal(buildProfilePatch(baseline, rewritten), null, 'a broad change keeps the usual write');
});

test('an unchanged profile is confirmed by the server, never rewritten', async () => {
  const c = client({ lumen_profile_digest: { data: { version: 1, sha256: await jsonbDigest(baseline) } } });
  assert.deepEqual(await compareAndSwapCloudProfile(c, baseline, baseline, user), baseline);
  assert.deepEqual(c.calls, ['lumen_profile_digest']);
});

test('an unchanged profile over a newer server version is still a conflict', async () => {
  const c = client({
    lumen_profile_digest: { data: { version: 1, sha256: 'f'.repeat(64) } },
    lumen_cas_profile_digest: { data: { version: 1, matched: false, applied: false } },
    lumen_cas_profile: { data: false },
  });
  await assert.rejects(compareAndSwapCloudProfile(c, baseline, baseline, user), (e) => e.code === 'CLOUD_CAS_CONFLICT');
});

test('a failed confirmation never counts as saved', async () => {
  const down = { error: { message: 'TypeError: Failed to fetch' } };
  const c = client({ lumen_profile_digest: down });
  await assert.rejects(compareAndSwapCloudProfile(c, baseline, baseline, user), (e) => e.code === 'CLOUD_NETWORK');
  assert.deepEqual(c.calls, ['lumen_profile_digest'], 'no write behind a failed read');
});

// A baseline confirmed by an earlier save carries its digest; only then is a patch sent.
async function confirmedBaseline() {
  const c = client({ lumen_cas_profile_digest: applied });
  const older = structuredClone(baseline);
  older.xp = 0;
  const saved = await compareAndSwapCloudProfile(c, baseline, older, user);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return saved;
}

test('without a known digest, a change keeps the single-digest write', async () => {
  const c = client({ lumen_cas_profile_digest: applied });
  assert.deepEqual(await compareAndSwapCloudProfile(c, next, baseline, user), next);
  assert.deepEqual(c.calls, ['lumen_cas_profile_digest'], 'no second digest on the save path');
});

test('a change sends the patch and both digests, without the profile', async () => {
  const base = await confirmedBaseline();
  const c = client({
    lumen_cas_profile_patch: async (args) => {
      assert.deepEqual(Object.keys(args).sort(), ['p_expected_sha256', 'p_expected_user_id', 'p_next_sha256', 'p_patch']);
      assert.equal(args.p_expected_sha256, await jsonbDigest(baseline));
      assert.equal(args.p_next_sha256, await jsonbDigest(next));
      assert.ok(JSON.stringify(args).length < 1000, 'a few hundred bytes');
      return { data: { version: 1, matched: true, rebuilt: true, applied: true } };
    },
  });
  assert.deepEqual(await compareAndSwapCloudProfile(c, next, base, user), next);
  assert.deepEqual(c.calls, ['lumen_cas_profile_patch']);
});

test('a different server version goes to the full comparison', async () => {
  const c = client({ lumen_cas_profile_patch: { data: { version: 1, matched: false, rebuilt: false, applied: false } }, lumen_cas_profile: { data: false } });
  await assert.rejects(compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user), (e) => e.code === 'CLOUD_CAS_CONFLICT');
  assert.deepEqual(c.calls, ['lumen_cas_profile_patch', 'lumen_cas_profile']);
});

test('an unexpected rebuild, a refused patch or an older server keep the usual write', async () => {
  for (const answer of [{ data: { version: 1, matched: true, rebuilt: false, applied: false } }, { error: { message: 'invalid profile patch', code: '22023' } }, missing]) {
    const c = client({ lumen_cas_profile_patch: answer, lumen_cas_profile_digest: applied });
    assert.deepEqual(await compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user), next);
    assert.deepEqual(c.calls, ['lumen_cas_profile_patch', 'lumen_cas_profile_digest']);
    await compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user);
    assert.equal(c.calls.length, answer === missing ? 3 : 4, 'a missing endpoint is not probed again');
  }
});

test('server guards keep their diagnostic codes and are never retried as another write', async () => {
  const c = client({ lumen_cas_profile_patch: { error: { message: 'quest command required; preserve pending data' } } });
  await assert.rejects(compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user), (e) => e.code === 'QUEST_COMMAND_REQUIRED');
  assert.deepEqual(c.calls, ['lumen_cas_profile_patch']);
  const refused = client({ lumen_cas_profile_patch: { data: { version: 1, matched: true, rebuilt: true, applied: false } } });
  await assert.rejects(compareAndSwapCloudProfile(refused, next, await confirmedBaseline(), user), (e) => e.code === 'CLOUD_CAS_CONFLICT');
});

test('a confirmed profile keeps its digest for the next save', async () => {
  const third = structuredClone(next);
  third.xp = 3;
  const seen = [];
  const c = client({
    lumen_cas_profile_patch: async (args) => {
      seen.push(args.p_expected_sha256);
      return { data: { version: 1, matched: true, rebuilt: true, applied: true } };
    },
  });
  const saved = await compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user);
  assert.deepEqual(await compareAndSwapCloudProfile(c, third, saved, user), third);
  assert.deepEqual(seen, [await jsonbDigest(baseline), await jsonbDigest(next)], 'the second save expects exactly the confirmed profile');
});

test('a confirmed profile changed in place falls back to the full comparison', async () => {
  const c = client({
    lumen_cas_profile_patch: async (args) =>
      args.p_expected_sha256 === (await jsonbDigest(baseline))
        ? { data: { version: 1, matched: true, rebuilt: true, applied: true } }
        : { data: { version: 1, matched: false, rebuilt: false, applied: false } },
    lumen_cas_profile: { data: true },
  });
  const saved = await compareAndSwapCloudProfile(c, next, await confirmedBaseline(), user);
  saved.shards = 99;
  const later = structuredClone(saved);
  later.xp = 4;
  assert.deepEqual(await compareAndSwapCloudProfile(c, later, saved, user), later);
  assert.deepEqual(c.calls, ['lumen_cas_profile_patch', 'lumen_cas_profile_patch', 'lumen_cas_profile'], 'never a write on a stale digest');
});
