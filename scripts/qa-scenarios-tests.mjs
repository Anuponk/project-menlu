// QA scenarios (administration menu): prepared local profiles for acceptance tests.
// Nothing here reaches an account or the server; simulated Premium needs the
// administrator capability.
import { gameScreenSource } from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  QA_CHAPTER_MOMENTS,
  QA_SCENARIOS,
  QA_SCENARIO_KEY,
  qaChapterScenario,
  qaChapterScenarios,
  qaScenarioSeenChapters,
  activeQaScenario,
  installQaScenario,
  isQaScenario,
  qaScenarioPremium,
  qaScenarioProgress,
} from '../src/campaign/qa-scenarios.js';
import {
  canonicalQuestList,
  canonicalCampaignQuestDecision,
} from '../src/campaign/canonical-quests.js';
import {
  CONTENT_PACKS,
  REAL_SKY_PACKS,
  PREMIUM_PACK_IDS,
  withPremiumPacks,
} from '../src/campaign/content.js';
import { CHAPTERS, chapterTransitionDue, earnedChaptersMap } from '../src/campaign/chapters.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

assert.deepEqual(QA_SCENARIOS, ['chapter-end-premium', 'chapter-end-standard']);
assert.equal(qaScenarioPremium('chapter-end-premium'), true);
assert.equal(qaScenarioPremium('chapter-end-standard'), false);
assert.equal(qaScenarioPremium('anything'), false);
assert.equal(isQaScenario('__proto__'), false);
assert.equal(qaScenarioProgress('unknown'), null);

const realPacks = new Set(REAL_SKY_PACKS.map((pack) => pack.id));
const real = canonicalQuestList().filter((q) => realPacks.has(q.packId));
const last = real.at(-1);
const solved = (progress, q) =>
  q.legacyIndex !== null
    ? !!progress.solved[q.legacyIndex]
    : !!progress.canonicalQuestState[q.id]?.solved;
for (const id of QA_SCENARIOS) {
  const progress = qaScenarioProgress(id);
  assert.equal(real.filter((q) => solved(progress, q)).length, real.length - 1, id);
  assert.equal(solved(progress, last), false, 'the last quest of Adventure 9 is left to play');
  assert.equal(
    canonicalQuestList().filter((q) => !realPacks.has(q.packId) && solved(progress, q)).length,
    0,
    'nothing of Chapter II is solved',
  );
  // The last quest is the one to play; the profile itself owns no Premium Adventure.
  const context = { entitlements: [], signedIn: true, cloudReady: true };
  assert.equal(canonicalCampaignQuestDecision(last, progress, context).status, 'ready');
  const next = canonicalQuestList().find((q) => !realPacks.has(q.packId));
  assert.equal(canonicalCampaignQuestDecision(next, progress, context).status, 'pack-locked');
  const done = structuredClone(progress);
  if (last.legacyIndex !== null) done.solved[last.legacyIndex] = 1;
  else done.canonicalQuestState[last.id] = { solved: true };
  assert.equal(
    canonicalCampaignQuestDecision(next, done, {
      ...context,
      entitlements: withPremiumPacks([], qaScenarioPremium(id)),
    }).status,
    qaScenarioPremium(id) ? 'ready' : 'pack-locked',
    id,
  );
  for (const pack of PREMIUM_PACK_IDS)
    assert.equal(progress.legacyAdventureAccess.includes(pack), false);
}

// Installing writes QA keys only.
const store = new Map([['lumenProgressV1', '{"real":1}']]);
const storage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
};
assert.equal(installQaScenario(storage, null), false);
assert.equal(installQaScenario(storage, 'nope'), false);
assert.equal(store.size, 1);
assert.equal(activeQaScenario(storage), null);
assert.equal(installQaScenario(storage, 'chapter-end-standard'), true);
assert.equal(store.get('lumenProgressV1'), '{"real":1}');
assert.equal(activeQaScenario(storage), 'chapter-end-standard');
for (const key of store.keys())
  assert.ok(key === 'lumenProgressV1' || key.startsWith('lumenQa'), key);
