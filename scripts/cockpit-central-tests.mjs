import assert from 'node:assert/strict';
import {
  capacityStatus,
  csvText,
  metricSelection,
  overviewCards,
  parisDate,
  periodFor,
} from '../src/admin/data.js';
import {
  playerDetail,
  playerHeaders,
  playerRows,
  recentDays,
  sourceCoverage,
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
assert.equal(playerHeaders[21], 'Min. J0 (incomplet)');
assert.deepEqual(values.slice(15, 22), [0, 1, 2, 3, 4, 5, 6]);
assert.equal(values[playerHeaders.indexOf('Sans résolution enregistrée')], 1);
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
console.log('cockpit-central-tests passed');
