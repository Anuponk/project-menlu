import assert from 'node:assert/strict';
import {
  SOCIAL_NOTIFICATIONS_KEY,
  ACCEPTED_TTL_MS,
  emptyNotificationState,
  readNotificationState,
  writeNotificationState,
  trackFriendships,
  deriveSocialEvents,
  unseenAcceptedCount,
  markSeen,
  relativeTime,
  createSocialNotifications,
  podiumMove,
  dismissNotification,
  recordHistory,
  readHistory,
  forgetNotificationHistory,
  HISTORY_MAX,
  HISTORY_TTL_MS,
  activeNotifications,
  isDismissSwipe,
  DISMISS_SWIPE_MIN,
} from '../src/ui/social-notifications.js';
import { createTranslator } from '../src/ui/i18n.js';
const { t } = createTranslator({ locale: 'fr' });
const en = createTranslator({ locale: 'en' }).t;

// #898 (Lot 4, PR B): notifications derived from existing reads, no double count.
const NOW = Date.parse('2026-11-21T12:00:00Z');
const memory = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    map: m,
  };
};

// #1388: server-confirmed adventure alerts reuse the same read/dismiss semantics.
{
  const valid = { id: '18', adventureId: 'published', newPlace: null, at: new Date(NOW).toISOString() };
  const events = deriveSocialEvents({
    podium: [valid, valid, { ...valid, id: '19', adventureId: 'not-published' }],
    adventureName: (id) => (id === 'published' ? 'Premières lueurs' : null),
    now: NOW,
    t,
  });
  assert.equal(events.length, 1, 'deduplication and only known destinations');
  assert.equal(events[0].text, 'Tu viens de sortir du podium de Premières lueurs');
  assert.deepEqual(events[0].target, { type: 'adventure-podium', id: 'published' });
  assert.equal(deriveSocialEvents({podium:[{...valid,newPlace:3}],adventureName:()=> 'Premières lueurs',t})[0].text,
    'Tu passes à la place n°3 dans Premières lueurs');
  assert.equal(deriveSocialEvents({podium:[{...valid,newPlace:4}],adventureName:()=> 'Premières lueurs',t}).length, 0);
  assert.equal(unseenAcceptedCount(events), 1);
  assert.equal(unseenAcceptedCount(events, markSeen(emptyNotificationState(), events).seen), 0);
  assert.equal(activeNotifications(events, dismissNotification(emptyNotificationState(),events, events[0].id).dismissed).length, 0);
}

// Storage: per account, tolerant of corruption, bounded.
const st = memory();
assert.deepEqual(readNotificationState(st, 'a'), emptyNotificationState());
st.setItem(SOCIAL_NOTIFICATIONS_KEY + ':a', '{oops');
assert.deepEqual(
  readNotificationState(st, 'a'),
  emptyNotificationState(),
  'corrupt storage resets',
);
st.setItem(
  SOCIAL_NOTIFICATIONS_KEY + ':a',
  JSON.stringify({
    version: 1,
    baseline: true,
    outgoing: ['x', 3],
    accepted: [{ nickname: 'X', at: 1 }, { bad: 1 }],
    seen: ['id', null],
  }),
);
assert.deepEqual(readNotificationState(st, 'a'), {
  version: 1,
  baseline: true,
  outgoing: ['x'],
  accepted: [{ nickname: 'X', at: 1 }],
  seen: ['id'],
});
assert.deepEqual(
  readNotificationState(st, 'b'),
  emptyNotificationState(),
  'another account sees nothing',
);
assert.deepEqual(readNotificationState(st, null), emptyNotificationState(), 'guests have no state');
writeNotificationState(st, null, { x: 1 });
assert.equal(st.map.size, 1, 'guests never write');

