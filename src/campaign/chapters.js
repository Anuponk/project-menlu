// Chapters (#1175, Jalon 1). A chapter is the product name of one sky of the content
// model (#66): no parallel catalogue. Ids are stable and independent of the labels,
// which live in the locale files. Nothing here grants access, progress or rewards.
import { BASE_SKY_ID, CONTENT_PACKS, EXPANSION_CONTENT } from './content.js';
import { questCompleted } from './catalogue-access.js';

export const IMAGINARY_SKY_ID = 'imaginary-sky';

export const CHAPTERS = Object.freeze([
  Object.freeze({
    id: 'chapter-01',
    number: 1,
    skyId: BASE_SKY_ID,
    titleKey: 'chapter.realSky',
    shortKey: 'chapter.realSkyShort',
    // The drawing of a real constellation is always shown.
    veiledUntilFirstWin: false,
  }),
  Object.freeze({
    id: 'chapter-02',
    number: 2,
    skyId: IMAGINARY_SKY_ID,
    titleKey: 'chapter.imaginarySky',
    shortKey: 'chapter.imaginarySkyShort',
    // An imaginary drawing stays hidden until one quest of its constellation is won.
    veiledUntilFirstWin: true,
  }),
  // #1266: chapters III to X, once published (none while the publication is empty).
  // They carry their own title instead of a key of the locale files; the last one is
  // marked `finale`.
  ...EXPANSION_CONTENT.chapters,
]);

export const chapterById = (id) => CHAPTERS.find((chapter) => chapter.id === id) ?? null;
export const chapterOfSky = (skyId) => CHAPTERS.find((chapter) => chapter.skyId === skyId) ?? null;

// Chapters that have at least one adventure in this map model, in play order.
export function modelChapters(model, chapters = CHAPTERS) {
  return chapters.map((chapter) => {
    const sky = (model?.skies ?? []).find((item) => item.id === chapter.skyId);
    return sky?.packs?.length ? { chapter, sky, packs: sky.packs } : null;
  }).filter(Boolean);
}

// The divider is tied to the published catalogue, even while the next chapter
// is absent from the player's filtered map.
const lastRealPackId = CONTENT_PACKS.findLast((pack) => pack.skyId === BASE_SKY_ID)?.id;
const firstImaginaryPackId = CONTENT_PACKS.find((pack) => pack.skyId === IMAGINARY_SKY_ID)?.id;

export function chapterBoundary(model) {
  const packs = (model?.skies ?? []).flatMap((sky) => sky.packs ?? []);
  const before = packs.find((pack) => pack.id === lastRealPackId);
  if (!before) return null;
  return { before, after: packs.find((pack) => pack.id === firstImaginaryPackId) };
}

// The chapter an adventure belongs to, however many chapters the map holds: the page
// line of Mon ciel always says it (« Chapitre I · Aventure 1 / 9 »).
export function chapterOfPack(model, pack) {
  return (
    modelChapters(model).find((item) => item.packs.some((entry) => entry.id === pack?.id))
      ?.chapter ?? null
  );
}

// The full title line (chapter and sky) appears only once the map holds more than one.
export function chapterHeading(model, pack) {
  const present = modelChapters(model);
  if (present.length < 2) return null;
  return present.find((item) => item.packs.some((entry) => entry.id === pack?.id))?.chapter ?? null;
}

export function constellationTraceHidden(entry, completedQuests) {
  return !!chapterOfSky(entry?.skyId)?.veiledUntilFirstWin && !(completedQuests > 0);
}

// Quests solved, never badges: a chapter is finished when none of its quests is left.
export function chapterScope(progress, packs, quests) {
  const ids = new Set((packs ?? []).map((pack) => pack.id));
  const members = (quests ?? []).filter((quest) => ids.has(quest.packId));
  const completed = members.filter((quest) => questCompleted(quest, progress)).length;
  return {
    total: members.length,
    completed,
    complete: members.length > 0 && completed === members.length,
  };
}

// Owner rule (4 December 2026): a chapter appears only once the chapter before it is
// finished, all its quests solved, whatever the badges. Until then its adventures are
// not in the map at all: no page in Mon ciel, no lock, no offer. The first chapter is
// always there. Returns the same model when nothing has to be hidden.
export function earnedChaptersMap(model, progress, quests) {
  const present = modelChapters(model);
  if (present.length < 2) return model;
  const hidden = new Set();
  let open = true;
  present.forEach((item, index) => {
    if (index) {
      const before = present[index - 1];
      open =
        open &&
        item.chapter.number === before.chapter.number + 1 &&
        chapterScope(progress, before.packs, quests).complete;
    }
    if (!open) hidden.add(item.sky.id);
  });
  if (!hidden.size) return model;
  return { ...model, skies: model.skies.filter((sky) => !hidden.has(sky.id)) };
}

// The transition to announce, or null: a finished chapter directly followed, in this
// model, by a chapter that has an adventure. `seen` answers for a chapter id.
// `force` is for a preview: it skips the completion and « seen » checks only.
// `chapterId` asks for one finished chapter only (a replay chosen in Mon ciel).
// A chapter marked `finale` closes the game: once finished it is due with no next
// chapter and no adventure to explore (#1265).
export function chapterTransitionDue({
  model,
  progress,
  quests,
  seen = () => false,
  force = false,
  chapterId = null,
  chapters = CHAPTERS,
}) {
  const present = modelChapters(model, chapters);
  for (let index = 0; index < present.length; index++) {
    const finished = present[index];
    const next = present[index + 1] ?? null;
    const finale = !next && !!finished.chapter.finale;
    if (!finale && next?.chapter.number !== finished.chapter.number + 1) continue;
    if (chapterId && finished.chapter.id !== chapterId) continue;
    if (!force && seen(finished.chapter.id)) continue;
    if (!force && !chapterScope(progress, finished.packs, quests).complete) continue;
    return {
      finished: finished.chapter,
      next: finale ? null : next.chapter,
      pack: finale ? null : next.packs[0],
      finale,
      // The adventures of the finished chapter, in play order (one wave each).
      packs: finished.packs,
      constellations: finished.packs.reduce(
        (sum, pack) => sum + (pack.constellations?.length ?? 0),
        0,
      ),
    };
  }
  return null;
}

// One device-local mark per chapter and account. It is not a save: losing it shows
// the announcement once more, it never changes progress.
export const chapterSeenKey = (chapterId, owner) =>
  'lumenChapterTransitionSeen:' + chapterId + ':' + (owner || 'guest');
