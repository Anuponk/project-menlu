// #1507 · Cockpit › Business › Sources des joueurs (docs/ACQUISITION_1507.md).
// Presentation of one aggregated read (lumen_admin_acquisition_1507): the new players of a
// period by origin, and what followed. Every rate shows its count and its denominator, and
// none is given under ten players. « Inconnue » is an arrival measured without any proof of
// its origin; « non mesurés » are new players without a measured arrival. Neither is guessed.
import { ACQUISITION_METHODS, ACQUISITION_PLATFORMS, ACQUISITION_SOURCES } from '../analytics/attribution.js';
import { createTranslator } from './i18n.js';
import { SMALL_SAMPLE, funnelRate } from './analytics-signup-funnel.js';

const french = createTranslator({ locale: 'fr' }).t;
const KEYS = 'admin.activity.';
export const ACQUISITION_DAYS = Object.freeze([7, 30, 90]);
const FILTERS = Object.freeze(['source', 'campaign', 'content', 'platform']);
const NAMED = Object.freeze({
  source: ACQUISITION_SOURCES,
  platform: ACQUISITION_PLATFORMS,
  opened: ACQUISITION_PLATFORMS,
  method: ACQUISITION_METHODS,
  destination: ['google_play', 'web'],
});
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const int = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Math.round(Number(value)) : 0);
const share = (part, whole) => ({ count: int(part), of: int(whole), rate: funnelRate(part, whole) });