// Acceptance detection: silent baseline, then outgoing → friends.
let s = trackFriendships(
  emptyNotificationState(),
  [
    { nickname: 'Old', state: 'friends', since: '2026-01-01T00:00:00Z' },
    { nickname: 'Cy', state: 'outgoing', since: '2026-11-20T00:00:00Z' },
  ],
  NOW,
);
assert.equal(s.baseline, true);
assert.deepEqual(s.accepted, [], 'first observation never floods old friendships');
assert.deepEqual(s.outgoing, ['cy']);
s = trackFriendships(
  s,
  [
    { nickname: 'Old', state: 'friends' },
    { nickname: 'Cy', state: 'friends', since: '2026-11-21T11:00:00Z' },
  ],
  NOW,
);
assert.deepEqual(
  s.accepted,
  [{ nickname: 'Cy', at: Date.parse('2026-11-21T11:00:00Z') }],
  'acceptance noticed once',
);
assert.deepEqual(s.outgoing, []);
assert.deepEqual(
  trackFriendships(s, [{ nickname: 'Cy', state: 'friends' }], NOW).accepted.length,
  1,
  'no duplicate on refresh',
);
assert.deepEqual(trackFriendships(s, [], NOW).accepted, [], 'a removed friend leaves no ghost');
assert.deepEqual(
  trackFriendships(s, [{ nickname: 'Cy', state: 'friends' }], NOW + ACCEPTED_TTL_MS + 1).accepted,
  [],
  'old acceptances expire',
);
const declined = trackFriendships(
  { ...emptyNotificationState(), baseline: true, outgoing: ['zoe'] },
  [],
  NOW,
);
assert.deepEqual(declined.accepted, [], 'a declined request is not an acceptance');

// Derivation, ordering and deduplication.
const events = deriveSocialEvents({
  t,
  now: NOW,
  questLabel: (r) => 'Quête ' + r.puzzle_id,
  friends: [
    { nickname: 'Ana', state: 'incoming', since: '2026-11-21T10:00:00Z' },
    { nickname: 'Bo', state: 'outgoing' },
    { nickname: 'Old', state: 'friends' },
  ],
  received: [
    {
      challenge_id: 'c1',
      sender: 'Ana',
      puzzle_id: 12,
      created_at: '2026-11-21T09:00:00Z',
      status: 'pending',
    },
    { challenge_id: 'c2', sender: 'Ana', status: 'completed' },
    {
      challenge_id: 'c1',
      sender: 'Ana',
      puzzle_id: 12,
      created_at: '2026-11-21T09:00:00Z',
      status: 'pending',
    },
  ],
  sent: [
    {
      challenge_id: 'm1',
      puzzle_id: 7,
      unread_count: 1,
      created_at: '2026-11-20T00:00:00Z',
      participants: [{ name: 'Bo', status: 'completed', completed_at: '2026-11-21T11:30:00Z' }],
    },
    { challenge_id: 'm2', unread_count: 0 },
  ],
  accepted: s.accepted,
});
assert.deepEqual(
  events.map((e) => e.kind),
  ['challenge-result', 'friend-accepted', 'friend-request', 'challenge-received'],
  'newest first (result dated by completed_at), one per source item',
);
assert.equal(events.find((e) => e.kind === 'challenge-received').text, 'Ana te défie · Quête 12');
assert.equal(
  events.find((e) => e.kind === 'challenge-result').text,
  'Bo a terminé ton défi · Quête 7',
);
assert.deepEqual(events.find((e) => e.kind === 'challenge-result').target, {
  type: 'my-challenges',
  id: 'm1',
});
assert.deepEqual(events.find((e) => e.kind === 'challenge-received').target, {
  type: 'challenge',
  id: 'c1',
});
assert.equal(
  events.some((e) => JSON.stringify(e).includes('@')),
  false,
  'nicknames only, no email',
);
assert.equal(
  deriveSocialEvents({ t, sent: [{ challenge_id: 'm3', unread_count: 3, participants: [] }] })[0]
    .text,
  '3 nouveaux résultats sur ton défi',
);

// Counting: only unseen acceptances are extra (the rest is #35's counters).
assert.equal(unseenAcceptedCount(events, []), 1);
const seen = markSeen(s, events);
assert.equal(unseenAcceptedCount(events, seen.seen), 0);
assert.deepEqual(
  markSeen({ ...s, seen: ['gone'] }, events, []).seen,
  [],
  'ids of vanished items are forgotten',
);
assert.equal(relativeTime(NOW - 30000, NOW, t), 'à l’instant');
assert.equal(relativeTime(NOW - 5 * 60000, NOW, t), 'il y a 5 min');
assert.equal(relativeTime(NOW - 3 * 3600000, NOW, t), 'il y a 3 h');
assert.equal(relativeTime(NOW - 3 * 86400000, NOW, t), 'il y a 3 j');
assert.equal(
  deriveSocialEvents({ t: en, friends: [{ nickname: 'Ana', state: 'incoming' }] })[0].text,
  'Ana wants to be your friend',
  'English copy',
);

