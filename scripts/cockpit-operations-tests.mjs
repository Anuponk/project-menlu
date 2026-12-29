// #1217 · Capacité & coûts and Versions & exploitation: grey states, 70/80 %
// thresholds, currency and cycle, SHA verification at publication.
import assert from 'node:assert/strict';
import { overviewCards, parisDate, periodFor } from '../src/admin/data.js';
import {
  capacityModel,
  capacityPayload,
  capacityTrend,
  costTotals,
  formatCost,
  backupLines,
  releaseHealthModel,
  releaseHealthPanel,
  releaseModel,
  dailyReleaseModel,
  releasePayload,
  renderCapacity,
  renderReleases,
  shaVerification,
  thresholdColor,
  restorationPanel,
} from '../src/admin/operations.js';

const asOf = '2026-12-06T10:00:00Z';

// #1459: before and after a publication. Not measured, zero and too few players differ.
{
  const health = {
    v: 1, read_at: asOf, min_players: 5, hours: 3.5,
    release: { version: '1.11.1+931', revision: 'bbbbbbb', first_seen: '2026-12-06T06:30:00Z' },
    previous: { version: '1.11.1+930', revision: null },
    after: { players: 8, starts: 3, failures: 3, affected: 5, latest: asOf },
    before: { players: 10, starts: 40, failures: 0, affected: 0, latest: '2026-12-06T06:00:00Z' },
    wins: { after: 0, before: null },
    latency: { after: { players: 1, p95: 400 }, before: null },
    waiting: { players: 0, oldest: null, latest: asOf },
  };
  const m = releaseHealthModel(health);
  assert.equal(m.enough, true);
  assert.match(m.after.affected, /62[.,]5 % \(5 \/ 8\)/);
  assert.match(m.before.affected, /^0 % \(0 \/ 10\)/, 'a measured zero is a zero');
  assert.deepEqual([m.after.wins, m.before.wins, m.before.p95], [0, 'Non mesuré', 'Non mesuré']);
  assert.match(m.after.p95, /400 ms \(1 joueur/);
  const html = releaseHealthPanel(health);
  assert.match(html, /1\.11\.1\+931 · bbbbbbb/);
  assert.match(html, /Comparaison possible/);
  assert.match(html, /Sauvegardes : source indisponible/, 'before the migration: said, never a date');
  // #1459: no reading, a date, a late date and a failed last run are four different lines.
  const at = Date.parse('2026-12-29T10:00:00Z');
  const backups = {
    runs: 3, last_archive: '2026-12-27T02:25:00Z', last_restore: '2026-12-27T02:25:00Z', read_at: '2026-12-29T00:41:00Z',
    latest: { run_id: 3, finished_at: '2026-12-27T02:25:00Z', archive: true, restore: true },
  };
  const fresh = backupLines(backups, at);
  assert.equal(fresh.length, 3);
  assert.match(fresh[0], /^Dernière sauvegarde chiffrée : .*\(2 j\)\.$/);
  assert.match(fresh[1], /^Dernière restauration vérifiée : .*\(2 j\)\.$/);
  assert.doesNotMatch(fresh.join(' '), /RETARD|ÉCHEC|NON vérifiée/);
  assert.match(backupLines({ ...backups, runs: 0, last_archive: null, last_restore: null, latest: null }, at)[0], /aucun relevé reçu.*Ce n’est pas « jamais sauvegardé »/);
  const late = backupLines({ ...backups, last_restore: '2026-12-13T02:25:00Z', latest: { ...backups.latest, restore: false } }, at);
  assert.doesNotMatch(late[0], /RETARD/);
  assert.match(late[1], /\(16 j\) · EN RETARD, plus de 8 jours/);
  assert.match(late[2], /archive créée, restauration NON vérifiée/);
  const failed = backupLines({ ...backups, last_archive: null, last_restore: null, latest: { ...backups.latest, archive: false, restore: false } }, at);
  assert.match(failed[0], /aucune réussie parmi les passages relevés/);
  assert.match(failed[2], /ÉCHEC, aucune archive/);
  assert.match(backupLines({ ...backups, last_archive: '2026-12-29T02:25:00Z' }, at)[0], /moins d’un jour/);
  const shown = releaseHealthPanel(health, backups, at);
  assert.match(shown, /Dernière restauration vérifiée/);
  assert.doesNotMatch(shown, /source indisponible/);
  assert.match(releaseHealthPanel(null, backups, at), /Dernière sauvegarde chiffrée/, 'shown even when the version health is absent');
  assert.match(releaseHealthPanel({ ...health, after: { ...health.after, players: 2 } }), /aucune conclusion/);
  const silent = releaseHealthPanel({ v: 1, read_at: asOf, release: null, waiting: null });
  assert.match(silent, /Aucune version observée/);
  assert.match(silent, /Ce n’est pas un zéro/);
  for (const absent of [null, undefined, {}, { v: 2 }]) assert.match(releaseHealthPanel(absent), /Source indisponible/);
  assert.doesNotMatch(releaseHealthPanel({ ...health, release: { ...health.release, version: '<b>x' } }), /<b>x/);
}
// #1550: six tries by one recovered player are one player, not half of them.
{
  const trend = {
    v: 1, recent_from: '2026-12-26T07:00:00Z', reference_from: '2026-12-15T07:00:00Z', min_accounts: 5, unresolved: 0,
    recent: { events: 12, failures: 6, accounts: 6, affected: 1, active: 0, recovered: 1, latest: asOf, last_failure: '2026-12-26T20:00:00Z', failing_versions: ['1.11.1+1079'] },
    reference: { events: 32, failures: 0, accounts: 13, affected: 0, latest: asOf, last_failure: null, failing_versions: null },
  };
  const html = restorationPanel(trend);
  assert.match(html, /16[.,]67 % \(1 \/ 6\)/);
  assert.match(html, /50 % \(6 \/ 12\)/);
  assert.match(html, /tous récupérés/);
  assert.match(html, /1\.11\.1\+1079/);
  assert.match(restorationPanel({ ...trend, unresolved: 1 }), /sans réussite depuis leur échec : 1/);
  assert.match(restorationPanel({ ...trend, recent: null }), /aucune conclusion/);
  assert.match(restorationPanel({ ...trend, reference: null }), /Petit échantillon/);
  assert.doesNotMatch(restorationPanel({ ...trend, recent: { ...trend.recent, failing_versions: ['<b>x'] } }), /<b>x/);
  for (const absent of [null, undefined, {}]) assert.match(restorationPanel(absent), /Source indisponible/);
}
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
// #1217: an unread line says where its reading is expected from, automatic or manual.
{
  const empty = renderCapacity([], asOf);
  assert.equal(empty.split('Attendu : Automatique · Postgres, toutes les six heures').length - 1, 2);
  assert.match(empty, /Attendu : Automatique · workflow du dépôt, chaque jour/);
  assert.match(empty, /Attendu : Relevé manuel · GitHub, facturation du compte/);
  assert.equal(
    empty.split('Attendu : Relevé manuel · Console Supabase, usage de l’organisation').length - 1,
    5,
    'egress, both logs, Edge and MAU have no official API',
  );
  assert.match(empty, /exposés par aucune API officielle/);
  // A line that has a reading shows that reading's own origin, not the expectation.
  const read = renderCapacity(
    [reading('storage', { origin: 'automatic', source: 'Postgres · storage.objects' })],
    asOf,
  );
  assert.match(read, /Automatique · Postgres · storage\.objects/);
  assert.equal(read.split('Attendu : Automatique · Postgres, toutes les six heures').length - 1, 1);
}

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
  source: 'Console Supabase · Usage de l’organisation',
};
assert.equal(capacityPayload(form, 'a').payload.p_unavailable, false);
// A reading without its source is refused, available or not.
assert.match(capacityPayload({ ...form, source: '' }, 'a').error, /source/);
assert.match(
  capacityPayload({ ...form, source: ' ', unavailable: 'on', consumed: '', quota: '' }, 'a').error,
  /source/,
);
assert.equal(capacityPayload(form, 'a').payload.p_source, form.source);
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
  'lumen_admin_cockpit_store_capacity_v2',
);
// A Supabase quota never takes a GitHub scope.
assert.ok(capacityPayload({ ...form, scope: 'account' }, 'a').error);
assert.ok(capacityPayload({ ...form, scope: 'repository' }, 'a').error);
// Job duration: repository scope, a window, no ceiling, no cost. Never the account quota.
const jobsForm = {
  ...form,
  metric: 'actions_jobs',
  scope: 'repository',
  unit: 'minutes',
  consumed: '1234.5',
  quota: '',
  ...cycle,
  source: 'API GitHub · durée des jobs des runs',
};
const jobsPayload = capacityPayload(jobsForm, 'a').payload;
assert.deepEqual([jobsPayload.p_consumed, jobsPayload.p_quota], [1234.5, null]);
assert.match(capacityPayload({ ...jobsForm, quota: '2000' }, 'a').error, /sans plafond/);
assert.match(capacityPayload({ ...jobsForm, scope: 'account' }, 'a').error, /dépôt/);
assert.ok(capacityPayload({ ...jobsForm, cycle_from: '', cycle_until: '' }, 'a').error);
assert.ok(capacityPayload({ ...jobsForm, cost: '1', currency: 'USD' }, 'a').error);
assert.match(
  capacityPayload({ ...jobsForm, metric: 'actions', quota: '2000' }, 'a').error,
  /compte GitHub/,
);

