// #1353 · Cosmetic layer of the Défi du jour: one decor a week (Monday to Sunday) and a
// few day editions, every year. Presentation only: no grid, timer, eligibility, ranking,
// reminder, link, campaign or notification title is derived from this catalogue, and it
// shares nothing with the seasonal events (seasonal-events.js) but the validation of a
// civil day.
//
// The day is always the official day of the challenge (Europe/Paris, given by the
// server), never the clock of the device. Priority: day edition > week decor > none.
// A day without an entry, or an entry naming an unknown decor, gives no decor at all:
// the challenge is shown as usual.
//
// The year (from 4 January 2027, then every year): one theme per ISO week (S01–S47),
// then four December weeks around the Advent (Lueurs de l’Avent, Guirlande d’étoiles,
// Neige de minuit, Veillée de Noël: the week of the 24th is the Veillée), « Joyeux Noël ! »
// on the 25th, « Dernières lueurs » until the 31st, « Bonne année ! » on the 1st of
// January and « Derniers flocons » until the first ISO Monday, where S01 starts again.
// Before that, the first winter (25 December 2026 – 3 January 2027) is written by hand.
import { validDay } from './seasonal-events.js';

const decor = (nameKey, motif, victory, from, to, accent, colors) =>
  Object.freeze({ nameKey, motif, victory, from, to, accent, colors: Object.freeze(colors) });

