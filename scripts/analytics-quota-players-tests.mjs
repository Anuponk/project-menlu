import assert from 'node:assert/strict';
import {
  buildQuotaPlayersModel,
  renderQuotaPlayers,
  quotaPlayersArgs,
  quotaPlayersState,
  QUOTA_PLAYERS_DEFAULTS,
  QUOTA_PLAYERS_PAGE,
} from '../src/ui/analytics-quota-players.js';
import { renderActivityCockpit } from '../src/ui/analytics-activity.js';
import { createTranslator } from '../src/ui/i18n.js';

// #1164 · Blocks and shop openings per player and per day: a day that is not covered
// is never 0, the current day is flagged, the server's totals are shown as received,
// the request only carries closed values and nothing but nicknames and counts is read.
assert.deepEqual(QUOTA_PLAYERS_DEFAULTS, { view: 'blocks', filter: 'all', offset: 0 });
assert.deepEqual(quotaPlayersState({ view: 'raw', filter: 'x', offset: -3 }), QUOTA_PLAYERS_DEFAULTS);
assert.deepEqual(quotaPlayersState({ view: 'shop', filter: 'new' }), { view: 'shop', filter: 'all', offset: 0 });
assert.deepEqual(quotaPlayersState({ view: 'blocks', filter: 'quota_new' }).filter, 'all', 'a shop origin is not a block reason');
assert.equal(quotaPlayersState({ offset: QUOTA_PLAYERS_PAGE + 3 }).offset, QUOTA_PLAYERS_PAGE, 'whole pages only');
const filters = { days: 30, includeInternal: false, segment: 'all', channel: 'play', windowDays: 7 };
assert.deepEqual(quotaPlayersArgs(filters, { view: 'blocks', filter: 'replay', offset: 25 }), {
  p_days: 30,
  p_include_internal: false,
  p_view: 'blocks',
  p_filter: 'replay',
  p_channel: 'all',
  p_offset: 25,
  p_limit: QUOTA_PLAYERS_PAGE,
});
assert.equal(quotaPlayersArgs(filters, { view: 'shop' }).p_channel, 'play', 'the shop view keeps the cockpit channel');

assert.equal(buildQuotaPlayersModel(null).available, false);
assert.equal(buildQuotaPlayersModel({ rows: [] }).available, false);
const data = {
  view: 'blocks',
  eventsStart: '2026-11-29',
  players: 3,
  total: 9,
  offset: 0,
  more: false,
  columns: [
    { day: '2026-11-28', covered: false, current: false, total: null },
    { day: '2026-11-29', covered: true, current: false, total: 4 },
    { day: '2026-11-30', covered: true, current: false, total: 4 },
    { day: '2026-12-01', covered: true, current: true, total: 1 },
  ],
  rows: [
    { position: 1, nickname: 'Vega', total: 6, counts: [null, 3, 2, 1], user_id: 'never-read' },
    { position: 2, nickname: '<b>Orion</b>', total: 2, counts: [null, 1, 1, 0] },
    { position: 3, nickname: null, total: 1, counts: [null, 0, 1, 0] },
  ],
};
const model = buildQuotaPlayersModel(data);
assert.equal(model.available, true);
assert.deepEqual(model.rows[0], { position: 1, nickname: 'Vega', total: 6, counts: [null, 3, 2, 1] }, 'nickname and counts only');
assert.deepEqual(model.rows[2].counts, [null, 0, 1, 0], 'a measured zero stays 0, a day not covered stays null');
assert.equal(model.columns[0].total, null);
assert.deepEqual([model.from, model.to, model.players, model.total], [1, 3, 3, 9]);
// A count sent for a day that is not covered is not shown as a value.
assert.equal(buildQuotaPlayersModel({ ...data, rows: [{ position: 1, nickname: 'A', total: 1, counts: [5, 1, 0, 0] }] }).rows[0].counts[0], null);

const makeHost = () => ({ innerHTML: '', querySelector: () => null, querySelectorAll: () => [] });
const host = makeHost();
renderQuotaPlayers(host, { data, state: QUOTA_PLAYERS_DEFAULTS, filters });
for (const text of [
  'Par joueur et par jour',
  'Blocages',
  'Ouvertures de la boutique',
  'Vega',
  'Sans pseudo',
  'Total du jour',
  '9 blocages · 3 joueurs',
  '01/12*',
  'journée en cours, incomplète',
  'non mesuré',
  'mesure commencée le 29/11',
  'comptes de test et administrateurs exclus',
  'act-sticky',
])
  assert.ok(host.innerHTML.includes(text), text);
