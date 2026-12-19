// #1353 · Cosmetic layer of the Défi du jour: one decor a week (Monday to Sunday) and a
// few day editions. Presentation only: no grid, timer, eligibility, ranking, reminder,
// link, campaign or push title is derived from this catalogue, and it shares nothing with
// the seasonal events (seasonal-events.js) but the validation of a civil day.
//
// The day is always the official day of the challenge (Europe/Paris, given by the
// server), never the clock of the device. Priority: day edition > week decor > none.
// A day without an entry, or an entry naming an unknown decor, gives no decor at all:
// the challenge is shown as usual.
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
});

// Day editions, one civil day each.
export const DAILY_SKIN_DAYS = Object.freeze([
  Object.freeze({ day: '2026-12-25', skin: 'christmas' }),
  Object.freeze({ day: '2027-01-01', skin: 'new-year' }),
  Object.freeze({ day: '2027-12-25', skin: 'christmas' }),
]);

// Week decors: `monday` is the first of seven days. A week without an entry has no decor.
export const DAILY_SKIN_WEEKS = Object.freeze([
  Object.freeze({ monday: '2026-12-28', skin: 'last-snowflakes' }),
  Object.freeze({ monday: '2027-01-04', skin: 'frosted-sky' }),
  Object.freeze({ monday: '2027-01-11', skin: 'northern-lights' }),
]);

const DAY_MS = 864e5;
const shift = (day, days) => new Date(Date.parse(day + 'T12:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);

// The Monday that starts the week of a civil day.
export function mondayOf(day) {
  if (!validDay(day)) return null;
  return shift(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
}

// The decor of an official day, or null. Never throws: a decor is never worth a challenge.
export function dailySkin(day, { days = DAILY_SKIN_DAYS, weeks = DAILY_SKIN_WEEKS, skins = DAILY_SKINS } = {}) {
  try {
    if (!validDay(day)) return null;
    const edition = days.find((entry) => entry.day === day);
    const monday = mondayOf(day);
    const week = edition ? null : weeks.find((entry) => entry.monday === monday);
    const entry = edition ?? week;
    const skin = entry && Object.hasOwn(skins, entry.skin) ? skins[entry.skin] : null;
    if (!skin || typeof skin.nameKey !== 'string') return null;
    return {
      id: entry.skin,
      kind: edition ? 'day' : 'week',
      start: edition ? day : monday,
      end: edition ? day : shift(monday, 6),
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