assert.equal(QA_SCENARIO_KEY.startsWith('lumenQa'), true, 'the QA reset clears the scenario');
store.set(QA_SCENARIO_KEY, 'forged');
assert.equal(activeQaScenario(storage), null);

// The game: simulated Premium needs the capability, the buttons too, and the chapter
// « seen » mark of a scenario stays in the QA profile.
const screen = gameScreenSource();
assert.ok(
  screen.includes(
    'function qaPremiumSimulated(){return qaActive&&qaScenarioPremium(qaScenario)&&hasInternalCapability("analytics_cockpit")}',
  ),
);
assert.ok(
  screen.includes(
    'for(const button of document.querySelectorAll("[data-qa-scenario]"))button.hidden=!authorized;',
  ),
);
assert.ok(screen.includes("(qaActive?'lumenQa':'')+chapterSeenKey(id,owner)"));
assert.ok(screen.includes('if(!lumenUser||qaActive)return;'), 'no purchase starts in QA');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const id of QA_SCENARIOS) assert.ok(html.includes(`data-qa-scenario="${id}" hidden`), id);

// #1266: four prepared moments per published chapter from II, Premium simulated.
const chapterScenarios = qaChapterScenarios();
const fromTwo = CHAPTERS.filter((chapter) => chapter.number >= 2);
assert.deepEqual(
  chapterScenarios.map((scenario) => scenario.id),
  fromTwo.flatMap((chapter) =>
    QA_CHAPTER_MOMENTS.map(
      (moment) => 'chapter-' + String(chapter.number).padStart(2, '0') + '-' + moment,
    ),
  ),
);
for (const id of ['chapter-01-end', 'chapter-11-end', 'chapter-02-finish', 'chapter-2-end', null])
  assert.equal(qaChapterScenario(id), null, String(id));
