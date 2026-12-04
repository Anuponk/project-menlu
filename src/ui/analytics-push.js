// #1036 · Analytics › Acquisition & engagement › Notifications et rétention.
// Presentation of one aggregate read (lumen_admin_push_retention). Rules: a rate
// names its denominator; a denominator only holds accounts whose day is over; with
// nobody due the cell says « Non mesuré », never 0 %; under SMALL_SAMPLE accounts
// the counts are shown without a percentage; sent is neither received nor opened;
// what the server does not keep (a removed device, the date a reminder was turned
// off) is said to be unmeasured. No account identifier is ever received.
import { createTranslator } from './i18n.js';

const french = createTranslator({ locale: 'fr' }).t;
const KEYS = 'admin.activity.';
export const SMALL_SAMPLE = 10;
const STEPS = [1, 7, 30];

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

// One measured share: `rate` is null when nobody is due, or when the sample is too
// small for a percentage to mean anything (the counts are still shown).
export function ratio(part, whole) {
  const eligible = int(whole) ?? 0;
  const returned = Math.min(int(part) ?? 0, eligible);
  return {
    eligible,
    returned,
    measured: eligible > 0,
    small: eligible > 0 && eligible < SMALL_SAMPLE,
    rate: eligible >= SMALL_SAMPLE ? Math.round((returned / eligible) * 1000) / 10 : null,
  };
}

export function buildPushRetentionModel(data) {
  if (
    !data ||
    typeof data !== 'object' ||
    !data.accounts ||
    !data.dispatch ||
    !Array.isArray(data.retention)
  )
    return { available: false };
  const a = data.accounts;
  const d = data.dispatch;
  const step = (rows, n) =>
    (Array.isArray(rows) ? rows.find((row) => int(row?.n) === n) : null) || {};
  const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? String(value) : null);
  const counts = {
    sent: int(d.sent) ?? 0,
    skipped: int(d.skipped) ?? 0,
    failed: int(d.failed) ?? 0,
    ambiguous: int(d.ambiguous) ?? 0,
    pending: int(d.pending) ?? 0,
  };
  return {
    available: true,
    accounts: {
      enabled: int(a.enabled) ?? 0,
      disabled: int(a.disabled) ?? 0,
      devices: int(a.devices) ?? 0,
      withDevice: int(a.withDevice) ?? 0,
    },
    dispatch: {
      ...counts,
      total: Object.values(counts).reduce((sum, value) => sum + value, 0),
      from: day(d.from),
      to: day(d.to),
      keptDays: int(d.keptDays) ?? 7,
      participation: ratio(d.participated, d.reminded),
    },
    retention: STEPS.map((n) => {
      const row = step(data.retention, n);
      return {
        n,
        cohort: ratio(row.returned, row.eligible),
        reference: ratio(row.referenceReturned, row.referenceEligible),
      };
    }),
    cohorts: (Array.isArray(data.cohorts) ? data.cohorts : [])
      .filter((row) => day(row?.week))
      .map((row) => ({
        week: day(row.week),
        accounts: int(row.accounts) ?? 0,
        steps: STEPS.map((n) => {
          const cell = step(row.steps, n);
          return { n, ...ratio(cell.returned, cell.eligible) };
        }),
      })),
  };
}

