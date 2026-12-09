// Chapters III to X in the content model (#1266). The game reads one publication file:
// with no chapter in it, nothing below exists for any player. Pure: it turns a
// publication into the skies, adventures, constellations and chapters the content
// model already knows how to show; it grants no access and no reward.
import {
  EXPANSION_SHAPE,
  expansionConstellationId,
  expansionPackId,
} from './expansion-quests.js';
import { expansionCelebrationIndex } from './expansion-celebrations.js';

export const EXPANSION_PUBLICATION_SCHEMA = 'lumen-expansion-publication-v1';
export const EXPANSION_ACCESS = 'premium';
const LANGUAGES = Object.freeze(['en', 'es']);
const two = (number) => String(number).padStart(2, '0');
export const expansionChapterId = (number) => 'chapter-' + two(number);
export const expansionSkyId = (number) => 'expansion-sky-' + two(number);
// Adventures are numbered through the whole game: 1 to 9, 10 to 19, then 20 to 99.
export const expansionAdventureNumber = (chapter, position) => (chapter - 1) * 10 + position - 1;

const text = (value) => typeof value === 'string' && value.trim().length > 0;
// Errors are codes, never sentences (the i18n audit keeps sentences in the locale files).
const need = (condition, code) => {
  if (!condition) throw Error('expansion-publication-' + code);
};

