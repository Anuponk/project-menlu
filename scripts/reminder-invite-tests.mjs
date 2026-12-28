// #1520: the two moments of the daily reminder. The band itself (tap, refusal, « Plus tard »)
// is covered by daily-push-ui-tests.mjs; here: who sees which moment, how often, at what cost.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  setupReminderInvite,
  acceptsAfterDaily,
  acceptsPhoneLost,
  REMINDER_INVITE_KEY,
} from '../src/ui/reminder-invite.js';
import { createDailyPopups } from '../src/ui/daily-popups.js';

class Node {
  constructor(tag) {
    Object.assign(this, { tag, children: [], dataset: {}, attributes: {}, listeners: {}, isConnected: true });
    this.classList = { add: (...names) => (this.classes = names) };
  }
  append(...nodes) {
    this.children.push(...nodes);
    for (const node of nodes) node.parent = this;
  }
  remove() {
    this.parent.children = this.parent.children.filter((node) => node !== this);
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  addEventListener(name, fn) {
    this.listeners[name] = fn;
  }
  querySelectorAll() {
    return [];
  }
  focus() {
    this.focused = true;
  }
}

const OFF = { model: { account: 'off', phone: 'none', direct: true }, state: { revision: 0 } };
const LOST = { model: { account: 'on', phone: 'allow', direct: true }, state: { revision: 3 } };

function game({ account = OFF, where = 'android-app', permission = 'default', removed = false } = {}) {
  const store = new Map();
  const g = {
    account,
    reads: 0,
    released: 0,
    enabled: 0,
    closed: 0,
    timers: [],
    c: { owner: 'a', day: '2026-12-29', enabled: true, safe: true },
    free: true,
    here: { where, permission, removed },
    hooks: null,
  };
  const document = {
    body: new Node('body'),
    activeElement: new Node('button'),
    createElement: (tag) => new Node(tag),
  };
  const offer = {
    async morningOffer(host, hooks) {
      g.reads++;
      if (!g.account || !hooks.accept(g.account.model, g.account.state)) return false;
      g.hooks = hooks;
      return true;
    },
    releaseOffer: () => g.released++,
  };
  g.invite = setupReminderInvite({
    document,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    t: (key) => key,
    offer,
    context: () => g.c,
    phone: () => g.here,
    freeAfterDaily: () => g.free,
    onEnabled: () => g.enabled++,
    onClosed: () => g.closed++,
    setTimer: (fn) => g.timers.push(fn),
  });
  g.title = () => document.body.children[0]?.children[0].children[1].textContent ?? null;
  g.memory = (owner = 'a') => JSON.parse(store.get(REMINDER_INVITE_KEY + ':' + owner) ?? '{}');
  g.daily = async () => {
    g.invite.afterDaily();
    for (const fn of g.timers.splice(0)) await fn();
  };
  return g;
}

test('after a first official daily: once for good, whatever the answer', async () => {
  const g = game();
  await g.daily();
  assert.equal(g.title(), 'reminderInvite.dailyTitle');
  g.hooks.onLater();
  assert.equal(g.title(), null);
  assert.deepEqual([g.released, g.closed, g.enabled], [1, 1, 0]);
  await g.daily();
  assert.deepEqual([g.title(), g.reads], [null, 1], 'neither shown nor read again');
});

test('after a daily: never over another screen, for a guest or for an account changed meanwhile', async () => {
  const g = game();
  g.free = false;
  await g.daily();
  assert.deepEqual([g.reads, g.memory().daily], [0, undefined], 'kept for the next victory');
  g.free = true;
  g.invite.afterDaily();
  g.c = { ...g.c, owner: 'b' };
  await g.timers.pop()();
  assert.equal(g.reads, 0);
  g.c = { ...g.c, owner: null };
  await g.daily();
  assert.equal(g.reads, 0);
});

test('who may be asked after a daily', () => {
  const ask = (account, phone, revision, direct = true) =>
    acceptsAfterDaily({ account, phone, direct }, { revision });
  assert.equal(ask('off', 'none', 0), true, 'never chose');
  assert.equal(ask('off', 'none', 2), false, 'turned it off: never proposed again');
  assert.equal(ask('on', 'missing', 1), true);
  assert.equal(ask('on', 'ready', 1), false);
  assert.equal(ask('on', 'blocked', 1, true), true, 'the app opens the Android switch');
  assert.equal(ask('off', 'blocked', 0, false), false, 'a browser that answered no is left alone');
  assert.equal(acceptsPhoneLost({ account: 'on', phone: 'allow' }), true);
  assert.equal(acceptsPhoneLost({ account: 'on', phone: 'missing' }), false);
  assert.equal(acceptsPhoneLost({ account: 'off', phone: 'none' }), false);
});

test('reinstalled phone: proposed at the first free Mon ciel, once until it works again', async () => {
  const g = game({ account: LOST });
  g.c = { ...g.c, safe: false };
  await g.invite.wake();
  assert.equal(g.reads, 0, 'waits for a free Mon ciel');
  g.c = { ...g.c, safe: true };
  await g.invite.wake();
  assert.equal(g.title(), 'reminderInvite.phoneTitle');
  g.hooks.onEnabled();
  assert.deepEqual([g.title(), g.enabled], [null, 1]);
  g.c = { ...g.c, day: '2026-12-30' };
  await g.invite.wake();
  assert.equal(g.reads, 1, 'not asked again the next day');
  // The phone works again, then Lumen is reinstalled a second time.
  g.here.permission = 'granted';
  await g.invite.wake();
  g.here.permission = 'default';
  await g.invite.wake();
  assert.equal(g.title(), 'reminderInvite.phoneTitle');
});

test('Free-first: one read a day at most, none where nothing can be lost', async () => {
  const g = game();
  await g.invite.wake();
  await g.invite.wake();
  assert.deepEqual([g.reads, g.title()], [1, null], 'reminder off: nothing shown, read once');
  g.c = { ...g.c, day: '2026-12-30' };
  await g.invite.wake();
  assert.equal(g.reads, 2);
  for (const here of [
    { where: 'android-app', permission: 'granted' },
    { where: 'desktop', permission: 'default' },
    { where: 'android-browser', permission: 'denied' },
    { where: 'ios-app', permission: 'unsupported' },
    { where: 'android-app', permission: 'default', removed: true },
  ]) {
    const other = game({ account: LOST });
    other.here = here;
    await other.invite.wake();
    assert.equal(other.reads, 0, JSON.stringify(here));
  }
  const recap = game({ account: LOST });
  recap.invite.recapOffered();
  await recap.invite.wake();
  assert.equal(recap.reads, 0, 'the recap already asked today');
});

test('a failed read is not an answer: proposed at the next occasion', async () => {
  const g = game({ account: null });
  await g.invite.wake();
  assert.equal(g.title(), null);
  g.account = LOST;
  await g.invite.wake();
  assert.equal(g.title(), 'reminderInvite.phoneTitle');
  g.c = { ...g.c, owner: 'b' };
  g.invite.sync();
  assert.equal(g.title(), null, 'leaves with its account');
});

test('scheduler: after the recap and the closure, never instead of them', async () => {
  const order = [];
  let outcome = 'open';
  const part = (name, result) => ({
    sync() {},
    async wake() {
      order.push(name);
      return result?.();
    },
  });
  const popups = createDailyPopups({
    fresh: () => true,
    ready: () => true,
    refresh: async () => {},
    morning: part('morning', () => outcome),
    recaps: part('recaps'),
    reminder: part('reminder'),
  });
  await popups.decide();
  assert.deepEqual(order, ['morning']);
  outcome = 'done';
  await popups.decide();
  assert.deepEqual(order, ['morning', 'morning', 'recaps', 'reminder']);
});
