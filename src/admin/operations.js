// #1217 · Capacité & coûts and Versions & exploitation. Pure models plus HTML
// builders: every value comes from a timestamped reading (typed by an operator,
// taken by the database from its own sizes, or sent daily by a repository
// workflow that proves its identity), the bounded cockpit
// RPCs or the public build-info.json and release-status.json. No provider, log or GitHub call.
import { capacityNames, capacityStatus, fresh, number, percent } from './data.js';
import { button, link, note, panel, row, stamp, stateBadge, table, text } from './presentation.js';
import { voyagerPanel } from './voyager.js';

const REPOSITORY = 'https://github.com/Anuponk/project-menlu';
const FRESH_MINUTES = 1440;
const SHA = /^[0-9a-f]{40}$/;
const instant = ['database', 'storage', 'auth'];
const providers = { actions: 'GitHub', actions_jobs: 'GitHub' };
// A job duration has a window but no ceiling: informative, outside the thresholds.
const informative = ['actions_jobs'];
const scopes = {
  project: 'Projet partagé Lumen–SoldeZen',
  organization: 'Organisation Supabase',
  account: 'Compte GitHub',
  repository: 'Dépôt Anuponk/project-menlu',
};
const metricScopes = { actions: ['account'], actions_jobs: ['repository'] };
const origins = { automatic: 'Automatique', manual: 'Manuel' };
// Official places a manual reading is copied from; « Autre » is detailed in the note.
export const manualSources = [
  'Console Supabase · Usage de l’organisation',
  'Console Supabase · Rapports du projet',
  'GitHub · facturation du compte',
  'API GitHub · durée des jobs des runs',
  'Autre source, précisée en remarque',
];
const units = { requests: 'requêtes', accounts: 'comptes', minutes: 'minutes' };
const unitLabel = (unit) => units[unit] ?? unit ?? '';
const ratio = (value, quota) =>
  Number.isFinite(value) && Number.isFinite(quota) && quota > 0 ? (100 * value) / quota : null;
export const thresholdColor = (value) =>
  value == null ? 'gray' : value > 80 ? 'red' : value >= 70 ? 'orange' : 'green';
const colorLabel = { green: 'Sous 70 %', orange: '70 à 80 %', red: 'Au-delà de 80 %' };

export function formatCost(amount, currency) {
  if (!Number.isFinite(amount) || !['EUR', 'USD'].includes(currency)) return '—';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
}

const sameCycle = (a, b) =>
  (a.cycle_from ?? null) === (b.cycle_from ?? null) &&
  (a.cycle_until ?? null) === (b.cycle_until ?? null);
// A trend only compares two readings of the same unit, scope and cycle: a new
// cycle restarts a flow, another scope measures something else.
export function capacityTrend(reading, consumed) {
  const previous = reading.previous && !reading.previous.unavailable ? reading.previous : null;
  if (!previous || consumed == null || previous.consumed == null) return null;
  const comparable =
    previous.unit === reading.unit &&
    (previous.scope ?? reading.scope) === reading.scope &&
    sameCycle(previous, reading);
  return comparable
    ? { delta: consumed - Number(previous.consumed), readAt: previous.read_at }
    : { delta: null, readAt: previous.read_at };
}

// One row per known quota. A reading is « unavailable » when its source was
// declared or found missing, « stale » after 24 h, « missing » if never read.
// None of these states is ever turned into a zero.
export function capacityModel(rows, asOf) {
  const list = Array.isArray(rows) ? rows : [];
  const lines = Object.entries(capacityNames).map(([metric, label]) => {
    const m = list.find((r) => r.metric === metric);
    const base = { metric, label, provider: providers[metric] ?? 'Supabase' };
    if (!m) return { ...base, state: 'missing', color: 'gray' };
    const stale = !fresh(m.read_at, asOf, FRESH_MINUTES);
    const consumed = m.consumed == null ? null : Number(m.consumed);
    const quota = m.quota == null ? null : Number(m.quota);
    const projected = m.projected == null ? null : Number(m.projected);
    const real = m.unavailable ? null : ratio(consumed, quota);
    const projection = m.unavailable || instant.includes(metric) ? null : ratio(projected, quota);
    const decisive = real == null ? null : Math.max(real, projection ?? real);
    const state = m.unavailable ? 'unavailable' : stale ? 'stale' : 'measured';
    return {
      ...base,
      state,
      informative: informative.includes(metric),
      origin: m.origin === 'automatic' ? 'automatic' : 'manual',
      source: m.source ?? null,
      scope: m.scope,
      unit: m.unit,
      consumed,
      quota,
      projected,
      real,
      projection,
      decisive,
      color: state === 'measured' ? thresholdColor(decisive) : 'gray',
      cycleFrom: m.cycle_from ?? null,
      cycleUntil: m.cycle_until ?? null,
      cost: m.cost == null ? null : Number(m.cost),
      currency: m.currency ?? null,
      note: m.note ?? null,
      readAt: m.read_at,
      trend: m.unavailable ? null : capacityTrend(m, consumed),
    };
  });
  return { lines, status: capacityStatus(list, asOf) };
}

// Costs are added per currency and per cycle, never converted between currencies.
export function costTotals(lines) {
  const totals = new Map();
  for (const l of lines) {
    if (l.state !== 'measured' || l.cost == null || !l.currency) continue;
    const key = l.currency + '|' + l.cycleFrom + '|' + l.cycleUntil;
    const entry = totals.get(key) ?? {
      currency: l.currency,
      cycleFrom: l.cycleFrom,
      cycleUntil: l.cycleUntil,
      amount: 0,
      metrics: [],
    };
    entry.amount += l.cost;
    entry.metrics.push(l.label);
    totals.set(key, entry);
  }
  return [...totals.values()];
}

