// #1333: the result screen draws a fully mastered constellation in gold. Run by
// `victory-layout-browser-tests.mjs`. Synthetic QA saves only: every quest of one
// constellation is mastered, except what each case leaves to earn.
import assert from 'node:assert/strict';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { CONTENT_PACKS } from '../src/campaign/content.js';
import { acknowledgeLearningMilestones, revealVictoryResults } from './cdp-client.mjs';

const GOLD = 'rgb(244, 207, 120)';
const ALL = { autonomy: true, speed: true, noError: true, mastery: true };
const SOLVE = `document.getElementById('attemptMask')?.click();(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`;
const DRAWING = `(()=>{const host=document.getElementById('skyReveal'),svg=host.querySelector('#skyRevealCanvas svg'),lines=[...svg.querySelectorAll('.sky-line.on')],running=svg.getAnimations({subtree:true}).map(a=>a.animationName);
 return {mastery:svg.dataset.mastery??null,strokes:[...new Set(lines.map(e=>getComputedStyle(e).stroke))],lines:lines.length,
  name:document.getElementById('skyRevealName').textContent,kicker:document.getElementById('skyRevealKicker').textContent,celestial:host.dataset.celestial??null,
  halo:svg.querySelectorAll('.mastery-halo').length,bursts:svg.querySelectorAll('.mastery-burst').length,
  gilding:running.some(n=>n==='mastery-gild-line'),gleaming:running.includes('mastery-gleam'),moving:running.some(n=>/^mastery-/.test(n)),
  scroll:document.documentElement.scrollWidth<=innerWidth}})()`;

// The constellation of an ordinary quest, and that quest: the one each case plays.
export function goldScene(legacyIndex = 20) {
  const quests = canonicalQuestList();
  const played = quests.find((quest) => quest.legacyIndex === legacyIndex);
  return { played, members: quests.filter((quest) => quest.constellationId === played.constellationId) };
}

// `missing`: badges the played quest does not hold yet; `unsolved`: it was never won;
// `other`: another quest of the constellation still has a badge to earn.
export function goldProfile({ missing = ['mastery'], unsolved = false, other = false } = {}) {
  const { played, members } = goldScene();
  const profile = {
    catalogueOrigin: 3,
    badges: {},
    stars: {},
    challenges: {},
    solved: {},
    performances: {},
    canonicalQuestState: {},
    shards: 7,
    xp: 123,
    legacyAdventureAccess: CONTENT_PACKS.map((pack) => pack.id),
    autoCrossUnlockSeen: 1,
    fullBadgeIntroSeen: 1,
    speedBadgeIntroSeen: 1,
  };
  const spared = other ? members.find((quest) => quest !== played) : null;
  for (const quest of canonicalQuestList()) {
    if (quest.ordinal > played.ordinal && !members.includes(quest)) continue;
    if (unsolved && quest === played) continue;
    const badges = members.includes(quest) ? { ...ALL } : {};
    if (quest === played) for (const key of missing) delete badges[key];
    if (quest === spared) delete badges.speed;
    if (quest.legacyIndex === null) profile.canonicalQuestState[quest.id] = { solved: true, badges, stars: 1 };
    else {
      profile.solved[quest.legacyIndex] = 1;
      profile.performances[quest.legacyIndex] = { version: 3, badges };
    }
  }
  return profile;
}

export async function verifyMasteredGold({ send, evaluate, until, shot = null }) {
  const { played } = goldScene();
  const results = [];
  async function win(options, { reduced = false } = {}) {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }],
    });
    const seed = `localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(goldProfile(options)))});for(const k of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenTutorialSeen','lumenSkyTourSeen'])localStorage.setItem(k,'1');localStorage.setItem('lumenOnboardingV1:guest','{"auto":true}');localStorage.setItem('lumenSound','off');`;
    const fixture = await send('Page.addScriptToEvaluateOnNewDocument', { source: seed });
    const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
    url.searchParams.set('qa', 'new');
    await send('Page.navigate', { url: url.href });
    await until('!!window.lumenDiagnostics');
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
    await acknowledgeLearningMilestones(evaluate);
    await evaluate(`lumenDiagnostics.setupQuest(${played.legacyIndex});` + SOLVE);
    await until('!document.getElementById("skyReveal").hidden');
    return evaluate(DRAWING);
  }
  const settled = async () => {
    await until(`!document.querySelector('#skyRevealCanvas svg').getAnimations({subtree:true}).some(a=>a.playState==='running'&&/^mastery-/.test(a.animationName))`);
    return evaluate(DRAWING);
  };

  // The victory that earns the last missing badge turns the drawing to gold, once.
  const arrival = await win({});
  assert.deepEqual(
    [arrival.mastery, arrival.celestial, arrival.name, arrival.halo, arrival.gilding, arrival.scroll],
    ['arrival', null, 'Constellation maîtrisée', 1, true, true],
    JSON.stringify(arrival),
  );
  assert(arrival.bursts > 0 && arrival.bursts <= 12, 'a few sparks only');
  if (shot) await shot('arrival');
  const gold = await settled();
  assert(gold.lines > 0);
  assert.deepEqual(gold.strokes, [GOLD], 'the whole drawing stays gold');
  if (shot) await shot('gold');

  // Played again: still gold, one soft wave, never announced a second time.
  await revealVictoryResults(evaluate);
  await evaluate(`document.getElementById('skyRevealRetry').click()`);
  await until('document.getElementById("skyReveal").hidden');
  await evaluate(`document.getElementById('replayCooldownModal')?.hidden===false&&document.getElementById('replayCooldownPlay').click()`);
  await evaluate(SOLVE);
  await until('!document.getElementById("skyReveal").hidden');
  const again = await evaluate(DRAWING);
  assert.deepEqual(
    [again.mastery, again.name, again.halo, again.gleaming],
    ['gleam', 'Constellation maîtrisée', 0, true],
    JSON.stringify(again),
  );
  assert.deepEqual((await settled()).strokes, [GOLD]);

  // One badge left on another quest: nothing is gold and nothing says mastered.
  const partial = await win({ other: true });
  assert.deepEqual([partial.mastery, partial.name, partial.moving], [null, 'Ta constellation et tes badges', false]);
  assert(!partial.strokes.includes(GOLD), 'a constellation with a badge to earn is not gold');

  // The last quest won and mastered at once: the awakened constellation is gold too.
  const awakened = await win({ unsolved: true });
  assert.deepEqual(
    [awakened.celestial, awakened.mastery, awakened.kicker, awakened.halo],
    ['constellation', 'arrival', 'Constellation maîtrisée', 1],
    JSON.stringify(awakened),
  );
  assert.deepEqual(awakened.strokes, [GOLD]);
  if (shot) await shot('awakened');

  // Reduced motion: the same gold at once, without any movement.
  const calm = await win({}, { reduced: true });
  assert.deepEqual([calm.mastery, calm.strokes, calm.moving], ['arrival', [GOLD], false], JSON.stringify(calm));
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  results.push({ masteredGold: ['arrival', 'gleam', 'partial', 'awakened', 'reduced-motion'] });
  return results;
}
