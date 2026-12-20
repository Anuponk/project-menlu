// #1365 + #1360 · Cockpit › Business › Conversion volontaire (docs/ANALYTICS_1360.md §7).
// Presentation of one aggregate read (lumen_admin_voluntary_signup_1365): the guests who
// won quest 6 before and after the account wall was removed (the first invitation ever
// shown), on the same number of days. A declined invitation is never an abandon: the
// guest who plays on counts in « Q7 sans compte ». Rates need SMALL_SAMPLE journeys;
// a D+1 / D+7 return counts only once that day is over. No identifier is ever received.
import { createTranslator } from './i18n.js';
import { SMALL_SAMPLE, funnelRate } from './analytics-signup-funnel.js';
import { SIGNUP_SOURCES } from '../analytics/signup-funnel.js';

const french = createTranslator({ locale: 'fr' }).t;
const KEYS = 'admin.activity.';
export const VOLUNTARY_DAYS = Object.freeze([14, 30]);
const ERRORS = ['unreachable', 'unavailable', 'signup_failed', 'signin_failed', 'rate_limited'];

const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const int = (value) =>
  value === null ||
  value === undefined ||
  value === '' ||
  !Number.isFinite(Number(value)) ||
  Number(value) < 0
    ? null
    : Math.round(Number(value));
const counts = (value, keys) => {
  const source = value && typeof value === 'object' ? value : {};
  return keys.map((key) => ({ key, count: int(source[key]) ?? 0 })).filter((entry) => entry.count > 0);
};

function periodModel(value) {
  const p = value && typeof value === 'object' ? value : {};
  const cohort = int(p.cohort) ?? 0;
  const share = (part, whole) => ({ count: int(part) ?? 0, of: int(whole) ?? 0, rate: funnelRate(part, whole) });
  const median = Number(p.medianQuestsBeforeSignup);
  return {
    cohort,
    windowOpen: int(p.windowOpen) ?? 0,
    q7: share(p.enteredQ7, cohort),
    q7Guest: share(p.enteredQ7Guest, cohort),
    merged: share(p.merged, cohort),
    mergedNew: int(p.mergedNew) ?? 0,
    mergedExisting: int(p.mergedExisting) ?? 0,
    d1: share(p.d1Returned, p.d1Due),
    d7: share(p.d7Returned, p.d7Due),
    questsBeforeSignup: p.medianQuestsBeforeSignup === null || !Number.isFinite(median) ? null : median,
    sources: counts(p.sources, [...SIGNUP_SOURCES, 'unknown']),
    invitesShown: counts(p.invitesShown, SIGNUP_SOURCES),
    invitesContinued: counts(p.invitesContinued, SIGNUP_SOURCES),
    errors: counts(p.errors, ERRORS),
  };
}

export function buildVoluntarySignupModel(data) {
  if (!data || typeof data !== 'object' || !data.before || !data.after) return { available: false };
  const active = data.active && typeof data.active === 'object' ? data.active : {};
  return {
    available: true,
    days: int(data.days) ?? 14,
    split: typeof data.split === 'string' ? data.split : null,
    before: periodModel(data.before),
    after: periodModel(data.after),
    active: {
      total: int(active.total) ?? 0,
      guests: int(active.guests) ?? 0,
      accounts: int(active.accounts) ?? 0,
      daily: Array.isArray(active.daily)
        ? active.daily
            .filter((d) => typeof d?.day === 'string')
            .map((d) => ({ day: d.day, guests: int(d.guests) ?? 0, accounts: int(d.accounts) ?? 0 }))
        : [],
    },
  };
}

