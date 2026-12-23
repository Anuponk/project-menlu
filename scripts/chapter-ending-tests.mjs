// What the end of a chapter, of an adventure and of a constellation says and plays
// (#1265, #1266): chapters I and II unchanged, a chapter from III with its own scene
// and words, the last one with its grand finale. The second half runs this file again
// under the preview loader, with the staged chapters as published.
import { gameScreenSource } from './game-screen-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chapterEnding, celestialEnding } from '../src/ui/chapter-ending.js';
import { expansionCelebrationIndex } from '../src/campaign/expansion-celebrations.js';
import { CHAPTERS, chapterTransitionDue } from '../src/campaign/chapters.js';
import { createTranslator } from '../src/ui/i18n.js';

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const celebrations = (chapter) =>
  expansionCelebrationIndex(
    read(
      '../content/catalogue/expansion/chapter-' +
        String(chapter).padStart(2, '0') +
        '-celebrations.fr.json',
    ),
  );
// The translator of the screens; a key missing in a language fails the test.
const translator = (language) =>
  createTranslator({
    locale: language,
    onMissing: (code, key) => assert.fail('missing ' + code + ' ' + key),
  }).t;
const source = gameScreenSource();
const sky = fs.readFileSync(new URL('../src/ui/v2-sky.js', import.meta.url), 'utf8');

