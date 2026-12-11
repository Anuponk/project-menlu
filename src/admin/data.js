export const parisDate = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(now);
const dayMs = 864e5;
export const shiftDate = (day, offset) =>
  new Date(Date.parse(day + 'T00:00:00Z') + offset * dayMs).toISOString().slice(0, 10);
const validDay = (day) =>
  typeof day === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) &&
  shiftDate(day, 0) === day;

export function periodFor({ days, from, to }, today = parisDate()) {
  if (days === 'custom') {
    if (!validDay(from) || !validDay(to) || from > to || to >= today) return null;
    const length = (Date.parse(to) - Date.parse(from)) / dayMs + 1;
    return length <= 90 ? { from, until: shiftDate(to, 1), to, days: length } : null;
  }
  const length = [1, 7, 30, 90].includes(+days) ? +days : 7;
  return { from: shiftDate(today, -length), until: today, to: shiftDate(today, -1), days: length };
}

export const dimensions = {
  date: 'Date',
  adventure: 'Aventure',
  constellation: 'Constellation',
  quest: 'Quête',
  player: 'Joueur',
  difficulty: 'Difficulté du catalogue',
  channel: 'Canal',
  severity: 'Gravité',
  signature: 'Signature',
  plan: 'Premium / Gratuit',
  platform: 'Plateforme observée',
  version: 'Version Android observée',
  screen: 'Écran',
  previous: 'Écran d’origine',
  outcome: 'Issue de l’envoi',
  participation: 'Participation au Défi',
};
const campaignAxes = [
  'date',
  'adventure',
  'constellation',
  'quest',
  'player',
  'difficulty',
  'plan',
  'platform',
  'version',
];
export const metrics = {
  players: [
    'Joueurs actifs uniques',
    campaignAxes,
    'Comptes distincts ayant une tentative de campagne observable.',
  ],
  attempts: [
    'Tentatives distinctes',
    campaignAxes,
    'Couples compte et opération racine. Les réinitialisations sont regroupées.',
  ],
  wins: [
    'Résolutions confirmées',
    campaignAxes,
    'Tentatives liées à un reçu canonique ou legacy, dédupliquées.',
  ],
  minutes: [
    'Minutes des quêtes terminées',
    campaignAxes,
    'Somme des durées valides du run gagnant, de 1 seconde à 6 heures.',
  ],
  badges: [
    'Badges nouvellement attribués',
    campaignAxes,
    'Différence entre badges avant et après le reçu, lorsque les deux états sont établis.',
  ],
  signups: ['Inscriptions effectives', ['date'], 'Identité confirmée et première adhésion Lumen.'],
  shop: [
    'Ouvertures de boutique',
    ['date', 'channel', 'player'],
    'Événements shop_open enregistrés.',
  ],
  blocks: [
    'Blocages quota',
    ['date', 'channel', 'player'],
    'Premiers gestes refusés, événements limit_block.',
  ],
  purchases: [
    'Achats confirmés',
    ['date', 'channel', 'player'],
    'Achats vérifiés dans le ledger, tests exclus.',
  ],
  incidents: [
    'Ouvertures d’incident',
    ['date', 'severity', 'signature'],
    'Avis d’ouverture pour la période choisie.',
  ],
  // #1252: #1078 and #1036 measures, read from the existing journals.
  screens: [
    'Ouvertures d’écran (V2)',
    ['date', 'screen', 'previous', 'player'],
    'Arrivées sur un écran de la V2, comptes connectés, hors comptes internes (#1078).',
  ],
  screen_visitors: [
    'Comptes ayant ouvert un écran',
    ['date', 'screen', 'previous', 'player'],
    'Comptes distincts sur la période, jamais la somme des jours (#1078).',
  ],
  reminders: [
    'Rappels du Défi préparés',
    ['date', 'outcome'],
    'Une ligne par appareil et jour de Défi, conservée 7 jours. Envoyé ne veut dire ni reçu ni ouvert (#1036).',
  ],
  reminded: [
    'Comptes-jours avec rappel envoyé',
    ['date', 'participation'],
    'Participation : Défi commencé le jour du rappel, rattrapage exclu. Corrélation, pas causalité (#1036).',
  ],
};
// Unique accounts are never summed across days or groups.
export const uniqueMetrics = ['players', 'screen_visitors'];
// #1252: dimensions that can cross an analysis, as a filter or as a series.
export function crossings(metric, axis) {
  const allowed = Object.hasOwn(metrics, metric) ? metrics[metric][1] : [];
  return allowed.filter((d) => !['date', 'player', axis].includes(d));
}
const safeValue = (v) =>
  typeof v === 'string' &&
  /^[A-Za-z0-9 ._+:|-]{1,64}$/.test(v) &&
  !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(v);
