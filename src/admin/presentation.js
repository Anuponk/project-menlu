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