// `nameKey`: the decor name in the message catalogues (ui/locales/*/daily.js).
// `from`/`to`: the two stops of the banner, dark enough for the counters to stay readable
// (checked by daily-skins-tests.mjs). `accent`: banner edge and decor name. `colors`: the
// short victory animation.
export const DAILY_SKINS = Object.freeze({
  christmas: decor('daily.skinChristmas', 'hat', 'snow', '#33172c', '#662a3d', '#ffd9a0', ['#ffffff', '#ffd9a0', '#f2788a', '#dff1ff']),
  'new-year': decor('daily.skinNewYear', 'fireworks', 'fireworks', '#251b40', '#49306e', '#ffd370', ['#ffd370', '#fff3c4', '#ff9fc0', '#9fd8ff']),
  'last-snowflakes': decor('daily.skinLastSnowflakes', 'snowfall', 'snow', '#18263d', '#2b4162', '#cfe6ff', ['#ffffff', '#cfe6ff', '#9fc4ee']),
  'frosted-sky': decor('daily.skinFrostedSky', 'frost', 'snow', '#13273f', '#1f4266', '#9fd8ff', ['#ffffff', '#9fd8ff', '#d7f1ff']),
  'northern-lights': decor('daily.skinNorthernLights', 'aurora', 'aurora', '#10273a', '#1b525c', '#7df0c0', ['#7df0c0', '#b7ffe0', '#8fd6ff', '#ffffff']),
  'star-shower': decor('daily.skinStarShower', 'trails', 'stardust', '#111332', '#222862', '#d8dcff', ['#ffffff', '#d8dcff', '#b8c0ff']),
  'silver-moon': decor('daily.skinSilverMoon', 'crescent', 'stardust', '#111632', '#222d62', '#e6ecff', ['#ffffff', '#e6ecff', '#c4cff0']),
  'ice-crystals': decor('daily.skinIceCrystals', 'frost', 'snow', '#112932', '#225262', '#a8ecff', ['#ffffff', '#a8ecff', '#d7f6ff']),
  'fireside-night': decor('daily.skinFiresideNight', 'orb', 'stardust', '#321b11', '#623622', '#ffb36b', ['#ffb36b', '#ffd9a0', '#ff8a5c']),
  'pink-nebula': decor('daily.skinPinkNebula', 'orb', 'stardust', '#321127', '#62224d', '#ffaee0', ['#ffaee0', '#ffd6ef', '#d9a8ff']),
  'winter-comet': decor('daily.skinWinterComet', 'trails', 'stardust', '#111932', '#223262', '#9fc0ff', ['#9fc0ff', '#d8e6ff', '#ffffff']),
  'first-buds': decor('daily.skinFirstBuds', 'orb', 'stardust', '#113213', '#226228', '#b4f0a0', ['#b4f0a0', '#e4ffd6', '#ffe39a']),
  'equinox-mist': decor('daily.skinEquinoxMist', 'aurora', 'aurora', '#201132', '#402262', '#d3b8ff', ['#d3b8ff', '#ece0ff', '#b8c8ff']),
  'celestial-bloom': decor('daily.skinCelestialBloom', 'orb', 'stardust', '#321119', '#622232', '#ffb8b0', ['#ffb8b0', '#ffe0dc', '#ffd27a']),
  'moon-garden': decor('daily.skinMoonGarden', 'crescent', 'stardust', '#11321c', '#226238', '#c4f5a8', ['#c4f5a8', '#eaffdc', '#ffffff']),
  'dawn-dew': decor('daily.skinDawnDew', 'frost', 'stardust', '#321c11', '#623822', '#ffc9a0', ['#ffc9a0', '#ffe6d0', '#ffffff']),
  'starry-blossom': decor('daily.skinStarryBlossom', 'orb', 'stardust', '#321121', '#622242', '#ffb9d6', ['#ffb9d6', '#ffe0ee', '#ffffff']),
  'april-rain': decor('daily.skinAprilRain', 'frost', 'snow', '#112432', '#224862', '#a6dcff', ['#a6dcff', '#d6f0ff', '#ffffff']),
  'night-rainbow': decor('daily.skinNightRainbow', 'orb', 'stardust', '#1d1132', '#3a2262', '#d9b8ff', ['#d9b8ff', '#9fe0ff', '#ffd27a', '#ffb8d8']),
  'firefly-meadow': decor('daily.skinFireflyMeadow', 'aurora', 'aurora', '#1e3211', '#3d6222', '#d6f58a', ['#d6f58a', '#f0ffc8', '#b4f0a0']),
  'moonlit-lily': decor('daily.skinMoonlitLily', 'orb', 'stardust', '#163211', '#2d6222', '#f2f7c8', ['#f2f7c8', '#ffffff', '#c4f5a8']),
  'star-nest': decor('daily.skinStarNest', 'orb', 'stardust', '#322111', '#624222', '#ffd28a', ['#ffd28a', '#fff0cc', '#ffb36b']),
  'sea-of-clouds': decor('daily.skinSeaOfClouds', 'orb', 'stardust', '#111c32', '#223862', '#c8daff', ['#c8daff', '#eef3ff', '#ffffff']),
  'celestial-storm': decor('daily.skinCelestialStorm', 'aurora', 'aurora', '#1e1132', '#3d2262', '#c9b2ff', ['#c9b2ff', '#e6dcff', '#9fc0ff']),
  'midnight-sun': decor('daily.skinMidnightSun', 'trails', 'stardust', '#322011', '#624022', '#ffd27a', ['#ffd27a', '#fff0cc', '#ffb36b']),
  'azure-constellation': decor('daily.skinAzureConstellation', 'orb', 'stardust', '#112032', '#224062', '#9fe0ff', ['#9fe0ff', '#d6f3ff', '#ffffff']),
  'lunar-lagoon': decor('daily.skinLunarLagoon', 'crescent', 'stardust', '#113231', '#226260', '#8ff0dc', ['#8ff0dc', '#d0fff4', '#ffffff']),
  'summer-solstice': decor('daily.skinSummerSolstice', 'aurora', 'aurora', '#322211', '#624422', '#ffcf70', ['#ffcf70', '#fff0cc', '#ffb36b']),
  'coral-dusk': decor('daily.skinCoralDusk', 'orb', 'stardust', '#321511', '#622b22', '#ffb39a', ['#ffb39a', '#ffe0d4', '#ffd27a']),
  'milky-way': decor('daily.skinMilkyWay', 'frost', 'stardust', '#111132', '#222262', '#fff2cf', ['#fff2cf', '#ffffff', '#d8dcff']),
  'moon-over-sea': decor('daily.skinMoonOverSea', 'crescent', 'stardust', '#112432', '#224862', '#a7e4ff', ['#a7e4ff', '#d6f3ff', '#ffffff']),
  'comet-trail': decor('daily.skinCometTrail', 'trails', 'stardust', '#112932', '#225262', '#8ff0ff', ['#8ff0ff', '#d0faff', '#ffffff']),
  'lavender-sky': decor('daily.skinLavenderSky', 'aurora', 'aurora', '#211132', '#422262', '#dcc2ff', ['#dcc2ff', '#f0e6ff', '#ffffff']),
  'firefly-night': decor('daily.skinFireflyNight', 'orb', 'stardust', '#1c3211', '#386222', '#dcf57a', ['#dcf57a', '#ffe39a', '#f4ffd0']),
  'shooting-stars': decor('daily.skinShootingStars', 'trails', 'stardust', '#191132', '#322262', '#ffe39a', ['#ffe39a', '#fff6d8', '#ffffff']),
  'deep-blue': decor('daily.skinDeepBlue', 'orb', 'stardust', '#111732', '#222f62', '#a8c2ff', ['#a8c2ff', '#d8e4ff', '#8fe6ff']),
  'amber-sky': decor('daily.skinAmberSky', 'orb', 'stardust', '#32111e', '#62223d', '#ffcf8a', ['#ffcf8a', '#ffe8c4', '#ffb8d8']),
  'indigo-sunset': decor('daily.skinIndigoSunset', 'frost', 'stardust', '#191132', '#322262', '#ffb8d8', ['#ffb8d8', '#ffe0ee', '#d3b8ff']),
  'september-mist': decor('daily.skinSeptemberMist', 'orb', 'stardust', '#112032', '#224062', '#c6d6ec', ['#c6d6ec', '#e8eff8', '#ffffff']),
  'copper-moon': decor('daily.skinCopperMoon', 'crescent', 'stardust', '#321711', '#622f22', '#ffb98a', ['#ffb98a', '#ffe0c8', '#ffd27a']),
  'equinox-leaves': decor('daily.skinEquinoxLeaves', 'orb', 'stardust', '#321e11', '#623c22', '#ffc27a', ['#ffc27a', '#ffab90', '#ffe39a']),
  'high-wind': decor('daily.skinHighWind', 'aurora', 'aurora', '#113232', '#226262', '#b8f0e0', ['#b8f0e0', '#e0fff6', '#ffffff']),
  'golden-forest': decor('daily.skinGoldenForest', 'aurora', 'aurora', '#322b11', '#625522', '#f5d36a', ['#f5d36a', '#fff0b8', '#ffc27a']),
  'rust-sky': decor('daily.skinRustSky', 'trails', 'stardust', '#321411', '#622922', '#ffab90', ['#ffab90', '#ffd8c8', '#ffd27a']),
  'violet-nebula': decor('daily.skinVioletNebula', 'orb', 'stardust', '#261132', '#4b2262', '#d6b0ff', ['#d6b0ff', '#ecdcff', '#ffb0c8']),
  'halloween-moon': decor('daily.skinHalloweenMoon', 'bats', 'stardust', '#321611', '#622d22', '#ffb070', ['#ffb070', '#ffd8a8', '#d6b0ff']),
  'november-mist': decor('daily.skinNovemberMist', 'aurora', 'aurora', '#111f32', '#223e62', '#b6cce8', ['#b6cce8', '#e0eaf6', '#ffffff']),
  'ash-stars': decor('daily.skinAshStars', 'trails', 'stardust', '#111932', '#223262', '#d8dde6', ['#d8dde6', '#ffffff', '#b6c0cc']),
  'velvet-sky': decor('daily.skinVelvetSky', 'orb', 'stardust', '#32111b', '#622236', '#ffb0c8', ['#ffb0c8', '#ffdce8', '#ffd27a']),
  'first-frost': decor('daily.skinFirstFrost', 'frost', 'snow', '#112732', '#224d62', '#b4e6ff', ['#ffffff', '#b4e6ff', '#d7f1ff']),
  'advent-glow': decor('daily.skinAdventGlow', 'orb', 'stardust', '#321d11', '#623a22', '#ffd27a', ['#ffd27a', '#fff0cc', '#ffb36b']),
  'star-garland': decor('daily.skinStarGarland', 'orb', 'stardust', '#113226', '#22624b', '#e6f58a', ['#e6f58a', '#ffd27a', '#8ff0dc']),
  'midnight-snow': decor('daily.skinMidnightSnow', 'frost', 'snow', '#111532', '#222b62', '#d6e6ff', ['#ffffff', '#d6e6ff', '#b8c8ff']),
  'christmas-eve': decor('daily.skinChristmasEve', 'tree', 'snow', '#321711', '#622f22', '#ffd08a', ['#ffffff', '#ffd08a', '#b4f0a0']),
  'last-glimmers': decor('daily.skinLastGlimmers', 'trails', 'stardust', '#2c1132', '#582262', '#ffd88a', ['#ffd88a', '#fff0cc', '#d6b0ff']),
});

