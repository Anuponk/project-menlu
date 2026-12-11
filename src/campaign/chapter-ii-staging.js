// Chapter II in the map, for the admin preview (#1175). The chapter is published in
// the content registry (content.js); a player's map holds it only once Chapter I is
// finished (earnedChaptersMap). The preview shows it whatever the progress and the
// rights, browsable only: it reaches neither the shop nor a grid, and writes nothing.
import chapterII from '../../content/catalogue/chapter-ii-staging.json' with { type: 'json' };
import { CONTENT_CONSTELLATIONS, CONTENT_PACKS, CONTENT_SKIES, IMAGINARY_SKY_ID } from './content.js';

export const CHAPTER_II_STAGING_SKY = CONTENT_SKIES.find((sky) => sky.id === IMAGINARY_SKY_ID);
export const CHAPTER_II_STAGING_PACKS = Object.freeze(
  CONTENT_PACKS.filter((pack) => pack.skyId === IMAGINARY_SKY_ID),
);
export const CHAPTER_II_STAGING_CONSTELLATIONS = Object.freeze(
  CONTENT_CONSTELLATIONS.filter((c) => c.skyId === IMAGINARY_SKY_ID),
);
if (
  !CHAPTER_II_STAGING_SKY ||
  CHAPTER_II_STAGING_PACKS.length !== chapterII.adventures.length ||
  CHAPTER_II_STAGING_CONSTELLATIONS.length !==
    chapterII.adventures.reduce((sum, pack) => sum + pack.constellations.length, 0)
)
  throw Error('chapter-ii-staging.json');

// The given map model followed by Chapter II, for a preview. A model that already holds
// the sky (a player who earned the chapter) is returned as is.
export function chapterIIPreviewMap(model) {
  if (!model?.skies || model.skies.some((sky) => sky.id === CHAPTER_II_STAGING_SKY.id))
    return model;
  const packs = CHAPTER_II_STAGING_PACKS.map((pack) => ({
    ...pack,
    accessible: true,
    accessStatus: 'ready',
    preview: true,
    constellations: CHAPTER_II_STAGING_CONSTELLATIONS.filter((c) => c.packId === pack.id).map(
      (c) => ({ ...c, accessible: true }),
    ),
  }));
  return {
    ...model,
    skies: [
      ...model.skies,
      { ...CHAPTER_II_STAGING_SKY, packs, constellations: packs.flatMap((p) => p.constellations) },
    ],
  };
}
