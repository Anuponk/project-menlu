import assert from 'node:assert/strict';
import {
  compatibility,
  coverageLabel,
  exportName,
  favoriteValues,
  sanitizeFavorites,
  capacityStatus,
  crossings,
  csvText,
  sanitizeCrossing,
  uniqueMetrics,
  metricSelection,
  overviewCards,
  parisDate,
  periodFor,
} from '../src/admin/data.js';
import {
  playerDetail,
  playerHeaders,
  playerPlan,
  playerRows,
  recentDays,
  sourceCoverage,
  visiblePlayerName,
} from '../src/admin/views.js';

const asOf = '2026-03-29T22:30:00Z';
const today = parisDate(new Date(asOf));
assert.equal(today, '2026-03-30');
const day = periodFor({ days: 1 }, today);
assert.deepEqual(day, { from: '2026-03-29', until: '2026-03-30', to: '2026-03-29', days: 1 });
assert.equal(periodFor({ days: 'custom', from: '2026-02-29', to: '2026-03-01' }, today), null);
assert.equal(periodFor({ days: 'custom', from: '2026-03-29', to: today }, today), null);
assert.equal(periodFor({ days: 'custom', from: '2025-12-01', to: day.to }, today), null);
assert.deepEqual(metricSelection('purchases', 'difficulty'), { metric: 'purchases', axis: 'date' });

const reading = { metric: 'egress', read_at: asOf, consumed: 50, quota: 100 };
assert.equal(capacityStatus([{ ...reading, projected: 70 }], asOf).color, 'orange');
assert.equal(capacityStatus([{ ...reading, projected: 80 }], asOf).color, 'orange');
assert.equal(capacityStatus([{ ...reading, projected: 80.01 }], asOf).color, 'red');
assert.equal(
  capacityStatus([{ ...reading, read_at: '2026-03-28T22:29:00Z', consumed: 100 }], asOf).color,
  'gray',
);
assert.equal(capacityStatus([reading], asOf).color, 'gray');
const incomplete = overviewCards({ asOf }, day, true);
assert.ok(incomplete.every(({ color }) => color === 'gray'));
const healthy = overviewCards(
  { asOf, availability: { expected: 288, samples: 288, successful: 288, lastWorkerAt: asOf } },
  day,
  true,
);
assert.equal(healthy.find(({ id }) => id === 'availability').color, 'green');

// #1215: thresholds, coverage, freshness and the GitHub supplement.
const uptimeCard = (availability) =>
  overviewCards(
    { asOf, availability: { expected: 288, lastWorkerAt: asOf, ...availability } },
    day,
    true,
  ).find(({ id }) => id === 'availability');
assert.equal(uptimeCard({ samples: 288, successful: 287 }).color, 'orange');
assert.equal(uptimeCard({ samples: 288, successful: 286 }).color, 'orange');
assert.equal(uptimeCard({ samples: 288, successful: 285 }).color, 'red');
assert.equal(uptimeCard({ samples: 1000, expected: 1000, successful: 999 }).color, 'green');
assert.equal(uptimeCard({ samples: 1000, expected: 1000, successful: 998 }).color, 'orange');
assert.equal(uptimeCard({ samples: 1000, expected: 1000, successful: 990 }).color, 'orange');
assert.equal(uptimeCard({ samples: 1000, expected: 1000, successful: 989 }).color, 'red');
assert.equal(uptimeCard({ samples: 274, successful: 274 }).color, 'green');
const sparse = uptimeCard({ samples: 273, successful: 273 });
assert.equal(sparse.color, 'gray');
assert.equal(sparse.value, '—');
assert.equal(sparse.status, 'Couverture insuffisante');
assert.equal(
  uptimeCard({ samples: 288, successful: 288, lastWorkerAt: '2026-03-29T22:09:59Z' }).color,
  'gray',
);
assert.equal(
  uptimeCard({ samples: 288, successful: 288, lastWorkerAt: '2026-03-29T22:10:00Z' }).color,
  'green',
);
assert.equal(uptimeCard({ samples: 288, successful: 288, lastWorkerAt: null }).color, 'gray');
const supplemented = uptimeCard({
  samples: 273,
  successful: 273,
  appoint: { samples: 3, successful: 2, gapSamples: 2, gapFailures: 1 },
});
assert.equal(supplemented.color, 'gray');
assert.match(
  supplemented.detail,
  /273 \/ 288 sondes o2switch · appoint GitHub 3, 1 échec\(s\) hors couverture o2switch/,
);
assert.equal(
  uptimeCard({ samples: 288, successful: 288, appoint: { samples: 0 } }).detail,
  '288 / 288 sondes o2switch',
);
assert.equal(
  overviewCards(
    { asOf, dataStart: '2026-03-01', activity: { current: 1, reference: 9 } },
    day,
    true,
  ).at(-1).color,
  'gray',
);
assert.equal(
  csvText(['Joueur'], [['=1+1'], ['Nom "test"']]),
  '\uFEFF"Joueur"\r\n"\'=1+1"\r\n"Nom ""test"""',
);

