// #1279: lossless packing of very large localStorage values (profile and its copies).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  packText,
  unpackText,
  createPackedStorage,
  PACKED_PREFIX,
  PACK_THRESHOLD,
} from '../src/persistence/packed-storage.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';
import { createLocalPersistence } from '../src/persistence/local.js';
import { captureSupportCopy, projectSupportProfile, SUPPORT_MAX_BYTES } from '../src/persistence/support-capture.js';

function memoryStorage({ quota = Infinity } = {}) {
  const map = new Map();
  const used = () => [...map].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  return {
    map,
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem(k, v) {
      k = String(k);
      v = String(v);
      const before = map.get(k);
      map.set(k, v);
      if (used() > quota) {
        if (before === undefined) map.delete(k);
        else map.set(k, before);
        throw Object.assign(Error('QuotaExceededError'), { name: 'QuotaExceededError' });
      }
    },
    removeItem: (k) => void map.delete(String(k)),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
  };
}

// A profile that finished every quest of the catalogue, with varied times, badges and
// days so the measure is not flattered by identical entries.
function finishedProfile(count = canonicalQuestList().length) {
  const progress = { solved: {}, stars: {}, badges: {}, performances: {}, canonicalQuestState: {}, xp: 0, shards: 0 };
  let seed = 1279;
  const random = () => ((seed = Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
  for (const quest of canonicalQuestList().slice(0, count)) {
    const seconds = 20 + Math.floor(random() * 900);
    const day = new Date(Date.UTC(2026, 0, 1) + Math.floor(random() * 700) * 86400000).toISOString();
    applyQuestVictory(progress, quest, {
      seconds,
      qualifying: random() > 0.2,
      qualifiedDay: day.slice(0, 10),
      qualifiedAt: day,
      assistanceUsed: random() > 0.8,
      mistakeCommitted: random() > 0.6,
      hintUsed: random() > 0.8,
      timing: { version: 1, gridRevision: quest.gridRevision ?? 0, helpUses: { hint: 0, verify: 0, guided: 0 } },
    });
  }
  return progress;
}

test('packing is lossless for any well-formed text', () => {
  let seed = 7;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const samples = ['', 'a', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'abababababab', '{"é":"ü","ß":"€"}', 'emoji 😀🎉 and 𝄞', '\u0000\u0001\u007f'];
  for (let n = 0; n < 40; n++) {
    let text = '';
    const size = Math.floor(random() * 4000);
    for (let i = 0; i < size; i++) {
      const pick = random();
      text +=
        pick < 0.6
          ? String.fromCharCode(32 + Math.floor(random() * 95))
          : pick < 0.8
            ? String.fromCharCode(0xa0 + Math.floor(random() * 0x2000))
            : pick < 0.9
              ? String.fromCodePoint(0x1f300 + Math.floor(random() * 500))
              : '"solved":true,';
    }
    samples.push(text);
  }
  for (const text of samples) assert.equal(unpackText(packText(text)), text);
  // Past the 32,768 codes the dictionary is frozen: still exact.
  let long = '';
  for (let i = 0; i < 200000; i++) long += String.fromCharCode(48 + ((i * 7919) % 75));
  assert.equal(unpackText(packText(long)), long);
  // One character per code, never a surrogate: storable everywhere.
  assert.ok(!/[\uD800-\uDFFF]/.test(packText(long)));
});

test('ill-formed or damaged text is refused, never turned into something else', () => {
  assert.throws(() => packText('lone \uD800 surrogate'), /PACK_UNSUPPORTED_TEXT/);
  const packed = packText('{"solved":{"1":1}}');
  assert.throws(() => unpackText('nope'), /PACK_INVALID/);
  assert.throws(() => unpackText(packed.slice(0, -1)), /PACK_INVALID/);
  assert.throws(() => unpackText(packed.replace(/:([0-9a-f]{8}):/, ':00000000:')), /PACK_INVALID/);
});

test('small values stay plain; large ones are packed under their own key', () => {
  const real = memoryStorage();
  const storage = createPackedStorage(real, { threshold: 100 });
  storage.setItem('lumenCloudOwnerId', 'owner');
  assert.equal(real.getItem('lumenCloudOwnerId'), 'owner');
  const big = JSON.stringify({ solved: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i, 1])), badges: {} });
  storage.setItem('lumenProgressV1', big);
  assert.equal(real.getItem('lumenProgressV1'), null, 'an older version sees no local profile');
  assert.ok(real.getItem(PACKED_PREFIX + 'lumenProgressV1').startsWith('1:'));
  assert.equal(storage.getItem('lumenProgressV1'), big, 'readers see the exact original text');
  assert.deepEqual([...Array(storage.length)].map((_, i) => storage.key(i)).sort(), ['lumenCloudOwnerId', 'lumenProgressV1']);
  // Once packed, a key stays packed until removed: a crash between the two writes of a
  // switch always leaves the newest copy under the packed key.
  storage.setItem('lumenProgressV1', '{"solved":{},"badges":{}}');
  assert.equal(real.getItem('lumenProgressV1'), null);
  assert.equal(storage.getItem('lumenProgressV1'), '{"solved":{},"badges":{}}');
  real.setItem('lumenProgressV1', 'stale plain copy');
  assert.equal(storage.getItem('lumenProgressV1'), '{"solved":{},"badges":{}}', 'packed copy is the newest');
  storage.removeItem('lumenProgressV1');
  assert.equal(real.getItem('lumenProgressV1'), null);
  assert.equal(real.getItem(PACKED_PREFIX + 'lumenProgressV1'), null);
  storage.setItem('lumenProgressV1', 'small');
  assert.equal(real.getItem('lumenProgressV1'), 'small', 'plain again after removal');
});

