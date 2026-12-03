// Chapter II staging adapter (#1175, Jalon 1). Explicit preview only: the published
// registries (CONTENT_SKIES, CONTENT_PACKS, CONTENT_CONSTELLATIONS), the catalogue
// revisions and every save stay untouched until the chapter is published.
import staging from '../../content/catalogue/chapter-ii-staging.json' with { type: 'json' };
import { CONTENT_PACKS, CONTENT_SKIES } from './content.js';
import { IMAGINARY_SKY_ID } from './chapters.js';

if (
  staging.schema !== 'lumen-chapter-staging-v1' ||
  staging.status !== 'staging-only' ||
  staging.sky.id !== IMAGINARY_SKY_ID ||
  CONTENT_SKIES.some((sky) => sky.id === staging.sky.id) ||
  staging.adventures.some(
    (pack) => pack.skyId !== staging.sky.id || CONTENT_PACKS.some((p) => p.id === pack.id),
  )
)
  throw Error('Invalid Chapter II staging manifest');

export const CHAPTER_II_STAGING_SKY = Object.freeze({ ...staging.sky });
export const CHAPTER_II_STAGING_PACKS = Object.freeze(
  staging.adventures.map((pack) =>
    Object.freeze({
      id: pack.id,
      skyId: pack.skyId,
      kind: pack.kind,
      access: pack.access,
      order: pack.order,
      displayName: pack.displayName,
      shortDescription: pack.shortDescription,
      questCount: pack.constellations.length * pack.questsPerConstellation,
      questIndices: Object.freeze([]),
      constellationIds: Object.freeze(pack.constellations.map((c) => c.id)),
      canonicalOnly: true,
    }),
  ),
);
export const CHAPTER_II_STAGING_CONSTELLATIONS = Object.freeze(
  staging.adventures.flatMap((pack) =>
    pack.constellations.map((c, index) =>
      Object.freeze({
        id: c.id,
        label: c.name,
        skyId: pack.skyId,
        packId: pack.id,
        legacyIndex: null,
        questStart: null,
        questCount: pack.questsPerConstellation,
        questIndices: Object.freeze([]),
        canonicalOnly: true,
        displayOrder: index,
      }),
    ),
  ),
);

// The given map model followed by Chapter II, for a preview. The adventures are shown
// as browsable (never purchasable, never playable: they have no quest), so the preview
// reaches neither the shop nor a grid. A model that already holds the sky is returned as is.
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
