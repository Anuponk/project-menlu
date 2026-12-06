// #1217 · Capacité & coûts and Versions & exploitation: grey states, 70/80 %
// thresholds, currency and cycle, SHA verification at publication.
import assert from 'node:assert/strict';
import { overviewCards, parisDate, periodFor } from '../src/admin/data.js';
import {
  capacityModel,
  capacityPayload,
  costTotals,
  formatCost,
  releaseModel,
  releasePayload,
  renderCapacity,
  renderReleases,
  shaVerification,
  thresholdColor,
} from '../src/admin/operations.js';

const asOf = '2026-12-06T10:00:00Z';
const reading = (metric, extra = {}) => ({
  metric,
  scope: 'project',
  unit: 'GB',
  consumed: 10,
  quota: 100,
  projected: null,
  read_at: asOf,
  unavailable: false,
  ...extra,
});
const line = (rows, metric) => capacityModel(rows, asOf).lines.find((l) => l.metric === metric);

// Thresholds: green <70, orange 70..80 inclusive, red >80.
assert.equal(thresholdColor(null), 'gray');
assert.equal(thresholdColor(69.99), 'green');
assert.equal(thresholdColor(70), 'orange');
assert.equal(thresholdColor(80), 'orange');
assert.equal(thresholdColor(80.01), 'red');
assert.equal(line([reading('egress', { consumed: 50, projected: 70 })], 'egress').color, 'orange');
assert.equal(line([reading('egress', { consumed: 50, projected: 81 })], 'egress').color, 'red');
// Real versus projection: instantaneous ceilings ignore any projection.
const db = line([reading('database', { consumed: 60, projected: 95 })], 'database');
assert.equal(db.projection, null);
assert.equal(db.color, 'green');
// GitHub Actions minutes join the limiting factor.
const minutes = reading('actions', {
  scope: 'account',
  unit: 'minutes',
  consumed: 1700,
  quota: 2000,
});
assert.equal(line([minutes], 'actions').color, 'red');
assert.equal(capacityModel([minutes], asOf).status.limiting.metric, 'actions');

// Grey states: never read, declared unavailable, older than 24 h.
assert.equal(line([], 'edge').state, 'missing');
assert.equal(line([], 'edge').color, 'gray');
const missing = reading('edge', { consumed: null, quota: null, unavailable: true });
assert.equal(line([missing], 'edge').state, 'unavailable');
assert.equal(line([missing], 'edge').color, 'gray');
const stale = reading('egress', { consumed: 95, read_at: '2026-12-05T09:59:00Z' });
assert.equal(line([stale], 'egress').state, 'stale');
assert.equal(line([stale], 'egress').color, 'gray');
assert.equal(capacityModel([stale], asOf).status.color, 'gray');
// No false green: an unavailable Supabase quota keeps the K04 tile grey.
const supabase = ['database', 'egress', 'log_query', 'log_ingestion', 'edge', 'auth', 'storage'];
const all = supabase.map((m) => reading(m));
assert.equal(capacityModel(all, asOf).status.color, 'green');
const withGap = all.map((r) => (r.metric === 'edge' ? missing : r));
assert.equal(capacityModel(withGap, asOf).status.color, 'gray');
const tile = (rows) =>
  overviewCards(
    { asOf, capacity: rows },
    periodFor({ days: 1 }, parisDate(new Date(asOf))),
    false,
  ).find(({ id }) => id === 'capacity');
assert.equal(tile(withGap).color, 'gray');
assert.equal(tile(all).color, 'green');

// Currency and cycle: totals per currency and cycle, never converted.
const cycle = { cycle_from: '2026-12-01', cycle_until: '2026-12-31' };
const costs = costTotals(
  capacityModel(
    [
      reading('egress', { ...cycle, cost: 0, currency: 'USD' }),
      reading('database', { ...cycle, cost: 2.5, currency: 'USD' }),
      reading('actions', { ...cycle, scope: 'account', unit: 'minutes', cost: 4, currency: 'EUR' }),
      reading('storage', { ...cycle, cost: 9, currency: 'EUR', read_at: '2026-12-01T00:00:00Z' }),
    ],
    asOf,
  ).lines,
);
assert.deepEqual(
  costs.map((c) => [c.currency, c.amount, c.cycleFrom]),
  [
    ['USD', 2.5, '2026-12-01'],
    ['EUR', 4, '2026-12-01'],
  ],
);
assert.equal(formatCost(2.5, 'USD').replace(/\s/g, ' '), '2,50 $US');
assert.equal(formatCost(4, 'GBP'), '—');
assert.match(renderCapacity([missing], asOf), /Source indisponible/);
assert.match(renderCapacity([], asOf), /Non mesuré/);
assert.match(renderCapacity([], asOf), /SoldeZen/);