// Controller: guest, reconnection, failure keeps the last list, account isolation.
let owner = null,
  friends = [{ nickname: 'Cy', state: 'outgoing' }],
  fail = false,
  calls = 0,
  changes = 0;
const store = memory();
const ctl = createSocialNotifications({
  t,
  storage: store,
  getOwner: () => owner,
  now: () => NOW,
  minInterval: 30000,
  fetchFriends: async () => {
    calls++;
    if (fail) throw Error('offline');
    return friends;
  },
  fetchInbox: async () => ({ received: [], sent: [] }),
  fetchSent: async () => [],
  onChange: () => changes++,
});
assert.deepEqual(await ctl.refresh(), []);
assert.equal(ctl.status(), 'guest');
assert.equal(calls, 0, 'no read for guests');
owner = 'u1';
await ctl.refresh();
assert.equal(calls, 1);
await ctl.refresh();
assert.equal(calls, 1, 'throttled');
friends = [{ nickname: 'Cy', state: 'friends', since: '2026-11-21T11:59:00Z' }];
await ctl.refresh({ force: true });
assert.equal(ctl.extraCount(), 1, 'acceptance adds one badge unit');
fail = true;
await ctl.refresh({ force: true });
assert.equal(ctl.status(), 'stale');
assert.equal(ctl.events().length, 1, 'offline keeps the last known list');
fail = false;
ctl.markAllSeen();
assert.equal(ctl.extraCount(), 0, 'reading clears the extra unit');
await ctl.refresh({ force: true });
assert.equal(ctl.extraCount(), 0, 'read state survives a refresh');
owner = 'u2';
assert.equal(ctl.extraCount(), 0, 'another account never inherits the count');
assert(changes > 0);

