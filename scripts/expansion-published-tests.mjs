// Chapters III to X seen as published (#1266), end to end in the real game model, without
// publishing anything: this file runs itself again under the preview loader, which
// answers the publication switch with the staged chapters that have audited grids.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  EXPANSION_FILES,
  expansionPublicationFiles,
  expansionPublicationState,
  revisionQuests,
} from './publish-expansion.mjs';

const exists = (path) => fs.existsSync(new URL(path, import.meta.url));
// Every chapter from III that already has its audited grids, without a gap.
const ready = [];
for (const chapter of [3, 4, 5, 6, 7, 8, 9, 10]) {
  if (
    !exists(
      '../content/generated/expansion/chapter-' + String(chapter).padStart(2, '0') + '-grids.json',
    )
  )
    break;
  ready.push(chapter);
}

if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  test('in the repository the switch is closed, or open on the eight chapters, and its three files agree', () => {
    // Before the grouped opening nothing is published; after it, the eight chapters
    // together and never some of them.
    const state = expansionPublicationState();
    const chapters = state.open ? [3, 4, 5, 6, 7, 8, 9, 10] : [];
    assert.deepEqual(state, { open: state.open, chapters, revision: state.open ? 6 : 5 });
    // Building the same state again writes the same three files: it is reproducible.
    const built = expansionPublicationFiles({ chapters });
    for (const key of Object.keys(EXPANSION_FILES))
      assert.equal(
        JSON.stringify(built[key], null, 1) + '\n',
        fs.readFileSync(new URL('../' + EXPANSION_FILES[key], import.meta.url), 'utf8'),
        EXPANSION_FILES[key],
      );
  });

  test('a preview extends the current revision and never rewrites an earlier one', () => {
    // A preview always starts from the closed history, whether the switch is open or not.
    const before = expansionPublicationFiles({ chapters: [] }).history;
    assert.equal(before.current, 5);
    const { history, publication, play } = expansionPublicationFiles({ chapters: ready });
    assert.equal(history.current, 6);
    assert.deepEqual(history.catalogues.slice(0, -1), before.catalogues);
    assert.deepEqual(
      { ...history.catalogues.at(-1), digest: null },
      { revision: 6, extends: 5, expansion: { chapters: ready }, digest: null },
    );
    const quests = revisionQuests(history, 6);
    const earlier = revisionQuests(history, 5);
    assert.deepEqual(quests.slice(0, earlier.length), earlier);
    assert.equal(quests.length, earlier.length + 1000 * ready.length);
    assert.deepEqual(
      quests.map((quest) => quest.ordinal),
      quests.map((_, index) => index + 1),
    );
    assert.equal(new Set(quests.map((quest) => quest.id)).size, quests.length);
    assert.equal(
      history.catalogues.at(-1).digest,
      createHash('sha256').update(JSON.stringify(quests)).digest('hex'),
    );
    assert.equal(publication.revision, 6);
    assert.equal(play.chapters.length, ready.length);
    // A chapter without audited grids cannot be opened, and chapters cannot be skipped.
    if (ready.length < 8)
      assert.throws(
        () => expansionPublicationFiles({ chapters: [...ready, ready.at(-1) + 1] }),
        /no staged grids/,
      );
    assert.throws(
      () => expansionPublicationFiles({ chapters: [4] }),
      /follow each other from III|expansion-publication-order/,
    );
  });

  test('the game model with the staged chapters published', () => {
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
  const chapters = process.env.LUMEN_EXPANSION_PREVIEW.split(',').map(Number);
  const added = 1000 * chapters.length;
  const {
    canonicalQuestById,
    canonicalQuestCount,
    canonicalQuestList,
    canonicalCampaignQuestDecision,
    canonicalCampaignComplete,
    canonicalScopeProgress,
    canonicalPackQuests,
    canonicalConstellationQuests,
    realSkyQuestList,
  } = await import('../src/campaign/canonical-quests.js');
  const {
    CONTENT_PACKS,
    CONTENT_CONSTELLATIONS,
    PREMIUM_PACK_IDS,
    contentMapModel,
    withPremiumPacks,
  } = await import('../src/campaign/content.js');
  const { CHAPTERS, chapterTransitionDue, earnedChaptersMap } = await import(
    '../src/campaign/chapters.js'
  );
  const { currentCatalogueOrigin, catalogueOrigin, pastCatalogues, originQuests } = await import(
    '../src/campaign/catalogue-origin.js'
  );
  const { acknowledgeCanonicalVictory, questIsCompleted, canonicalCompletionCount } = await import(
    '../src/persistence/canonical-progress.js'
  );
  const quests = canonicalQuestList();
  const solvedAll = (list) => ({
    solved: Object.fromEntries(
      list.filter((q) => q.legacyIndex !== null).map((q) => [q.legacyIndex, true]),
    ),
    performances: {},
    canonicalQuestState: Object.fromEntries(
      list.filter((q) => q.legacyIndex === null).map((q) => [q.id, { solved: true }]),
    ),
  });
  const two = (n) => String(n).padStart(2, '0');

  test('the catalogue holds the new quests after the published ones, which keep their places', () => {
    assert.equal(canonicalQuestCount(), 1880 + added);
    assert.equal(currentCatalogueOrigin, 6);
    assert.deepEqual(
      quests.map((quest) => quest.ordinal),
      quests.map((_, index) => index + 1),
    );
    assert.equal(quests[1879].id.startsWith('expansion-'), false);
    assert.equal(quests[1880].id, 'expansion-c03-p01-k01-q01');
    assert.equal(realSkyQuestList().length, 880, 'the Real Sky is still the campaign');
    // Rewards follow the rule of every other quest; nothing is special-cased.
    const tenth = canonicalQuestById('expansion-c03-p01-k01-q10');
    assert.deepEqual(
      [tenth.position, tenth.legacyIndex, tenth.packId],
      [10, null, 'expansion-c03-p01'],
    );
    assert.ok(tenth.rewards && Number.isInteger(tenth.rewards.stars));
  });

  test('the quests of an adventure or a constellation are those of the whole list, in order', () => {
    // The screens read them from an index instead of filtering 9,880 quests per card.
    const packs = new Set(quests.map((q) => q.packId));
    const constellations = new Set(quests.map((q) => q.constellationId));
    for (const id of packs)
      assert.deepEqual(
        canonicalPackQuests(id),
        quests.filter((q) => q.packId === id),
        id,
      );
    for (const id of constellations)
      assert.deepEqual(
        canonicalConstellationQuests(id),
        quests.filter((q) => q.constellationId === id),
        id,
      );
    assert.deepEqual(canonicalPackQuests('unknown'), []);
    assert.deepEqual(canonicalConstellationQuests('unknown'), []);
    const copy = canonicalPackQuests('expansion-c03-p01');
    copy.length = 0;
    assert.equal(canonicalPackQuests('expansion-c03-p01').length, 100, 'a copy, not the index');
  });

  test('every grid of a published chapter is the audited one, decoded on demand', () => {
    for (const chapter of chapters) {
      const staged = JSON.parse(
        fs.readFileSync(
          new URL(
            '../content/generated/expansion/chapter-' + two(chapter) + '-grids.json',
            import.meta.url,
          ),
          'utf8',
        ),
      ).quests;
      for (const expected of staged) {
        const quest = canonicalQuestById(expected.id);
        assert.deepEqual(
          [quest.size, quest.reg, quest.sol, quest.family, quest.audit, quest.logical],
          [
            expected.size,
            expected.reg,
            expected.sol,
            expected.family,
            expected.audit,
            expected.logical,
          ],
          expected.id,
        );
        assert.equal(quest.difficulty.version, 'lumen-logic-v1');
        assert.ok(['Difficile', 'Expert', 'Maître'].includes(quest.difficulty.label));
      }
    }
  });

  test('the content model: one chapter, one sky, ten Premium adventures per published chapter', () => {
    assert.deepEqual(
      CHAPTERS.map((chapter) => chapter.number),
      [1, 2, ...chapters],
    );
    assert.equal(CONTENT_PACKS.length, 19 + 10 * chapters.length);
    assert.equal(CONTENT_CONSTELLATIONS.length, 188 + 100 * chapters.length);
    assert.equal(PREMIUM_PACK_IDS.length, 10 + 10 * chapters.length);
    for (const pack of CONTENT_PACKS.filter((entry) => entry.id.startsWith('expansion-')))
      assert.equal(quests.filter((quest) => quest.packId === pack.id).length, 100, pack.id);
  });

  test('a chapter appears only once the chapter before it is finished, and is then announced', () => {
    const model = contentMapModel([]);
    const upTo = (number) =>
      solvedAll(
        quests.filter((quest) => {
          const pack = CONTENT_PACKS.find((entry) => entry.id === quest.packId);
          const chapter = CHAPTERS.find((entry) => entry.skyId === pack.skyId);
          return chapter.number <= number;
        }),
      );
    const skies = (progress) =>
      earnedChaptersMap(model, progress, quests).skies.map((sky) => sky.id);
    assert.deepEqual(skies({}), ['real-sky']);
    assert.deepEqual(skies(upTo(1)), ['real-sky', 'imaginary-sky']);
    assert.deepEqual(skies(upTo(2)), ['real-sky', 'imaginary-sky', 'expansion-sky-03']);
    // One quest of Chapter II missing: Chapter III stays out of the map entirely.
    const almost = upTo(2);
    delete almost.canonicalQuestState[quests[1879].id];
    assert.deepEqual(skies(almost), ['real-sky', 'imaginary-sky']);
    const due = chapterTransitionDue({
      model: earnedChaptersMap(model, upTo(2), quests),
      progress: upTo(2),
      quests,
      seen: (id) => id === 'chapter-01',
    });
    assert.deepEqual(
      [due.finished.id, due.next.id, due.pack.id, due.constellations],
      ['chapter-02', 'chapter-03', 'expansion-c03-p01', 100],
    );
    assert.equal(canonicalCampaignComplete(upTo(1)), true, 'the campaign is still the Real Sky');
  });

  test('access is the one of Chapter II: Premium opens it, a started adventure stays open', () => {
    const progress = solvedAll(quests.slice(0, 1880));
    const first = canonicalQuestById('expansion-c03-p01-k01-q01');
    const context = { signedIn: true, cloudReady: true };
    assert.equal(
      canonicalCampaignQuestDecision(first, progress, { ...context, entitlements: [] }).status,
      'pack-locked',
    );
    assert.deepEqual(
      canonicalCampaignQuestDecision(first, progress, {
        ...context,
        entitlements: withPremiumPacks([], true),
      }),
      { status: 'ready', reason: 'sequential' },
    );
    const second = canonicalQuestById('expansion-c03-p01-k01-q02');
    assert.equal(
      canonicalCampaignQuestDecision(second, progress, {
        ...context,
        entitlements: withPremiumPacks([], true),
      }).status,
      'prerequisite',
    );
    // A victory is recorded like any stable quest, once.
    const won = acknowledgeCanonicalVictory(progress, first.id, {
      badges: { autonomy: true },
      performance: { seconds: 61 },
      stars: first.rewards.stars,
    });
    assert.equal(won.newlyCompleted, true);
    assert.equal(questIsCompleted(won.profile, first.id), true);
    assert.equal(canonicalCompletionCount(won.profile), 1881);
    assert.equal(
      acknowledgeCanonicalVictory(won.profile, first.id, { badges: {} }).newlyCompleted,
      false,
    );
    assert.equal(
      canonicalCampaignQuestDecision(second, won.profile, { ...context, entitlements: [] }).status,
      'ready',
      'a started adventure stays open without Premium',
    );
    assert.deepEqual(
      canonicalScopeProgress(won.profile, { constellationId: 'expansion-c03-p01-k01' }),
      {
        total: 10,
        completed: 1,
        complete: false,
        badges: { autonomy: 1, speed: 0, noError: 0, mastery: 0 },
        mastered: false,
      },
    );
  });

  test('titles and names are in the three languages, under the keys the screens already use', async () => {
    const { locales } = await import('../src/ui/i18n.js');
    const { constellationDisplayName } = await import('../src/campaign/constellation-facts.js');
    const { adventureDisplayName } = await import('../src/ui/adventure-copy.js');
    for (const language of ['fr', 'en', 'es']) {
      const messages = locales[language].messages;
      const t = (key) => messages[key];
      for (const chapter of CHAPTERS.filter((entry) => entry.expansion)) {
        assert.match(t(chapter.titleKey), / (III|IV|V|VI|VII|VIII|IX|X) · \S/);
        assert.match(t(chapter.shortKey), / (III|IV|V|VI|VII|VIII|IX|X)$/);
        assert.ok(t(chapter.titleKey + 'Finished').length > t(chapter.titleKey).length);
      }
      const names = new Set();
      for (const pack of CONTENT_PACKS.filter((entry) => entry.id.startsWith('expansion-')))
        names.add(adventureDisplayName(pack, t));
      assert.equal(names.size, 10 * chapters.length, language);
      const constellations = new Set(
        CONTENT_CONSTELLATIONS.filter((entry) => entry.id.startsWith('expansion-')).map((entry) =>
          constellationDisplayName(entry.id, t, null),
        ),
      );
      assert.equal(constellations.size, 100 * chapters.length, language);
      assert.equal(constellations.has(undefined) || constellations.has(null), false);
    }
    assert.equal(locales.en.messages['adventure.expansion-c03-p01'], 'Wacky Animals');
    assert.equal(locales.fr.messages['chapter.chapter-03Short'], 'Chapitre III');
    // The finished title of Chapter II exists: its end now announces Chapter III.
    for (const language of ['fr', 'en', 'es'])
      assert.ok(locales[language].messages['chapter.imaginarySkyFinished']);
  });

  test('a profile of the previous catalogue stays valid and keeps its origin', () => {
    const veteran = { ...solvedAll(quests.slice(0, 1880)), catalogueOrigin: 5 };
    assert.equal(catalogueOrigin(veteran), 5);
    assert.equal(originQuests(veteran).length, 1880);
    assert.deepEqual(
      pastCatalogues(veteran).map((list) => list.length),
      [1880],
    );
    assert.equal(canonicalCompletionCount(veteran), 1880);
    assert.equal(catalogueOrigin({}), 6, 'a new profile starts on the current catalogue');
  });
}