// #1217 · A real sourced reading: database size read from production on 11/12/2026
// with the SQL Supabase documents (234 786 993 bytes, Free ceiling 500 MB per project).
const real = reading('database', {
  unit: 'MB',
  consumed: 223.91,
  quota: 500,
  origin: 'automatic',
  source: 'Postgres · pg_database_size',
  note: 'Plafond Free de 500 MB par projet',
});
const realLine = line([real], 'database');
assert.equal(realLine.state, 'measured');
assert.equal(realLine.origin, 'automatic');
assert.equal(realLine.real.toFixed(2), '44.78');
assert.equal(realLine.projection, null);
assert.equal(realLine.color, 'green');
const sourced = renderCapacity([real], asOf);
assert.match(sourced, /Automatique · Postgres · pg_database_size/);
assert.match(sourced, /223,91 \/ 500 MB · réel 44,78/);
assert.match(sourced, /Origine et source/);
assert.match(sourced, /data-action="capacity-refresh"/);
// With one real reading and every other source unavailable, the KPI shows the
// real ratio but stays grey: the perimeter is incomplete, nothing reads as zero.
const others = supabase
  .filter((m) => m !== 'database')
  .map((m) => reading(m, { consumed: null, quota: null, unavailable: true, source: 'Console' }));
const realTile = tile([real, ...others]);
assert.equal(realTile.value.replace(/\s/g, ' '), '44,78 %');
assert.equal(realTile.color, 'gray');
assert.equal(realTile.status, 'Périmètre incomplet');
assert.equal(realTile.detail, 'Base Postgres');
const unavailableView = renderCapacity([real, ...others], asOf);
assert.equal(unavailableView.match(/Source indisponible/g).length, 12);
assert.doesNotMatch(unavailableView, /> ?0 \/|réel 0/);
// 70/80 % thresholds on the same sourced quota: 350 MB and 400 MB are orange, above is red.
const at = (consumed) => [{ ...real, consumed }, ...others];
assert.deepEqual(
  [349.99, 350, 400, 400.01].map((mb) => [line(at(mb), 'database').color, tile(at(mb)).color]),
  [
    ['green', 'gray'],
    ['orange', 'orange'],
    ['orange', 'orange'],
    ['red', 'red'],
  ],
);
// A stale automatic reading is flagged and leaves the KPI unmeasured: never zero, never green.
const agedReal = { ...real, read_at: '2026-12-05T09:59:00Z' };
assert.equal(line([agedReal], 'database').state, 'stale');
assert.match(renderCapacity([agedReal], asOf), /Périmé · 223,91/);
assert.equal(tile([agedReal]).value, '—');
assert.equal(tile([agedReal]).color, 'gray');
assert.equal(tile([]).value, '—');
// A manual reading says so, even when the earlier Web revision stored no source.
assert.match(renderCapacity([reading('egress')], asOf), /Manuel · source non précisée/);
assert.equal(line([reading('egress', { origin: 'other' })], 'egress').origin, 'manual');

