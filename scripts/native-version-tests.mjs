import fs from 'node:fs';
// #848: the Android native version comes only from the launcher fragment, is kept
// for the session (never localStorage, shared with Chrome), and travels with the
// existing outbox observation only when known (a change re-sends, a repeat does not).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNativeLaunch, parseNativeUpdate, readNativeUpdate, NATIVE_UPDATES, captureNativeVersion, readNativeVersion, NATIVE_VERSION_KEY } from '../src/persistence/native-version.js';
import { createOutboxHealthReporter } from '../src/persistence/outbox-health.js';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data };
};

test('only a well-formed launcher fragment is a native version', () => {
  assert.equal(parseNativeLaunch('#lumen-native=1.0.1+2'), '1.0.1+2');
  assert.equal(parseNativeLaunch('#a=1&lumen-native=1.2+10'), '1.2+10');
  for (const bad of ['', '#', '#lumen-native=Chrome%20120', '#lumen-native=1.0.1', '#lumen-native=1.0.1+2<script>', '#access_token=x', null])
    assert.equal(parseNativeLaunch(bad), null, String(bad));
});

test('the fragment is removed from the URL, other fragments are kept, the session remembers it', () => {
  const storage = memory();
  const replaced = [];
  const history = { state: null, replaceState: (_s, _t, url) => replaced.push(url) };
  assert.equal(captureNativeVersion({ location: { hash: '#lumen-native=1.0.1+2', pathname: '/', search: '' }, history, storage }), '1.0.1+2');
  assert.deepEqual(replaced, ['/']);
  assert.equal(storage.getItem(NATIVE_VERSION_KEY), '1.0.1+2');
  // A reload of the same session (no fragment) keeps it; a browser tab has none.
  assert.equal(captureNativeVersion({ location: { hash: '', pathname: '/', search: '' }, history, storage }), '1.0.1+2');
  assert.equal(captureNativeVersion({ location: { hash: '', pathname: '/', search: '' }, history, storage: memory() }), null);
  captureNativeVersion({ location: { hash: '#x=1&lumen-native=1.0.1+3', pathname: '/admin/analytics', search: '?a=1' }, history, storage });
  assert.equal(replaced.at(-1), '/admin/analytics?a=1#x=1');
  assert.equal(readNativeVersion(storage), '1.0.1+3', 'a newer launch replaces it');
  assert.equal(readNativeVersion({ getItem: () => { throw Error('blocked'); } }), null);
});

test('#1510: the update check of the launcher is read, kept for the session and removed from the URL', () => {
  assert.deepEqual(parseNativeUpdate('#lumen-app-language=fr&lumen-native=1.0.13+13&lumen-update=postponed.14'), { outcome: 'postponed', offered: 14 });
  assert.deepEqual(parseNativeUpdate('#lumen-update=timeout'), { outcome: 'timeout' });
  for (const bad of ['', '#lumen-update=', '#lumen-update=unknown', '#lumen-update=postponed.0', '#lumen-update=postponed.14x', '#lumen-update=POSTPONED', '#lumen-update=timeout.12345678901', '#lumen-update=<script>', null])
    assert.equal(parseNativeUpdate(bad), null, String(bad));
  // The launcher (android/…/UpdateOutcome.java) and the game know the same words.
  const java = fs.readFileSync('android/app/src/main/java/fr/nopuna/lumen/UpdateOutcome.java', 'utf8');
  assert.deepEqual([...new Set([...java.matchAll(/return "([a-z]+)"|\? "([a-z]+)" : "([a-z]+)"/g)].flatMap((m) => m.slice(1).filter(Boolean)))].sort(), [...NATIVE_UPDATES].sort());
  const storage = memory(), replaced = [];
  const history = { state: null, replaceState: (_s, _t, url) => replaced.push(url) };
  captureNativeVersion({ location: { hash: '#lumen-app-language=fr&lumen-native=1.0.13+13&lumen-update=silenced.14', pathname: '/', search: '' }, history, storage });
  assert.deepEqual(replaced, ['/#lumen-app-language=fr']);
  assert.deepEqual(readNativeUpdate(storage), { outcome: 'silenced', offered: 14 });
  // An older launcher says nothing: the version is read as before, no outcome is invented.
  const older = memory();
  assert.equal(captureNativeVersion({ location: { hash: '#lumen-native=1.0.12+12', pathname: '/', search: '' }, history, storage: older }), '1.0.12+12');
  assert.equal(readNativeUpdate(older), null);
  // A resume without a check keeps the cold start's answer; a browser tab has none.
  captureNativeVersion({ location: { hash: '#lumen-native=1.0.13+13', pathname: '/', search: '' }, history, storage });
  assert.deepEqual(readNativeUpdate(storage), { outcome: 'silenced', offered: 14 });
  assert.equal(readNativeUpdate(memory()), null);
});

test('the native version joins the existing observation and is written only on change', async () => {
  const calls = [];
  const reporter = createOutboxHealthReporter({ storage: { getItem: () => null, setItem() {} }, newId: () => '00000000-0000-0000-0000-000000000848', now: () => '2026-11-24T10:00:00Z', send: async (_c, p) => calls.push(p) });
  const base = { userId: 'synthetic', client: {}, version: '1.11.1+790 5138e16', state: 'confirmed' };
  await reporter.report(base);
  assert.equal(Object.hasOwn(calls[0], 'p_native_version'), false, 'browser: no native field at all');
  await reporter.report({ ...base, nativeVersion: '1.0.1+2' });
  await reporter.report({ ...base, nativeVersion: '1.0.1+2' });
  assert.equal(calls.length, 2, 'a repeat sends nothing');
  assert.equal(calls[1].p_native_version, '1.0.1+2');
  await reporter.report({ ...base, nativeVersion: 'Mozilla/5.0 (Linux; Android 14)' });
  assert.equal(Object.hasOwn(calls[2], 'p_native_version'), false, 'never inferred from a user agent');
});