// #1101 (V2): consulted or swiped notifications leave the active list and the bell without
// touching their object; a new event (new id) is active again; V1 never sees the field.
{
  const ev = [
    { id: 'friend-request:ana:1', kind: 'friend-request' },
    { id: 'challenge-received:c1', kind: 'challenge-received' },
  ];
  let st = dismissNotification(emptyNotificationState(), ev, 'friend-request:ana:1');
  assert.deepEqual(st.dismissed, ['friend-request:ana:1']);
  assert.deepEqual(
    activeNotifications(ev, st.dismissed).map((e) => e.id),
    ['challenge-received:c1'],
  );
  st = dismissNotification(st, ev, 'challenge-received:c1');
  assert.equal(activeNotifications(ev, st.dismissed).length, 0, 'zero active → neutral bell');
  const later = [...ev, { id: 'challenge-result:m1:1', kind: 'challenge-result' }];
  assert.deepEqual(
    activeNotifications(later, st.dismissed).map((e) => e.id),
    ['challenge-result:m1:1'],
    'a new notification is active',
  );
  assert.deepEqual(
    dismissNotification(st, [later[2]], 'challenge-result:m1:1').dismissed,
    ['challenge-result:m1:1'],
    'stale ids are forgotten (bounded)',
  );
  assert.equal(isDismissSwipe(-DISMISS_SWIPE_MIN, 0), true);
  assert.equal(isDismissSwipe(DISMISS_SWIPE_MIN + 10, 5), true);
  assert.equal(isDismissSwipe(-(DISMISS_SWIPE_MIN - 1), 0), false, 'a short stroke is a tap');
  assert.equal(isDismissSwipe(-80, 70), false, 'a scroll is not a swipe');
  const store = memory();
  store.setItem(
    SOCIAL_NOTIFICATIONS_KEY + ':v1',
    JSON.stringify({ version: 1, baseline: true, outgoing: [], accepted: [], seen: ['x'] }),
  );
  assert.equal(
    'dismissed' in readNotificationState(store, 'v1'),
    false,
    'V1 state keeps its shape',
  );
  store.setItem(
    SOCIAL_NOTIFICATIONS_KEY + ':v2',
    JSON.stringify({
      version: 1,
      baseline: true,
      outgoing: [],
      accepted: [],
      seen: [],
      dismissed: ['a', 4],
    }),
  );
  assert.deepEqual(readNotificationState(store, 'v2').dismissed, ['a']);
  let v2 = false,
    opened = [],
    changed = 0;
  const inbox = {
    received: [
      { challenge_id: 'c9', sender: 'Ana', created_at: '2026-11-21T09:00:00Z', status: 'pending' },
    ],
  };
  const c2 = createSocialNotifications({
    t,
    storage: store,
    getOwner: () => 'v2',
    now: () => NOW,
    dismissible: () => v2,
    fetchFriends: async () => [
      { nickname: 'Bo', state: 'incoming', since: '2026-11-21T10:00:00Z' },
    ],
    fetchInbox: async () => inbox,
    fetchSent: async () => [],
    open: (e) => opened.push(e.id),
    onChange: () => changed++,
  });
  await c2.refresh({ force: true });
  assert.equal(c2.activeCount(), 2);
  c2.dismiss('challenge-received:c9');
  assert.equal(c2.activeCount(), 1, 'dismissed without opening');
  assert.deepEqual(opened, [], 'nothing accepted or opened');
  assert.equal(inbox.received[0].status, 'pending', 'the challenge itself is untouched');
  await c2.refresh({ force: true });
  assert.equal(c2.activeCount(), 1, 'a refresh keeps it aside');
  c2.dismiss('unknown');
  assert.equal(c2.activeCount(), 1);
  assert(changed > 0);
}
// #1101: a reload reads before the session is known. Once the account is known the
// V2 bell calls syncOwner(), which reads it at once (no interval wait); another
// account starts from an empty list.
{
  let who = null,
    reads = 0;
  const c3 = createSocialNotifications({
    t,
    storage: memory(),
    getOwner: () => who,
    now: () => NOW,
    minInterval: 30000,
    dismissible: () => true,
    fetchFriends: async () => {
      reads++;
      return [{ nickname: who, state: 'incoming', since: '2026-11-21T10:00:00Z' }];
    },
    fetchInbox: async () => ({ received: [], sent: [] }),
    fetchSent: async () => [],
  });
  await c3.refresh();
  assert.equal(c3.status(), 'guest');
  c3.syncOwner();
  assert.equal(reads, 0, 'still no read for a guest');
  who = 'a1';
  c3.syncOwner();
  await c3.refresh();
  assert.equal(reads, 1, 'the known account is read once, without waiting for the interval');
  assert.equal(c3.activeCount(), 1);
  c3.syncOwner();
  assert.equal(reads, 1, 'same account: no extra read');
  who = 'b2';
  c3.syncOwner();
  assert.equal(c3.activeCount(), 0, 'another account never shows the previous list');
  await c3.refresh();
  assert.equal(reads, 2);
  assert.equal(c3.events()[0].text.includes('b2'), true);
}
// #1415: an answer to a report becomes one bell notification, named by the date of the
// latest unread answer, counted once, gone when there is none, re-derived offline.
{
  const tr = (k, p) => k + (p?.count !== undefined ? ':' + p.count : '');
  const none = deriveSocialEvents({ reportReply: null, t: tr });
  assert.equal(none.length, 0);
  assert.equal(deriveSocialEvents({ reportReply: { unread: 0, latestAt: '2026-12-22T08:00:00Z' }, t: tr }).length, 0);
  assert.equal(deriveSocialEvents({ reportReply: { unread: 2, latestAt: 'later' }, t: tr }).length, 0, 'no date, no event');
  const [reply] = deriveSocialEvents({ reportReply: { unread: 2, latestAt: '2026-12-22T08:00:00Z' }, t: tr });
  assert.deepEqual(
    { id: reply.id, kind: reply.kind, text: reply.text, target: reply.target, at: reply.at },
    { id: 'report-reply:2026-12-22T08:00:00Z', kind: 'report-reply', text: 'social.event.reportReply:2', target: { type: 'my-reports' }, at: Date.parse('2026-12-22T08:00:00Z') },
  );
  assert.equal(unseenAcceptedCount([reply], []), 1, 'counted on the V1 bell until seen');
  assert.equal(unseenAcceptedCount([reply], [reply.id]), 0);
  // recompute: no network, uses the last reads and the current summary.
  let summary = null, reads = 0;
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const c = createSocialNotifications({ t: tr, storage, getOwner: () => 'me', now: () => 1e12,
    fetchFriends: async () => (reads++, []), fetchInbox: async () => ({ received: [] }), fetchSent: async () => [],
    reportReply: () => summary });
  assert.deepEqual(c.recompute(), [], 'nothing before the first read');
  await c.refresh();
  summary = { unread: 1, latestAt: '2026-12-22T08:00:00Z' };
  assert.deepEqual(c.recompute().map((e) => e.kind), ['report-reply']);
  summary = null;
  assert.deepEqual(c.recompute(), []);
  assert.equal(reads, 1, 'recompute never reads the network');
}
// #1416: « Déjà lues », per account and per device: newest first, 50 entries, 30 days,
// one copy per id, hidden while the same notification is active again, read back as
// stored, forgotten on sign-out for that account only.
{
  const day = 24 * 3600 * 1000, now = 100 * day;
  const ev = (i) => ({ id: 'challenge-received:c' + i, kind: 'challenge-received', text: 'Défi ' + i, at: i, target: { type: 'challenge', id: 'c' + i } });
  let st = emptyNotificationState();
  for (let i = 0; i < HISTORY_MAX + 5; i++) st = recordHistory(st, ev(i), now - (HISTORY_MAX + 5 - i));
  assert.equal(st.history.length, HISTORY_MAX);
  assert.equal(st.history[0].id, 'challenge-received:c' + (HISTORY_MAX + 4), 'newest read first');
  st = recordHistory(st, ev(10), now);
  assert.equal(st.history.filter((h) => h.id === ev(10).id).length, 1, 'one copy per id');
  assert.equal(st.history[0].id, ev(10).id);
  assert.deepEqual(st.history[0].target, { type: 'challenge', id: 'c10' });
  assert.equal(readHistory(st, [], now + HISTORY_TTL_MS + 1).length, 0, 'gone after 30 days');
  assert.equal(readHistory(st, [ev(10)], now).some((h) => h.id === ev(10).id), false, 'active again: not in the history');
  assert.equal(readHistory({ ...st, dismissed: [ev(10).id] }, [ev(10)], now).some((h) => h.id === ev(10).id), true);
  const mem = new Map(), storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  writeNotificationState(storage, 'a', { ...st, seen: ['x'] });
  writeNotificationState(storage, 'b', st);
  assert.equal(readNotificationState(storage, 'a').history.length, HISTORY_MAX, 'read back');
  forgetNotificationHistory(storage, 'a');
  assert.equal(readNotificationState(storage, 'a').history, undefined, 'sign-out forgets it');
  assert.deepEqual(readNotificationState(storage, 'a').seen, ['x'], 'and keeps the read state');
  assert.equal(readNotificationState(storage, 'b').history.length, HISTORY_MAX, 'another account keeps its own');
  // A corrupted entry is dropped, never shown.
  mem.set('lumenSocialNotificationsV1:c', JSON.stringify({ version: 1, history: [{ id: 1 }, { id: 'x', kind: 'k', text: 't', read: 1 }] }));
  assert.equal(readNotificationState(storage, 'c').history.length, 1);
}
// #1413: podium moves on adventures and chapters: entering, moving up, first place,
// down and out; the arrow and its accessible name; the older move of one ranking is
// marked out of date; a #1388 alert stays a move down; malformed moves are ignored.
{
  const tr = createTranslator({ locale: 'fr' }).t ?? ((k) => k);
  const base = { at: '2026-12-22T07:24:00Z' };
  assert.deepEqual(podiumMove({ ...base, id: 'm1', scope: 'chapter', chapterId: 'chapter-01', oldPlace: null, newPlace: 2 }),
    { scope: 'chapter', group: 'chapter-01', previous: 4, next: 2, direction: 'up' });
  assert.equal(podiumMove({ ...base, id: 'm2', adventureId: 'a', oldPlace: 2, newPlace: 2 }), null, 'no move');
  assert.equal(podiumMove({ ...base, id: 'm3', adventureId: 'a', oldPlace: 2, newPlace: 7 }), null);
  assert.equal(podiumMove({ ...base, id: 'x', adventureId: 'a', oldPlace: 2, newPlace: 1 }), null, 'bad id');
  assert.equal(podiumMove({ ...base, id: '4', adventureId: 'a', newPlace: 1 }), null, 'a #1388 alert is never a rise');
  assert.equal(podiumMove({ ...base, id: '4', adventureId: 'a', newPlace: 2 }).direction, 'down');
  const names = { adventureName: (id) => (id === 'a' ? 'Premières lueurs' : null), chapterName: (id) => (id === 'chapter-01' ? 'Chapitre I · Le Ciel réel' : null) };
  const ev = deriveSocialEvents({ ...names, t: tr, podium: [
    { id: 'm10', scope: 'adventure', adventureId: 'a', at: '2026-12-22T07:29:00Z', oldPlace: 2, newPlace: 1 },
    { id: 'm9', scope: 'adventure', adventureId: 'a', at: '2026-12-22T07:24:00Z', oldPlace: 1, newPlace: 2 },
    { id: 'm8', scope: 'chapter', chapterId: 'chapter-01', at: '2026-12-22T07:20:00Z', oldPlace: null, newPlace: 3 },
    { id: 'm7', scope: 'chapter', chapterId: 'chapter-01', at: '2026-12-22T07:00:00Z', oldPlace: 3, newPlace: null },
    { id: 'm6', scope: 'chapter', chapterId: 'chapter-99', at: '2026-12-22T07:00:00Z', oldPlace: 3, newPlace: 2 },
  ] });
  assert.deepEqual(ev.map((e) => [e.id, e.move, e.target.type]), [
    ['adventure-podium:m10', 'up', 'adventure-podium'],
    ['adventure-podium:m8', 'up', 'chapter-podium'],
  ], '#1509: one card per ranking, its newest move; unknown chapter dropped');
  assert.equal(ev[0].text, 'Tu prends la 1re place de Premières lueurs');
  assert.equal(ev[1].text, 'Tu entres sur le podium de Chapitre I · Le Ciel réel : place n°3');
  assert.equal(deriveSocialEvents({ ...names, t: tr, podium: [{ id: 'm1', adventureId: 'a', at: base.at, oldPlace: 3, newPlace: 2 }] })[0].text,
    'Tu montes à la place n°2 dans Premières lueurs');
}
// #1509: one card and one unread per ranking whatever the number of moves; reading or
// setting it aside holds until a really newer move, even when answers arrive out of order.
{
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const move = (n, oldPlace, newPlace, adventureId = 'a') => ({ id: 'm' + n, scope: 'adventure', adventureId, at: new Date(Date.UTC(2026, 11, 26, 8, n)).toISOString(), oldPlace, newPlace });
  let podium = [];
  const make = () => createSocialNotifications({ doc: null, t: (k, v) => k + (v?.rank ?? ''), storage, getOwner: () => 'u', dismissible: () => true,
    fetchFriends: async () => [], fetchInbox: async () => ({ received: [] }), fetchSent: async () => [], fetchPodium: async () => podium,
    adventureName: (id) => id, now: () => Date.UTC(2026, 11, 26, 9) });
  let hub = make();
  const see = async (rows) => { podium = rows; await hub.refresh({ force: true }); return [hub.extraCount(), hub.activeCount(), hub.events().map((e) => e.id + e.text)]; };
  // 1 → 2 → 1 → 2 without reading, in any order, then after a reload.
  const swing = [move(1, 1, 2), move(2, 2, 1), move(3, 1, 2)];
  const once = [1, 1, ['adventure-podium:m3social.event.podiumDrop2']];
  assert.deepEqual(await see(swing), once);
  assert.deepEqual(await see([swing[2], swing[0], swing[1], swing[2]]), once, 'order and duplicates do not matter');
  hub = make();
  assert.deepEqual(await see(swing), once, 'same after a reload');
  // Read: neither an older move received late, nor a partial answer, lights it again.
  hub.markAllSeen();
  assert.equal(hub.extraCount(), 0);
  assert.equal((await see(swing.slice(0, 2)))[0], 0, 'a late answer without the newest move is not new');
  assert.equal((await see(swing))[0], 0, 'nor the same move when it comes back');
  // A new move back to the first rank is new, immediately.
  assert.deepEqual(await see([...swing, move(4, 2, 1)]), [1, 1, ['adventure-podium:m4social.event.podiumFirst1']]);
  // Another ranking keeps its own card, read state and count.
  assert.deepEqual((await see([...swing, move(4, 2, 1), move(5, 4 - 1, 2, 'b')])).slice(0, 2), [2, 2]);
  hub.dismiss('adventure-podium:m4');
  assert.equal(hub.activeCount(), 1, 'the other ranking stays');
  hub = make();
  assert.deepEqual((await see([...swing, move(5, 3, 2, 'b')])).slice(1, 2), [1], 'set aside: an older move does not come back');
  assert.equal((await see([...swing, move(4, 2, 1), move(5, 3, 2, 'b'), move(6, 1, 2)]))[1], 2, 'a newer one does');
  // Leaving the podium replaces the earlier rise of the same ranking.
  assert.deepEqual((await see([move(7, 2, 3), move(8, 3, null)]))[2], ['adventure-podium:m8social.event.podiumExit4']);
}
// #1509 (recette du 30/12): « Déjà lues » kept one entry per podium move, including the
// moves set aside before the grouping was delivered. One entry per ranking, its newest
// move, none while the ranking has an active card; other kinds untouched; nothing erased.
{
  const now = Date.UTC(2026, 11, 30, 6);
  const podiumEntry = (n, adventureId, read, type = 'adventure-podium') => ({ id: 'adventure-podium:m' + n, kind: 'adventure-podium', text: 'Podium ' + n,
    at: Date.UTC(2026, 11, 20 + n), read, move: n % 2 ? 'down' : 'up', target: { type, id: adventureId } });
  const legacy = { ...emptyNotificationState(), history: [
    podiumEntry(1, 'a', now - 9000), podiumEntry(3, 'a', now - 8000), podiumEntry(2, 'a', now - 7000),
    podiumEntry(4, 'b', now - 6000), podiumEntry(5, 'ch1', now - 5000, 'chapter-podium'), podiumEntry(6, 'a', now - 4000, 'chapter-podium'),
    { id: 'friend-accepted:x:1', kind: 'friend-accepted', text: 'Ami', at: 1, read: now - 3000 },
  ] };
  const ids = (list) => list.map((h) => h.id).sort();
  assert.deepEqual(ids(readHistory(legacy, [], now)),
    ['adventure-podium:m3', 'adventure-podium:m4', 'adventure-podium:m5', 'adventure-podium:m6', 'friend-accepted:x:1'],
    'one entry per ranking (adventure and chapter apart), the newest move');
  const active = [{ id: 'adventure-podium:m9', kind: 'adventure-podium', group: 'adventure:a', order: 'x', at: now, text: 'now' }];
  assert.equal(readHistory(legacy, active, now).some((h) => h.target?.type === 'adventure-podium' && h.target.id === 'a'), false,
    'the active card of that ranking says it all');
  assert.equal(readHistory({ ...legacy, dismissed: ['adventure-podium:m9'] }, active, now).some((h) => h.id === 'adventure-podium:m3'), true,
    'once that card is set aside, its ranking keeps one history entry');
  const recorded = recordHistory(legacy, { ...active[0], target: { type: 'adventure-podium', id: 'a' }, move: 'up' }, now);
  assert.deepEqual(recorded.history.filter((h) => h.target?.type === 'adventure-podium' && h.target.id === 'a').map((h) => h.id), ['adventure-podium:m9'],
    'setting aside a newer move replaces the older entries of that ranking');
  assert.equal(recorded.history.length, legacy.history.length - 2, 'the others are kept');
}
console.log('social notifications tests passed');