// Trend: same unit, scope and cycle only.
const before = { consumed: 1, quota: 5, unit: 'GB', scope: 'project', read_at: asOf };
const flow = (extra, previous) => reading('egress', { ...cycle, ...extra, previous });
assert.equal(line([flow({}, { ...before, ...cycle })], 'egress').trend.delta, 9);
const otherCycle = { ...before, cycle_from: '2026-11-01', cycle_until: '2026-11-30' };
assert.equal(line([flow({}, otherCycle)], 'egress').trend.delta, null);
assert.match(renderCapacity([flow({}, otherCycle)], asOf), /Non comparable/);
assert.equal(
  line([flow({}, { ...before, ...cycle, scope: 'organization' })], 'egress').trend.delta,
  null,
);
assert.equal(line([flow({}, { ...before, ...cycle, unit: 'MB' })], 'egress').trend.delta, null);
assert.equal(line([flow({}, { ...before, unavailable: true })], 'egress').trend, null);
assert.equal(line([flow({}, null)], 'egress').trend, null);
// Readings without a cycle on both sides stay comparable (instantaneous ceilings).
assert.equal(
  capacityTrend({ unit: 'MB', scope: 'project', previous: { ...before, unit: 'MB' } }, 3).delta,
  2,
);
// An earlier server answer without the previous scope keeps the unit and cycle rule.
const legacyPrevious = { consumed: 1, unit: 'GB', read_at: asOf };
assert.equal(capacityTrend({ unit: 'GB', scope: 'project', previous: legacyPrevious }, 3).delta, 2);