// The Paris day, and a period of whole Paris days that ends today.
export function acquisitionPeriod(days, now = Date.now()) {
  const day = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(at);
  const to = day(now);
  return { from: new Date(Date.parse(to + 'T12:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10), to };
}

function row(body) {
  const players = int(body?.players);
  return {
    key: body?.key ?? null,
    parent: body?.parent ?? null,
    players,
    q1: share(body?.q1, players),
    q6: share(body?.q6, players),
    q7: share(body?.q7, players),
    // Only a player who began as a guest can turn into an account.
    converted: share(body?.converted, body?.guests),
    d1: share(body?.d1Returned, body?.d1Due),
    d7: share(body?.d7Returned, body?.d7Due),
  };
}
export function buildAcquisitionModel(data) {
  if (!data || typeof data !== 'object' || typeof data.groups !== 'object' || !data.groups) return { available: false };
  const group = (name) => (Array.isArray(data.groups[name]) ? data.groups[name] : []).map(row);
  const names = ['source', 'campaign', 'content', 'platform', 'opened', 'destination', 'entry', 'method', 'domain'];
  return {
    available: true,
    measuredSince: typeof data.measuredSince === 'string' ? data.measuredSince : null,
    from: data.from,
    to: data.to,
    total: row(data.total),
    logicPage: data.logicPage ? {arrivals: int(data.logicPage.arrivals), observed: int(data.logicPage.observed),
      demoStarted: int(data.logicPage.demoStarted), ctaClicked: int(data.logicPage.ctaClicked), gameStarted: int(data.logicPage.gameStarted)} : null,
    unmeasured: int(data.unmeasured),
    mergedExisting: int(data.mergedExisting),
    hiddenInternal: int(data.hiddenInternal),
    options: Object.fromEntries(FILTERS.map((name) => [name, Array.isArray(data.options?.[name]) ? data.options[name] : []])),
    groups: Object.fromEntries(names.map((name) => [name, group(name)])),
  };
}

export function renderAcquisitionSources(
  host,
  { data, filters = {}, days = 30, includeInternal = false, failed = false, onChange = () => {}, t = french, locale = 'fr' } = {},
) {
  if (!host) return;
  const tr = (key, params) => t(KEYS + key, params),
    region = locale === 'en' ? 'en-GB' : locale;
  const fmt = (value) => Number(value).toLocaleString(region);
  const rate = (s) => fmt(s.count) + ' / ' + fmt(s.of) + (s.rate === null ? '' : ' · ' + fmt(s.rate) + ' %');
  const name = (dim, value) => (NAMED[dim]?.includes(value) ? tr('aq' + (dim === 'opened' ? 'platform' : dim) + '_' + value) : value);
  const m = buildAcquisitionModel(data);
  const options = (dim) => {
    const list = m.available ? [...m.options[dim]] : [];
    if (filters[dim] && !list.includes(filters[dim])) list.push(filters[dim]);
    return list
      .map((value) => '<option value="' + esc(value) + '"' + (filters[dim] === value ? ' selected' : '') + '>' + esc(name(dim, value)) + '</option>')
      .join('');
  };
  const date = (dim) =>
    '<label class="filter">' + esc(tr('aq_' + dim)) + ' <input type="date" data-aq-date="' + dim + '" value="' + esc(filters[dim] ?? '') + '"></label>';
  const head =
    '<h3 id="aqTitle">' + esc(tr('aqTitle')) + '</h3><div class="act-controls subtabs">' +
    ACQUISITION_DAYS.map(
      (value) =>
        '<button type="button" class="btn" data-aq-days="' + value + '" aria-pressed="' + (value === days) + '">' + esc(tr('vsDays', { days: value })) + '</button>',
    ).join('') +
    '<button type="button" class="btn" data-aq-internal aria-pressed="' + includeInternal + '">' + esc(tr('gjInternal')) + '</button></div>' +
    '<div class="act-controls">' + date('from') + date('to') +
    FILTERS.map(
      (dim) =>
        '<label class="filter">' + esc(tr('aq_' + dim)) + ' <select data-aq-filter="' + dim + '"><option value="">' + esc(tr('aqAll')) + '</option>' + options(dim) + '</select></label>',
    ).join('') +
    '</div>';
  const note = (text) => '<p class="act-note">' + esc(text) + '</p>';
  const heads = ['aqPlayers', 'aqQ1', 'aqQ6', 'aqQ7', 'aqConverted', 'vsD1', 'vsD7'].map((key) => tr(key));
  const table = (dim, rows) =>
    rows.length
      ? '<div class="table-wrap act-scroll"><table class="act-table" data-aq-table="' + dim + '"><caption>' + esc(tr('aqBy_' + dim)) + '</caption><thead><tr>' +
        [tr('aq_' + dim), ...heads].map((label) => '<th scope="col">' + esc(label) + '</th>').join('') +
        '</tr></thead><tbody>' +
        rows
          .map(
            (r) =>
              '<tr><th scope="row">' + esc(name(dim, r.key)) + (r.parent ? ' <small>' + esc(name('source', r.parent)) + '</small>' : '') + '</th>' +
              [fmt(r.players), rate(r.q1), rate(r.q6), rate(r.q7), rate(r.converted), rate(r.d1), rate(r.d7)].map((c) => '<td class="wrap">' + c + '</td>').join('') +
              '</tr>',
          )
          .join('') +
        '</tbody></table></div>'
      : '';
  let body;
  if (failed || !m.available) body = note(tr('sfUnavailable'));
  else {
    const since = m.measuredSince ? new Date(m.measuredSince).toLocaleString(region, { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : null;
    // Unknown is always last, whatever its size: it is not a channel.
    const sources = [...m.groups.source].sort((a, b) => (a.key === 'unknown') - (b.key === 'unknown'));
    body =
      note(since ? tr('aqSince', { date: since }) : tr('aqNoMeasure')) +
      (m.total.players
        ? table('total', [{ ...m.total, key: tr('aqTotal') }]) +
          table('source', sources) +
          table('campaign', m.groups.campaign) +
          table('content', m.groups.content) +
          ['platform', 'destination', 'opened', 'method', 'domain'].map((dim) => table(dim, m.groups[dim])).join('')
        : note(tr('aqEmpty'))) +
      (m.logicPage ? note(tr('aqLogicMeasurement', Object.fromEntries(Object.entries(m.logicPage).map(([k,v]) => [k,fmt(v)])))) : '') +
      note(tr('aqAside', { unmeasured: fmt(m.unmeasured), existing: fmt(m.mergedExisting), internal: fmt(m.hiddenInternal) })) +
      note(tr('aqRules', { sample: SMALL_SAMPLE }));
  }
  host.innerHTML = '<section class="act-panel" aria-labelledby="aqTitle">' + head + body + '</section>';
  for (const button of host.querySelectorAll('[data-aq-days]'))
    button.addEventListener('click', () => {
      const value = Number(button.dataset.aqDays);
      onChange({ days: value, filters: { ...filters, ...acquisitionPeriod(value) } });
    });
  for (const input of host.querySelectorAll('[data-aq-date]'))
    input.addEventListener('change', () => {
      const next = { ...filters, [input.dataset.aqDate]: input.value };
      if (next.from && next.to && next.from <= next.to) onChange({ days: null, filters: next });
    });
  for (const select of host.querySelectorAll('[data-aq-filter]'))
    select.addEventListener('change', () => onChange({ days, filters: { ...filters, [select.dataset.aqFilter]: select.value || null } }));
  host.querySelector('[data-aq-internal]').addEventListener('click', () => onChange({ days, filters, includeInternal: !includeInternal }));
}
