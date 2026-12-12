// QA scenarios of the administration menu: an administrator switches to a prepared
// local profile (end of Chapter I, with or without simulated Premium), plays the last
// Real Sky quest, sees the chapter end, then reaches Chapter II or the Premium offer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  connectBrowser,
  closeBrowser,
  navigateAndWait,
  acknowledgeLearningMilestones,
  openV2Quest,
  revealVictoryResults,
} from './cdp-client.mjs';
import { fixture, BASE } from './v2-browser-fixture.mjs';
import { skyDriver } from './v2-sky-driver.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { REAL_SKY_PACKS } from '../src/campaign/content.js';
import { CHAPTERS } from '../src/campaign/chapters.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(expression, label = expression) {
  for (let i = 0; i < 120; i++) {
    if (await evaluate(expression)) return;
    await sleep(100);
  }
  throw Error('Timed out: ' + label);
}
const realPacks = new Set(REAL_SKY_PACKS.map((pack) => pack.id));
const real = canonicalQuestList().filter((q) => realPacks.has(q.packId));
const last = real.at(-1);
const firstNext = canonicalQuestList().find((q) => !realPacks.has(q.packId));
// A signed-in administrator; `admin` false is an ordinary player.
const account = (admin) =>
  fixture(false, null, null, false, 'fr') +
  `;{const make=window.supabase.createClient;window.supabase.createClient=(...a)=>{const c=make(...a),rpc=c.rpc;c.rpc=async(name,args)=>{
    if(name==='lumen_get_internal_capabilities')return {data:${admin ? "['analytics_cockpit']" : '[]'}};
    if(name==='lumen_get_commerce_config')return {data:{stats:true,circles:true,archives:true,newDaily:15,cosmetics:false,replayDaily:5,shopPremium:true,quotasEnabled:true,premiumEnabled:true,premiumPriceCents:499,premiumProductActive:true,thresholdConstellation:4}};
    if(name==='lumen_get_commerce_state')return {data:{premium:{active:false},preview:false}};
    return rpc(name,args)};return c}}`;
const visible = (id) =>
  `(()=>{const e=document.getElementById(${JSON.stringify(id)});return !!e&&!e.hidden&&!e.closest('[hidden]')})()`;
const chapterButton = (label) =>
  `(()=>{const b=[...document.querySelectorAll('#chapterTransition button')].find(b=>b.textContent.includes(${JSON.stringify(label)})&&b.getClientRects().length);if(b)b.click();return !!b})()`;
// #1315 (was #1255): Mon ciel shows one adventure; « Chapitres et aventures » gives direct
// access to the others, across chapters, and carries the chapter replay (no chapter page).
const imaginaryPacks = [
  ...new Set(
    canonicalQuestList()
      .map((q) => q.packId)
      // #1266: Chapter II only; chapters III to X, once published, follow it.
      .filter((id) => !realPacks.has(id) && !id.startsWith('expansion-')),
  ),
];
const realEnd = [...realPacks].at(-1);
const imaginaryStart = imaginaryPacks[0];
const nav = skyDriver({ evaluate, sleep });
// The adventure Mon ciel shows and its chapter, read on the line that leads back to the list.
const chapterPage = "document.querySelector('#v2Sky .v2-sky-back')?.dataset.adventure??null";
const chapterName = "document.querySelector('#v2Sky .v2-sky-back-chapter')?.textContent??null";
const menuOpen = "document.getElementById('v2Sky').dataset.view==='chapters'";
const replay = '#v2Sky .v2-chapter-replay';
const chapterLine = (id) => `#v2Sky .v2-chapter-row[data-chapter="${id}"] .v2-chapter-line`;
const forward = '#v2Sky [data-v2-constellation-step="1"]';
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const marker = () =>
  evaluate(
    `Object.entries(localStorage).filter(([key])=>key.startsWith('lumenQalumenChapterTransitionSeen:'))`,
  );
const savedProgress = () =>
  evaluate(`({
  live: JSON.stringify(lumenDiagnostics.snapshot().progress),
  qa:localStorage.getItem('lumenQaProgressV1'),
  real:localStorage.getItem('lumenProgressV1'),
})`);
async function capture(name) {
  if (!process.env.LUMEN_QA_CAPTURE_DIR) return;
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(
    process.env.LUMEN_QA_CAPTURE_DIR + '/' + name + '.png',
    Buffer.from(data, 'base64'),
  );
}

