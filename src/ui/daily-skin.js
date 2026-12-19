// #1353 · Draws the decor of the Défi du jour (campaign/daily-skins.js) in its two
// moments: the banner of the game screen and the result card, with a short animation at
// the victory. Everything is local (inline drawings, no image, no network) and sits in
// layers that take no room and no pointer: the grid, its colours, the commands and the
// timer are never touched. Every entry point is a no-op for a missing or unknown decor.

const ray = (angle, from, to) => {
  const x = Math.cos((angle * Math.PI) / 180);
  const y = Math.sin((angle * Math.PI) / 180);
  const at = (radius, value) => (24 + radius * value).toFixed(1);
  return `<line x1="${at(from, x)}" y1="${at(from, y)}" x2="${at(to, x)}" y2="${at(to, y)}"/>`;
};
const rays = (count, from, to, alternate = to) =>
  Array.from({ length: count }, (_, index) =>
    ray((360 / count) * index - 90, from, index % 2 ? alternate : to),
  ).join('');
const svg = (body) =>
  `<svg viewBox="0 0 48 48" width="48" height="48" focusable="false" aria-hidden="true">${body}</svg>`;

// Reusable drawings, coloured by the decor's accent (currentColor) unless a shape is
// part of the subject itself (the red of the hat).
export const DAILY_SKIN_MOTIFS = Object.freeze({
  hat: svg(
    '<path d="M8 33C10 19 21 9 33 12l8 3c-7 1-8 9-5 18z" fill="#e5536b"/>' +
      '<rect x="4" y="31" width="35" height="8" rx="4" fill="#fff"/><circle cx="41" cy="15" r="4.5" fill="#fff"/>',
  ),
  fireworks: svg(
    `<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">${rays(12, 6, 19, 14)}</g>` +
      '<circle cx="24" cy="24" r="2" fill="currentColor"/>',
  ),
  frost: svg(
    `<g fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round">${rays(6, 0, 20)}` +
      '<path d="M24 11l-3-3m3 3l3-3M24 37l-3 3m3-3l3 3"/></g><circle cx="24" cy="24" r="2.4" fill="currentColor"/>',
  ),
  aurora: svg(
    '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M3 30c10-14 18 8 42-14"/><path d="M3 36c10-14 18 8 42-14" opacity=".65"/>' +
      '<path d="M3 24c10-14 18 8 42-14" opacity=".4"/></g>',
  ),
  snowfall: svg(
    `<g fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" transform="translate(6 -4) scale(.62)">${rays(6, 0, 16)}</g>` +
      '<g fill="currentColor"><circle cx="10" cy="14" r="2"/><circle cx="18" cy="34" r="2.6"/>' +
      '<circle cx="34" cy="38" r="1.8"/><circle cx="41" cy="27" r="1.4"/><circle cx="6" cy="40" r="1.4"/></g>',
  ),
});

// Drawn only with a known drawing and a name (given by the caller in the player's language).
const known = (skin) =>
  !!skin &&
  Object.hasOwn(DAILY_SKIN_MOTIFS, skin.motif) &&
  typeof skin.name === 'string' &&
  !!skin.name.trim();

