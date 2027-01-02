// #1369: the Google Play review card is asked only in the Android app, after a result
// screen, from five finished quests over two sessions, at most once in 90 days.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gameScreenSource } from './game-screen-source.mjs';
import {
  createStoreReview, canAskStoreReview, STORE_REVIEW_KEY, STORE_REVIEW_SESSION_KEY, REVIEW_INTENT,
  REVIEW_BRIDGE_CODE, REVIEW_INTERVAL_MS, REVIEW_SETTLE_MS,
  storeReviewAskedAt,
} from '../src/ui/store-review.js';
import { createStoreReviewMeter, REVIEW_ACTIONS } from '../src/analytics/store-review-meter.js';
import { storeReviewView } from '../src/admin/store-review.js';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m }; };
function harness({ where = 'android-app', native = '1.0.11+' + REVIEW_BRIDGE_CODE, storage = memory(), session = memory(), clock = { t: Date.UTC(2026, 11, 21) } } = {}) {
  const opened = [], timers = [], invited = [];
  let free = true;
  const review = createStoreReview({
    storage, session, where: () => where, nativeVersion: native, safe: () => free, openUrl: url => opened.push(url), invite: () => invited.push(clock.t),
    now: () => clock.t, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {},
  });
  const settle = () => { const due = timers.splice(0); for (const timer of due) { assert.equal(timer.ms, REVIEW_SETTLE_MS); timer.fn(); } };
  return { review, opened, invited, storage, session, clock, settle, setFree: v => { free = v; } };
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

// #1496: outside the application, Android players are led to Google Play instead.
const played = (options = {}) => {
  let h = harness(options);
  for (let i = 0; i < 5; i++) h.review.questCompleted('a' + i);
  h = harness({ ...options, storage: h.storage, clock: h.clock });
  h.review.questCompleted('b0');
  return h;
};

test('#1496 Android browser: the window at the same threshold, never the native card', () => {
  let h = played({ where: 'android-browser', native: null });
  h.review.check(); h.settle(); h.review.check(); h.settle();
  assert.deepEqual([h.invited.length, h.opened.length], [1, 0]);
  h.clock.t += REVIEW_INTERVAL_MS - 1000;
  h = harness({ where: 'android-browser', native: null, storage: h.storage, clock: h.clock });
  h.review.questCompleted('c0'); h.review.check(); h.settle();
  assert.equal(h.invited.length, 0, 'not before 90 days');
  h.clock.t += 2000; h.review.check(); h.settle();
  assert.equal(h.invited.length, 1);
  assert.equal(storeReviewAskedAt(h.storage), h.clock.t, 'the other spontaneous requests keep their distance');
  for (const where of ['ios-app', 'ios-browser', 'desktop']) {
    h = played({ where, native: null }); h.review.check(); h.settle();
    assert.deepEqual([h.invited.length, h.opened.length], [0, 0], where + ' cannot rate on Google Play');
  }
});

test('#1496 the window never delays the native card, and stops once the application was opened', () => {
  let h = played({ where: 'android-browser', native: null });
  h.review.check(); h.settle();
  assert.equal(h.invited.length, 1);
  // The application on the same phone shares the browser's record.
  h = harness({ storage: h.storage, clock: h.clock });
  h.review.questCompleted('c0'); h.review.check(); h.settle();
  assert.deepEqual(h.opened, [REVIEW_INTENT]);
  h.clock.t += 2 * REVIEW_INTERVAL_MS;
  h = harness({ where: 'android-browser', native: null, storage: h.storage, clock: h.clock });
  h.review.questCompleted('d0'); h.review.check(); h.settle();
  assert.equal(h.invited.length, 0, 'the application is already known on this phone');
});

test('« Ne plus me demander » silences both requests until the player changes it', () => {
  for (const options of [{}, { where: 'android-browser', native: null }]) {
    let h = played(options);
    assert.equal(h.review.optedOut(), false);
    assert.equal(h.review.setOptOut(true), true);
    h.review.check(); h.settle();
    h = harness({ ...options, storage: h.storage, clock: h.clock });
    assert.equal(h.review.optedOut(), true, 'kept across sessions');
    h.review.questCompleted('c0'); h.review.check(); h.settle();
    assert.deepEqual([h.opened.length, h.invited.length], [0, 0]);
    h.review.setOptOut(false); h.review.check(); h.settle();
    assert.equal(h.opened.length + h.invited.length, 1);
  }
});

test('#1369 game wiring: asked from the result screen, « Quête suivante » never opens Mon ciel', () => {
  const source = gameScreenSource();
  assert.match(source, /'lumen:celebration-end',\(\)=>\{[^}]*victoryCelebrationOver=true;storeReview\?\.check\(\);/s);
  const free = source.slice(source.indexOf('const resultFree='), source.indexOf('storeReview=createStoreReview('));
  for (const guard of ['victoryCelebrationOver', '!host.hidden', '!host.dataset.sync', 'mastery-prelude-playing', 'invitePacing.due()']) assert.ok(free.includes(guard), guard);
  const wiring = source.slice(source.indexOf('storeReview=createStoreReview('), source.indexOf('invite:()=>{if(playRating.show())'));
  for (const guard of ['!socialChallenge', '!friendsShareMemory.shownThisSession()', '!challengeInviteShown', '!playInvitationShown', 'skyFree()||resultFree()']) assert.ok(wiring.includes(guard), guard);
  assert.match(source, /qaActive&&place==='android-app'\?null:place/, 'QA never opens the native card');
});

test('#1606 each step is counted once, on Android only, without any identifier', async () => {
  const calls = [];
  let where = 'android-browser', open = true;
  const measure = createStoreReviewMeter({ rpc: async (name, args) => { calls.push([name, args]); throw Error('offline'); }, place: () => where, version: () => 'abc', allowed: () => open });
  assert.equal(measure('web_shown'), true);
  assert.deepEqual(calls, [['lumen_store_review_signal', { p_action: 'web_shown', p_place: 'android-browser', p_version: 'abc' }]]);
  await new Promise((done) => setImmediate(done));
  assert.equal(calls.length, 1, 'a failure is neither thrown nor sent again');
  assert.equal(measure('review_published'), false);
  open = false; assert.equal(measure('web_play'), false, 'QA, no session or opposition');
  open = true;
  for (where of ['ios-app', 'ios-browser', 'desktop']) assert.equal(measure('manual'), false, where);
  assert.equal(calls.length, 1);
  where = 'android-app';
  assert.equal(createStoreReviewMeter({ rpc: () => { throw Error('no client'); }, place: () => where, version: () => null })('native_asked'), false);
  const sql = fs.readFileSync(new URL('../supabase/migrations/20270102190000_store_review_measure_1606.sql', import.meta.url), 'utf8');
  for (const action of REVIEW_ACTIONS) assert.ok(sql.split("'" + action + "'").length > 2, action + ' is known by the server');
});

test('#1606 game wiring: displayed means displayed, refusal is a choice, QA and objections are silent', () => {
  const source = gameScreenSource();
  assert.match(source, /allowed:\(\)=>!qaActive&&!!lumenUser&&!audienceOptedOut\(\)/);
  assert.match(source, /if\(playRating\.show\(\)\)reviewMeter\('web_shown'\)/);
  assert.match(source, /reviewMeter\('web_play'\)\},\s*onDecline:\(\)=>\{reviewMeter\('web_declined'\)/);
  assert.match(source, /else if\(mute\.checked\)reviewMeter\('muted'\)/);
});

test('#1606 the cockpit shows counts with their denominators and never a published review', () => {
  const line = (place, action, guest, d7, d30, all, version = 'v1') => ({ place, action, guest, version, d7, d30, all });
  const html = storeReviewView({ v: 1, since: '2027-01-03', rows: [
    line('android-browser', 'web_shown', false, 0, 8, 10), line('android-browser', 'web_shown', true, 0, 2, 2),
    line('android-browser', 'web_play', false, 0, 3, 3), line('android-browser', 'web_declined', true, 0, 2, 2),
    line('android-app', 'native_asked', true, 1, 4, 4, '1.0.20+21'),
  ] });
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
  assert.match(plain, /Vers Google Play — 3 \/ 10 · 30 % 3 \/ 12 · 25 %/, 'no rate without a window shown');
  assert.match(plain, /Sans réponse 0 5 7/);
  assert.match(plain, /Demandes déclenchées 1 4 4/);
  assert.match(plain, /1\.0\.20\+21 4 4/);
  assert.match(plain, /ne dit ni si sa carte s’est affichée, ni si un avis a été écrit/);
  assert.match(storeReviewView({ v: 1, since: null, rows: [] }), /Aucune action mesurée/);
  assert.match(storeReviewView({ failed: true }), /illisible/);
});
