import assert from 'node:assert/strict';
import { createScreenJournal, screenFor, SCREENS } from '../src/analytics/screen-journal.js';

// #1078 · Screens opened: a counter per Paris day, screen and previous screen; one
// opening per arrival; signed-in accounts only; counted in memory, nothing stored while
// navigating; a failed batch is kept and resent with the same identifier; bounded; no
// retry loop.
assert.deepEqual(SCREENS, ['play', 'sky', 'constellation', 'challenges', 'rankings', 'social', 'account']);
assert.ok(!SCREENS.includes('shop'), 'the shop is measured by the commerce journal, not twice');

// Which screen the navigation shows.
const nav = (tab, navVisible = true) => ({ tab, navVisible });
assert.equal(screenFor(nav('play')), 'play');
assert.equal(screenFor(nav('sky')), 'sky');
assert.equal(screenFor(nav('sky'), { skyDetail: true }), 'constellation');
assert.equal(screenFor(nav('rankings'), { competitionMode: 'challenges' }), 'challenges');
assert.equal(screenFor(nav('rankings'), { competitionMode: 'rankings' }), 'rankings');
assert.equal(screenFor(nav('rankings')), 'rankings', 'another ranking surface is still a ranking');
assert.equal(screenFor(nav('social')), 'social');
assert.equal(screenFor(nav('play', false)), null, 'a victory or a tutorial over the game is no screen');
assert.equal(screenFor(nav('play', false), { accountOpen: true }), 'account');
assert.equal(screenFor(nav('unknown')), null);
assert.equal(screenFor(null), null);

function setup({ fail = () => false } = {}) {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
  const calls = [];
  const timers = [];
  let clock = Date.parse('2026-12-01T10:00:00Z');
  let id = 0;
  const make = () =>
    createScreenJournal({
      rpc: async (name, args) => {
        calls.push({ name, args: JSON.parse(JSON.stringify(args)) });
        const failure = fail(calls.length);
        if (failure) return { data: null, error: failure === true ? { code: 'network' } : failure };
        return { data: { accepted: args.p_views.length }, error: null };
      },
      storage,
      now: () => clock,
      randomId: () => 'batch-' + String(++id).padStart(6, '0'),
      setTimer: (fn, ms) => timers.push({ fn, ms }) && timers.length,
      clearTimer: (handle) => void (timers[handle - 1] = null),
    });
  return { store, storage, calls, timers, make, tick: (ms) => void (clock += ms), journal: make() };
}

// Guests are not measured; unknown screens are ignored.
{
  const { journal, calls, store } = setup();
  assert.equal(journal.view('sky'), false, 'no owner, nothing recorded');
  journal.use('owner-a');
  assert.equal(journal.view('shop'), false);
  assert.equal(journal.view(null), false);
  assert.deepEqual(journal.snapshot().pending, {});
  await journal.flush();
  assert.equal(calls.length, 0);
  assert.equal(store.size, 0);
}

// One opening per arrival, counted with the screen it came from.
{
  const { journal, calls, store, timers } = setup();
  journal.use('owner-a');
  assert.equal(journal.view('sky'), true);
  assert.equal(journal.view('sky'), false, 'the same screen rendered again is not a new opening');
  journal.view('constellation');
  journal.view(null); // a victory covers the game: not a screen, the chain is kept
  journal.view('sky');
  journal.view('constellation');
  journal.view('play');
  assert.deepEqual(journal.snapshot().pending, {
    '2026-12-01|sky|none': 1,
    '2026-12-01|constellation|sky': 2,
    '2026-12-01|sky|constellation': 1,
    '2026-12-01|play|constellation': 1,
  });
  assert.equal(store.size, 0, 'nothing is written to local storage while navigating');
  assert.equal(timers.filter(Boolean).length, 1, 'one pending send, re-armed by each opening');
  assert.equal(timers.filter(Boolean)[0].ms, 30000);
  assert.equal(calls.length, 0, 'nothing is sent while the player is navigating');
  const done = await journal.flush();
  assert.equal(done.sent, 4);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'lumen_track_screens');
  assert.equal(calls[0].args.p_batch_id, 'batch-000001');
  assert.deepEqual(calls[0].args.p_views[1], { day: '2026-12-01', screen: 'constellation', previous: 'sky', count: 2 });
  assert.deepEqual(Object.keys(calls[0].args.p_views[0]).sort(), ['count', 'day', 'previous', 'screen'], 'counters only: no time, no identifier');
  assert.equal(store.size, 0, 'a batch sent at once never touches local storage');
  await journal.flush();
  assert.equal(calls.length, 1, 'nothing to send, no call');
}

