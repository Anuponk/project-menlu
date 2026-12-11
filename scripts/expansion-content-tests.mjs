// Chapters III to X in the content model (#1266): the publication switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EXPANSION_PUBLICATION_SCHEMA,
  buildExpansionPublication,
  expansionAdventureNumber,
  expansionContent,
} from '../src/campaign/expansion-content.js';
import { expansionPlayIndex, expansionQuestIdentities } from '../src/campaign/expansion-quests.js';
import { adventureNumber } from './expansion-grids.mjs';
import { CONTENT_CONSTELLATIONS, CONTENT_PACKS, CONTENT_SKIES } from '../src/campaign/content.js';

const json = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const staged = (chapter, part) =>
  json(
    '../content/catalogue/expansion/chapter-' +
      String(chapter).padStart(2, '0') +
      (part ? '-' + part : '') +
      '.json',
  );
const publicationOf = (numbers, revision = 6) =>
  buildExpansionPublication({
    revision,
    chapters: numbers.map((chapter) => ({
      catalogue: staged(chapter),
      names: staged(chapter, 'names'),
      celebrations: staged(chapter, 'celebrations.fr'),
    })),
  });
const all = [3, 4, 5, 6, 7, 8, 9, 10];

// Before the grouped opening nothing of chapters III to X is published; after it, the eight
// chapters together. The two switches (chapters and grids) always move together.
const OPEN = json('../content/catalogue/expansion-publication.json').chapters.length > 0;

test('the switch is closed, or open on the eight chapters together', () => {
  const publication = json('../content/catalogue/expansion-publication.json');
  assert.equal(publication.schema, EXPANSION_PUBLICATION_SCHEMA);
  const content = expansionContent(publication);
  const play = expansionPlayIndex(json('../content/generated/expansion-play.json'));
  assert.deepEqual(play.chapters, content.numbers);
  const inModel = (list) => list.filter((entry) => String(entry.id).startsWith('expansion-'));
  if (!OPEN) {
    assert.deepEqual(
      [content.revision, content.numbers, content.chapters, content.skies, content.packs],
      [null, [], [], [], []],
    );
    assert.equal(content.constellations.length, 0);
    assert.equal(content.name('expansion-c03-p01', 'en'), null);
    assert.equal(content.celebration('chapter-03'), null);
    assert.equal(play.questCount, 0);
    // And nothing of these chapters is in the published content model.
    for (const list of [CONTENT_SKIES, CONTENT_PACKS, CONTENT_CONSTELLATIONS])
      assert.equal(inModel(list).length, 0);
    return;
  }
  assert.equal(content.revision, 6);
  assert.deepEqual(content.numbers, all);
  assert.deepEqual(
    [content.skies.length, content.packs.length, content.constellations.length],
    [8, 80, 800],
  );
  assert.ok(content.name('expansion-c03-p01', 'en'));
  assert.ok(content.celebration('chapter-03'));
  assert.equal(play.questCount, 8000);
  // The published content model holds the eight chapters, as the publication says.
  assert.deepEqual(
    [
      inModel(CONTENT_SKIES).length,
      inModel(CONTENT_PACKS).length,
      inModel(CONTENT_CONSTELLATIONS).length,
    ],
    [8, 80, 800],
  );
});

