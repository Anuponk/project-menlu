// #1461, #1463: bounded secondary reads, saves never held, and the four states of the service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { BUSY_CODE, createServiceLoad, ESSENTIAL_CALLS, governServiceCalls, PLACES, REST_MAX_MS, SECONDARY_CALLS, serviceRefused, SLOW_MS, WAIT_MS } from '../src/persistence/service-load.js';
import { PAUSED_CALLS } from '../src/persistence/module-pauses.js';
import { createCloudRetryScheduler } from '../src/persistence/cloud-retry-scheduler.js';

// A deterministic clock: every wait of the test and of the module goes through it.
function createClock() {
  let time = 0, id = 0;
  const timers = new Map();
  const setTimer = (run, ms) => (timers.set(++id, { at: time + ms, run }), id);
  const clearTimer = (key) => void timers.delete(key);
  const settle = async () => { for (let n = 0; n < 25; n++) await Promise.resolve(); };
  return {
    now: () => time, setTimer, clearTimer, settle,
    sleep: (ms) => new Promise((resolve) => setTimer(resolve, ms)),
    async advance(ms) {
      const end = time + ms;
      await settle();
      for (;;) {
        const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        timers.delete(next[0]);
        time = next[1].at;
        next[1].run();
        await settle();
      }
      time = end;
    },
  };
}
const fine = { data: 1, error: null, status: 200 };
const refusal = { data: null, error: { code: '57014' }, status: 500 };
const load = (clock, more = {}) => createServiceLoad({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, random: () => 1, online: () => true, ...more });

test('a refusal of the service is not a refusal of the player', () => {
  for (const [error, status] of [[{ code: '57014' }, 500], [{ code: 'PGRST003' }, 504], [{}, 429], [{}, 503], [{ message: 'TypeError: Failed to fetch' }, 0]]) assert.equal(serviceRefused({ error, status }), true);
  for (const [error, status] of [[null, 200], [{ code: '42501' }, 403], [{ code: 'P0001', message: 'reward_conflict' }, 400], [{ code: 'PGRST202' }, 404]]) assert.equal(serviceRefused({ error, status }), false);
});

test('secondary reads share four places; a save never waits behind them', async () => {
  const clock = createClock(), service = load(clock);
  let now = 0, peak = 0;
  const read = async () => { peak = Math.max(peak, ++now); await clock.sleep(400); now--; return fine; };
  const reads = Array.from({ length: 12 }, (_, i) => service.secondary('r' + i, read));
  let savedAt = null;
  service.essential(async () => fine).then(() => (savedAt = clock.now()));
  await clock.advance(1);
  assert.equal(savedAt, 0);
  const [first, second] = [service.essential(() => clock.sleep(2000).then(() => fine)), service.secondary('late', async () => fine)];
  await clock.advance(1700);
  assert.ok(service.snapshot().active <= 1, 'one read at a time during a save');
  await clock.advance(5000);
  await Promise.all([first, second]);
  assert.ok((await Promise.all(reads)).every((r) => r.data === 1));
  assert.equal(peak, PLACES.normal);
});

test('three refusals: reads rest, saves still leave, then one read at a time before normal', async () => {
  const clock = createClock(), states = [], service = load(clock, { onState: (s) => states.push(s) });
  let sent = 0;
  for (let n = 0; n < 3; n++) await service.essential(async () => refusal);
  assert.equal(service.state(), 'down');
  const held = await service.secondary('a', async () => (sent++, fine));
  assert.deepEqual([held.error.code, held.status, sent], [BUSY_CODE, 503, 0]);
  let saves = 0;
  await service.essential(async () => (saves++, refusal));
  assert.equal(saves, 1, 'a save is always tried');
  await clock.advance(5000);
  const slowReads = [1, 2, 3].map((n) => service.secondary('b' + n, async () => (sent++, await clock.sleep(100), fine)));
  await clock.settle();
  assert.deepEqual([service.state(), sent], ['recovering', 1], 'one read first');
  await clock.advance(1000);
  await Promise.all(slowReads);
  assert.equal(service.state(), 'normal');
  assert.deepEqual(states, ['down', 'recovering', 'normal']);
});

