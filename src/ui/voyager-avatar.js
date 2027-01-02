// #1588: the avatar, one inline SVG of three layers: halo, guardian, frame. An illustrated item is a
// local WebP (never a photo), the others a drawing. An unknown id, sent by a newer server, or a file
// that does not load falls back to a drawing. Decorative: the grade next to it is text.
import { DEFAULT_LOOK, itemOf } from '../campaign/voyager-catalogue.js';

const GOLD = '#f2c96b',
  CYAN = '#9be8f4',
  VIOLET = '#bda6ff',
  NIGHT = '#0f2036';
const star = (x, y, r, fill = GOLD) =>
  `<path fill="${fill}" d="M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z"/>`;
const around = (count, radius, draw, from = -90) =>
  Array.from({ length: count }, (_, i) => {
    const a = ((from + (360 / count) * i) * Math.PI) / 180;
    return draw(+(50 + radius * Math.cos(a)).toFixed(1), +(50 + radius * Math.sin(a)).toFixed(1));
  }).join('');
const eyes = (x1, x2, y, r, fill) => `<circle cx="${x1}" cy="${y}" r="${r}" fill="${fill}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${fill}"/>`;
const hood = (top, low, line) =>
  `<path fill="${low}" stroke="${line}" stroke-width="1.6" d="M50 16C38 20 30 34 31 46c1 6 4 9 7 11-8 3-14 9-15 17 15 13 39 13 54 0-1-8-7-14-15-17 3-2 6-5 7-11 1-12-7-26-19-30Z"/>` +
  `<path fill="${top}" opacity=".55" d="M50 17C38 21 31 34 32 46c1 5 3 8 6 10-1-14 3-26 12-32Z"/>` +
  `<path fill="${NIGHT}" d="M50 27c-9 3-14 11-13 20 1 8 7 14 13 17 6-3 12-9 13-17 1-9-4-17-13-20Z"/>${eyes(43.5, 56.5, 47, 3, '#d8faff')}${star(50, 70, 7)}`;
