// #522 · Real page: one historical quest and one stable-ID quest of the same
// constellation and grid size go through the same journey (interrupted attempt,
// reload, first victory, next quest, reload). What the player sees must be identical;
// only the documented storage zone may differ.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  connectBrowser,
  acknowledgeLearningMilestones,
  navigateAndWait,
  openV2Constellation,
} from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { authenticatedCampaignFixture } from './fixtures/authenticated-campaign-browser.mjs';

const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(expression) {
  for (let i = 0; i < 150; i++) {
    if (await evaluate(expression)) return;
    await sleep(100);
  }
  throw Error('Timed out: ' + expression);
}
const all = canonicalQuestList();
// Witnesses are chosen from the data: same constellation, same grid size, same
// explicit reward definition. Only their origin differs.
function witnesses() {
  for (const id of new Set(all.map((q) => q.constellationId))) {
    const group = all.filter((q) => q.constellationId === id);
    for (const old of group.filter((q) => q.legacyIndex !== null))
      for (const recent of group.filter((q) => q.legacyIndex === null))
        if (
          old.reg.length === recent.reg.length &&
          JSON.stringify(old.rewards) === JSON.stringify(recent.rewards) &&
          !old.rewards.bonus
        )
          return { historical: old, stable: recent };
  }
  return {};
}
const { historical, stable } = witnesses();
assert.ok(historical && stable, 'the catalogue still offers both witnesses');
const CONSTELLATION = historical.constellationId;
const row = (id) => `#v2Sky .v2-quest-row[data-quest-id="${id}"]`;

// The account has completed every quest before the witness: the witness is its frontier.
function profileBefore(target) {
  const done = all.filter((q) => q.ordinal < target.ordinal);
  const solved = Object.fromEntries(
    done.filter((q) => q.legacyIndex !== null).map((q) => [q.legacyIndex, 1]),
  );
  return {
    solved,
    historyBackup: solved,
    badges: {},
    stars: {},
    performances: {},
    noHint: {},
    canonicalQuestState: Object.fromEntries(
      done
        .filter((q) => q.legacyIndex === null)
        .map((q) => [q.id, { solved: true, stars: 1, badges: {} }]),
    ),
    daily: { dates: {}, rewards: {} },
    challenges: {},
    xp: 1000,
    shards: 3,
    walletRevision: 1,
    skyScore: done.length,
    skyHistoryVersion: 4,
  };
}
// The shared fixture confirms stable-ID commands only. The historical command is added
// here with the same server model as canonical-replay-browser-tests.mjs: an immutable
// receipt per operation, computed by the shared domain rule, then a profile re-read.
const legacyCommandServer = `(()=>{const make=window.supabase.createClient;
 window.supabase.createClient=function(){const client=make.apply(this,arguments),rpc=client.rpc;
  const receipts=()=>JSON.parse(sessionStorage.getItem('legacyReceipts')||'{}');
  client.rpc=async(name,args)=>{
   if(name==='lumen_commit_legacy_command'){
    const all=receipts();
    if(!all[args.p_operation_id]){
     const {applyLegacyVictory}=await import('/src/campaign/legacy-victory.js');
     const {canonicalQuestList}=await import('/src/campaign/canonical-quests.js');
     const quest=canonicalQuestList().find(q=>q.id===args.p_quest_id&&q.legacyIndex!==null);
     if(!quest)return {data:null,error:{code:'22023'},status:400};
     const outcome=applyLegacyVictory(window.__profile,quest.legacyIndex,args.p_facts);
     all[args.p_operation_id]={request:{version:1,operationId:args.p_operation_id,questId:args.p_quest_id,facts:args.p_facts},outcome,recordedAt:new Date().toISOString()};
     sessionStorage.setItem('legacyReceipts',JSON.stringify(all));
     sessionStorage.setItem('grandChienFixture',JSON.stringify(window.__profile));
    }
    return {data:null,error:null};
   }
   if(name==='lumen_legacy_command_version')return {data:1,error:null};
   if(name==='lumen_get_legacy_command')return {data:receipts()[args.p_operation_id]??null,error:null};
   return rpc(name,args);
  };
  return client;
 };
})();`;
const visible = `const v=e=>!!e&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length>0;`;
// Texts are compared by shape: figures (quest number, XP, seconds) are not the subject.
const shape = (text) => `String(${text}??'').replace(/\\d+/g,'N').replace(/\\s+/g,' ').trim()`;
// What the player sees of a game in progress, without anything quest specific.
const playing = () =>
  evaluate(`(()=>{${visible}const s=lumenDiagnostics.snapshot(),mask=document.getElementById('attemptMask');
   return JSON.stringify({board:v(document.getElementById('board')),home:v(document.getElementById('v2PlayHome')),
    mask:v(mask),maskTitle:v(mask)?document.getElementById('attemptMaskTitle').textContent:null,
    marks:s.state.flat().filter(Boolean).length,cells:document.querySelectorAll('#board .cell').length,
    notice:v(document.getElementById('adventureNotice')),questStart:v(document.getElementById('questStart')),
    controls:[...document.querySelectorAll('.attempt-controls button,#v2PlayBar>button,.actions button')].filter(v).map(b=>b.id||b.className).sort(),
    context:${shape("document.getElementById('v2HeaderContext')?.textContent")},
    attempt:(a=>a&&{state:a.state,mode:a.mode,started:!!a.startedAt,qualifying:a.qualifying})(JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null'))})})()`).then(
    JSON.parse,
  );
