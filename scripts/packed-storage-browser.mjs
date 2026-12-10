// #1279 · Real browser: a profile stored packed (as a very large profile is) is read
// by the game, played on and saved again packed; nothing is left under the plain key.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, closeBrowser, acknowledgeLearningMilestones, openV2Quest } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { packText, PACKED_PREFIX } from '../src/persistence/packed-storage.js';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(expression, label = expression) {
  for (let i = 0; i < 150; i++) {
    if (await evaluate(expression)) return;
    await sleep(80);
  }
  throw Error('Timed out: ' + label);
}
const quests = canonicalQuestList().filter((q) => q.constellationId === 'real-01');
const done = quests.filter((q) => q.legacyIndex === null).slice(0, 3);
const target = quests.filter((q) => q.legacyIndex === null)[3];
const legacy = quests.filter((q) => q.legacyIndex !== null);
const progress = {
  solved: Object.fromEntries(legacy.map((q) => [q.legacyIndex, 1])),
  canonicalQuestState: Object.fromEntries(
    done.map((q) => [q.id, { solved: true, stars: 1, badges: {}, performance: { seconds: 120 } }]),
  ),
  xp: 321,
  shards: 4,
  badges: {},
};
const KEY = 'lumenQaProgressV1';
const packed = packText(JSON.stringify(progress));
const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
url.searchParams.set('qa', 'new');
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const fixture = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.clear();localStorage.setItem(${JSON.stringify(PACKED_PREFIX + KEY)},${JSON.stringify(packed)});for(const key of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(key,'1');localStorage.setItem('lumenSound','off');`,
  });
  await send('Page.navigate', { url: url.href });
  await until('!!window.lumenDiagnostics');
  await sleep(800);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
  // The game reads the packed profile as its own.
  const read = await evaluate(`(()=>{const p=lumenDiagnostics.snapshot().progress;
    return {xp:p.xp,shards:p.shards,done:${JSON.stringify(done.map((q) => q.id))}.every(id=>p.canonicalQuestState?.[id]?.solved)}})()`);
  assert.deepEqual(read, { xp: 321, shards: 4, done: true }, 'the packed profile is the game profile');
  // A victory saves again under the packed key; nothing appears under the plain key.
  await evaluate(`lumenDiagnostics.setupQuest(${legacy.at(-1).legacyIndex})`);
  await acknowledgeLearningMilestones(evaluate);
  assert.equal(await openV2Quest(evaluate, { constellationId: 'real-01', questId: target.id }), 'ok');
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(`(()=>{const go=document.getElementById('questGo');if(go&&!document.getElementById('questStart').hidden)go.click();document.getElementById('attemptMask')?.click()})()`);
  await sleep(200);
  const before = await evaluate(`localStorage.getItem(${JSON.stringify(PACKED_PREFIX + KEY)})`);
  await evaluate(
    '(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()',
  );
  await until(`localStorage.getItem(${JSON.stringify(PACKED_PREFIX + KEY)})!==${JSON.stringify(before)}`, 'packed save after the victory');
  const stored = await evaluate(`(()=>({plain:localStorage.getItem(${JSON.stringify(KEY)}),
    packed:localStorage.getItem(${JSON.stringify(PACKED_PREFIX + KEY)})?.startsWith('1:'),
    xp:lumenDiagnostics.snapshot().progress.xp}))()`);
  assert.equal(stored.plain, null, 'no plain copy beside the packed one');
  assert.equal(stored.packed, true);
  assert.ok(stored.xp > 321, 'the victory is in the saved profile');
  // Reload: the saved, packed profile is read back.
  await send('Page.reload', { ignoreCache: true });
  await until('!!window.lumenDiagnostics');
  await sleep(600);
  assert.equal(await evaluate('lumenDiagnostics.snapshot().progress.xp'), stored.xp, 'reload reads the packed save');
  assert.deepEqual(errors, []);
  results.push({ packedRead: true, packedSave: true, noPlainCopy: true, reload: true });
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, errors }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await closeBrowser(send);
}
