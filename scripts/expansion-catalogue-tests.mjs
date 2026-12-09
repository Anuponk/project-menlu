// #1266: the staged catalogue of chapters III to X. Reads the committed files and
// the design masters; the game does not import any of them yet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CATALOGUE_ROOT,
  EXPANSION_CARDS_SCHEMA,
  EXPANSION_CATALOGUE_SCHEMA,
  EXPANSION_CELEBRATIONS_SCHEMA,
  EXPANSION_CHAPTERS,
  EXPANSION_FIGURES_SCHEMA,
  expansionCatalogueFiles,
  expansionConstellationId,
  expansionPackId,
} from './build-expansion-catalogue.mjs';
import { adventureNumber, chapterPlan, expansionQuestId } from './expansion-grids.mjs';
import { slotTargets } from './chapter-ii-pilot.mjs';
import { CONTENT_CONSTELLATIONS, CONTENT_PACKS, CONTENT_SKIES } from '../src/campaign/content.js';

// The committed files are exactly what the builder produces from the masters.
const built = expansionCatalogueFiles();
// Five files per chapter, the index of the card languages and the manifest, plus one
// file per chapter translated whole into English or Spanish (#1266).
const translatedCards = [...built.keys()].filter((name) => /-cards\.(en|es)\.json$/.test(name));
assert.equal(built.size, 42 + translatedCards.length);
assert.deepEqual(
  fs.readdirSync(CATALOGUE_ROOT).sort(),
  [...built.keys()].sort(),
  'no staged file outside what the builder produces',
);
const cardLanguages = JSON.parse(built.get('cards-languages.json')).languages;
assert.deepEqual(cardLanguages.fr, [3, 4, 5, 6, 7, 8, 9, 10]);
assert.deepEqual(
  translatedCards.sort(),
  ['en', 'es']
    .flatMap((language) =>
      cardLanguages[language].map(
        (chapter) => 'chapter-' + String(chapter).padStart(2, '0') + '-cards.' + language + '.json',
      ),
    )
    .sort(),
);
for (const [name, text] of built)
  assert.equal(
    fs.readFileSync(path.join(CATALOGUE_ROOT, name), 'utf8'),
    text,
    `${name} is out of date: run node scripts/build-expansion-catalogue.mjs`,
  );

const read = (name) => JSON.parse(built.get(name));
const OPEN =
  JSON.parse(
    fs.readFileSync(
      new URL('../content/catalogue/expansion-publication.json', import.meta.url),
      'utf8',
    ),
  ).chapters.length > 0;
const pad = (value) => String(value).padStart(2, '0');
const packs = new Set(),
  constellations = new Set(),
  names = new Set(),
  published = new Set(
    [...CONTENT_SKIES, ...CONTENT_PACKS, ...CONTENT_CONSTELLATIONS].map((x) => x.id),
  );
for (const chapter of EXPANSION_CHAPTERS) {
  const catalogue = read(`chapter-${pad(chapter)}.json`),
    cards = read(`chapter-${pad(chapter)}-cards.fr.json`),
    figures = read(`chapter-${pad(chapter)}-figures.json`);
  assert.equal(catalogue.schema, EXPANSION_CATALOGUE_SCHEMA);
  assert.equal(cards.schema, EXPANSION_CARDS_SCHEMA);
  assert.equal(figures.schema, EXPANSION_FIGURES_SCHEMA);
  for (const file of [catalogue, cards, figures]) {
    assert.equal(file.status, 'staging-only');
    assert.equal(file.chapter, chapter);
  }
  assert.equal(catalogue.number, chapter);
  // Published only by the grouped opening (#1266): all eight chapters, or none.
  assert.equal(published.has(catalogue.sky.id), OPEN);
  assert.equal(published.has(catalogue.id), false, 'the catalogue id is not a content id');
  assert.equal(catalogue.adventures.length, 10);
  const cardById = new Map(cards.cards.map((card) => [card.id, card])),
    figureById = new Map(figures.figures.map((figure) => [figure.id, figure]));
  assert.equal(cardById.size, 100);
  assert.equal(figureById.size, 100);
  catalogue.adventures.forEach((adventure, i) => {
    const position = i + 1;
    assert.equal(adventure.id, expansionPackId(chapter, position));
    assert.equal(adventure.position, position);
    assert.equal(adventure.skyId, catalogue.sky.id);
    // The commercial rule of Chapter II, unchanged: inside Premium, nothing to buy.
    assert.equal(adventure.access, 'premium');
    assert.equal(adventure.questsPerConstellation, 10);
    assert.equal(published.has(adventure.id), OPEN);
    assert.ok(!packs.has(adventure.id));
    packs.add(adventure.id);
    assert.equal(adventure.constellations.length, 10);
    // The quests of the candidate grids belong to these constellations, in this order.
    const slots = slotTargets(adventureNumber(chapter, position), chapterPlan(chapter));
    adventure.constellations.forEach((entry, k) => {
      assert.equal(entry.id, expansionConstellationId(chapter, position, k + 1));
      assert.equal(published.has(entry.id), OPEN);
      assert.ok(!constellations.has(entry.id));
      constellations.add(entry.id);
      assert.ok(!names.has(entry.name), `${entry.name} is used twice`);
      names.add(entry.name);
      assert.ok(
        expansionQuestId(adventureNumber(chapter, position), slots[k * 10]).startsWith(
          entry.id + '-q',
        ),
      );
      const card = cardById.get(entry.id),
        figure = figureById.get(entry.id);
      assert.equal(card.name, entry.name);
      for (const key of [
        'latin',
        'star',
        'region',
        'summary',
        'legend',
        'trivia',
        'anecdote',
        'alt',
      ])
        assert.ok(card[key].length > 2, `${entry.id}: ${key}`);
      for (const kind of ['trivia', 'anecdote']) {
        assert.ok(['fact', 'fiction'].includes(card[`${kind}Type`]));
        if (card[`${kind}Type`] === 'fact')
          assert.ok(
            card.sources.length &&
              card.sources.every((source) => source.url.startsWith('https://')),
            `${entry.id}: a fact needs an https source`,
          );
      }
      // Drawing: whole numbers inside the frame, ten steps that each reveal something,
      // and no line before its two stars.
      assert.equal(figure.stars.length % 4, 0);
      assert.equal(figure.segments.length % 3, 0);
      const count = figure.stars.length / 4,
        steps = new Set(),
        stepOfStar = (index) => figure.stars[index * 4 + 3];
      assert.ok(count >= 3 && figure.principal >= 0 && figure.principal < count);
      for (let s = 0; s < count; s++) {
        const [x, y, size, step] = figure.stars.slice(s * 4, s * 4 + 4);
        assert.ok([x, y, size, step].every(Number.isInteger));
        assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 1000 && size > 0);
        steps.add(step);
      }
      const lines = new Set();
      for (let e = 0; e < figure.segments.length; e += 3) {
        const [from, to, step] = figure.segments.slice(e, e + 3);
        assert.ok(from !== to && from >= 0 && to >= 0 && from < count && to < count);
        assert.ok(step >= Math.max(stepOfStar(from), stepOfStar(to)), `${entry.id}: early line`);
        const key = Math.min(from, to) + '-' + Math.max(from, to);
        assert.ok(!lines.has(key), `${entry.id}: a line is drawn twice`);
        lines.add(key);
        steps.add(step);
      }
      assert.deepEqual(
        [...steps].sort((a, b) => a - b),
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      );
    });
  });
}
// Celebrations: one scene per chapter, never the same twice; one sentence per
// adventure, all different; two neighbours never share a fresco or a gesture.
const scenes = new Set(),
  lines = new Set();