// The victory screen, reduced to its structure: blocks, buttons, reward kinds.
const victory = () =>
  evaluate(`(()=>{${visible}const r=document.getElementById('skyReveal');
   return JSON.stringify({blocks:[...r.querySelectorAll('[id]')].filter(v).map(e=>e.id).sort(),
    buttons:[...r.querySelectorAll('button')].filter(v).map(b=>b.id+(b.disabled?':disabled':'')).sort(),
    rewards:[...document.querySelectorAll('#skyRevealRewards .success-reward')].map(e=>[...e.classList].sort().join('.')+'/'+(e.dataset.reward??'')).sort(),
    kicker:document.getElementById('skyRevealKicker').textContent,
    progress:${shape("document.querySelector('#skyRevealCanvas .sky-reveal-progress')?.textContent")},
    // The former overlay subtitle only counts if the player can read it.
    subtitle:v(document.getElementById('successSub'))?${shape("document.getElementById('successSub').textContent")}:null,
    // One new light: an atlas star, or a secondary light once the atlas stars are all lit.
    newLights:document.querySelectorAll('#skyRevealCanvas .new-star,#skyRevealCanvas .new-secondary').length,
    sync:document.getElementById('skyReveal').dataset.sync??null,
    feedback:document.getElementById('skyRevealFeedback').children.length,
    difficulty:v(document.getElementById('difficultyBox')),
    nextReachable:document.getElementById('skyRevealNext').getBoundingClientRect().bottom<=innerHeight})})()`).then(
    JSON.parse,
  );
const rowOf = (quest) =>
  evaluate(
    `(()=>{const r=document.querySelector(${JSON.stringify(row(quest.id))});return JSON.stringify({state:r.dataset.state,earned:r.querySelectorAll('.v2-quest-badge.is-earned').length,badges:r.querySelectorAll('.v2-quest-badge').length})})()`,
  ).then(JSON.parse);

