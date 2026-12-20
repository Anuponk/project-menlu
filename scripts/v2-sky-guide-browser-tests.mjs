// #1241 · Real page: « Bienvenue dans Mon ciel » for a new guest. The inline help sits
// in the first constellation card above the quest numbers and points at the real 1;
// « Passer », reload, a first visit after several quests (next quest pointed at, badges
// hint deferred), a player who knew Mon ciel, the voluntary replay from Aide et support,
// the real quest 1 (row → column → corners order, help that never starts the clock),
// then the return after victory with 2 pointed out once. FR/EN/ES, small screen, 200 %.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, openV2Constellation } from './cdp-client.mjs';
import { skyDriver } from './v2-sky-driver.mjs';
import { learningStep } from '../src/game/learning.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { chapterSeenKey } from '../src/campaign/chapters.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const output = process.argv[2];
const [first, second] = canonicalQuestList().filter(
  (q, _, all) => q.constellationId === all[0].constellationId,
);
const KEY = 'lumenSkyWelcomeV1';
const COPY = {
  fr: { title: 'Bienvenue dans Mon ciel', play: 'Touche le 1 pour jouer ta première quête.', skip: 'Passer' },
  en: { title: 'Welcome to My sky', play: 'Tap 1 to play your first quest.', skip: 'Skip' },
  es: { title: 'Bienvenido a Mi cielo', play: 'Toca el 1 para jugar tu primera misión.', skip: 'Saltar' },
};
const NEXT = 'Ta première quête est terminée. Touche le 2 pour continuer cette constellation.';

