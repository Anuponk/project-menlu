// #1465: outages combined on two sessions of one account, with the game's real commands and
// durable queues against the REAL SQL of a disposable PostgreSQL (job `ledger-sql`).
// Every run is drawn from a fixed seed: request lost before or after the write, answer after
// the 30 s the browser waits (the request then lands late, in any order), expired session,
// server saturated, full storage, abrupt stop between the local record and the sending,
// return after several days, game updated with victories still queued.
//
// After each run, once the network is back:
//   nothing is waiting or blocked on either device; one receipt per victory and per hint; the
//   progress, the stardust, the purchases and the rankings are those of a witness account
//   which received the same commands once, in the same order, without any outage.
// Usage: PGPASSWORD=… node scripts/outage-matrix-tests.mjs [--runs n] [--seed n]
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openRealSql } from './fixtures/real-sql.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { createDurableCanonicalVictoryOutbox } from '../src/persistence/durable-canonical-outbox.js';
import { replayCanonicalVictoryOutbox } from '../src/persistence/canonical-outbox.js';
import { commitCanonicalVictoryViaLedger } from '../src/persistence/canonical-progress.js';
import { loadCommittedCanonicalAttempt } from '../src/persistence/canonical-command.js';
import { commitWalletCommand, submitWalletCommand, walletSpendIdentity } from '../src/persistence/wallet-command.js';
import { compareAndSwapCloudProfile, loadVerifiedProfile, sameCloudProfile } from '../src/persistence/cloud-profile.js';

const option = (name, value) => (process.argv.includes(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : value);
const RUNS = option('--runs', 40), SEED = option('--seed', 1465), STEPS = 26;
const { sql, quote, rpc, close } = await openRealSql('outage_matrix');
const known = new Map(JSON.parse(await sql('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;')));
const quests = canonicalQuestList().filter((q) => q.legacyIndex === null && known.has(q.id) && (q.gridRevision ?? 0) === known.get(q.id)).slice(0, 5);
assert.equal(quests.length, 5);
const DAY = 86400000, START = Date.parse('2026-12-20T10:00:00.000Z');

function generator(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)] };
}
const FAULTS = ['refused', 'lost', 'late', 'expired', 'saturated'];
const seen = Object.fromEntries([...FAULTS, 'storage full', 'abrupt stop', 'days later', 'update', 'stale save'].map((k) => [k, 0]));

async function account() {
  const id = randomUUID();
  await sql(`insert into auth.users(id,email_confirmed_at) values(${quote(id)},now());`);
  const profile = { solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, daily: { dates: {}, rewards: {} }, challenges: {},
    xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 30 };
  const made = await rpc(id, 'lumen_initialize_profile', { p_payload: profile, p_expected_user_id: id });
  assert(!made.error, JSON.stringify(made.error));
  await commitWalletCommand({ rpc: (n, a) => rpc(id, n, a) }, id, 'wallet-establish-v1', { kind: 'establish' });
  // A purchase: no outage may touch it.
  await sql(`insert into lumen.entitlements(user_id,entitlement,source) values(${quote(id)},'adventure-2','test');`);
  return id;
}

function createDevice(user, world, random) {
  const data = new Map();
  const storage = { full: false, get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null,
    setItem(k, v) { if (this.full) throw Object.assign(Error('full'), { name: 'QuotaExceededError' }); data.set(k, String(v)); }, removeItem: (k) => void data.delete(k) };
  const absent = async () => { throw Error('IndexedDB unavailable'); };
  // Only one durable store here (localStorage), the harder case; the game reads both.
  const fallback = { entries: async () => [], get: absent, put: absent, remove: absent };
  const device = { storage, base: null, sequence: 0, attempt: randomUUID(), timing: false };
  const queue = (namespace) => createDurableCanonicalVictoryOutbox(storage, { fallback, namespace, now: () => new Date(world.clock).toISOString() });
  device.client = { rpc: async (name, args) => {
    const fault = world.outage && random.chance(world.outage) ? random.pick(FAULTS) : null;
    if (!fault) return rpc(user, name, args);
    seen[fault]++;
    if (fault === 'expired') return { data: null, error: { code: 'PGRST303', message: 'JWT expired' }, status: 401 };
    if (fault === 'saturated') return { data: null, error: { code: '57014', message: 'statement timeout' }, status: 504 };
    if (fault === 'lost') await rpc(user, name, args);
    if (fault === 'late') world.late.push(() => rpc(user, name, args));
    throw new TypeError('Failed to fetch');
  } };
  // A page load: nothing survives but the storage.
  device.start = () => {
    device.victories = queue('Canonical');
    device.wallet = queue('Wallet');
  };
  // What hydration and the reconnection do: session renewed, receipts first, then commands.
  device.wake = async () => {
    await device.victories.resume(user, { kind: 'auth' });
    await replayCanonicalVictoryOutbox(device.victories, user,
      (questId, reward, options) => commitCanonicalVictoryViaLedger(device.client, questId, reward, { ...options, base: device.base }),
      { recoverCommitted: async (entry) => {
        const quest = quests.find((q) => q.id === entry.questId);
        const committed = await loadCommittedCanonicalAttempt(device.client, quest, entry.operationId, { userId: user });
        if (!committed) return null;
        await device.victories.archiveRecreatedCapture(user, entry, committed);
        return committed;
      } });
    for (const entry of await device.wallet.pending(user))
      try {
        await commitWalletCommand(device.client, user, entry.operationId, entry.reward.request);
        await device.wallet.acknowledge(user, 'wallet', entry.reward, entry.operationId);
      } catch {}
  };
  device.start();
  return device;
}