// Capacity form payloads mirror the server rules.
const form = {
  metric: 'egress',
  scope: 'project',
  unit: 'GB',
  consumed: '2',
  quota: '5',
  recent_usage: '',
  cycle_from: '',
  cycle_until: '',
  cost: '',
  currency: '',
  note: '',
};
assert.equal(capacityPayload(form, 'a').payload.p_unavailable, false);
assert.ok(capacityPayload({ ...form, cost: '3', currency: 'EUR' }, 'a').error);
assert.ok(capacityPayload({ ...form, cost: '3', ...cycle }, 'a').error);
assert.equal(
  capacityPayload({ ...form, cost: '3', currency: 'EUR', ...cycle }, 'a').payload.p_currency,
  'EUR',
);
assert.ok(capacityPayload({ ...form, unavailable: 'on' }, 'a').error);
const declared = capacityPayload(
  { ...form, unavailable: 'on', consumed: '', quota: '', note: 'Usage absent' },
  'a',
).payload;
assert.deepEqual(
  [declared.p_consumed, declared.p_quota, declared.p_unavailable],
  [null, null, true],
);
assert.ok(capacityPayload({ ...form, metric: 'actions' }, 'a').error);
assert.equal(
  capacityPayload({ ...form, metric: 'actions', scope: 'account', unit: 'minutes' }, 'a').name,
  'lumen_admin_cockpit_store_capacity_reading',
);

// SHA verification at publication: exact 40-character equality only.
const sha = 'a'.repeat(40);
const ok = { kind: 'github_build', channel: 'main', status: 'success', sha, read_at: asOf };
assert.equal(shaVerification({ sha }, ok).color, 'green');
assert.equal(shaVerification({ sha: 'b'.repeat(40) }, ok).color, 'orange');
assert.equal(shaVerification({ sha: sha.slice(0, 7) }, ok).color, 'gray');
assert.equal(shaVerification({ sha: sha.toUpperCase() }, ok).color, 'gray');
assert.equal(shaVerification(null, ok).color, 'gray');
assert.equal(shaVerification({ sha }, null).color, 'gray');
assert.equal(shaVerification({ sha }, { ...ok, status: 'unavailable', sha: null }).color, 'gray');
assert.equal(shaVerification({ sha }, { ...ok, status: 'failure' }).color, 'red');

// Build, public Web, observed versions and Play tracks stay distinct.
const releases = {
  proofs: [
    ok,
    {
      kind: 'play_track',
      channel: 'closed',
      status: 'available',
      version: '1.11.1',
      version_code: 921,
      read_at: asOf,
    },
  ],
  native: [
    { version: '1.11.1+921', accounts: 3, lastDay: '2026-12-06' },
    { version: '1.10.0+900', accounts: 1, lastDay: '2026-12-02' },
  ],
  nativeFrom: '2026-11-30',
  nativeUntil: '2026-12-06',
};
const model = releaseModel({ build: { version: '1.11.1+921', sha }, releases });
assert.equal(model.verification.color, 'green');
assert.equal(model.tracks.find((t) => t.channel === 'closed').observed, 3);
assert.equal(model.tracks.find((t) => t.channel === 'production').proof, null);
const html = renderReleases({ build: { version: '1.11.1+921', sha }, releases });
for (const copy of [
  'Web servie',
  'Build GitHub · main',
  'Test fermé',
  'Versions Android observées',
  'pas une preuve de distribution',
])
  assert.ok(html.includes(copy), copy);
const offline = renderReleases({ build: null, releases: null });
assert.match(offline, /SHA Web public indisponible/);
assert.match(offline, /Source des versions déclarées indisponible/);
assert.ok(!offline.includes('release-form'));
assert.ok(!renderReleases({ build: { sha: '<x>' }, releases }).includes('<x>'));

// Release form payloads.
assert.ok(releasePayload('github_build', { status: 'success', sha: 'abc1234' }, 'a').error);
assert.equal(
  releasePayload('github_build', { status: 'success', sha: sha.toUpperCase(), run_id: '12' }, 'a')
    .payload.p_sha,
  sha,
);
assert.equal(
  releasePayload('github_build', { status: 'unavailable', sha: '' }, 'a').payload.p_sha,
  null,
);
assert.ok(
  releasePayload('play_track', { channel: 'closed', status: 'available', version_code: '' }, 'a')
    .error,
);
assert.ok(
  releasePayload('play_track', { channel: 'beta', status: 'available', version_code: '9' }, 'a')
    .error,
);
assert.ok(
  releasePayload(
    'play_track',
    { channel: 'closed', status: 'available', version: 'v1', version_code: '9' },
    'a',
  ).error,
);
assert.equal(
  releasePayload(
    'play_track',
    { channel: 'closed', status: 'available', version: '1.11.1', version_code: '921' },
    'a',
  ).payload.p_version_code,
  921,
);
console.log('cockpit-operations-tests passed');