async function open({ width = 390, height = 844, mobile = true, locale = 'fr', extra = '', scale = 1 } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: scale });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 1 });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.clear();localStorage.setItem('lumenSound','off');localStorage.setItem('lumenIntroPresentedV1','1');
      localStorage.setItem('lumen.locale',${JSON.stringify(locale)});localStorage.setItem('lumenPushChoice','off');
      localStorage.setItem('lumenInstallLater',String(Date.now()));${extra}`,
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await arrived();
}
async function arrived() {
  for (let i = 0; i < 100 && !(await evaluate('!!window.lumenDiagnostics?.uxArrived?.()')); i++) await sleep(50);
  await sleep(400);
}
const reload = async () => {
  await navigateAndWait({ send, evaluate }, 'Page.reload', { ignoreCache: true });
  await arrived();
};
const sky = () =>
  evaluate(`(()=>{const g=document.getElementById('v2SkyGuide'),row=document.querySelector('#v2Sky .v2-quest-row.is-guided');
    const nav=document.getElementById('v2Nav'),limit=nav&&!nav.hidden?nav.getBoundingClientRect().top:innerHeight;
    const r=row?.getBoundingClientRect(),cx=r?r.left+r.width/2:0,cy=r?r.top+r.height/2:0,hit=r?document.elementFromPoint(cx,cy):null;
    const rows=[...document.querySelectorAll('#v2Sky .v2-quest-row')];
    return {map:!document.getElementById('mapModal').hidden,mode:document.getElementById('v2Sky')?.dataset.mode,
     guide:g?.dataset.guide??null,title:g?.querySelector('.v2-sky-guide-title')?.textContent??null,
     action:g?.querySelector('.v2-sky-guide-action')?.textContent??null,skip:g?.querySelector('.v2-sky-guide-skip')?.textContent??null,
     guideAboveRows:!!g&&!!rows[0]&&!!(g.compareDocumentPosition(rows[0])&Node.DOCUMENT_POSITION_FOLLOWING),
     guided:row?.dataset.questId??null,describedBy:row?.getAttribute('aria-describedby')??null,
     visible:!!r&&r.top>=0&&r.bottom<=limit+1,reachable:!!hit&&(hit===row||row.contains(hit)),
     guidedCount:document.querySelectorAll('#v2Sky .v2-quest-row.is-guided').length,
     buttons:document.querySelectorAll('#v2Sky .v2-sky-guide button').length,
     hint:document.querySelector('.v2-hint')?.dataset.hint??null,stored:localStorage.getItem('${KEY}'),
     states:rows.map(x=>x.dataset.state),
     progress:localStorage.getItem('lumenProgressV1'),solvedFirst:rows.find(x=>x.dataset.questId==='${first.id}')?.dataset.state??null}})()`);
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });

  // 1. New guest, standard portrait, three languages: help above the numbers, the real 1
  // highlighted and visible without scrolling, no second call to action, no stacked hint.
  for (const locale of ['fr', 'en', 'es']) {
    await open({ locale });
    const s = await sky();
    assert.equal(s.map, true, 'The V2 arrival is Mon ciel');
    assert.equal(s.mode, 'compact');
    assert.equal(s.guide, 'welcome', locale + ': the welcome is shown to a new guest');
    assert.equal(s.title, COPY[locale].title);
    assert.equal(s.action, COPY[locale].play);
    assert.equal(s.skip, COPY[locale].skip);
    assert.equal(s.buttons, 1, 'The only extra control is « Passer »: no duplicated play button');
    assert.equal(s.guideAboveRows, true, 'The help sits above the quest numbers');
    assert.equal(s.guided, first.id, 'The real quest 1 button is highlighted');
    assert.equal(s.guidedCount, 1);
    assert.equal(s.describedBy, 'v2SkyGuideAction', 'Screen readers hear the instruction on the real 1');
    assert.equal(s.visible, true, locale + ': the 1 shows without scrolling in standard portrait');
    assert.equal(s.reachable, true, 'The real 1 is not covered');
    assert.equal(s.hint, null, 'No other help is stacked with the welcome');
    // A guest's quests behind the account (7 to 10) are not shown open ahead of the
    // sequence: only the 1 is to play.
    assert.deepEqual(s.states, ['ready', ...Array(9).fill('locked')], locale + ': only quest 1 is open to a new guest');
    if (locale === 'fr' && output) {
      const shot = await send('Page.captureScreenshot');
      fs.writeFileSync(output.replace(/\.json$/, '') + '-welcome-390.png', Buffer.from(shot.data, 'base64'));
    }
  }
  results.push({ welcome: ['fr', 'en', 'es'] });

  // 2. Reload before any choice keeps it; « Passer » ends it without touching progress,
  // and it never comes back on reload.
  await reload();
  assert.equal((await sky()).guide, 'welcome');
  let before = await sky();
  await evaluate("document.querySelector('#v2SkyGuide .v2-sky-guide-skip').click()");
  await sleep(100);
  let after = await sky();
  assert.equal(after.guide, null, '« Passer » closes the help');
  assert.equal(after.stored, 'skipped');
  assert.equal(after.progress, before.progress, '« Passer » changes no progress');
  assert.equal(after.guidedCount, 0);
  assert.equal(
    await evaluate("document.activeElement?.classList.contains('v2-quest-row')"),
    true,
    'Focus lands on the real quest button',
  );
  await reload();
  assert.equal((await sky()).guide, null, 'The welcome never returns after « Passer »');
  results.push({ skip: true, reload: true });

  // 3. Voluntary replay from Mon espace → Aide et support: shown again, progress intact,
  // its « Passer » keeps the stored choice.
  before = await sky();
  await evaluate("document.getElementById('tutorialHelp').click()");
  await sleep(80);
  assert.equal(await evaluate("!document.getElementById('replaySkyWelcome').hidden"), true);
  await evaluate("document.getElementById('replaySkyWelcome').click()");
  await sleep(250);
  after = await sky();
  assert.equal(after.map, true, 'The replay opens Mon ciel');
  assert.equal(after.guide, 'welcome', 'The replay shows the welcome again');
  assert.equal(after.guided, first.id);
  assert.equal(after.progress, before.progress, 'Replaying the welcome resets nothing');
  await evaluate("document.querySelector('#v2SkyGuide .v2-sky-guide-skip').click()");
  await sleep(80);
  after = await sky();
  assert.equal(after.guide, null);
  assert.equal(after.stored, 'skipped', 'The replay does not rewrite the stored choice');
  results.push({ replay: true });

  // 3b. Owner's test (11 December 2026): the replay names the next quest but must also go
  // to it. Chapter I finished and four quests of « Les Abysses » played; the player looks
  // at another adventure of another chapter (then at another constellation of the same
  // adventure with the filter on, then at the very first adventure): the replay opens the
  // chapter, the adventure and the constellation of quest 5 and highlights its real
  // button. No board, no attempt, no clock.
  const all = canonicalQuestList();
  const abyss = all.filter((q) => q.packId === 'imaginary-adventure-10');
  const abyssFirst = abyss.filter((q) => q.constellationId === abyss[0].constellationId);
  const fifth = abyssFirst[4];
  const far = { solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, canonicalQuestState: {},
    daily: { dates: {}, rewards: {} }, challenges: {}, xp: 100, skyScore: 10, skyHistoryVersion: 4, shards: 3, badgesHintSeen: true };
  for (const q of all.slice(0, all.indexOf(fifth))) {
    if (q.legacyIndex === null) far.canonicalQuestState[q.id] = { solved: true, version: 3, badges: {} };
    else far.solved[q.legacyIndex] = 1;
  }
  far.historyBackup = { ...far.solved };
  await open({
    extra: `localStorage.setItem('lumenTutorialSeen','1');localStorage.setItem('lumenV2SkySwipeSeen','1');
      localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(far))});
      for(const key of ${JSON.stringify(['chapter-01', 'chapter-02'].map((id) => chapterSeenKey(id)))})localStorage.setItem(key,'1');`,
  });
  await sleep(600);
  // This profile has no account: since #1365 nothing opens on arrival, and the sky is
  // browsed as by the account that owns such progress.
  assert.equal(
    await evaluate("document.getElementById('accountOptin').hidden&&document.getElementById('accountInvite').hidden"),
    true,
    'no account wall on arrival',
  );
  await sleep(200);
  const place = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky');return {
      chapter:s.querySelector('.v2-sky-back-chapter')?.textContent??'',
      adventure:s.querySelector('.v2-sky-back')?.dataset.adventure??null,
      constellation:s.querySelector('.v2-compact-panel')?.dataset.constellationId??null,
      filter:s.querySelector('.v2-sky-filter')?.getAttribute('aria-pressed')??null,
      board:document.getElementById('mapModal').hidden,attempt:localStorage.getItem('lumenActiveAttemptV1'),
      level:lumenDiagnostics.snapshot().levelIndex,progress:JSON.stringify(lumenDiagnostics.snapshot().progress)}})()`);
  const replayWelcome = async () => {
    await evaluate("document.getElementById('tutorialHelp').click()");
    await sleep(80);
    await evaluate("document.getElementById('replaySkyWelcome').click()");
    await sleep(350);
  };
  const expectTarget = async (from, label) => {
    const [at, s] = [await place(), await sky()];
    assert.equal(s.map, true, label + ': the replay stays in Mon ciel');
    assert.equal(at.board, false, label + ': no board is opened');
    assert.equal(at.adventure, 'imaginary-adventure-10', label + ': the adventure of the next quest is shown');
    assert.match(at.chapter, /Chapitre II\b/, label + ': its chapter is the one in the header');
    assert.equal(at.constellation, fifth.constellationId, label + ': its constellation is the one opened');
    assert.equal(s.guide, 'welcome');
    assert.equal(s.action, 'Touche le 5 pour jouer ta prochaine quête.');
    assert.equal(s.guided, fifth.id, label + ': the real 5 of « Les Abysses » is highlighted');
    assert.equal(s.guidedCount, 1);
    assert.equal(s.visible, true, label + ': the 5 shows without scrolling');
    assert.equal(s.reachable, true, label + ': the real 5 is not covered');
    assert.equal(s.hint, null, label + ': no other help is stacked');
    assert.equal(at.filter, 'false', label + ': every quest of the constellation is listed');
    assert.equal(at.attempt, from.attempt, label + ': no attempt is created, the clock does not start');
    assert.equal(at.level, from.level, label + ': the quest on the board is unchanged');
    assert.equal(at.progress, from.progress, label + ': progress is unchanged');
    assert.equal(
      await evaluate("document.activeElement?.dataset.questId??null"),
      fifth.id,
      label + ': focus is on the real button',
    );
  };
  // From the last adventure of Chapter I (one step back from « Les Abysses »).
  await evaluate("document.querySelector('#v2Nav [data-v2-tab=\"sky\"]')?.click()");
  await sleep(300);
  assert.equal((await sky()).guide, null, 'A player who knew Mon ciel is not welcomed');
  const nav = skyDriver({ evaluate, sleep });
  assert.equal(await nav.stepAdventure(-1, 200), true, 'the card before « Les Abysses »');
  let from = await place();
  assert.equal(from.adventure, 'real-adventure-09', 'Mon ciel shows another adventure');
  assert.match(from.chapter, /Chapitre I\b/, 'of another chapter');
  await replayWelcome();
  await expectTarget(from, 'other chapter');
  if (output) {
    const shot = await send('Page.captureScreenshot');
    fs.writeFileSync(output.replace(/\.json$/, '') + '-replay-abysses-390.png', Buffer.from(shot.data, 'base64'));
  }
  await evaluate("document.querySelector('#v2SkyGuide .v2-sky-guide-skip').click()");
  await sleep(100);
  assert.equal((await sky()).guide, null, '« Passer » closes the replayed help');
  assert.equal((await sky()).stored, null, 'The replay stores nothing for a player who was never welcomed');
  // From another constellation of the same adventure, filter « À maîtriser » on.
  await evaluate("document.querySelector('#v2Sky [data-v2-constellation-step=\"1\"]:not(:disabled)').click()");
  await sleep(150);
  await evaluate("document.querySelector('#v2Sky .v2-sky-filter').click()");
  await sleep(150);
  from = await place();
  assert.equal(from.adventure, 'imaginary-adventure-10');
  assert.notEqual(from.constellation, fifth.constellationId, 'Another constellation of the same adventure');
  await replayWelcome();
  await expectTarget(from, 'other constellation');
  // From the very first adventure of the sky, reached from its card (#1315).
  await evaluate("document.querySelector('#v2SkyGuide .v2-sky-guide-skip').click()");
  assert.equal(await nav.openAdventure('base-real-sky', 100), true);
  from = await place();
  assert.equal(from.adventure, 'base-real-sky');
  await replayWelcome();
  await expectTarget(from, 'first adventure');
  // The highlighted element is the real quest button of the sheet, not a second action.
  assert.equal(
    await evaluate("(()=>{const row=document.querySelector('#v2Sky .v2-quest-row.is-guided');return row.tagName+':'+row.closest('ol')?.className+':'+row.parentElement.value})()"),
    'BUTTON:v2-quest-rows:5',
  );
  results.push({ replayNavigates: fifth.id });

  // 4. Owner's test (9 December 2026): the introduction leads straight to quest 1, and the
  // first visit of Mon ciel may come after several quests played from Jouer. Mon ciel is
  // explained there and the real button of the next quest (here 6) is pointed at.
  const [, , , , , sixth] = canonicalQuestList().filter((q) => q.constellationId === first.constellationId);
  const five = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, 1]));
  const played = JSON.stringify({ solved: five, historyBackup: five, badges: {}, stars: {}, performances: {}, noHint: {},
    daily: { dates: {}, rewards: {} }, challenges: {}, xp: 50, skyScore: 5, skyHistoryVersion: 4, shards: 3 });
  await open({ extra: `localStorage.setItem('lumenTutorialSeen','1');localStorage.setItem('lumenProgressV1',${JSON.stringify(played)});` });
  let later = await sky();
  assert.equal(later.guide, 'welcome', 'The first visit after five quests still explains Mon ciel');
  assert.equal(later.title, COPY.fr.title);
  assert.equal(later.action, 'Touche le 6 pour jouer ta prochaine quête.', 'The next quest is computed, not assumed to be 1');
  assert.equal(later.guided, sixth.id, 'The real 6 is highlighted');
  assert.equal(later.guidedCount, 1);
  assert.deepEqual(
    later.states,
    [...Array(5).fill('solved'), 'ready', ...Array(4).fill('locked')],
    'After five quests the 6 alone is open; the quests behind the account stay locked',
  );
  assert.equal(later.visible, true, 'The 6 shows without scrolling');
  assert.equal(later.hint, null, 'The badges hint waits');
  assert.equal(later.stored, 'seen');
  await reload();
  later = await sky();
  assert.equal(later.guide, 'welcome', 'Shown but not chosen: it stays after a reload');
  // « Passer », then the badges hint: never in the same visit, on a later one.
  await evaluate("document.querySelector('#v2SkyGuide .v2-sky-guide-skip').click()");
  await sleep(150);
  later = await sky();
  assert.equal(later.guide, null);
  assert.equal(later.hint, null, 'No badges hint right after closing the welcome');
  // Another tab, then Mon ciel again.
  await evaluate("document.querySelector('#v2Nav [data-v2-tab=\"social\"]').click()");
  await sleep(300);
  await evaluate("document.querySelector('#v2Nav [data-v2-tab=\"sky\"]').click()");
  for (let i = 0; i < 20 && !(await sky()).hint; i++) await sleep(100);
  assert.equal((await sky()).hint, 'badges', 'The badges hint comes on a later visit of Mon ciel');
  results.push({ firstVisitAfterQuests: sixth.id, badgesHintDeferred: true });

  // 4b. A guest who finished the six discovery quests (#1365: no account wall): the 7 is
  // shown open, with no account offer, and 8 to 10 wait behind it. This historical profile
  // continues its own numbering as an account would, so its constellation is opened.
  const six = { ...five, 5: 1 };
  const sixPlayed = JSON.stringify({ ...JSON.parse(played), solved: six, historyBackup: six });
  await open({ extra: `localStorage.setItem('lumenTutorialSeen','1');localStorage.setItem('lumenProgressV1',${JSON.stringify(sixPlayed)});` });
  assert.equal(
    await evaluate("document.getElementById('accountOptin').hidden&&document.getElementById('accountInvite').hidden"),
    true,
    'no account wall on arrival',
  );
  const seventh = canonicalQuestList().find((q) => q.ordinal === 7);
  assert.equal(await openV2Constellation(evaluate, { constellationId: seventh.constellationId, enter: false }), 'detail');
  await sleep(200);
  const gate = await sky();
  assert.deepEqual(
    gate.states,
    [...Array(6).fill('solved'), 'ready', ...Array(3).fill('locked')],
    'After six quests the 7 is shown open to a guest',
  );
  results.push({ guestPlaysOnInSequence: true });

  // 5. A player who already knew Mon ciel on this device, before this help, is not welcomed.
  await open({ extra: `localStorage.setItem('lumenV2SkySwipeSeen','1');localStorage.setItem('lumenProgressV1',${JSON.stringify(played)});` });
  assert.equal((await sky()).guide, null, 'Mon ciel already known: no welcome');
  results.push({ knownPlayer: true });

  // 6. Small screen and 200 % zoom (half the CSS viewport): help and the real 1 stay reachable.
  for (const view of [
    { width: 320, height: 568, mobile: true },
    { width: 640, height: 400, mobile: false, scale: 2 },
  ]) {
    await open(view);
    await evaluate("document.querySelector('#v2Sky .v2-quest-row.is-guided')?.scrollIntoView({block:'center'})");
    await sleep(120);
    const s = await sky();
    assert.equal(s.guide, 'welcome', 'Welcome at ' + view.width + 'px');
    assert.equal(s.reachable, true, 'The real 1 is reachable at ' + view.width + 'px');
    const skip = await evaluate(`(()=>{const b=document.querySelector('#v2SkyGuide .v2-sky-guide-skip');b.scrollIntoView({block:'center'});
      const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===b||b.contains(hit)})()`);
    assert.equal(skip, true, '« Passer » is reachable at ' + view.width + 'px');
  }
  results.push({ smallScreen: true, zoom200: true });

  // 7. The real 1 opens the real quest 1. Reading the guided help never starts the clock;
  // the first Guardian, then circles row → column → corners, then the lighter help.
  await open();
  await evaluate("document.querySelector('#v2Sky .v2-quest-row.is-guided').click()");
  await sleep(500);
  let snap = await evaluate('lumenDiagnostics.snapshot()');
  assert.equal(await evaluate("document.getElementById('mapModal').hidden"), true, 'The 1 opens the board');
  assert.equal(snap.levelIndex, 0, 'The 1 opens the real quest 1');
  assert.equal(await evaluate(`localStorage.getItem('${KEY}')`), 'started', 'Launching quest 1 ends the welcome');
  for (let i = 0; i < 6; i++) {
    assert.equal(
      await evaluate("JSON.parse(localStorage.getItem('lumenActiveAttemptV1')).state"),
      'READY',
      'Opening and reading the help does not start the clock',
    );
    await evaluate("document.getElementById('learningCoachNext').click()");
    await sleep(40);
  }
  const firstCopy = await evaluate("document.getElementById('scriptedLearnCopy').textContent");
  assert.match(firstCopy, /cercle/, 'The first Guardian speaks of circles');
  assert.doesNotMatch(firstCopy, /croix/i);
  const phases = [];
  const copies = [];
  for (let action = 0; action < 80; action++) {
    snap = await evaluate('lumenDiagnostics.snapshot()');
    if (snap.celebrated) break;
    const step = learningStep(snap.puz, snap.state);
    if (step.phase === 'complete') break;
    phases.push(step.group ? step.phase + ':' + step.group : step.phase);
    copies.push(await evaluate("document.getElementById('scriptedLearnTitle').textContent+' '+document.getElementById('scriptedLearnCopy').textContent"));
    const [r, c] = step.cells[0];
    await evaluate(`document.querySelector('#board .cell[data-row="${r}"][data-col="${c}"]').click()`);
    await sleep(60);
  }
  assert.deepEqual(phases.slice(0, 3), ['place', 'place', 'row'], 'Two taps (circle, Guardian), then its row');
  const firstGuardian = phases.filter((p) => ['row', 'column', 'neighbors', 'territory'].includes(p));
  assert.deepEqual([...new Set(firstGuardian)], ['row', 'column', 'neighbors'], 'Row, then column, then corners');
  const second2 = phases.filter((p) => /^(reuse|drag)/.test(p));
  assert.deepEqual([...new Set(second2)], ['reuse:row', 'drag:row', 'reuse:column', 'reuse:neighbors'], 'Same order on the next Guardian, drag kept');
  assert(phases.some((p) => p.startsWith('practice:')), 'Lighter help on the following Guardians');
  for (const copy of copies) assert.doesNotMatch(copy, /croix/i, 'No « croix » in the tutorial');
  assert(copies.some((copy) => copy.includes('Place un cercle sur les autres cases de cette ligne : elle a déjà son Gardien.')));
  results.push({ quest1: true, phases });

  // 8. Real victory, back in Mon ciel: 1 done, 2 pointed out, no welcome, no stacked hint.
  for (let i = 0; i < 200 && (await evaluate("document.getElementById('skyReveal').hidden")); i++) await sleep(50);
  await evaluate("(()=>{const h=document.getElementById('skyReveal');if(h?.dataset.victoryPhase==='celebration')h.click();document.getElementById('skyRevealSky').click()})()");
  await sleep(700);
  let s = await sky();
  assert.equal(s.map, true, 'The victory returns to Mon ciel');
  assert.equal(s.solvedFirst, 'solved', 'Quest 1 is done');
  assert.equal(s.guide, 'next');
  if (output) {
    const shot = await send('Page.captureScreenshot');
    fs.writeFileSync(output.replace(/\.json$/, '') + '-next-390.png', Buffer.from(shot.data, 'base64'));
  }
  assert.equal(s.action, NEXT);
  assert.equal(s.guided, second.id, 'The real 2 is highlighted');
  assert.equal(s.guidedCount, 1);
  assert.equal(s.hint, null, 'The badges hint is not stacked with this message');
  await reload();
  s = await sky();
  assert.equal(s.guide, 'next', 'The pointer to 2 waits until 2 is opened');
  await evaluate("document.querySelector('#v2Sky .v2-quest-row.is-guided').click()");
  await sleep(400);
  assert.equal(await evaluate(`localStorage.getItem('${KEY}')`), 'done', 'Opening 2 ends the guidance');
  await evaluate("document.querySelector('#v2Nav [data-v2-tab=\"sky\"]').click()");
  await sleep(300);
  s = await sky();
  assert.equal(s.guide, null, 'No welcome after the first victory');
  results.push({ victoryReturn: true });

  assert.deepEqual(errors, [], 'No uncaught page error');
} finally {
  if (output) fs.writeFileSync(output, JSON.stringify({ results, uncaughtErrors: errors }, null, 2) + '\n');
}
console.log(JSON.stringify({ v2SkyGuide: true, results }));
process.exit(0);
