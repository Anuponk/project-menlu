import { number, shiftDate } from './data.js';

const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const text = (value) => String(value ?? '—').replace(/[&<>"']/g, (c) => replacements[c]);
export const attribute = (name, value) => ' data-' + name + '="' + text(value) + '"';
export const button = (label, action, value, extra = '') =>
  '<button type="button" class="btn' +
  extra +
  '"' +
  attribute('action', action) +
  (value == null ? '' : attribute('value', value)) +
  '>' +
  text(label) +
  '</button>';
export const link = (label, href) => '<a href="' + text(href) + '">' + text(label) + '</a>';
export const stateBadge = (color, label) =>
  '<span class="state ' + text(color) + '">' + text(label) + '</span>';
export const panel = (title, help, body, actions = '') =>
  '<section class="panel report"><div class="panel-head"><div><h2>' +
  text(title) +
  '</h2>' +
  (help ? '<p>' + text(help) + '</p>' : '') +
  '</div>' +
  actions +
  '</div><div class="panel-body">' +
  body +
  '</div></section>';
export const note = (line) => '<p class="notice">' + text(line) + '</p>';
export const empty = (line) => '<p class="empty">' + text(line) + '</p>';
export const date = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  dateStyle: 'short',
  timeStyle: 'short',
});
export function stamp(value) {
  return value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : '—';
}
const compareValues = (a, b) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a ?? '').localeCompare(String(b ?? ''), 'fr', { numeric: true });
// #1596: a column listed in `row.dates` is compared by instant. An absent date stays at the
// bottom in both directions; equal dates keep the order received.
export function compareRows(a, b, { index, order }) {
  const dated = (r) => r.dates && index in r.dates;
  if (!dated(a) && !dated(b)) return order * compareValues(a.values[index], b.values[index]);
  const [x, y] = [a, b].map((r) => Date.parse(r.dates?.[index] ?? ''));
  if (Number.isNaN(x) || Number.isNaN(y)) return Number.isNaN(x) - Number.isNaN(y);
  return order * (x - y);
}
export const shortDay = (day) => day.slice(5, 10).split('-').reverse().join('/');
export const options = (values, chosen) =>
  values
    .map(
      ([key, label]) =>
        '<option value="' +
        text(key) +
        '"' +
        (key === chosen ? ' selected' : '') +
        '>' +
        text(label) +
        '</option>',
    )
    .join('');
export const select = (name, label, values, chosen) =>
  '<label class="filter">' +
  text(label) +
  ' <select' +
  attribute('field', name) +
  '>' +
  options(values, chosen) +
  '</select></label>';

export function table(
  headers,
  rows,
  { id = '', drill = '', hide = [], widths = {}, sort, footer = '' } = {},
) {
  const format = (v) => (typeof v === 'number' ? text(number(v)) : text(v));
  const columns = headers.map((header, i) => ({ header, i })).filter(({ i }) => !hide.includes(i));
  const head = columns
    .map(
      ({ header, i }) =>
        '<th scope="col"' +
        (widths[i] ? ' style="min-width:' + Number(widths[i]) + 'px"' : '') +
        (sort?.index === i
          ? ' aria-sort="' + (sort.order === 1 ? 'ascending' : 'descending') + '"'
          : '') +
        '>' +
        (id
          ? '<button type="button"' +
            attribute('action', 'sort') +
            attribute('value', i) +
            '>' +
            text(header) +
            '</button>' +
            '<span class="resize" aria-hidden="true"' +
            attribute('resize', i) +
            '></span>'
          : text(header)) +
        '</th>',
    )
    .join('');
  const body = rows
    .map(
      (row) =>
        '<tr>' +
        columns
          .map(
            ({ i }) =>
              '<td>' +
              (i === 0 && drill && row.key
                ? '<button class="drill" type="button"' +
                  attribute('action', drill) +
                  attribute('value', row.key) +
                  '>' +
                  format(row.values[i]) +
                  '</button>'
                : format(row.values[i])) +
              '</td>',
          )
          .join('') +
        '</tr>',
    )
    .join('');
  return (
    '<div class="table-wrap"><table aria-label="' +
    text(id || headers[0]) +
    '"><thead><tr>' +
    head +
    '</tr></thead><tbody>' +
    body +
    '</tbody></table></div>' +
    (body ? '' : empty('Aucune ligne pour ce périmètre.')) +
    footer
  );
}
export const row = (...values) => ({ values });

