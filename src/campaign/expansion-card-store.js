// Cards of chapters III to X (name, legend, « did you know? »), fetched one chapter at a
// time when a player opens one (#1266). The eight files weigh about 1 MB per language:
// none is part of the start-up graph, and a chapter that is not published is never
// requested. Chapter II, the Imaginary Sky, has the same cards (#1500), always published.
// Unlike the drawings, a card is only read on a tap, so reading is a promise.
import { publishedExpansionChapters } from './catalogue-origin.js';
import cardLanguages from '../../content/catalogue/expansion/cards-languages.json' with { type: 'json' };

const CONSTELLATION = /^expansion-c(\d\d)-p\d\d-k\d\d$/;
const IMAGINARY = /^imaginary-a1\d-c(?:0\d|10)$/;
const IMAGINARY_CHAPTER = 2;
const IMAGINARY_LANGUAGES = ['fr', 'en', 'es'];

function chapterOfId(id) {
  const text = String(id ?? '');
  if (IMAGINARY.test(text)) return IMAGINARY_CHAPTER;
  const match = CONSTELLATION.exec(text);
  return match ? Number(match[1]) : null;
}
const CARDS_PER_CHAPTER = 100;
const TEXT_FIELDS = ['name', 'latin', 'star', 'region', 'summary', 'legend', 'trivia', 'anecdote'];
const KINDS = new Set(['fiction', 'fact']);

// The chapters whose cards are written in each language (French: all of them), as the
// catalogue build lists them. A player whose language does not have a chapter yet reads
// its French cards, announced as French to assistive technology.
export const EXPANSION_CARD_LANGUAGES = Object.freeze(
  Object.fromEntries(
    Object.entries(cardLanguages.languages).map(([language, chapters]) => [
      language,
      Object.freeze([...chapters]),
    ]),
  ),
);

const two = (number) => String(number).padStart(2, '0');

const cardFile = (chapter, language) =>
  (chapter === IMAGINARY_CHAPTER
    ? import(`../../content/catalogue/chapter-ii-cards.${language}.json`, {
        with: { type: 'json' },
      })
    : import(`../../content/catalogue/expansion/chapter-${two(chapter)}-cards.${language}.json`, {
        with: { type: 'json' },
      })
  ).then((module) => module.default);

// The hundred cards of one chapter by constellation, or an error: never part of a file.
export function expansionCardIndex(file, chapter, language) {
  if (file?.schema !== 'lumen-expansion-cards-v1') throw Error('expansion-cards-schema');
  if (file.chapter !== chapter || file.language !== language)
    throw Error('expansion-cards-mismatch');
  if (!Array.isArray(file.cards) || file.cards.length !== CARDS_PER_CHAPTER)
    throw Error('expansion-cards-count');
  const cards = new Map();
  for (const card of file.cards) {
    if (chapterOfId(card?.id) !== chapter || cards.has(card.id))
      throw Error('expansion-cards-id');
    for (const field of TEXT_FIELDS)
      if (typeof card[field] !== 'string' || !card[field].trim())
        throw Error('expansion-cards-text');
    if (!KINDS.has(card.triviaType) || !KINDS.has(card.anecdoteType))
      throw Error('expansion-cards-kind');
    const sources = Array.isArray(card.sources) ? card.sources : null;
    if (!sources || sources.some((source) => typeof source?.title !== 'string' || !source.title))
      throw Error('expansion-cards-sources');
    // What is presented as a fact names where it comes from.
    if (card.triviaType === 'fact' && sources.length === 0) throw Error('expansion-cards-unsourced');
    cards.set(
      card.id,
      Object.freeze({
        id: card.id,
        latin: card.latin,
        star: card.star,
        region: card.region,
        summary: card.summary,
        legend: card.legend,
        trivia: card.trivia,
        triviaType: card.triviaType,
        anecdote: card.anecdote,
        anecdoteType: card.anecdoteType,
        sources: Object.freeze(sources.map((source) => source.title)),
        language,
      }),
    );
  }
  return cards;
}

export function createExpansionCardStore({
  chapters = [IMAGINARY_CHAPTER, ...publishedExpansionChapters],
  languages = EXPANSION_CARD_LANGUAGES,
  load = cardFile,
} = {}) {
  const published = new Set(chapters);
  const ready = new Map();
  const pending = new Map();

  function chapterOf(id) {
    const chapter = chapterOfId(id);
    return chapter !== null && published.has(chapter) ? chapter : null;
  }

  // The language a player of `language` reads the cards of this chapter in.
  const written = (language, chapter) => {
    const known =
      chapter === IMAGINARY_CHAPTER
        ? IMAGINARY_LANGUAGES.includes(language)
        : Object.hasOwn(languages, language) && languages[language].includes(chapter);
    return known ? language : 'fr';
  };

  // A failure (offline, first visit) is not remembered: the next tap tries again.
  function ensure(chapter, language) {
    const key = chapter + ':' + language;
    if (ready.has(key)) return Promise.resolve(ready.get(key));
    if (!pending.has(key))
      pending.set(
        key,
        Promise.resolve()
          .then(() => load(chapter, language))
          .then((file) => expansionCardIndex(file, chapter, language))
          .then(
            (cards) => {
              ready.set(key, cards);
              pending.delete(key);
              return cards;
            },
            () => {
              pending.delete(key);
              return null;
            },
          ),
      );
    return pending.get(key);
  }

  return Object.freeze({
    // True when this constellation has a card a player may open.
    has: (id) => chapterOf(id) !== null,
    written,
    // The card, or null when it cannot be read now.
    async card(id, language) {
      const chapter = chapterOf(id);
      if (chapter === null) return null;
      const cards = await ensure(chapter, written(language, chapter));
      return cards?.get(id) ?? null;
    },
  });
}

export const expansionCards = createExpansionCardStore();
