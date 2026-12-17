// #1323 · One idempotent check for the daily pop-ups: start-up, return to the foreground,
// Paris day change, closed window. No duplicate read, no loop, the recap before the closure.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDailyPopups,
  createRetryDelays,
  withTimeout,
  watchDialogs,
  POPUP_RETRY_MS,
  POPUP_REST_MS,
} from '../src/ui/daily-popups.js';

function harness({ fresh = true, ready = true } = {}) {
  const log = [];
  const h = { log, fresh, ready, outcome: 'done', timers: [], now: 0, gate: null };
  h.popups = createDailyPopups({
    fresh: () => h.fresh,
    ready: () => h.ready,
    refresh: ({ force }) => {
      log.push('refresh:' + force);
      return h.onRefresh?.();
    },
    morning: {
      sync: () => log.push('scope'),
      wake: async () => {
        log.push('morning');
        if (h.gate) await h.gate;
        return h.outcome;
      },
    },
    recaps: { sync: () => log.push('sync'), wake: async () => log.push('closure') },
    setTimer: (fn, ms) => h.timers.push({ fn, ms }) && h.timers.at(-1),
    clearTimer: (id) => (id.cleared = true),
    now: () => h.now,
  });
  return h;
}

test('the recap is settled before the closure is even asked for', async () => {
  const h = harness();
  await h.popups.check();
  assert.deepEqual(h.log, ['sync', 'scope', 'morning', 'closure']);
  for (const outcome of ['open', 'wait', 'retry']) {
    const held = harness();
    held.outcome = outcome;
    await held.popups.check();
    assert.deepEqual(held.log, ['sync', 'scope', 'morning'], outcome);
  }
});

test('a day gone by is refreshed first; nothing is decided on yesterday’s data', async () => {
  const h = harness({ fresh: false });
  h.onRefresh = () => {
    h.fresh = true;
    return h.popups.decide();
  };
  await h.popups.check();
  assert.deepEqual(h.log, ['refresh:false', 'sync', 'scope', 'morning', 'closure']);
  // The refresh brought nothing newer (device clock ahead): no loop, no pop-up.
  const stuck = harness({ fresh: false });
  stuck.onRefresh = () => stuck.popups.decide();
  await stuck.popups.check();
  assert.deepEqual(stuck.log, ['refresh:false', 'sync', 'scope']);
  // Mon ciel is not free: no request at all.
  const busy = harness({ fresh: false, ready: false });
  await busy.popups.check();
  assert.deepEqual(busy.log, ['sync', 'scope']);
});

test('simultaneous events share one run, then one check of what changed', async () => {
  const h = harness();
  let release;
  h.gate = new Promise((resolve) => (release = resolve));
  const runs = [h.popups.check(), h.popups.check(), h.popups.check(), h.popups.check()];
  assert.equal(
    h.log.filter((entry) => entry === 'scope').length,
    4,
    'an account change never waits',
  );
  release();
  await Promise.all(runs);
  assert.equal(h.log.filter((entry) => entry === 'morning').length, 2);
});

test('failed reads: short bounded retries, other events wait, a return tries at once', async () => {
  const h = harness();
  h.outcome = 'retry';
  await h.popups.check();
  for (const ms of POPUP_RETRY_MS) {
    const timer = h.timers.at(-1);
    assert.equal(timer.ms, ms);
    await h.popups.check();
    await h.popups.check();
    h.now += ms;
    timer.fn();
    await h.popups.decide();
  }
  const reads = () => h.log.filter((entry) => entry === 'morning').length;
  assert.equal(reads(), 1 + POPUP_RETRY_MS.length);
  assert.equal(h.timers.length, POPUP_RETRY_MS.length, 'no endless retry');
  await h.popups.check();
  assert.equal(reads(), 1 + POPUP_RETRY_MS.length, 'quiet once the retries are spent');
  h.onRefresh = () => h.popups.decide();
  h.outcome = 'done';
  await h.popups.foreground();
  assert.equal(reads(), 2 + POPUP_RETRY_MS.length);
  assert.equal(h.log.at(-1), 'closure');
  assert.ok(POPUP_REST_MS > POPUP_RETRY_MS.at(-1));
});

test('a request frozen with the page gives up; delays grow then stay', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 5), /daily_read_timeout/);
  assert.equal(await withTimeout(Promise.resolve(3), 5), 3);
  const delays = createRetryDelays([1, 2]);
  assert.deepEqual([delays.next(), delays.next(), delays.next()], [1, 2, 2]);
  delays.reset();
  assert.equal(delays.next(), 1);
  const bounded = createRetryDelays([1], { bounded: true });
  assert.deepEqual([bounded.next(), bounded.next()], [1, null]);
});

test('closing a window is noticed once, a board change never', async () => {
  const observers = [];
  class Observer {
    constructor(callback) {
      this.callback = callback;
      this.nodes = [];
      observers.push(this);
    }
    observe(node, options) {
      this.nodes.push([node, options]);
    }
  }
  const dialog = { matches: () => true },
    other = { matches: () => false };
  let calls = 0;
  const document = { querySelectorAll: () => [dialog], body: {} };
  watchDialogs({ document, notify: () => calls++, Observer, delay: 5 });
  const [dialogs, added] = observers;
  assert.deepEqual(
    dialogs.nodes.map(([node]) => node),
    [dialog],
  );
  assert.ok(!('subtree' in dialogs.nodes[0][1]) && !('subtree' in added.nodes[0][1]));
  dialogs.callback([]);
  dialogs.callback([]);
  added.callback([{ addedNodes: [other], removedNodes: [] }]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 1);
  added.callback([{ addedNodes: [], removedNodes: [dialog] }]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 2);
});
