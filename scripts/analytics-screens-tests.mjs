import assert from 'node:assert/strict';
import {
  buildScreenAdoptionModel,
  renderScreenAdoption,
  screenAdoptionDays,
  share,
  SCREEN_KEYS,
} from '../src/ui/analytics-screens.js';
import { SCREENS } from '../src/analytics/screen-journal.js';
import { createTranslator } from '../src/ui/i18n.js';

// #1078 · Screens opened in the cockpit: nothing before the measurement is a zero,
// rates name their denominator, openers and players are kept apart, aggregates only.
assert.deepEqual(Object.keys(SCREEN_KEYS).sort(), [...SCREENS].sort(), 'every counted screen has a name');
assert.equal(screenAdoptionDays('7'), 7);
assert.equal(screenAdoptionDays('3650'), 90, 'the history period is bounded to what the read accepts');
assert.equal(screenAdoptionDays(undefined), 30);
assert.equal(share(1, 3), 33.3);
assert.equal(share(1, 0), null);
assert.equal(share(null, 4), null);

assert.equal(buildScreenAdoptionModel(null).available, false);
assert.equal(buildScreenAdoptionModel({ screens: [] }).available, false);
const day = (d, covered, current = false) => ({ day: d, covered, current, openers: covered ? 1 : null, views: covered ? 2 : null });
const data = {
  viewsStart: '2026-11-30',
  openers: 4,
  players: 3,
  playOnly: 1,
  screens: [
    { screen: 'play', visitors: 4, views: 22, visitorDays: 7 },
    { screen: 'sky', visitors: 3, views: 9, visitorDays: 4 },
    { screen: 'constellation', visitors: 2, views: 5, visitorDays: 2 },
    { screen: '<img>', visitors: 9, views: 9, visitorDays: 9 },
  ],
  transitions: [
    { from: 'sky', to: 'constellation', views: 5, visitors: 2 },
    { from: 'constellation', to: 'play', views: 3, visitors: 2 },
    { from: 'none', to: 'sky', views: 4, visitors: 3 },
  ],
  daily: [day('2026-11-29', false), day('2026-11-30', true), day('2026-12-01', true, true)],
};
const model = buildScreenAdoptionModel(data);
assert.equal(model.available && model.measured, true);
assert.deepEqual([model.covered, model.days, model.openers, model.players, model.playOnly, model.playOnlyShare], [2, 3, 4, 3, 1, 25]);
assert.deepEqual(
  model.screens.map((s) => [s.screen, s.share, s.perVisitor]),
  [
    ['play', 100, 5.5],
    ['sky', 75, 3],
    ['constellation', 50, 2.5],
  ],
  'share of openers and openings per visitor; an unknown screen is not shown',
);
assert.equal(model.transitions.length, 2, 'only transitions between known screens');

const host = { innerHTML: '', querySelector: () => null };
renderScreenAdoption(host, { data });
for (const text of [
  'Écrans consultés',
  'Comptes ayant ouvert Lumen',
  'Comptes ayant joué',
  'Uniquement les grilles',
  '25 % des 4 comptes ayant ouvert Lumen',
  'Mon ciel',
  'Détail d’une constellation',
  'Mon ciel → Détail d’une constellation',
  'Mesure commencée le 30/11 : 2 jours couverts sur 3',
  'comptes de test et administrateurs exclus',
  'La boutique est mesurée à part',
])
  assert.ok(host.innerHTML.includes(text), text);
assert.ok(!host.innerHTML.includes('<img>'), 'nothing unknown is rendered');
assert.match(host.innerHTML, /<th scope="row">Jouer<\/th><td>4<\/td><td>100 %<\/td><td>22<\/td><td>5,5<\/td><td>7<\/td>/);

// Before the measurement: no table of invented zeros.
renderScreenAdoption(host, { data: { ...data, viewsStart: null, openers: 0, players: null, screens: [], transitions: [], daily: data.daily.map((d) => ({ ...d, covered: false })) } });
assert.match(host.innerHTML, /Mesure non commencée/);
assert.ok(!host.innerHTML.includes('<table'));
// Measured, nobody came: an explicit empty state, players unknown stays « — ».
renderScreenAdoption(host, { data: { ...data, openers: 0, players: null, playOnly: 0, screens: [], transitions: [] } });
assert.match(host.innerHTML, /Aucun écran ouvert sur la période/);
assert.match(host.innerHTML, /<strong>—<\/strong><span>Comptes ayant joué/);
renderScreenAdoption(host, { loading: true });
assert.match(host.innerHTML, /Chargement des écrans consultés/);
renderScreenAdoption(host, { failed: true });
assert.match(host.innerHTML, /indisponibles/);
renderScreenAdoption(host, { data, includeInternal: true });
assert.match(host.innerHTML, /data-screens-internal checked/);
assert.ok(host.innerHTML.includes('comptes internes inclus'));

for (const [locale, text] of [
  ['en', 'Screens opened'],
  ['es', 'Pantallas consultadas'],
]) {
  renderScreenAdoption(host, { data, t: createTranslator({ locale }).t, locale });
  assert.ok(host.innerHTML.includes(text), text);
  assert.ok(!/admin\.activity\.|v2\.nav|mySpace\./.test(host.innerHTML), 'no raw key in ' + locale);
}
console.log('analytics-screens-tests passed');
