// #1338 / #82 · Real touch input: a wrong Guardian taken back before any other logical
// move keeps « Sans erreur » up to the persisted badges; one the player builds on does not.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, closeBrowser, navigateAndWait, acknowledgeLearningMilestones, openV2Quest, playFromSky } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const { send, evaluate, errors } = await connectBrowser(),
  results = [];
const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
url.searchParams.set('qa', 'new');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUEST = 5;
const CANONICAL = canonicalQuestList().find((q) => q.constellationId === 'real-01' && q.legacyIndex === null);
const progress = {
  catalogueOrigin: 1,
  badges: {},
  stars: {},
  challenges: {},
  performances: {},
  solved: Object.fromEntries(Array.from({ length: QUEST }, (_, i) => [i, 1])),
  shards: 7,
  autoCrossUnlockSeen: 1,
  fullBadgeIntroSeen: 1,
};
const cell = (r, c) => `document.querySelector('.cell[data-row="${r}"][data-col="${c}"]')`;
const stateOf = (r, c) => evaluate(`lumenDiagnostics.snapshot().state[${r}][${c}]`);
const attempt = () => evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null')`);
const center = (r, c) =>
  evaluate(`(()=>{const b=${cell(r, c)}.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
async function touch(r, c, { hold = 0, roll = 0 } = {}) {
  const p = await center(r, c);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  if (roll) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + roll, y: p.y }] });
  if (hold) await sleep(hold);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(50);
}
// A finger meant to tap that ends on the neighbouring cell.
async function slip([r, c], n) {
  const from = await center(r, c),
    to = await center(r, c + 1 < n ? c + 1 : c - 1);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * 0.7, y: from.y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(60);
}
// After a fast swipe Chromium may send no click for the next tap: the player taps again.
async function takeBack(r, c) {
  for (let i = 0; i < 5 && (await stateOf(r, c)) === 2; i++) await touch(r, c);
  assert.equal(await stateOf(r, c), 0, 'the Guardian is taken back');
}
const undo = async () => {
  await evaluate(`document.getElementById('undo').click()`);
  await sleep(30);
};
async function guardian(r, c) {
  await touch(r, c);
  await touch(r, c);
  assert.equal(await stateOf(r, c), 2, 'two taps place a Guardian');
}
async function start(canonical) {
  await send('Page.navigate', { url: 'about:blank' });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: url.href });
  if (canonical) assert.equal(await openV2Quest(evaluate, { constellationId: 'real-01', questId: CANONICAL.id }), 'ok');
  else {
    await playFromSky(evaluate);
    await evaluate(`lumenDiagnostics.setupQuest(${QUEST})`);
  }
  await acknowledgeLearningMilestones(evaluate);
  await ready();
  assert.equal((await attempt()).qualifying, true, 'a qualifying run');
  return evaluate('(()=>{const s=lumenDiagnostics.snapshot();return {n:s.n,sol:s.puz.sol}})()');
}
const ready = () =>
  evaluate(
    `(()=>{const q=document.getElementById('autonomyOverlay');if(q.getClientRects().length)document.getElementById('autonomyTry').click();for(const id of ['questStart','manualCrossTip','autonomyOverlay'])document.getElementById(id).hidden=true;const a=document.getElementById('autoCross');if(a.checked)a.click();const g=document.getElementById('guidedErrors');if(g?.checked)g.click();if(!document.getElementById('attemptMask').hidden)document.getElementById('attemptMask').click()})()`,
  );

// Each sequence receives a wrong cell w and another wrong cell o, and returns nothing;
// the grid is then solved by touch and the persisted badge is read.
const sequences = [
  ['removed at once', true, async (w) => { await guardian(...w); await touch(...w); }],
  ['removed at once, quest with a stable id', true, async (w) => { await guardian(...w); await touch(...w); }, true],
  ['removed at once, rolling finger', true, async (w) => { await guardian(...w); await touch(...w, { roll: 6 }); }],
  ['long press, removed by a tap', true, async (w) => { await touch(...w, { hold: 620 }); assert.equal(await stateOf(...w), 2); await touch(...w); }],
  ['long press, removed by a long press', true, async (w) => { await touch(...w, { hold: 620 }); await touch(...w, { hold: 620 }); }],
  ['a cross turned into a Guardian, then restored', true, async (w) => { await touch(...w); await sleep(400); await touch(...w); await touch(...w); await touch(...w); assert.equal(await stateOf(...w), 1); }],
  ['removed after several seconds', true, async (w) => { await guardian(...w); await sleep(3000); await touch(...w); }],
  ['removed after a pause and a reload', true, async (w) => {
    await guardian(...w);
    await evaluate(`document.getElementById('attemptPause').click()`);
    await navigateAndWait({ send, evaluate }, 'Page.reload');
    await playFromSky(evaluate);
    await ready();
    assert.equal(await stateOf(...w), 2, 'the board is resumed');
    assert.equal((await attempt()).wrongGuardianPending, w.join(','), 'and its pending state');
    await touch(...w);
  }],
  ['immediate Undo', true, async (w) => { await guardian(...w); await undo(); }],
  ['wrong cross only', true, async (w, o, sol) => { await touch(0, sol[0]); await touch(...o); await touch(0, sol[0]); await touch(0, sol[0]); }],
  ['grid reset', true, async (w) => {
    await guardian(...w);
    await evaluate(`document.getElementById('new').click()`);
    await sleep(50);
    await evaluate(`document.getElementById('lumenConfirmYes')?.click()`);
    await sleep(50);
  }],
  ['last Guardian on a full board', true, async (w, o, sol) => {
    for (let r = 0; r < sol.length; r++) if (r !== w[0]) await guardian(r, sol[r]);
    await guardian(...w);
    await touch(...w);
  }],
  ['guided control on, visible conflict removed at once', true, async (w, o, sol) => {
    await evaluate(`(()=>{const g=document.getElementById('guidedErrors');if(!g.checked)g.click()})()`);
    await guardian(0, sol[0]);
    await guardian(w[0], sol[0]);
    await touch(w[0], sol[0]);
  }],
  ['slip onto an empty neighbour, then removed', true, async (w, o, sol) => {
    await guardian(...w);
    await slip(w, sol.length);
    await takeBack(...w);
  }],
  // #1338 (owner decision, 17/12/2026): a slip from the wrong Guardian itself confirms nothing.
  ['slip that erases a neighbouring cross, then removed', true, async (w, o, sol) => {
    const side = w[1] + 1 < sol.length ? w[1] + 1 : w[1] - 1;
    await touch(w[0], side);
    await guardian(...w);
    await slip(w, sol.length);
    assert.equal(await stateOf(w[0], side), 0);
    await takeBack(...w);
  }],
  ['slip that erases a neighbouring cross, then Undo twice', true, async (w, o, sol) => {
    const side = w[1] + 1 < sol.length ? w[1] + 1 : w[1] - 1;
    await touch(w[0], side);
    await guardian(...w);
    await slip(w, sol.length);
    await undo();
    assert.equal(await stateOf(w[0], side), 1, 'the cross is back');
    await undo();
    assert.notEqual(await stateOf(...w), 2);
  }],
  ['slip from the Guardian, then built on', false, async (w, o, sol) => {
    const side = w[1] + 1 < sol.length ? w[1] + 1 : w[1] - 1;
    await touch(w[0], side);
    await guardian(...w);
    await slip(w, sol.length);
    assert.equal((await attempt()).wrongGuardianPending, w.join(','), 'still waiting');
    for (let i = 0; i < 3 && (await stateOf(...o)) === 0; i++) await touch(...o);
    await takeBack(...w);
  }],
  ['drag started on another cell, then removed', false, async (w, o, sol) => {
    await guardian(...w);
    await slip(o, sol.length);
    assert.equal(await stateOf(...o), 1);
    await takeBack(...w);
  }],
  ['another cell, then removed', false, async (w, o) => { await guardian(...w); await touch(...o); await touch(...w); }],
  ['another cell, then two Undo', false, async (w, o) => { await guardian(...w); await touch(...o); await undo(); await undo(); }],
  ['removed, brought back by Undo, then built on', false, async (w, o) => { await guardian(...w); await touch(...w); await undo(); assert.equal(await stateOf(...w), 2); await touch(...o); await touch(...w); }],
  ['confirmed, then grid reset', false, async (w, o) => {
    await guardian(...w);
    await touch(...o);
    await evaluate(`document.getElementById('new').click()`);
    await sleep(50);
    await evaluate(`document.getElementById('lumenConfirmYes')?.click()`);
    await sleep(50);
  }],
];

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, mobile: true, deviceScaleFactor: 2.625 });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  // sessionStorage marks a reload, so only a new run starts from the fixture.
  const only = process.env.LUMEN_SEQUENCE;
  for (const [label, kept, play, canonical] of sequences.filter(([name]) => !only || name === only)) {
    const fixture = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `if(location.protocol!=='about:'&&!sessionStorage.getItem('noErrorRun')){localStorage.clear();sessionStorage.setItem('noErrorRun','1');localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(canonical ? { ...progress, solved: { ...progress.solved, [QUEST]: 1 } } : progress))});for(const k of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');localStorage.setItem('lumenSound','off')}`,
    });
    const { n, sol } = await start(canonical);
    const wrongCol = (r) => (sol[r] + 2) % n;
    const w = [1, wrongCol(1)],
      o = [n - 1, wrongCol(n - 1)];
    await play(w, o, sol);
    const before = await attempt();
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < 4 && (await stateOf(r, sol[r])) !== 2; i++) await touch(r, sol[r]);
      assert.equal(await stateOf(r, sol[r]), 2, `${label}: row ${r + 1} is solved by touch`);
    }
    for (let i = 0; i < 100 && !(await evaluate(`document.getElementById('skyReveal').hidden===false`)); i++) await sleep(80);
    const saved = await evaluate(
      canonical
        ? `lumenDiagnostics.snapshot().progress.canonicalQuestState?.[${JSON.stringify(CANONICAL.id)}]`
        : `lumenDiagnostics.snapshot().progress.performances?.[${QUEST}]`,
    );
    results.push({
      label,
      kept,
      noError: !!saved?.badges?.noError,
      mastery: !!saved?.badges?.mastery,
      others: !!saved?.badges?.autonomy && !!saved?.badges?.speed,
      mistake: before.mistakeCommitted,
      pending: before.wrongGuardianPending,
    });
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
    await evaluate(`sessionStorage.removeItem('noErrorRun')`);
  }
  console.log(JSON.stringify(results));
  for (const r of results) {
    assert.equal(r.noError, r.kept, `${r.label}: Sans erreur ${r.kept ? 'kept' : 'lost'}`);
    assert.equal(r.others, true, `${r.label}: Autonomie and Rapidité do not depend on it`);
    assert.equal(r.mastery, r.kept, `${r.label}: Maîtrise follows the same run`);
  }
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
} finally {
  await closeBrowser(send);
}