export function renderPushRetention(
  host,
  {
    data,
    includeInternal = false,
    loading = false,
    failed = false,
    onInternal = () => {},
    t = french,
    locale = 'fr',
  } = {},
) {
  if (!host) return;
  const tr = (key, params) => t(KEYS + key, params);
  const m = buildPushRetentionModel(data);
  const fmt = (value) => value.toLocaleString(locale === 'en' ? 'en-GB' : locale);
  const dayLabel = (day) => {
    const [, month, date] = String(day).split('-');
    return date + '/' + month;
  };
  const kpi = (label, value, note = '') =>
    '<div class="admin-kpi"><strong>' +
    esc(value) +
    '</strong><span>' +
    esc(label) +
    '</span>' +
    (note ? '<small>' + esc(note) + '</small>' : '') +
    '</div>';
  // « 3 / 12 · 25 % », « 1 / 2 » for a small sample, « Non mesuré » with nobody due.
  const cell = (r) => {
    if (!r.measured) return '<td data-push-unmeasured>' + esc(tr('prNotMeasured')) + '</td>';
    const counts = fmt(r.returned) + ' / ' + fmt(r.eligible);
    return '<td>' + esc(r.rate === null ? counts : counts + ' · ' + fmt(r.rate) + ' %') + '</td>';
  };
  const table = (name, heads, rows) =>
    '<div class="analytics-table-wrap"><table class="analytics-table" ' +
    name +
    '><thead><tr>' +
    heads.map((h) => '<th scope="col">' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></div>';
  const head =
    '<h3 id="prTitle">' +
    esc(tr('prTitle')) +
    '</h3><label class="act-check"><input type="checkbox" data-push-internal' +
    (includeInternal ? ' checked' : '') +
    '> ' +
    esc(tr('includeInternal')) +
    '</label>';
  let body;
  if (loading)
    body = '<p class="act-players-status" role="status">' + esc(tr('prLoading')) + '</p>';
  else if (failed || !m.available)
    body = '<p class="analytics-unavailable" role="status">' + esc(tr('prUnavailable')) + '</p>';
  else {
    const a = m.accounts;
    const d = m.dispatch;
    const kpis =
      '<div class="admin-kpis">' +
      kpi(tr('prEnabled'), fmt(a.enabled), tr('prEnabledNote')) +
      kpi(tr('prDisabled'), fmt(a.disabled), tr('prDisabledNote')) +
      kpi(tr('prDevices'), fmt(a.devices), tr('prDevicesNote', { count: fmt(a.withDevice) })) +
      kpi(tr('prRevoked'), tr('prNotMeasured'), tr('prRevokedNote')) +
      '</div>';
    const sends = d.total
      ? '<h4>' +
        esc(
          tr('prSends', { from: d.from ? dayLabel(d.from) : '—', to: d.to ? dayLabel(d.to) : '—' }),
        ) +
        '</h4>' +
        table(
          'data-push-sends',
          [tr('prState'), tr('prReminders')],
          ['sent', 'skipped', 'failed', 'ambiguous', 'pending'].map(
            (state) =>
              '<tr><th scope="row">' +
              esc(tr('prState.' + state)) +
              '</th><td>' +
              esc(fmt(d[state])) +
              '</td></tr>',
          ),
        ) +
        '<p class="analytics-contract" data-push-participation>' +
        esc(
          !d.participation.measured
            ? tr('prParticipationNone')
            : tr(d.participation.rate === null ? 'prParticipationSmall' : 'prParticipation', {
                played: fmt(d.participation.returned),
                count: fmt(d.participation.eligible),
                share: d.participation.rate === null ? '' : fmt(d.participation.rate),
              }),
        ) +
        '</p>'
      : '<p class="analytics-unavailable" role="status" data-push-nosend>' +
        esc(tr('prNoSend', { days: fmt(d.keptDays) })) +
        '</p>';
    const retention =
      '<h4>' +
      esc(tr('prRetention')) +
      '</h4>' +
      table(
        'data-push-retention',
        [tr('prStep'), tr('prCohort'), tr('prReference')],
        m.retention.map(
          (row) =>
            '<tr><th scope="row">' +
            esc(tr('prDay', { n: row.n })) +
            '</th>' +
            cell(row.cohort) +
            cell(row.reference) +
            '</tr>',
        ),
      ) +
      (m.retention.some((row) => row.cohort.small || row.reference.small)
        ? '<p class="analytics-contract" data-push-small>' +
          esc(tr('prSmall', { count: SMALL_SAMPLE })) +
          '</p>'
        : '');
    const cohorts = m.cohorts.length
      ? '<h4>' +
        esc(tr('prCohorts')) +
        '</h4>' +
        table(
          'data-push-cohorts',
          [tr('prWeek'), tr('prAccounts'), ...STEPS.map((n) => tr('prDay', { n }))],
          m.cohorts.map(
            (row) =>
              '<tr><th scope="row">' +
              esc(dayLabel(row.week)) +
              '</th><td>' +
              esc(fmt(row.accounts)) +
              '</td>' +
              row.steps.map(cell).join('') +
              '</tr>',
          ),
        )
      : '';
    body =
      kpis +
      sends +
      retention +
      cohorts +
      '<p class="analytics-contract">' +
      esc(
        tr('prContract', {
          internal: tr(includeInternal ? 'internalIncluded' : 'internalExcluded'),
        }),
      ) +
      '</p>';
  }
  host.innerHTML =
    '<section class="analytics-block act-push" aria-labelledby="prTitle">' +
    head +
    body +
    '</section>';
  const box = host.querySelector('[data-push-internal]');
  if (box) box.onchange = () => onInternal(box.checked);
}