test('the eight staged chapters make a whole publication in the shapes of the content model', () => {
  const content = expansionContent(JSON.parse(JSON.stringify(publicationOf(all))));
  assert.equal(content.revision, 6);
  assert.deepEqual(content.numbers, all);
  assert.deepEqual(
    [content.skies.length, content.packs.length, content.constellations.length],
    [8, 80, 800],
  );
  assert.deepEqual(
    content.chapters.map((chapter) => [chapter.id, chapter.skyId, !!chapter.finale]),
    all.map((n) => [
      'chapter-' + String(n).padStart(2, '0'),
      'expansion-sky-' + String(n).padStart(2, '0'),
      n === 10,
    ]),
  );
  assert.ok(content.chapters.every((chapter) => chapter.veiledUntilFirstWin && chapter.expansion));
  // Skies and adventures continue the published order without a gap or a clash.
  assert.deepEqual(
    content.skies.map((sky) => sky.order),
    [2, 3, 4, 5, 6, 7, 8, 9],
  );
  const lastPublished = Math.max(
    ...CONTENT_PACKS.filter((pack) => !String(pack.id).startsWith('expansion-')).map(
      (pack) => pack.order,
    ),
  );
  assert.deepEqual(
    content.packs.map((pack) => pack.order),
    Array.from({ length: 80 }, (_, index) => lastPublished + 1 + index),
  );
  assert.equal(expansionAdventureNumber(3, 1), 20);
  for (const chapter of all)
    for (const position of [1, 10])
      assert.equal(expansionAdventureNumber(chapter, position), adventureNumber(chapter, position));
  // Same access as Chapter II: part of Premium, no product, no price.
  assert.ok(content.packs.every((pack) => pack.access === 'premium' && pack.kind === 'addon'));
  assert.ok(content.packs.every((pack) => !('price' in pack) && !('productId' in pack)));
  // Every quest of the catalogue belongs to a published adventure and constellation.
  const packIds = new Set(content.packs.map((pack) => pack.id));
  const constellationIds = new Set(content.constellations.map((entry) => entry.id));
  for (const quest of expansionQuestIdentities(all))
    assert.ok(packIds.has(quest.packId) && constellationIds.has(quest.constellationId), quest.id);
  assert.ok(content.packs.every((pack) => pack.questCount === 100));
  assert.ok(content.constellations.every((entry) => entry.questCount === 10));
  for (const pack of content.packs)
    assert.deepEqual(
      content.constellations.filter((entry) => entry.packId === pack.id).map((entry) => entry.id),
      [...pack.constellationIds],
    );
  // Names: French in the model, English and Spanish on request, unique per language.
  for (const language of ['en', 'es']) {
    const seen = new Set(content.constellations.map((entry) => content.name(entry.id, language)));
    assert.equal(seen.size, 800, language);
    assert.ok(content.packs.every((pack) => content.name(pack.id, language)));
    assert.ok(content.chapters.every((chapter) => content.name(chapter.id, language)));
  }
  assert.equal(content.name('expansion-c03-p01', 'en'), 'Wacky Animals');
  assert.equal(content.name('expansion-c03-p01', 'fr'), null);
  // Celebrations travel with the chapter.
  assert.equal(content.celebration('chapter-03').theme.scene, 'parade');
  assert.equal(content.celebration('chapter-10').theme.finale, true);
  assert.equal(content.celebration('chapter-02'), null);
});

test('a publication that is not whole is refused', () => {
  const broken = (change, numbers = [3, 4]) => {
    const copy = JSON.parse(JSON.stringify(publicationOf(numbers)));
    change(copy);
    return () => expansionContent(copy);
  };
  assert.throws(() => expansionContent({ chapters: [] }), /expansion-publication-file$/);
  assert.throws(
    broken((copy) => (copy.revision = null)),
    /expansion-publication-revision$/,
  );
  assert.throws(
    broken(() => {}, [4]),
    /expansion-publication-order$/,
  );
  assert.throws(
    broken((copy) => copy.chapters.reverse()),
    /expansion-publication-order$/,
  );
  assert.throws(
    broken((copy) => copy.chapters[0].adventures.pop()),
    /expansion-publication-adventures:3$/,
  );
  assert.throws(
    broken((copy) => copy.chapters[0].adventures.reverse()),
    /expansion-publication-adventure:expansion-c03-p10$/,
  );
  assert.throws(
    broken((copy) => copy.chapters[1].adventures[2].constellations.pop()),
    /expansion-publication-constellations:expansion-c04-p03$/,
  );
  assert.throws(
    broken((copy) => (copy.chapters[0].adventures[0].constellations[0].id = 'x')),
    /expansion-publication-constellation:x$/,
  );
  assert.throws(
    broken((copy) => delete copy.chapters[0].names.es.constellations['expansion-c03-p01-k01']),
    /expansion-publication-es:expansion-c03-p01-k01$/,
  );
  assert.throws(
    broken((copy) => delete copy.chapters[0].names.en.adventures['expansion-c03-p02']),
    /expansion-publication-en:expansion-c03-p02$/,
  );
  assert.throws(
    broken((copy) => copy.chapters[0].celebrations.constellations.pop()),
    /expansion-publication-celebrations:chapter-03$/,
  );
  assert.throws(
    broken((copy) => (copy.chapters[1].celebrations = copy.chapters[0].celebrations)),
    /expansion-publication-celebrations:chapter-04$/,
  );
});