test('a longer outage rests longer, with a bound and a random part', async () => {
  const clock = createClock(), service = load(clock), attempts = [];
  for (let n = 0; n < 3; n++) await service.essential(async () => refusal);
  for (let n = 0; n < 1200; n++) { await service.secondary('x', async () => (attempts.push(clock.now()), refusal)); await clock.advance(500); }
  const gaps = attempts.slice(1).map((at, i) => at - attempts[i]);
  assert.ok(gaps.every((gap, i) => i === 0 || gap >= gaps[i - 1]), gaps.join());
  assert.ok(Math.max(...gaps) <= REST_MAX_MS + 500 && attempts.length < 20, attempts.length + ' reads in ten minutes');
  const rest = async (random) => {
    const c = createClock(), s = load(c, { random: () => random });
    for (let n = 0; n < 3; n++) await s.essential(async () => refusal);
    let ms = 0, sent = false;
    while (!sent) { await s.secondary('y', async () => ((sent = true), fine)); if (!sent) { await c.advance(100); ms += 100; } }
    return ms;
  };
  assert.notEqual(await rest(0), await rest(1), 'two phones do not come back together');
});

test('a slow service leaves one place to reads, then gives them back', async () => {
  const clock = createClock(), service = load(clock);
  const timed = (ms) => { const done = service.essential(async () => (await clock.sleep(ms), fine)); return clock.advance(ms).then(() => done); };
  for (let n = 0; n < 5; n++) await timed(SLOW_MS + 500);
  assert.equal(service.state(), 'slow');
  const never = [1, 2].map((n) => service.secondary('s' + n, () => clock.sleep(WAIT_MS * 3).then(() => fine)));
  await clock.settle();
  assert.deepEqual([service.snapshot().active, service.snapshot().waiting], [1, 1]);
  await clock.advance(WAIT_MS);
  assert.equal((await never[1]).error.code, BUSY_CODE, 'a wait has an end');
  for (let n = 0; n < 5; n++) await timed(200);
  assert.equal(service.state(), 'normal');
});

test('without network nothing is judged, and the answer of the call is the answer given', async () => {
  const clock = createClock();
  let connected = false;
  const service = load(clock, { online: () => connected });
  for (let n = 0; n < 9; n++) assert.equal(await service.secondary('o' + n, async () => refusal), refusal);
  assert.equal(service.state(), 'normal');
  connected = true;
  await assert.rejects(service.essential(async () => { throw Error('boom'); }), /boom/);
  assert.equal(service.snapshot().active, 0);
});

test('one identical read leaves once; two accounts never share an answer', async () => {
  const clock = createClock(), service = load(clock), sent = [];
  let owner = 'A';
  const client = governServiceCalls({ rpc: async (name, args) => (sent.push(owner + name), { data: { of: owner, args }, error: null, status: 200 }) }, service, { owner: () => owner });
  const twice = [client.rpc('lumen_friend_list', { p: 1 }), client.rpc('lumen_friend_list', { p: 1 })];
  owner = 'B';
  const other = await client.rpc('lumen_friend_list', { p: 1 });
  const [a, b] = await Promise.all(twice);
  assert.equal(sent.length, 2);
  assert.deepEqual([a.data.of, b.data.of, other.data.of], ['A', 'A', 'B']);
  assert.notEqual(a, b, 'each caller owns its answer');
  // Any other call keeps the object of the client, untouched.
  const builder = { abortSignal: () => builder };
  assert.equal(governServiceCalls({ rpc: () => builder }, service).rpc('lumen_can_use_play_review'), builder);
});

test('nothing that saves, pays, starts or removes is a secondary read', () => {
  assert.deepEqual(SECONDARY_CALLS.filter((name) => ESSENTIAL_CALLS.includes(name)), []);
  assert.deepEqual(SECONDARY_CALLS.filter((name) => /_(commit|cas|begin|finish|create|send|request|respond|remove|leave|delete|claim|merge|record|set|prepare|join|invite)(_|$)/.test(name)), []);
  assert.ok(!SECONDARY_CALLS.includes('lumen_daily_today'));
  const sources = fs.readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js') && !/module-pauses|service-load/.test(f)).map((f) => fs.readFileSync('src/' + f, 'utf8')).join('\n');
  for (const name of [...SECONDARY_CALLS, ...ESSENTIAL_CALLS]) assert.ok(new RegExp('[\'"`]' + name + '[\'"`]').test(sources), name);
  assert.ok(Object.values(PAUSED_CALLS).flat().length > 0);
});

