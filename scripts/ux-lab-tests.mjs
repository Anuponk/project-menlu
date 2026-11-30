import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPublicV2Rollout, createUxLab, UX_LAB_RECHECK_MS } from '../src/ui/ux-lab.js';

function fixture() {
  let owner = 'owner';
  let active = false;
  let deferred = () => Promise.resolve({ data: true });
  const saved = new Map();
  const client = {
    rpc(name) {
      assert.equal(name, 'lumen_ux_v2_access');
      return deferred();
    },
  };
  const lab = createUxLab({
    getContext: () => (owner ? { owner, client } : null),
    storage: { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    busy: () => active,
  });
  return {
    lab,
    saved,
    account(value) {
      owner = value;
      lab.syncScope();
    },
    active(value) {
      active = value;
    },
    reply(fn) {
      deferred = fn;
    },
  };
}

test('the default is V1 and a preference needs a fresh successful server grant', async () => {
  const { lab, reply } = fixture();
  assert.equal(lab.preference(), 'v1');
  assert.equal(await lab.select('v2'), false);
  assert.equal(await lab.refresh(), true);
  assert.equal(await lab.select('v2'), true);
  assert.equal(lab.preference(), 'v2');
  reply(async () => ({ data: false }));
  assert.equal(await lab.refresh(), false);
  assert.equal(lab.preference(), 'v1');
  assert.equal(lab.ready(), false);
});

test('an owner response cannot enable a different session, even after returning to the owner', async () => {
  const f = fixture();
  let finish;
  f.reply(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = f.lab.refresh();
  f.account(null);
  f.account('other');
  f.account('owner');
  finish({ data: true });
  assert.equal(await pending, false);
  assert.equal(f.lab.ready(), false);
  assert.equal(f.lab.preference(), 'v1');
});

test('a running or paused attempt blocks changes, including starts while access check is pending', async () => {
  const f = fixture();
  await f.lab.refresh();
  f.active(true);
  assert.equal(await f.lab.select('v2'), false);
  assert.equal(f.saved.size, 0);
  f.active(false);
  let finish;
  f.reply(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = f.lab.select('v2');
  f.active(true);
  finish({ data: true });
  assert.equal(await pending, false);
  assert.equal(f.saved.size, 0);
});

test('account choices stay scoped, guests stay in V1 and network errors remove access', async () => {
  const f = fixture();
  await f.lab.refresh();
  await f.lab.select('v2');
  f.account(null);
  assert.equal(await f.lab.refresh(), false);
  f.account('other');
  await f.lab.refresh();
  assert.equal(f.lab.preference(), 'v1');
  f.account('owner');
  await f.lab.refresh();
  assert.equal(f.lab.preference(), 'v2');
  f.reply(async () => {
    throw Error('network');
  });
  assert.equal(await f.lab.refresh(), false);
  assert.equal(f.lab.preference(), 'v1');
});

test('malformed or error responses cannot grant access', async () => {
  const f = fixture();
  for (const response of [{ data: 'true' }, { data: true, error: { code: 'denied' } }, null]) {
    f.reply(async () => response);
    assert.equal(await f.lab.refresh(), false);
    assert.equal(f.lab.ready(), false);
  }
});

test('ensure re-reads the grant at most once per interval and never without a capability context', async () => {
  let clock = 0;
  let calls = 0;
  let owner = 'owner';
  const client = { rpc: async () => (calls++, { data: true }) };
  const lab = createUxLab({
    getContext: () => (owner ? { owner, client } : null),
    storage: { getItem: () => 'v2', setItem: () => {} },
    busy: () => false,
    now: () => clock,
  });
  await Promise.all([lab.ensure(), lab.ensure()]);
  assert.equal(calls, 1, 'concurrent safe points share one request');
  assert.equal(lab.variant(), 'v2');
  clock += UX_LAB_RECHECK_MS - 1;
  await lab.ensure();
  assert.equal(calls, 1);
  clock += 1;
  await lab.ensure();
  assert.equal(calls, 2);
  owner = null;
  await lab.ensure();
  assert.equal(calls, 2, 'ordinary or signed-out sessions are never polled');
  assert.equal(lab.variant(), 'v1');
});

test('the rendered variant is V1 unless a fresh grant meets an explicit V2 choice', async () => {
  let choice = 'v1';
  const client = { rpc: async () => ({ data: true }) };
  const lab = createUxLab({
    getContext: () => ({ owner: 'owner', client }),
    storage: { getItem: () => choice, setItem: (key, value) => (choice = value) },
    busy: () => false,
  });
  assert.equal(lab.variant(), 'v1');
  await lab.refresh();
  assert.equal(lab.variant(), 'v1');
  assert.equal(await lab.select('v2'), true);
  assert.equal(lab.variant(), 'v2');
});

test('the public switch reads a singleton boolean once, caches safe-point reads and supports rollback', async () => {
  let clock = 0, calls = 0, connected = false, reply;
  let resolve;
  const changes = [];
  const client = {
    rpc(name) {
      assert.equal(name, 'lumen_ux_v2_public');
      calls++;
      return reply;
    },
  };
  const publicUx = createPublicV2Rollout({
    getClient: () => connected ? client : null,
    now: () => clock,
    onChange: () => changes.push(publicUx.enabled()),
  });
  assert.equal(await publicUx.ensure(), false, 'cold offline default is legacy');
  assert.equal(calls, 0);
  connected = true;
  reply = new Promise(r => { resolve = r });
  const p = publicUx.ensure();
  assert.equal(publicUx.ensure(), p, 'concurrent checks share the request');
  assert.equal(calls, 1);
  assert.equal(publicUx.enabled(), false);
  resolve({ data: true });
  assert.equal(await p, true);
  clock += UX_LAB_RECHECK_MS - 1;
  assert.equal(await publicUx.ensure(), true);
  assert.equal(calls, 1);
  clock++;
  reply = Promise.resolve({ data: 'false' });
  assert.equal(await publicUx.ensure(), true, 'malformed reply cannot reverse an adopted mode');
  clock += 60_000;
  reply = Promise.resolve({ data: false });
  assert.equal(await publicUx.ensure(), false);
  assert.deepEqual(changes, [true, false]);
});

test('a hanging flag RPC is bounded and late success cannot flip the interface', async () => {
  let finish;
  const publicUx = createPublicV2Rollout({
    getClient: () => ({rpc: () => new Promise(r => { finish = r })}),
    timeout: 5,
  });
  assert.equal(await publicUx.ensure(), false);
  finish({ data: true });
  await Promise.resolve();
  assert.equal(publicUx.enabled(), false);
});