// Day editions written by hand, one civil day each (the first winter).
export const DAILY_SKIN_DAYS = Object.freeze([
  Object.freeze({ day: '2026-12-25', skin: 'christmas' }),
  Object.freeze({ day: '2027-01-01', skin: 'new-year' }),
]);

// Week decors written by hand: `monday` is the first of seven days.
export const DAILY_SKIN_WEEKS = Object.freeze([
  Object.freeze({ monday: '2026-12-28', skin: 'last-snowflakes' }),
]);

// The yearly calendar, from `from` on. `weeks[n - 1]` dresses ISO week n (S01–S47; a later
// week outside the December block keeps S47). `december` dresses the four weeks that end
// with the week of the 24th, `afterChristmas` the days of December after it, `newYear`
// the days of January before ISO week 1. `days` are the day editions (month-day).
export const DAILY_SKIN_YEAR = Object.freeze({
  from: '2027-01-04',
  weeks: Object.freeze([
    'frosted-sky', 'northern-lights', 'star-shower', 'silver-moon', 'ice-crystals',
    'fireside-night', 'pink-nebula', 'winter-comet', 'first-buds', 'equinox-mist',
    'celestial-bloom', 'moon-garden', 'dawn-dew', 'starry-blossom', 'april-rain',
    'night-rainbow', 'firefly-meadow', 'moonlit-lily', 'star-nest', 'sea-of-clouds',
    'celestial-storm', 'midnight-sun', 'azure-constellation', 'lunar-lagoon',
    'summer-solstice', 'coral-dusk', 'milky-way', 'moon-over-sea', 'comet-trail',
    'lavender-sky', 'firefly-night', 'shooting-stars', 'deep-blue', 'amber-sky',
    'indigo-sunset', 'september-mist', 'copper-moon', 'equinox-leaves', 'high-wind',
    'golden-forest', 'rust-sky', 'violet-nebula', 'halloween-moon', 'november-mist',
    'ash-stars', 'velvet-sky', 'first-frost',
  ]),
  december: Object.freeze(['advent-glow', 'star-garland', 'midnight-snow', 'christmas-eve']),
  afterChristmas: 'last-glimmers',
  newYear: 'last-snowflakes',
  days: Object.freeze({ '12-25': 'christmas', '01-01': 'new-year' }),
});