// #1463: the same evening, with and without the bound. The service answers few requests at a
// time and refuses the rest, as the free plan does; a heavy profile costs ten times more.
async function evening({ bounded, heavy, fault }) {
  const clock = createClock(), stats = { requests: 0, refused: 0, peak: 0, saveMs: [], lost: 0, saveCalls: 0, shown: 0 };
  // The processor is shared: each step of 10 ms is divided between the requests being served.
  const jobs = new Set();
  const tick = () => {
    for (const job of [...jobs]) if ((job.left -= 10 / jobs.size) <= 0 && jobs.delete(job)) job.done();
    if (clock.now() < 9 * 60000) clock.setTimer(tick, 10);
  };
  clock.setTimer(tick, 10);
  const server = async (cost, isSave) => {
    stats.requests++;
    if (isSave) stats.saveCalls++;
    const down = fault && clock.now() >= 60000 && clock.now() < 120000;
    if (down || jobs.size >= 6) { stats.refused++; await clock.sleep(50); return fault === 429 ? { error: {}, status: 429 } : refusal; }
    await new Promise((done) => {
      jobs.add({ left: cost, done });
      stats.peak = Math.max(stats.peak, jobs.size);
    });
    if (!isSave) stats.shown++;
    return fine;
  };
  for (let player = 0; player < 3; player++) {
    const service = bounded ? load(clock, { random: () => (player + 1) / 4 }) : { essential: (c) => c(), secondary: (_, c) => c() };
    (async () => {
      await clock.sleep(player * 300);
      for (let round = 0; round < 12; round++) {
        // Mon ciel, Défis and the bell open together, as after a victory.
        for (let n = 0; n < 8; n++) void service.secondary(round + ':' + n, () => server(150, false));
        const asked = clock.now();
        let saved = false;
        const retry = createCloudRetryScheduler({ setTimer: clock.setTimer, clearTimer: clock.clearTimer, random: () => (player + 1) / 4,
          run: async () => { if (saved) return false; const r = await service.essential(() => server(heavy ? 900 : 90, true)); if (r.error) return true; saved = true; stats.saveMs.push(clock.now() - asked); return false; } });
        void retry.wake();
        await clock.sleep(15000);
      }
    })();
  }
  await clock.advance(10 * 60000);
  stats.lost = 36 - stats.saveMs.length;
  const sorted = [...stats.saveMs].sort((a, b) => a - b);
  Object.assign(stats, { median: sorted[18], p95: sorted[34] });
  return stats;
}
// Delays are printed, not asserted: more reads succeed, so the service also works more.
test('simulation: fewer refusals, fewer attempts per save, none lost', async () => {
  const table = [];
  for (const heavy of [false, true]) for (const fault of [null, 429, 500]) {
    const before = await evening({ bounded: false, heavy, fault }), after = await evening({ bounded: true, heavy, fault });
    table.push({ profil: heavy ? 'lourd' : 'léger', panne: fault ?? 'aucune', 'requêtes': before.requests + ' → ' + after.requests, 'refus': before.refused + ' → ' + after.refused,
      'essais par sauvegarde': (before.saveCalls / 36).toFixed(2) + ' → ' + (after.saveCalls / 36).toFixed(2), 'sauvegarde médiane (ms)': before.median + ' → ' + after.median,
      'sauvegarde p95 (ms)': before.p95 + ' → ' + after.p95, 'lectures affichées / 288': before.shown + ' → ' + after.shown });
    assert.deepEqual([before.lost, after.lost], [0, 0], 'no save is lost');
    assert.ok(after.refused < before.refused, JSON.stringify(table.at(-1)));
    assert.ok(after.saveCalls <= before.saveCalls && after.shown >= before.shown, JSON.stringify(table.at(-1)));
  }
  if (process.env.LUMEN_SHOW) console.table(table);
});
