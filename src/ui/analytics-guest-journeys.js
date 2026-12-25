// #1504 · Cockpit › Business › Parcours invités (docs/ANALYTICS_1504.md).
// Presentation of two reads: the temporary profiles of a period with their quest funnel and
// returns (lumen_admin_guest_journeys_1504), and the timeline of one of them
// (lumen_admin_guest_journey_1504). A profile that went quiet is shown at its last known
// point with the cause the device observed; without one the cause is « inconnue », never an
// abandon. The order of the quests is the catalogue's.
import { createTranslator } from './i18n.js';
import { SMALL_SAMPLE, funnelRate } from './analytics-signup-funnel.js';

const french = createTranslator({ locale: 'fr' }).t;
const KEYS = 'admin.activity.';
export const JOURNEY_DAYS = Object.freeze([7, 14, 30]);
export const JOURNEY_CAUSES = Object.freeze([
  'won',
  'won_unconfirmed',
  'abandoned',
  'replaced',
  'interrupted',
  'technical',
  'unknown',
  'in_progress',
  'none',
]);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const int = (value) =>
  value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0
    ? null
    : Math.round(Number(value));
const cause = (value) => (JOURNEY_CAUSES.includes(value) ? value : 'unknown');
const ordinalOf = (quests, id) => quests?.get?.(id)?.ordinal ?? null;
const share = (part, whole) => ({ count: int(part) ?? 0, of: int(whole) ?? 0, rate: funnelRate(part, whole) });
const causesOf = (value) =>
  JOURNEY_CAUSES.map((key) => ({ key, count: int(value?.[key]) ?? 0 })).filter((entry) => entry.count > 0);

export function buildGuestJourneysModel(data, quests = new Map()) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.list)) return { available: false };
  const rows = (Array.isArray(data.quests) ? data.quests : [])
    .map((row) => ({ row, ordinal: ordinalOf(quests, row?.quest) }))
    .sort((a, b) => (a.ordinal ?? Infinity) - (b.ordinal ?? Infinity) || String(a.row.quest).localeCompare(b.row.quest))
    .map(({ row, ordinal }) => {
      const stops = causesOf(row.stops);
      return {
        id: String(row.quest),
        ordinal,
        started: int(row.started) ?? 0,
        won: share(row.won, row.started),
        abandoned: int(row.abandoned) ?? 0,
        // People quiet for 24 hours whose last known attempt is this quest.
        stopped: share(
          stops.reduce((total, entry) => total + entry.count, 0),
          row.started,
        ),
        stops,
        attempts: int(row.attempts) ?? 0,
        observed: int(row.observed) ?? 0,
        medianSeconds: int(row.medianSeconds),
        hints: int(row.hints),
        mistakes: int(row.observed) ? int(row.mistakes) : null,
      };
    });
  return {
    available: true,
    days: int(data.days) ?? 14,
    measuredSince: typeof data.measuredSince === 'string' ? data.measuredSince : null,
    profiles: int(data.profiles) ?? 0,
    hiddenInternal: int(data.hiddenInternal) ?? 0,
    hiddenSuspect: int(data.hiddenSuspect) ?? 0,
    withoutAttempt: int(data.withoutAttempt) ?? 0,
    quiet: int(data.quiet) ?? 0,
    merged: share(data.merged, data.profiles),
    mergedNew: int(data.mergedNew) ?? 0,
    d1: share(data.d1Returned, data.d1Due),
    d7: share(data.d7Returned, data.d7Due),
    causes: causesOf(data.causes),
    quests: rows,
    list: data.list
      .filter((item) => typeof item?.id === 'string')
      .map((item) => ({ ...item, cause: cause(item.cause), ordinal: ordinalOf(quests, item.lastQuest) })),
  };
}

