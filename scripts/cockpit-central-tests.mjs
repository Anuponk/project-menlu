import assert from 'node:assert/strict';
import {
  capacityStatus,
  csvText,
  metricSelection,
  overviewCards,
  parisDate,
  periodFor,
} from '../src/admin/data.js';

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
console.log('cockpit-central-tests passed');