for (const chapter of EXPANSION_CHAPTERS) {
  const catalogue = read(`chapter-${pad(chapter)}.json`),
    file = read(`chapter-${pad(chapter)}-celebrations.fr.json`);
  assert.equal(file.schema, EXPANSION_CELEBRATIONS_SCHEMA);
  assert.equal(file.status, 'staging-only');
  assert.ok(!scenes.has(file.chapterEnd.scene));
  scenes.add(file.chapterEnd.scene);
  assert.equal(file.chapterEnd.title, catalogue.title);
  assert.ok(file.chapterEnd.direction.length > 20 && file.chapterEnd.closing.length > 5);
  // Only the last chapter closes the whole game.
  assert.equal(!!file.chapterEnd.grandFinale, chapter === 10);
  assert.deepEqual(
    file.adventures.map((a) => a.id),
    catalogue.adventures.map((a) => a.id),
  );
  file.adventures.forEach((adventure, i) => {
    assert.ok(!lines.has(adventure.line), adventure.line);
    lines.add(adventure.line);
    if (i) assert.notEqual(adventure.fresco, file.adventures[i - 1].fresco);
  });
  assert.deepEqual(
    file.constellations.map((c) => c.id),
    catalogue.adventures.flatMap((a) => a.constellations.map((c) => c.id)),
  );
  file.constellations.forEach((constellation, i) => {
    if (i % 10) assert.notEqual(constellation.gesture, file.constellations[i - 1].gesture);
  });
}
assert.equal(scenes.size, 8);
assert.equal(lines.size, 80);

// English and Spanish names: one per adventure and per constellation, none used twice
// within a language.
for (const language of ['en', 'es']) {
  const used = new Set();
  for (const chapter of EXPANSION_CHAPTERS) {
    const catalogue = read(`chapter-${pad(chapter)}.json`),
      file = read(`chapter-${pad(chapter)}-names.json`),
      entry = file[language];
    assert.equal(file.status, 'staging-only');
    assert.ok(entry.title.length > 2);
    assert.deepEqual(
      Object.keys(entry.adventures),
      catalogue.adventures.map((a) => a.id),
    );
    assert.deepEqual(
      Object.keys(entry.constellations),
      catalogue.adventures.flatMap((a) => a.constellations.map((c) => c.id)),
    );
    for (const [id, name] of Object.entries(entry.constellations)) {
      assert.ok(name.length > 2 && name === name.trim(), id);
      assert.ok(!used.has(name), `${language}: ${name} is used twice`);
      used.add(name);
    }
  }
  assert.equal(used.size, 800);
}

assert.equal(packs.size, 80);
assert.equal(constellations.size, 800);
assert.equal(names.size, 800);

// No editorial provenance and no design marker reaches a file meant for the game.
const everything = [...built.values()].join('\n');
assert.ok(!everything.includes('legacyName'));
assert.ok(!everything.includes('concept-only'));

console.log('expansion catalogue: 8 chapters, 80 adventures, 800 constellations staged');