// #1209 Joueurs 360°: one row per account, absence of measure is not zero.
const days = Array.from({ length: 7 }, (_, i) => ({ day: '2026-03-' + (24 + i), minutes: i }));
const account = {
  user_id: '00000000-0000-4000-8000-000000000003',
  nickname: 'Lune',
  email: 'lune@example.test',
  premium: { active: false },
  activity: { played: 3, unresolved: 1, wins: 2, knownReplay: 1, replays: 1, minutes30: null },
  days,
  daily: { started: 0, abandoned: 0 },
  commerce: { shop_open: 2, limit_block_new: 1, limit_block_replay: 0, checkout_start: 0 },
  android: null,
  max_quest: 137,
};
const listed = (sources) =>
  playerRows({ window: { until: '2026-03-30T00:00:00+02:00' }, sources, rows: [account] })[0]
    .values;
let values = listed({
  campaign: '2026-03-01',
  commerce: '2026-03-01',
  daily: '2026-03-01',
  native: '2026-03-01',
});
assert.equal(values.length, playerHeaders.length);
assert.equal(playerHeaders[22], 'Min. J0 (incomplet)');
assert.deepEqual(values.slice(16, 23), [0, 1, 2, 3, 4, 5, 6]);
// Highest quest reached: its catalogue number, all-time; empty for a player who never played.
assert.equal(playerHeaders[9], 'Quête max atteinte');
assert.equal(values[9], 137);
assert.equal(playerRows({ rows: [{ ...account, max_quest: null }] })[0].values[9], null);
assert.match(playerDetail({ ...account, max_quest: 137 }), /Quête max atteinte<\/dt><dd>n° 137</);
assert.equal(values[playerHeaders.indexOf('Sans résolution enregistrée')], 1);
// #1494: the sheet says whether the last attempt was a quest or a daily challenge.
const lastPlayed = (lastKind, last = '2026-03-29T10:00:00Z') =>
  playerDetail({ ...account, activity: { ...account.activity, last, lastKind } });
