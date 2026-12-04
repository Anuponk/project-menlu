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
// What the administrator sees once the announcement is closed.
async function afterChapter(premium, scenario) {
  await browseToChapterII();
  const page = String(await evaluate("document.querySelector('#v2Sky .v2-sky-page')?.textContent"));
  if (!premium) {
    // Without Premium the announcement leads to Chapter II, every constellation locked;
    // a locked card opens the Premium offer.
    assert.deepEqual(
      await evaluate(
        "[...new Set([...document.querySelectorAll('#v2Sky .v2-card')].map(c=>c.dataset.state))]",
      ),
      ['locked'],
    );
    await evaluate("document.querySelector('#v2Sky .v2-card').click()");
    await until(visible('adventureNotice'), 'the Premium offer');
    assert.match(await evaluate('document.getElementById("adventureNotice").innerText'), /Premium/);
    assert.equal(await evaluate("document.querySelectorAll('#v2Sky .v2-quest-row').length"), 0);
    return { scenario, offer: true };
  }
  assert.match(page, /Chapitre II · Aventure 10/);
  await evaluate("document.querySelector('#v2Sky .v2-card').click()");
  await until("document.querySelectorAll('#v2Sky .v2-quest-row').length===10", 'quest list');
  await evaluate(
    "(document.querySelector('#v2Sky .v2-quest-row button')||document.querySelector('#v2Sky .v2-quest-row')).click()",
  );
  await sleep(1500);
  await acknowledgeLearningMilestones(evaluate);
  assert.deepEqual((await evaluate('lumenDiagnostics.snapshot()')).puz.reg, firstNext.reg);
  return { scenario, chapterIIQuest: firstNext.id };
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
  const admin = await send('Page.addScriptToEvaluateOnNewDocument', { source: account(true) });
  for (const scenario of ['chapter-end-premium', 'chapter-end-standard']) {
    const premium = scenario === 'chapter-end-premium';
    await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
    const button = `document.querySelector('[data-qa-scenario="${scenario}"]')`;
    await until(`!!${button}&&!${button}.hidden`, 'scenario button for an administrator');
    // The switch is a navigation started from the administration menu.
    const previous = await evaluate('performance.timeOrigin');
    await evaluate(`${button}.click()`);
    await until(`performance.timeOrigin!==${previous}&&!!window.lumenDiagnostics`, 'switch');
    await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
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
    await evaluate(chapterButton('Explorer'));
    await sleep(1500);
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
  const report = { results, uncaughtErrors: errors };
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
} finally {
  await closeBrowser(send);
}
