// QA scenarios (administration menu): prepared local profiles for acceptance tests.
// Nothing here reaches an account or the server; simulated Premium needs the
// administrator capability.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  QA_SCENARIOS,
  QA_SCENARIO_KEY,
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
import { REAL_SKY_PACKS, PREMIUM_PACK_IDS, withPremiumPacks } from '../src/campaign/content.js';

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
const screen = fs.readFileSync(new URL('../src/ui/game-screen.js', import.meta.url), 'utf8');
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

console.log('qa-scenarios-tests passed');