// The simulated account is verified before the player acts, as on a real start.
async function synced() {
  await until('!!window.lumenDiagnostics');
  await sleep(700);
  await acknowledgeLearningMilestones(evaluate);
  await until(
    `document.getElementById('mobileAuthStatus').textContent.includes('Progression synchronis')`,
  );
  await sleep(300);
}
async function journey(quest, viewport) {
  await send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1 });
  // A clean browser profile for each witness; the simulated account then follows reloads.
  await evaluate('sessionStorage.clear()').catch(() => {});
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'all' });
  const fixture = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: authenticatedCampaignFixture(profileBefore(quest)) + ';' + legacyCommandServer,
  });
  await send('Page.navigate', { url: BASE });
  await synced();
  const out = {};
  const before = await evaluate('lumenDiagnostics.snapshot().progress');
  assert.equal(await openV2Constellation(evaluate, { constellationId: CONSTELLATION }), 'detail');
  out.row = await rowOf(quest);
  await evaluate(`document.querySelector(${JSON.stringify(row(quest.id))}).click()`);
  await acknowledgeLearningMilestones(evaluate);
  await sleep(400);
  assert.deepEqual(
    await evaluate('lumenDiagnostics.snapshot().puz.reg'),
    quest.reg,
    'the row opens its own grid',
  );
  out.ready = await playing();
  // First gesture, then one mark, then the page is closed mid-game.
  await evaluate('document.getElementById("attemptMask").click()');
  await sleep(200);
  await evaluate(`document.querySelector('#board .cell').click()`);
  await sleep(1300);
  out.started = await playing();
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  await synced();
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(500);
  out.reopened =
    JSON.stringify(await evaluate('lumenDiagnostics.snapshot().puz.reg')) ===
    JSON.stringify(quest.reg);
  out.resumed = await playing();
  // Resume, solve, first victory.
  await evaluate(`(()=>{const m=document.getElementById('attemptMask');if(!m.hidden)m.click()})()`);
  await sleep(200);
  await evaluate(
    '(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()',
  );
  await until('!document.getElementById("skyReveal").hidden');
  // The comparison is made once the simulated server has confirmed the command.
  for (let i = 0; i < 60; i++) {
    if (!(await evaluate(`document.getElementById('skyReveal').dataset.sync==='pending'`))) break;
    await sleep(100);
  }
  await sleep(600);
  out.victory = await victory();
  const after = await evaluate('lumenDiagnostics.snapshot().progress');
  out.delta = {
    xp: after.xp > before.xp,
    solved:
      quest.legacyIndex === null
        ? after.canonicalQuestState[quest.id]?.solved === true
        : !!after.solved[quest.legacyIndex],
  };
  out.zone = quest.legacyIndex === null ? 'canonicalQuestState' : 'solved';
  out.otherZoneUntouched =
    quest.legacyIndex === null
      ? JSON.stringify(after.solved) === JSON.stringify(before.solved)
      : JSON.stringify(after.canonicalQuestState) === JSON.stringify(before.canonicalQuestState);
  // Next quest: the catalogue successor, whatever its own origin.
  await evaluate('document.getElementById("skyRevealNext").click()');
  await sleep(700);
  await acknowledgeLearningMilestones(evaluate);
  const successor = all[all.indexOf(quest) + 1];
  out.next = {
    revealClosed: await evaluate('document.getElementById("skyReveal").hidden'),
    successor:
      JSON.stringify(await evaluate('lumenDiagnostics.snapshot().puz.reg')) ===
      JSON.stringify(successor.reg),
  };
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  await synced();
  assert.equal(await openV2Constellation(evaluate, { constellationId: CONSTELLATION }), 'detail');
  out.rowAfter = await rowOf(quest);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
  return out;
}

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase.co*'] });
  for (const viewport of [
    { width: 390, height: 844, mobile: true },
    { width: 1440, height: 900, mobile: false },
  ]) {
    const old = await journey(historical, viewport);
    const recent = await journey(stable, viewport);
    if (process.env.PARITY_DEBUG) console.log(JSON.stringify({ old, recent }, null, 1));
    const { zone: oldZone, ...oldSeen } = old;
    const { zone: recentZone, ...recentSeen } = recent;
    assert.deepEqual(
      recentSeen,
      oldSeen,
      'same journey, same screens, whatever the origin of the quest',
    );
    assert.deepEqual(
      [oldZone, recentZone],
      ['solved', 'canonicalQuestState'],
      'only the storage zone differs',
    );
    // The comparison is not vacuous: each step really happened.
    assert.equal(old.row.state, 'ready');
    assert.equal(old.ready.mask, true);
    assert.equal(old.started.marks, 1);
    assert.equal(old.resumed.marks, 1, 'the interrupted grid comes back with its mark');
    assert.equal(old.resumed.board, true);
    assert.equal(old.victory.newLights, 1, 'exactly one new light on the figure');
    assert.equal(old.victory.sync, null, 'the victory is confirmed, not pending');
    assert.ok(old.victory.rewards.length >= 4, 'star and badges are announced');
    assert.deepEqual(old.delta, { xp: true, solved: true });
    assert.equal(old.otherZoneUntouched, true);
    assert.deepEqual(old.next, { revealClosed: true, successor: true });
    assert.equal(old.rowAfter.state, 'solved');
    assert.equal(old.rowAfter.earned, 4);
    results.push({
      viewport: viewport.width + 'x' + viewport.height,
      historical: historical.id,
      stable: stable.id,
      size: historical.reg.length,
      resumeParity: true,
      victoryParity: true,
      nextQuestParity: true,
      reloadParity: true,
      rewards: old.victory.rewards.length,
    });
  }
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, uncaughtErrors: errors }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