export function seriesChart(rows, title, { action = 'mark', previousOffset = 0 } = {}) {
  if (!rows.length || rows.every((r) => r.current == null && r.reference == null))
    return empty('Données indisponibles pour cette période.');
  const max = Math.max(1, ...rows.flatMap((r) => [r.current ?? 0, r.reference ?? 0]));
  if (rows.length === 1) {
    const item = rows[0],
      previous = shortDay(shiftDate(item.key, -previousOffset));
    return (
      '<div class="day-chart">' +
      barRows([{ key: item.key, label: shortDay(item.key), current: item.current }], action, max) +
      (item.reference == null
        ? ''
        : barRows([{ label: previous + ' · Référence', current: item.reference }], '', max)) +
      '</div>'
    );
  }
  const x = (index) => 55 + (index * 835) / (rows.length - 1);
  const y = (value) => 177 - (value * 143) / max;
  const ticks = [
    ...new Set([
      0,
      ...Array.from({ length: 5 }, (_, i) => Math.round(((rows.length - 1) * (i + 1)) / 5)),
    ]),
  ];
  const grid = [0, 1, 2, 3, 4]
    .map((i) => {
      const v = (max * i) / 4;
      return (
        '<path d="M55 ' +
        y(v) +
        'H890" stroke="#30455e"/><text x="48" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        number(v) +
        '</text>'
      );
    })
    .join('');
  const paths = (field, stroke, extras) => {
    const path = rows
      .map((r, i) =>
        r[field] == null
          ? ''
          : (i === 0 || rows[i - 1][field] == null ? 'M' : 'L') + x(i) + ' ' + y(r[field]),
      )
      .join('');
    return path
      ? '<path d="' + path + '" fill="none" stroke="' + stroke + '" ' + extras + '/>'
      : '';
  };
  const labels = ticks
    .map(
      (i) =>
        '<text x="' + x(i) + '" y="201" text-anchor="middle">' + shortDay(rows[i].key) + '</text>',
    )
    .join('');
  const dots = rows
    .map((r, i) =>
      r.current == null
        ? ''
        : '<circle class="point" cx="' +
          x(i) +
          '" cy="' +
          y(r.current) +
          '" r="' +
          (rows.length > 31 ? 3 : 5) +
          '" fill="#70dac8" role="button" tabindex="0"' +
          attribute('action', action) +
          attribute('value', r.key) +
          ' aria-label="' +
          text(shortDay(r.key) + ' · ' + number(r.current)) +
          '"><title>' +
          text(shortDay(r.key) + ' · ' + number(r.current)) +
          '</title></circle>',
    )
    .join('');
  return (
    '<div class="labels"><span><i class="legend-line"></i>Période sélectionnée</span>' +
    (rows.some((r) => r.reference != null)
      ? '<span><i class="legend-line prior"></i>Période précédente</span>'
      : '') +
    '</div><svg class="plot" viewBox="0 0 920 220" role="group" aria-label="' +
    text(title) +
    '"><g font-size="12" fill="#aec4db">' +
    grid +
    labels +
    '</g>' +
    paths('reference', '#90a6c4', 'stroke-width="2" stroke-dasharray="6 5"') +
    paths('current', '#65d5c2', 'stroke-width="3"') +
    dots +
    '</svg>'
  );
}
export function barRows(rows, action, scale = Math.max(1, ...rows.map((r) => r.current ?? 0))) {
  if (!rows.length) return empty('Aucune ligne.');
  return (
    '<div class="bar-grid">' +
    rows
      .map(({ key, label, current, color }) => {
        const clickable = action && key != null;
        const tag = clickable ? 'button' : 'div';
        return (
          '<' +
          tag +
          ' class="bar-row"' +
          (clickable
            ? ' type="button"' + attribute('action', action) + attribute('value', key)
            : '') +
          '><span>' +
          text(label ?? key) +
          '</span><span class="bar-track"><span class="bar-fill ' +
          text(color ?? '') +
          '" style="width:' +
          Math.min(100, ((current ?? 0) * 100) / scale) +
          '%"></span></span><strong>' +
          number(current) +
          '</strong></' +
          tag +
          '>'
        );
      })
      .join('') +
    '</div>'
  );
}

