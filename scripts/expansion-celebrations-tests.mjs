// Celebrations of chapters III to X (#1265): the staged data can be played by the
// views as it is, and the views know every name it uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CELEBRATION_FRESCOES,
  CELEBRATION_GESTURES,
  CELEBRATION_SCENES,
  EXPANSION_CELEBRATIONS_SCHEMA,
  expansionCelebrationIndex,
} from '../src/campaign/expansion-celebrations.js';
import { CHAPTER_SCENES } from '../src/ui/chapter-scenes.js';
import { createCelestialCelebration } from '../src/ui/celestial-celebration.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const file = (chapter) =>
  JSON.parse(
    read(
      '../content/catalogue/expansion/chapter-' +
        String(chapter).padStart(2, '0') +
        '-celebrations.fr.json',
    ),
  );
const chapters = [3, 4, 5, 6, 7, 8, 9, 10];
const css = read('../src/ui/styles.css');

test('the eight chapters: 800 constellation ends, 80 adventure ends, 8 chapter ends, one grand final', () => {
  const indexes = chapters.map((chapter) => expansionCelebrationIndex(file(chapter)));
  assert.equal(
    indexes.reduce((sum, index) => sum + index.constellations, 0),
    800,
  );
  assert.equal(
    indexes.reduce((sum, index) => sum + index.adventures, 0),
    80,
  );
  assert.deepEqual(
    indexes.map((index) => index.theme.scene),
    [...CHAPTER_SCENES],
  );
  assert.deepEqual(
    indexes.map((index) => index.theme.finale),
    [false, false, false, false, false, false, false, true],
  );
  assert.equal(indexes.at(-1).chapterEnd.finale.title.length > 0, true);
  const lines = new Set();
  for (const [at, index] of indexes.entries()) {
    const chapter = String(chapters[at]).padStart(2, '0');
    for (let position = 1; position <= 10; position++) {
      const pack = 'expansion-c' + chapter + '-p' + String(position).padStart(2, '0');
      const adventure = index.adventure(pack);
      assert.ok(adventure, pack);
      lines.add(adventure.line);
      const gestures = new Set();
      for (let k = 1; k <= 10; k++) {
        const id = pack + '-k' + String(k).padStart(2, '0');
        assert.ok(index.constellation(id), id);
        gestures.add(index.constellation(id).gesture);
      }
      assert.ok(gestures.size >= 3, 'an adventure does not repeat one gesture: ' + pack);
    }
    assert.equal(index.adventure('expansion-c' + chapter + '-p11'), null);
    assert.equal(index.constellation('real-05'), null);
  }
  assert.equal(lines.size, 80, 'no closing line is used twice');
});

test('every name of the data is played by the views; chapters I and II carry none', () => {
  assert.deepEqual(Object.keys(CELEBRATION_SCENES), [...CHAPTER_SCENES]);
  const sound = read('../src/ui/sound.js');
  for (const [scene, voice] of Object.entries(CELEBRATION_SCENES)) {
    assert.ok(css.includes('.chapter-transition[data-scene="' + scene + '"]{'), scene);
    assert.match(sound, new RegExp('\\n ' + voice + ':\\{type:'), voice);
  }
  for (const gesture of CELEBRATION_GESTURES.filter((name) => name !== 'trace'))
    assert.ok(css.includes('[data-gesture="' + gesture + '"]'), gesture);
  assert.equal(css.includes('[data-gesture="trace"]'), false, '« trace » is the plain reveal');
  for (const fresco of CELEBRATION_FRESCOES)
    assert.ok(css.includes('[data-fresco="' + fresco + '"]'), fresco);
  // Every rule of #1265 needs one of its markers.
  const added = css.slice(css.indexOf('/* #1265 · Chapters III to X. Six gestures'));
  const block = added.slice(0, added.indexOf('.celestial-still .celestial-figure::after'));
  for (const rule of block.split('\n').filter((line) => line.startsWith('.')))
    assert.match(rule, /^\.sky-reveal\[data-(celestial="constellation"\]\[data-gesture|fresco)=/);
});

test('a damaged celebrations file is refused', () => {
  const good = file(3);
  const broken = (change) => {
    const copy = JSON.parse(JSON.stringify(good));
    change(copy);
    return () => expansionCelebrationIndex(copy);
  };
  assert.equal(good.schema, EXPANSION_CELEBRATIONS_SCHEMA);
  assert.throws(() => expansionCelebrationIndex({}), /expansion-celebrations-file$/);
  assert.throws(
    broken((copy) => (copy.chapter = 2)),
    /expansion-celebrations-chapter$/,
  );
  assert.throws(
    broken((copy) => (copy.chapterEnd.sound = 'choir')),
    /expansion-celebrations-scene:3$/,
  );
  assert.throws(
    broken((copy) => (copy.chapterEnd.closing = ' ')),
    /expansion-celebrations-closing:3$/,
  );
  assert.throws(
    broken((copy) => (copy.adventures[0].fresco = 'mosaic')),
    /expansion-celebrations-fresco:expansion-c03-p01$/,
  );
  assert.throws(
    broken((copy) => copy.adventures.push(copy.adventures[0])),
    /expansion-celebrations-adventure:expansion-c03-p01$/,
  );
  assert.throws(
    broken((copy) => (copy.constellations[0].gesture = 'dance')),
    /expansion-celebrations-gesture:expansion-c03-p01-k01$/,
  );
  assert.throws(
    broken((copy) => (copy.constellations[0].id = 'expansion-c04-p01-k01')),
    /expansion-celebrations-constellation:expansion-c04-p01-k01$/,
  );
  assert.throws(
    broken((copy) => (copy.chapterEnd.grandFinale = { title: 'x' })),
    /expansion-celebrations-finale$/,
  );
});

test('the reveal carries a gesture only for a constellation, a fresco only for an adventure, and forgets both', () => {
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id))
      nodes.set(id, {
        id,
        tagName: id.endsWith('Next') || id.endsWith('Sky') ? 'BUTTON' : 'DIV',
        dataset: {},
        hidden: false,
        textContent: '',
        classList: { remove() {}, toggle() {} },
        setAttribute() {},
        removeAttribute() {},
        addEventListener() {},
        removeEventListener() {},
        querySelector: () => node('card'),
        querySelectorAll: () => [],
        after() {},
      });
    return nodes.get(id);
  };
  const document = { getElementById: node, createElement: () => node('extra') };
  const view = createCelestialCelebration(document);
  const host = node('skyReveal');
  const show = (extra) => view.show({ title: 't', copy: 'c', summary: 's', art: '', ...extra });
  assert.equal(show({ kind: 'constellation', gesture: 'bloom', fresco: 'ring' }), true);
  assert.deepEqual({ ...host.dataset }, { celestial: 'constellation', gesture: 'bloom' });
  assert.equal(show({ kind: 'adventure', gesture: 'bloom', fresco: 'ring' }), true);
  assert.deepEqual({ ...host.dataset }, { celestial: 'adventure', fresco: 'ring' });
  // Chapters I and II pass neither: the reveal is exactly the one they had.
  assert.equal(show({ kind: 'constellation' }), true);
  assert.deepEqual({ ...host.dataset }, { celestial: 'constellation' });
  view.clear();
  assert.deepEqual({ ...host.dataset }, {});
});