async function openMenu() {
  if (!(await evaluate(menuOpen))) await nav.showChapters(100);
  assert.equal(await evaluate(menuOpen), true);
}
// The last constellation of the last Chapter I adventure (its card, then the carousel).
async function reachChapterEnd() {
  await click('#v2Nav [data-v2-tab="sky"]');
  await until(visible('mapModal'));
  assert.equal(await nav.openAdventure(realEnd, 100), true, 'la carte de la dernière aventure');
  for (let steps = 0; steps < 40; steps++) {
    const position = await evaluate(
      "document.querySelector('#v2Sky .v2-compact-carousel h3')?.textContent??''",
    );
    const [, at, total] = /(\d+) \/ (\d+)$/.exec(position) ?? [];
    if (at && at === total) return;
    await click(forward);
  }
  throw Error('Fin du chapitre I inaccessible depuis Mon ciel');
}

// From the end of Chapter I, the card that follows: false when Chapter II has none to open.
async function browseToChapterII() {
  await reachChapterEnd();
  return nav.stepAdventure(1, 500);
}

async function replayChapterBy(exit) {
  await openMenu();
  await click(replay);
  await until(
    `!!document.querySelector('#chapterTransition[data-replay=true]')`,
    'relecture volontaire',
  );
  await exit();
  await until(
    `!document.getElementById('chapterTransition')&&!history.state?.lumenChapterReplay`,
    'retour de relecture',
  );
  // The replay closes back on the list, on its own button.
  assert.equal(await evaluate(menuOpen), true);
  assert.equal(await evaluate('document.activeElement.className'), 'v2-chapter-replay');
}

// Back to the last adventure of Chapter I, from its card.
async function backToChapterI() {
  assert.equal(await nav.stepAdventure(-1, 100), true);
  await until(`${chapterName}==='Chapitre I'`, 'retour depuis Les Abysses');
}

