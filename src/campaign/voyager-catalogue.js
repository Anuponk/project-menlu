// #1585 « Voyageur céleste »: the levels, titles and appearance items, as data. The server
// owns the decision (supabase/migrations/20270101100000_celestial_voyager_1585.sql holds the
// same rows; scripts/voyager-tests.mjs compares them). Ids are stable and never reused: a new
// level or item is one more row, and nothing already earned is recalculated.
// Contract: docs/CELESTIAL_VOYAGER_1585.md.

// XP of a level = 10 per quest its milestone needs: the least a first win ever gives, so a
// proven milestone is never held back. constellation_master 1 and 2 stay above astronomer 3.
const track = (id, metric, targets, xp = []) =>
  targets.map((target, i) => Object.freeze({ id: id + '-' + (i + 1), track: id, level: i + 1, metric, target, xp: xp[i] ?? 0 }));

export const GRADE_STEPS = Object.freeze([
  ...track('scout', 'quests', [0, 1, 2], [0, 10, 20]),
  ...track('guardian', 'quests', [3, 5, 7], [30, 50, 70]),
  ...track('watcher', 'constellations', [1, 3, 5], [100, 300, 500]),
  ...track('astronomer', 'adventures', [1, 2, 3], [1000, 2000, 3000]),
  ...track('constellation_master', 'masteredAdventures', [1, 3, 5], [3500, 4000, 5000]),
  ...track(
    'sky_master',
    'masteredChapters',
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    [8800, 18800, 28800, 38800, 48800, 58800, 68800, 78800, 88800, 98800],
  ),
]);
export const TITLE_STEPS = Object.freeze([
  ...track('first_light', 'quests', [1]),
  ...track('podium', 'podiums', [1, 5, 20, 50, 100]),
  ...track('champion', 'firstPlaces', [1, 3, 10, 25, 50]),
  ...track('duelist', 'duelWins', [1, 5, 20, 50, 100]),
  ...track('challenger', 'duelsLaunched', [1, 3, 10, 25, 50]),
  ...track('daily_watch', 'dailyStreak', [7, 14, 30, 60, 100]),
  ...track('star_master', 'masteredQuests', [10, 50, 100, 500, 1000]),
  ...track('explorer', 'constellations', [1, 5, 10, 25, 100]),
  ...track('ambassador', 'referrals', [1, 3, 10]),
]);
// `step` null: given from the start. Any other item opens with that level. `art`: an illustration
// in src/ui/avatars/, the others keep their drawing. The order inside a slot is the prestige used
// when several items open together. The eight first drawings left are shown only to those who own one.
const item = (slot, id, step = null, art = false) => Object.freeze({ id, slot, step, art });
export const ITEMS = Object.freeze([
  item('guardian', 'glow', null, true),
  item('guardian', 'sun_crown', 'scout-2', true),
  item('guardian', 'dawn', 'scout-3', true),
  item('guardian', 'horizon', 'first_light-1', true),
  item('guardian', 'fox', 'guardian-1', true),
  item('guardian', 'moon', 'guardian-2', true),
  item('guardian', 'ice', 'guardian-3', true),
  item('guardian', 'mushroom', 'explorer-1', true),
  item('guardian', 'cat', 'duelist-1', true),
  item('guardian', 'butterfly', 'challenger-1', true),
  item('guardian', 'forest', 'watcher-1', true),
  item('guardian', 'nautilus', 'watcher-2', true),
  item('guardian', 'abyss', 'watcher-3', true),
  item('guardian', 'snowflake', 'daily_watch-1', true),
  item('guardian', 'cloud', 'star_master-1', true),
  item('guardian', 'blossom', 'explorer-2', true),
  item('guardian', 'smith', 'duelist-2', true),
  item('guardian', 'wave', 'challenger-2', true),
  item('guardian', 'lunar_veil', 'podium-1', true),
  item('guardian', 'owl', 'astronomer-1', true),
  item('guardian', 'bear', 'astronomer-2', true),
  item('guardian', 'phoenix', 'astronomer-3', true),
  item('guardian', 'polar_fox', 'daily_watch-2', true),
  item('guardian', 'jellyfish', 'explorer-3', true),
  item('guardian', 'meteor_ranger', 'challenger-3', true),
  item('guardian', 'flame_weaver', 'duelist-3', true),
  item('guardian', 'fullmoon', 'podium-2', true),
  item('guardian', 'lunar_laurel', 'champion-1', true),
  item('guardian', 'dreamcatcher', 'star_master-2', true),
  item('guardian', 'snowstorm', 'daily_watch-3', true),
  item('guardian', 'volcano', 'duelist-4', true),
  item('guardian', 'nova', 'constellation_master-1', true),
  item('guardian', 'astrolabe_scholar', 'constellation_master-2', true),
  item('guardian', 'star_herald', 'constellation_master-3', true),
  item('guardian', 'dragon', 'sky_master-1', true),
  item('guardian', 'eclipse', 'sky_master-2', true),
  item('guardian', 'timekeeper', 'sky_master-3', true),
  item('guardian', 'portal', 'sky_master-4', true),
  item('guardian', 'supernova', 'sky_master-5', true),
  item('guardian', 'cosmic_galaxy', 'sky_master-6', true),
  item('frame', 'plain'),
  item('frame', 'podium', 'podium-1'),
  item('frame', 'champion', 'champion-1'),
  item('frame', 'legendary', 'constellation_master-1'),
  item('frame', 'sky', 'sky_master-1'),
  item('frame', 'copper', 'scout-2', true),
  item('frame', 'silver', 'scout-3', true),
  item('frame', 'celestial', 'guardian-1', true),
  item('frame', 'starry', 'guardian-3', true),
  item('frame', 'leaves', 'watcher-1', true),
  item('frame', 'shell', 'explorer-2', true),
  item('frame', 'rune', 'watcher-3', true),
  item('frame', 'flame', 'duelist-2', true),
  item('frame', 'crystal', 'astronomer-1', true),
  item('frame', 'moon_phase', 'daily_watch-2', true),
  item('frame', 'astrolabe', 'astronomer-3', true),
  item('frame', 'wings', 'podium-2', true),
  item('frame', 'crown', 'champion-1', true),
  item('frame', 'saturn', 'constellation_master-1', true),
  item('frame', 'cosmos', 'sky_master-1', true),
  item('halo', 'none'),
  item('halo', 'soft', 'watcher-1'),
  item('halo', 'comet', 'daily_watch-1'),
  item('halo', 'duel', 'duelist-3'),
  item('halo', 'beacon', 'ambassador-1'),
  item('halo', 'sunrise', 'guardian-2', true),
  item('halo', 'forest', 'explorer-1', true),
  item('halo', 'moonlight', 'watcher-2', true),
  item('halo', 'glow_snow', 'daily_watch-1', true),
  item('halo', 'aurora', 'watcher-3', true),
  item('halo', 'meteors', 'challenger-2', true),
  item('halo', 'twilight', 'astronomer-1', true),
  item('halo', 'saturn', 'star_master-1', true),
  item('halo', 'bioluminescence', 'astronomer-2', true),
  item('halo', 'lightning', 'duelist-3', true),
  item('halo', 'constellation', 'explorer-3', true),
  item('halo', 'nebula', 'star_master-2', true),
  item('halo', 'solar', 'constellation_master-1', true),
  item('halo', 'eclipse', 'champion-2', true),
  item('halo', 'galaxy', 'sky_master-1', true),
]);
export const SLOTS = Object.freeze(['guardian', 'frame', 'halo']);
export const DEFAULT_LOOK = Object.freeze({ guardian: 'glow', frame: 'plain', halo: 'none', title: null });

