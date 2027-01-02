import { LUMEN_SUPABASE_URL, LUMEN_SUPABASE_KEY } from '../persistence/config.js';
import {
  dimensions,
  metrics,
  metricSelection,
  periodFor,
  parisDate,
  shiftDate,
  number,
  csvText,
  kpiRules,
  compatibility,
  coverageLabel,
  exportName,
  favoriteValues,
  sanitizeFavorites,
  crossings,
  sanitizeCrossing,
  uniqueMetrics,
} from './data.js';
import {
  attribute,
  barRows,
  button,
  compareRows,
  empty,
  groupedBars,
  multiSeriesChart,
  note,
  panel,
  row,
  select,
  seriesChart,
  seriesLegend,
  stamp,
  table,
  text,
} from './presentation.js';
import {
  capacityFormHtml,
  capacityPayload,
  releaseFormHtml,
  releasePayload,
  renderCapacity,
  pauseFormHtml,
  pausePayload,
  pausableModules,
  renderReleases,
} from './operations.js';
import { voyagerFormHtml, voyagerPayload } from './voyager.js';
import { storeReviewView } from './store-review.js';
import {
  overview,
  playerDetail,
  playerHeaders,
  playerPlan,
  playerRows,
  premiumDetail,
  support,
  views,
  visiblePlayerName,
} from './views.js';
import { mountSupportWorkspace, mountSyncInvestigations } from './support-tools.js';

const q = (selector) => document.querySelector(selector);
const gate = q('#gate'),
  display = q('#cockpit'),
  drawer = q('#drawer');
const controls = q('#controls'),
  results = q('#results');
const authClient = globalThis.supabase?.createClient(LUMEN_SUPABASE_URL, LUMEN_SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storage: localStorage,
    detectSessionInUrl: false,
  },
});
const legacyView = {
  overview: 'overview',
  players: 'players',
  activity: 'explorer',
  acquisition: 'business',
  journeys: 'gameplay',
  sync: 'health',
  support: 'support',
};

const settings = {
  view: 'overview',
  days: 7,
  from: '',
  to: '',
  compare: true,
  metric: 'players',
  axis: 'date',
  focus: null,
  graphics: 'auto',
  series: '',
  filters: {},
  includeInternal: false,
  // #1360: window after the quest 6 win (24 h or 7 days).
  funnelWindow: 168,
  voluntaryDays: 14,
  journeyDays: 14,
  journeySuspect: false,
  journey: null,
  sourceDays: 30,
  sourceFilters: null,
  internal: false,
  active: true,
  segment: 'all',
  order: 'recent',
  offset: 0,
  query: '',
  tab: 'conversion',
  hiddenColumns: {},
  widths: {},
};
const current = { ...settings };
// #1566: the player opened in Support from Joueurs 360° (consumed by the next render).
let supportTarget = null;
let owner = null,
  generation = 0,
  checking = 0,
  request = 0,
  details = 0,
  lastGateCheck = 0;
const cache = new Map();
const resultKey = () => current.view + ':' + current.tab;
let shownTable = null;
let sort = null;
let dataForView = null;
let lastOverview = null;
let catalogue = null;
// #1252: favourites live on the server, per administrator. Read on demand only.
let favoriteList = null;
let favoriteRead = null;
let legacyFavorites = [];

async function getCatalogue() {
  if (!catalogue) {
    catalogue = Promise.all([
      import('../campaign/canonical-quests.js'),
      import('../campaign/content.js'),
    ])
      .then(([data, content]) => ({
        quests: new Map(data.canonicalQuestList().map((quest) => [quest.id, quest])),
        constellations: new Map(content.CONTENT_CONSTELLATIONS.map((v) => [v.id, v.label])),
        packs: new Map(content.CONTENT_PACKS.map((v) => [v.id, v.displayName])),
      }))
      .catch((error) => {
        catalogue = null;
        throw error;
      });
  }
  return catalogue;
}

const safePreferenceKeys = [
  'days',
  'active',
  'from',
  'to',
  'compare',
  'metric',
  'axis',
  'graphics',
  'segment',
  'series',
  'filters',
  'hiddenColumns',
  'widths',
];
const preferencesKey = (id) => 'lumenCockpitCentral-v1:' + id;
function savePreferences() {
  if (!owner) return;
  try {
    localStorage.setItem(
      preferencesKey(owner),
      JSON.stringify(Object.fromEntries(safePreferenceKeys.map((key) => [key, current[key]]))),
    );
  } catch {
    /* the cockpit remains usable without local storage */
  }
}
function restorePreferences() {
  Object.assign(current, settings);
  if (!owner) return;
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey(owner)) || '{}');
    for (const key of safePreferenceKeys) if (Object.hasOwn(saved, key)) current[key] = saved[key];
    // Favourites formerly kept in this browser are moved to the server once.
    legacyFavorites = sanitizeFavorites(saved.favorites);
    const chosen = metricSelection(current.metric, current.axis);
    Object.assign(
      current,
      sanitizeCrossing(chosen.metric, chosen.axis, current.series, current.filters),
    );
  } catch {
    /* discard invalid preferences */
  }
  readLocation();
}

function readLocation() {
  const params = new URLSearchParams(location.search);
  const target = location.hash.slice(1) || legacyView[params.get('section')];
  current.view = Object.hasOwn(views, target) ? target : 'overview';
  const days = params.get('days');
  if (days === 'custom') {
    current.days = days;
    current.from = params.get('from') || '';
    current.to = params.get('to') || '';
  } else if (['1', '7', '30', '90'].includes(days)) current.days = +days;
  if (!periodFor(current)) current.days = 7;
}
function updateLocation(push) {
  const url = new URL('/admin/', location.origin);
  url.hash = current.view;
  url.searchParams.set('days', current.days);
  if (current.days === 'custom') {
    url.searchParams.set('from', current.from);
    url.searchParams.set('to', current.to);
  }
  history[push ? 'pushState' : 'replaceState'](null, '', url.pathname + url.search + url.hash);
}

function showGate(message, retry = false) {
  gate.hidden = false;
  display.hidden = true;
  q('#gate-status').textContent = message;
  q('#gate-retry').hidden = !retry;
}
function clearIdentity() {
  owner = null;
  generation++;
  request++;
  details++;
  supportTarget = null;
  cache.clear();
  favoriteList = null;
  favoriteRead = null;
  legacyFavorites = [];
  lastOverview = null;
  shownTable = null;
  dataForView = null;
  sort = null;
  results.replaceChildren();
  controls.replaceChildren();
  q('#drawer-content').replaceChildren();
  q('#drawer-title').textContent = '';
  if (drawer.open) drawer.close();
}
function denied() {
  clearIdentity();
  showGate('Ce compte ne dispose pas de l’accès administrateur.', true);
}

async function rpc(name, args = {}, { cached = true, expected = owner } = {}) {
  if (!expected || expected !== owner) throw Error('session changed');
  const g = generation,
    key = name + JSON.stringify(args);
  if (cached && cache.has(key)) return cache.get(key);
  const response = await authClient.rpc(name, args);
  if (g !== generation || expected !== owner) throw Error('session changed');
  if (response.error) {
    if (response.error.code === '42501' || response.status === 401 || response.status === 403) {
      // Write denial does not revoke a separate read capability.
      if (cached) denied();
    }
    const error = Error('source unavailable');
    error.code = response.error.code;
    throw error;
  }
  if (cached) {
    if (cache.size >= 20) cache.delete(cache.keys().next().value);
    cache.set(key, response.data);
  }
  return response.data;
}

async function verifySession(session) {
  const id = session?.user?.id;
  const marker = ++checking;
  if (!id) {
    clearIdentity();
    showGate('Connectez-vous dans Lumen avec votre compte administrateur, puis ouvrez le cockpit.');
    return;
  }
  const changed = owner !== id;
  if (changed) {
    clearIdentity();
    showGate('Vérification de l’accès administrateur…');
  }
  try {
    const reply = await authClient.rpc('lumen_get_internal_capabilities');
    if (marker !== checking) return;
    const allowed =
      Array.isArray(reply.data) && reply.data.some((c) => c.capability === 'analytics_cockpit');
    if (reply.error) {
      clearIdentity();
      showGate('La vérification de l’accès est indisponible.', true);
      return;
    }
    if (!allowed) {
      denied();
      return;
    }
    lastGateCheck = Date.now();
    owner = id;
    gate.hidden = true;
    display.hidden = false;
    if (changed) {
      restorePreferences();
      await load();
    }
  } catch {
    if (marker !== checking) return;
    clearIdentity();
    showGate('La vérification de l’accès est indisponible.', true);
  }
}