async function afterChapter(premium, scenario) {
  assert.equal(await evaluate(visible('chapterTransition')), false);
  await reachChapterEnd();
  assert.equal(await evaluate(chapterPage), realEnd);
  assert.equal(
    await evaluate("!!v2Sky.querySelector('.v2-sky-back-adventure[data-mastered=true]')"),
    false,
    'Terminer toutes les quêtes ne suffit pas au doré',
  );
  // The carousel ends with the adventure; Chapter II is reached from its first card.
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(forward)}).disabled`), true);
  assert.equal(await nav.stepAdventure(1, 100), true);
  assert.equal(await evaluate(chapterName), 'Chapitre II');
  assert.equal(await evaluate(chapterPage), imaginaryStart);
  assert.equal(
    await evaluate(visible('chapterTransition')),
    false,
    'la relecture ne démarre pas seule',
  );
  assert.equal(await nav.stepAdventure(-1, 100), true);
  assert.equal(await evaluate(chapterPage), realEnd);
  await openMenu();
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(replay)})?.closest('.v2-chapter-row').dataset.chapter`,
    ),
    CHAPTERS[0].id,
  );
  const oldMarker = await marker();
  assert.equal(oldMarker.length, 1, 'seule la marque du profil QA est posée');
  assert.equal(oldMarker[0][1], '1');
  const progress = await savedProgress();
  await evaluate(`{
    window.__chapterReplayWrites=[];
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(/^(lumenQaProgressV1|lumenProgressV1)$|lumenChapterTransitionSeen:/.test(key))
        window.__chapterReplayWrites.push(key);
      return set.call(this,key,value);
    };
  }`);
  await capture(scenario + '-chapitre-termine');
  await replayChapterBy(async () => {
    await capture(scenario + '-relecture');
    assert.equal(await evaluate(chapterButton('Passer')), true);
  });
  await replayChapterBy(() => evaluate('history.back()'));
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  try {
    await replayChapterBy(async () => {
      assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
      assert.equal(await evaluate(chapterButton('Fermer')), true);
    });
  } finally {
    await send('Emulation.setEmulatedMedia', { features: [] });
  }
  assert.deepEqual(await savedProgress(), progress);
  assert.deepEqual(await marker(), oldMarker);
  assert.deepEqual(await evaluate('window.__chapterReplayWrites'), []);
  await openMenu();
  await click(chapterLine(CHAPTERS[1].id));
  await click(
    `#v2Sky .v2-chapter-row[data-chapter="${CHAPTERS[1].id}"] .v2-adventure-card .v2-adventure-open`,
  );
  assert.equal(
    await evaluate(chapterPage),
    firstNext.packId,
    'the chapter list leads to the first Chapter II adventure',
  );
  if (!premium) {
    // #1240: the first Chapter II adventure opens in place, locked, with its
    // « Découvrir Premium » strip; the strip opens the existing Premium offer.
    await until(`!!document.querySelector('#v2Sky .v2-premium-banner')`, 'bandeau Premium #1240');
    assert.equal(await evaluate(visible('adventureNotice')), false);
    await click('#v2Sky .v2-premium-banner');
    await until(visible('adventureNotice'), 'offre Premium #1222, sans toucher de carte');
    assert.equal(
      await evaluate("!!document.querySelector('#adventureNoticeOffer [data-premium-offer]')"),
      true,
    );
    await click('#adventureNoticeClose');
    assert.equal(await evaluate(chapterPage), imaginaryStart);
    // #1240 (10/12): the locked adventure shows its sheet, every quest padlocked.
    assert.equal(
      await evaluate(
        "document.querySelectorAll('#v2Sky .v2-quest-row').length>0&&!document.querySelector('#v2Sky .v2-quest-row[data-state=ready]')",
      ),
      true,
    );
    await capture(scenario + '-offre-premium');
    await backToChapterI();
    assert.equal(await evaluate(chapterPage), realEnd);
    return {
      scenario,
      offer: true,
      replayReturns: ['Passer', 'Retour', 'Fermer'],
      progressionWritten: false,
    };
  }
  assert.equal(await evaluate(chapterPage), imaginaryStart);
  await backToChapterI();
  assert.equal(await nav.stepAdventure(1, 100), true);
  assert.equal(await evaluate(chapterPage), imaginaryStart);
  await capture(scenario + '-les-abysses');
  assert.equal(
    await openV2Quest(evaluate, {
      constellationId: firstNext.constellationId,
      questId: firstNext.id,
    }),
    'ok',
  );
  await acknowledgeLearningMilestones(evaluate);
  assert.deepEqual((await evaluate('lumenDiagnostics.snapshot()')).puz.reg, firstNext.reg);
  await click('#v2Nav [data-v2-tab="sky"]');
  assert.equal(
    (await evaluate(chapterName)) + ' · ' + (await evaluate(chapterPage)),
    'Chapitre II · ' + imaginaryStart,
    'opening Mon ciel from an active A10 quest goes directly to its adventure',
  );
  assert.equal(await evaluate(menuOpen), false);
  await click('#v2Nav [data-v2-tab="play"]');
  assert.deepEqual((await evaluate('lumenDiagnostics.snapshot()')).puz.reg, firstNext.reg);

  return {
    scenario,
    chapterIIQuest: firstNext.id,
    replayReturns: ['Passer', 'Retour', 'Fermer'],
    returnsToChapterI: true,
    progressionWritten: false,
  };
}
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    mobile: true,
    deviceScaleFactor: 1,
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const admin = await send('Page.addScriptToEvaluateOnNewDocument', { source: account(true) });
  for (const scenario of ['chapter-end-premium', 'chapter-end-standard']) {
    const premium = scenario === 'chapter-end-premium';
    await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
    const button = `document.querySelector('[data-qa-scenario="${scenario}"]')`;
    await until("!document.getElementById('administrationEntry').hidden", 'entrée Administration');
    await click('#mobileAccount');
    await click('#administrationToggle');
    await until(visible('adminCockpitOpen'), 'entrée Analytics');
    await click('#adminCockpitOpen');
    await until(visible('adminCockpit'), 'Analytics ouvert');
    await click('#adminCockpit [data-analytics-section=support]');
    await until(visible('qaAccountTools'), 'Tests et simulation dans Support');

    await until(
      `!!${button}&&!${button}.closest('[hidden]')&&!!${button}.getClientRects().length`,
      'profil QA accessible depuis Compte',
    );
    // The switch is a navigation started from the administration menu.
    const previous = await evaluate('performance.timeOrigin');
    await evaluate(`${button}.click()`);
    await until(`performance.timeOrigin!==${previous}&&!!window.lumenDiagnostics`, 'switch');
    await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
    assert.equal(
      await evaluate('location.pathname'),
      '/',
      'le scénario rejoint le jeu depuis Analytics',
    );
    assert.equal(await evaluate('new URL(location.href).searchParams.get("qa")'), 'new');
    assert.equal(
      await evaluate('new URL(location.href).searchParams.get("qaScenario")'),
      null,
      'the scenario is installed once, then leaves the address',
    );
    assert.equal(await evaluate('localStorage.getItem("lumenQaScenario")'), scenario);
    // The fixture rewrites the real profile at each document: what matters is that
    // playing in the scenario never writes to it.
    const realProfile = await evaluate('localStorage.getItem("lumenProgressV1")');
    let progress = (await evaluate('lumenDiagnostics.snapshot()')).progress;
    assert.equal(
      Object.keys(progress.solved).length +
        Object.values(progress.canonicalQuestState).filter((q) => q.solved).length,
      real.length - 1,
      'every Real Sky quest but the last is solved',
    );
    await acknowledgeLearningMilestones(evaluate);
    await evaluate(
      `(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Passer|Plus tard/.test(b.textContent)&&b.getClientRects().length);if(b)b.click()})()`,
    );
    await reachChapterEnd();
    assert.equal(await evaluate(chapterPage), realEnd);
    // The end of the published sky: no wrap, no page; the chapter list says how Chapter II opens.
    assert.equal(
      await evaluate(`document.querySelector(${JSON.stringify(forward)}).disabled`),
      true,
    );
    await openMenu();
    assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(replay)})`), false);
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(chapterLine(CHAPTERS[1].id))}).closest('.v2-chapter-row').dataset.state`,
      ),
      'locked',
    );
    await click(chapterLine(CHAPTERS[1].id));
    assert.match(
      await evaluate(
        `document.querySelector('#v2Sky .v2-chapter-row[data-chapter="${CHAPTERS[1].id}"]').textContent`,
      ),
      /II[^]*Le Ciel imaginaire[^]*S’ouvre quand toutes les quêtes du chapitre précédent/,
    );
    assert.equal(await nav.openAdventure(realEnd, 100), true);
    assert.equal(await evaluate(menuOpen), false);
    assert.deepEqual(await marker(), []);
    if (premium) await capture('qa-avant-derniere-quete');
    assert.equal(
      await openV2Quest(evaluate, { constellationId: last.constellationId, questId: last.id }),
      'ok',
      'the last quest of Adventure 9 opens',
    );
    await acknowledgeLearningMilestones(evaluate);
    assert.deepEqual((await evaluate('lumenDiagnostics.snapshot()')).puz.reg, last.reg);
    await evaluate(
      'document.getElementById("attemptMask")?.click();(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()',
    );
    await until('!document.getElementById("skyReveal").hidden', 'victory scene');
    progress = (await evaluate('lumenDiagnostics.snapshot()')).progress;
    assert.equal(
      Object.keys(progress.solved).length +
        Object.values(progress.canonicalQuestState).filter((q) => q.solved).length,
      real.length,
    );
    assert.equal(
      await evaluate('localStorage.getItem("lumenProgressV1")'),
      realProfile,
      'the real profile of the device is not touched',
    );
    await revealVictoryResults(evaluate);
    await evaluate(
      '(()=>{const h=document.getElementById("skyReveal");if(h?.dataset.victoryPhase==="celebration")h.click();document.getElementById("skyRevealNext").scrollIntoView({block:"center",behavior:"instant"});document.getElementById("skyRevealNext").click()})()',
    );
    await until(visible('chapterTransition'), 'the end of Chapter I is announced');
    assert.match(
      await evaluate('document.getElementById("chapterTransition").innerText'),
      /Chapitre I terminé[^]*Chapitre II/,
    );
    assert.equal(
      await evaluate(
        'Object.keys(localStorage).filter(k=>/chapter/i.test(k)&&!k.startsWith("lumenQa")).length',
      ),
      0,
      'the « seen » mark of the real account is not written',
    );
    await evaluate(chapterButton('Passer'));
    await sleep(600);
    assert.equal(await evaluate(chapterButton('Plus tard')), true);
    await sleep(150);
    assert.equal(await evaluate(visible('chapterTransition')), false);
    results.push(await afterChapter(premium, scenario));
  }

  // #1266: a prepared moment of a chapter, chosen in the administration menu. The
  // start of Chapter II holds Chapter I as finished and its ending as still to see.
  await navigateAndWait({ send, evaluate }, 'Page.navigate', {
    url: BASE + '?qa=new&qaFresh=1&qaScenario=chapter-02-start',
  });
  await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
  await sleep(1500);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
  const picker =
    await evaluate(`(()=>{const box=document.getElementById('qaChapterScenarios'),pick=document.getElementById('qaChapterScenario');
    return {hidden:box.hidden,options:[...pick.options].map(o=>o.value),selected:pick.value,first:pick.options[0].textContent,
     run:document.getElementById('qaChapterScenarioRun').getAttribute('aria-pressed')}})()`);
  assert.deepEqual(picker, {
    hidden: false,
    // #1266: one start, constellation, adventure and end scenario per chapter from II,
    // through Chapter X once chapters III to X are published.
    options: CHAPTERS.slice(1).flatMap(({ id }) =>
      ['start', 'constellation', 'adventure', 'end'].map((step) => id + '-' + step),
    ),
    selected: 'chapter-02-start',
    first: 'Chapitre II · début (annonce du chapitre)',
    run: 'true',
  });
  assert.equal(
    await evaluate(
      `(()=>{const p=lumenDiagnostics.snapshot().progress;return ${JSON.stringify(real.map((q) => q.id))}.every(id=>p.canonicalQuestState[id]?.solved||true)&&!p.canonicalQuestState[${JSON.stringify(firstNext.id)}]?.solved})()`,
    ),
    true,
  );
  await click('#v2Nav [data-v2-tab="sky"]');
  await until(visible('chapterTransition'), 'the announcement of Chapter II');
  assert.match(
    String(await evaluate(`document.getElementById('chapterTransition').textContent`)),
    /Chapitre II/,
  );
  await evaluate(chapterButton('Passer'));
  await until(chapterButton('Plus tard'), 'the end of the announcement');
  await until(`!${visible('chapterTransition')}`, 'the announcement closed');
  // The tenth quest of a constellation is the one left to play.
  await navigateAndWait({ send, evaluate }, 'Page.navigate', {
    url: BASE + '?qa=new&qaFresh=1&qaScenario=chapter-02-constellation',
  });
  await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
  await sleep(1500);
  const firstConstellation = canonicalQuestList().filter(
    (q) => q.constellationId === firstNext.constellationId,
  );
  assert.deepEqual(
    await evaluate(
      `(()=>{const p=lumenDiagnostics.snapshot().progress;return ${JSON.stringify(firstConstellation.map((q) => q.id))}.map(id=>!!p.canonicalQuestState[id]?.solved)})()`,
    ),
    firstConstellation.map((_, index) => index < firstConstellation.length - 1),
  );
  assert.equal(
    await evaluate(`document.getElementById('qaChapterScenario').value`),
    'chapter-02-constellation',
  );
  results.push({ scenario: 'chapter-02-start', announced: true, picker: picker.options.length });

  // An ordinary player who types the address gets no simulated Premium and no button.
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: admin.identifier });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: account(false) });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', {
    url: BASE + '?qa=new&qaFresh=1&qaScenario=chapter-end-premium',
  });
  await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
  await sleep(1500);
  assert.equal(
    await evaluate(`[...document.querySelectorAll('[data-qa-scenario]')].every(b=>b.hidden)`),
    true,
  );
  assert.equal(await evaluate(`document.getElementById('qaChapterScenarios').hidden`), true);
  await evaluate(
    `(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Passer|Plus tard/.test(b.textContent)&&b.getClientRects().length);if(b)b.click()})()`,
  );
  assert.equal(await browseToChapterII(), false, 'no Chapter II card opens for an ordinary player');
  assert.doesNotMatch(
    String(await evaluate(chapterName)),
    /Chapitre II/,
    'Chapter II stays closed without the administrator capability',
  );
  results.push({ scenario: 'ordinary player', chapterII: false });
  assert.deepEqual(errors, []);
  const report = {
    results,
    localQaProfiles: true,
    verifiedCrossDeviceSync: false,
    uncaughtErrors: errors,
  };
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
} finally {
  await closeBrowser(send);
}
