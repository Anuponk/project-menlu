// Chapter II staged quests (#1175, Jalon 3): the 1,000 grids with their final identity,
// attached to the staged adventures and constellations. Staging only: the game does not
// import this module, so no player downloads these grids and the published registry
// (canonical-quests.js), the catalogue revisions and every save stay untouched.
import grids from '../../content/generated/chapter-ii-grids.json' with { type: 'json' };
import { CHAPTER_II_STAGING_CONSTELLATIONS, CHAPTER_II_STAGING_PACKS } from './chapter-ii-staging.js';
import { qualifyDifficulty } from './difficulty.js';

const constellations = new Map(CHAPTER_II_STAGING_CONSTELLATIONS.map((c) => [c.id, c]));
const packs = new Map(CHAPTER_II_STAGING_PACKS.map((pack) => [pack.id, pack]));
const positions = new Map();
const ids = new Set();

if (
  grids.schema !== 'lumen-chapter-ii-grids-v1' ||
  grids.status !== 'staged-only' ||
  grids.questCount !== grids.quests.length
)
  throw Error('chapter-ii-grids.json');

export const CHAPTER_II_STAGING_QUESTS = Object.freeze(
  grids.quests.map((quest, index) => {
    const constellation = constellations.get(quest.constellationId);
    const pack = packs.get(quest.packId);
    if (!pack || constellation?.packId !== quest.packId || ids.has(quest.id))
      throw Error('chapter-ii-grids.json: ' + quest.id);
    if (!quest.audit?.ok || quest.audit.solutions !== 1 || !quest.logical?.solved)
      throw Error('chapter-ii-grids.json: ' + quest.id);
    ids.add(quest.id);
    const position = (positions.get(quest.constellationId) ?? 0) + 1;
    positions.set(quest.constellationId, position);
    return Object.freeze({
      id: quest.id,
      // Order inside the chapter; the published ordinal is given at publication.
      stagingOrdinal: index + 1,
      legacyIndex: null,
      packId: quest.packId,
      constellationId: quest.constellationId,
      position,
      size: quest.size,
      reg: quest.reg,
      sol: quest.sol,
      audit: quest.audit,
      logical: quest.logical,
      // The chapter's own scale: Difficile, Expert, Maître.
      difficulty: qualifyDifficulty(quest),
      family: quest.family,
    });
  }),
);

for (const constellation of CHAPTER_II_STAGING_CONSTELLATIONS)
  if (positions.get(constellation.id) !== constellation.questCount)
    throw Error('chapter-ii-grids.json: ' + constellation.id);

export const chapterIIStagingQuestsOf = (constellationId) =>
  CHAPTER_II_STAGING_QUESTS.filter((quest) => quest.constellationId === constellationId);