function paint(host, skin) {
  host.dataset.dailySkin = skin.id;
  host.style.setProperty('--daily-skin-from', skin.from);
  host.style.setProperty('--daily-skin-to', skin.to);
  host.style.setProperty('--daily-skin-accent', skin.accent);
}
function unpaint(host, selector) {
  if (!host) return;
  delete host.dataset.dailySkin;
  for (const name of ['from', 'to', 'accent']) host.style.removeProperty('--daily-skin-' + name);
  host.querySelector(selector)?.remove();
}
function label(document, className, skin, period) {
  const box = document.createElement('div');
  box.className = className;
  const motif = document.createElement('span');
  motif.className = 'daily-skin-motif';
  motif.setAttribute('aria-hidden', 'true');
  motif.innerHTML = DAILY_SKIN_MOTIFS[skin.motif];
  const text = document.createElement('span');
  text.className = 'daily-skin-label';
  const name = document.createElement('strong');
  name.className = 'daily-skin-name';
  name.textContent = skin.name;
  if (period) {
    const days = document.createElement('small');
    days.className = 'daily-skin-period';
    days.textContent = period;
    text.append(days);
  }
  text.append(name);
  box.append(text, motif);
  return box;
}
// One decor block inside `host`, rebuilt only when what it shows changes.
function decorate(host, selector, className, skin, period, document, first = false) {
  try {
    if (!host) return false;
    if (!known(skin)) {
      if (host.dataset.dailySkin) unpaint(host, selector);
      return false;
    }
    const key = [skin.id, skin.name, period].join('|');
    const current = host.querySelector(selector);
    if (current?.dataset.key === key && host.dataset.dailySkin === skin.id) return true;
    current?.remove();
    paint(host, skin);
    const box = label(document, className, skin, period);
    box.dataset.key = key;
    if (first) host.prepend(box);
    else host.append(box);
    return true;
  } catch {
    try {
      unpaint(host, selector);
    } catch {}
    return false;
  }
}

// The banner of the game screen (V2: the bar of the counters).
export function applyDailySkinBanner(
  head,
  skin,
  { document = globalThis.document, period = '' } = {},
) {
  return decorate(head, '.v2-play-skin', 'v2-play-skin', skin, period, document);
}
// The result card: the same name and drawing, fixed (it is the whole decor when the
// player reduced the animations).
export function applyDailySkinResult(
  card,
  skin,
  { document = globalThis.document, period = '' } = {},
) {
  return decorate(card, '.daily-result-skin', 'daily-result-skin', skin, period, document, true);
}

// The heading of that day in Défis: a chip with the same name and drawing.
export function applyDailySkinHeading(heading, skin, { document = globalThis.document } = {}) {
  return decorate(heading, '.v2-skin-chip', 'v2-competition-chip v2-skin-chip', skin, '', document);
}

const VICTORY_PIECES = Object.freeze({ snow: 16, fireworks: 30, aurora: 3 });
// Three small bursts of ten sparks, in the upper half of the card.
const BURSTS = Object.freeze([
  ['28%', '24%'],
  ['72%', '18%'],
  ['50%', '36%'],
]);
export const DAILY_SKIN_VICTORY_MS = 3200;

// The short animation of a victory: a layer over the result card, removed by itself.
// Nothing is created when the player reduced the animations.
export function playDailySkinVictory(
  card,
  skin,
  {
    document = globalThis.document,
    reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    setTimeout: later = globalThis.setTimeout,
    clearTimeout: cancel = globalThis.clearTimeout,
  } = {},
) {
  const none = { clear() {}, playing: () => false };
  try {
    const count = known(skin) ? VICTORY_PIECES[skin.victory] : 0;
    if (!card || !count || reducedMotion()) return none;
    const layer = document.createElement('div');
    layer.className = 'daily-skin-victory';
    layer.dataset.kind = skin.victory;
    layer.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < count; index++) {
      const piece = document.createElement('i');
      piece.style.setProperty('--i', String(index));
      piece.style.setProperty('--x', ((index * 37 + 11) % 97) + 2 + '%');
      const burst = Math.floor(index / 10) % BURSTS.length;
      piece.style.setProperty('--burst', String(burst));
      piece.style.setProperty('--cx', BURSTS[burst][0]);
      piece.style.setProperty('--cy', BURSTS[burst][1]);
      piece.style.setProperty('--angle', (index % 10) * 36 + 'deg');
      piece.style.setProperty('--color', skin.colors[index % skin.colors.length]);
      layer.append(piece);
    }
    card.prepend(layer);
    let timer = later(() => clear(), DAILY_SKIN_VICTORY_MS);
    function clear() {
      cancel(timer);
      timer = null;
      layer.remove();
    }
    return { clear, playing: () => layer.isConnected };
  } catch {
    return none;
  }
}