if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  test('the end of Chapter I says and plays what it did before', () => {
    const due = { finished: CHAPTERS[0], next: CHAPTERS[1], pack: {}, finale: false };
    for (const language of ['fr', 'en', 'es']) {
      const t = translator(language);
      const ending = chapterEnding({ due, t, language, adventureName: 'Les Abysses' });
      assert.equal(ending.theme, null);
      assert.deepEqual(ending.labels, {
        finished: t('chapter.realSkyFinished'),
        next: t('chapter.imaginarySky'),
        copy: t('chapter.transitionCopy'),
        explore: t('chapter.explore', { name: 'Les Abysses' }),
        later: t('chapter.later'),
        skip: t('chapter.skip'),
      });
      assert.equal(chapterEnding({ due, t, language, replay: true }).labels.later, t('fact.close'));
    }
    assert.deepEqual(celestialEnding({ kind: 'constellation', constellationId: 'real-01' }), {});
    assert.deepEqual(celestialEnding({ kind: 'adventure', packId: 'base-real-sky' }), {});
  });

  test('#1303 · #1319: « Maîtriser mon ciel » joins the usual choices when a badge is still to earn', () => {
    const words = { fr: 'Maîtriser mon ciel', en: 'Master my sky', es: 'Dominar mi cielo' };
    const first = { finished: CHAPTERS[0], next: CHAPTERS[1], pack: {}, finale: false };
    const third = {
      finished: { titleKey: 'chapter.realSky', number: 3, expansion: true },
      next: { titleKey: 'chapter.imaginarySky' },
      pack: {},
      finale: false,
    };
    const last = {
      finished: { titleKey: 'chapter.realSky', number: 10, expansion: true, finale: true },
      next: null,
      pack: null,
      finale: true,
    };
    for (const language of ['fr', 'en', 'es']) {
      const t = translator(language);
      const ask = (due, chapter, more = {}) =>
        chapterEnding({
          due,
          t,
          language,
          adventureName: 'A',
          celebration: chapter ? celebrations(chapter) : undefined,
          ...more,
        }).labels;
      for (const [due, chapter] of [
        [first, 0],
        [third, 3],
        [last, 10],
      ]) {
        // Nothing to complete: the choices are the ones of before, no third key.
        assert.equal('complete' in ask(due, chapter), false);
        assert.equal('complete' in ask(due, chapter, { completeSky: false }), false);
        const offered = ask(due, chapter, { completeSky: true });
        assert.equal(offered.complete, words[language]);
        // The usual choices stay: the next chapter, or « Revenir à Mon ciel » at the end.
        assert.equal(offered.explore, due.finale ? null : t('chapter.explore', { name: 'A' }));
        assert.equal(offered.later, t(due.finale ? 'chapter.backToSky' : 'chapter.later'));
        // Seen again: still offered, beside « Fermer ».
        const again = ask(due, chapter, { completeSky: true, replay: true });
        assert.equal(again.complete, words[language]);
        assert.equal(again.later, t('fact.close'));
      }
    }
  });

  test('a chapter from III plays its scene and its words, written in French', () => {
    for (const chapter of [3, 4, 5, 6, 7, 8, 9]) {
      const celebration = celebrations(chapter);
      const due = {
        finished: { titleKey: 'chapter.realSky', number: chapter, expansion: true },
        next: { titleKey: 'chapter.imaginarySky' },
        pack: {},
        finale: false,
      };
      const french = chapterEnding({ due, celebration, t: translator('fr'), adventureName: 'A' });
      assert.deepEqual(french.theme, celebration.theme);
      assert.equal(french.theme.finale, false);
      assert.equal(french.labels.copy, celebration.chapterEnd.closing);
      assert.equal(french.labels.explore, 'Explorer A');
      assert.equal(french.labels.later, 'Plus tard');
      for (const language of ['en', 'es']) {
        const t = translator(language);
        const other = chapterEnding({ due, celebration, language, t, adventureName: 'A' });
        assert.deepEqual(other.theme, celebration.theme);
        assert.equal(other.labels.copy, t('chapter.endCopy'));
        assert.notEqual(other.labels.copy, celebration.chapterEnd.closing);
      }
    }
  });

  test('the last chapter ends on the grand finale: nothing to explore, nothing to buy', () => {
    const celebration = celebrations(10);
    assert.equal(celebration.theme.finale, true);
    // The model: ten chapters, the last one marked as the finale and finished.
    const chapters = Array.from({ length: 10 }, (_, index) => ({
      id: 'c' + (index + 1),
      number: index + 1,
      skyId: 's' + (index + 1),
      titleKey: 'chapter.realSky',
      ...(index === 9 ? { finale: true } : {}),
    }));
    const quests = chapters.map((chapter) => ({
      id: 'q' + chapter.number,
      packId: 'p' + chapter.number,
      legacyIndex: null,
    }));
    const model = {
      skies: chapters.map((chapter) => ({
        id: chapter.skyId,
        packs: [{ id: 'p' + chapter.number, constellations: [{ id: 'k' + chapter.number }] }],
      })),
    };
    const progress = {
      solved: {},
      canonicalQuestState: Object.fromEntries(quests.map((quest) => [quest.id, { solved: true }])),
    };
    const due = chapterTransitionDue({ model, progress, quests, chapters, chapterId: 'c10' });
    assert.deepEqual([due.finished.id, due.next, due.pack, due.finale], ['c10', null, null, true]);
    const french = chapterEnding({ due, celebration, t: translator('fr') });
    assert.deepEqual(french.theme, { scene: 'aube', sound: 'choir', finale: true });
    assert.equal(french.labels.next, 'Le ciel entier');
    assert.equal(french.labels.copy, celebration.chapterEnd.finale.copy);
    assert.equal(french.labels.explore, null);
    assert.equal(french.labels.later, 'Revenir à Mon ciel');
    assert.equal(
      chapterEnding({ due, celebration, t: translator('fr'), replay: true }).labels.later,
      'Fermer',
    );
    for (const language of ['en', 'es']) {
      const t = translator(language);
      const other = chapterEnding({ due, celebration, language, t });
      assert.equal(other.labels.copy, t('chapter.finaleCopy'));
      assert.equal(other.labels.next, t('chapter.finaleTitle'));
      assert.equal(other.labels.explore, null);
    }
    // The game addresses the player the same way everywhere, to the last sentence.
    for (let chapter = 3; chapter <= 10; chapter++) {
      const file = JSON.stringify(
        read(
          '../content/catalogue/expansion/chapter-' +
            String(chapter).padStart(2, '0') +
            '-celebrations.fr.json',
        ),
      );
      assert.doesNotMatch(file, /\b[Vv]ous\b|\b[Vv]otre\b|\b[Vv]os\b/, 'chapter ' + chapter);
    }
  });

  test('the end of a constellation and of an adventure of chapters III to X', () => {
    const celebration = celebrations(3);
    const raw = read('../content/catalogue/expansion/chapter-03-celebrations.fr.json');
    for (const entry of raw.constellations)
      assert.deepEqual(
        celestialEnding({ celebration, kind: 'constellation', constellationId: entry.id }),
        { gesture: entry.gesture },
      );
    for (const entry of raw.adventures) {
      assert.deepEqual(celestialEnding({ celebration, kind: 'adventure', packId: entry.id }), {
        fresco: entry.fresco,
        line: entry.line,
      });
      // The line is written in French: another language keeps the catalogue sentence.
      assert.deepEqual(
        celestialEnding({ celebration, kind: 'adventure', packId: entry.id, language: 'en' }),
        { fresco: entry.fresco },
      );
    }
    // Mastery has its own prelude; an unknown id adds nothing.
    assert.deepEqual(
      celestialEnding({ celebration, kind: 'adventure-mastery', packId: raw.adventures[0].id }),
      {},
    );
    assert.deepEqual(
      celestialEnding({ celebration, kind: 'constellation', constellationId: 'x' }),
      {},
    );
    assert.deepEqual(celestialEnding({ celebration, kind: 'adventure', packId: 'x' }), {});
  });

  test('the screens are wired to these decisions', () => {
    // One place decides the labels and the theme of a chapter end.
    assert.match(
      source,
      /const ending=chapterEnding\(\{due,celebration:EXPANSION_CONTENT\.celebration\(due\.finished\.id\)/,
    );
    assert.match(source, /theme:ending\.theme,labels:ending\.labels,/);
    // The replay names its chapter, and the scene waits for the drawings of its chapter.
    assert.match(
      source,
      /chapterComplete:chapterId=>!!chapterReplayModel\(chapterId\),onChapterReplay:replayChapterTransition,/,
    );
    assert.match(source, /function replayChapterTransition\(origin,chapterId=null\)/);
    assert.match(source, /if\(!chapterDrawingsReady\(due,/);
    assert.match(sky, /chapterComplete\(chapter\.id\)/);
    assert.match(sky, /onChapterReplay\(button, chapter\.id\)/);
    // The gesture, the fresco and the line reach the celebration of the victory.
    assert.match(source, /gesture:ending\.gesture\?\?null,fresco:ending\.fresco\?\?null,/);
    assert.match(source, /ending\.line\|\|narrative\|\|/);
  });

  test('the endings with the staged chapters published', () => {
    const ready = [];
    for (const chapter of [3, 4, 5, 6, 7, 8, 9, 10]) {
      const grids = new URL(
        '../content/generated/expansion/chapter-' +
          String(chapter).padStart(2, '0') +
          '-grids.json',
        import.meta.url,
      );
      if (!fs.existsSync(grids)) break;
      ready.push(chapter);
    }
    const run = spawnSync(
      process.execPath,
      ['--import', './scripts/expansion-published-loader.mjs', fileURLToPath(import.meta.url)],
      {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, LUMEN_EXPANSION_PREVIEW: ready.join(','), NODE_TEST_CONTEXT: '' },
        encoding: 'utf8',
      },
    );
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });
} else {
  const published = process.env.LUMEN_EXPANSION_PREVIEW.split(',').map(Number);
  const { canonicalQuestList } = await import('../src/campaign/canonical-quests.js');
  const { CONTENT_PACKS, EXPANSION_CONTENT, contentMapModel } = await import(
    '../src/campaign/content.js'
  );
  const { earnedChaptersMap } = await import('../src/campaign/chapters.js');
  const quests = canonicalQuestList();
  const upTo = (number) => {
    const list = quests.filter((quest) => {
      const pack = CONTENT_PACKS.find((entry) => entry.id === quest.packId);
      return CHAPTERS.find((entry) => entry.skyId === pack.skyId).number <= number;
    });
    return {
      solved: Object.fromEntries(
        list.filter((q) => q.legacyIndex !== null).map((q) => [q.legacyIndex, true]),
      ),
      performances: {},
      canonicalQuestState: Object.fromEntries(
        list.filter((q) => q.legacyIndex === null).map((q) => [q.id, { solved: true }]),
      ),
    };
  };
  const model = contentMapModel([]);
  const dueFor = (number, chapterId = null) =>
    chapterTransitionDue({
      model: earnedChaptersMap(model, upTo(number), quests),
      progress: upTo(number),
      quests,
      chapterId,
    });

  test('Chapter II opens Chapter III with its own sentence, not the one of the real sky', () => {
    const due = dueFor(2, 'chapter-02');
    assert.deepEqual([due.finished.id, due.next.id], ['chapter-02', 'chapter-03']);
    for (const language of ['fr', 'en', 'es']) {
      const t = translator(language);
      const ending = chapterEnding({
        due,
        celebration: EXPANSION_CONTENT.celebration(due.finished.id),
        language,
        t,
        adventureName: 'A',
      });
      assert.equal(ending.theme, null);
      assert.equal(ending.labels.finished, t('chapter.imaginarySkyFinished'));
      assert.equal(ending.labels.next, t('chapter.chapter-03'));
      assert.equal(ending.labels.copy, t('chapter.endCopy'));
      assert.notEqual(ending.labels.copy, t('chapter.transitionCopy'));
    }
    // Chapter I can still be seen again on its own, with its own words.
    const first = dueFor(2, 'chapter-01');
    assert.deepEqual([first.finished.id, first.next.id], ['chapter-01', 'chapter-02']);
    assert.equal(
      chapterEnding({
        due: first,
        celebration: EXPANSION_CONTENT.celebration('chapter-01'),
        t: translator('fr'),
      }).labels.copy,
      translator('fr')('chapter.transitionCopy'),
    );
  });

  test(
    'a published chapter that is followed ends with its scene',
    { skip: published.length < 2 },
    () => {
      const due = dueFor(3, 'chapter-03');
      assert.deepEqual(
        [due.finished.id, due.next.id, due.pack.id, due.finale, due.constellations],
        ['chapter-03', 'chapter-04', 'expansion-c04-p01', false, 100],
      );
      const celebration = EXPANSION_CONTENT.celebration('chapter-03');
      const ending = chapterEnding({ due, celebration, t: translator('fr'), adventureName: 'A' });
      assert.deepEqual(ending.theme, { scene: 'parade', sound: 'kazoo', finale: false });
      assert.equal(ending.labels.finished, translator('fr')('chapter.chapter-03Finished'));
      assert.equal(ending.labels.next, translator('fr')('chapter.chapter-04'));
      assert.equal(ending.labels.copy, celebration.chapterEnd.closing);
      // The chapter still being played is not announced.
      assert.equal(dueFor(3, 'chapter-04'), null);
    },
  );

  test('every constellation and adventure of a published chapter has its ending', () => {
    for (const number of published) {
      const chapter = CHAPTERS.find((entry) => entry.number === number);
      const celebration = EXPANSION_CONTENT.celebration(chapter.id);
      const packs = CONTENT_PACKS.filter((pack) => pack.skyId === chapter.skyId);
      assert.equal(packs.length, 10);
      for (const pack of packs) {
        const adventure = celestialEnding({ celebration, kind: 'adventure', packId: pack.id });
        assert.ok(adventure.fresco && adventure.line, pack.id);
        for (const constellationId of pack.constellationIds)
          assert.ok(
            celestialEnding({ celebration, kind: 'constellation', constellationId }).gesture,
            constellationId,
          );
      }
    }
  });
}