const unique = (steps) => [...new Set(steps.map((s) => s.track))];
export const GRADE_TRACKS = Object.freeze(unique(GRADE_STEPS));
export const TITLE_TRACKS = Object.freeze(unique(TITLE_STEPS));
const byId = new Map([...GRADE_STEPS, ...TITLE_STEPS].map((s) => [s.id, s]));
export const stepById = (id) => byId.get(id) ?? null;
export const stepsOf = (id) => [...byId.values()].filter((s) => s.track === id);
export const itemOf = (slot, id) => ITEMS.find((i) => i.slot === slot && i.id === id) ?? null;

// Roman numerals without a ceiling: a later chapter only adds a row.
export function roman(value) {
  let n = Number.isSafeInteger(value) && value > 0 && value < 4000 ? value : 0;
  let out = '';
  for (const [size, mark] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']])
    for (; n >= size; n -= size) out += mark;
  return out;
}

const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

// What the screens read: the server's facts, levels already earned, and the next ones. A level
// this version does not know (older client, newer server) is ignored, never downgraded.
export function voyagerModel(data) {
  if (data?.v !== 1 || data.active !== true) return null;
  const earned = new Map((data.steps ?? []).map((s) => [s.id, s.at ?? null]));
  const metrics = data.metrics ?? {};
  const xp = count(data.xp);
  const grade = GRADE_STEPS.findLast((s) => earned.has(s.id)) ?? GRADE_STEPS[0];
  const progress = (step) => ({
    step,
    have: Math.min(count(metrics[step.metric]), step.target),
    need: step.target,
    xp: Math.min(xp, step.xp),
    needXp: step.xp,
  });
  const nextStep = GRADE_STEPS[GRADE_STEPS.indexOf(grade) + 1] ?? null;
  // Invitations wait for the opening to all (#1590); a level already earned stays visible.
  const invites = data.invites === true;
  const titles = TITLE_TRACKS.filter((id) => id !== 'ambassador' || invites || earned.has('ambassador-1')).map((id) => {
    const steps = stepsOf(id);
    const current = steps.findLast((s) => earned.has(s.id)) ?? null;
    const next = steps.find((s) => s.level > (current?.level ?? 0)) ?? null;
    return { track: id, steps, current, next: next && progress(next) };
  });
  const open = (entry) => !entry.step || earned.has(entry.step);
  const look = { ...DEFAULT_LOOK };
  for (const slot of SLOTS) if (itemOf(slot, data.look?.[slot])) look[slot] = data.look[slot];
  if (TITLE_TRACKS.includes(data.look?.title)) look.title = data.look.title;
  return {
    xp,
    metrics,
    grade,
    next: nextStep && progress(nextStep),
    titles,
    earned,
    look,
    invites,
    career: data.career === true,
    streak: { current: count(data.streak?.current), best: count(metrics.dailyStreak) },
    items: ITEMS.map((entry) => ({ ...entry, unlocked: open(entry) })),
    nextItem: nextItem(grade, earned),
    fresh: (data.fresh ?? []).map(stepById).filter(Boolean),
  };
}
function nextItem(grade, earned) {
  for (const step of GRADE_STEPS.slice(GRADE_STEPS.indexOf(grade) + 1)) {
    const found = ITEMS.find((i) => i.art && i.step === step.id && !earned.has(step.id));
    if (found) return { ...found, unlockedBy: step };
  }
  return null;
}

// The frame and the halo the server put on by itself: the most prestigious won, on a starting
// guardian. Anything else was chosen by the player. Empty: nothing to say.
export function dressedLook(model) {
  const best = (slot) => model.items.filter((entry) => entry.slot === slot && entry.unlocked).at(-1);
  if (model.look.guardian !== ITEMS[0].id) return [];
  const worn = ['frame', 'halo'].map((slot) => model.items.find((entry) => entry.slot === slot && entry.id === model.look[slot])).filter((entry) => entry?.step);
  return worn.every((entry) => entry.id === best(entry.slot)?.id) ? worn : [];
}
// #1614: what deserves congratulations, said together: the highest new grade and the highest level of
// each new title. The first steps of a beginner (scout, first light) keep their line in the result.
const QUIET = ['scout', 'first_light'];
export function praised(ids) {
  const steps = [...new Set(ids)].map(stepById).filter((step) => step && !QUIET.includes(step.track));
  const grade = steps.filter((step) => GRADE_STEPS.includes(step)).sort((a, b) => GRADE_STEPS.indexOf(b) - GRADE_STEPS.indexOf(a))[0];
  const titles = TITLE_TRACKS.map((track) => steps.filter((step) => TITLE_STEPS.includes(step) && step.track === track).sort((a, b) => b.level - a.level)[0]);
  return [grade, ...titles].filter(Boolean);
}
// The level announced after a win: the highest new grade, else the first new title.
export function celebration(model) {
  if (!model?.fresh.length) return null;
  const step = model.fresh.filter((s) => GRADE_STEPS.includes(s)).sort((a, b) => GRADE_STEPS.indexOf(b) - GRADE_STEPS.indexOf(a))[0] ?? model.fresh.at(-1);
  return { step, grade: GRADE_STEPS.includes(step), items: ITEMS.filter((i) => i.art && model.fresh.some((s) => s.id === i.step)) };
}