const stateCopy = {
  missing: 'Jamais relevé',
  unavailable: 'Source indisponible',
  stale: 'Relevé de plus de 24 h',
};

// Where a line is read from, shown while it has no reading yet (#1217): the database
// itself, the daily workflow of the repository, or the console an operator copies from.
// The Supabase quotas counted for the organization are exposed by no official API.
export const expectedSources = {
  database: 'Automatique · Postgres, toutes les six heures',
  storage: 'Automatique · Postgres, toutes les six heures',
  actions_jobs: 'Automatique · workflow du dépôt, chaque jour',
  actions: 'Relevé manuel · GitHub, facturation du compte',
};
const expectedSource = (metric) =>
  expectedSources[metric] ?? 'Relevé manuel · Console Supabase, usage de l’organisation';
const sourceCopy = (l) =>
  l.state === 'missing'
    ? 'Attendu : ' + expectedSource(l.metric)
    : origins[l.origin] + ' · ' + (l.source ?? 'source non précisée');
const realCopy = (l) => {
  if (l.state !== 'measured' && l.state !== 'stale') return stateCopy[l.state] ?? '—';
  const aged = l.state === 'stale' ? 'Périmé · ' : '';
  if (l.informative) return aged + number(l.consumed) + ' ' + unitLabel(l.unit) + ' · sans plafond';
  return (
    aged +
    number(l.consumed) +
    ' / ' +
    number(l.quota) +
    ' ' +
    unitLabel(l.unit) +
    ' · réel ' +
    percent(l.real)
  );
};
const projectionCopy = (l) => {
  if (l.projection != null)
    return number(l.projected) + ' ' + unitLabel(l.unit) + ' · ' + percent(l.projection);
  if (l.informative) return 'Sans objet (pas de plafond)';
  return instant.includes(l.metric) ? 'Sans objet (plafond instantané)' : '—';
};
const thresholdCopy = (l) => {
  if (l.state !== 'measured') return stateCopy[l.state] ?? '—';
  return l.informative ? 'Information, hors seuils' : colorLabel[l.color];
};
const trendCopy = (l) => {
  if (!l.trend) return '—';
  if (l.trend.delta == null) return 'Non comparable (périmètre ou cycle différent)';
  return (
    (l.trend.delta >= 0 ? '+' : '') +
    number(l.trend.delta) +
    ' ' +
    unitLabel(l.unit) +
    ' depuis le ' +
    stamp(l.trend.readAt)
  );
};

export function renderCapacity(data, asOf = new Date().toISOString()) {
  const { lines, status } = capacityModel(data, asOf);
  const rows = lines.map((l) =>
    row(
      l.label + ' · ' + l.provider,
      l.scope ? scopes[l.scope] : '—',
      sourceCopy(l),
      realCopy(l),
      projectionCopy(l),
      thresholdCopy(l),
      l.cycleFrom && l.cycleUntil ? l.cycleFrom + ' → ' + l.cycleUntil : '—',
      l.cost == null ? '—' : formatCost(l.cost, l.currency),
      trendCopy(l),
      stamp(l.readAt) + (l.note ? ' · ' + l.note : ''),
    ),
  );
  const costs = costTotals(lines);
  return (
    panel(
      'Quotas par périmètre',
      'Le seuil retient le ratio le plus contraignant parmi les relevés frais',
      stateBadge(
        status.color,
        status.limiting
          ? 'Facteur limitant · ' +
              capacityNames[status.limiting.metric] +
              ' · ' +
              percent(status.limiting.ratio)
          : 'Non mesuré',
      ) +
        table(
          [
            'Quota',
            'Périmètre',
            'Origine et source',
            'Réel',
            'Projection fin de cycle',
            'Seuil',
            'Cycle',
            'Coût du cycle',
            'Tendance',
            'Relevé',
          ],
          rows,
        ),
      button('Relire les sources automatiques', 'capacity-refresh') +
        button('Saisir un relevé', 'capacity-form'),
    ) +
    panel(
      'Coûts relevés',
      'Par devise et par cycle, sans conversion',
      costs.length
        ? table(
            ['Devise', 'Cycle', 'Montant', 'Quotas'],
            costs.map((c) =>
              row(
                c.currency,
                c.cycleFrom + ' → ' + c.cycleUntil,
                formatCost(c.amount, c.currency),
                c.metrics.join(', '),
              ),
            ),
          )
        : note('Aucun coût relevé sur un relevé frais.'),
    ) +
    note(
      'Chaque relevé porte son origine, sa source, son périmètre et sa date. Trois relevés sont automatiques : la taille de la base et celle du stockage de ce projet, relues par Postgres toutes les six heures (plafonds Free de 500 MB par projet et de 1 GB pour l’organisation, dont ce projet n’est qu’une part), et la durée des jobs GitHub de la veille, envoyée chaque jour par un workflow du dépôt. Egress, logs, Edge Functions et Auth/MAU sont comptés pour l’organisation et ne sont exposés par aucune API officielle : ils se relèvent dans la console Supabase, comme les minutes facturées dans la facturation du compte GitHub. Un relevé manuel frais du stockage de toute l’organisation n’est pas remplacé par la part automatique du projet. Le projet Supabase et les quotas d’organisation sont partagés avec SoldeZen. Vert sous 70 %, orange de 70 à 80 % inclus, rouge au-delà de 80 %, seuils préventifs distincts des limites fournisseur. Un relevé absent, indisponible ou de plus de 24 h reste gris : il ne vaut jamais zéro.',
    ) +
    note(
      'GitHub Actions : les minutes facturées se lisent au périmètre du compte, face à son quota. La durée des jobs du dépôt est une information distincte, sans plafond : le dépôt étant public, ses runners standard ne consomment pas ce quota. La tendance ne compare que deux relevés de même périmètre et de même cycle.',
    )
  );
}

