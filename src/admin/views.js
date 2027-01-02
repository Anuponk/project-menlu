import { number, overviewCards, percent, shiftDate } from './data.js';
import {
  attribute,
  barRows,
  button,
  empty,
  note,
  panel,
  row,
  seriesChart,
  stamp,
  stateBadge,
  table,
  text,
} from './presentation.js';

export const views = {
  overview: ['Vue générale', 'Pilotage', 'Activité, incidents et capacité.'],
  players: ['Joueurs 360°', 'Pilotage', 'Activité par compte connecté et détail des sources.'],
  explorer: [
    'Explorateur Analytics',
    'Pilotage',
    'Croisements fondés sur les dimensions disponibles.',
  ],
  gameplay: ['Gameplay & difficulté', 'Pilotage', 'Résolutions et durée par quête.'],
  health: [
    'Santé technique',
    'Exploitation',
    'Synchronisation, incidents et performance observable.',
  ],
  capacity: ['Capacité & coûts', 'Exploitation', 'Consommation du cycle et seuils préventifs.'],
  business: [
    'Business & acquisition',
    'Exploitation',
    'Boutique, acquisition et rétention observées.',
  ],
  releases: [
    'Versions & exploitation',
    'Exploitation',
    'Preuve de publication et adoption observée.',
  ],
  premium: [
    'Privilèges Premium',
    'Administration',
    'Droits effectifs, octrois administratifs et journal.',
  ],
  support: [
    'Support & outils',
    'Administration',
    'Gestion des signalements, support privé, QA et outils existants.',
  ],
};
const signatures = {
  availability: 'Disponibilité',
  hydration: 'Hydratation',
  outbox: 'Sauvegardes',
  backlog: 'File d’attente',
  release: 'Dernière version',
  purchase: 'Achat sans droit',
};
const events = {
  incident_open: 'Incident ouvert',
  incident_resolved: 'Incident résolu',
  purchase_missing_access: 'Achat sans droit',
  purchase_access_restored: 'Droit restauré',
  performance_regression: 'Régression de performance',
};
export const premiumOrigins = {
  premium_purchase: 'Achat Premium',
  sky_purchase: 'Achat Ciel réel',
  sky_upgrade: 'Mise à niveau',
  five_adventures: 'Cinq aventures achetées',
  admin_full_sky: 'Octroi Ciel réel',
  admin_mixed_full_sky: 'Octroi Ciel réel mixte',
  admin: 'Octroi administratif',
};