// A chapter that is not published has no scenario, whatever the address says.
const unpublished = [3, 4, 5, 6, 7, 8, 9, 10].find(
  (number) => !CHAPTERS.some((chapter) => chapter.number === number),
);
if (unpublished) {
  const id = 'chapter-' + String(unpublished).padStart(2, '0') + '-end';
  assert.equal(isQaScenario(id), false);
  assert.equal(qaScenarioProgress(id), null);
  assert.equal(installQaScenario(storage, id), false);
}
const skyOfPack = new Map(CONTENT_PACKS.map((pack) => [pack.id, pack.skyId]));
const numberOfSky = new Map(CHAPTERS.map((chapter) => [chapter.skyId, chapter.number]));
const everyQuest = canonicalQuestList();
const numberOf = (quest) => numberOfSky.get(skyOfPack.get(quest.packId));
const wholeModel = {
  skies: CHAPTERS.map((chapter) => ({
    id: chapter.skyId,
    packs: CONTENT_PACKS.filter((pack) => pack.skyId === chapter.skyId),
  })),
};
const premium = { entitlements: withPremiumPacks([], true), signedIn: true, cloudReady: true };
for (const scenario of chapterScenarios) {
  const { id, chapter, moment } = scenario;
  assert.equal(isQaScenario(id), true, id);
  assert.equal(qaScenarioPremium(id), true, id);
  const progress = qaScenarioProgress(id);
  const own = everyQuest.filter((quest) => numberOf(quest) === chapter.number);
  assert.ok(
    everyQuest
      .filter((quest) => numberOf(quest) < chapter.number)
      .every((q) => solved(progress, q)),
    id + ': every earlier chapter is finished',
  );
  assert.ok(
    everyQuest
      .filter((quest) => numberOf(quest) > chapter.number)
      .every((q) => !solved(progress, q)),
    id + ': nothing of a later chapter',
  );
  const scope =
    moment === 'start'
      ? []
      : moment === 'constellation'
        ? own.filter((quest) => quest.constellationId === own[0].constellationId)
        : moment === 'adventure'
          ? own.filter((quest) => quest.packId === own[0].packId)
          : own;
  const done = own.filter((quest) => solved(progress, quest));
  assert.equal(done.length, Math.max(0, scope.length - 1), id);
  if (moment === 'constellation') assert.equal(done.length, 9, id);
  // The quest left to play is the one that triggers the ending, and it can be played.
  const target = moment === 'start' ? own[0] : scope.at(-1);
  assert.equal(solved(progress, target), false, id);
  assert.equal(canonicalCampaignQuestDecision(target, progress, premium).status, 'ready', id);
  for (const pack of PREMIUM_PACK_IDS)
    assert.equal(progress.legacyAdventureAccess.includes(pack), false, id);
  // Announcements: the start shows the ending of the chapter before, the others none
  // until the last quest of the chapter is won.
  const seenChapters = qaScenarioSeenChapters(id);
  assert.deepEqual(
    seenChapters,
    CHAPTERS.filter((entry) => entry.number <= chapter.number - (moment === 'start' ? 2 : 1)).map(
      (entry) => entry.id,
    ),
    id,
  );
  const due = (state) =>
    chapterTransitionDue({
      model: earnedChaptersMap(wholeModel, state, everyQuest),
      progress: state,
      quests: everyQuest,
      seen: (chapterId) => seenChapters.includes(chapterId),
    });
  const announced = due(progress);
  if (moment === 'start') {
    assert.equal(announced.finished.number, chapter.number - 1, id);
    assert.equal(announced.next.id, chapter.id, id);
  } else assert.equal(announced, null, id);
  if (moment === 'end') {
    const finished = structuredClone(progress);
    finished.canonicalQuestState[target.id] = { solved: true, version: 3, badges: {} };
    const after = due(finished);
    const next = CHAPTERS.find((entry) => entry.number === chapter.number + 1);
    if (next || chapter.finale) {
      assert.equal(after.finished.id, chapter.id, id);
      assert.equal(after.finale, !!chapter.finale && !next, id);
    } else assert.equal(after, null, id + ': no chapter to announce yet');
  }
}
assert.deepEqual(qaScenarioSeenChapters('chapter-end-premium'), []);
assert.equal(installQaScenario(storage, 'chapter-02-constellation'), true);
assert.equal(activeQaScenario(storage), 'chapter-02-constellation');
for (const key of store.keys())
  assert.ok(key === 'lumenProgressV1' || key.startsWith('lumenQa'), key);
assert.ok(screen.includes('if(qaSeenChapters.includes(id))return true;'));
assert.ok(html.includes('id="qaChapterScenarios" class="qa-chapter-scenarios" hidden'));

// The same checks with every staged chapter that has audited grids seen as published.
if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  const ready = [];
  for (const number of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const grids = new URL(
      '../content/generated/expansion/chapter-' + String(number).padStart(2, '0') + '-grids.json',
      import.meta.url,
    );
    if (!fs.existsSync(grids)) break;
    ready.push(number);
  }
  if (ready.length) {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const run = spawnSync(
      process.execPath,
      ['--import', './scripts/expansion-published-loader.mjs', fileURLToPath(import.meta.url)],
      {
        cwd: root,
        env: { ...process.env, LUMEN_EXPANSION_PREVIEW: ready.join(',') },
        stdio: 'inherit',
      },
    );
    assert.equal(run.status, 0, 'with chapters ' + ready.join(', ') + ' previewed');
  }
} else {
  assert.ok(chapterScenarios.length > 4, 'the previewed chapters have their scenarios');
}

console.log(
  'qa-scenarios-tests passed' +
    (process.env.LUMEN_EXPANSION_PREVIEW
      ? ' (chapters ' + process.env.LUMEN_EXPANSION_PREVIEW + ' previewed)'
      : ''),
);