// Job duration and billed minutes are two lines; the duration has no ceiling and no threshold.
const jobs = reading('actions_jobs', {
  scope: 'repository',
  unit: 'minutes',
  consumed: 99999,
  quota: null,
  ...cycle,
  source: 'API GitHub · durée des jobs des runs',
});
const jobsLine = line([jobs], 'actions_jobs');
assert.equal(jobsLine.informative, true);
assert.equal(jobsLine.real, null);
assert.equal(jobsLine.color, 'gray');
assert.equal(capacityModel([jobs], asOf).status.limiting, undefined);
assert.equal(capacityModel([jobs, minutes], asOf).status.limiting.metric, 'actions');
const actionsView = renderCapacity([jobs, minutes], asOf);
assert.match(actionsView, /GitHub Actions · minutes facturées · GitHub/);
assert.match(actionsView, /GitHub Actions · durée des jobs · GitHub/);
assert.match(actionsView, /99.999 minutes · sans plafond/);
assert.match(actionsView, /Information, hors seuils/);
assert.match(actionsView, /Dépôt Anuponk\/project-menlu/);
assert.match(actionsView, /Compte GitHub/);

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
// Origin of the build proof (#1217): read by the workflow, typed by the operator, or
// still expected; the typed entry stays available as the fallback.
assert.match(html, /Relevé manuel Actions/);
const automatic = {
  ...ok,
  origin: 'automatic',
  run_id: 50450871287,
  note: 'Automatique · API GitHub · 3 contrôles de main',
};
const read = renderReleases({ build: { version: '1.11.1+921', sha }, releases: { ...releases, proofs: [automatic] } });
assert.match(read, /Automatique · API GitHub · contrôles de main/);
assert.match(read, /3 contrôles de main/);
assert.match(read, /Concordant · SHA Web = build GitHub réussi/);
assert.match(read, /actions\/runs\/50450871287/);
assert.ok(!read.includes('Relevé manuel Actions'));
assert.ok(read.includes('data-value="github_build"'), 'the typed entry remains');
const failed = renderReleases({
  build: { sha },
  releases: { ...releases, proofs: [{ ...automatic, status: 'failure', note: 'Automatique · API GitHub · 3 contrôles de main, 1 en échec' }] },
});
assert.match(failed, /Le Web sert une révision dont le build est en échec/);
assert.match(failed, /1 en échec/);
const behind = renderReleases({ build: { sha: 'b'.repeat(40) }, releases: { ...releases, proofs: [automatic] } });
assert.match(behind, /Écart · le Web sert une autre révision que le build relevé/);
const never = renderReleases({ build: { sha }, releases: { ...releases, proofs: [] } });
assert.match(never, /Attendu : relevé automatique, une fois par jour et après chaque publication/);
assert.match(never, /Non vérifiable · build GitHub non relevé/);
assert.ok(!never.includes('Relevé manuel Actions'));