// At most three explicit filters, never the axis, the series, a date or an account.
export function sanitizeCrossing(metric, axis, series, filters) {
  const allowed = crossings(metric, axis);
  const kept = allowed.includes(series) ? series : '';
  const clean = {};
  for (const [key, value] of Object.entries(filters && typeof filters === 'object' ? filters : {}))
    if (allowed.includes(key) && key !== kept && safeValue(value) && Object.keys(clean).length < 3)
      clean[key] = value;
  return { series: kept, filters: clean };
}
export function metricSelection(metric, axis) {
  const name = Object.hasOwn(metrics, metric) ? metric : 'players';
  return { metric: name, axis: metrics[name][1].includes(axis) ? axis : 'date' };
}
export function fresh(at, now, minutes) {
  const difference = Date.parse(now) - Date.parse(at);
  return Number.isFinite(difference) && difference >= 0 && difference <= minutes * 60_000;
}
const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const rate = (a, b) => (Number.isFinite(a) && b > 0 ? (100 * a) / b : null);
export const number = (v) => (typeof v === 'number' && Number.isFinite(v) ? fmt.format(v) : '—');
export const percent = (v) => (v == null ? '—' : number(v) + ' %');

const capacityKeys = [
  'database',
  'egress',
  'log_query',
  'log_ingestion',
  'edge',
  'auth',
  'storage',
];
export const capacityNames = {
  database: 'Base Postgres',
  egress: 'Egress',
  log_query: 'Log Query',
  log_ingestion: 'Log Ingestion',
  edge: 'Edge Functions',
  auth: 'Auth / MAU',
  storage: 'Storage',
  actions: 'GitHub Actions · minutes facturées',
  actions_jobs: 'GitHub Actions · durée des jobs',
};
// Completeness stays on the Supabase quotas; billed GitHub minutes join the
// limiting factor when a fresh reading exists (#1217). Unavailable sources and
// the job duration, which has no ceiling, never measure.
export function capacityStatus(rows, asOf) {
  const current = (rows ?? []).filter((c) => !c.unavailable && fresh(c.read_at, asOf, 1440));
  const measured = current
    .map((c) => ({
      ...c,
      ratio:
        c.consumed == null || c.quota == null
          ? null
          : rate(Math.max(+c.consumed, Number(c.projected ?? c.consumed)), +c.quota),
    }))
    .filter((c) => c.ratio != null)
    .sort((a, b) => b.ratio - a.ratio);
  const limiting = measured[0];
  const complete = capacityKeys.every((key) => measured.some((c) => c.metric === key));
  return {
    limiting,
    complete,
    color:
      limiting?.ratio > 80 ? 'red' : limiting?.ratio >= 70 ? 'orange' : complete ? 'green' : 'gray',
  };
}

// #1215: the GitHub supplement is reported beside the ratio, never inside it.
function availabilityAppoint(appoint) {
  if (!(appoint?.samples > 0)) return '';
  const failures =
    appoint.gapFailures > 0
      ? ', ' + number(appoint.gapFailures) + ' échec(s) hors couverture o2switch'
      : '';
  return ' · appoint GitHub ' + number(appoint.samples) + failures;
}