// The day is the Europe/Paris day, also across midnight.
{
  const { journal, tick } = setup();
  journal.use('owner-a');
  tick(12.5 * 3600 * 1000); // 22:30 UTC = 23:30 in Paris, still 1 December
  journal.view('sky');
  tick(3600 * 1000); // 23:30 UTC = 00:30 in Paris, 2 December
  journal.view('play');
  assert.deepEqual(Object.keys(journal.snapshot().pending), ['2026-12-01|sky|none', '2026-12-02|play|sky']);
}

// A failed send keeps the batch with the same identifier and does not loop.
{
  const { journal, calls, timers, make, store } = setup({ fail: (n) => n === 1 });
  journal.use('owner-a');
  journal.view('sky');
  const armed = timers.filter(Boolean).length;
  assert.equal((await journal.flush()).sent, 0);
  assert.equal(journal.snapshot().outbox.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(store.get('lumenScreenJournalV1:owner-a'))), ['outbox'], 'only the failed batch is kept locally');
  assert.equal(timers.filter(Boolean).length, armed, 'no retry is scheduled after a failure');
  // The page reloads: the sealed batch is still there, and is resent as it was.
  const again = make();
  again.use('owner-a');
  assert.equal(again.snapshot().outbox[0].id, 'batch-000001');
  assert.equal((await again.flush()).sent, 1);
  assert.equal(calls[1].args.p_batch_id, calls[0].args.p_batch_id, 'same identifier: the server counts it once');
  assert.deepEqual(calls[1].args.p_views, calls[0].args.p_views);
  assert.equal(again.snapshot().outbox.length, 0);
  assert.equal(store.size, 0, 'once sent, the local copy is removed');
}

// A batch refused as invalid is dropped, never resent.
{
  const { journal, calls } = setup({ fail: () => ({ code: '22023' }) });
  journal.use('owner-a');
  journal.view('social');
  await journal.flush();
  assert.equal(journal.snapshot().outbox.length, 0);
  await journal.flush();
  assert.equal(calls.length, 1);
}

// Accounts never share counters; changing account resets the chain and drops what was
// still in memory (never attributed to the next account).
{
  const { journal, calls, store } = setup({ fail: (n) => n === 2 });
  journal.use('owner-a');
  journal.view('sky');
  journal.use('owner-b');
  assert.deepEqual(journal.snapshot().pending, {});
  journal.view('sky');
  assert.deepEqual(Object.keys(journal.snapshot().pending), ['2026-12-01|sky|none'], 'no previous screen from another account');
  await journal.flush();
  assert.equal(calls.length, 1);
  journal.view('play');
  await journal.flush(); // fails: kept for owner-b only
  assert.deepEqual([...store.keys()], ['lumenScreenJournalV1:owner-b']);
  journal.use('owner-a');
  assert.deepEqual(journal.snapshot().outbox, [], 'the other account never sees that batch');
  await journal.flush();
  assert.equal(calls.length, 2);
  journal.use('owner-b');
  assert.equal(journal.snapshot().outbox.length, 1);
  assert.equal((await journal.flush()).sent, 1);
  assert.equal(store.size, 0);
  journal.use(null);
  assert.equal(journal.view('play'), false, 'signed out: nothing recorded');
}
// A corrupted or foreign local copy is ignored, never sent.
{
  const { store, make, calls } = setup();
  store.set('lumenScreenJournalV1:owner-a', '{"outbox":[{"id":7},{"views":"x"},null]}');
  const journal = make();
  journal.use('owner-a');
  assert.deepEqual(journal.snapshot().outbox, []);
  store.set('lumenScreenJournalV1:owner-c', '{broken');
  journal.use('owner-c');
  await journal.flush();
  assert.equal(calls.length, 0);
}

// Bounded: batches of 20 counters at most, five sealed batches at most.
{
  const { journal, calls, tick } = setup({ fail: () => true });
  journal.use('owner-a');
  const order = ['play', 'sky', 'constellation', 'challenges', 'rankings', 'social', 'account'];
  for (let day = 0; day < 40; day++) {
    for (const screen of order) journal.view(screen);
    tick(24 * 3600 * 1000);
    await journal.flush();
  }
  const { outbox, pending } = journal.snapshot();
  assert.ok(outbox.length <= 5, 'outbox bounded: ' + outbox.length);
  assert.ok(outbox.every((b) => b.views.length <= 20));
  assert.ok(Object.keys(pending).length <= 60);
  assert.ok(calls.every((c) => c.args.p_views.length <= 20));
}
console.log('screen-journal-tests passed');