export function renderVoluntarySignup(
  host,
  { data, days = 14, loading = false, failed = false, onDays = () => {}, t = french, locale = 'fr' } = {},
) {
  if (!host) return;
  const tr = (key, params) => t(KEYS + key, params),
    m = buildVoluntarySignupModel(data);
  const fmt = (value) =>
    value === null || value === undefined ? '—' : value.toLocaleString(locale === 'en' ? 'en-GB' : locale);
  const share = (s) =>
    fmt(s.count) + ' / ' + fmt(s.of) + (s.rate === null ? '' : ' · ' + fmt(s.rate) + ' %');
  const controls =
    '<div class="act-controls">' +
    VOLUNTARY_DAYS.map(
      (value) =>
        '<button type="button" data-voluntary-days="' +
        value +
        '" aria-pressed="' +
        (value === days) +
        '">' +
        esc(tr('vsDays', { days: value })) +
        '</button>',
    ).join('') +
    '</div>';
  const head = '<h3 id="vsTitle">' + esc(tr('vsTitle')) + '</h3>' + controls;
  let body;
  if (loading) body = '<p class="act-note">' + esc(tr('sfLoading')) + '</p>';
  else if (failed || !m.available) body = '<p class="act-note">' + esc(tr('sfUnavailable')) + '</p>';
  else {
    const list = (entries, prefix, suffix = '') =>
      entries.length
        ? entries.map((e) => esc(tr(prefix + e.key + suffix)) + ' ' + fmt(e.count)).join(' · ')
        : '—';
    const row = (label, before, after) =>
      '<tr><th scope="row">' + esc(label) + '</th><td>' + before + '</td><td>' + after + '</td></tr>';
    const both = (pick) => [pick(m.before), pick(m.after)];
    const rows = [
      row(tr('vsCohort'), ...both((p) => fmt(p.cohort) + (p.windowOpen ? ' · ' + esc(tr('vsOpen', { count: fmt(p.windowOpen) })) : ''))),
      row(tr('vsQ7'), ...both((p) => share(p.q7))),
      row(tr('vsQ7Guest'), ...both((p) => share(p.q7Guest))),
      row(tr('vsMerged'), ...both((p) => share(p.merged))),
      row(tr('vsMergedKind'), ...both((p) => fmt(p.mergedNew) + ' / ' + fmt(p.mergedExisting))),
      row(tr('vsQuestsBefore'), ...both((p) => fmt(p.questsBeforeSignup))),
      row(tr('vsD1'), ...both((p) => share(p.d1))),
      row(tr('vsD7'), ...both((p) => share(p.d7))),
      row(tr('vsSources'), ...both((p) => list(p.sources, 'vsSource_'))),
      row(tr('vsInvites'), ...both((p) => list(p.invitesShown, 'vsSource_'))),
      row(tr('vsContinued'), ...both((p) => list(p.invitesContinued, 'vsSource_'))),
      row(tr('vsErrors'), ...both((p) => list(p.errors, 'sfResult_', '_label'))),
    ];
    const table =
      '<table class="act-table"><caption>' +
      esc(
        m.split
          ? tr('vsCaption', { days: fmt(m.days), date: new Date(m.split).toLocaleDateString(locale === 'en' ? 'en-GB' : locale) })
          : tr('vsCaptionBefore', { days: fmt(m.days) }),
      ) +
      '</caption><thead><tr><th scope="col">' +
      esc(tr('sfStep')) +
      '</th><th scope="col">' +
      esc(tr('vsBefore')) +
      '</th><th scope="col">' +
      esc(tr('vsAfter')) +
      '</th></tr></thead><tbody>' +
      rows.join('') +
      '</tbody></table>';
    const daily = m.active.daily
      .map((d) => esc(d.day.slice(5)) + ' ' + fmt(d.guests) + '+' + fmt(d.accounts))
      .join(' · ');
    body =
      table +
      '<p class="act-note">' +
      esc(tr('vsActive', { days: fmt(m.days), total: fmt(m.active.total), guests: fmt(m.active.guests), accounts: fmt(m.active.accounts) })) +
      '</p>' +
      (daily ? '<p class="act-note">' + esc(tr('vsDaily')) + ' ' + daily + '</p>' : '') +
      '<p class="act-note">' +
      esc(tr('vsRules', { sample: SMALL_SAMPLE })) +
      '</p>';
  }
  host.innerHTML = '<section class="act-panel" aria-labelledby="vsTitle">' + head + body + '</section>';
  for (const button of host.querySelectorAll('[data-voluntary-days]'))
    button.addEventListener('click', () => onDays(Number(button.dataset.voluntaryDays)));
}
