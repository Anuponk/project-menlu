// #1504: the guest journal kept on the device and its single bounded call.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGuestJourney, automatedBrowser, guestEntry, journeyErrorKind, GUEST_JOURNEY_KEY } from '../src/analytics/guest-journey.js';
import { JOURNEY_SCREENS, JOURNEY_ACTIONS, JOURNEY_ERRORS } from '../src/analytics/guest-journey.js';
import { FUNNEL_STEPS } from '../src/analytics/signup-funnel.js';
import { JOURNEY_CAUSES, buildGuestJourneysModel, buildGuestTimeline, renderGuestJourneys } from '../src/ui/analytics-guest-journeys.js';
import { claimFirstWelcome } from '../src/ui/first-welcome.js';
import { createAttemptEngine } from '../src/game/attempt-engine.js';

const memory = () => {
  const map = new Map();
  let writes = 0;
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (k === GUEST_JOURNEY_KEY) writes++;
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
    writes: () => writes,
  };
};
function world({ storage = memory(), clock = { at: Date.parse('2026-12-20T10:00:00Z') } } = {}) {
  const w = { storage, clock, calls: [], mode: 'guest', optOut: false, answer: { data: true, error: null }, owner: 'guest-1', timers: [] };
  const client = { rpc: async (name, args) => (w.calls.push({ name, args: structuredClone(args) }), w.answer) };
  // A new page: a new journal and a new engine on the same storage.
  w.page = () => {
    w.journey = createGuestJourney({
      storage,
      mode: () => w.mode,
      session: () => (w.owner ? { owner: w.owner, client } : null),
      attempt: () => w.engine.snapshot(),
      optedOut: () => w.optOut,
      version: () => '1.2.3',
      queue: () => ({ pending: 1, failures: 2 }),
      entry: () => 'direct',
      now: () => clock.at,
      setTimer: (fn) => (w.timers.push(fn), w.timers.length),
      clearTimer: () => (w.timers = []),
    });
    w.engine = createAttemptEngine({
      storage,
      now: () => clock.at,
      perfNow: () => clock.at,
      onChange: (a) => w.journey.observe(a),
      onClose: (a, outcome) => w.journey.closed(a, outcome),
    });
  };
  w.play = (questId, mode = 'campaign') => {
    w.engine.create({ questId, mode, board: [[0]] });
    w.engine.start();
  };
  w.attempt = (questId) => w.calls.flatMap((c) => c.args.p_attempts).findLast((a) => a.quest === questId);
  w.page();
  return w;
}

