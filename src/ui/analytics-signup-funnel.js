// #1360 · Cockpit › Business › Inscription après la quête 6 (docs/ANALYTICS_1360.md).
// Presentation of one aggregate read (lumen_admin_signup_funnel_1360). Rules: the
// cohort is the guests who won quest 6 in the last 30 days; screen steps are counted
// over the instrumented journeys only, server steps (account, merge, Q7) over the whole
// cohort; a journey from before the measurement is « non instrumenté », never an
// abandon; a missing step is « non observé », never a failure; under SMALL_SAMPLE the
// counts are shown without a percentage. No identifier is ever received.
import { createTranslator } from './i18n.js';

const french = createTranslator({ locale: 'fr' }).t;
const KEYS = 'admin.activity.';
export const SMALL_SAMPLE = 10;
export const FUNNEL_WINDOWS = Object.freeze([24, 168]);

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
const minutes = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Math.round(Number(value) * 10) / 10;
export const funnelRate = (part, whole) => {
  const a = int(part),
    b = int(whole);
  return a === null || !b || b < SMALL_SAMPLE ? null : Math.round((a / b) * 1000) / 10;
};

// Screen steps (instrumented journeys), then server steps (whole cohort).
const SCREEN_STEPS = [
  ['wall_shown', 'sfWall'],
  ['invite_shown', 'sfInvite'],
  ['invite_continue', 'sfContinue'],
  ['cta_signup', 'sfSignup'],
  ['cta_signin', 'sfSignin'],
  ['method_google', 'sfGoogle'],
  ['method_email', 'sfEmail'],
  ['request_sent', 'sfRequest'],
  ['resend', 'sfResend'],
  ['closed', 'sfClosed'],
];
const RESULTS = [
  'pending_confirmation',
  'connected',
  'invalid_email',
  'password',
  'rate_limited',
  'unavailable',
  'signup_failed',
  'signin_failed',
  'unreachable',
];

export function buildSignupFunnelModel(data) {
  if (!data || typeof data !== 'object' || int(data.cohort) === null) return { available: false };
  const cohort = int(data.cohort),
    instrumented = int(data.instrumented) ?? 0;
  const steps = data.steps && typeof data.steps === 'object' ? data.steps : {};
  const requests = data.requests && typeof data.requests === 'object' ? data.requests : {};
  const results = data.results && typeof data.results === 'object' ? data.results : {};
  const requestTotal = ['email_signup', 'email_signin', 'google']
    .map((k) => int(requests[k]) ?? 0)
    .reduce((a, b) => a + b, 0);
  return {
    available: true,
    windowHours: int(data.windowHours) ?? 168,
    days: int(data.days) ?? 30,
    measuredSince: typeof data.measuredSince === 'string' ? data.measuredSince : null,
    q6Unconfirmed: int(data.q6Unconfirmed),
    cohort,
    instrumented,
    notInstrumented: int(data.notInstrumented) ?? 0,
    windowOpen: int(data.windowOpen) ?? 0,
    screen: SCREEN_STEPS.map(([step, key]) => {
      const count = int(step === 'request_sent' ? (steps.request_sent ?? requestTotal) : steps[step]) ?? 0;
      return { step, key, count, rate: funnelRate(count, instrumented) };
    }),
    requests: ['email_signup', 'email_signin', 'google'].map((kind) => ({ kind, count: int(requests[kind]) ?? 0 })),
    results: RESULTS.map((detail) => ({ detail, count: int(results[detail]) ?? 0 })).filter((r) => r.count > 0),
    server: [
      ['merged', 'sfMerged'],
      ['mergedNew', 'sfMergedNew'],
      ['mergedExisting', 'sfMergedExisting'],
      ['confirmed', 'sfConfirmed'],
      ['enteredQ7', 'sfQ7'],
    ].map(([field, key]) => {
      const count = int(data[field]) ?? 0;
      return { field, key, count, rate: funnelRate(count, cohort) };
    }),
    pendingConfirmation: int(data.pendingConfirmation) ?? 0,
    medianToMerge: minutes(data.medianMinutesToMerge),
    medianToQ7: minutes(data.medianMinutesToQ7),
  };
}

