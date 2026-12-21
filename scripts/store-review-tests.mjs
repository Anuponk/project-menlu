// #1369: the Google Play review card is asked only in the Android app, after a result
// screen, from five finished quests over two sessions, at most once in 90 days.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createStoreReview, canAskStoreReview, STORE_REVIEW_KEY, STORE_REVIEW_SESSION_KEY, REVIEW_INTENT,
  REVIEW_BRIDGE_CODE, REVIEW_INTERVAL_MS, REVIEW_SETTLE_MS,
} from '../src/ui/store-review.js';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m }; };
function harness({ where = 'android-app', native = '1.0.11+' + REVIEW_BRIDGE_CODE, storage = memory(), session = memory(), clock = { t: Date.UTC(2026, 11, 21) } } = {}) {
  const opened = [], timers = [];
  let free = true;
  const review = createStoreReview({
    storage, session, where: () => where, nativeVersion: native, safe: () => free, openUrl: url => opened.push(url),
    now: () => clock.t, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {},
  });
  const settle = () => { const due = timers.splice(0); for (const timer of due) { assert.equal(timer.ms, REVIEW_SETTLE_MS); timer.fn(); } };
  return { review, opened, storage, session, clock, settle, setFree: v => { free = v; } };
}
const newSession = h => harness({ storage: h.storage, clock: h.clock });

test('only the Android app from the native version that has the review activity', () => {
  assert.equal(canAskStoreReview('android-app', '1.0.10+12'), false, 'the installed 1.0.10 has no ReviewActivity');
  assert.equal(canAskStoreReview('android-app', '1.0.11+13'), true);
  for (const where of ['android-browser', 'ios-app', 'ios-browser', 'desktop']) assert.equal(canAskStoreReview(where, '1.0.11+13'), false, where);
  assert.equal(canAskStoreReview('android-app', null), false, 'an unknown native version never asks');
});

test('five finished quests over at least two sessions, then once after the next result screen', () => {
  let h = harness();
  for (let i = 0; i < 5; i++) { h.review.questCompleted('a' + i); h.review.check(); h.settle(); }
  assert.deepEqual(h.opened, [], 'one session is not enough, even with five quests');
  h = newSession(h);
  h.review.check(); h.settle();
  assert.deepEqual(h.opened, [], 'never at launch: only after a result screen of this session');
  h.review.questCompleted('b0');
  h.setFree(false); h.review.check(); h.settle();
  assert.deepEqual(h.opened, [], 'never over the result screen or another window');
  h.setFree(true); h.review.check();
  h.setFree(false); h.settle();
  assert.deepEqual(h.opened, [], 'a window opened during the settle delay wins');
  h.setFree(true); h.review.check(); h.settle();
  assert.deepEqual(h.opened, [REVIEW_INTENT]);
  h.review.check(); h.settle(); h.review.questCompleted('b1'); h.review.check(); h.settle();
  assert.equal(h.opened.length, 1, 'counted before opening: no second request');
});

test('at most one automatic request in 90 days per installation, whatever Play shows', () => {
  let h = harness();
  for (let i = 0; i < 3; i++) h.review.questCompleted('a' + i);
  h = newSession(h); h.review.questCompleted('b0'); h.review.questCompleted('b1'); h.review.check(); h.settle();
  assert.equal(h.opened.length, 1);
  h.clock.t += REVIEW_INTERVAL_MS - 1000;
  h = newSession(h); h.review.questCompleted('c0'); h.review.check(); h.settle();
  assert.equal(h.opened.length, 0, 'not before 90 days');
  h.clock.t += 2000;
  h = newSession(h); h.review.questCompleted('d0'); h.review.check(); h.settle();
  assert.deepEqual(h.opened, [REVIEW_INTENT], 'again after 90 days');
});

test('same rule for guests and accounts; the same attempt counts once; nothing invented', () => {
  let h = harness();
  h.review.questCompleted('a0'); h.review.questCompleted('a0'); h.review.questCompleted('');
  assert.equal(JSON.parse(h.storage.getItem(STORE_REVIEW_KEY)).quests, 1, 'an upgraded or repeated victory counts once');
  h.storage.setItem(STORE_REVIEW_KEY, '{not json');
  h = newSession(h); h.review.questCompleted('b0'); h.review.check(); h.settle();
  assert.deepEqual(h.opened, [], 'a damaged record never asks');
  const keys = [...h.storage.map.keys()];
  assert.deepEqual(keys, [STORE_REVIEW_KEY], 'one local record, no account, no server');
  assert.equal(h.session.getItem(STORE_REVIEW_SESSION_KEY) !== null, true);
});

test('a storage that cannot keep the count never asks (no repeated requests)', () => {
  const broken = { getItem: () => null, setItem: () => { throw Error('quota'); } };
  let h = harness({ storage: broken });
  for (let i = 0; i < 6; i++) h.review.questCompleted('a' + i);
  h = harness({ storage: broken }); h.review.questCompleted('b0'); h.review.check(); h.settle();
  assert.deepEqual(h.opened, []);
});

test('web, iOS and Android browser never ask, even past the threshold', () => {
  for (const where of ['android-browser', 'ios-app', 'desktop']) {
    let h = harness({ where });
    for (let i = 0; i < 5; i++) h.review.questCompleted('a' + i);
    h = harness({ where, storage: h.storage, clock: h.clock }); h.review.questCompleted('b0'); h.review.check(); h.settle();
    assert.deepEqual(h.opened, [], where);
  }
});

test('the native side: transparent exported activity on lumen-app://review, Play review library', () => {
  const manifest = fs.readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  const block = manifest.slice(manifest.indexOf('android:name=".ReviewActivity"'), manifest.indexOf('</activity>', manifest.indexOf('android:name=".ReviewActivity"')));
  assert.match(block, /android:exported="true"/);
  assert.match(block, /Theme\.Translucent\.NoTitleBar/);
  assert.match(block, /android:scheme="lumen-app" android:host="review"/);
  assert.match(REVIEW_INTENT, /^intent:\/\/review#Intent;scheme=lumen-app;package=com\.nopuna\.lumen;end$/);
  const gradle = fs.readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
  assert.match(gradle, /com\.google\.android\.play:review:/);
  const activity = fs.readFileSync(new URL('../android/app/src/main/java/fr/nopuna/lumen/ReviewActivity.java', import.meta.url), 'utf8');
  assert.match(activity, /requestReviewFlow\(\)/);
  assert.match(activity, /launchReviewFlow\(/);
  assert.doesNotMatch(activity, /market:\/\/|play\.google\.com\/store/, 'never opens the Store instead');
  assert.doesNotMatch(activity, /getIntent\(\)\.getData|getQueryParameter/, 'carries nothing from the page');
});