export function overview(data, period, compare) {
  const tiles = overviewCards(data, period, compare);
  const a = data.activity?.days ?? [];
  const previous = new Map(
    a.filter((d) => d.day < period.from).map((d) => [shiftDate(d.day, period.days), d]),
  );
  const chart = a
    .filter((d) => d.day >= period.from)
    .map((d) => {
      const ref = previous.get(d.day);
      return {
        key: d.day,
        current: data.dataStart && d.day > data.dataStart ? d.players : null,
        reference: compare && ref && ref.day > data.dataStart ? ref.players : null,
      };
    });
  const incidents = data.incidents ?? [];
  const alerts = incidents.length
    ? '<ul class="alerts">' +
      incidents
        .map(
          (i) =>
            '<li><button type="button" data-action="go" data-value="health">' +
            stateBadge(i.severity === 'P2' ? 'orange' : 'red', i.severity) +
            '<span><strong>' +
            text(signatures[i.signature] ?? i.signature) +
            '</strong><small>' +
            text(i.acknowledged_at ? 'Acquitté, encore actif' : 'En attente de résolution') +
            '</small></span><small>' +
            text(stamp(i.opened_at)) +
            '</small></button></li>',
        )
        .join('') +
      '</ul>'
    : empty('Aucun épisode actif signalé.');
  return (
    '<div class="metrics">' +
    tiles
      .map(
        (k) =>
          '<button class="metric" type="button" data-action="kpi"' +
          attribute('value', k.id) +
          '><div class="metric-name">' +
          text(k.title) +
          '</div><div class="metric-value">' +
          text(k.value) +
          '</div><div class="metric-bottom">' +
          stateBadge(k.color, k.status) +
          '</div><div class="meta">' +
          text(k.detail) +
          '</div></button>',
      )
      .join('') +
    '</div>' +
    '<div class="two">' +
    panel(
      'Activité joueurs',
      'Comptes distincts par jour de jeu · jours complets',
      seriesChart(chart, 'Joueurs actifs par jour', {
        action: 'overview-mark',
        previousOffset: period.days,
      }),
      button('Explorer', 'go', 'explorer'),
    ) +
    panel('À traiter', 'Épisodes ouverts par gravité', alerts) +
    '</div>' +
    '<div class="two">' +
    panel(
      'Événements récents',
      'Registre opérationnel · 7 derniers jours',
      table(
        ['Événement', 'Signature', 'Observation'],
        (data.recent ?? []).map((r) =>
          row(
            events[r.kind] ?? r.kind,
            signatures[r.signature] ?? r.signature,
            stamp(r.observed_at),
          ),
        ),
      ),
    ) +
    panel(
      'Sources de la synthèse',
      'Âge de la source, indépendamment de la lecture',
      table(
        ['Source', 'Dernière preuve'],
        [
          row('Sonde Web', stamp(data.availability?.last?.sampledAt)),
          row('Hydratation et outbox', stamp(data.sync?.sampledAt)),
          row('Lecture des agrégats', stamp(data.asOf)),
        ],
      ),
    ) +
    '</div>'
  );
}

export function visiblePlayerName(p) {
  return p.nickname || (p.temporary ? 'Invité ' : 'Joueur ') + p.user_id.slice(0, 8);
}
// #1378: « Tous » in Joueurs lists accounts and temporary accounts; the Premium view
// keeps registered accounts only, whatever a restored preference says.
export function playerPlan(view, segment) {
  if (view === 'premium') return ['free', 'premium', 'grant'].includes(segment) ? segment : 'all';
  if (['free', 'premium', 'temporary', 'computer'].includes(segment)) return segment;
  return 'everyone';
}
// #1378: a temporary account (guest with an anonymous session) has no plan of its own.
export function planLabel(p) {
  return p.temporary ? 'Temporaire' : p.premium?.active ? 'Premium' : 'Gratuit';
}
export function playerDeviceLabel(info) {
  if (!info?.at) {
    const origin = {desktop: 'desktop (catégorie historique non probante)', android_app: 'application Android',
      android_web: 'Web Android', iphone: 'iPhone/iPad'}[info?.firstArrival?.platform];
    return 'Non observé' + (origin ? ' · première arrivée : ' + origin + ' · ' + stamp(info.firstArrival.at) : '');
  }
  const labels = {computer: 'Ordinateur', mobile: 'Mobile/tablette', unknown: 'Inconnu'};
  const known = [info.computerAt && ('Ordinateur · ' + stamp(info.computerAt) + (info.computer ? '' : ' (ancien)')),
    info.mobileAt && ('Mobile/tablette · ' + stamp(info.mobileAt) + (info.mobile ? '' : ' (ancien)'))].filter(Boolean).join(' + ');
  return (known || labels[info.last] || 'Inconnu') + ' · dernière observation : ' +
    (labels[info.last] || 'Inconnu') + ' · ' + stamp(info.at) + (info.stale ? ' (ancienne)' : '');
}
export function playerRows(data, premium) {
  if (premium)
    return (data.rows ?? []).map((p) => ({
      key: p.user_id,
      values: [
        visiblePlayerName(p),
        p.email,
        p.premium?.active ? 'Premium' : 'Gratuit',
        premiumOrigins[p.premium?.source],
        p.granted ? 'Actif' : '—',
      ],
    }));
  const measured = sourceCoverage(data);
  return (data.rows ?? []).map((p) => {
    const a = p.activity ?? {},
      c = p.commerce ?? {},
      d = p.daily ?? {},
      shop = (value) => (measured.commerce ? value : null),
      daily = (value) => (measured.daily ? value : null);
    return {
      key: p.user_id,
      // #1596: the two date columns sort on the server instant, never on the French text.
      dates: { 2: p.created_at, 3: a.last },
      values: [
        visiblePlayerName(p),
        planLabel(p),
        stamp(p.created_at),
        stamp(a.last),
        a.played,
        a.unresolved,
        a.wins,
        a.knownReplay ? a.replays : null,
        a.distinct,
        p.max_quest ?? null,
        a.badges,
        a.hints,
        a.errors,
        a.minutes,
        a.minutes7,
        a.minutes30,
        ...recentDays(p.days).map((day) => day.minutes),
        daily(d.started),
        daily(d.abandoned),
        shop(c.shop_open),
        shop(c.limit_block_new),
        shop(c.limit_block_replay),
        shop(c.checkout_start),
        measured.native ? (p.android ?? 'Non observée') : null,
        playerDeviceLabel(p.device),
      ],
    };
  });
}
// The J-6…J0 columns always come as seven Paris days; J0 is the day in progress.
export const recentDays = (days) =>
  Array.from({ length: 7 }, (_, i) => (Array.isArray(days) ? days[i] : null) ?? { minutes: null });