export function renderSignupFunnel(
  host,
  {
    data,
    includeInternal = false,
    windowHours = 168,
    loading = false,
    failed = false,
    onInternal = () => {},
    onWindow = () => {},
    t = french,
    locale = 'fr',
  } = {},
) {
  if (!host) return;
  const tr = (key, params) => t(KEYS + key, params),
    m = buildSignupFunnelModel(data);
  const fmt = (value) =>
    value === null || value === undefined ? '—' : value.toLocaleString(locale === 'en' ? 'en-GB' : locale);
  const pct = (value) => (value === null ? '—' : fmt(value) + ' %');
  const controls =
    '<div class="act-controls">' +
    FUNNEL_WINDOWS.map(
      (hours) =>
        '<button type="button" data-funnel-window="' +
        hours +
        '" aria-pressed="' +
        (hours === windowHours) +
        '">' +
        esc(tr(hours === 24 ? 'sfWindow24' : 'sfWindow7')) +
        '</button>',
    ).join('') +
    '<label class="act-check"><input type="checkbox" data-funnel-internal' +
    (includeInternal ? ' checked' : '') +
    '> ' +
    esc(tr('includeInternal')) +
    '</label></div>';
  const head = '<h3 id="sfTitle">' + esc(tr('sfTitle')) + '</h3>' + controls;
  let body;
  if (loading) body = '<p class="act-note">' + esc(tr('sfLoading')) + '</p>';
  else if (failed || !m.available) body = '<p class="act-note">' + esc(tr('sfUnavailable')) + '</p>';
  else if (!m.cohort) body = '<p class="act-note">' + esc(tr('sfEmpty')) + '</p>';
  else {
    const row = (label, count, rate, note = '') =>
      '<tr><th scope="row">' +
      esc(label) +
      '</th><td>' +
      fmt(count) +
      '</td><td>' +
      pct(rate) +
      '</td><td>' +
      esc(note) +
      '</td></tr>';
    const table = (caption, rows) =>
      '<table class="act-table"><caption>' +
      esc(caption) +
      '</caption><thead><tr><th scope="col">' +
      esc(tr('sfStep')) +
      '</th><th scope="col">' +
      esc(tr('sfJourneys')) +
      '</th><th scope="col">' +
      esc(tr('sfShare')) +
      '</th><th scope="col"></th></tr></thead><tbody>' +
      rows.join('') +
      '</tbody></table>';
    const screenRows = m.instrumented
      ? m.screen.map((s) =>
          row(
            tr(s.key),
            s.count,
            s.rate,
            s.step === 'request_sent'
              ? m.requests
                  .filter((r) => r.count)
                  .map((r) => tr('sfKind_' + r.kind) + ' ' + fmt(r.count))
                  .join(' · ')
              : '',
          ),
        )
      : [];
    body =
      '<p class="act-note">' +
      esc(
        tr('sfCohort', {
          cohort: fmt(m.cohort),
          instrumented: fmt(m.instrumented),
          notInstrumented: fmt(m.notInstrumented),
          days: fmt(m.days),
        }),
      ) +
      (m.windowOpen ? ' ' + esc(tr('sfWindowOpen', { count: fmt(m.windowOpen) })) : '') +
      '</p>' +
      (m.instrumented
        ? table(tr('sfScreenCaption', { count: fmt(m.instrumented) }), screenRows) +
          (m.results.length
            ? '<p class="act-note">' +
              esc(tr('sfResults')) +
              ' ' +
              m.results.map((r) => esc(tr('sfResult_' + r.detail + '_label')) + ' ' + fmt(r.count)).join(' · ') +
              '</p>'
            : '')
        : '<p class="act-note">' + esc(tr('sfNotMeasured')) + '</p>') +
      table(
        tr('sfServerCaption', { count: fmt(m.cohort) }),
        m.server.map((s) => row(tr(s.key), s.count, s.rate)),
      ) +
      '<p class="act-note">' +
      esc(
        tr('sfDelays', {
          merge: m.medianToMerge === null ? '—' : fmt(m.medianToMerge),
          q7: m.medianToQ7 === null ? '—' : fmt(m.medianToQ7),
          pending: fmt(m.pendingConfirmation),
        }),
      ) +
      '</p><p class="act-note">' +
      esc(tr('sfRules', { sample: SMALL_SAMPLE })) +
      '</p>';
  }
  if (!loading && !failed && m.available && m.q6Unconfirmed !== null) {
    body += '<p class="act-note">' + esc(tr('sfUnconfirmed', { count: fmt(m.q6Unconfirmed) })) + '</p>';
  }
  host.innerHTML = '<section class="act-panel" aria-labelledby="sfTitle">' + head + body + '</section>';
  host.querySelector('[data-funnel-internal]')?.addEventListener('change', (event) => onInternal(event.target.checked));
  for (const button of host.querySelectorAll('[data-funnel-window]'))
    button.addEventListener('click', () => onWindow(Number(button.dataset.funnelWindow)));
}
