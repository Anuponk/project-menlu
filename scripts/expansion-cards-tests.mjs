// Cards of chapters III to X (#1266): one chapter fetched on the first card opened, only
// when it is published, whole or not at all, and what is presented as a fact is sourced.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EXPANSION_CARD_LANGUAGES,
  createExpansionCardStore,
  expansionCardIndex,
  expansionCards,
} from '../src/campaign/expansion-card-store.js';

const CHAPTERS = [3, 4, 5, 6, 7, 8, 9, 10];
const two = (number) => String(number).padStart(2, '0');
const fileUrl = (chapter, language) =>
  new URL(
    '../content/catalogue/expansion/chapter-' + two(chapter) + '-cards.' + language + '.json',
    import.meta.url,
  );
const chapterFile = (chapter, language = 'fr') =>
  JSON.parse(fs.readFileSync(fileUrl(chapter, language), 'utf8'));
const FIRST = 'expansion-c03-p01-k01';

test('every chapter announced in a language holds its 100 whole cards in it', () => {
  assert.deepEqual(EXPANSION_CARD_LANGUAGES.fr, CHAPTERS, 'every card exists in French');
  assert.deepEqual(Object.keys(EXPANSION_CARD_LANGUAGES), ['fr', 'en', 'es']);
  const french = new Map();
  for (const [language, chapters] of Object.entries(EXPANSION_CARD_LANGUAGES)) {
    let facts = 0;
    for (const chapter of CHAPTERS) {
      // Announced exactly when the file is there: no chapter half translated.
      assert.equal(fs.existsSync(fileUrl(chapter, language)), chapters.includes(chapter));
      if (!chapters.includes(chapter)) continue;
      const cards = expansionCardIndex(chapterFile(chapter, language), chapter, language);
      assert.equal(cards.size, 100);
      for (const card of cards.values()) {
        assert.equal(card.language, language);
        if (card.triviaType === 'fact') {
          facts++;
          assert.ok(card.sources.length > 0, card.id + ' names its source');
        }
        // The little story and the legend are never presented as real.
        assert.equal(card.anecdoteType, 'fiction', card.id);
        if (language === 'fr') french.set(card.id, card);
        else {
          // A translation changes the text only: same Latin name, same kind, same sources.
          const original = french.get(card.id);
          assert.equal(card.latin, original.latin, card.id);
          assert.equal(card.triviaType, original.triviaType, card.id);
          assert.deepEqual(card.sources, original.sources, card.id);
          for (const field of ['summary', 'legend', 'trivia', 'anecdote'])
            assert.notEqual(card[field], original[field], card.id + ' ' + field + ' is translated');
        }
      }
    }
    if (language === 'fr') {
      assert.equal(french.size, 800);
      assert.equal(facts, 198, 'the sourced facts');
    }
  }
});

test('a card of a chapter that is not published is never fetched', async () => {
  const asked = [];
  const store = createExpansionCardStore({
    chapters: [3],
    load: async (chapter, language) => (asked.push(chapter + language), chapterFile(chapter)),
  });
  assert.equal(store.has('expansion-c04-p01-k01'), false);
  assert.equal(await store.card('expansion-c04-p01-k01', 'fr'), null);
  assert.equal(store.has('real-01'), false);
  assert.equal(await store.card('real-01', 'fr'), null);
  assert.equal(await store.card(null, 'fr'), null);
  assert.deepEqual(asked, []);
});

test('the game offers the cards of chapters III to X only once the switch is open', async () => {
  const open =
    JSON.parse(
      fs.readFileSync(
        new URL('../content/catalogue/expansion-publication.json', import.meta.url),
        'utf8',
      ),
    ).chapters.length > 0;
  assert.equal(expansionCards.has(FIRST), open);
  assert.equal(expansionCards.has('expansion-c10-p10-k10'), open);
  if (!open) assert.equal(await expansionCards.card(FIRST, 'fr'), null);
});

test('a published chapter is fetched once, on the first card opened', async () => {
  const asked = [];
  const store = createExpansionCardStore({
    chapters: [3, 4],
    load: async (chapter, language) => (asked.push(chapter + language), chapterFile(chapter)),
  });
  assert.equal(store.has(FIRST), true);
  assert.deepEqual(asked, [], 'nothing is fetched before a card is opened');
  const [first, second] = await Promise.all([
    store.card(FIRST, 'fr'),
    store.card('expansion-c03-p10-k10', 'fr'),
  ]);
  assert.equal(first.id, FIRST);
  assert.equal(first.latin, 'Anas Ridiculata');
  assert.equal(first.triviaType, 'fiction');
  assert.deepEqual(first.sources, []);
  assert.equal(second.id, 'expansion-c03-p10-k10');
  assert.ok(Object.isFrozen(first));
  await store.card(FIRST, 'fr');
  assert.deepEqual(asked, ['3fr']);
  const sourced = await store.card('expansion-c04-p01-k01', 'fr');
  assert.equal(sourced.triviaType, 'fact');
  assert.deepEqual(sourced.sources, ['Yamaha · Les ouïes du violon']);
  assert.deepEqual(asked, ['3fr', '4fr']);
});