export const playerHeaders = [
  'Joueur',
  'Droit',
  'Inscription',
  'Dernière tentative',
  'Tentatives',
  'Sans résolution enregistrée',
  'Résolutions',
  'Rejeux',
  'Quêtes distinctes',
  'Quête max atteinte',
  'Badges',
  'Résolutions avec indice',
  'Résolutions avec erreur',
  'Minutes période',
  'Minutes 7 j clos',
  'Minutes 30 j clos',
  'Min. J−6',
  'Min. J−5',
  'Min. J−4',
  'Min. J−3',
  'Min. J−2',
  'Min. J−1',
  'Min. J0 (incomplet)',
  'Défis lancés',
  'Défis abandonnés',
  'Ouvertures boutique',
  'Blocages nouvelles',
  'Blocages rejeux',
  'Checkouts',
  'Version Android observée',
  'Appareils observés',
];
// A source that did not exist yet at the end of the window is « not measured » (—),
// never zero. The list only reads the sources of its columns.
export function sourceCoverage(data) {
  const until = String(data.window?.until ?? '').slice(0, 10);
  const covered = (day) => typeof day === 'string' && (!until || day <= until);
  const s = data.sources ?? {};
  return {
    campaign: covered(s.campaign ?? data.dataStart),
    commerce: covered(s.commerce),
    daily: covered(s.daily),
    native: covered(s.native),
    screens: covered(s.screens),
    quota: covered(s.quota),
  };
}
const screenNames = {
  play: 'Jouer',
  sky: 'Mon ciel',
  constellation: 'Constellation',
  challenges: 'Défis',
  rankings: 'Classements',
  social: 'Social',
  account: 'Compte',
};
// #1494: the last attempt is a campaign quest or a daily challenge, whichever is later.
const lastKinds = { quest: 'Quête', daily: 'Défi' };
export function playerDetail(data, response = {}) {
  const a = data.activity ?? {},
    d = data.detail ?? {},
    c = d.commerce ?? {},
    measured = sourceCoverage(response);
  const pair = (k, v) => '<dt>' + text(k) + '</dt><dd>' + text(v) + '</dd>';
  const count = (ok, v) => (ok ? number(v) : 'Non mesuré');
  const quests = d.quests ?? [];
  const screens = Object.entries(d.screens ?? {});
  return (
    '<div class="tags"><span class="tag">' +
    planLabel(data) +
    '</span></div><dl>' +
    pair('Email admin', data.temporary ? 'Aucun (compte temporaire)' : data.email) +
    pair(data.temporary ? 'Première visite' : 'Inscription', stamp(data.created_at)) +
    pair(
      'Dernière tentative',
      stamp(a.last) + (a.last && lastKinds[a.lastKind] ? ' · ' + lastKinds[a.lastKind] : ''),
    ) +
    pair('Dernière quête', d.lastQuest) +
    pair(
      'Dernière quête résolue',
      d.lastResolved == null ? '—' : d.lastResolved ? 'Oui' : 'Pas de résolution enregistrée',
    ) +
    pair('Quête max atteinte', data.max_quest == null ? '—' : 'n° ' + number(data.max_quest)) +
    pair('Quêtes confirmées au registre', number(d.progression)) +
    pair('Tentatives sur la période', number(a.played)) +
    pair('Sans résolution enregistrée', number(a.unresolved)) +
    pair('Résolutions', number(a.wins)) +
    pair('Rejeux qualifiés', a.knownReplay ? number(a.replays) : '—') +
    pair('Badges attribués', number(a.badges)) +
    pair('Résolutions avec indice', number(a.hints)) +
    pair('Résolutions avec erreur', number(a.errors)) +
    pair('Défis lancés', count(measured.daily, d.dailyStarts)) +
    pair('Abandons explicites du Défi', count(measured.daily, d.dailyAbandoned)) +
    pair(
      'Version Android observée',
      measured.native ? (data.android ?? 'Non observée') : 'Non mesuré',
    ) +
    pair('Appareils observés (30 j)', playerDeviceLabel(data.device)) +
    '</dl><h3>Minutes de résolution · J−6 à J0</h3>' +
    barRows(
      recentDays(data.days ?? d.days).map((v, i) => ({
        label: (v.day ?? 'J−' + (6 - i)) + (i === 6 ? ' · incomplet' : ''),
        current: v.minutes,
      })),
    ) +
    '<h3>Tentatives par quête sur la période</h3>' +
    (quests.length
      ? table(
          [
            'Quête',
            'Tentatives',
            'Résolutions',
            'Rang de la 1re résolution',
            'Avec indice',
            'Avec erreur',
          ],
          quests.map((t) =>
            row(t.quest, t.attempts, t.wins, t.first_win_attempt, t.hints, t.errors),
          ),
        )
      : empty('Aucune tentative de campagne sur la période.')) +
    '<h3>Commerce sur la période</h3><dl>' +
    pair('Ouvertures de boutique', count(measured.commerce, c.shop_open)) +
    pair('Blocages · nouvelles quêtes', count(measured.commerce, c.limit_block_new)) +
    pair('Blocages · rejeux', count(measured.commerce, c.limit_block_replay)) +
    pair(
      'Blocages sans type',
      count(
        measured.commerce,
        (c.limit_block ?? 0) - (c.limit_block_new ?? 0) - (c.limit_block_replay ?? 0),
      ),
    ) +
    pair('Checkouts démarrés', count(measured.commerce, c.checkout_start)) +
    pair('Checkouts annulés', count(measured.commerce, c.checkout_cancel)) +
    pair('Tentatives comptées par le quota · nouvelles', count(measured.quota, d.quota?.new)) +
    pair('Tentatives comptées par le quota · rejeux', count(measured.quota, d.quota?.replay)) +
    '</dl><h3>Écrans ouverts sur la période</h3>' +
    (!measured.screens
      ? note('Non mesuré sur cette période.')
      : screens.length
        ? table(
            ['Écran', 'Ouvertures'],
            screens.map(([k, v]) => row(screenNames[k] ?? k, v)),
          )
        : empty('Aucune ouverture enregistrée.')) +
    note(
      'Minutes : durée des seules quêtes résolues, pas un temps actif. « Sans résolution enregistrée » n’est pas un abandon : la tentative peut être en cours, hors ligne ou interrompue. Indices et erreurs ne sont connus que pour les résolutions. Le quota ne compte que les comptes Gratuits soumis aux limites. Les écrans sont des compteurs d’ouverture, sans durée. Voir l’audit #1209.',
    ) +
    '<div class="inline">' +
    button('Gérer le droit Premium', 'open-premium', data.user_id) +
    button('Sessions et dossier de support', 'support-player', data.user_id) +
    '</div>'
  );
}