export function overviewCards(data, period, compare) {
  const { activity = {}, sync = {}, availability = {}, incidents = [], asOf } = data;
  const hasCoverage =
    availability.expected > 0 &&
    availability.samples >= Math.ceil(availability.expected * 0.95) &&
    fresh(availability.lastWorkerAt, asOf, 20);
  const uptime = hasCoverage ? rate(availability.successful, availability.samples) : null;
  const appoint = availabilityAppoint(availability.appoint);
  const confirmed = sync.terminal >= 10 ? rate(sync.success, sync.terminal) : null;
  const persistent = sync.persistent ?? 0;
  const temporary = sync.temporary ?? 0;
  const syncFresh = fresh(sync.sampledAt, asOf, 20);
  const critical = incidents.filter((i) => i.severity === 'P0' || i.severity === 'P1').length;
  const incidentFresh = fresh(data.incidentSampledAt, asOf, 20);
  const cap = capacityStatus(data.capacity, asOf);
  const covered = data.dataStart != null && period.from > data.dataStart;
  const referenceFrom = shiftDate(period.from, -period.days);
  const canCompare =
    compare && covered && referenceFrom > data.dataStart && activity.reference >= 10;
  const delta = canCompare ? rate(activity.current - activity.reference, activity.reference) : null;
  return [
    {
      id: 'availability',
      title: 'Disponibilité 24 h',
      value: percent(uptime),
      color: uptime == null ? 'gray' : uptime >= 99.9 ? 'green' : uptime >= 99 ? 'orange' : 'red',
      detail:
        number(availability.samples) +
        ' / ' +
        number(availability.expected) +
        ' sondes o2switch' +
        appoint,
      status: uptime == null ? 'Couverture insuffisante' : 'Fenêtre glissante',
      target: 'health',
    },
    {
      id: 'sync',
      title: 'Synchronisation',
      value: syncFresh || persistent || temporary ? number(persistent + temporary) : '—',
      color: persistent
        ? 'red'
        : temporary
          ? 'orange'
          : syncFresh && confirmed != null
            ? 'green'
            : 'gray',
      detail: 'Hydratation confirmée ' + percent(confirmed),
      status: persistent
        ? 'Blocage ≥15 min'
        : temporary
          ? 'Blocage temporaire'
          : syncFresh && confirmed != null
            ? 'Aucun blocage observé'
            : 'Couverture insuffisante',
      target: 'health',
    },
    {
      id: 'incidents',
      title: 'Incidents critiques',
      value: critical || incidentFresh ? number(critical) : '—',
      color: critical ? 'red' : incidents.length ? 'orange' : incidentFresh ? 'green' : 'gray',
      detail: number(incidents.length) + ' épisode(s) actif(s) observé(s)',
      status: critical
        ? 'Critique actif'
        : incidents.length
          ? 'Incident significatif'
          : incidentFresh
            ? 'Aucun actif'
            : 'Source indisponible',
      target: 'health',
    },
    {
      id: 'capacity',
      title: 'Capacité Free',
      value: percent(cap.limiting?.ratio),
      color: cap.color,
      detail: cap.limiting ? capacityNames[cap.limiting.metric] : 'Relevés horodatés attendus',
      status:
        cap.color === 'gray'
          ? 'Périmètre incomplet'
          : cap.color === 'green'
            ? 'Sous le seuil'
            : 'À surveiller',
      target: 'capacity',
    },
    {
      id: 'players',
      title: 'Joueurs actifs',
      value: covered ? number(activity.current) : '—',
      color: delta == null ? 'gray' : delta < -25 ? 'red' : delta <= -10 ? 'orange' : 'green',
      detail:
        delta == null
          ? 'Effectifs ou comparaison insuffisants'
          : (delta >= 0 ? '+' : '') + percent(delta) + ' vs période précédente',
      status:
        delta == null ? 'Comparaison indisponible' : delta <= -10 ? 'En baisse' : 'Stable / hausse',
      target: 'explorer',
    },
  ];
}