async function start() {
  if (!authClient) {
    showGate('La connexion à Lumen est indisponible.', true);
    return;
  }
  let observed = false;
  authClient.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED' && session?.user?.id === owner) return;
    observed = true;
    queueMicrotask(() => void verifySession(session));
  });
  try {
    const result = await authClient.auth.getSession();
    if (!observed && result.error) showGate('La session Lumen est indisponible.', true);
    else if (!observed) await verifySession(result.data?.session);
  } catch {
    if (!observed) showGate('La session Lumen est indisponible.', true);
  }
}

const period = () => periodFor(current) ?? periodFor(settings);
const windowArgs = (range = period()) => ({
  p_actor: owner,
  p_from: range.from,
  p_until: range.until,
});
// « Joueurs » reads a live window for the preset periods: « 1 jour » is the last 24
// hours, up to now. Chosen dates, and every other view, keep whole Paris days.
const liveWindow = () => current.view === 'players' && current.days !== 'custom';
const hasPeriod = () => ['overview', 'players', 'explorer', 'gameplay'].includes(current.view);
const choose = (name, label, values, selected) => select(name, label, values, selected);
const tabs = [
  ['conversion', 'Boutique et conversion'],
  ['acquisition', 'Acquisition et défi'],
  ['screens', 'Navigation V2'],
  ['push', 'Rétention et rappels'],
  ['signup', 'Conversion volontaire'],
  ['guests', 'Parcours invités'],
  ['sources', 'Sources des joueurs'],
  ['reviews', 'Avis Google Play'],
];
function nav() {
  q('#main-nav').innerHTML = ['Pilotage', 'Exploitation', 'Administration']
    .map(
      (group) =>
        '<span class="nav-group">' +
        group +
        '</span>' +
        Object.entries(views)
          .filter(([, v]) => v[1] === group)
          .map(
            ([id, v]) =>
              '<a class="nav-link" href="/admin/#' +
              id +
              '"' +
              attribute('route', id) +
              '><span class="icon" aria-hidden="true">◇</span>' +
              v[0] +
              '</a>',
          )
          .join(''),
    )
    .join('');
}

