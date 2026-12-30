// #974 / #1029 — LUMEN ranking components shared by every leaderboard: adventure
// ranking, quest and victory podiums, Défi du jour (global, friends, history, week,
// seasonal days) and private circles. One builder for DOM and for HTML strings
// (htmlDocument), one class contract and one stylesheet section (styles.css « #974
// LUMEN podium »). Pure presentation: ranks, ties and values always come from the
// server. Virtual companions (#1545) have their own row, never a rank nor a podium step.
//
// Class contract (kept from the quest podium so victory layouts stay stable):
//   ol.lumen-podium.ranking-podium > li.lumen-step.ranking-row.ranking-step-N
//   [.lumen-medal > .lumen-medal-rank] .ranking-name .ranking-time(.lumen-value)
//   li.lumen-rank-row (rank, name, value) · div.lumen-my-position (cyan outline)

// Minimal string document: same builder, serialisable output (escaped text).
const ESC = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
class HtmlNode {
  constructor(tag) { this.tagName = tag; this.className = ''; this.children = []; this.attrs = {}; this.dataset = {}; this.text = ''; this.hidden = false; }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  set textContent(v) { this.text = String(v ?? ''); this.children = []; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  get outerHTML() {
    const attrs = [this.className ? ` class="${esc(this.className)}"` : '', this.hidden ? ' hidden' : '',
      ...Object.entries(this.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`),
      ...Object.entries(this.dataset).map(([k, v]) => ` data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${esc(v)}"`)].join('');
    return `<${this.tagName}${attrs}>${esc(this.text)}${this.children.map((c) => c.outerHTML).join('')}</${this.tagName}>`;
  }
}
export function htmlDocument() { return {createElement: (tag) => new HtmlNode(tag)}; }

const cls = (...names) => names.filter(Boolean).join(' ');
const node = (doc, tag, className, text) => {
  const e = doc.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
};

// #1568: a best time kept from the board a quest had before its replacement. The
// server says so per row (previousGrid); the place and time stay the server's.
export function previousGridMark(doc, row, t = (k) => k) {
  return row?.previousGrid === true ? node(doc, 'small', 'lumen-previous-grid', t('ranking.previousGrid')) : null;
}
const withPreviousGrid = (doc, name, row, t) => {
  const mark = previousGridMark(doc, row, t);
  if (mark) name.append(mark);
  return name;
};

// Top three in podium order 2 – 1 – 3. Positions come from the server order (ties
// keep their shared place in the medallion; the step follows the stable order).
export function podiumSteps(top = []) {
  const rows = top.slice(0, 3).map((row, i) => ({...row, position: row.position ?? i + 1}));
  return [rows[1], rows[0], rows[2]].filter(Boolean);
}

// #1547: another player's name opens its card (player-card.js, one listener for the page).
// My own row, an old « Écho » and an empty name stay plain text.
function playerName(doc, className, row, t) {
  const name = node(doc, 'span', className);
  if (row.mine || row.virtual || !row.nickname) { name.textContent = String(row.nickname ?? ''); return name; }
  const link = node(doc, 'button', 'player-link', row.nickname);
  link.setAttribute('type', 'button');
  link.setAttribute('aria-label', t('playerCard.open', {name: row.nickname}));
  link.dataset.player = String(row.nickname);
  name.append(link);
  return name;
}

export function createPodium(doc, top, {value = (r) => r.value, t = (k) => k, you = true, label, players = true} = {}) {
  const list = node(doc, 'ol', cls('lumen-podium', 'ranking-podium'));
  list.setAttribute('aria-label', label || t('ranking.top'));
  for (const row of podiumSteps(top)) {
    const li = node(doc, 'li', cls('lumen-step', 'ranking-row', 'ranking-step-' + row.position, row.mine && 'ranking-mine', row.mine && 'is-mine'));
    li.dataset.position = String(row.position);
    li.setAttribute('title', String(row.nickname ?? ''));
    const medal = node(doc, 'span', 'lumen-medal');
    medal.setAttribute('aria-hidden', 'true');
    medal.append(node(doc, 'span', 'lumen-medal-rank', row.place ?? row.position));
    li.append(
      medal,
      node(doc, 'span', cls('lumen-sr', 'ranking-place'), row.place ?? row.position),
      // A pop-up keeps one cross and one action: its podium is read, not tapped.
      withPreviousGrid(doc, players ? playerName(doc, 'ranking-name', row, t) : node(doc, 'span', 'ranking-name', row.nickname), row, t),
      node(doc, 'span', cls('ranking-time', 'lumen-value'), value(row)),
    );
    if (row.mine && you) li.append(node(doc, 'small', cls('ranking-you', 'lumen-sr'), t('ranking.you')));
    list.append(li);
  }
  return list;
}

export function createRankRow(doc, row, {value = (r) => r.value, t = (k) => k} = {}) {
  const li = node(doc, 'li', cls('lumen-rank-row', row.mine && 'is-mine'));
  li.dataset.place = String(row.place);
  li.append(node(doc, 'span', 'lumen-rank', row.place), withPreviousGrid(doc, playerName(doc, 'lumen-rank-name', row, t), row, t), node(doc, 'span', 'lumen-rank-value', value(row)));
  if (row.mine) li.append(node(doc, 'span', 'lumen-sr', t('ranking.you')));
  return li;
}

// #1545: a virtual companion is a time mark in the list: no rank, and its nature is written.
export function createCompanionRow(doc, row, {value = (r) => r.value, t = (k) => k} = {}) {
  const li = node(doc, 'li', cls('lumen-rank-row', 'is-companion'));
  const mark = node(doc, 'span', 'lumen-rank', '✧'), name = node(doc, 'span', 'lumen-rank-name'), link = node(doc, 'button', 'player-link', row.nickname);
  link.setAttribute('type', 'button');
  link.setAttribute('aria-label', t('playerCard.openCompanion', {name: row.nickname}));
  Object.assign(link.dataset, {companionId: String(row.id), companionName: String(row.nickname), companionScore: String(row.score)});
  name.append(link);
  mark.setAttribute('aria-hidden', 'true');
  name.append(node(doc, 'small', 'lumen-companion-tag', t('ranking.virtual')));
  li.append(mark, name, node(doc, 'span', 'lumen-rank-value', value(row)));
  return li;
}

export function createMyPosition(doc, row, {value = (r) => r.value, t = (k) => k, label} = {}) {
  const box = node(doc, 'div', 'lumen-my-position'), icon = node(doc, 'span', 'lumen-my-icon');
  icon.setAttribute('aria-hidden', 'true');
  box.append(icon, node(doc, 'span', 'lumen-my-label', label || t('groupRanking.yourPosition')),
    node(doc, 'span', 'lumen-rank', row.place), withPreviousGrid(doc, node(doc, 'span', 'lumen-rank-name', row.nickname), row, t), node(doc, 'span', 'lumen-rank-value', value(row)));
  return box;
}

export function createEmptyRanking(doc, text) {
  const box = node(doc, 'div', 'lumen-ranking-empty');
  box.append(node(doc, 'span', 'lumen-ranking-empty-sky'), node(doc, 'p', '', text));
  return box;
}

// Window of rows centred on a ranked player, below the podium (server offsets are
// 0-based positions in the stable order): 5 before, the player, 5 after. A podium
// player (or an unranked one) starts at rank 4. Bounds never invent rows.
export function rankWindow({place = null, podium = 3, before = 5, after = 5, total = Infinity} = {}) {
  const span = before + 1 + after;
  if (!Number.isSafeInteger(place) || place <= podium) return {offset: podium, limit: Math.max(0, Math.min(span - 1, total - podium))};
  let offset = Math.max(podium, place - 1 - before);
  const end = Math.min(total, offset + span);
  offset = Math.max(podium, Math.min(offset, end - span));
  return {offset, limit: Math.max(0, end - offset)};
}

export function formatPoints(points, locale = 'fr') {
  try { return new Intl.NumberFormat(locale).format(points); } catch { return String(points); }
}