const ROMAN = Object.freeze({ 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII', 9: 'IX', 10: 'X' });
const fill = (template, values) =>
  String(template).replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

// The messages of the published chapters for one language, under the keys the screens
// already ask for: chapter titles (from the three templates of the locale files),
// adventure names and constellation names. Nothing published: no message.
export function expansionMessages(content, language, templates) {
  const messages = {};
  for (const chapter of content.chapters) {
    const title = content.name(chapter.id, language) ?? chapter.title,
      number = ROMAN[chapter.number];
    messages[chapter.titleKey] = fill(templates['chapter.titled'], { number, title });
    messages[chapter.shortKey] = fill(templates['chapter.numbered'], { number });
    messages[chapter.titleKey + 'Finished'] = fill(templates['chapter.titledFinished'], {
      number,
      title,
    });
  }
  for (const pack of content.packs)
    messages['adventure.' + pack.id] = content.name(pack.id, language) ?? pack.displayName;
  for (const entry of content.constellations)
    messages['constellation.' + entry.id + '.name'] =
      content.name(entry.id, language) ?? entry.label;
  return messages;
}

// What the publication keeps of one staged chapter: its catalogue, its English and
// Spanish names and its celebrations. Cards and drawings stay in their own files.
export function buildExpansionPublication({ revision, chapters }) {
  return {
    schema: EXPANSION_PUBLICATION_SCHEMA,
    revision,
    chapters: chapters.map(({ catalogue, names, celebrations }) => ({
      number: catalogue.number,
      title: catalogue.title,
      eyebrow: catalogue.eyebrow,
      intro: catalogue.intro,
      colors: catalogue.colors,
      sky: catalogue.sky,
      adventures: catalogue.adventures.map((adventure) => ({
        id: adventure.id,
        position: adventure.position,
        displayName: adventure.displayName,
        shortDescription: adventure.shortDescription,
        colors: adventure.colors,
        constellations: adventure.constellations.map(({ id, name }) => ({ id, name })),
      })),
      names: Object.fromEntries(
        LANGUAGES.map((language) => [
          language,
          {
            title: names[language].title,
            adventures: names[language].adventures,
            constellations: names[language].constellations,
          },
        ]),
      ),
      celebrations: {
        schema: celebrations.schema,
        chapter: celebrations.chapter,
        language: celebrations.language,
        chapterEnd: celebrations.chapterEnd,
        adventures: celebrations.adventures,
        constellations: celebrations.constellations,
      },
    })),
  };
}

// The content of a publication, checked once. An empty publication gives empty lists.
// Chapters must follow each other from III, whole (ten adventures of ten
// constellations), under the final identities, with a name in every language.
export function expansionContent(publication) {
  need(
    publication?.schema === EXPANSION_PUBLICATION_SCHEMA && Array.isArray(publication.chapters),
    'file',
  );
  const published = publication.chapters;
  need(
    published.length === 0 || Number.isSafeInteger(publication.revision),
    'revision',
  );
  const chapters = [],
    skies = [],
    packs = [],
    constellations = [],
    names = { en: new Map(), es: new Map() },
    celebrations = new Map();
  published.forEach((entry, at) => {
    const number = entry.number;
    need(number === EXPANSION_SHAPE.chapters[at], 'order');
    const id = expansionChapterId(number),
      skyId = expansionSkyId(number);
    need(text(entry.title) && entry.sky?.id === skyId, 'chapter:' + number);
    need(
      entry.adventures?.length === EXPANSION_SHAPE.adventures,
      'adventures:' + number,
    );
    for (const language of LANGUAGES) {
      need(text(entry.names?.[language]?.title), language + ':' + id);
      names[language].set(id, entry.names[language].title);
    }
    chapters.push(
      Object.freeze({
        id,
        number,
        skyId,
        title: entry.title,
        // Keys of the messages built by expansionMessages (same use as chapters I and II).
        titleKey: 'chapter.' + id,
        shortKey: 'chapter.' + id + 'Short',
        // A drawing of these chapters appears step by step, from the first victory.
        veiledUntilFirstWin: true,
        expansion: true,
        ...(number === EXPANSION_SHAPE.chapters.at(-1) ? { finale: true } : {}),
      }),
    );
    skies.push(
      Object.freeze({ id: skyId, kind: 'imaginary', label: entry.title, order: number - 1 }),
    );
    entry.adventures.forEach((adventure, index) => {
      const position = index + 1,
        packId = expansionPackId(number, position);
      need(
        adventure.id === packId && adventure.position === position && text(adventure.displayName),
        'adventure:' + adventure.id,
      );
      need(
        adventure.constellations?.length === EXPANSION_SHAPE.constellations,
        'constellations:' + packId,
      );
      const ids = adventure.constellations.map((constellation, k) => {
        const constellationId = expansionConstellationId(number, position, k + 1);
        need(
          constellation.id === constellationId && text(constellation.name),
          'constellation:' + constellation.id,
        );
        constellations.push(
          Object.freeze({
            id: constellationId,
            label: constellation.name,
            skyId,
            packId,
            legacyIndex: null,
            questStart: null,
            questCount: EXPANSION_SHAPE.quests,
            questIndices: Object.freeze([]),
            canonicalOnly: true,
            // Drawn step by step from its own file: it has no historical star shape.
            expansion: true,
            displayOrder: k,
          }),
        );
        for (const language of LANGUAGES) {
          const name = entry.names[language].constellations?.[constellationId];
          need(text(name), language + ':' + constellationId);
          names[language].set(constellationId, name);
        }
        return constellationId;
      });
      for (const language of LANGUAGES) {
        const name = entry.names[language].adventures?.[packId];
        need(text(name), language + ':' + packId);
        names[language].set(packId, name);
      }
      packs.push(
        Object.freeze({
          id: packId,
          skyId,
          kind: 'addon',
          access: EXPANSION_ACCESS,
          order: expansionAdventureNumber(number, position) - 1,
          displayName: adventure.displayName,
          shortDescription: adventure.shortDescription ?? '',
          questCount: EXPANSION_SHAPE.constellations * EXPANSION_SHAPE.quests,
          questIndices: Object.freeze([]),
          constellationIds: Object.freeze(ids),
          canonicalOnly: true,
        }),
      );
    });
    const celebration = expansionCelebrationIndex(entry.celebrations);
    need(
      celebration.chapter === number &&
        celebration.adventures === EXPANSION_SHAPE.adventures &&
        celebration.constellations === EXPANSION_SHAPE.adventures * EXPANSION_SHAPE.constellations,
      'celebrations:' + id,
    );
    celebrations.set(id, celebration);
  });
  return Object.freeze({
    revision: published.length ? publication.revision : null,
    numbers: Object.freeze(chapters.map((chapter) => chapter.number)),
    chapters: Object.freeze(chapters),
    skies: Object.freeze(skies),
    packs: Object.freeze(packs),
    constellations: Object.freeze(constellations),
    // The name of a chapter, an adventure or a constellation in English or Spanish;
    // null in French (the content model holds the French names) or when unknown.
    name: (id, language) => names[language]?.get(id) ?? null,
    celebration: (chapterId) => celebrations.get(chapterId) ?? null,
  });
}