// ---- Versions ----

export const playTracks = {
  internal: 'Test interne',
  closed: 'Test fermé',
  open: 'Test ouvert',
  production: 'Production',
};
const playStatus = {
  draft: 'Brouillon',
  in_review: 'En examen',
  available: 'Disponible',
  halted: 'Suspendue',
  unavailable: 'Source indisponible',
};
const buildStatus = { success: 'Réussi', failure: 'En échec', unavailable: 'Source indisponible' };

export const validSha = (value) => (typeof value === 'string' && SHA.test(value) ? value : null);

// SHA check at publication: only two full 40-character SHAs can agree. The Web
// SHA comes from build-info.json, the build SHA from the reading of the workflow
// (cockpit-readings.yml), or from the operator's entry when that reading is missing.
export function shaVerification(build, proof) {
  const web = validSha(build?.sha);
  const built = proof?.status === 'unavailable' ? null : validSha(proof?.sha);
  if (!web)
    return { color: 'gray', label: 'Non vérifiable · SHA Web public indisponible', web, built };
  if (!built)
    return { color: 'gray', label: 'Non vérifiable · build GitHub non relevé', web, built };
  if (web !== built)
    return {
      color: 'orange',
      label: 'Écart · le Web sert une autre révision que le build relevé',
      web,
      built,
    };
  if (proof.status !== 'success')
    return {
      color: 'red',
      label: 'Le Web sert une révision dont le build est en échec',
      web,
      built,
    };
  return { color: 'green', label: 'Concordant · SHA Web = build GitHub réussi', web, built };
}

// #1498: the daily publication window, as the o2switch cron last described it. Merged,
// deployed (verified SHA) and tested stay three facts: this only knows the first two.
const DAILY_STALE_MS = 45 * 60 * 1000;
const dailyModes = {
  daily: 'Active · une publication par jour',
  simulation: 'Simulation · rien n’est publié par la fenêtre',
  stopped: 'Arrêt d’urgence · aucune publication automatique',
};
const dailyGates = {
  deployed: 'Déjà en ligne',
  passed: 'Verts · prêt pour la prochaine fenêtre',
  pending: 'En cours',
  failed: 'En échec · la version en place sera conservée',
  unreadable: 'Illisibles pour le moment',
};
const dailyResults = {
  published: 'Publié et SHA public vérifié',
  unchanged: 'Rien à publier',
  gates_failed: 'Reporté · contrôle en échec',
  publish_failed: 'Échec · version précédente restaurée',
  postponed: 'Reporté · contrôles non terminés à temps',
  missed: 'Fenêtre manquée · cron absent',
  stopped: 'Arrêt d’urgence',
};
const own = (map, key) => (Object.hasOwn(map, key ?? '') ? map[key] : null);