function pageHeader() {
  const [title, , desc] = views[current.view];
  q('#page-title').textContent = title;
  q('#crumb').textContent = title;
  q('#page-description').textContent = desc;
  for (const a of document.querySelectorAll('[data-route]')) {
    if (a.dataset.route === current.view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const r = period();
  q('#scope').textContent = hasPeriod()
    ? liveWindow()
      ? (r.days === 1 ? 'Dernières 24 heures' : r.days + ' derniers jours') +
        ' · jusqu’à maintenant'
      : r.from + (r.days === 1 ? '' : ' → ' + r.to) + ' · Europe/Paris · jours complets'
    : '';
}
const dateFields = () =>
  '<div class="filters"><label class="filter">Du <input type="date" data-field="from" value="' +
  text(current.from) +
  '"></label><label class="filter">Au <input type="date" data-field="to" value="' +
  text(current.to) +
  '"></label></div>';
function periodControls() {
  const buttons = [1, 7, 30, 90, 'custom']
    .map(
      (item) =>
        '<button type="button" class="btn" data-action="period"' +
        attribute('value', item) +
        ' aria-pressed="' +
        (current.days === item) +
        '">' +
        (item === 'custom'
          ? 'Dates'
          : item === 1
            ? liveWindow()
              ? '24 h'
              : '1 jour'
            : item + ' j') +
        '</button>',
    )
    .join('');
  return (
    '<div class="filters"><span class="period" aria-label="Période">' +
    buttons +
    '</span>' +
    (['overview', 'explorer'].includes(current.view)
      ? '<label class="filter"><input type="checkbox" data-field="compare"' +
        (current.compare ? ' checked' : '') +
        '> Comparer</label>'
      : '') +
    (current.days === 1
      ? '<span class="fresh">' +
        (liveWindow() ? 'Dernières 24 heures' : 'Dernier jour complet') +
        '</span>'
      : '') +
    '</div>' +
    (current.days === 'custom' ? dateFields() : '')
  );
}
function tableControls() {
  const premium = current.view === 'premium';
  return (
    '<form class="filters" data-search><label class="filter">Recherche <input class="field search" name="query" type="search" maxlength="100" placeholder="Pseudo ou email" value="' +
    text(current.query) +
    '"></label><button class="btn" type="submit">Rechercher</button>' +
    choose(
      'segment',
      premium ? 'Droit' : 'Filtrer les joueurs',
      [
        ['all', 'Tous'],
        ['free', 'Gratuit'],
        ['premium', 'Premium'],
        // #1378: temporary accounts are players, never Premium accounts.
        ...(premium ? [['grant', 'Octroi actif']] : [['temporary', 'Temporaires'], ['computer', 'Ordinateur observé (30 j)']]),
      ],
      current.segment,
    ) +
    choose(
      'order',
      'Tri',
      [
        ['recent', 'Dernière présence'],
        ['newest', 'Inscription'],
        ['name', 'Pseudo'],
        ['plan', 'Statut Premium'],
      ],
      current.order,
    ) +
    (premium
      ? ''
      : '<label class="filter"><input type="checkbox" data-field="active"' +
        (current.active !== false ? ' checked' : '') +
        '> Actifs sur la période</label><label class="filter"><input type="checkbox" data-field="internal"' +
        (current.internal ? ' checked' : '') +
        '> Inclure les comptes internes (QA/admin)</label>') +
    '</form>'
  );
}
// The explorer state, normalised against the compatibility matrix.
function explorerState() {
  const { metric, axis } = metricSelection(current.metric, current.axis);
  const crossing = sanitizeCrossing(
    metric,
    axis,
    axis === 'player' ? '' : current.series,
    current.filters,
  );
  Object.assign(current, { metric, axis }, crossing);
  return { metric, axis, ...crossing, crossed: Object.keys(crossing.filters).length > 0 };
}
function chartModes({ metric, axis, series, crossed }) {
  return axis === 'date'
    ? [
        ['auto', series ? 'Courbes par série' : 'Courbe'],
        ['table', 'Tableau'],
        ...(series || metrics[metric][1].includes('difficulty')
          ? [['heat', 'Carte de chaleur']]
          : []),
        // The funnel reads its own source, without crossings.
        ...(metric === 'shop' && !series && !crossed ? [['funnel', 'Tunnel de conversion']] : []),
      ]
    : [
        ['auto', series ? 'Barres groupées' : 'Barres'],
        ['table', 'Tableau'],
      ];
}
function explorerControls() {
  const state = explorerState();
  const { metric, axis } = state;
  const modes = chartModes(state);
  if (!modes.some(([k]) => k === current.graphics)) current.graphics = 'auto';
  const seriesChoices = axis === 'player' ? [] : crossings(metric, axis);
  return (
    '<div class="filters">' +
    choose(
      'metric',
      'Indicateur',
      Object.entries(metrics).map(([k, v]) => [k, v[0]]),
      metric,
    ) +
    choose(
      'axis',
      'Axe',
      metrics[metric][1].map((k) => [k, dimensions[k]]),
      axis,
    ) +
    (seriesChoices.length
      ? choose(
          'series',
          'Séries',
          [
            ['', 'Aucune'],
            ...seriesChoices
              .filter((k) => !Object.hasOwn(current.filters, k))
              .map((k) => [k, dimensions[k]]),
          ],
          current.series,
        )
      : '') +
    choose('graphics', 'Graphique', modes, current.graphics) +
    (metrics[metric][1].includes('difficulty')
      ? choose(
          'segment',
          'Segment',
          [
            ['all', 'Tous'],
            ['free', 'Gratuit'],
            ['premium', 'Premium'],
          ],
          current.segment,
        )
      : '') +
    button('Matrice', 'matrix') +
    button('Enregistrer la vue', 'favorite') +
    button(favoriteList ? 'Favoris (' + favoriteList.length + ')' : 'Favoris', 'favorites') +
    '</div>'
  );
}
function viewControls() {
  controls.innerHTML =
    (hasPeriod() ? periodControls() : '') +
    (['players', 'premium'].includes(current.view) ? tableControls() : '') +
    (current.view === 'explorer' ? explorerControls() : '') +
    (current.view === 'business'
      ? '<div class="subtabs">' +
        tabs
          .map(
            ([k, label]) =>
              '<button class="btn" type="button" data-action="business-tab"' +
              attribute('value', k) +
              ' aria-pressed="' +
              (current.tab === k) +
              '">' +
              label +
              '</button>',
          )
          .join('') +
        '</div>'
      : '');
}
function message(copy) {
  q('#notice').textContent = copy;
}

async function readView(expected) {
  const args = windowArgs();
  switch (current.view) {
    case 'overview':
      return rpc('lumen_admin_cockpit_overview', args);
    case 'players':
    case 'premium':
      return rpc('lumen_admin_cockpit_players', {
        ...args,
        p_query: current.query,
        p_plan: playerPlan(current.view, current.segment),
        p_order: current.order,
        p_offset: current.offset,
        // #1209: QA/admin accounts stay out of « Joueurs » unless explicitly included.
        p_internal: current.view === 'premium' || current.internal === true,
        p_active: current.view === 'players' && current.active !== false,
        p_live: liveWindow(),
      });
    case 'explorer': {
      const proposed = explorerState();
      if (
        proposed.metric === 'shop' &&
        proposed.axis === 'date' &&
        current.graphics === 'funnel' &&
        !proposed.series &&
        !proposed.crossed
      ) {
        return {
          funnel: await rpc(
            'lumen_admin_cockpit_shop_funnel',
            { ...args, p_compare: current.compare },
            { expected },
          ),
        };
      }
      // Without series, the heat map crosses date and catalogue difficulty (#1213).
      const axis =
        proposed.axis === 'date' && current.graphics === 'heat' && !proposed.series
          ? 'heat'
          : proposed.axis;
      const used = [axis, proposed.series, ...Object.keys(proposed.filters)];
      const mapping = used.some((d) => ['difficulty', 'heat'].includes(d))
        ? Object.fromEntries(
            [...(await getCatalogue()).quests].map(([id, r]) => [id, r.difficulty.label]),
          )
        : null;
      const meta = used.some((d) => ['quest', 'adventure', 'constellation'].includes(d))
        ? await getCatalogue()
        : null;
      return {
        catalogue: meta,
        ...(await rpc(
          'lumen_admin_cockpit_explore',
          {
            ...args,
            p_metric: proposed.metric,
            p_axis: axis,
            p_segment:
              metrics[proposed.metric][1].includes('difficulty') && ['free', 'premium'].includes(current.segment)
                ? current.segment
                : 'all',
            p_compare: current.compare,
            p_focus: current.focus,
            p_difficulty: mapping,
            // #1252: explicit server-side crossings and series, sent only when chosen.
            ...(proposed.crossed ? { p_filters: proposed.filters } : {}),
            ...(proposed.series ? { p_series: proposed.series } : {}),
          },
          { expected },
        )),
      };
    }
    case 'gameplay':
      return {
        data: await rpc('lumen_admin_cockpit_gameplay', args),
        catalogue: await getCatalogue(),
      };
    case 'health':
      return rpc('lumen_admin_cockpit_health', { p_actor: owner });
    case 'capacity':
      return rpc('lumen_admin_cockpit_capacity', { p_actor: owner });
    case 'business': {
      // #1365: the voluntary conversion (before / after) and the #1360 journey, together.
      if (current.tab === 'signup') {
        const internal = { p_include_internal: current.includeInternal };
        const [voluntary, funnel] = await Promise.all([
          rpc('lumen_admin_voluntary_signup_1365', { p_days: current.voluntaryDays, ...internal }).catch(() => null),
          rpc('lumen_admin_signup_funnel_1360', { p_days: 30, p_window_hours: current.funnelWindow, ...internal }).catch(
            () => null,
          ),
        ]);
        return { voluntary, funnel };
      }
      // #1504: the temporary profiles of the period, or the timeline of one of them.
      if (current.tab === 'guests') {
        const [answer, meta] = await Promise.all([
          (current.journey
            ? rpc('lumen_admin_guest_journey_1504', { p_guest: current.journey }).then((detail) => ({ detail: detail ?? {} }))
            : rpc('lumen_admin_guest_journeys_1504', {
                p_days: current.journeyDays,
                p_include_internal: current.includeInternal,
                p_include_suspect: current.journeySuspect,
              }).then((journeys) => ({ journeys }))
          ).catch(() => ({ failed: true })),
          getCatalogue(),
        ]);
        return { ...answer, quests: meta.quests };
      }
      // #1507: the new players of a period by origin, and what followed.
      if (current.tab === 'sources') {
        const { acquisitionPeriod } = await import('../ui/analytics-acquisition-sources.js');
        const f = (current.sourceFilters ??= acquisitionPeriod(current.sourceDays));
        return rpc('lumen_admin_acquisition_1507', {
          p_from: f.from,
          p_to: f.to,
          p_source: f.source || null,
          p_campaign: f.campaign || null,
          p_content: f.content || null,
          p_platform: f.platform || null,
          p_include_internal: current.includeInternal,
        })
          .then((sources) => ({ sources }))
          .catch(() => ({ failed: true }));
      }
      if (current.tab === 'reviews') return rpc('lumen_admin_store_review_1606').catch(() => ({ failed: true }));
      const names = {
        conversion: 'lumen_admin_conversion',
        acquisition: 'lumen_admin_engagement',
        screens: 'lumen_admin_screen_adoption',
        push: 'lumen_admin_push_retention',
      };
      const internal = { p_include_internal: current.includeInternal };
      return rpc(
        names[current.tab],
        current.tab === 'push'
          ? internal
          : current.tab === 'screens'
            ? { p_days: 30, ...internal }
            : { p_days: 30 },
      );
    }
    case 'releases': {
      // One grouped read on opening: proofs, observed versions and public build.
      const [version, releases, build, daily, pauses, health, restoration, backups, voyager] = await Promise.all([
        rpc('lumen_admin_version_health', { p_days: 7 }).catch(() => null),
        rpc('lumen_admin_cockpit_releases', { p_actor: owner }).catch(() => null),
        fetch('/build-info.json', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        // #1498: written by the o2switch cron next to build-info.json.
        fetch('/release-status.json', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        // #1458: emergency pauses, never served from the cockpit cache.
        rpc('lumen_admin_module_pause', { p_expected_user_id: owner }, { cached: false }).catch(() => null),
        rpc('lumen_admin_release_health').catch(() => null),
        // #1550: absent before its migration, the panel says so.
        rpc('lumen_admin_restoration_trend').catch(() => null),
        // #1459: absent before its migration, the panel says so.
        rpc('lumen_admin_backup_checks').catch(() => null),
        // #1590: absent before its migration, the panel says so.
        rpc('lumen_admin_voyager', { p_expected_user_id: owner }, { cached: false }).catch(() => null),
      ]);
      return { version, releases, build, daily, pauses, health, restoration, backups, voyager };
    }
    default:
      return null;
  }
}
const premiumHeaders = ['Joueur', 'Email admin', 'Droit effectif', 'Origine', 'Octroi'];
const searchInput = (value) =>
  '<label>Rechercher <input class="field search" type="search" data-local-query value="' +
  text(value) +
  '"></label>';
let localQuery = '';
let localPage = 0;
function deskTable(headers, rows, { drill, paged = false, exportable = true } = {}) {
  const key = resultKey();
  const hidden = (current.hiddenColumns[key] ?? []).filter((i) => i > 0 && i < headers.length);
  const widths = current.widths[key] ?? {};
  const search = localQuery.trim().toLocaleLowerCase('fr');
  const filtered = rows.filter(
    (r) =>
      !search ||
      r.values.some((val) =>
        String(val ?? '')
          .toLocaleLowerCase('fr')
          .includes(search),
      ),
  );
  if (sort) filtered.sort((a, b) => compareRows(a, b, sort));
  const start = paged ? 0 : localPage * 25;
  shownTable = { headers, rows: filtered, hidden, exportable };
  return (
    '<div class="inline table-tools">' +
    (paged ? '<span class="quiet">En-têtes · tri de la page</span>' : searchInput(localQuery)) +
    button('Colonnes', 'columns') +
    (exportable ? button(paged ? 'Exporter la page CSV' : 'Exporter CSV', 'export') : '') +
    '</div>' +
    table(headers, filtered.slice(start, start + 25), {
      id: views[current.view][0],
      drill,
      hide: hidden,
      widths,
      sort,
    }) +
    (!paged && filtered.length > 25
      ? '<div class="table-foot"><span>' +
        filtered.length +
        ' lignes</span><div class="inline">' +
        (localPage ? button('Précédente', 'local-page', localPage - 1) : '') +
        (start + 25 < filtered.length ? button('Suivante', 'local-page', localPage + 1) : '') +
        '</div></div>'
      : '')
  );
}
const shiftedReference = (day, r) => shiftDate(day, -r.days);
const zeroFor = (metric) =>
  [
    'players',
    'attempts',
    'wins',
    'signups',
    'screens',
    'screen_visitors',
    'reminders',
    'reminded',
  ].includes(metric)
    ? 0
    : null;
// Days of the selection, or the selected day only.
function selectedDays() {
  const r = period();
  return current.focus && current.axis === 'date'
    ? [current.focus]
    : Array.from({ length: r.days }, (_, i) => shiftDate(r.from, i));
}
function periodRows(data) {
  const r = period(),
    rows = data.rows ?? [];
  if (current.graphics === 'heat' && !current.series)
    return rows.map(({ key, current_value, reference_value }) => {
      const [day, difficulty] = key.split('|');
      return {
        key,
        day,
        difficulty,
        label: day + ' · ' + labelFor(difficulty, null, 'difficulty'),
        current: current_value,
        reference: reference_value,
      };
    });
  if (current.series) return seriesRows(data);
  if (current.axis !== 'date')
    return rows.map((item) => ({
      key: item.key,
      current: item.current_value,
      reference: current.compare ? item.reference_value : null,
      label: item.label ?? labelFor(item.key, data.catalogue),
    }));
  const keyed = new Map(rows.map((item) => [item.key, item]));
  const zero = zeroFor(current.metric);
  return selectedDays().map((day) => {
    const v = keyed.get(day),
      previous = shiftedReference(day, r);
    return {
      key: day,
      label: day,
      current: data.dataStart && day > data.dataStart ? (v?.current_value ?? zero) : null,
      reference:
        current.compare && data.dataStart && previous > data.dataStart
          ? (v?.reference_value ?? zero)
          : null,
    };
  });
}
// #1252: one row per axis value and series. Days before the source stay unmeasured.
function seriesRows(data) {
  const r = period();
  const keyed = new Map((data.rows ?? []).map((item) => [item.key + '\u0000' + item.series, item]));
  const series = seriesOf(data);
  const zero = zeroFor(current.metric);
  const keys =
    current.axis === 'date'
      ? selectedDays()
      : [...new Set((data.rows ?? []).map((item) => item.key))];
  return keys.flatMap((key) =>
    series.map((s) => {
      const v = keyed.get(key + '\u0000' + s.key);
      const measured = current.axis !== 'date' || (data.dataStart && key > data.dataStart);
      const referenceMeasured =
        current.axis !== 'date' || (data.dataStart && shiftedReference(key, r) > data.dataStart);
      return {
        key,
        day: key,
        level: s.key,
        series: s.key,
        seriesLabel: s.label,
        label: (current.axis === 'date' ? key : labelFor(key, data.catalogue)) + ' · ' + s.label,
        axisLabel: current.axis === 'date' ? key : labelFor(key, data.catalogue),
        current: measured ? (v?.current_value ?? zero) : null,
        reference: current.compare && referenceMeasured ? (v?.reference_value ?? zero) : null,
      };
    }),
  );
}
const seriesOf = (data) =>
  (data.series ?? []).map((s) => ({
    key: s.key,
    total: s.total,
    label: labelFor(s.key, data.catalogue, current.series),
  }));
const dimensionLabels = {
  screen: {
    play: 'Jouer',
    sky: 'Mon ciel',
    constellation: 'Constellation',
    challenges: 'Défis',
    rankings: 'Classements',
    social: 'Social',
    account: 'Mon espace',
    none: 'Ouverture de l’app',
  },
  outcome: {
    sent: 'Envoyé',
    skipped: 'Non envoyé',
    failed: 'Échec',
    ambiguous: 'Issue inconnue',
    pending: 'En cours',
  },
  participation: {
    participated: 'Défi commencé le jour même',
    not_participated: 'Pas de Défi ce jour-là',
  },
};
dimensionLabels.previous = dimensionLabels.screen;
function labelFor(key, catalogue, dimension = current.axis) {
  if (key === 'unknown')
    return ['platform', 'version'].includes(dimension) ? 'Non observée' : 'Non renseigné';
  if (dimension === 'plan') return key === 'premium' ? 'Premium' : 'Gratuit';
  if (dimension === 'platform' && key === 'android') return 'App Android';
  if (dimensionLabels[dimension]?.[key]) return dimensionLabels[dimension][key];
  if (!catalogue || !['quest', 'adventure', 'constellation'].includes(dimension))
    return (
      {
        stripe: 'Stripe',
        play: 'Google Play',
        web: 'Web',
        hydration: 'Hydratation',
        outbox: 'Sauvegardes',
      }[key] ?? key
    );
  if (dimension === 'quest')
    return catalogue.quests.get(key)?.ordinal ? 'Quête ' + catalogue.quests.get(key).ordinal : key;
  return (
    (dimension === 'constellation' ? catalogue.constellations : catalogue.packs).get(key) ?? key
  );
}
function heatChart(values, range, levelName = 'Difficulté') {
  if (!values.length) return note('Aucune observation pour cette période.');
  const dates = [...new Set(values.map(({ day }) => day))].sort().slice(-21);
  const levels = [...new Set(values.map((v) => v.level ?? v.difficulty))];
  if (!current.series) levels.sort();
  const indexed = new Map(
    values.map((item) => [item.day + '|' + (item.level ?? item.difficulty), item]),
  );
  const max = Math.max(1, ...values.map(({ current }) => Number(current) || 0));
  return (
    '<div class="table-wrap"><table class="heat"><caption>Dernières dates observées · jusqu’à 21</caption>' +
    '<thead><tr><th scope="col">' +
    text(levelName) +
    '</th>' +
    dates.map((day) => '<th scope="col">' + text(day.slice(5)) + '</th>').join('') +
    '</tr></thead><tbody>' +
    levels
      .map((level) => {
        const sample = values.find((v) => (v.level ?? v.difficulty) === level);
        return (
          '<tr><th scope="row">' +
          text(sample?.seriesLabel ?? labelFor(level, null, 'difficulty')) +
          '</th>' +
          dates
            .map((day) => {
              const item = indexed.get(day + '|' + level);
              const value = item?.current ?? null;
              const shade = Math.round(((Number(value) || 0) / max) * 5);
              return (
                '<td>' +
                (day < range.from || value == null
                  ? '—'
                  : '<button class="heat-cell heat-' +
                    shade +
                    '" type="button" data-action="mark"' +
                    attribute('value', current.series ? day : item.key) +
                    ' aria-label="' +
                    text(item.label + ' · ' + number(value)) +
                    '">' +
                    number(value) +
                    '</button>') +
                '</td>'
              );
            })
            .join('') +
          '</tr>'
        );
      })
      .join('') +
    '</tbody></table></div>'
  );
}
function seriesPanel(values, data, title) {
  const series = seriesOf(data);
  const byKey = new Map(values.map((v) => [v.key + '\u0000' + v.series, v.current]));
  const valueOf = (key, s) => byKey.get(key + '\u0000' + s) ?? null;
  const truncated =
    data.seriesCount > series.length
      ? note(
          'Les ' +
            series.length +
            ' séries les plus fortes sur ' +
            data.seriesCount +
            ' sont affichées ; filtrez pour voir les autres.',
        )
      : '';
  if (current.graphics === 'heat')
    return (
      seriesLegend(series) + heatChart(values, period(), dimensions[current.series]) + truncated
    );
  if (current.axis === 'date')
    return (
      seriesLegend(series) + multiSeriesChart(selectedDays(), series, valueOf, title) + truncated
    );
  const groups = [
    ...new Map(values.map((v) => [v.key, { key: v.key, label: v.axisLabel }])).values(),
  ]
    .map((g) => ({
      ...g,
      size: series.reduce((n, s) => n + (Number(valueOf(g.key, s.key)) || 0), 0),
    }))
    .sort((a, b) => b.size - a.size)
    .slice(0, 12);
  return seriesLegend(series) + groupedBars(groups, series, valueOf) + truncated;
}
function renderExplorer(data) {
  const { metric, axis, series, filters, crossed } = explorerState(),
    r = period();
  if (data.funnel) {
    const stages = ['Visite boutique', 'Clic sur l’offre', 'Checkout', 'Achat Premium confirmé'];
    const funnel = data.funnel;
    return panel(
      'Tunnel boutique',
      'Comptes distincts · ordre chronologique · étapes dans la période et à J+7 maximum',
      (funnel.current
        ? barRows(stages.map((label, i) => ({ label, current: funnel.current[i] })))
        : empty('Couverture insuffisante pour calculer le tunnel.')) +
        deskTable(
          ['Étape', 'Sélection', 'Référence'],
          stages.map((label, i) => row(label, funnel.current?.[i], funnel.reference?.[i])),
        ),
    );
  }
  const values = periodRows(data);
  const delta = (p) =>
    p.current != null && p.reference != null
      ? Math.round((p.current - p.reference) * 100) / 100
      : null;
  const list = values.map((p) => ({
    key: p.key,
    values: series
      ? [p.axisLabel, p.seriesLabel, p.current, p.reference, delta(p)]
      : [p.label, p.current, p.reference, delta(p)],
  }));
  const covered = data.dataStart && r.from > data.dataStart;
  const total = covered ? number(data.total) : '—';
  const drill = axis === 'player' ? 'open-player' : 'mark';
  const coverage = coverageLabel(data.coverage);
  const r0 = r.from + (r.days === 1 ? '' : ' → ' + r.to);
  const catalogueOf = data.catalogue;
  const chips = [
    ['Période ' + r0 + (current.compare ? ' · comparée à ' + r.days + ' j précédents' : ''), ''],
    ...(['free', 'premium'].includes(current.segment)
      ? [
          [
            'Droit au début de la tentative : ' +
              (current.segment === 'premium' ? 'Premium' : 'Gratuit'),
            button('Retirer le droit', 'clear-segment'),
          ],
        ]
      : []),
    ...Object.entries(filters).map(([dimension, value]) => [
      dimensions[dimension] + ' : ' + labelFor(value, catalogueOf, dimension),
      button('Retirer', 'remove-filter', dimension),
    ]),
    ...(series ? [['Séries : ' + dimensions[series], button('Sans séries', 'clear-series')]] : []),
    ...(current.focus
      ? [
          [
            'Sélection : ' + labelFor(current.focus, catalogueOf),
            button('Effacer la sélection', 'clear-focus') +
              // A selected group becomes an explicit server filter, to cross another axis.
              (axis !== 'date' &&
              crossings(metric, '').includes(axis) &&
              Object.keys(filters).length < 3
                ? button('Garder comme filtre', 'keep-filter')
                : ''),
          ],
        ]
      : []),
  ];
  const uniques = uniqueMetrics.includes(metric);
  const title = metrics[metric][0];
  const chart =
    current.graphics === 'table'
      ? ''
      : series
        ? seriesPanel(values, data, title)
        : current.graphics === 'heat'
          ? heatChart(values, r)
          : axis === 'date'
            ? seriesChart(values, title, { previousOffset: r.days })
            : barRows(values.slice(0, 12), 'mark');
  return (
    '<div class="inline active-filters" aria-label="Filtres appliqués">' +
    chips
      .map(([label, action]) => '<span class="tag">' + text(label) + '</span>' + action)
      .join('') +
    '</div>' +
    panel(
      title,
      'Total de période ' +
        total +
        ' · ' +
        dimensions[axis] +
        (series ? ' × ' + dimensions[series] : '') +
        (coverage ? ' · ' + coverage : ''),
      chart +
        note(metrics[metric][2]) +
        (crossed ? note('Croisement calculé sur le serveur, filtres combinés par « et ».') : ''),
    ) +
    panel(
      'Résultats',
      data.groupCount > 1000
        ? 'Les 1 000 premiers groupes sont disponibles. Affinez le filtre pour exporter.'
        : uniques
          ? 'Calcul indépendant des uniques sur toute la période et pour chaque série'
          : 'Valeurs du tableau identiques au graphique',
      deskTable(
        series
          ? [dimensions[axis], dimensions[series], 'Sélection', 'Référence', 'Écart']
          : [dimensions[axis], 'Sélection', 'Référence', 'Écart'],
        list,
        { drill },
      ),
    )
  );
}
function renderGameplay({ data, catalogue: catalog }) {
  const mapped = data.map((entry) => {
    const q = catalog.quests.get(entry.quest);
    return {
      ...entry,
      label: q ? 'Quête ' + q.ordinal : entry.quest,
      difficulty: q?.difficulty?.label ?? 'Non renseignée',
    };
  });
  const norms = new Map();
  for (const entry of mapped) {
    if (entry.timed < 10 || entry.median_seconds == null) continue;
    if (!norms.has(entry.difficulty)) norms.set(entry.difficulty, []);
    norms.get(entry.difficulty).push(entry.median_seconds);
  }
  const scores = [...norms].map(([key, v]) => [
    key,
    v.sort((a, b) => a - b)[Math.floor(v.length / 2)],
  ]);
  const normsByDifficulty = new Map(scores);
  return (
    panel(
      'Résolutions par quête',
      'La durée couvre les tentatives terminées avec un temps valide',
      deskTable(
        [
          'Quête',
          'Difficulté',
          'Tentatives',
          'Résolutions',
          'Temps valides',
          'Médiane (s)',
          'Indice (n/N)',
          'Erreur (n/N)',
          'Signal',
        ],
        mapped.map((r) => ({
          key: r.quest,
          values: [
            r.label,
            r.difficulty,
            r.attempts,
            r.wins,
            r.timed,
            r.median_seconds,
            r.hints_sample ? r.hints + ' / ' + r.hints_sample : null,
            r.errors_sample ? r.errors + ' / ' + r.errors_sample : null,
            r.timed < 10
              ? 'Faible effectif'
              : r.median_seconds >= 1.5 * (normsByDifficulty.get(r.difficulty) ?? Infinity)
                ? 'À examiner'
                : '—',
          ],
        })),
        { drill: 'quest' },
      ),
    ) +
    note(
      'La difficulté provient du catalogue. Durée des tentatives inachevées et abandons de campagne indisponibles pour ce relevé.',
    )
  );
}
async function renderHealth(data, expected) {
  results.innerHTML =
    '<div class="two">' +
    panel(
      'Supervision et incidents',
      'Épisodes ouverts et acquittement explicite',
      '<div id="incident-list"></div>',
    ) +
    panel(
      'État des sources',
      'Dernière observation et comparaisons de performance',
      '<div id="health-source"></div>',
    ) +
    '</div>' +
    panel(
      'Diagnostics joueurs',
      'Rapports assainis, historique et filtres de la source',
      '<div id="sync-investigations" class="diagnostic-incidents"></div>',
    );
  const investigations = q('#sync-investigations');
  void mountSyncInvestigations(investigations, {
    client: authClient,
    authorized: () => expected === request && !!owner,
    days: current.days === 'custom' ? 30 : current.days,
  });
  const [{ renderHealthCockpit }, { renderCriticalIncidents }, { createTranslator }] =
    await Promise.all([
      import('../ui/health-cockpit.js'),
      import('../ui/critical-incidents.js'),
      import('../ui/i18n.js'),
    ]);
  if (expected !== request || !owner) return;
  const { t } = createTranslator({ locale: 'fr' });
  renderHealthCockpit(q('#health-source'), data.health, { t });
  renderCriticalIncidents(q('#incident-list'), data.incidents, {
    t,
    acknowledge: async (signature, episode) => {
      const accepted = await rpc(
        'lumen_admin_ack_critical_incident',
        { p_signature: signature, p_episode: episode },
        { cached: false },
      );
      if (accepted !== false) cache.clear();
      return accepted !== false;
    },
  });
}
async function renderBusiness(data, expected) {
  const t = current.tab;
  results.innerHTML =
    panel(
      tabs.find(([id]) => id === t)?.[1] ?? 'Business',
      t === 'push'
        ? 'Fenêtres par cohorte selon la couverture de la source'
        : t === 'signup'
          ? 'Invités ayant gagné la quête 6 · avant / après la levée du blocage'
          : t === 'guests'
            ? 'Profils temporaires · dernier état connu, cause seulement si elle a été observée'
            : t === 'sources'
              ? 'Première arrivée mesurable · origine nommée seulement avec une preuve'
            : t === 'reviews'
              ? 'Sollicitations et réponses, sans aucun identifiant de joueur'
            : 'Fenêtre du rapport existant · 30 jours',
      '<div id="business-detail"></div>',
    );
  if (t === 'reviews') results.querySelector('#business-detail').innerHTML = storeReviewView(data);
  if (t === 'conversion') {
    const f = data.funnelShop ?? {},
      q = data.funnelBlocked ?? {},
      cohort = data.retention ?? {};
    const steps = (source, keys) => keys.map(([key, label]) => ({ label, current: source[key] }));
    results.querySelector('#business-detail').innerHTML = !data.eventsStart
      ? empty('Les visites et blocages ne sont pas mesurés sur la période.')
      : '<div class="two">' +
        panel(
          'Tunnel boutique',
          'Comptes distincts · ordre chronologique',
          barRows(
            steps(f, [
              ['visitors', 'Visiteurs'],
              ['cta', 'Clic sur l’offre'],
              ['checkout', 'Checkout'],
              ['purchase', 'Achats confirmés'],
            ]),
          ),
        ) +
        panel(
          'Après blocage',
          'Comptes distincts · fenêtres identiques',
          barRows(
            steps(q, [
              ['blocked', 'Bloqués'],
              ['shop', 'Boutique'],
              ['checkout', 'Checkout'],
              ['purchase', 'Achats confirmés'],
            ]),
          ),
        ) +
        '</div>' +
        table(
          ['Population', 'Journées-joueurs', 'Retour J+1 (%)', 'Retour J+7 (%)'],
          [
            row(
              'Bloqués',
              cohort.blocked?.playerDays,
              cohort.blocked?.playerDays >= 10 ? cohort.blocked.j1 : null,
              cohort.blocked?.j7Eligible >= 10 ? cohort.blocked.j7 : null,
            ),
            row(
              'Référence',
              cohort.reference?.playerDays,
              cohort.reference?.playerDays >= 10 ? cohort.reference.j1 : null,
              cohort.reference?.j7Eligible >= 10 ? cohort.reference.j7 : null,
            ),
          ],
        ) +
        note(
          'Les retours décrivent une corrélation. Pourcentages affichés à partir de dix journées admissibles.',
        );
    return;
  }
  const [{ createTranslator }, engagement, screens, push, funnel, voluntary, journeys, sources] = await Promise.all([
    import('../ui/i18n.js'),
    import('../ui/analytics-engagement.js'),
    import('../ui/analytics-screens.js'),
    import('../ui/analytics-push.js'),
    import('../ui/analytics-signup-funnel.js'),
    import('../ui/analytics-voluntary-signup.js'),
    import('../ui/analytics-guest-journeys.js'),
    import('../ui/analytics-acquisition-sources.js'),
  ]);
  if (expected !== request || !owner) return;
  const host = q('#business-detail'),
    { t: translate } = createTranslator({ locale: 'fr' });
  if (t === 'acquisition') engagement.renderAnalyticsEngagement(host, data, { t: translate });
  const internalOptions = {
    data,
    t: translate,
    includeInternal: current.includeInternal,
    onInternal: (include) => {
      current.includeInternal = include;
      void load();
    },
  };
  if (t === 'screens') screens.renderScreenAdoption(host, internalOptions);
  if (t === 'push') push.renderPushRetention(host, internalOptions);
  if (t === 'sources')
    sources.renderAcquisitionSources(host, {
      data: data?.sources,
      failed: !!data?.failed,
      filters: current.sourceFilters ?? {},
      days: current.sourceDays,
      includeInternal: current.includeInternal,
      t: translate,
      onChange: (next) => {
        current.sourceDays = next.days;
        current.sourceFilters = next.filters;
        if ('includeInternal' in next) current.includeInternal = next.includeInternal;
        void load();
      },
    });
  if (t === 'guests') {
    const change = (values) => {
      Object.assign(current, values);
      void load();
    };
    journeys.renderGuestJourneys(host, {
      data: data?.journeys,
      detail: data?.detail ?? null,
      quests: data?.quests,
      failed: !!data?.failed,
      days: current.journeyDays,
      includeInternal: current.includeInternal,
      includeSuspect: current.journeySuspect,
      t: translate,
      onDays: (journeyDays) => change({ journeyDays }),
      onInternal: (includeInternal) => change({ includeInternal }),
      onSuspect: (journeySuspect) => change({ journeySuspect }),
      onOpen: (journey) => change({ journey }),
      onClose: () => change({ journey: null }),
    });
  }
  if (t === 'signup') {
    host.innerHTML = '<div id="voluntary-detail"></div><div id="funnel-detail"></div>';
    voluntary.renderVoluntarySignup(q('#voluntary-detail'), {
      data: data?.voluntary,
      failed: !data?.voluntary,
      days: current.voluntaryDays,
      t: translate,
      onDays: (days) => {
        current.voluntaryDays = days;
        void load();
      },
    });
    funnel.renderSignupFunnel(q('#funnel-detail'), {
      ...internalOptions,
      data: data?.funnel,
      failed: !data?.funnel,
      windowHours: current.funnelWindow,
      onWindow: (hours) => {
        current.funnelWindow = hours;
        void load();
      },
    });
  }
}
async function renderVersions(data, expected) {
  results.innerHTML = renderReleases(data);
  const [{ renderVersionHealth }, { createTranslator }] = await Promise.all([
    import('../ui/analytics-versions.js'),
    import('../ui/i18n.js'),
  ]);
  if (expected !== request || !owner) return;
  renderVersionHealth(q('#version-data'), data.version, {
    t: createTranslator({ locale: 'fr' }).t,
  });
}

async function render(data, expected = request) {
  const v = current.view;
  shownTable = null;
  if (v === 'overview') {
    lastOverview = data;
    results.innerHTML = overview(data, period(), current.compare);
  } else if (['players', 'premium'].includes(v)) {
    const premium = v === 'premium',
      level = premium
        ? data.canWritePremium
          ? 'Octrois et retraits · permission d’écriture active'
          : 'Consultation seule'
        : 'Une page serveur de 25 comptes';
    const footer =
      '<div class="table-foot"><span>Page ' +
      (current.offset / 25 + 1) +
      '</span><div class="inline">' +
      (current.offset ? button('Précédente', 'page', current.offset - 25) : '') +
      (data.hasMore ? button('Suivante', 'page', current.offset + 25) : '') +
      '</div></div>';
    results.innerHTML = panel(
      premium ? 'Comptes joueurs' : 'Annuaire joueurs',
      level,
      deskTable(premium ? premiumHeaders : playerHeaders, playerRows(data, premium), {
        drill: premium ? 'open-premium' : 'open-player',
        paged: true,
        exportable: !premium,
      }) + footer,
    );
  } else if (v === 'explorer') results.innerHTML = renderExplorer(data);
  else if (v === 'gameplay') results.innerHTML = renderGameplay(data);
  else if (v === 'capacity') results.innerHTML = renderCapacity(data);
  else if (v === 'health') await renderHealth(data, expected);
  else if (v === 'business') await renderBusiness(data, expected);
  else if (v === 'releases') await renderVersions(data, expected);
  else {
    results.innerHTML = support();
    const target = supportTarget,
      signedIn = owner;
    supportTarget = null;
    await mountSupportWorkspace(results, {
      client: authClient,
      owner,
      target,
      authorized: () => expected === request && owner === signedIn && current.view === 'support',
    });
  }
}
async function load() {
  if (!owner) return;
  const expected = owner,
    ticket = ++request;
  pageHeader();
  viewControls();
  shownTable = null;
  dataForView = null;
  results.innerHTML = empty('Chargement…');
  message('');
  try {
    const data = await readView(expected);
    if (ticket !== request || expected !== owner) return;
    dataForView = data;
    await render(data, ticket);
    if (ticket !== request || expected !== owner) return;
    message('Lecture ' + stamp(new Date().toISOString()));
  } catch {
    if (ticket === request && expected === owner)
      results.innerHTML = note('Cette source est indisponible.') + button('Réessayer', 'refresh');
  }
}
function go(view, { push = true, focus = null } = {}) {
  if (!Object.hasOwn(views, view)) return;
  current.view = view;
  current.offset = 0;
  current.focus = focus;
  current.query = '';
  current.segment = 'all';
  // Crossings are explicit: a navigation starts without them, like the right filter.
  current.series = '';
  current.filters = {};
  sort = null;
  localQuery = '';
  localPage = 0;
  dataForView = null;
  updateLocation(push);
  savePreferences();
  window.scrollTo(0, 0);
  void load();
}
function showDrawer(title, body) {
  q('#drawer-title').textContent = title;
  q('#drawer-content').innerHTML = body;
  if (!drawer.open) drawer.showModal();
}
async function openPlayer(id, premium) {
  const expected = owner,
    ticket = ++details;
  const present = dataForView?.rows?.find((r) => r.user_id === id);
  const label = present ? visiblePlayerName(present) : 'Compte joueur';
  showDrawer(label, empty('Chargement…'));
  try {
    const data = premium
      ? await rpc('lumen_admin_cockpit_premium', { p_actor: owner, p_target: id, p_action: 'read' })
      : await rpc('lumen_admin_cockpit_players', {
          ...windowArgs(),
          p_target: id,
          p_live: liveWindow(),
        });
    if (ticket !== details || expected !== owner || !drawer.open) return;
    const player = data.rows?.[0];
    if (premium) showDrawer(label, premiumDetail(data, label, id));
    else if (player) showDrawer(visiblePlayerName(player), playerDetail(player, data));
    else showDrawer(label, note('Compte Lumen introuvable.'));
  } catch {
    if (ticket === details && expected === owner && drawer.open)
      showDrawer(label, note('Détail indisponible.'));
  }
}
// #1252: favourites are stored on the server, configuration only. The former
// browser favourites are imported once, in the same call as the first read.
async function readFavorites(action = 'list', extra = {}) {
  const expected = owner;
  const pending = legacyFavorites;
  const migrate = action === 'list' && pending.length > 0;
  const reply = await rpc(
    'lumen_admin_cockpit_favorites',
    {
      p_actor: owner,
      p_action: migrate ? 'import' : action,
      ...(migrate ? { p_config: pending.map(({ name, values }) => ({ name, values })) } : extra),
    },
    { cached: false, expected },
  );
  if (expected !== owner) throw Error('session changed');
  if (migrate) {
    legacyFavorites = [];
    savePreferences();
  }
  favoriteList = sanitizeFavorites(reply?.favorites);
  return favoriteList;
}
// One read at a time, so that the former browser favourites are imported only once.
function listFavorites() {
  if (favoriteList) return Promise.resolve(favoriteList);
  const read = (favoriteRead ??= readFavorites().finally(() => {
    if (favoriteRead === read) favoriteRead = null;
  }));
  return read;
}
async function saveFavorite() {
  const values = favoriteValues(current);
  const { metric, axis, series, filters } = values;
  const name =
    metrics[metric][0] +
    ' · ' +
    dimensions[axis] +
    (series ? ' × ' + dimensions[series] : '') +
    Object.entries(filters)
      .map(([d, v]) => ' · ' + dimensions[d] + ' ' + v)
      .join('');
  try {
    await listFavorites();
    if (favoriteList.some((f) => f.key === JSON.stringify(values))) {
      message('Cette analyse est déjà enregistrée.');
    } else if (favoriteList.length >= 12) {
      message('Douze analyses favorites au plus : retirez-en une.');
    } else {
      await readFavorites('save', { p_name: name.slice(0, 80), p_config: values });
      message('Analyse enregistrée.');
    }
  } catch (error) {
    if (error.message !== 'session changed') message('Enregistrement indisponible.');
  }
  if (current.view === 'explorer') viewControls();
}
function matrix() {
  const { axes, rows } = compatibility();
  showDrawer(
    'Matrice de compatibilité',
    note(
      'Seuls les croisements mesurables sont proposés. La couverture de l’axe est affichée avec chaque résultat.',
    ) +
      table(
        ['Indicateur', ...axes.map((a) => dimensions[a])],
        rows.map((r) => row(r.label, ...r.cells.map((ok) => (ok ? '✓' : '—')))),
      ) +
      note(
        'Filtres et séries : toute dimension cochée de l’indicateur, hors date et joueur ; trois filtres et huit séries au plus.',
      ),
  );
}
function favoritesBody() {
  return favoriteList.length
    ? '<div class="quick">' +
        favoriteList
          .map(
            (f, i) =>
              button(f.name, 'restore-favorite', i) + button('Retirer', 'remove-favorite', i),
          )
          .join('') +
        '</div>'
    : empty('Aucune analyse favorite enregistrée.');
}
async function favorites() {
  const expected = owner,
    ticket = ++details;
  showDrawer('Analyses favorites', favoriteList ? favoritesBody() : empty('Chargement…'));
  try {
    await listFavorites();
    if (ticket !== details || expected !== owner || !drawer.open) return;
    showDrawer('Analyses favorites', favoritesBody());
    if (current.view === 'explorer') viewControls();
  } catch {
    if (ticket === details && expected === owner && drawer.open)
      showDrawer('Analyses favorites', note('Favoris indisponibles.'));
  }
}
function exportCsv() {
  if (!shownTable?.exportable) return;
  const { headers, rows, hidden } = shownTable;
  const keep = headers.map((_, i) => i).filter((i) => !hidden.includes(i));
  const csv = csvText(
    keep.map((i) => headers[i]),
    rows.map((r) => keep.map((i) => r.values[i])),
  );
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = exportName(
    current.view,
    hasPeriod() ? period() : null,
    current.metric,
    current.axis,
    current.series,
    Object.keys(current.filters).length > 0 || current.focus != null,
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
let refreshingCapacity = false;
function capacityForm() {
  showDrawer('Relevé de capacité', capacityFormHtml());
}
function releaseForm(kind) {
  showDrawer(
    kind === 'play_track' ? 'Relevé de piste Google Play' : 'Relevé du build GitHub',
    releaseFormHtml(kind),
  );
}
function columns() {
  if (!shownTable) return;
  const key = resultKey(),
    hide = current.hiddenColumns[key] ?? [],
    widths = current.widths[key] ?? {};
  showDrawer(
    'Colonnes du tableau',
    shownTable.headers
      .map(
        (name, i) =>
          '<div class="column-setting"><label><input type="checkbox" data-column="' +
          i +
          '"' +
          (hide.includes(i) ? '' : ' checked') +
          (i === 0 ? ' disabled' : '') +
          '> ' +
          text(name) +
          '</label>' +
          '<label>Largeur minimale <input type="number" class="field" min="85" max="420" step="5" data-width="' +
          i +
          '" value="' +
          (widths[i] ?? 120) +
          '" aria-label="' +
          text(name + ' · largeur minimale') +
          '"></label></div>',
      )
      .join(''),
  );
}
function activate(action, value) {
  switch (action) {
    case 'go':
      if (drawer.open) drawer.close();
      go(value);
      break;
    case 'refresh':
      cache.clear();
      void load();
      break;
    case 'fullscreen': {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.();
      change?.catch(() => message('Plein écran indisponible.'));
      break;
    }
    case 'close':
      drawer.close();
      break;
    case 'period': {
      const r = period();
      if (value === 'custom') {
        current.from = r.from;
        current.to = r.to;
      }
      current.days = value === 'custom' ? value : Number(value);
      current.focus = null;
      updateLocation(false);
      savePreferences();
      void load();
      break;
    }
    case 'business-tab':
      current.tab = value;
      current.journey = null;
      current.includeInternal = false;
      void load();
      break;
    case 'page':
      current.offset = +value;
      sort = null;
      void load();
      break;
    case 'local-page':
      localPage = +value;
      void render(dataForView);
      break;
    case 'sort': {
      const index = Number(value);
      sort = { index, order: sort?.index === index ? -sort.order : 1 };
      localPage = 0;
      void render(dataForView);
      [...results.querySelectorAll('[data-action="sort"]')]
        .find((b) => +b.dataset.value === index)
        ?.focus();
      break;
    }
    case 'columns':
      columns();
      break;
    case 'export':
      exportCsv();
      break;
    case 'open-player':
      void openPlayer(value, false);
      break;
    case 'open-premium':
      void openPlayer(value, true);
      break;
    case 'support-player':
      if (drawer.open) drawer.close();
      supportTarget = value;
      go('support');
      break;
    case 'overview-mark':
    case 'quest': {
      current.metric = action === 'quest' ? 'wins' : 'players';
      current.axis = action === 'quest' ? 'quest' : 'date';
      go('explorer', { focus: value });
      break;
    }
    case 'mark':
      current.focus = value;
      localPage = 0;
      void load();
      break;
    case 'clear-focus':
      current.focus = null;
      localPage = 0;
      void load();
      break;
    case 'favorite':
      void saveFavorite();
      break;
    case 'favorites':
      void favorites();
      break;
    case 'remove-filter': {
      const { [value]: _removed, ...rest } = current.filters;
      current.filters = rest;
      current.focus = null;
      localPage = 0;
      savePreferences();
      void load();
      break;
    }
    case 'keep-filter':
      if (current.focus != null && current.axis !== 'date') {
        current.filters = { ...current.filters, [current.axis]: current.focus };
        current.focus = null;
        // Back to the date axis: the operator then chooses the crossing axis or series.
        current.axis = 'date';
        current.graphics = 'auto';
        localPage = 0;
        savePreferences();
        void load();
      }
      break;
    case 'series-filter':
      // A series becomes an explicit filter; the chart returns to a single series.
      if (current.series && Object.keys(current.filters).length < 3) {
        current.filters = { ...current.filters, [current.series]: value };
        current.series = '';
        current.focus = null;
        localPage = 0;
        savePreferences();
        void load();
      }
      break;
    case 'clear-series':
      current.series = '';
      if (current.graphics === 'heat') current.graphics = 'auto';
      current.focus = null;
      savePreferences();
      void load();
      break;
    case 'matrix':
      matrix();
      break;
    case 'clear-segment':
      current.segment = 'all';
      current.focus = null;
      localPage = 0;
      savePreferences();
      void load();
      break;
    case 'restore-favorite': {
      const favorite = favoriteList?.[value];
      if (favorite) {
        Object.assign(current, favoriteValues(favorite.values));
        current.focus = null;
        drawer.close();
        updateLocation(false);
        savePreferences();
        void load();
      }
      break;
    }
    case 'remove-favorite': {
      const favorite = favoriteList?.[value];
      if (!favorite?.id) break;
      readFavorites('remove', { p_id: favorite.id })
        .then(() => {
          if (current.view === 'explorer') viewControls();
          return favorites();
        })
        .catch(() => message('Retrait indisponible.'));
      break;
    }
    case 'capacity-form':
      capacityForm();
      break;
    case 'capacity-refresh': {
      // #1217: the database re-reads its own automatic sources, then the view reloads.
      if (refreshingCapacity) break;
      const expected = owner;
      refreshingCapacity = true;
      message('Relecture des sources automatiques…');
      rpc(
        'lumen_admin_cockpit_refresh_capacity',
        { p_actor: expected },
        { cached: false, expected },
      )
        .then(() => {
          if (expected !== owner) return;
          cache.clear();
          message('');
          void load();
        })
        .catch(() => {
          if (expected === owner)
            message('Relecture automatique indisponible. Les relevés affichés restent inchangés.');
        })
        .finally(() => {
          refreshingCapacity = false;
        });
      break;
    }
    case 'release-form':
      releaseForm(value);
      break;
    case 'pause-form': {
      const label = pausableModules[String(value).split(':')[1]]?.[0];
      if (label) showDrawer('Pause d’urgence · ' + label, pauseFormHtml(value));
      break;
    }
    case 'voyager-form': {
      const form = voyagerFormHtml(value);
      if (form) showDrawer('Voyageur céleste', form);
      break;
    }
    case 'kpi': {
      const rule = kpiRules[value],
        r = period();
      const last = lastOverview;
      if (!rule || !last) break;
      const title = {
        availability: 'Disponibilité 24 h',
        sync: 'Synchronisation',
        incidents: 'Incidents critiques',
        capacity: 'Capacité Free',
        players: 'Joueurs actifs',
      }[value];
      const target = { capacity: 'capacity', players: 'explorer' }[value] ?? 'health';
      const evidence =
        value === 'availability'
          ? note(
              'Dernière sonde ' +
                stamp(last.availability?.last?.sampledAt) +
                ' · ' +
                (last.availability?.last?.ok == null
                  ? 'inconnue'
                  : last.availability.last.ok
                    ? 'saine'
                    : 'en échec'),
            )
          : value === 'players'
            ? note(
                'Période ' +
                  r.from +
                  ' → ' +
                  r.to +
                  ' · référence ' +
                  number(last.activity?.reference) +
                  ' comptes',
              )
            : '';
      showDrawer(
        title,
        '<h3>Calcul</h3><p>' +
          text(rule[0]) +
          '</p><h3>Seuils et couverture</h3><p>' +
          text(rule[1]) +
          '</p>' +
          evidence +
          button('Ouvrir ' + views[target][0], 'go', target, ' primary'),
      );
      break;
    }
  }
}

display.addEventListener('click', (event) => {
  const navLink = event.target.closest('[data-route]');
  if (navLink) {
    event.preventDefault();
    go(navLink.dataset.route);
    return;
  }
  const b = event.target.closest('[data-action]');
  if (b && owner) activate(b.dataset.action, b.dataset.value);
});
drawer.addEventListener('click', (event) => {
  const b = event.target.closest('[data-action]');
  if (b && owner) activate(b.dataset.action, b.dataset.value);
});
drawer.addEventListener('close', () => {
  // The close event is queued: a drawer reopened meanwhile keeps its new content.
  if (drawer.open) return;
  details++;
  q('#drawer-content').replaceChildren();
});
results.addEventListener('keydown', (event) => {
  const b = event.target;
  if (
    b.tagName.toLowerCase() === 'circle' &&
    b.dataset.action &&
    ['Enter', ' '].includes(event.key)
  ) {
    event.preventDefault();
    activate(b.dataset.action, b.dataset.value);
  }
});
display.addEventListener('change', (event) => {
  const input = event.target,
    name = input.dataset.field;
  if (!name) return;
  const old = current[name];
  current[name] = input.type === 'checkbox' ? input.checked : input.value;
  if (!periodFor(current)) {
    current[name] = old;
    input.value = old;
    message('Choisissez une période de 1 à 90 jours civils complets.');
    return;
  }
  if (name === 'metric') {
    const selected = metricSelection(current.metric, current.axis);
    current.axis = selected.axis;
    current.graphics = 'auto';
    current.segment = 'all';
    current.series = '';
    current.filters = {};
  }
  if (name === 'axis') {
    current.graphics = 'auto';
    // A dimension is either the axis, the series or a filter.
    const { [current.axis]: _dropped, ...rest } = current.filters;
    current.filters = rest;
    if (current.series === current.axis || current.axis === 'player') current.series = '';
  }
  if (name === 'series' && current.graphics === 'funnel') current.graphics = 'auto';
  current.offset = 0;
  localPage = 0;
  current.focus = null;
  updateLocation(false);
  savePreferences();
  void load();
});
results.addEventListener('input', (event) => {
  if (!event.target.hasAttribute('data-local-query') || !dataForView) return;
  const before = event.target,
    caret = before.selectionStart;
  localQuery = before.value;
  localPage = 0;
  void render(dataForView);
  const input = results.querySelector('[data-local-query]');
  input?.focus();
  input?.setSelectionRange(caret, caret);
});
results.addEventListener('pointerdown', (event) => {
  const handle = event.target.closest('[data-resize]');
  if (!handle) return;
  event.preventDefault();
  const th = handle.parentElement,
    start = event.clientX,
    original = th.getBoundingClientRect().width;
  const compute = (x) => Math.round(Math.max(85, Math.min(420, original + x - start)));
  const move = (e) => {
    th.style.minWidth = compute(e.clientX) + 'px';
  };
  document.addEventListener('pointermove', move);
  document.addEventListener(
    'pointerup',
    (e) => {
      document.removeEventListener('pointermove', move);
      const key = resultKey();
      current.widths = {
        ...current.widths,
        [key]: { ...current.widths[key], [handle.dataset.resize]: compute(e.clientX) },
      };
      savePreferences();
    },
    { once: true },
  );
});
drawer.addEventListener('change', (event) => {
  const item = event.target,
    key = resultKey();
  if (item.dataset.column != null) {
    const hide = new Set(current.hiddenColumns[key] ?? []);
    const id = +item.dataset.column;
    if (item.checked) hide.delete(id);
    else hide.add(id);
    current.hiddenColumns = { ...current.hiddenColumns, [key]: [...hide] };
  } else if (item.dataset.width != null) {
    const width = Math.max(85, Math.min(420, +item.value || 120));
    item.value = String(width);
    current.widths = {
      ...current.widths,
      [key]: { ...current.widths[key], [item.dataset.width]: width },
    };
  } else return;
  savePreferences();
  void render(dataForView);
});
display.addEventListener('submit', (event) => {
  if (!event.target.hasAttribute('data-search')) return;
  event.preventDefault();
  current.query = event.target.elements.query.value.trim();
  current.offset = 0;
  sort = null;
  void load();
});
const pendingForm = new WeakMap();
drawer.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('[data-premium],[data-capacity-form],[data-release-form],[data-pause-form],[data-voyager-form]') || !owner) return;
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const expected = owner,
    ticket = details;
  const error = form.querySelector('[role="alert"]');
  const data = Object.fromEntries(new FormData(form));
  let name, payload;
  if (form.dataset.premium) {
    const reason = data.reason.trim();
    if (reason.length < 3) {
      error.textContent = 'Saisissez un motif d’au moins trois caractères.';
      return;
    }
    const previous = pendingForm.get(form);
    const operation = previous?.reason === reason ? previous.operation : crypto.randomUUID();
    pendingForm.set(form, { reason, operation });
    name = 'lumen_admin_cockpit_premium';
    payload = {
      p_actor: expected,
      p_target: form.dataset.player,
      p_action: form.dataset.premium,
      p_reason: reason,
      p_operation: operation,
    };
  } else {
    const prepared = form.dataset.voyagerForm
      ? voyagerPayload(form.dataset.voyagerForm, data, expected)
      : form.dataset.pauseForm
      ? pausePayload(form.dataset.pauseForm, data, expected)
      : form.dataset.releaseForm
      ? releasePayload(form.dataset.releaseForm, data, expected)
      : capacityPayload(data, expected);
    if (prepared.error) {
      error.textContent = prepared.error;
      return;
    }
    ({ name, payload } = prepared);
  }
  error.textContent = '';
  submit.disabled = true;
  try {
    const reply = await rpc(name, payload, { cached: false, expected });
    if (expected !== owner) return;
    cache.clear();
    if (ticket !== details || !drawer.open) {
      void load();
      return;
    }
    if (form.dataset.premium) {
      showDrawer(
        form.dataset.label,
        note(
          reply.changed
            ? 'Droit effectif relu après opération.'
            : 'Le droit correspond déjà à la demande.',
        ) + premiumDetail(reply, form.dataset.label, form.dataset.player),
      );
    } else drawer.close();
    void load();
  } catch (failure) {
    if (expected !== owner || ticket !== details || !form.isConnected) return;
    error.textContent =
      failure.code === '42501'
        ? 'Cette opération exige une permission supplémentaire.'
        : failure.code === '40001'
        ? 'Le mode a changé entre-temps. Fermez, relisez l’état puis recommencez.'
        : 'Opération non confirmée. Vérifiez le motif ou les valeurs et réessayez.';
    submit.disabled = false;
  }
});

window.addEventListener('popstate', () => {
  if (!owner) return;
  readLocation();
  go(current.view, { push: false });
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && owner && Date.now() - lastGateCheck > 120_000) {
    void authClient.auth.getSession().then(({ data }) => verifySession(data?.session));
  }
});
q('#gate-retry').onclick = () =>
  authClient?.auth.getSession().then(({ data }) => verifySession(data?.session));
nav();
void start().catch(() => showGate('La connexion à Lumen est indisponible.', true));