async function run(seed) {
  const random = generator(seed), user = await account();
  const world = { clock: START, late: [], outage: 0.45 }, trace = [], victories = [], spends = [];
  const devices = [createDevice(user, world, random), createDevice(user, world, random)];
  for (const d of devices) d.base = await loadVerifiedProfile({ rpc: (n, a) => rpc(user, n, a) }, { userId: user });
  const quietly = async (work) => { try { return await work(); } catch {} };
  for (let step = 0; step < STEPS; step++) {
    const which = random.chance(0.5) ? 0 : 1, device = devices[which], action = random.next();
    world.clock += 60000;
    if (action < 0.38) {
      const quest = random.pick(quests), hintUsed = random.chance(0.3), at = new Date(world.clock).toISOString();
      const facts = { seconds: 20 + Math.floor(random.next() * 200), assistanceUsed: hintUsed, mistakeCommitted: random.chance(0.3), qualifying: random.chance(0.9),
        hintUsed, challengeFailed: false, qualifiedDay: at.slice(0, 10), qualifiedAt: at,
        ...(device.timing ? { timing: { version: 1, gridRevision: quest.gridRevision ?? 0, helpUses: { hint: hintUsed ? 1 : 0, verify: 0, guided: 0 } } } : {}) };
      const operationId = randomUUID(), reward = { facts };
      if (random.chance(0.1)) {
        // Full storage: the queue must refuse, never pretend; the player frees space and retries.
        seen['storage full']++;
        device.storage.full = true;
        await assert.rejects(device.victories.enqueue(user, quest.id, reward, { operationId }), /durably recorded/);
        device.storage.full = false;
        assert.equal((await device.victories.pending(user)).some((e) => e.operationId === operationId), false);
      }
      await device.victories.enqueue(user, quest.id, reward, { operationId });
      victories.push({ operationId, questId: quest.id });
      trace.push(`${step} device ${which} wins ${quest.id}`);
      if (random.chance(0.25)) { seen['abrupt stop']++; device.start(); } else await quietly(device.wake);
    } else if (action < 0.56) {
      const spend = walletSpendIdentity('hint', { attemptId: device.attempt }, ++device.sequence);
      spends.push(spend.operationId);
      trace.push(`${step} device ${which} uses a hint`);
      await quietly(() => submitWalletCommand(device.wallet, device.client, user, spend.operationId, spend.request));
    } else if (action < 0.68) {
      trace.push(`${step} device ${which} restarts`);
      device.start();
      await quietly(device.wake);
    } else if (action < 0.76) {
      const days = 1 + Math.floor(random.next() * 9);
      seen['days later']++;
      world.clock += days * DAY;
      trace.push(`${step} ${days} days later`);
    } else if (action < 0.82) {
      // The new version adds the official timing to the facts; the queue keeps the former ones.
      seen.update++;
      device.timing = true;
      device.start();
      trace.push(`${step} device ${which} updated`);
    } else if (action < 0.9) {
      // A device writes from the profile it knew: accepted if still current, refused otherwise.
      const cloud = (await rpc(user, 'lumen_restore_profile', { p_expected_user_id: user })).data;
      const stale = !sameCloudProfile(cloud, device.base);
      if (stale) seen['stale save']++;
      const outage = world.outage;
      world.outage = 0;
      let refused = false;
      try { await compareAndSwapCloudProfile(device.client, { ...device.base, autonomySeen: 1 }, device.base, { userId: user }); } catch { refused = true; }
      world.outage = outage;
      assert.equal(refused, stale, 'a stale save is refused, a current one accepted');
      device.base = await loadVerifiedProfile({ rpc: (n, a) => rpc(user, n, a) }, { userId: user });
      trace.push(`${step} device ${which} saves${stale ? ' (stale)' : ''}`);
    } else if (world.late.length) {
      // Late requests land in any order, last sent first half of the time.
      const landing = random.chance(0.5) ? world.late.pop() : world.late.shift();
      await landing();
      trace.push(`${step} a late request lands`);
    }
  }
  // The network is back: at most three starts per device empty the queues.
  world.outage = 0;
  for (let i = 0; i < 3; i++) for (const d of i % 2 ? devices : [...devices].reverse()) { d.start(); await d.wake(); }
  const settled = await snapshot(user);
  // Requests still wandering land afterwards: they change nothing.
  while (world.late.length) await world.late.pop()();
  try {
    for (const [i, d] of devices.entries())
      for (const queue of [d.victories, d.wallet]) {
        const state = await queue.inspect(user);
        assert.deepEqual([state.pending.length, state.paused.length, state.issues.length], [0, 0, 0], `device ${i} ${queue.domain} still blocked: ${JSON.stringify(state).slice(0, 400)}`);
      }
    assert.deepEqual(await snapshot(user), settled, 'a late request changed a settled account');
    await compare(user, settled, victories, spends);
  } catch (error) {
    error.message = `seed ${seed}: ${error.message}\n   ${trace.join('\n   ')}`;
    throw error;
  }
  await sql(`delete from auth.users where id=${quote(user)};`);
}