export const kpiRules = {
  availability: [
    'Sondes o2switch OK / sondes o2switch valides, un créneau de 5 min au plus, sur les 288 créneaux des 24 h glissantes qui précèdent le créneau en cours.',
    'Vert ≥99,9 % (aucun échec sur 288), orange ≥99 % (au plus 2 échecs), rouge <99 %. Gris sous 95 % de couverture (274 créneaux) ou après 20 min sans sonde o2switch.',
    'L’appoint GitHub est affiché à part et n’entre pas dans le ratio. La dernière sonde et les incidents restent indépendants du ratio.',
  ],
  sync: [
    'Comptes distincts signalés par hydratation ou outbox. Le taux couvre les issues terminales d’hydratation hors réseau/offline.',
    'Rouge dès un blocage ≥15 min, orange en dessous. Vert sans blocage avec moniteurs frais et au moins 10 observations terminales.',
  ],
  incidents: [
    'Signatures et épisodes ouverts non résolus. L’acquittement ne clôt pas un incident.',
    'Rouge dès P0 ou P1, orange si P2, vert si la couverture est fraîche et aucun épisode actif.',
  ],
  capacity: [
    'Maximum des ratios réels et projetés sur les relevés récents. Les plafonds instantanés utilisent le réel.',
    'Vert <70 %, orange 70 à 80 % inclus, rouge >80 %. Le périmètre et les relevés de plus de 24 h restent explicites.',
  ],
  players: [
    'Comptes distincts avec une tentative de campagne. Comparaison de périodes civiles complètes, en Europe/Paris.',
    'Vert si baisse <10 %, orange de 10 à 25 % de baisse, rouge au-delà. Gris si moins de 10 comptes de référence ou couverture incomplète.',
  ],
};

export function csvText(headers, rows) {
  const cell = (value) => {
    const raw = String(value ?? '');
    const formula = typeof value === 'string' && /^[\s]*[=+@-]/.test(raw);
    return '"' + (formula ? "'" : '') + raw.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

// #1216: compatibility matrix — one row per indicator, one cell per proposed axis.
export function compatibility() {
  const axes = Object.keys(dimensions);
  return {
    axes,
    rows: Object.entries(metrics).map(([key, [label, allowed]]) => ({
      key,
      label,
      cells: axes.map((axis) => allowed.includes(axis)),
    })),
  };
}
// Only fixed analysis settings are kept: never a chart selection, a search or an account.
const favoriteKeys = [
  'days',
  'from',
  'to',
  'compare',
  'metric',
  'axis',
  'graphics',
  'segment',
  'series',
  'filters',
];
export function favoriteValues(state) {
  const values = {};
  for (const key of favoriteKeys) if (Object.hasOwn(state ?? {}, key)) values[key] = state[key];
  const chosen = metricSelection(values.metric, values.axis);
  values.metric = chosen.metric;
  values.axis = chosen.axis;
  if (![1, 7, 30, 90, 'custom'].includes(values.days)) values.days = 7;
  values.compare = values.compare !== false;
  if (
    !['all', 'free', 'premium'].includes(values.segment) ||
    !metrics[chosen.metric][1].includes('plan')
  )
    values.segment = 'all';
  Object.assign(
    values,
    sanitizeCrossing(chosen.metric, chosen.axis, values.series, values.filters),
  );
  if (!['auto', 'table', 'heat', 'funnel'].includes(values.graphics)) values.graphics = 'auto';
  for (const key of ['from', 'to']) if (!validDay(values[key])) values[key] = '';
  return values;
}
export function sanitizeFavorites(list) {
  return (Array.isArray(list) ? list : [])
    .flatMap((f) => {
      if (!f || typeof f.name !== 'string' || !f.name.trim()) return [];
      const values = favoriteValues(f.values);
      return [
        {
          ...(typeof f.id === 'string' ? { id: f.id } : {}),
          key: JSON.stringify(values),
          values,
          name: f.name.trim().slice(0, 80),
        },
      ];
    })
    .slice(0, 12);
}
export const coverageLabel = (value) =>
  value == null ? null : 'Couverture de l’axe ' + percent(Math.round(value * 1000) / 10);
// The file name states what was exported: view, indicator, axis and period.
export function exportName(view, period, metric, axis, series = '', filtered = false) {
  const parts = ['lumen', view];
  if (view === 'explorer') parts.push(metric, axis);
  if (view === 'explorer' && series) parts.push('par', series);
  if (view === 'explorer' && filtered) parts.push('filtre');
  if (period) parts.push(period.from, period.to);
  return parts.join('-').replace(/[^A-Za-z0-9_-]/g, '') + '.csv';
}