// #1252: one colour per series, shared by the lines, the bars, the legend and the table.
export const seriesColors = [
  '#65d5c2',
  '#f2b84b',
  '#8fa8ff',
  '#f07f8f',
  '#b78cf2',
  '#7fd36b',
  '#f29a5b',
  '#5ec4f2',
];
export function seriesLegend(series, action = 'series-filter') {
  return (
    '<div class="labels series-legend" aria-label="Séries">' +
    series
      .map(
        (s, i) =>
          '<button type="button" class="legend-item"' +
          attribute('action', action) +
          attribute('value', s.key) +
          ' title="Filtrer sur cette série"><i class="legend-dot" style="background:' +
          seriesColors[i % seriesColors.length] +
          '"></i>' +
          text(s.label) +
          (s.total == null ? '' : ' · ' + text(number(s.total))) +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
// Several lines over the same days. Each point selects its day, like the single line.
export function multiSeriesChart(days, series, valueOf, title, { action = 'mark' } = {}) {
  if (!days.length || !series.length) return empty('Données indisponibles pour cette période.');
  const values = series.flatMap((s) => days.map((d) => valueOf(d, s.key)));
  if (values.every((v) => v == null)) return empty('Données indisponibles pour cette période.');
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const x = (i) => (days.length === 1 ? 472 : 55 + (i * 835) / (days.length - 1));
  const y = (v) => 177 - (v * 143) / max;
  const grid = [0, 1, 2, 3, 4]
    .map((i) => {
      const v = (max * i) / 4;
      return (
        '<path d="M55 ' +
        y(v) +
        'H890" stroke="#30455e"/><text x="48" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        number(v) +
        '</text>'
      );
    })
    .join('');
  const ticks = [
    ...new Set([
      0,
      ...Array.from({ length: 5 }, (_, i) => Math.round(((days.length - 1) * (i + 1)) / 5)),
    ]),
  ];
  const labels = ticks
    .map(
      (i) => '<text x="' + x(i) + '" y="201" text-anchor="middle">' + shortDay(days[i]) + '</text>',
    )
    .join('');
  const lines = series
    .map((s, n) => {
      const color = seriesColors[n % seriesColors.length];
      const path = days
        .map((d, i) => {
          const v = valueOf(d, s.key);
          if (v == null) return '';
          const gap = i === 0 || valueOf(days[i - 1], s.key) == null;
          return (gap ? 'M' : 'L') + x(i) + ' ' + y(v);
        })
        .join('');
      const dots = days
        .map((d, i) => {
          const v = valueOf(d, s.key);
          if (v == null) return '';
          const label = text(shortDay(d) + ' · ' + s.label + ' · ' + number(v));
          return (
            '<circle class="point" cx="' +
            x(i) +
            '" cy="' +
            y(v) +
            '" r="' +
            (days.length > 31 ? 2.5 : 4) +
            '" fill="' +
            color +
            '" role="button" tabindex="0"' +
            attribute('action', action) +
            attribute('value', d) +
            ' aria-label="' +
            label +
            '"><title>' +
            label +
            '</title></circle>'
          );
        })
        .join('');
      return (
        (path
          ? '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2.5"/>'
          : '') + dots
      );
    })
    .join('');
  return (
    '<svg class="plot" viewBox="0 0 920 220" role="group" aria-label="' +
    text(title) +
    '"><g font-size="12" fill="#aec4db">' +
    grid +
    labels +
    '</g>' +
    lines +
    '</svg>'
  );
}
// Grouped bars: one group per axis value, one bar per series, on a common scale.
export function groupedBars(groups, series, valueOf, action = 'mark') {
  if (!groups.length || !series.length) return empty('Aucune ligne.');
  const max = Math.max(
    1,
    ...groups.flatMap((g) => series.map((s) => Number(valueOf(g.key, s.key)) || 0)),
  );
  return (
    '<div class="bar-grid grouped">' +
    groups
      .map(
        (g) =>
          '<div class="bar-group"><button type="button" class="drill"' +
          attribute('action', action) +
          attribute('value', g.key) +
          '>' +
          text(g.label) +
          '</button>' +
          series
            .map((s, n) => {
              const v = valueOf(g.key, s.key);
              return (
                '<div class="bar-row" title="' +
                text(s.label) +
                '"><span class="quiet">' +
                text(s.label) +
                '</span><span class="bar-track"><span class="bar-fill" style="width:' +
                Math.min(100, ((Number(v) || 0) * 100) / max) +
                '%;background:' +
                seriesColors[n % seriesColors.length] +
                '"></span></span><strong>' +
                number(v) +
                '</strong></div>'
              );
            })
            .join('') +
          '</div>',
      )
      .join('') +
    '</div>'
  );
}