test('a chapter is read in the player language when it exists in it, in French otherwise', async () => {
  const asked = [];
  const relabel = (chapter, language) => ({ ...chapterFile(chapter), language });
  const store = createExpansionCardStore({
    chapters: [3, 4],
    languages: { fr: [3, 4], en: [3], es: [] },
    load: async (chapter, language) => (asked.push(chapter + language), relabel(chapter, language)),
  });
  assert.equal(store.written('en', 3), 'en');
  assert.equal(store.written('en', 4), 'fr');
  assert.equal(store.written('es', 3), 'fr');
  assert.equal(store.written('fr', 3), 'fr');
  assert.equal(store.written('de', 3), 'fr');
  assert.equal(store.written('__proto__', 3), 'fr');
  assert.equal((await store.card(FIRST, 'en')).language, 'en');
  assert.equal((await store.card(FIRST, 'es')).language, 'fr');
  assert.equal((await store.card(FIRST, 'fr')).language, 'fr');
  assert.equal((await store.card('expansion-c04-p01-k01', 'en')).language, 'fr');
  assert.deepEqual(asked, ['3en', '3fr', '4fr'], 'one file per chapter and language read');
});

test('a failed or malformed fetch leaves nothing behind and is tried again', async () => {
  let attempt = 0;
  const store = createExpansionCardStore({
    chapters: [3],
    load: async (chapter) => {
      attempt++;
      if (attempt === 1) throw Error('offline');
      if (attempt === 2)
        return { ...chapterFile(chapter), cards: chapterFile(chapter).cards.slice(1) };
      return chapterFile(chapter);
    },
  });
  assert.equal(await store.card(FIRST, 'fr'), null, 'offline');
  assert.equal(await store.card('expansion-c03-p01-k02', 'fr'), null, 'ninety-nine cards');
  assert.equal((await store.card(FIRST, 'fr')).id, FIRST);
  assert.equal(attempt, 3);
});

test('a file is refused whole: wrong chapter, language, text, kind or an unsourced fact', () => {
  const file = chapterFile(4);
  const change = (edit) => {
    const copy = structuredClone(file);
    edit(copy);
    return copy;
  };
  assert.throws(() => expansionCardIndex(file, 3, 'fr'), /expansion-cards-mismatch/);
  assert.throws(() => expansionCardIndex(file, 4, 'en'), /expansion-cards-mismatch/);
  assert.throws(() => expansionCardIndex({ ...file, schema: 'other' }, 4, 'fr'), /schema/);
  assert.throws(
    () =>
      expansionCardIndex(
        change((copy) => (copy.cards[1].id = copy.cards[0].id)),
        4,
        'fr',
      ),
    /expansion-cards-id/,
  );
  assert.throws(
    () =>
      expansionCardIndex(
        change((copy) => (copy.cards[0].id = FIRST)),
        4,
        'fr',
      ),
    /expansion-cards-id/,
  );
  assert.throws(
    () =>
      expansionCardIndex(
        change((copy) => (copy.cards[0].legend = ' ')),
        4,
        'fr',
      ),
    /expansion-cards-text/,
  );
  assert.throws(
    () =>
      expansionCardIndex(
        change((copy) => (copy.cards[0].triviaType = 'true')),
        4,
        'fr',
      ),
    /expansion-cards-kind/,
  );
  const fact = file.cards.findIndex((card) => card.triviaType === 'fact');
  assert.throws(
    () =>
      expansionCardIndex(
        change((copy) => (copy.cards[fact].sources = [])),
        4,
        'fr',
      ),
    /expansion-cards-unsourced/,
  );
});

test('#1500 every constellation of the Imaginary Sky has its card in the three languages', async () => {
  const read = (name) =>
    JSON.parse(fs.readFileSync(new URL('../content/catalogue/' + name, import.meta.url), 'utf8'));
  const constellations = read('chapter-ii-staging.json').adventures.flatMap(
    (a) => a.constellations,
  );
  assert.equal(constellations.length, 100);
  const french = new Map();
  for (const language of ['fr', 'en', 'es']) {
    const file = read('chapter-ii-cards.' + language + '.json');
    const cards = expansionCardIndex(file, 2, language);
    assert.deepEqual(
      [...cards.keys()],
      constellations.map((c) => c.id),
      'catalogue order',
    );
    assert.equal([...cards.values()].filter((card) => card.triviaType === 'fact').length, 8);
    for (const card of cards.values()) {
      assert.equal(card.anecdoteType, 'fiction', card.id);
      if (language === 'fr') french.set(card.id, card);
      else {
        const original = french.get(card.id);
        assert.equal(card.latin, original.latin, card.id);
        assert.equal(card.triviaType, original.triviaType, card.id);
        assert.deepEqual(card.sources, original.sources, card.id);
        for (const field of ['summary', 'legend', 'trivia', 'anecdote'])
          assert.notEqual(card[field], original[field], card.id + ' ' + field + ' is translated');
      }
    }
    if (language === 'fr')
      assert.deepEqual(
        file.cards.map((card) => card.name),
        constellations.map((c) => c.name),
      );
    for (const constellation of constellations) {
      const card = await expansionCards.card(constellation.id, language);
      assert.equal(card.language, language, constellation.id);
    }
  }
  assert.equal(expansionCards.written('de', 2), 'fr');
  assert.equal(expansionCards.has('imaginary-a20-c01'), false);
  assert.throws(() => expansionCardIndex(read('chapter-ii-cards.fr.json'), 3, 'fr'), /mismatch/);
});
