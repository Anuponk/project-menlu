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
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { REAL_SKY_PACKS } from '../src/campaign/content.js';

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
async function browseToChapterII() {
  await evaluate(
    `(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),sky=document.getElementById('v2Sky');for(let i=0;i<30;i++){const b=sky.querySelector('[data-v2-step="1"]');if(!b||b.disabled)break;if(/Chapitre II/.test(sky.querySelector('.v2-sky-page')?.textContent||''))break;b.click();await wait(80)}})()`,
    true,
  );
  await sleep(500);
}
const chapterPage = "document.querySelector('#v2Sky .v2-sky-page')?.textContent";
const transition = "document.querySelector('#v2Sky .v2-chapter-page')";
const replay = '#v2Sky .v2-chapter-replay';
const forward = '#v2Sky [data-v2-step="1"]';
const backward = '#v2Sky [data-v2-step="-1"]';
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

async function reachNinth() {
  await click('#v2Nav [data-v2-tab="sky"]');
  await until(visible('mapModal'));
  for (let steps = 0; steps < 20; steps++) {
    const current = await evaluate(chapterPage);
    if (/Aventure 9 \/ /.test(current ?? '')) return;
    await click(!current || /Chapitre II/.test(current) ? backward : forward);
  }
  throw Error('Aventure 9 inaccessible depuis Mon ciel');
}

async function replayChapterBy(exit) {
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
  assert.equal(await evaluate(`!!${transition}&&!${transition}.closest('[hidden]')`), true);
  assert.equal(await evaluate(`document.activeElement.matches(${JSON.stringify(replay)})`), true);
}

async function swipeBackToChapter() {
  const { left, width, top } = await evaluate(
    "v2Sky.querySelector('.v2-sky-summary').getBoundingClientRect().toJSON()",
  );
  const y = top + 18;
  await send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: left + width * 0.25, y }],
  });
  await send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: left + width * 0.75, y }],
  });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(`!!${transition}`, 'swipe retour depuis Les Abysses');
}

async function afterChapter(premium, scenario) {
  assert.equal(await evaluate(visible('chapterTransition')), false);
  await reachNinth();
  assert.equal(await evaluate(chapterPage), 'Chapitre I · Aventure 9 / 19');
  assert.equal(
    await evaluate("!!v2Sky.querySelector('.v2-sky-summary[data-mastered=true],.v2-sky-mastered')"),
    false,
    'Terminer toutes les quêtes ne suffit pas au doré',
  );
  await click(forward);
  assert.equal(await evaluate(`!!${transition}`), true);
  assert.equal(
    await evaluate(visible('chapterTransition')),
    false,
    'la relecture ne démarre pas seule',
  );
  assert.match(await evaluate(`${transition}.textContent`), /Chapitre I terminé[^]*Chapitre II/);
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
  await click('.v2-chapter-explore');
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
    assert.equal(await evaluate(chapterPage), 'Chapitre II · Aventure 10 / 19');
    assert.equal(await evaluate("document.querySelectorAll('#v2Sky .v2-quest-row').length"), 0);
    await capture(scenario + '-offre-premium');
    await swipeBackToChapter();
    assert.equal(await evaluate(`!!${transition}`), true);
    return {
      scenario,
      offer: true,
      replayReturns: ['Passer', 'Retour', 'Fermer'],
      progressionWritten: false,
    };
  }
  assert.equal(await evaluate(chapterPage), 'Chapitre II · Aventure 10 / 19');
  await swipeBackToChapter();
  await click('.v2-chapter-explore');
  assert.equal(await evaluate(chapterPage), 'Chapitre II · Aventure 10 / 19');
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
    await evaluate(chapterPage),
    'Chapitre II · Aventure 10 / 19',
    'opening Mon ciel from an active A10 quest goes directly to its adventure',
  );
  assert.equal(await evaluate(`!!${transition}`), false);
  await click('#v2Nav [data-v2-tab="play"]');
  assert.deepEqual((await evaluate('lumenDiagnostics.snapshot()')).puz.reg, firstNext.reg);

  return {
    scenario,
    chapterIIQuest: firstNext.id,
    replayReturns: ['Passer', 'Retour', 'Fermer'],
    swipeReturnsToTransition: true,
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
    await reachNinth();
    assert.equal(await evaluate(chapterPage), 'Chapitre I · Aventure 9 / 9');
    await click(forward);
    assert.equal(await evaluate(`!!${transition}`), true);
    assert.match(await evaluate(`${transition}.textContent`), /Termine toutes les quêtes/);
    assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(replay)})`), false);
    assert.equal(
      await evaluate(`document.querySelector(${JSON.stringify(forward)}).disabled`),
      true,
    );
    assert.deepEqual(await marker(), []);
    if (premium) await capture('qa-avant-derniere-quete');
    await click(backward);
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
  await evaluate(
    `(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Passer|Plus tard/.test(b.textContent)&&b.getClientRects().length);if(b)b.click()})()`,
  );
  await browseToChapterII();
  assert.doesNotMatch(
    String(await evaluate("document.querySelector('#v2Sky .v2-sky-page')?.textContent")),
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