export function premiumDetail(data, label, player) {
  const purchased =
    data.premium?.active &&
    !['admin', 'admin_full_sky', 'admin_mixed_full_sky'].includes(data.premium.source);
  const mayChange = data.canWrite && (data.granted || !data.premium?.active);
  const decision = data.granted ? 'revoke' : 'grant';
  const notice = !data.canWrite
    ? 'Consultation seule · l’octroi est réservé à la permission Premium.'
    : purchased && !data.granted
      ? 'Ce compte bénéficie déjà de Premium grâce à un achat confirmé.'
      : purchased
        ? 'Ce retrait laisse le droit Premium actif au titre de l’achat.'
        : data.granted
          ? 'Le compte repassera en Gratuit si aucun autre droit ne s’applique.'
          : 'Le compte recevra le droit Premium par octroi administratif.';
  const edit = mayChange
    ? '<form class="premium-form"' +
      attribute('premium', decision) +
      attribute('player', player) +
      attribute('label', label) +
      '>' +
      '<label>Motif de l’action <input class="field" name="reason" type="text" required minlength="3" maxlength="160" autocomplete="off"></label>' +
      '<p class="premium-error" role="alert"></p><div class="inline"><button class="btn primary" type="submit">' +
      (data.granted ? 'Confirmer le retrait' : 'Confirmer l’octroi') +
      '</button>' +
      button('Annuler', 'close') +
      '</div></form>'
    : '';
  return (
    '<dl><dt>Droit effectif</dt><dd>' +
    (data.premium?.active ? 'Premium' : 'Gratuit') +
    '</dd><dt>Origine</dt><dd>' +
    text(premiumOrigins[data.premium?.source]) +
    '</dd><dt>Octroi administratif</dt><dd>' +
    (data.granted ? 'Actif' : '—') +
    '</dd></dl>' +
    note(notice) +
    edit +
    '<h3>Journal des octrois</h3>' +
    table(
      ['Action', 'Date', 'Motif'],
      (data.history ?? []).map((h) =>
        row(
          { grant: 'Octroi', restore: 'Rétablissement', revoke: 'Retrait' }[h.action],
          stamp(h.recorded_at),
          h.reason,
        ),
      ),
    )
  );
}

