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

test('the eight staged chapters hold 800 whole cards, in every language announced', () => {
  assert.ok(EXPANSION_CARD_LANGUAGES.includes('fr'), 'French is the language every card exists in');
  for (const language of EXPANSION_CARD_LANGUAGES) {
    const ids = new Set();
    let facts = 0;
    for (const chapter of CHAPTERS) {
      const cards = expansionCardIndex(chapterFile(chapter, language), chapter, language);
      assert.equal(cards.size, 100);
      for (const card of cards.values()) {
        ids.add(card.id);
        assert.equal(card.language, language);
        if (card.triviaType === 'fact') {
          facts++;
          assert.ok(card.sources.length > 0, card.id + ' names its source');
        }
        // The little story and the legend are never presented as real.
        assert.equal(card.anecdoteType, 'fiction', card.id);
      }
    }
    assert.equal(ids.size, 800);
    assert.equal(facts, 198, 'the same sourced facts in every language');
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

test('with the switch closed the game offers no card', async () => {
  assert.equal(expansionCards.has(FIRST), false);
  assert.equal(await expansionCards.card(FIRST, 'fr'), null);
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

test('a language without cards reads the French ones, announced as French', async () => {
  const asked = [];
  const store = createExpansionCardStore({
    chapters: [3],
    languages: ['fr'],
    load: async (chapter, language) => (asked.push(chapter + language), chapterFile(chapter)),
  });
  assert.equal(store.written('en'), 'fr');
  assert.equal(store.written('fr'), 'fr');
  const card = await store.card(FIRST, 'es');
  assert.equal(card.language, 'fr');
  await store.card(FIRST, 'en');
  assert.deepEqual(asked, ['3fr'], 'one file serves the three languages');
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