export function dailyReleaseModel(status, now = Date.now()) {
  if (!status || status.v !== 1) return null;
  const read = Date.parse(status.checkedAt);
  const title = (value) => {
    const all = [...String(value ?? '').matchAll(/#(\d{1,6})\b/g)].map((m) => Number(m[1]));
    const pr = /\(#(\d{1,6})\)\s*$/.exec(String(value ?? ''));
    const pull = pr ? Number(pr[1]) : null;
    return { title: String(value ?? ''), pull, issues: [...new Set(all.filter((n) => n !== pull))] };
  };
  const candidate = status.candidate ?? {};
  const last = status.last ?? null;
  return {
    mode: own(dailyModes, status.mode) ? status.mode : null,
    readAt: Number.isFinite(read) ? status.checkedAt : null,
    stale: !Number.isFinite(read) || now - read > DAILY_STALE_MS,
    next: status.window?.next ?? null,
    production: { sha: validSha(status.production?.sha), at: status.production?.at ?? null },
    candidate: {
      sha: validSha(candidate.sha),
      gates: own(dailyGates, candidate.gates) ? candidate.gates : null,
      count: Number.isSafeInteger(candidate.count) && candidate.count >= 0 ? candidate.count : 0,
      changes: (Array.isArray(candidate.changes) ? candidate.changes : [])
        .slice(0, 50)
        .map((c) => ({ sha: validSha(c?.sha), ...title(c?.title) })),
    },
    last: last && own(dailyResults, last.result) ? { ...last, sha: validSha(last.sha) } : null,
  };
}

export function releaseModel({ build, releases, daily } = {}) {
  const proofs = Array.isArray(releases?.proofs) ? releases.proofs : [];
  const githubBuild = proofs.find((p) => p.kind === 'github_build' && p.channel === 'main') ?? null;
  const native = Array.isArray(releases?.native) ? releases.native : null;
  const adoption = (code) =>
    native && code
      ? native
          .filter((n) => String(n.version).endsWith('+' + code))
          .reduce((sum, n) => sum + Number(n.accounts || 0), 0)
      : null;
  const tracks = Object.entries(playTracks).map(([channel, label]) => {
    const p = proofs.find((x) => x.kind === 'play_track' && x.channel === channel) ?? null;
    return { channel, label, proof: p, observed: p ? adoption(p.version_code) : null };
  });
  const window = dailyReleaseModel(daily);
  let verification = shaVerification(build, githubBuild);
  // Between two windows the build of main is ahead of the public version: expected.
  if (
    verification.color === 'orange' &&
    window?.mode === 'daily' &&
    window.production.sha === verification.web &&
    window.candidate.count > 0
  )
    verification = {
      ...verification,
      color: 'gray',
      label: 'En attente · des changements fusionnés partiront à la prochaine fenêtre',
    };
  return {
    available: Boolean(releases),
    daily: window,
    web: {
      version: typeof build?.version === 'string' ? build.version : null,
      sha: validSha(build?.sha),
    },
    githubBuild,
    verification,
    tracks,
    native,
    nativeFrom: releases?.nativeFrom ?? null,
    nativeUntil: releases?.nativeUntil ?? null,
  };
}

const short = (sha) => (sha ? sha.slice(0, 12) : '—');

function dailyPanel(d) {
  if (!d)
    return panel(
      'Publication web quotidienne',
      'Fenêtre de 05h05, heure de Paris',
      note('Aucun relevé du serveur : le cron o2switch n’a pas encore écrit release-status.json.'),
    );
  const c = d.candidate;
  const waiting = c.sha && c.sha !== d.production.sha;
  const facts = table(
    ['Étape', 'État', 'Date', 'Révision'],
    [
      row(
        'En ligne',
        d.production.sha ? 'Déployé' : 'Inconnu',
        stamp(d.production.at),
        short(d.production.sha),
      ),
      row(
        'Fusionné, en attente',
        waiting ? (dailyGates[c.gates] ?? 'Contrôles non lus') : c.sha ? 'Rien' : 'Inconnu',
        '—',
        waiting ? short(c.sha) : '—',
      ),
      row('Prochaine fenêtre', dailyModes[d.mode] ?? 'Mode inconnu', stamp(d.next), '—'),
      row(
        'Dernière fenêtre',
        d.last ? dailyResults[d.last.result] + (d.last.simulated ? ' (simulation)' : '') : 'Aucune',
        stamp(d.last?.at),
        short(d.last?.sha),
      ),
    ],
  );
  const included = c.changes.length
    ? '<h3>Inclus dans la prochaine publication · ' +
      c.count +
      '</h3><ul>' +
      c.changes
        .map(
          (change) =>
            '<li>' +
            text(change.title) +
            ' ' +
            (change.pull ? link('PR #' + change.pull, REPOSITORY + '/pull/' + change.pull) : '') +
            change.issues
              .map((n) => ' ' + link('Ticket #' + n, REPOSITORY + '/issues/' + n))
              .join('') +
            '</li>',
        )
        .join('') +
      '</ul>'
    : '';
  const failing = ['gates_failed', 'publish_failed', 'postponed', 'missed'].includes(d.last?.result);
  const badge = d.stale
    ? stateBadge('red', 'Cron silencieux · dernier passage ' + stamp(d.readAt))
    : d.mode === 'stopped'
      ? stateBadge('red', dailyModes.stopped)
      : failing && !d.last.simulated
        ? stateBadge('orange', dailyResults[d.last.result])
        : stateBadge(d.mode === 'daily' ? 'green' : 'gray', dailyModes[d.mode] ?? 'Mode inconnu');
  return panel(
    'Publication web quotidienne',
    'Fenêtre de 05h05 à 06h30, heure de Paris · relevé du serveur ' + stamp(d.readAt),
    badge +
      facts +
      included +
      note('En ligne ne veut pas dire testé : les tickets restent à recetter et ne se ferment jamais seuls.'),
  );
}

// #1458: emergency pauses. An unreadable answer is said, never shown as « tout est actif ».
export const pausableModules = {
  rankings: ['Classements', 'Tableaux cachés. Les résultats continuent d’être enregistrés.'],
  daily: ['Défi du jour', 'Aucun nouveau départ. Une partie commencée peut se terminer.'],
  notifications: ['Notifications', 'Aucun nouvel envoi ni invitation. Les réglages restent modifiables.'],
  purchases: ['Achats', 'Aucun nouveau paiement. Droits, confirmations et restaurations conservés.'],
  social: ['Social', 'Aucune invitation ni nouveau duel. Quitter et retirer restent possibles.'],
  animations: ['Animations', 'Effets coupés, comme avec le mouvement réduit du téléphone.'],
};
export function pausesModel(reply) {
  if (reply?.v !== 1 || !Array.isArray(reply.modules)) return null;
  const lines = Object.entries(pausableModules).map(([module, [label, effect]]) => {
    const m = reply.modules.find((x) => x?.module === module);
    return { module, label, effect, known: Boolean(m), paused: m?.paused === true, reason: m?.reason ?? null, at: m?.updatedAt ?? null };
  });
  const history = (Array.isArray(reply.history) ? reply.history : [])
    .filter((h) => own(pausableModules, h?.module) && ['pause', 'resume'].includes(h.action))
    .map((h) => ({ label: pausableModules[h.module][0], action: h.action, reason: h.reason ?? null, at: h.at, mine: h.mine === true }));
  return { lines, history };
}
export function pausesPanel(reply) {
  const m = pausesModel(reply);
  const title = 'Pauses d’urgence';
  if (!m)
    return panel(title, 'Suspendre un module sans publier', note('État illisible : migration #1458 absente ou source indisponible. Aucune action possible ici.'));
  const count = m.lines.filter((l) => l.paused).length;
  return panel(
    title,
    'Prise en compte par un joueur en 15 minutes au plus, ou à sa prochaine ouverture du jeu',
    stateBadge(count ? 'orange' : 'green', count ? count + ' module(s) en pause' : 'Tous les modules sont actifs') +
      '<div class="inline">' +
      m.lines
        .map((l) => (l.known ? button((l.paused ? 'Reprendre · ' : 'Suspendre · ') + l.label, 'pause-form', (l.paused ? 'resume:' : 'pause:') + l.module) : ''))
        .join('') +
      '</div>' +
      table(
        ['Module', 'État', 'Effet d’une pause', 'Motif', 'Depuis'],
        m.lines.map((l) => row(l.label, l.known ? (l.paused ? 'En pause' : 'Actif') : 'Inconnu', l.effect, l.reason ?? '—', stamp(l.at))),
      ) +
      (m.history.length
        ? table(
            ['Dernières actions', 'Module', 'Motif', 'Auteur', 'Date'],
            m.history.map((h) => row(h.action === 'pause' ? 'Suspension' : 'Reprise', h.label, h.reason ?? '—', h.mine ? 'Vous' : 'Autre administrateur', stamp(h.at))),
          )
        : ''),
  );
}
export function pauseFormHtml(value) {
  const [action, module] = String(value).split(':');
  if (!['pause', 'resume'].includes(action) || !own(pausableModules, module)) return '';
  const [label, effect] = pausableModules[module];
  return (
    '<form data-pause-form="' +
    action +
    ':' +
    module +
    '" class="premium-form"><p>' +
    text(action === 'pause' ? 'Tous les joueurs sont concernés. ' + effect : 'Le module ' + label + ' redevient disponible pour tous les joueurs.') +
    '</p>' +
    (action === 'pause' ? field('reason', 'Motif (visible des administrateurs)', 'text', ' required minlength="3" maxlength="200"') : '') +
    '<p class="premium-error" role="alert"></p><button class="btn primary" type="submit">' +
    text((action === 'pause' ? 'Suspendre · ' : 'Reprendre · ') + label) +
    '</button></form>'
  );
}
export function pausePayload(value, data, actor) {
  const [action, module] = String(value).split(':');
  const reason = String(data.reason ?? '').trim();
  if (!['pause', 'resume'].includes(action) || !own(pausableModules, module)) return { error: 'Action inconnue.' };
  if (action === 'pause' && reason.length < 3) return { error: 'Saisissez un motif d’au moins trois caractères.' };
  return {
    name: 'lumen_admin_module_pause',
    payload: { p_expected_user_id: actor, p_action: action, p_module: module, p_reason: action === 'pause' ? reason : null },
  };
}

// #1459: the last version against the ones before. « Non mesuré » is never a zero.
const unmeasured = 'Non mesuré';
const count = (value) => (Number.isFinite(value) ? value : unmeasured);
const rate = (part, total) => (Number.isFinite(part) && total > 0 ? percent((100 * part) / total) + ' (' + part + ' / ' + total + ')' : unmeasured);
export function releaseHealthModel(h) {
  if (h?.v !== 1) return null;
  if (!h.release) return { release: null, waiting: h.waiting ?? null };
  const side = (name) => {
    const s = h[name] ?? {};
    const l = h.latency?.[name];
    return {
      players: count(s.players),
      starts: count(s.starts),
      failures: rate(s.failures, s.starts + s.failures),
      affected: rate(s.affected, s.players),
      wins: count(h.wins?.[name]),
      p95: Number.isFinite(l?.p95) ? l.p95 + ' ms (' + l.players + ' joueur(s))' : unmeasured,
      latest: s.latest ?? null,
    };
  };
  const min = Number(h.min_players) || 0;
  const enough = (h.after?.players ?? 0) >= min && (h.before?.players ?? 0) >= min;
  return { release: h.release, previous: h.previous ?? null, hours: h.hours, min, enough, after: side('after'), before: side('before'), waiting: h.waiting ?? null, readAt: h.read_at };
}
// #1459: last archive and last verified restore, as read from the weekly workflow.
// Three different things are never mixed: no reading, a reading without success, a date.
// The backup is weekly: beyond 8 days without a success, the line says it is late.
const BACKUP_LATE = 8 * 864e5;
export function backupLines(b, now = Date.now()) {
  if (!b) return ['Sauvegardes : source indisponible (migration #1459 des relevés absente ou lecture refusée).'];
  if (!Number(b.runs)) return ['Sauvegardes : aucun relevé reçu pour l’instant. Ce n’est pas « jamais sauvegardé » : voir le workflow.'];
  const when = (at, none) => {
    if (!at) return none;
    const age = now - Date.parse(at);
    const days = Math.floor(age / 864e5);
    return stamp(at) + ' (' + (days < 1 ? 'moins d’un jour' : days + ' j') + ')' + (age > BACKUP_LATE ? ' · EN RETARD, plus de 8 jours' : '');
  };
  const lines = [
    'Dernière sauvegarde chiffrée : ' + when(b.last_archive, 'aucune réussie parmi les passages relevés') + '.',
    'Dernière restauration vérifiée : ' + when(b.last_restore, 'aucune réussie parmi les passages relevés') + '.',
  ];
  const l = b.latest;
  if (l && !(l.archive && l.restore))
    lines.push('Dernier passage (' + stamp(l.finished_at) + ') : ' + (l.archive ? 'archive créée, restauration NON vérifiée' : 'ÉCHEC, aucune archive') + '.');
  lines.push('Relevé du ' + stamp(b.read_at) + ', une fois par jour, depuis le résultat du workflow.');
  return lines;
}
export function releaseHealthPanel(h, b, now) {
  const title = 'Santé de la dernière version';
  const m = releaseHealthModel(h);
  const backups =
    backupLines(b, now).map(note).join('') +
    '<div class="inline">' + link('Sauvegardes hebdomadaires et contrôle de restauration', REPOSITORY + '/actions/workflows/lumen-backup.yml') + '</div>';
  if (!m) return panel(title, 'Avant et après la publication', note('Source indisponible : migration #1459 absente ou lecture refusée.') + backups);
  const waiting = m.waiting
    ? note('Joueurs avec une sauvegarde en attente depuis plus de 5 minutes : ' + number(m.waiting.players) + (m.waiting.oldest ? ' · la plus ancienne ' + stamp(m.waiting.oldest) : '') + ' · dernier signe ' + stamp(m.waiting.latest) + '.')
    : note('Sauvegardes en attente : aucun appareil n’a donné de nouvelles. Ce n’est pas un zéro.');
  if (!m.release) return panel(title, 'Avant et après la publication', note('Aucune version observée sur 14 jours.') + waiting + backups);
  const name = (r) => (r ? r.version + (r.revision ? ' · ' + r.revision : '') : '—');
  const line = (label, key) => row(label, m.before[key], m.after[key]);
  return panel(
    title,
    name(m.release) + ' · premier signe ' + stamp(m.release.first_seen) + ' · observée sur ' + number(m.hours) + ' h',
    stateBadge(m.enough ? 'green' : 'gray', m.enough ? 'Comparaison possible' : 'Moins de ' + m.min + ' joueurs d’un côté : aucune conclusion') +
      table(
        ['Mesure', 'Avant · 7 jours, dernière version ' + name(m.previous), 'Après · 24 h au plus'],
        [
          line('Joueurs exposés', 'players'),
          line('Démarrages réussis', 'starts'),
          line('Échecs de démarrage', 'failures'),
          line('Joueurs bloqués ou en échec, hors réseau', 'affected'),
          line('Victoires confirmées (24 h avant / après)', 'wins'),
          line('Appels cloud, P95 (joueurs volontaires)', 'p95'),
          row('Dernière observation', stamp(m.before.latest), stamp(m.after.latest)),
        ],
      ) +
      waiting +
      backups +
      note('Sources : synchronisations, victoires enregistrées et mesures volontaires. Un jeu qui ne démarre pas du tout n’envoie rien : voir le parcours joueur et la disponibilité. Lu ' + stamp(m.readAt) + '.'),
  );
}

// #1550: what happened, to how many players, and what is still blocked. Never a version blamed.
export function restorationPanel(h) {
  const title = 'Restauration des comptes';
  if (h?.v !== 1) return panel(title, 'Échecs et récupérations', note('Source indisponible : migration #1550 absente ou lecture refusée.'));
  const recent = h.recent;
  const reference = h.reference;
  const cell = (side, part, total) => (side ? rate(side[part], side[total]) : unmeasured);
  const line = (label, part, total) => row(label, cell(reference, part, total), cell(recent, part, total));
  const small = (recent?.accounts ?? 0) < h.min_accounts || (reference?.accounts ?? 0) < h.min_accounts;
  const [tone, state] = !recent
    ? ['gray', 'Aucun relevé récent : aucune conclusion']
    : h.unresolved > 0
      ? ['orange', 'Joueurs sans réussite depuis leur échec : ' + h.unresolved]
      : recent.affected > 0
        ? ['green', 'Échecs récents, tous récupérés']
        : ['green', 'Aucun échec récent hors réseau'];
  return panel(
    title,
    'Récent : depuis le ' + stamp(h.recent_from) + ' · référence : depuis le ' + stamp(h.reference_from),
    stateBadge(tone, state) +
      table(
        ['Mesure', 'Référence', 'Récent'],
        [
          line('Joueurs touchés, hors réseau', 'affected', 'accounts'),
          line('Relevés en échec, réseau compris', 'failures', 'events'),
          row('Récupérés depuis', '—', count(recent?.recovered)),
          row('Versions où l’échec a été vu', reference?.failing_versions?.join(', ') || '—', recent?.failing_versions?.join(', ') || '—'),
          row('Dernier échec', reference?.last_failure ? stamp(reference.last_failure) : '—', recent?.last_failure ? stamp(recent.last_failure) : '—'),
          row('Dernier relevé', reference ? stamp(reference.latest) : unmeasured, recent ? stamp(recent.latest) : unmeasured),
        ],
      ) +
      (small ? note('Petit échantillon : moins de ' + h.min_accounts + ' joueurs d’un côté. Lire les nombres, pas les pourcentages.') : '') +
      note('Un même joueur peut essayer plusieurs fois : les relevés ne sont pas des joueurs. Une réussite sur une version plus ancienne ne compte pas comme récupération. Un joueur sans nouvelles n’est pas réparé.'),
  );
}

export function renderReleases(data) {
  const m = releaseModel(data);
  const b = m.githubBuild;
  const proofs = table(
    ['Preuve', 'Source', 'Version', 'Révision', 'État', 'Relevé'],
    [
      row(
        'Web servie',
        'build-info.json public, lu à l’ouverture',
        m.web.version,
        m.web.sha ?? 'SHA indisponible',
        m.web.sha ? 'Lu' : 'Source indisponible',
        'À l’instant',
      ),
      row(
        'Build GitHub · main',
        !b
          ? 'Attendu : relevé automatique, une fois par jour et après chaque publication'
          : b.origin === 'automatic'
            ? 'Automatique · API GitHub · contrôles de main'
            : 'Relevé manuel Actions',
        b?.version,
        validSha(b?.sha) ?? '—',
        b ? buildStatus[b.status] : 'Jamais relevé',
        b ? stamp(b.read_at) + (b.note ? ' · ' + b.note : '') : '—',
      ),
    ],
  );
  const runLink =
    b?.run_id && Number.isSafeInteger(Number(b.run_id))
      ? link('Run GitHub relevé', REPOSITORY + '/actions/runs/' + Number(b.run_id))
      : '';
  const commitLink = m.web.sha
    ? link('Commit servi ' + short(m.web.sha), REPOSITORY + '/commit/' + m.web.sha)
    : '';
  const tracks = table(
    [
      'Piste Google Play',
      'État',
      'Version',
      'versionCode',
      'Comptes déclarant ce build (7 j)',
      'Relevé',
    ],
    m.tracks.map((t) =>
      row(
        t.label,
        t.proof ? playStatus[t.proof.status] : 'Jamais relevé',
        t.proof?.version,
        t.proof?.version_code ?? '—',
        t.observed == null ? '—' : t.observed,
        t.proof ? stamp(t.proof.read_at) + (t.proof.note ? ' · ' + t.proof.note : '') : '—',
      ),
    ),
  );
  const native = !m.available
    ? note('Source des versions déclarées indisponible.')
    : m.native == null
      ? note('Journal des versions Android (#1192) absent de cette base.')
      : table(
          ['Version Android déclarée', 'Comptes externes', 'Dernier jour'],
          m.native.map((n) => row(n.version, Number(n.accounts), n.lastDay)),
        );
  return (
    releaseHealthPanel(data.health, data.backups) +
    restorationPanel(data.restoration) +
    pausesPanel(data.pauses) +
    voyagerPanel(data.voyager) +
    dailyPanel(m.daily) +
    panel(
      'Publication et CI',
      'Build GitHub, SHA Web public et vérification à la publication',
      stateBadge(m.verification.color, m.verification.label) +
        proofs +
        '<div class="inline">' +
        runLink +
        commitLink +
        link('Historique Actions', REPOSITORY + '/actions') +
        '</div>',
      m.available ? button('Relever le build GitHub', 'release-form', 'github_build') : '',
    ) +
    panel(
      'Google Play',
      'Pistes relevées dans la Play Console, distinctes des versions observées',
      tracks +
        '<div class="inline">' +
        link('Campagne de test fermé #1192', REPOSITORY + '/issues/1192') +
        button('Invitation Play d’un joueur', 'go', 'support') +
        '</div>',
      m.available ? button('Relever une piste Play', 'release-form', 'play_track') : '',
    ) +
    panel(
      'Versions Android observées',
      'Déclarées par l’application, comptes externes, 7 derniers jours' +
        (m.nativeFrom ? ' (' + m.nativeFrom + ' → ' + m.nativeUntil + ')' : ''),
      native +
        note(
          'Une version déclarée par l’application n’est pas une preuve de distribution Google Play.',
        ),
    ) +
    panel(
      'Versions observées',
      'Exposition et incidents sur les observations remontées',
      '<div id="version-data"></div>',
    ) +
    note(
      'Le build GitHub et les pistes Play sont des relevés manuels horodatés. La publication o2switch vérifie elle-même le SHA servi avant d’accepter une révision.',
    )
  );
}

// ---- Forms (drawer) and payloads ----

const field = (name, label, type = 'text', extra = '') =>
  '<label>' +
  text(label) +
  ' <input class="field" name="' +
  name +
  '" type="' +
  type +
  '"' +
  extra +
  '></label>';
const choice = (name, label, values) =>
  '<label>' +
  text(label) +
  ' <select class="field" name="' +
  name +
  '">' +
  values.map(([k, v]) => '<option value="' + text(k) + '">' + text(v) + '</option>').join('') +
  '</select></label>';
const footer =
  '<p class="premium-error" role="alert"></p><button class="btn primary" type="submit">Enregistrer le relevé</button></form>';

export function capacityFormHtml() {
  return (
    '<form data-capacity-form class="premium-form">' +
    choice('metric', 'Quota', Object.entries(capacityNames)) +
    choice('scope', 'Périmètre', Object.entries(scopes)) +
    choice('unit', 'Unité', [
      ['MB', 'MB'],
      ['GB', 'GB'],
      ['requests', 'Requêtes'],
      ['accounts', 'Comptes'],
      ['minutes', 'Minutes'],
    ]) +
    choice('source', 'Source du relevé', [
      ['', 'Choisir la source'],
      ...manualSources.map((label) => [label, label]),
    ]) +
    '<label><input name="unavailable" type="checkbox"> Source indisponible pour ce quota</label>' +
    field('consumed', 'Consommé', 'number', ' step="any" min="0"') +
    field('quota', 'Plafond (vide pour la durée des jobs)', 'number', ' step="any" min="0.0001"') +
    field(
      'recent_usage',
      'Usage des 7 derniers jours clos (flux)',
      'number',
      ' step="any" min="0"',
    ) +
    '<p class="muted">Pour un flux, la projection applique le rythme des 7 jours clos jusqu’à la fin du cycle.</p>' +
    field('cycle_from', 'Cycle · début', 'date') +
    field('cycle_until', 'Cycle · fin', 'date') +
    field('cost', 'Coût du cycle', 'number', ' step="0.01" min="0"') +
    choice('currency', 'Devise', [
      ['', '—'],
      ['EUR', 'EUR'],
      ['USD', 'USD'],
    ]) +
    field('note', 'Remarque (source, motif)', 'text', ' maxlength="160"') +
    footer
  );
}

const numberOrNull = (v) => (v === '' || v == null ? null : Number(v));

// Client checks mirror the server, which stays authoritative.
export function capacityPayload(data, actor) {
  const unavailable = data.unavailable === 'on' || data.unavailable === true;
  const cost = numberOrNull(data.cost);
  const currency = data.currency || null;
  const cycleFrom = data.cycle_from || null,
    cycleUntil = data.cycle_until || null;
  const github = Object.hasOwn(metricScopes, data.metric);
  const jobs = informative.includes(data.metric);
  const source = (data.source ?? '').trim() || null;
  if (github !== (data.unit === 'minutes'))
    return { error: 'Seul GitHub Actions se relève en minutes.' };
  if (!(metricScopes[data.metric] ?? ['project', 'organization']).includes(data.scope))
    return {
      error:
        data.metric === 'actions'
          ? 'Les minutes facturées se relèvent au périmètre du compte GitHub.'
          : jobs
            ? 'La durée des jobs se relève au périmètre du dépôt.'
            : 'Un quota Supabase se relève au périmètre du projet ou de l’organisation.',
    };
  if (!cycleFrom !== !cycleUntil) return { error: 'Indiquez les deux dates du cycle.' };
  if (unavailable && (data.consumed !== '' || data.quota !== '' || cost != null))
    return { error: 'Une source indisponible ne porte aucune valeur.' };
  if (!source) return { error: 'Indiquez la source du relevé.' };
  if (!unavailable && jobs && (data.consumed === '' || data.quota !== '' || !cycleFrom))
    return {
      error:
        'La durée des jobs se saisit avec sa fenêtre et sans plafond : ce n’est pas une consommation du quota.',
    };
  if (!unavailable && jobs && (cost != null || numberOrNull(data.recent_usage) != null))
    return { error: 'La durée des jobs ne porte ni coût ni projection.' };
  if (!unavailable && !jobs && (data.consumed === '' || data.quota === ''))
    return { error: 'Saisissez le consommé et le plafond, ou cochez « Source indisponible ».' };
  if ((cost == null) !== !currency || (cost != null && !cycleFrom))
    return { error: 'Un coût exige sa devise et les dates du cycle.' };
  return {
    name: 'lumen_admin_cockpit_store_capacity_v2',
    payload: {
      p_actor: actor,
      p_metric: data.metric,
      p_scope: data.scope,
      p_consumed: unavailable ? null : Number(data.consumed),
      p_quota: unavailable || jobs ? null : Number(data.quota),
      p_recent_usage: unavailable ? null : numberOrNull(data.recent_usage),
      p_unit: data.unit,
      p_cycle_from: cycleFrom,
      p_cycle_until: cycleUntil,
      p_unavailable: unavailable,
      p_cost: unavailable ? null : cost,
      p_currency: unavailable ? null : currency,
      p_note: (data.note ?? '').trim() || null,
      p_source: source,
    },
  };
}

export function releaseFormHtml(kind) {
  const play = kind === 'play_track';
  return (
    '<form data-release-form="' +
    (play ? 'play_track' : 'github_build') +
    '" class="premium-form">' +
    (play
      ? choice('channel', 'Piste', Object.entries(playTracks)) +
        choice('status', 'État', Object.entries(playStatus)) +
        field('version', 'Version (ex. 1.11.1)') +
        field('version_code', 'versionCode', 'number', ' step="1" min="1"')
      : choice('status', 'Conclusion du run sur main', Object.entries(buildStatus)) +
        field('version', 'Version (ex. 1.11.1+921)') +
        field('sha', 'SHA complet du commit (40 caractères)', 'text', ' maxlength="40"') +
        field('run_id', 'Identifiant du run Actions', 'number', ' step="1" min="1"')) +
    field('note', 'Remarque', 'text', ' maxlength="160"') +
    footer
  );
}

export function releasePayload(kind, data, actor) {
  const unavailable = data.status === 'unavailable';
  const version = (data.version ?? '').trim() || null;
  const payload = {
    p_actor: actor,
    p_kind: kind,
    p_channel: kind === 'play_track' ? data.channel : 'main',
    p_status: data.status,
    p_version: unavailable ? null : version,
    p_version_code: null,
    p_sha: null,
    p_run_id: null,
    p_note: (data.note ?? '').trim() || null,
  };
  if (version && !/^[0-9]{1,3}(\.[0-9]{1,3}){1,3}(\+[0-9]{1,9})?$/.test(version))
    return { error: 'Version attendue au format 1.11.1 ou 1.11.1+921.' };
  if (kind === 'play_track') {
    if (!Object.hasOwn(playTracks, data.channel)) return { error: 'Piste Play inconnue.' };
    if (!unavailable) {
      const code = Number(data.version_code);
      if (!Number.isSafeInteger(code) || code < 1) return { error: 'Saisissez le versionCode.' };
      payload.p_version_code = code;
    }
  } else if (!unavailable) {
    const sha = (data.sha ?? '').trim().toLowerCase();
    if (!SHA.test(sha)) return { error: 'Saisissez le SHA complet de 40 caractères.' };
    payload.p_sha = sha;
    const run = numberOrNull(data.run_id);
    if (run != null && (!Number.isSafeInteger(run) || run < 1))
      return { error: 'Identifiant de run invalide.' };
    payload.p_run_id = run;
  }
  return { name: 'lumen_admin_cockpit_store_release', payload };
}