{
  // Gestures stay in memory: no storage write of the journal, no call.
  const w = world();
  w.play('base-q001');
  const writes = w.storage.writes();
  for (let i = 0; i < 200; i++) w.engine.updateBoard([[i % 3]]);
  assert.equal(w.storage.writes(), writes, 'no write per gesture');
  assert.equal(w.calls.length, 0, 'no call per gesture');
  w.clock.at += 60000;
  w.engine.recordAssistanceUse('hint', 2);
  w.engine.commitMistake();
  w.journey.view('play');
  w.journey.background();
  await w.journey.flush();
  assert.equal(w.calls.length, 1, 'one call when the app is left');
  assert.equal(w.calls[0].name, 'lumen_guest_journey_sync');
  const a = w.attempt('base-q001');
  assert.deepEqual(
    [a.outcome, a.signal, a.seconds, a.hints, a.mistake, a.backgrounds, a.action, a.error_open],
    ['open', 'background', 60, 2, true, 1, 'mistake', false],
  );
  const j = w.calls[0].args.p_journey;
  assert.deepEqual([j.entry, j.signal, j.platform, j.version, j.pending, j.failures], ['direct', 'background', 'web', '1.2.3', 1, 2]);
  assert.deepEqual(j.days, ['2026-12-20']);
  // Nothing identifying: only the listed keys, no owner nor session.
  assert.doesNotMatch(JSON.stringify(w.calls[0].args), /guest-1|http|@/);
  // pagehide after visibilitychange is the same departure.
  w.journey.background();
  await w.journey.flush();
  assert.equal(w.attempt('base-q001').backgrounds, 1);
  // Closed by the system, opened again next day: a return, not an abandon.
  w.clock.at += 86400000;
  w.page();
  w.engine.restore({ questId: 'base-q001' });
  w.engine.resume();
  w.journey.background();
  await w.journey.flush();
  assert.deepEqual([w.attempt('base-q001').outcome, w.attempt('base-q001').resumes], ['open', 1]);
  assert.deepEqual(w.calls.at(-1).args.p_journey.days, ['2026-12-20', '2026-12-21']);
}
{
  // Win, confirmed abandon and replaced attempt are three different ends.
  const w = world();
  w.play('base-q001');
  w.engine.complete();
  assert.equal(w.timers.length, 1, 'an end schedules one call');
  w.timers.pop()();
  await w.journey.flush();
  assert.equal(w.attempt('base-q001').outcome, 'won');
  assert.equal(w.journey.snapshot().items.length, 0, 'an acknowledged end leaves the device');
  w.play('base-q002');
  w.engine.abandon();
  w.engine.clear();
  await w.journey.flush();
  assert.equal(w.attempt('base-q002').outcome, 'abandoned');
  w.play('base-q003');
  w.play('base-q004');
  await w.journey.flush();
  assert.equal(w.attempt('base-q003').outcome, 'replaced');
  assert.equal(w.attempt('base-q004').outcome, 'open');
  // A finished attempt restored later is not counted again.
  w.engine.complete();
  await w.journey.flush();
  const calls = w.calls.length;
  w.page();
  w.engine.restore({ questId: 'base-q004' });
  assert.equal(w.journey.snapshot()?.items.length ?? 0, 0);
  assert.equal(w.calls.length, calls);
}
{
  // Offline: kept with the same revision, sent once back, never counted twice.
  const w = world();
  w.answer = { data: null, error: { message: 'offline' } };
  w.play('base-q001');
  w.engine.complete();
  w.journey.background();
  await w.journey.flush();
  const first = w.attempt('base-q001');
  w.page();
  w.answer = { data: true, error: null };
  await w.journey.flush();
  const again = w.attempt('base-q001');
  assert.deepEqual([again.id, again.rev, again.outcome], [first.id, first.rev, 'won'], 'same revision when repeated');
  const calls = w.calls.length;
  await w.journey.flush();
  assert.equal(w.calls.at(-1).args.p_attempts.length, 0);
  assert.equal(w.calls.length, calls + 1);
}
{
  // No guest session: the first steps wait on the device; the journal never opens one.
  const w = world();
  w.owner = null;
  w.play('base-q001');
  w.journey.background();
  await w.journey.flush();
  assert.equal(w.calls.length, 0);
  assert.ok(w.storage.getItem(GUEST_JOURNEY_KEY));
  w.owner = 'guest-1';
  await w.journey.flush();
  assert.equal(w.attempt('base-q001').signal, 'background');
  // Another identity on this device does not receive the past of the previous one.
  w.journey.foreground();
  w.owner = 'guest-2';
  await w.journey.flush();
  assert.equal(w.calls.at(-1).args.p_attempts.length, 0);
}
{
  // An error counts as a technical stop only while the player did not act again.
  const w = world();
  w.play('base-q001');
  w.journey.error('script');
  w.journey.background();
  await w.journey.flush();
  assert.deepEqual([w.attempt('base-q001').error_open, w.attempt('base-q001').error, w.attempt('base-q001').signal], [true, 'script', 'background']);
  w.journey.foreground();
  w.engine.updateBoard([[1]]);
  w.journey.background();
  await w.journey.flush();
  assert.deepEqual([w.attempt('base-q001').error_open, w.attempt('base-q001').error], [false, 'script']);
  // A synchronisation problem never claims to have stopped the game.
  w.journey.foreground();
  w.journey.error('sync');
  w.journey.background();
  await w.journey.flush();
  assert.equal(w.attempt('base-q001').error_open, false);
  assert.equal(w.calls.at(-1).args.p_journey.error, 'sync');
}
{
  // Opposition, account and QA: nothing kept, nothing sent.
  const w = world();
  w.play('base-q001');
  w.optOut = true;
  w.journey.background();
  await w.journey.flush();
  assert.equal(w.storage.getItem(GUEST_JOURNEY_KEY), null);
  assert.equal(w.calls.length, 0);
  w.optOut = false;
  w.mode = 'off';
  w.engine.updateBoard([[1]]);
  assert.equal(w.storage.getItem(GUEST_JOURNEY_KEY), null);
  w.mode = 'guest';
  w.play('base-q002');
  w.mode = 'account';
  w.engine.updateBoard([[2]]);
  assert.equal(w.storage.getItem(GUEST_JOURNEY_KEY), null);
}
{
  // A server without the function, a refused payload, a full storage: the game goes on.
  const w = world();
  w.answer = { data: null, error: { code: 'PGRST202' } };
  w.play('base-q001');
  await w.journey.flush();
  await w.journey.flush();
  assert.equal(w.calls.length, 1, 'an unknown function is asked once per page');
  const broken = world();
  broken.storage.setItem = () => {
    throw Error('quota');
  };
  assert.doesNotThrow(() => broken.journey.observe({ attemptId: 'a', questId: 'q', startedAt: 1, state: 'RUNNING' }));
  // Bounded on the device and per call.
  const many = world();
  many.owner = null;
  for (let i = 0; i < 80; i++) many.play('base-q' + i);
  assert.ok(many.journey.snapshot().items.length <= 30);
  many.owner = 'guest-1';
  await many.journey.flush();
  assert.equal(many.calls[0].args.p_attempts.length, 10);
}
{
  // The journal alone never makes a new device look like one that has already played: the
  // first welcome, and the recovery offer of an installed app, still open.
  const storage = memory();
  storage.setItem(GUEST_JOURNEY_KEY, '{}');
  Object.assign(storage, { length: 1, key: () => GUEST_JOURNEY_KEY });
  assert.equal(claimFirstWelcome(storage, new URL('https://lumen.example/')), true);
}
{
  assert.equal(automatedBrowser({ webdriver: true }), true);
  assert.equal(automatedBrowser({ webdriver: false }), false);
  assert.equal(automatedBrowser(undefined), false);
  const win = (href, referrer = '') => ({ location: new URL(href), document: { referrer } });
  const at = 'https://lumen.example/';
  assert.equal(guestEntry(win(at)), 'direct');
  assert.equal(guestEntry(win(at + '?utm_source=player_share')), 'share');
  assert.equal(guestEntry(win(at + '?utm_source=facebook_daily&daily=1')), 'daily');
  assert.equal(guestEntry(win(at + '?utm_source=tiktok')), 'campaign');
  assert.equal(guestEntry(win(at + '?challenge=x')), 'challenge');
  assert.equal(guestEntry(win(at, 'https://search.example/?q=secret')), 'referral');
  assert.equal(guestEntry(win(at, at + 'decouvrir.html')), 'direct');
  assert.equal(guestEntry(win(at), 'android_app'), 'play');
  const own = { type: 'error', error: Error('x'), filename: at + 'src/a.js', target: {} };
  assert.equal(journeyErrorKind(own, 'https://lumen.example'), 'script');
  assert.equal(journeyErrorKind({ ...own, filename: 'chrome-extension://x/a.js' }, 'https://lumen.example'), null);
  assert.equal(journeyErrorKind({ type: 'unhandledrejection', reason: TypeError('Failed to fetch') }), null);
  assert.equal(journeyErrorKind({ type: 'unhandledrejection', reason: TypeError('x is undefined') }), 'script');
}
{
  // Cockpit: catalogue order, denominators, unknown never read as an abandon.
  const quests = new Map([
    ['base-q001', { ordinal: 1 }],
    ['base-q002', { ordinal: 2 }],
    ['planned-x', { ordinal: 7 }],
    ['base-q007', { ordinal: 9 }],
  ]);
  const data = {
    days: 14, profiles: 12, hiddenSuspect: 3, hiddenInternal: 1, quiet: 9, merged: 2, mergedNew: 1,
    d1Due: 11, d1Returned: 4, d7Due: 0, d7Returned: 0, causes: { unknown: 6, abandoned: 1, invented: 2 },
    quests: [
      { quest: 'base-q007', started: 1, won: 1, attempts: 1, observed: 0, stops: {} },
      { quest: 'planned-x', started: 2, won: 1, abandoned: 0, attempts: 2, observed: 1, mistakes: 1, stops: { unknown: 1 } },
      { quest: 'base-q001', started: 12, won: 9, abandoned: 1, attempts: 14, observed: 0, mistakes: 0, medianSeconds: null, stops: { unknown: 2, abandoned: 1 } },
    ],
    list: [{ id: 'p1', name: '<b>Gardien</b>', cause: 'nouveau', lastQuest: 'planned-x', d1: null, d7: null, quests: 1, questsWon: 0, seconds: null }],
  };
  const m = buildGuestJourneysModel(data, quests);
  assert.deepEqual(m.quests.map((q) => q.ordinal), [1, 7, 9]);
  assert.deepEqual(m.quests[0].stopped, { count: 3, of: 12, rate: 25 });
  assert.equal(m.quests[0].mistakes, null, 'not observed is not zero');
  assert.equal(m.quests[1].won.rate, null, 'no rate on a small sample');
  assert.deepEqual(m.d7, { count: 0, of: 0, rate: null }, 'an unfinished cohort has no rate');
  assert.deepEqual(m.causes, [{ key: 'abandoned', count: 1 }, { key: 'unknown', count: 6 }]);
  assert.equal(m.list[0].cause, 'unknown');
  assert.equal(buildGuestJourneysModel(null).available, false);
  const node = { addEventListener() {} };
  const host = { querySelector: () => node, querySelectorAll: () => [] };
  renderGuestJourneys(host, { data, quests });
  assert.match(host.innerHTML, /&lt;b&gt;Gardien/);
  assert.match(host.innerHTML, /cause inconnue 6/);
  assert.doesNotMatch(host.innerHTML, /admin\.activity\./, 'every label exists');
  renderGuestJourneys(host, { failed: true });
  assert.doesNotMatch(host.innerHTML, /<table/);

  const at = (minute) => new Date(Date.UTC(2026, 11, 20, 10, minute)).toISOString();
  const detail = {
    profile: { id: 'p1', name: 'Gardien-1', measured: true, entry: 'direct', shownAt: at(0), createdAt: at(1), lastAt: at(30), mergedAt: at(20), merged: 'new',
      lastScreen: 'account', lastAction: 'signup', platform: 'web', version: '1.2.3', cause: 'interrupted', error: 'sync', errorAt: at(9), pending: 1, failures: 2, days: ['2026-12-20'] },
    attempts: [
      { quest_id: 'base-q002', kind: 'new', started_at: at(8), last_at: at(12), cause: 'interrupted', observed: true, as_guest: true, seconds: 75, hints: 2, verifies: 0, resumes: 1, mistake: true, action: 'hint' },
      { quest_id: 'base-q001', kind: 'unknown', started_at: at(2), last_at: at(2), won_at: at(5), cause: 'won', observed: false, as_guest: true },
    ],
    steps: [{ step: 'invite_shown', detail: 'constellation', first_at: at(15), hits: 1 }, { step: 'request_result', detail: 'unreachable', first_at: at(17), hits: 2 }],
  };
  assert.deepEqual(buildGuestTimeline(detail).map((e) => e.kind), ['shown', 'created', 'started', 'ended', 'started', 'error', 'ended', 'step', 'step', 'merged', 'last']);
  renderGuestJourneys(host, { detail, quests });
  assert.match(host.innerHTML, /1 min 15 de jeu · 2 indice\(s\)/);
  assert.match(host.innerHTML, /détail non mesuré/);
  assert.doesNotMatch(host.innerHTML, /admin\.activity\./);
  renderGuestJourneys(host, { detail: {}, quests });
  assert.match(host.innerHTML, /n’est plus disponible/);

  // Every closed list has its label in each language (the keys are built at render).
  for (const locale of ['fr', 'en', 'es']) {
    const { default: words } = await import(`../src/ui/locales/${locale}/admin-activity.js`);
    const keys = [
      ...JOURNEY_CAUSES.map((v) => 'gjCause_' + v),
      ...JOURNEY_SCREENS.map((v) => 'gjScreen_' + v),
      ...JOURNEY_ACTIONS.map((v) => 'gjAction_' + v),
      ...JOURNEY_ERRORS.map((v) => 'gjError_' + v),
      ...FUNNEL_STEPS.map((v) => 'gjStep_' + v),
      ...['direct', 'install', 'play', 'share', 'invite', 'challenge', 'daily', 'mini_puzzle', 'campaign', 'referral', 'unknown'].map((v) => 'gjEntry_' + v),
      ...['web', 'android_app', 'ios_pwa'].map((v) => 'gjPlatform_' + v),
    ];
    for (const key of keys) assert.equal(typeof words['admin.activity.' + key], 'string', locale + ' ' + key);
  }
  // The server accepts exactly the lists of the client.
  const sql = readFileSync('supabase/migrations/20261226090000_guest_journeys_1504.sql', 'utf8').replace(/\s+/g, '');
  const listed = (values) => values.map((v) => `'${v}'`).join(',');
  for (const values of [JOURNEY_SCREENS, JOURNEY_ACTIONS, JOURNEY_ERRORS]) assert.equal(sql.split(listed(values)).length, 3);
}
console.log('guest journey #1504: ok');