assert.ok(!host.innerHTML.includes('<b>Orion'), 'nickname escaped');
assert.ok(!host.innerHTML.includes('never-read'), 'no identifier rendered');
assert.equal((host.innerHTML.match(/act-uncovered/g) || []).length, 5, 'one header, three rows and the day total are not covered');
assert.equal((host.innerHTML.match(/act-zero/g) || []).length, 3, 'three measured zeros');
assert.ok(!host.innerHTML.includes('data-quota-page'), 'a single page shows no pager');
assert.match(host.innerHTML, /<select data-quota-filter>.*Nouvelles quêtes.*Rejeux.*<\/select>/s);

// Shop view: origins as filter, its own definition, pager with totals over every player.
renderQuotaPlayers(host, {
  data: { ...data, view: 'shop', players: 60, total: 140, offset: 25, more: true },
  state: { view: 'shop', filter: 'other', offset: 25 },
  filters: { ...filters, includeInternal: true },
});
for (const text of [
  'Toutes les origines',
  'Autres / non renseignées',
  'Aventure verrouillée',
  'Fonction Premium',
  '140 ouvertures · 60 joueurs',
  'Joueurs 26 à 28 sur 60. Les totaux couvrent tous les joueurs.',
  'comptes internes inclus',
  'ne prouve pas une ouverture volontaire',
])
  assert.ok(host.innerHTML.includes(text), text);
assert.match(host.innerHTML, /data-quota-page="-1">/, 'previous page enabled');
assert.match(host.innerHTML, /<option value="other" selected>/);

// Honest states: loading, failure, a stale answer of the other view, nothing covered, nothing found.
renderQuotaPlayers(host, { state: QUOTA_PLAYERS_DEFAULTS, loading: true });
assert.match(host.innerHTML, /Chargement du tableau/);
renderQuotaPlayers(host, { state: QUOTA_PLAYERS_DEFAULTS, failed: true });
assert.match(host.innerHTML, /Tableau par joueur indisponible/);
renderQuotaPlayers(host, { data, state: { view: 'shop', filter: 'all', offset: 0 } });
assert.match(host.innerHTML, /indisponible/, 'blocks are never shown under the shop view');
renderQuotaPlayers(host, {
  data: { ...data, players: 0, total: 0, rows: [], eventsStart: null, columns: data.columns.map((c) => ({ ...c, covered: false, total: null })) },
  state: QUOTA_PLAYERS_DEFAULTS,
});
assert.match(host.innerHTML, /Aucun jour de la période n’est couvert/);
assert.ok(!host.innerHTML.includes('<table'), 'no table of invented zeros');
renderQuotaPlayers(host, { data: { ...data, players: 0, total: 0, rows: [] }, state: QUOTA_PLAYERS_DEFAULTS });
assert.match(host.innerHTML, /Aucun blocage sur la période et le motif choisis/);

// EN and ES are complete.
for (const [locale, text] of [
  ['en', 'By player and by day'],
  ['es', 'Por jugador y por día'],
]) {
  renderQuotaPlayers(host, { data, state: QUOTA_PLAYERS_DEFAULTS, filters, t: createTranslator({ locale }).t, locale });
  assert.ok(host.innerHTML.includes(text), text);
  assert.ok(!host.innerHTML.includes('admin.activity.'), 'no raw key in ' + locale);
}

// The cockpit hosts the table inside the Quotas block only when it is given one.
const day = (d) => ({ day: d, players: 1, started: 1, newLimit: 15, replayLimit: 5 });
const activity = { today: '2026-12-01', dataStart: '2026-11-29', settings: {}, daily: [day('2026-11-30'), day('2026-12-01')], time: {}, behaviour: {}, premium: {} };
const cockpit = makeHost();
renderActivityCockpit(cockpit, { activity, conversion: null });
assert.ok(!cockpit.innerHTML.includes('data-quota-players'));
renderActivityCockpit(cockpit, { activity, conversion: null, quotaPlayers: { data, state: QUOTA_PLAYERS_DEFAULTS } });
assert.ok(cockpit.innerHTML.includes('<div data-quota-players></div>'));
assert.ok(cockpit.innerHTML.indexOf('data-quota-players') > cockpit.innerHTML.indexOf('actLimits'), 'after the limits chart');
console.log('analytics-quota-players-tests passed');