// Everything that counts, without the instants of recording.
async function snapshot(user) {
  const [profile, tables] = [(await rpc(user, 'lumen_restore_profile', { p_expected_user_id: user })).data, JSON.parse(await sql(`select jsonb_build_object(
 'scores',(select coalesce(jsonb_agg(jsonb_build_array(quest_id,grid_revision,seconds,penalty,score) order by quest_id),'[]') from lumen_commands.ranking_scores where user_id=${quote(user)}),
 'purchases',(select coalesce(jsonb_agg(entitlement order by entitlement),'[]') from lumen.entitlements where user_id=${quote(user)}),
 'victories',(select count(*) from lumen_commands.canonical_receipts where user_id=${quote(user)}),
 'hints',(select count(*) from lumen_commands.wallet_receipts where user_id=${quote(user)} and request->>'kind'='hint'));`))];
  return { profile, tables };
}
async function compare(user, { profile, tables }, victories, spends) {
  assert.equal(tables.victories, victories.length, 'one receipt per victory');
  assert.equal(tables.hints, spends.length, 'one debit per hint');
  for (const v of victories) assert(profile.canonicalQuestState?.[v.questId]?.solved, v.questId + ' lost');
  assert.deepEqual(tables.purchases, ['adventure-2'], 'the purchase is intact');
  // The witness: the same commands, once, in the order the server recorded them.
  const receipts = JSON.parse(await sql(`select coalesce(jsonb_agg(r order by at),'[]') from (
 select recorded_at at,jsonb_build_object('id',operation_id,'request',request) r from lumen_commands.canonical_receipts where user_id=${quote(user)}
 union all select recorded_at,jsonb_build_object('id',operation_id,'request',request,'wallet',true) from lumen_commands.wallet_receipts where user_id=${quote(user)} and request->>'kind'='hint') x;`));
  const witness = await account();
  for (const { id, request, wallet } of receipts) {
    const done = wallet ? await rpc(witness, 'lumen_commit_wallet_command', { p_operation_id: id, p_expected_user_id: witness, p_request: request })
      : await rpc(witness, 'lumen_commit_quest_command', { p_operation_id: id, p_expected_user_id: witness, p_quest_id: request.questId, p_facts: request.facts });
    assert(!done.error, 'witness: ' + JSON.stringify(done.error));
  }
  const expected = await snapshot(witness);
  assert.deepEqual(tables, expected.tables, 'rankings and receipts of the witness');
  const { autonomySeen: ignored, ...played } = profile;
  assert.deepEqual(played, expected.profile, 'profile of the witness');
  await sql(`delete from auth.users where id=${quote(witness)};`);
}

const failures = [];
for (let i = 0; i < RUNS; i++) try { await run(SEED + i); } catch (error) { failures.push(error.message); }
await close();
if (failures.length) {
  console.error(`${failures.length} of ${RUNS} runs broke a promise:\n- ` + failures.slice(0, 3).join('\n- '));
  process.exit(1);
}
if (RUNS >= 40) for (const [name, count] of Object.entries(seen)) assert(count > 0, 'never drawn: ' + name);
console.log(`outage matrix: ${RUNS} runs of ${STEPS} steps on two devices, nothing lost, doubled or blocked · ` + Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(', '));
