import {
  capacityNames,
  capacityStatus,
  number,
  overviewCards,
  percent,
  shiftDate,
} from './data.js';
import {
  attribute,
  barRows,
  button,
  empty,
  link,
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
  return p.nickname || 'Joueur ' + p.user_id.slice(0, 8);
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
  return (data.rows ?? []).map((p) => ({
    key: p.user_id,
    values: [
      visiblePlayerName(p),
      p.premium?.active ? 'Premium' : 'Gratuit',
      stamp(p.created_at),
      stamp(p.activity?.last),
      p.activity?.minutes7,
      p.activity?.minutes30,
      p.activity?.wins,
      p.activity?.knownReplay ? p.activity.replays : null,
      p.activity?.distinct,
    ],
  }));
}
export function playerDetail(data) {
  const a = data.activity ?? {},
    d = data.detail ?? {},
    c = d.commerce ?? {};
  const pair = (k, v) => '<dt>' + text(k) + '</dt><dd>' + text(v) + '</dd>';
  return (
    '<div class="tags"><span class="tag">' +
    (data.premium?.active ? 'Premium' : 'Gratuit') +
    '</span></div><dl>' +
    pair('Email admin', data.email) +
    pair('Inscription', stamp(data.created_at)) +
    pair('Dernière tentative', stamp(a.last)) +
    pair('Dernière quête', d.lastQuest) +
    pair('Quêtes confirmées au registre', number(d.progression)) +
    pair('Résolutions', number(a.wins)) +
    pair('Rejeux qualifiés', a.knownReplay ? number(a.replays) : '—') +
    pair('Badges attribués', number(a.badges)) +
    pair('Résolutions avec indice', number(a.hints)) +
    pair('Résolutions avec erreur', number(a.errors)) +
    pair('Défis lancés', number(d.dailyStarts)) +
    pair('Abandons explicites du Défi', number(d.dailyAbandoned)) +
    '</dl><h3>Minutes de résolution · J−6 à J0</h3>' +
    barRows(
      (d.days ?? []).map((v, i) => ({
        label: v.day + (i === 6 ? ' · incomplet' : ''),
        current: v.minutes,
      })),
    ) +
    '<h3>Commerce sur la période</h3><dl>' +
    pair('Ouvertures de boutique', number(c.shop_open)) +
    pair('Blocages', number(c.limit_block)) +
    pair('Checkouts démarrés', number(c.checkout_start)) +
    '</dl>' +
    note(
      'Temps de campagne mesuré sur les seules quêtes terminées. Les durées inachevées et la plateforme de ce compte ne sont pas établies par cette source.',
    ) +
    '<div class="inline">' +
    button('Gérer le droit Premium', 'open-premium', data.user_id) +
    link('Diagnostics et dossier de support', '/admin/analytics?section=players') +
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

export function capacity(data) {
  const status = capacityStatus(data, new Date().toISOString());
  const rows = Object.entries(capacityNames).map(([key, label]) => {
    const m = data.find((r) => r.metric === key);
    return row(
      label,
      m ? (m.scope === 'organization' ? 'Organisation' : 'Projet partagé') : '—',
      m ? number(+m.consumed) + ' / ' + number(+m.quota) + ' ' + m.unit : '—',
      m?.projected == null ? '—' : number(+m.projected) + ' ' + m.unit,
      m?.cycle_from && m?.cycle_until ? m.cycle_from + ' → ' + m.cycle_until : '—',
      stamp(m?.read_at),
    );
  });
  return (
    panel(
      'Quotas par périmètre',
      'Le seuil retient le ratio le plus contraignant parmi les relevés frais',
      stateBadge(
        status.color,
        status.limiting
          ? capacityNames[status.limiting.metric] + ' · ' + percent(status.limiting.ratio)
          : 'Non mesuré',
      ) +
        table(['Quota', 'Périmètre', 'Consommé / plafond', 'Projection', 'Cycle', 'Relevé'], rows),
    ) +
    note(
      'Supabase mutualisé avec SoldeZen. Un relevé de plus de 24 h reste visible avec sa date de lecture. Les limites fournisseur sont celles du relevé.',
    )
  );
}

export function support() {
  const rows = [
    [
      'Signalements et réponses',
      'Boîte admin, détail, réponse et statut',
      '/admin/analytics?section=support',
    ],
    [
      'Dossiers privés et diagnostics',
      'Dossier du joueur et journal d’accès',
      '/admin/analytics?section=players',
    ],
    ['QA et aperçus', 'Profils de test et célébrations', '/admin/analytics?section=support'],
    [
      'Droits d’aventure et outils Play',
      'Gestion des accès et de la campagne',
      '/admin/analytics?section=support',
    ],
    [
      'Alertes et réglages techniques',
      'Supervision et seuils réglables',
      '/admin/analytics?section=sync',
    ],
    [
      'Historique des parcours',
      'Catalogue, friction et cohortes historiques',
      '/admin/analytics?section=journeys',
    ],
  ];
  return panel(
    'Outils d’administration',
    'Ouvrir les parcours existants',
    '<div class="quick">' +
      rows
        .map(
          ([label, desc, url]) =>
            '<a href="' + text(url) + '">' + text(label) + '<small>' + text(desc) + '</small></a>',
        )
        .join('') +
      '</div>',
  );
}