const offline = renderReleases({ build: null, releases: null });
assert.match(offline, /SHA Web public indisponible/);
assert.match(offline, /Source des versions déclarées indisponible/);
assert.ok(!offline.includes('release-form'));
assert.ok(!renderReleases({ build: { sha: '<x>' }, releases }).includes('<x>'));

// #1498: the daily window: public version, waiting candidate, next window, last result.
{
  const now = Date.parse('2026-12-27T10:00:00Z');
  const next = 'b'.repeat(40);
  const daily = {
    v: 1,
    checkedAt: '2026-12-27T09:55:00Z',
    mode: 'daily',
    window: { start: '05:05', end: '06:30', timeZone: 'Europe/Paris', next: '2026-12-28T04:05:00Z' },
    production: { sha, at: '2026-12-27T04:06:00Z' },
    candidate: {
      sha: next,
      gates: 'passed',
      count: 2,
      changes: [
        { sha: next, title: 'feat(#1498, #1493): <b>fenêtre</b> (#1506)' },
        { sha: 'c'.repeat(40), title: 'fix: sans ticket' },
      ],
    },
    last: { day: '2026-12-27', sha, result: 'published', at: '2026-12-27T04:06:00Z', simulated: false },
  };
  const d = dailyReleaseModel(daily, now);
  assert.equal(d.stale, false);
  assert.deepEqual([d.candidate.changes[0].pull, d.candidate.changes[0].issues], [1506, [1498, 1493]]);
  assert.deepEqual([d.candidate.changes[1].pull, d.candidate.changes[1].issues], [null, []]);
  assert.equal(dailyReleaseModel(daily, now + 3600e3).stale, true, 'a silent cron is visible');
  assert.equal(dailyReleaseModel({ v: 2 }), null);
  assert.equal(dailyReleaseModel(null), null);
  const odd = dailyReleaseModel({ v: 1, mode: 'constructor', candidate: { sha: '<x>', gates: 'toString', count: -1, changes: 'x' }, last: { result: '?' } }, now);
  assert.deepEqual([odd.mode, odd.candidate.sha, odd.candidate.gates, odd.candidate.count, odd.last, odd.stale], [null, null, null, 0, null, true]);
  const fresh = { ...daily, checkedAt: new Date().toISOString() };
  const proofs = [{ ...ok, sha: next }];
  const waiting = renderReleases({ build: { sha }, releases: { ...releases, proofs }, daily: fresh });
  assert.match(waiting, /Active · une publication par jour/);
  assert.match(waiting, /prêt pour la prochaine fenêtre/);
  assert.match(waiting, /pull\/1506/);
  assert.match(waiting, /issues\/1498/);
  assert.match(waiting, /&lt;b&gt;fenêtre/);
  assert.match(waiting, /En attente · des changements fusionnés/);
  assert.ok(!waiting.includes('Écart ·'), 'waiting for the window is not an incident');
  // The same gap stays an incident when the server did not publish what it says.
  assert.equal(releaseModel({ build: { sha: 'd'.repeat(40) }, releases: { ...releases, proofs }, daily: fresh }).verification.color, 'orange');
  assert.match(renderReleases({ build: { sha }, releases, daily: { ...fresh, last: { ...daily.last, result: 'missed' } } }), /Fenêtre manquée/);
  assert.match(renderReleases({ build: { sha }, releases }), /n’a pas encore écrit release-status/);
}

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