const DAY_MS = 864e5;
const shift = (day, days) => new Date(Date.parse(day + 'T12:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);

// The Monday that starts the week of a civil day.
export function mondayOf(day) {
  if (!validDay(day)) return null;
  return shift(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
}

const weekday = (day) => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
const between = (from, to) => Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / DAY_MS);
// ISO 8601 week number: the week that holds the year's first Thursday is week 1.
export function isoWeek(day) {
  if (!validDay(day)) return null;
  const thursday = shift(day, 3 - weekday(day));
  return Math.floor(between(thursday.slice(0, 4) + '-01-01', thursday) / 7) + 1;
}

// The day edition of the yearly calendar, or null.
function yearDay(day, year) {
  if (!year || day < year.from) return null;
  return Object.hasOwn(year.days, day.slice(5)) ? year.days[day.slice(5)] : null;
}
// The week decor of the yearly calendar, the day editions aside, or null.
function yearWeek(day, year) {
  if (!year || day < year.from) return null;
  const month = day.slice(5, 7);
  // The December block may start in the last days of November.
  if (month === '11' || month === '12') {
    const offset = between(mondayOf(day.slice(0, 4) + '-12-24'), mondayOf(day)) / 7;
    if (offset >= 1) return year.afterChristmas;
    const index = year.december.length - 1 + offset;
    if (index >= 0) return year.december[index];
  }
  if (month === '01' && day < mondayOf(day.slice(0, 4) + '-01-04')) return year.newYear;
  const weeks = year.weeks;
  return weeks[Math.min(isoWeek(day), weeks.length) - 1] ?? null;
}
// The days a week decor of the yearly calendar stays around `day`: the days of its week
// (Monday to Sunday) with the same decor, across a day edition but never starting on it.
function yearRun(day, id, year) {
  const monday = mondayOf(day);
  const edge = (step) => {
    let end = day;
    for (let at = shift(day, step); at >= monday && at <= shift(monday, 6); at = shift(at, step)) {
      if (yearDay(at, year)) continue;
      if (yearWeek(at, year) !== id) break;
      end = at;
    }
    return end;
  };
  return [edge(-1), edge(1)];
}

// The decor of an official day, or null. Never throws: a decor is never worth a challenge.
// Written days and weeks win over the yearly calendar (`year: null` turns it off).
export function dailySkin(
  day,
  { days = DAILY_SKIN_DAYS, weeks = DAILY_SKIN_WEEKS, skins = DAILY_SKINS, year = DAILY_SKIN_YEAR } = {},
) {
  try {
    if (!validDay(day)) return null;
    const monday = mondayOf(day);
    let entry = days.find((written) => written.day === day);
    let kind = 'day';
    let start = day;
    let end = day;
    if (!entry && yearDay(day, year)) entry = { skin: yearDay(day, year) };
    if (!entry) {
      kind = 'week';
      entry = weeks.find((written) => written.monday === monday);
      if (entry) end = shift((start = monday), 6);
      else if (yearWeek(day, year)) {
        entry = { skin: yearWeek(day, year) };
        [start, end] = yearRun(day, entry.skin, year);
      }
    }
    const skin = entry && Object.hasOwn(skins, entry.skin) ? skins[entry.skin] : null;
    if (!skin || typeof skin.nameKey !== 'string') return null;
    return {
      id: entry.skin,
      kind,
      start,
      end,
      nameKey: skin.nameKey,
      motif: skin.motif,
      victory: skin.victory,
      from: skin.from,
      to: skin.to,
      accent: skin.accent,
      colors: skin.colors,
    };
  } catch {
    return null;
  }
}

// « 25 décembre », « 4–10 janvier », « 28 déc. – 3 janv. »: the days a decor stays, in the
// player's language. Empty when the browser cannot format it (the decor keeps its name).
export function dailySkinPeriod(skin, locale = 'fr') {
  try {
    if (!skin || !validDay(skin.start) || !validDay(skin.end)) return '';
    const at = (day) => new Date(day + 'T12:00:00Z');
    if (skin.start === skin.end) {
      const text = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(at(skin.start));
      // French writes the first of the month « 1er ».
      return String(locale).startsWith('fr') ? text.replace(/^1 /, '1er ') : text;
    }
    if (skin.start.slice(0, 7) === skin.end.slice(0, 7))
      return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'long' }).formatRange(at(skin.start), at(skin.end));
    // Across two months (or two years): both ends, shortly, never a year.
    const short = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
    return short.format(at(skin.start)) + ' – ' + short.format(at(skin.end));
  } catch {
    return '';
  }
}
