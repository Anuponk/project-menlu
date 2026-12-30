import { gameScreenSource } from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildPushRetentionModel,
  ratio,
  renderPushRetention,
  SMALL_SAMPLE,
} from '../src/ui/analytics-push.js';
import { createTranslator } from '../src/ui/i18n.js';

// #1036 · Notifications and retention in the cockpit: a rate names its denominator,
// nobody due is « Non mesuré » and never 0 %, a small sample shows counts without a
// percentage, sent is not received, aggregates only.
assert.deepEqual(ratio(0, 0), {
  eligible: 0,
  returned: 0,
  measured: false,
  small: false,
  rate: null,
});
assert.deepEqual(ratio(1, 2), {
  eligible: 2,
  returned: 1,
  measured: true,
  small: true,
  rate: null,
});
assert.equal(ratio(3, 12).rate, 25);
assert.equal(ratio(0, SMALL_SAMPLE).rate, 0, 'a measured zero is a zero');
assert.equal(ratio(9, 4).returned, 4, 'never more returns than accounts due');
assert.equal(ratio(null, undefined).measured, false);

assert.equal(buildPushRetentionModel(null).available, false);
assert.equal(buildPushRetentionModel({ accounts: {}, dispatch: {} }).available, false);

const data = {
  accounts: { enabled: 14, disabled: 3, devices: 17, withDevice: 13 },
  dispatch: {
    keptDays: 7,
    from: '2026-11-28',
    to: '2026-12-04',
    sent: 40,
    skipped: 2,
    failed: 3,
    ambiguous: 1,
    pending: 0,
    reminded: 36,
    participated: 9,
  },
  retention: [
    { n: 1, eligible: 12, returned: 6, referenceEligible: 40, referenceReturned: 10 },
    { n: 7, eligible: 4, returned: 1, referenceEligible: 11, referenceReturned: 2 },
    { n: 30, eligible: 0, returned: 0, referenceEligible: 0, referenceReturned: 0 },
  ],
  cohorts: [
    {
      week: '2026-11-30',
      accounts: 10,
      steps: [
        { n: 1, eligible: 8, returned: 5 },
        { n: 7, eligible: 0, returned: 0 },
        { n: 30, eligible: 0, returned: 0 },
      ],
    },
    { week: 'not-a-day', accounts: 99, steps: [] },
  ],
};
const model = buildPushRetentionModel(data);
assert.equal(model.available, true);
assert.equal(model.dispatch.total, 46);
assert.equal(model.dispatch.participation.rate, 25);
assert.deepEqual(
  model.retention.map((row) => [row.n, row.cohort.rate, row.reference.rate]),
  [
    [1, 50, 25],
    [7, null, 18.2],
    [30, null, null],
  ],
);
assert.equal(model.retention[1].cohort.small, true);
assert.equal(model.retention[2].cohort.measured, false);
assert.equal(model.cohorts.length, 1, 'a malformed cohort is left out');

// Rendering (French, the cockpit default).
const host = { innerHTML: '', querySelector: () => null };
renderPushRetention(host, { loading: true });
assert.match(host.innerHTML, /Chargement des notifications…/);
renderPushRetention(host, { failed: true });
assert.match(host.innerHTML, /indisponibles : aucune valeur/);
assert.doesNotMatch(host.innerHTML, /admin-kpi/);
renderPushRetention(host, { data });
const html = host.innerHTML;
for (const text of [
  'Notifications et rétention',
  'Comptes avec rappel activé',
  'Appareils retirés',
  'un appareil retiré ne laisse aucune trace',
  'Rappels du Défi du jour, du 28/11 au 04/12',
  'Envoyés au service de notification',
  '9 sur 36 comptes-jours',
  '6 / 12 · 50 %',
  '10 / 40 · 25 %',
  '1 / 4</td>',
  'Moins de 10 comptes',
  'Cohortes par semaine d’activation',
  '5 / 8</td>',
  'ni la réception ni l’ouverture ne sont mesurées',
  'comptes de test et administrateurs exclus',
])
  assert.ok(html.includes(text), text);
assert.equal(
  html.split('data-push-unmeasured').length - 1,
  4,
  'J+30 twice, and the two unreached cohort steps',
);
assert.doesNotMatch(html, /(?<![\d,])0 %/, 'nobody due is never shown as a zero rate');
assert.doesNotMatch(html, /[0-9a-f]{8}-[0-9a-f]{4}-/, 'no identifier');

// No reminder kept: said as such, and the retention table still shows « Non mesuré ».
renderPushRetention(host, {
  data: {
    accounts: { enabled: 0, disabled: 0, devices: 0, withDevice: 0 },
    dispatch: { keptDays: 7, from: null, to: null },
    retention: [],
    cohorts: [],
  },
  includeInternal: true,
});
assert.match(host.innerHTML, /data-push-nosend/);
assert.match(host.innerHTML, /Aucun rappel sur les 7 derniers jours conservés/);
assert.equal(host.innerHTML.split('data-push-unmeasured').length - 1, 6);
assert.doesNotMatch(host.innerHTML, /data-push-cohorts|data-push-small/);
assert.match(host.innerHTML, /data-push-internal checked/);

// The filter reads again through the caller, and other languages have every label.
let asked = null;
const box = { checked: true };
renderPushRetention(
  { innerHTML: '', querySelector: () => box },
  { data, onInternal: (value) => (asked = value) },
);
box.onchange();
assert.equal(asked, true);
for (const locale of ['en', 'es']) {
  renderPushRetention(host, { data, t: createTranslator({ locale }).t, locale });
  assert.doesNotMatch(host.innerHTML, /admin\.activity\./, locale + ': every label is translated');
}

// The read stays on demand: no timer, one aggregate function, nothing written.
// #1566: Cockpit Central (Business › Rétention et rappels) is the only reader; the game reads nothing.
assert.doesNotMatch(gameScreenSource(), /lumen_admin_push_retention/);
const cockpit = fs.readFileSync(new URL('../src/admin/cockpit.js', import.meta.url), 'utf8');
const loader = cockpit.slice(
  cockpit.indexOf('const names = {'),
  cockpit.indexOf("case 'releases':"),
);
assert.match(loader, /push: 'lumen_admin_push_retention'/);
assert.doesNotMatch(loader, /setInterval|setTimeout/);
assert.match(cockpit, /c\.capability === 'analytics_cockpit'/);
const sql = fs.readFileSync(
  new URL('../supabase/migrations/20261204180000_push_retention_1036.sql', import.meta.url),
  'utf8',
);
assert.doesNotMatch(
  sql,
  /\b(insert|update|delete|create table|alter table)\b/i,
  'the migration adds a read only',
);
assert.match(sql, /stable security definer/);
assert.match(sql, /has_capability\(auth\.uid\(\),'analytics_cockpit'\)/);

console.log('analytics-push-tests passed');