// #1566: the support actions of the former in-game window. The panels below are
// filled by support-tools.js; the remaining tools open another view.
export function support() {
  const rows = [
    ['Alertes et supervision', 'Incidents, acquittement et diagnostics', 'health'],
    ['Versions et pauses', 'Exploitation et pauses d’urgence', 'releases'],
    ['Historique des parcours', 'Gameplay, difficulté et friction', 'gameplay'],
  ];
  return (
    '<div class="two">' +
    panel(
      'Signalements et réponses',
      'Boîte admin, détail, réponse et statut',
      '<div data-support-inbox class="support-workspace"></div>',
    ) +
    panel(
      'Dossier d’assistance',
      'Référence fournie par le joueur · lecture journalisée',
      '<div data-support-lookup class="support-workspace"></div>',
    ) +
    '</div>' +
    panel(
      'Joueur sélectionné',
      'Sessions, dossier, aventures débloquées et invitation Play',
      '<div data-support-player class="support-workspace">' +
        empty('Ouvrez un joueur depuis Joueurs 360° ou depuis un signalement.') +
        '</div>',
    ) +
    panel(
      'Autres outils',
      'Les aperçus et profils de test restent dans le menu Administration du jeu',
      '<div class="quick">' +
        rows
          .map(
            ([label, desc, view]) =>
              '<button type="button"' +
              attribute('action', 'go') +
              attribute('value', view) +
              '>' +
              text(label) +
              '<small>' +
              text(desc) +
              '</small></button>',
          )
          .join('') +
        '<a href="/">Menu Administration du jeu<small>Profils de test, scénarios et aperçus</small></a>' +
        '</div>',
    )
  );
}