assert.match(lastPlayed('daily'), /Dernière tentative<\/dt><dd>[^<]+ · Défi</);
assert.match(lastPlayed('quest'), /Dernière tentative<\/dt><dd>[^<]+ · Quête</);
assert.doesNotMatch(lastPlayed(undefined), / · (Défi|Quête)</);
assert.doesNotMatch(lastPlayed(null, null), / · (Défi|Quête)</);
assert.ok(lastPlayed('daily').includes('Dernière quête résolue'));
assert.equal(values[playerHeaders.indexOf('Minutes 30 j clos')], null);
assert.equal(values[playerHeaders.indexOf('Défis lancés')], 0);
assert.equal(values[playerHeaders.indexOf('Version Android observée')], 'Non observée');
assert.ok(!values.includes(account.email), 'the list never exports the email');
values = listed({ campaign: '2026-03-01', commerce: '2026-04-01', daily: null, native: null });
assert.equal(values[playerHeaders.indexOf('Ouvertures boutique')], null);
assert.equal(values[playerHeaders.indexOf('Défis lancés')], null);
assert.equal(values[playerHeaders.indexOf('Version Android observée')], null);
assert.deepEqual(
  recentDays(null).map((d) => d.minutes),
  Array(7).fill(null),
);
assert.deepEqual(sourceCoverage({ sources: {} }).commerce, false);
const detail = playerDetail(
  {
    ...account,
    detail: {
      quests: [{ quest: 'q1', attempts: 2, wins: 1, first_win_attempt: 2 }],
      screens: { play: 3 },
    },
  },
  {
    window: { until: '2026-03-30T00:00:00+02:00' },
    sources: { campaign: '2026-03-01', screens: '2026-03-01' },
  },
);
assert.ok(detail.includes('Rang de la 1re résolution') && detail.includes('Jouer'));
assert.ok(detail.includes('incomplet') && detail.includes('Non mesuré'));
assert.ok(!/abandonn[ée]e?s? de campagne/i.test(detail));

// #1378: temporary accounts (guests with an anonymous session) are players, never Premium accounts.
const guest = { ...account, user_id: '00000000-0000-4000-8000-000000001378', nickname: null, email: null, temporary: true };
values = playerRows({ window: { until: '2026-03-30T00:00:00+02:00' }, sources: { campaign: '2026-03-01' }, rows: [guest] })[0].values;
assert.equal(values[0], 'Invité 00000000');
assert.equal(values[playerHeaders.indexOf('Droit')], 'Temporaire');
assert.equal(visiblePlayerName({ user_id: 'abcdef12-0000', nickname: null }), 'Joueur abcdef12');
const guestDetail = playerDetail(guest, { window: { until: '2026-03-30T00:00:00+02:00' }, sources: {} });
assert.ok(guestDetail.includes('>Temporaire<') && guestDetail.includes('Aucun (compte temporaire)') && guestDetail.includes('Première visite'));
assert.ok(detail.includes('>Gratuit<') && detail.includes('lune@example.test') && detail.includes('Inscription'));
assert.deepEqual(
  ['all', 'free', 'premium', 'temporary', 'grant', 'junk'].map((segment) => playerPlan('players', segment)),
  ['everyone', 'free', 'premium', 'temporary', 'everyone', 'everyone'],
);
assert.deepEqual(
  ['all', 'free', 'premium', 'grant', 'temporary'].map((segment) => playerPlan('premium', segment)),
  ['all', 'free', 'premium', 'grant', 'all'],
  'the Premium view never lists temporary accounts',
);

// #1216 explorer: matrix, favourites without player data, bounded export name.
const grid = compatibility();
const cell = (metric, axis) =>
  grid.rows.find((r) => r.key === metric).cells[grid.axes.indexOf(axis)];