// One line per thing that happened, oldest first; a client time and a server time stay apart.
export function buildGuestTimeline(detail) {
  const profile = detail?.profile;
  if (!profile) return [];
  const events = [];
  const add = (at, kind, value = {}) => {
    if (typeof at === 'string') events.push({ at, kind, ...value });
  };
  add(profile.shownAt, 'shown', { entry: profile.entry });
  add(profile.createdAt, 'created');
  for (const a of Array.isArray(detail.attempts) ? detail.attempts : []) {
    add(a.started_at, 'started', { attempt: a });
    add(a.won_at ?? a.last_at, 'ended', { attempt: a, cause: cause(a.cause) });
  }
  for (const s of Array.isArray(detail.steps) ? detail.steps : []) add(s.first_at, 'step', { step: s.step, detail: s.detail, hits: int(s.hits) ?? 1 });
  add(profile.errorAt, 'error', { error: profile.error });
  add(profile.mergedAt, 'merged', { account: profile.merged });
  if (profile.measured) add(profile.lastAt, 'last', { screen: profile.lastScreen, action: profile.lastAction });
  const order = ['shown', 'created', 'started', 'error', 'ended', 'step', 'merged', 'last'];
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || order.indexOf(a.kind) - order.indexOf(b.kind));
}

export function renderGuestJourneys(
  host,
  {
    data,
    detail = null,
    quests = new Map(),
    days = 14,
    includeInternal = false,
    includeSuspect = false,
    failed = false,
    onDays = () => {},
    onInternal = () => {},
    onSuspect = () => {},
    onOpen = () => {},
    onClose = () => {},
    t = french,
    locale = 'fr',
  } = {},
) {
  if (!host) return;
  const tr = (key, params) => t(KEYS + key, params),
    region = locale === 'en' ? 'en-GB' : locale;
  const fmt = (value) => (value === null || value === undefined ? '—' : Number(value).toLocaleString(region));
  const rate = (s) => fmt(s.count) + ' / ' + fmt(s.of) + (s.rate === null ? '' : ' · ' + fmt(s.rate) + ' %');
  const when = (value) =>
    typeof value === 'string'
      ? new Date(value).toLocaleString(region, { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
      : '—';
  const time = (value) => {
    const s = int(value);
    return s === null ? '—' : s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0');
  };
  const quest = (id) => {
    const n = ordinalOf(quests, id);
    return n === null ? esc(id ?? '—') : 'Q' + n;
  };
  const known = (prefix, value) => (value ? esc(tr(prefix + value)) : '—');
  const list = (entries) => (entries.length ? entries.map((e) => esc(tr('gjCause_' + e.key)) + ' ' + fmt(e.count)).join(' · ') : '—');
  const table = (caption, heads, rows) =>
    '<div class="table-wrap act-scroll"><table class="act-table"><caption>' +
    esc(caption) +
    '</caption><thead><tr>' +
    heads.map((head) => '<th scope="col">' + esc(head) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></div>';
  const line = (cells) => '<tr><th scope="row">' + cells[0] + '</th>' + cells.slice(1).map((c) => '<td class="wrap">' + c + '</td>').join('') + '</tr>';
  const note = (text) => '<p class="act-note">' + text + '</p>';
  const toggle = (name, on, label) =>
    '<button type="button" class="btn" data-journey-' + name + ' aria-pressed="' + on + '">' + esc(label) + '</button>';
  const shell = (body) => {
    host.innerHTML = '<section class="act-panel" aria-labelledby="gjTitle">' + body + '</section>';
  };

  if (detail) {
    const p = detail.profile;
    const back = '<div class="act-controls subtabs"><button type="button" class="btn" data-journey-back>' + esc(tr('gjBack')) + '</button></div>';
    const title = '<h3 id="gjTitle" tabindex="-1">' + esc(p?.name || tr('gjProfile')) + '</h3>';
    if (!p) shell(title + back + note(esc(tr('gjGone'))));
    else {
      const text = (e) => {
        const a = e.attempt;
        switch (e.kind) {
          case 'shown':
            return esc(tr('gjEventShown')) + ' · ' + known('gjEntry_', e.entry);
          case 'created':
            return esc(tr('gjEventCreated'));
          case 'started':
            return (
              '<strong>' + quest(a.quest_id) + '</strong> · ' +
              esc(tr('gjEventStarted')) +
              (['replay', 'challenge'].includes(a.kind) ? ' (' + esc(tr('gjKind_' + a.kind)) + ')' : '') +
              (a.as_guest ? '' : ' · ' + esc(tr('gjWithAccount')))
            );
          case 'ended':
            return (
              '<strong>' + quest(a.quest_id) + '</strong> · ' +
              known('gjCause_', e.cause) +
              (a.observed
                ? ' · ' +
                  esc(
                    tr('gjAttempt', {
                      time: time(a.seconds),
                      hints: fmt(a.hints),
                      verifies: fmt(a.verifies),
                      returns: fmt(a.resumes),
                      mistake: tr(a.mistake ? 'gjYes' : 'gjNo'),
                    }),
                  ) +
                  (a.error ? ' · ' + known('gjError_', a.error) : '') +
                  (['won', 'abandoned'].includes(e.cause) ? '' : ' · ' + known('gjAction_', a.action))
                : ' · ' + esc(tr('gjNotObserved')))
            );
          case 'step':
            return (
              known('gjStep_', e.step) +
              (e.detail ? ' · ' + esc(t(KEYS + (e.step === 'request_result' ? 'sfResult_' + e.detail + '_label' : e.step === 'request_sent' ? 'gjRequest_' + e.detail : 'vsSource_' + e.detail))) : '') +
              (e.hits > 1 ? ' × ' + fmt(e.hits) : '')
            );
          case 'error':
            return esc(tr('gjEventError')) + ' · ' + known('gjError_', e.error);
          case 'merged':
            return esc(tr(e.account === 'new' ? 'gjEventMergedNew' : 'gjEventMergedExisting'));
          default:
            return esc(tr('gjEventLast')) + ' · ' + known('gjScreen_', e.screen) + ' · ' + known('gjAction_', e.action);
        }
      };
      const facts = [
        [tr('gjPlatform'), p.platform ? esc(tr('gjPlatform_' + p.platform)) + (p.version ? ' · ' + esc(p.version) : '') : '—'],
        [tr('gjLast'), when(p.lastAt)],
        [tr('gjCause'), known('gjCause_', cause(p.cause))],
        [tr('gjWonOf'), fmt(p.questsWon) + ' / ' + fmt(p.quests)],
        [tr('gjActive'), time(p.seconds)],
        [tr('gjInvites'), fmt(p.invitesShown) + ' / ' + fmt(p.invitesContinued)],
        [tr('gjSync'), p.measured ? esc(tr('gjSyncState', { pending: fmt(p.pending), failures: fmt(p.failures) })) : '—'],
        [tr('gjDays'), (Array.isArray(p.days) ? p.days : []).map((d) => esc(String(d).slice(5))).join(' · ') || '—'],
      ];
      shell(
        title +
          back +
          (p.suspect ? note(esc(tr('gjSuspectNote'))) : '') +
          (p.measured ? '' : note(esc(tr('gjNotMeasured')))) +
          table(tr('gjSummary'), [tr('gjFact'), tr('gjValue')], facts.map(([label, value]) => line([esc(label), value]))) +
          '<h4>' + esc(tr('gjTimeline')) + '</h4><ol class="act-timeline">' +
          buildGuestTimeline(detail)
            .map((e) => '<li data-event="' + e.kind + '"><time datetime="' + esc(e.at) + '">' + when(e.at) + '</time> <span>' + text(e) + '</span></li>')
            .join('') +
          '</ol>' +
          note(esc(tr('gjTimelineRules'))),
      );
    }
    host.querySelector('[data-journey-back]').addEventListener('click', () => onClose());
    return;
  }

  const m = buildGuestJourneysModel(data, quests);
  const head =
    '<h3 id="gjTitle">' + esc(tr('gjTitle')) + '</h3><div class="act-controls subtabs">' +
    JOURNEY_DAYS.map(
      (value) => '<button type="button" class="btn" data-journey-days="' + value + '" aria-pressed="' + (value === days) + '">' + esc(tr('vsDays', { days: value })) + '</button>',
    ).join('') +
    toggle('internal', includeInternal, tr('gjInternal')) +
    toggle('suspect', includeSuspect, tr('gjSuspect')) +
    '</div>';
  if (failed || !m.available) shell(head + note(esc(tr('sfUnavailable'))));
  else {
    const summary = [
      [tr('gjProfiles'), fmt(m.profiles)],
      [tr('gjHidden'), fmt(m.hiddenSuspect) + ' / ' + fmt(m.hiddenInternal)],
      [tr('gjMerged'), rate(m.merged) + (m.merged.count ? ' (' + esc(tr('gjMergedNew', { count: fmt(m.mergedNew) })) + ')' : '')],
      [tr('vsD1'), rate(m.d1)],
      [tr('vsD7'), rate(m.d7)],
      [tr('gjQuiet'), fmt(m.quiet)],
      [tr('gjCauses'), list(m.causes)],
    ];
    const funnel = m.quests.map((row) =>
      line([
        row.ordinal === null ? esc(row.id) : 'Q' + row.ordinal,
        fmt(row.started),
        rate(row.won),
        fmt(row.abandoned),
        rate(row.stopped),
        list(row.stops),
        time(row.medianSeconds),
        fmt(row.hints),
        fmt(row.mistakes),
      ]),
    );
    const people = m.list.map((item) =>
      line([
        '<button type="button" class="drill act-link" data-journey-open="' + esc(item.id) + '">' + esc(item.name || tr('gjProfile')) + '</button>' +
          (item.suspect ? ' <small>' + esc(tr('gjSuspectTag')) + '</small>' : '') +
          (item.internal ? ' <small>' + esc(tr('gjInternalTag')) + '</small>' : ''),
        when(item.createdAt),
        when(item.lastAt),
        fmt(item.questsWon) + ' / ' + fmt(item.quests),
        item.lastQuest ? quest(item.lastQuest) : '—',
        known('gjCause_', item.cause),
        time(item.seconds),
        item.merged ? esc(tr('gjAccount_' + item.merged)) : item.signupWaiting ? esc(tr('gjAccount_waiting')) : '—',
        item.d1 === null || item.d1 === undefined ? '…' : esc(tr(item.d1 ? 'gjYes' : 'gjNo')),
        item.d7 === null || item.d7 === undefined ? '…' : esc(tr(item.d7 ? 'gjYes' : 'gjNo')),
      ]),
    );
    shell(
      head +
        note(esc(m.measuredSince ? tr('gjSince', { date: when(m.measuredSince) }) : tr('gjNoMeasure'))) +
        table(tr('gjSummary'), [tr('gjFact'), tr('gjValue')], summary.map(([label, value]) => line([esc(label), value]))) +
        (funnel.length
          ? table(
              tr('gjFunnel'),
              ['gjQuest', 'gjStarted', 'gjWon', 'gjAbandoned', 'gjStopped', 'gjStops', 'gjMedian', 'gjHints', 'gjMistakes'].map((key) => tr(key)),
              funnel,
            )
          : '') +
        note(esc(tr('gjRules', { sample: SMALL_SAMPLE }))) +
        (people.length
          ? table(
              tr('gjList', { count: fmt(m.list.length) }),
              ['gjProfile', 'gjFirst', 'gjLast', 'gjWonOf', 'gjLastQuest', 'gjCause', 'gjActive', 'gjAccount', 'gjD1', 'gjD7'].map((key) => tr(key)),
              people,
            )
          : note(esc(tr('gjEmpty')))),
    );
    for (const button of host.querySelectorAll('[data-journey-open]'))
      button.addEventListener('click', () => onOpen(button.dataset.journeyOpen));
  }
  for (const button of host.querySelectorAll('[data-journey-days]'))
    button.addEventListener('click', () => onDays(Number(button.dataset.journeyDays)));
  host.querySelector('[data-journey-internal]').addEventListener('click', () => onInternal(!includeInternal));
  host.querySelector('[data-journey-suspect]').addEventListener('click', () => onSuspect(!includeSuspect));
}
