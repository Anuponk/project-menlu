import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdventurePodiumClient } from '../src/ui/adventure-podium-notifications.js';

const event = { id: '1', adventureId: 'a', newPlace: 2, at: '2026-12-21T06:00:00Z' };

test('#1388 passive bell refreshes share one read for 5 minutes; opening the bell reads again', async () => {
  let clock = 0;
  let owner = 'one';
  let fail = false;
  let reads = 0;
  const client = createAdventurePodiumClient({
    win: globalThis,
    owner: () => owner,
    now: () => clock,
    rpc: async () => {
      reads++;
      return fail ? { error: {} } : { data: { enabled: true, events: [event] } };
    },
  });
  assert.deepEqual(await client.events(), [event]);
  assert.deepEqual(await client.events(), [event]);
  assert.equal(reads, 1, 'passive refreshes are free');
  await client.events(true);
  assert.equal(reads, 2, 'the open bell is current');
  fail = true;
  assert.deepEqual(await client.events(true), [event], 'a failure keeps the last known list');
  clock += 5 * 60_000 + 1;
  assert.deepEqual(await client.events(), [event]);
  assert.equal(reads, 4);
  owner = 'two';
  assert.deepEqual(await client.events(), [], 'another account never sees the previous list');
  owner = null;
  assert.deepEqual(await client.events(true), [], 'a guest reads nothing');
  assert.equal(reads, 5);
});