test('a damaged packed copy falls back to the plain value, never to garbage', () => {
  const real = memoryStorage();
  const storage = createPackedStorage(real, { threshold: 10 });
  real.setItem('lumenProgressV1', 'plain');
  real.setItem(PACKED_PREFIX + 'lumenProgressV1', '1:99:00000000:xyz');
  assert.equal(storage.getItem('lumenProgressV1'), 'plain');
  real.removeItem('lumenProgressV1');
  assert.equal(storage.getItem('lumenProgressV1'), null);
});

test('a full storage refuses the write and keeps the previous value', () => {
  const real = memoryStorage({ quota: 300 });
  const storage = createPackedStorage(real, { threshold: 50 });
  storage.setItem('k', 'short');
  let text = '';
  for (let i = 0; i < 4000; i++) text += String.fromCharCode(33 + ((i * 7919) % 90));
  assert.throws(() => storage.setItem('k', text), /QuotaExceeded/);
  assert.equal(storage.getItem('k'), 'short');
  assert.equal(real.getItem(PACKED_PREFIX + 'k'), null);
});

test('storage that throws keeps throwing (no silent fallback)', () => {
  const storage = createPackedStorage(() => {
    throw Error('SecurityError');
  });
  assert.throws(() => storage.getItem('lumenProgressV1'), /SecurityError/);
  assert.throws(() => storage.setItem('lumenProgressV1', 'x'), /SecurityError/);
});

test('a finished 9,880-quest profile and two copies fit in a browser localStorage', () => {
  const quests = canonicalQuestList();
  assert.equal(quests.length, 9880);
  const progress = finishedProfile();
  const json = JSON.stringify(progress);
  // About 5.2 million characters per origin in browsers (#1279): plain, the profile
  // alone is near the limit and one recovery copy no longer fits.
  const BROWSER = 5200000;
  assert.ok(json.length * 2 > BROWSER, 'plain: profile and one copy overflow (' + json.length + ')');
  const real = memoryStorage({ quota: BROWSER });
  const storage = createPackedStorage(real);
  let current = progress;
  const persistence = createLocalPersistence(storage, () => current);
  const started = performance.now();
  assert.deepEqual(persistence.saveLumenProgress(), { ok: true, durable: true });
  const saveMs = performance.now() - started;
  storage.setItem('lumenBeforeCloudRestore_1', json);
  storage.setItem('lumenBeforeCloudReconcile_2', json);
  const loaded = persistence.loadLumenProgress();
  // Historical quests keep their legacy maps; every other one has its canonical state.
  assert.equal(Object.keys(loaded.canonicalQuestState).length + Object.keys(loaded.solved).length, 9880);
  assert.equal(JSON.stringify(loaded), JSON.stringify({ ...progress, historyBackup: loaded.historyBackup }));
  const physical = [...real.map].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  assert.ok(physical < BROWSER / 4, 'three packed copies use ' + physical + ' characters');
  // A further victory saves again through the same packed key.
  current = structuredClone(progress);
  current.xp += 15;
  assert.equal(persistence.saveLumenProgress().ok, true);
  assert.equal(JSON.parse(storage.getItem('lumenProgressV1')).xp, progress.xp + 15);
  console.log(
    'packed-storage #1279: profile',
    json.length,
    'chars, packed',
    real.getItem(PACKED_PREFIX + 'lumenProgressV1').length,
    'chars, three copies',
    physical,
    'chars, first save',
    Math.round(saveMs),
    'ms',
  );
});

test('a finished 9,880-quest profile is captured for support in full, through the packed storage', () => {
  const progress = finishedProfile();
  const storage = createPackedStorage(memoryStorage({ quota: 5200000 }));
  storage.setItem('lumenCloudOwnerId', 'owner-1279');
  storage.setItem('lumenProgressV1', JSON.stringify(progress));
  const payload = captureSupportCopy({ storage, owner: 'owner-1279', version: '1.0.0+1279' });
  const facts = projectSupportProfile(progress).length;
  // Every current fact, in at most three copies of 30,000 (#1283 server limits).
  assert.equal(payload.copies.reduce((sum, copy) => sum + copy.facts.length, 0), facts);
  assert.ok(payload.copies.length <= 3 && payload.copies.every((copy) => copy.facts.length <= 30000));
  assert.ok(new TextEncoder().encode(JSON.stringify(payload)).length < SUPPORT_MAX_BYTES);
  console.log('packed-storage #1279: support capture', facts, 'facts in', payload.copies.length, 'copies');
});

test('the threshold is never reached by today’s profiles', () => {
  // A player starts from at most 1,880 quests; the threshold leaves them all plain.
  const json = JSON.stringify(finishedProfile(1880));
  assert.ok(json.length < PACK_THRESHOLD, String(json.length));
});
