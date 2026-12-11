import assert from 'node:assert/strict';
import { createAdventurePosition } from '../src/ui/adventure-position.js';

let time = 0,
  user = 'alice',
  active = true;
const requests = [];
const cache = createAdventurePosition({
  now: () => time,
  owner: () => user,
  enabled: () => active,
  rpc: (name, args) => new Promise((resolve) => requests.push({ name, args, resolve })),
});
const result = (place) => ({ data: { scoringVersion: 2, personal: place ? { place } : null } });
const first = cache.load('A'),
  duplicate = cache.load('A');
await Promise.resolve();
assert.equal(requests.length, 1);
assert.deepEqual(requests[0].args, { p_kind: 'adventure', p_id: 'A', p_offset: 0, p_limit: 0 });
const second = cache.load('B');
await Promise.resolve();
requests[1].resolve(result(7));
assert.equal(await second, 7);
requests[0].resolve(result(20));
assert.equal(await first, 20);
assert.equal(await duplicate, 20);
assert.equal(await cache.load('A'), 20);
assert.equal(requests.length, 2);
time = 60001;
const expired = cache.load('A');
await Promise.resolve();
requests[2].resolve(result(null));
assert.equal(await expired, null);
const failed = cache.load('C');
await Promise.resolve();
requests[3].resolve({ error: { message: 'unavailable' } });
assert.equal(await failed, null);
assert.equal(await cache.load('C'), null);
assert.equal(requests.length, 4);
const obsolete = cache.load('D');
await Promise.resolve();
user = 'bob';
requests[4].resolve(result(3));
assert.equal(await obsolete, null);
user = null;
assert.equal(await cache.load('A'), null);
active = false;
user = 'alice';
assert.equal(await cache.load('A'), null);
console.log(
  'PASS cold rank, no rank, error, reversed A/B, coalescence, expiry, return cache, owner change, V1/guest',
);