const GUARDIANS = {
  glow: () => hood('#a9e6f5', '#4f8dbb', GOLD),
  nova: () => hood('#e2d4ff', '#8a6fd0', GOLD),
  fox: () =>
    `<path fill="#6fb6d6" stroke="${CYAN}" stroke-width="1.5" stroke-linejoin="round" d="M24 24l15 9q11-3 22 0l15-9-6 32-20 23-20-23Z"/>` +
    `<path fill="#dbeaf3" d="M31 50q10 6 19 5 9 1 19-5l-3 8-16 18-16-18Z"/>${eyes(41, 59, 46, 2.8, NIGHT)}<path fill="${NIGHT}" d="M46 66h8l-4 5Z"/>`,
  owl: () =>
    `<path fill="#8c78c8" stroke="${VIOLET}" stroke-width="1.5" stroke-linejoin="round" d="M29 22l10 9q11-4 22 0l10-9 1 42q-22 24-44 0Z"/>` +
    `${eyes(40, 60, 46, 9, '#dfe7f5')}${eyes(40, 60, 46, 4.2, NIGHT)}<path fill="${GOLD}" d="M46 55h8l-4 7Z"/>`,
  bear: () =>
    `${eyes(31, 69, 31, 8.5, '#54799f')}<path fill="#6f9ac2" stroke="${CYAN}" stroke-width="1.5" d="M50 25c17 0 26 11 26 25S65 77 50 77 24 64 24 50s9-25 26-25Z"/>` +
    `<ellipse cx="50" cy="60" rx="12" ry="9.5" fill="#dbeaf3"/>${eyes(39, 61, 45, 3, NIGHT)}<path fill="${NIGHT}" d="M45 55h10l-5 5Z"/>`,
};
const ring = (color, width = 2.4) => `<circle cx="50" cy="50" r="42" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const inner = (color) => `<circle cx="50" cy="50" r="37.5" fill="none" stroke="${color}" stroke-width=".8" opacity=".7"/>`;
const FRAMES = {
  plain: () => ring('#8fb3cf', 1.8),
  celestial: () => ring(CYAN) + inner(CYAN),
  starry: () => ring(CYAN) + inner(CYAN) + around(4, 42, (x, y) => star(x, y, 6, '#d8faff'), -45),
  legendary: () => ring(GOLD, 3) + inner(GOLD) + around(4, 42, (x, y) => star(x, y, 7), -45),
  // One star per mastered chapter.
  sky: (level) => ring(GOLD, 3) + inner(VIOLET) + around(Math.max(1, Math.min(level, 24)), 42, (x, y) => star(x, y, level > 12 ? 4 : 6)),
  podium: () => ring('#c9d6e6', 3) + around(3, 42, (x, y) => star(x, y, 7, '#eef5ff')),
  champion: () => ring(GOLD, 3.4) + `<path fill="${GOLD}" d="M37 13l5 5 8-10 8 10 5-5-2 12H39Z"/>`,
};
const glow = (color, opacity) => `<circle cx="50" cy="50" r="47" fill="none" stroke="${color}" stroke-width="5" opacity="${opacity}"/>`;
const HALOS = {
  none: () => '',
  soft: () => glow(CYAN, 0.35),
  aurora: () => glow('#8eeab5', 0.4) + `<path fill="none" stroke="${VIOLET}" stroke-width="3" opacity=".7" d="M8 62A44 44 0 0 1 62 7"/>`,
  comet: () => `<path fill="none" stroke="${CYAN}" stroke-width="3.4" stroke-linecap="round" d="M6 36A46 46 0 0 1 76 12"/>${star(79, 14, 8, '#d8faff')}`,
  duel: () => glow(VIOLET, 0.55),
  beacon: () => around(12, 48, (x, y) => `<circle cx="${x}" cy="${y}" r="1.8" fill="${GOLD}"/>`),
};
const SETS = { halo: HALOS, guardian: GUARDIANS, frame: FRAMES };
const drawing = (slot, id, skyLevel) => (Object.hasOwn(SETS[slot], id ?? '') ? SETS[slot][id] : SETS[slot][DEFAULT_LOOK[slot]])(skyLevel);
const artUrl = (slot, id, size) => new URL(`./avatars/${slot}-${id}-${size}.webp`, import.meta.url).href;

const layer = (slot, wanted, skyLevel, large) => {
  const id = itemOf(slot, wanted)?.id ?? DEFAULT_LOOK[slot];
  return itemOf(slot, id).art
    ? `<image data-art="${slot}:${id}" href="${artUrl(slot, id, large ? 256 : 128)}" width="100" height="100"/>`
    : drawing(slot, id, skyLevel);
};
const svg = (body) => '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + body + '</svg>';

// `large`: shown above 64 px. Two sizes of file, sharp on a phone in both cases.
export function avatarSvg(look, skyLevel = 1, { large = false } = {}) {
  const night = `<circle cx="50" cy="50" r="41" fill="${NIGHT}"/>`;
  return svg(night + ['halo', 'guardian', 'frame'].map((slot) => layer(slot, look?.[slot], skyLevel, large)).join(''));
}
// One item of the collection, alone: no other layer, no background. « No halo » is a dashed circle.
export function itemSvg(slot, id, skyLevel = 1) {
  return svg(layer(slot, id, skyLevel, false) || '<circle cx="50" cy="50" r="40" fill="none" stroke="#8fb3cf" stroke-width="2" stroke-dasharray="6 6"/>');
}
// A file that did not load: the drawing takes its place, the other layers stay.
export function repairArt(event) {
  const node = event.target, art = node?.dataset?.art;
  if (!art) return;
  const [slot, id] = art.split(':'), group = node.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.innerHTML = drawing(slot, id, 1);
  node.replaceWith(group);
}

// Medallions of the grades and titles.
const line = (d) => `<path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const spark = star(50, 50, 24, 'currentColor');
const shield = line('M50 26l20 7v16c0 13-9 21-20 26-11-5-20-13-20-26V33Z') + star(50, 50, 10, 'currentColor');
const stars = line('M26 64l12-26 14 12 18-18 2 34') + [[26, 64], [38, 38], [52, 50], [70, 32], [72, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="currentColor"/>`).join('');
const cup = line('M36 28h28v14a14 14 0 0 1-28 0ZM36 32H26c0 10 4 15 11 16M64 32h10c0 10-4 15-11 16M50 56v12M38 72h24');
const people = line('M28 72c0-12 6-18 13-18s13 6 13 18M50 60c2-4 5-6 9-6 7 0 13 6 13 18') + '<circle cx="41" cy="40" r="7" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="60" cy="40" r="7" fill="none" stroke="currentColor" stroke-width="4"/>';
const ICONS = {
  scout: spark,
  guardian: shield,
  watcher: stars,
  astronomer: '<circle cx="50" cy="50" r="13" fill="none" stroke="currentColor" stroke-width="4"/><ellipse cx="50" cy="50" rx="28" ry="10" transform="rotate(-35 50 50)" fill="none" stroke="currentColor" stroke-width="4"/>',
  constellation_master: cup,
  sky_master: '<circle cx="50" cy="50" r="24" fill="none" stroke="currentColor" stroke-width="4"/><ellipse cx="50" cy="50" rx="10" ry="24" fill="none" stroke="currentColor" stroke-width="3.4"/>' + line('M26 50h48'),
  first_light: spark,
  podium: line('M24 72V56h17v16M41 72V38h18v34M59 72V60h17v12M22 72h56') + star(50, 27, 8, 'currentColor'),
  champion: cup,
  duelist: line('M30 30l36 36M70 30L34 66M28 58l14 14M72 58L58 72'),
  challenger: people,
  daily_watch: line('M29 34h42v38H29ZM38 27v10M62 27v10M29 45h42') + star(50, 59, 9, 'currentColor'),
  star_master: shield,
  explorer: stars,
  ambassador: people,
};
export const iconSvg = (track) =>
  '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="3"/>' +
  '<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="1" opacity=".6"/>' + (ICONS[track] ?? spark) + '</svg>';