assert.equal(cell('players', 'plan'), true);
assert.equal(cell('players', 'platform'), true);
assert.equal(cell('signups', 'plan'), false);
assert.equal(cell('incidents', 'player'), false);
assert.deepEqual(metricSelection('signups', 'plan'), { metric: 'signups', axis: 'date' });
const saved = favoriteValues({
  days: 30,
  metric: 'players',
  axis: 'player',
  focus: '00000000-0000-4000-8000-000000000003',
  query: 'lune@example.test',
  segment: 'premium',
});
assert.ok(!JSON.stringify(saved).includes('0000') && !JSON.stringify(saved).includes('lune'));
assert.deepEqual(
  Object.keys(saved).sort(),
  [
    'axis',
    'compare',
    'days',
    'from',
    'graphics',
    'metric',
    'segment',
    'series',
    'filters',
    'to',
  ].sort(),
);
const restored = sanitizeFavorites([
  { name: 'Tampered', values: { days: 400, metric: 'nope', axis: 'x', focus: 'id', from: 'bad' } },
  null,
  ...Array.from({ length: 20 }, (_, i) => ({ name: 'F' + i, values: { days: 7 } })),
]);
assert.equal(restored.length, 12);
assert.deepEqual(restored[0].values, {
  days: 7,
  metric: 'players',
  axis: 'date',
  compare: true,
  segment: 'all',
  graphics: 'auto',
  from: '',
  to: '',
  series: '',
  filters: {},
});
assert.equal(
  exportName('explorer', { from: '2026-10-24', to: '2026-10-25' }, 'players', 'plan'),
  'lumen-explorer-players-plan-2026-10-24-2026-10-25.csv',
);
assert.equal(exportName('players', null), 'lumen-players.csv');
assert.equal(coverageLabel(0.5), 'Couverture de l’axe 50 %');
assert.equal(coverageLabel(null), null);
// Autumn time change: a 7-day window still has seven civil days.
const autumn = periodFor({ days: 7 }, '2026-10-27');
assert.deepEqual(autumn, { from: '2026-10-20', until: '2026-10-27', to: '2026-10-26', days: 7 });
// Equal civil length for the comparison period across the change.
assert.equal(
  periodFor({ days: 'custom', from: '2026-10-25', to: '2026-10-25' }, '2026-10-27').days,
  1,
);

// #1252: explicit crossings — never the axis, a date, an account, nor more than three.
assert.deepEqual(crossings('players', 'adventure'), [
  'constellation',
  'quest',
  'difficulty',
  'plan',
  'platform',
  'version',
]);
assert.deepEqual(crossings('signups', 'date'), []);
assert.deepEqual(crossings('screens', 'date'), ['screen', 'previous']);
assert.deepEqual(crossings('reminded', 'date'), ['participation']);
assert.deepEqual(
  sanitizeCrossing('players', 'adventure', 'adventure', {
    adventure: 'real-adventure-01',
    player: 'x',
    platform: 'android',
    plan: 'free',
    version: '00000000-0000-4000-8000-000000000003',
    quest: 'q1',
    constellation: 'orion',
  }),
  { series: '', filters: { platform: 'android', plan: 'free', quest: 'q1' } },
);
assert.deepEqual(sanitizeCrossing('players', 'date', 'platform', { platform: 'android' }), {
  series: 'platform',
  filters: {},
});
assert.deepEqual(sanitizeCrossing('shop', 'date', 'platform', { channel: 'web' }), {
  series: '',
  filters: { channel: 'web' },
});
const crossed = favoriteValues({
  metric: 'players',
  axis: 'adventure',
  days: 30,
  series: 'plan',
  filters: { platform: 'android', player: '00000000-0000-4000-8000-000000000003' },
  focus: 'real-adventure-01',
});
assert.equal(crossed.series, 'plan');
assert.deepEqual(crossed.filters, { platform: 'android' });
assert.ok(!JSON.stringify(crossed).includes('real-adventure-01'));
// The Premium right only crosses campaign indicators.
assert.equal(
  favoriteValues({ metric: 'screens', axis: 'screen', segment: 'premium' }).segment,
  'all',
);
assert.deepEqual(uniqueMetrics, ['players', 'screen_visitors']);
assert.equal(cell('screens', 'screen'), true);
assert.equal(cell('reminders', 'outcome'), true);
assert.equal(cell('reminders', 'player'), false);
assert.equal(cell('reminded', 'participation'), true);
assert.equal(
  exportName(
    'explorer',
    { from: '2026-10-24', to: '2026-10-25' },
    'players',
    'date',
    'platform',
    true,
  ),
  'lumen-explorer-players-date-par-platform-filtre-2026-10-24-2026-10-25.csv',
);
assert.equal(sanitizeFavorites([{ id: 'f1', name: ' Vue ', values: { days: 7 } }])[0].name, 'Vue');
assert.equal(sanitizeFavorites([{ name: '   ', values: {} }]).length, 0);
console.log('cockpit-central-tests passed');
