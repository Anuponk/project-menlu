// Quests of chapters III to X (#1266): regular identities and compact grids.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EXPANSION_PLAY_SCHEMA,
  EXPANSION_SHAPE,
  buildExpansionPlay,
  decodeExpansionQuest,
  encodeExpansionQuest,
  expansionPlayIndex,
  expansionQuestIdentities,
  expansionQuestPlace,
} from '../src/campaign/expansion-quests.js';
import { adventureNumber, expansionQuestId as toolQuestId } from './expansion-grids.mjs';

const staged = (chapter) => {
  const url = new URL(
    '../content/generated/expansion/chapter-' + String(chapter).padStart(2, '0') + '-grids.json',
    import.meta.url,
  );
  return fs.existsSync(url) ? JSON.parse(fs.readFileSync(url, 'utf8')) : null;
};
const built = EXPANSION_SHAPE.chapters.filter((chapter) => staged(chapter));

test('the 8 000 identities are regular, unique, in play order, and the ones of the grid tool', () => {
  const all = expansionQuestIdentities();
  assert.equal(all.length, 8000);
  assert.equal(new Set(all.map((quest) => quest.id)).size, 8000);
  assert.equal(new Set(all.map((quest) => quest.packId)).size, 80);
  assert.equal(new Set(all.map((quest) => quest.constellationId)).size, 800);
  assert.deepEqual(all[0], {
    id: 'expansion-c03-p01-k01-q01',
    packId: 'expansion-c03-p01',
    constellationId: 'expansion-c03-p01-k01',
  });
  assert.equal(all.at(-1).id, 'expansion-c10-p10-k10-q10');
  for (const [at, quest] of all.entries()) {
    assert.ok(quest.id.startsWith(quest.constellationId + '-q'));
    assert.ok(quest.constellationId.startsWith(quest.packId + '-k'));
    const place = expansionQuestPlace(quest.id);
    assert.equal((place.chapter - 3) * 1000 + place.index, at);
  }
  // Same ids as the tool that generated the grids (adventure number, constellation, quest).
  for (const chapter of EXPANSION_SHAPE.chapters)
    for (const position of [1, 4, 10])
      for (const [constellation, quest] of [
        [1, 1],
        [4, 8],
        [10, 10],
      ])
        assert.equal(
          toolQuestId(adventureNumber(chapter, position), { constellation, quest }),
          expansionQuestIdentities([chapter])[
            (position - 1) * 100 + (constellation - 1) * 10 + (quest - 1)
          ].id,
        );
  assert.equal(expansionQuestIdentities([4, 5]).length, 2000);
  assert.throws(() => expansionQuestIdentities([4, 3]), /expansion-chapters-order$/);
  assert.throws(() => expansionQuestIdentities([2]), /expansion-chapters-order$/);
  for (const id of [
    'expansion-c02-p01-k01-q01',
    'expansion-c11-p01-k01-q01',
    'expansion-c03-p11-k01-q01',
    'expansion-c03-p01-k00-q01',
    'expansion-c03-p01-k01-q11',
    'expansion-c03-p01-k01',
    'pack-imaginary-adventure-10-q001',
  ])
    assert.equal(expansionQuestPlace(id), null, id);
});

test('a compact line gives back the audited grid exactly, for every staged chapter', () => {
  assert.ok(built.includes(3), 'chapter III is staged');
  for (const chapter of built) {
    const file = staged(chapter);
    assert.equal(file.quests.length, 1000);
    const play = buildExpansionPlay([{ chapter, quests: file.quests }]);
    assert.equal(play.schema, EXPANSION_PLAY_SCHEMA);
    const index = expansionPlayIndex(JSON.parse(JSON.stringify(play)));
    assert.deepEqual(index.chapters, [chapter]);
    assert.equal(index.questCount, 1000);
    for (const quest of file.quests) {
      const { id, packId, constellationId, ...grid } = quest;
      assert.deepEqual(index.grid(id), grid, id);
      assert.equal(index.grid(id), index.grid(id), 'decoded once');
      assert.ok(Object.isFrozen(index.grid(id)));
    }
    // About a fifth of the staged file.
    const compact = JSON.stringify(play).length;
    assert.ok(compact < 110000, 'chapter ' + chapter + ' weighs ' + compact);
    assert.equal(
      index.grid('expansion-c' + String(chapter + 1).padStart(2, '0') + '-p01-k01-q01'),
      null,
    );
    assert.equal(index.grid('base-q001'), null);
  }
});

test('nothing published is a valid file; damaged files and grids are refused', () => {
  const empty = expansionPlayIndex({ schema: EXPANSION_PLAY_SCHEMA, chapters: [] });
  assert.deepEqual([empty.chapters, empty.questCount], [[], 0]);
  assert.equal(empty.grid('expansion-c03-p01-k01-q01'), null);
  assert.throws(() => expansionPlayIndex({ chapters: [] }), /expansion-play-file$/);
  assert.throws(
    () =>
      expansionPlayIndex({ schema: EXPANSION_PLAY_SCHEMA, chapters: [{ chapter: 2, quests: '' }] }),
    /expansion-chapters-order$/,
  );
  const short = expansionPlayIndex({
    schema: EXPANSION_PLAY_SCHEMA,
    chapters: [{ chapter: 3, quests: 'x\ny' }],
  });
  assert.throws(() => short.grid('expansion-c03-p01-k01-q01'), /expansion-play-short:3$/);
  const quest = staged(3).quests[0];
  const line = encodeExpansionQuest(quest);
  assert.match(line, /^[0-7]{72}[a-z]{2};[\d.]+;\d+;\d+;\d+;\d+$/);
  for (const bad of [line.slice(1), line.replace(';', ','), '8' + line.slice(1), line + ';1'])
    assert.throws(() => decodeExpansionQuest(bad), /expansion-quest-line$/);
  const broken = (change) => {
    const copy = JSON.parse(JSON.stringify(quest));
    change(copy);
    return () => encodeExpansionQuest(copy);
  };
  assert.throws(
    broken((copy) => (copy.audit.solutions = 2)),
    /expansion-quest-unaudited:/,
  );
  assert.throws(
    broken((copy) => (copy.logical.solved = false)),
    /expansion-quest-unsolved:/,
  );
  assert.throws(
    broken((copy) => (copy.reg[0][0] = 8)),
    /expansion-quest-grid:/,
  );
  assert.throws(
    broken((copy) => (copy.family = 'spiral')),
    /expansion-quest-family:spiral$/,
  );
  assert.throws(
    broken((copy) => (copy.audit.rules.other = 1)),
    /expansion-quest-audit:/,
  );
  assert.throws(
    () => buildExpansionPlay([{ chapter: 3, quests: staged(3).quests.slice(1) }]),
    /expansion-play-incomplete:3$/,
  );
});
