import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { competitionFixture } from './v2-competition-fixture.mjs';
import { BASE, DAY } from './v2-browser-fixture.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let installed = null;
async function waitFor(expression) {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw Error('Timed out: ' + expression);
}
async function open(locale = 'fr', width = 390, height = 844) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: true,
    deviceScaleFactor: 1,
  });
  if (installed) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: installed });
  // Reset only fixture state; the installed backend persists over reload tests below.
  await evaluate(
    `(()=>{try{localStorage.removeItem('__competitionSeeded');localStorage.removeItem('__dailyRun');localStorage.removeItem('__dailyBegins')}catch{}})()`,
  );
  installed = (
    await send('Page.addScriptToEvaluateOnNewDocument', { source: competitionFixture(locale) })
  ).identifier;
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await sleep(1400);
  await acknowledgeLearningMilestones(evaluate);
}
const capture = async (name) => {
  const dir = process.env.LUMEN_COMPETITION_CAPTURE_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await sleep(250);
  await send('Page.captureScreenshot', { format: 'png' });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(dir + '/' + name + '.png', Buffer.from(data, 'base64'));
};
const tab = () => evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
const settled = () =>
  waitFor(`!!document.querySelector('#v2Competition .v2-competition-board .lumen-podium')`);
async function assertPages(selector, expected) {
  const positions = [];
  let pages = 0;
  for (;;) {
    await waitFor(`document.querySelector('${selector}')?.getAttribute('aria-busy')==='false'`);
    const result = await evaluate(
      `(()=>{const root=document.querySelector('${selector}'),scope=root.querySelector('.lumen-podium')?root:root.parentElement;return {positions:[...root.querySelectorAll('.lumen-rank-row')].map(e=>Number(e.dataset.position)),mine:scope.querySelectorAll('.lumen-rank-row.is-mine,.lumen-step.is-mine,.lumen-my-position:not([hidden]),.ranking-personal.ranking-mine:not([hidden])').length,next:!!root.querySelector('.v2-competition-pages button:last-child:not(:disabled)')}})()`,
    );
    assert(result.mine <= 1, 'personal position appears once');
    assert(
      result.positions.every((p) => p > 3),
      'podium not repeated in rows',
    );
    positions.push(...result.positions);
    pages++;
    if (!result.next) break;
    assert(pages < 10);
    await evaluate(
      `document.querySelector('${selector} .v2-competition-pages button:last-child').click()`,
    );
  }
  assert.deepEqual(
    positions,
    Array.from({ length: expected - 3 }, (_, i) => i + 4),
  );
  return pages;
}
const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  await open();
  await tab();
  await settled();
  assert.equal(
    await evaluate(
      `document.querySelector('#v2Competition [data-competition-tab="challenges"]').getAttribute('aria-pressed')`,
    ),
    'true',
  );
  assert.equal(await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`), 0);
  assert.equal(
    await evaluate(
      `(()=>{const b=document.getElementById('mobileAccount'),r=b.getBoundingClientRect();return r.top<60&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('#mobileAccount')===b})()`,
    ),
    true,
    'account header remains reachable above Competition',
  );
  await capture('daily-first-page-390');
  assert((await assertPages('#v2Competition .v2-competition-board', 27)) > 1);
  await capture('daily-open-390');
  await evaluate(
    `document.querySelector('#v2Competition [data-competition-tab="rankings"]').click()`,
  );
  await settled();
  assert((await assertPages('#v2Competition .v2-competition-board', 27)) > 1);
  await capture('adventure-390');
  await evaluate(`document.querySelector('#v2Competition .v2-competition-pick').click()`);
  await capture('quest-picker-390');
  const questId = await evaluate(
    `document.querySelector('#v2Competition [data-competition-quest]').dataset.competitionQuest`,
  );
  await evaluate(`document.querySelector('#v2Competition [data-competition-quest]').click()`);
  await waitFor(`!!document.querySelector('#skyReveal .ranking .v2-competition-board')`);
  await assertPages('#skyReveal .ranking .v2-competition-board', 27);
  await capture('quest-ranking-390');
  const request = await evaluate(`window.__competitionRequests.findLast(r=>r.p_kind==='quest')`);
  assert.equal(
    request.p_grid_revision,
    canonicalQuestList().find((q) => q.id === questId).gridRevision ?? 0,
  );
  await evaluate(`document.getElementById('skyRevealSky').click()`);
  assert.equal(
    await evaluate(
      `document.querySelector('#v2Competition [data-competition-quest]').dataset.competitionQuest`,
    ),
    questId,
  );
  results.push({
    dailyPages: true,
    adventurePages: true,
    questPages: true,
    revision: request.p_grid_revision,
    questReturn: true,
  });
  await evaluate(`document.querySelector('#v2Competition [data-competition-quest]').click()`);
  await waitFor(`!!document.querySelector('#skyReveal .ranking .v2-competition-board')`);
  assert.equal(
    await evaluate(
      `(()=>{const c=document.getElementById('skyRevealCanvas'),r=document.getElementById('skyRevealResults');return c.getBoundingClientRect().bottom<=r.getBoundingClientRect().top+1})()`,
    ),
    true,
    'the drawing cannot overlap the ranking when the full list is open',
  );
  const initialTitle = await evaluate(`document.getElementById('skyRevealKicker').textContent`);
  await evaluate(
    `document.getElementById('skyReveal').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`,
  );
  assert.notEqual(
    await evaluate(`document.getElementById('skyRevealKicker').textContent`),
    initialTitle,
  );
  assert.match(
    await evaluate(`document.getElementById('skyRevealSky').textContent`),
    /autre quête/,
    'browsing keeps the Competition return',
  );
  await evaluate(
    `document.getElementById('skyReveal').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))`,
  );
  await waitFor(
    `document.querySelector('#skyReveal .v2-competition-board')?.getAttribute('aria-busy')==='false'`,
  );
  assert.equal(
    await evaluate(`document.getElementById('skyRevealKicker').textContent`),
    initialTitle,
  );
  await evaluate(`document.querySelector('#skyReveal .ranking-groups').click()`);
  await waitFor(`!!document.querySelector('#groupRankingBody .v2-competition-board')`);
  await assertPages('#groupRankingBody .v2-competition-board', 27);
  await evaluate(
    `document.querySelector('#groupRankingBody [data-competition-scope="friends"]').click()`,
  );
  await assertPages('#groupRankingBody .v2-competition-board', 15);
  await evaluate(`document.getElementById('groupRankingClose').click()`);
  const reachable = await evaluate(
    `(()=>{const b=document.getElementById('skyRevealRetry');b.scrollIntoView({block:'nearest',behavior:'instant'});const r=b.getBoundingClientRect();let top=0,bottom=innerHeight;for(let e=b.parentElement;e;e=e.parentElement){if(/auto|hidden|scroll|clip/.test(getComputedStyle(e).overflowY)){const box=e.getBoundingClientRect();top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom)}}return {ok:r.top>=top-1&&r.bottom<=bottom+1,top:r.top,bottom:r.bottom,clip:[top,bottom]}})()`,
  );
  assert.equal(reachable.ok, true, JSON.stringify(reachable));
  await capture('quest-actions-390');
  await evaluate(`document.getElementById('skyRevealRetry').click()`);
  await acknowledgeLearningMilestones(evaluate);
  assert.equal(
    await evaluate(`!!document.body.dataset.v2CompetitionContext`),
    false,
    'replay leaves the Competition navigation context',
  );
  results.push({ questReplayControlReachable: true });
  // An old General response must not replace Friends.
  await open();
  await evaluate(`window.__delayCompetition=true`);
  await tab();
  await waitFor(`window.__competitionPending?.length===1`);
  await evaluate(`document.querySelector('#v2Competition .is-scope button:last-child').click()`);
  await waitFor(`window.__competitionPending?.length===2`);
  await evaluate(`window.__competitionPending[1].answer()`);
  await settled();
  assert.match(
    await evaluate(
      `document.querySelector('#v2Competition .lumen-step .ranking-name').textContent`,
    ),
    /Friend/,
  );
  await evaluate(`window.__competitionPending[0].answer()`);
  await sleep(100);
  assert.match(
    await evaluate(
      `document.querySelector('#v2Competition .lumen-step .ranking-name').textContent`,
    ),
    /Friend/,
  );
  results.push({ reversedGeneralFriends: true });
  // Consultation of missed/future dates is read-only, and past dates page to the last human.
  await open();
  await tab();
  await settled();
  await evaluate(`document.querySelector('[data-competition-week]').click()`);
  await waitFor(`!!document.querySelector('#dailyWeekBody [data-daily-day="2026-11-25"]')`);
  await evaluate(`document.querySelector('#dailyWeekBody [data-daily-day="2026-11-25"]').click()`);
  await waitFor(`!!document.querySelector('#dailyWeekBoardPanel .v2-competition-board')`);
  await assertPages('#dailyWeekBoardPanel .v2-competition-board', 27);
  assert.equal(
    await evaluate(`document.getElementById('v2Competition').hidden`),
    true,
    'week is visible above Competition',
  );
  await capture('past-missed-390');
  assert.equal(await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`), 0);
  await evaluate(`document.querySelector('#dailyWeekBody [data-daily-day="2026-11-29"]').click()`);
  assert.equal(
    await evaluate(`document.querySelector('#dailyWeekBoardPanel .v2-competition-board')`),
    null,
  );
  results.push({ pastPages: true, missedFutureReadOnly: true });
  // The real normal-entry campaign is paused before navigating to the archive replay.
  await open();
  await evaluate(
    `document.querySelector('#v2Nav [data-v2-tab="play"]').click();document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action').click();if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()`,
  );
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(`document.getElementById('attemptMask').click()`);
  await sleep(200);
  await evaluate(
    `document.querySelector('#board .cell').click();document.getElementById('attemptPause').click()`,
  );
  const campaign = await evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))`);
  assert.equal(campaign.state, 'PAUSED');
  assert.equal(campaign.board.flat().some(Boolean), true, 'campaign grid contains the actual move');
  assert(campaign.activeDuration > 0, 'campaign has recorded playing time');
  await tab();
  await settled();
  await evaluate(`document.querySelector('[data-competition-week]').click()`);
  await waitFor(`!!document.querySelector('#dailyWeekBody [data-daily-day="2026-11-24"]')`);
  await evaluate(`document.querySelector('#dailyWeekBody [data-daily-day="2026-11-24"]').click()`);
  await waitFor(`!!document.querySelector('#dailyWeekBoardPanel .daily-archive-replay')`);
  assert.equal(await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`), 0);
  await evaluate(`document.querySelector('#dailyWeekBoardPanel .daily-archive-replay').click()`);
  await waitFor(
    `document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden`,
  );
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(
    `document.getElementById('attemptMask').click();document.querySelector('#board .cell').click();document.getElementById('attemptPause').click()`,
  );
  const preserved = () => evaluate(`JSON.parse(localStorage.getItem('lumenActiveAttemptV1'))`);
  assert.deepEqual(await preserved(), campaign, 'archive cannot mutate the campaign slot');
  await capture('archive-grid-paused-390');
  await send('Page.reload', { ignoreCache: true });
  await sleep(1600);
  await acknowledgeLearningMilestones(evaluate);
  assert.deepEqual(await preserved(), campaign, 'archive reload preserves campaign bytes');
  assert.equal(
    await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`),
    0,
    'archive is training, not a new official run',
  );
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(250);
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(250);
  await evaluate(`document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action')?.click()`);
  const restored = await preserved();
  for (const key of [
    'attemptId',
    'board',
    'activeDuration',
    'qualifying',
    'assistanceUsed',
    'helpUses',
    'runSegment',
    'startedAt',
  ])
    assert.deepEqual(restored[key], campaign[key], key + ' after archive return');
  results.push({ pausedCampaignArchiveReloadReturn: true, campaignQuest: campaign.questId });
  // Today official entry, a failed begin, and leaving its intro cannot erase the campaign.
  await open();
  await evaluate(
    `document.querySelector('#v2Nav [data-v2-tab="play"]').click();document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action').click();if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()`,
  );
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(
    `document.getElementById('attemptMask').click();document.querySelector('#board .cell').click();document.getElementById('attemptPause').click()`,
  );
  const officialCampaign = await preserved();
  await tab();
  await settled();
  await evaluate(`document.querySelector('[data-competition-play]').click()`);
  await waitFor(`!document.getElementById('dailyIntro').hidden`);
  assert.equal(await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`), 0);
  await evaluate(`window.__failDailyBegin=true;document.getElementById('dailyStart').click()`);
  await waitFor(`!document.getElementById('dailyStart').disabled`);
  assert.deepEqual(await preserved(), officialCampaign, 'failed begin preserves paused campaign');
  await evaluate(`window.__failDailyBegin=false;document.getElementById('dailyStart').click()`);
  await waitFor(`document.getElementById('dailyIntro').hidden`);
  await sleep(150);
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(
    `document.getElementById('attemptMask').click();document.querySelector('#board .cell').click();document.getElementById('attemptPause').click()`,
  );
  assert.deepEqual(await preserved(), officialCampaign, 'official run keeps campaign');
  await capture('daily-grid-paused-390');
  await send('Page.reload', { ignoreCache: true });
  await sleep(1200);
  await waitFor(`!document.getElementById('dailyIntro').hidden`);
  await evaluate(`document.getElementById('dailyLeave').click()`);
  await sleep(200);
  assert.deepEqual((await preserved()).board, officialCampaign.board);
  assert.equal((await preserved()).qualifying, officialCampaign.qualifying);
  results.push({ officialReloadAndFailedBeginPreserveCampaign: true });
  await evaluate(
    `localStorage.setItem('__dailyRun',JSON.stringify({day:'${DAY}',status:'completed',score:107}));document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`,
  );
  await settled();
  await evaluate(`document.querySelector('[data-competition-play]').click()`);
  await waitFor(`!document.getElementById('dailyResultModal').hidden`);
  await assertPages('#dailyBoardPanel .v2-competition-board', 27);
  await capture('daily-result-390');
  assert.equal(
    await evaluate(`new URL(location.href).searchParams.has('daily')`),
    false,
    'result consultation never hands off',
  );
  results.push({ completedResultReadOnly: true });
  const trainingCampaign = await preserved(),
    beforeTrainingBegins = await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`);
  await evaluate(`document.getElementById('dailyTrainAgain').click()`);
  await waitFor(
    `document.body.classList.contains('daily-mode')&&document.getElementById('dailyIntro').hidden`,
  );
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(
    `document.getElementById('attemptMask').click();document.querySelector('#board .cell').click();document.getElementById('attemptPause').click()`,
  );
  assert.deepEqual(await preserved(), trainingCampaign, 'training keeps campaign bytes');
  await send('Page.reload', { ignoreCache: true });
  await sleep(1400);
  await acknowledgeLearningMilestones(evaluate);
  assert.deepEqual(await preserved(), trainingCampaign, 'training reload keeps campaign bytes');
  assert.equal(
    await evaluate(`Number(localStorage.getItem('__dailyBegins')||0)`),
    beforeTrainingBegins,
    'training cannot start another official run',
  );
  results.push({ trainingReloadPreservesCampaign: true });

  for (const locale of ['fr', 'en', 'es']) {
    await open(locale, 360, 640);
    await tab();
    await settled();
    await capture('daily-' + locale + '-360');
    assert.equal(
      await evaluate(`document.documentElement.scrollWidth>innerWidth`),
      false,
      locale + ' no horizontal overflow',
    );
    assert.equal(await evaluate(`document.querySelectorAll('#v2Nav [data-v2-tab]').length`), 4);
    await evaluate(
      `document.querySelector('#v2Competition [data-competition-tab="rankings"]').click()`,
    );
    await settled();
    const controls = await evaluate(
      `({before:document.querySelector('[data-competition-step="-1"]').disabled,after:document.querySelector('[data-competition-step="1"]').disabled})`,
    );
    assert.equal(controls.before, true);
    assert.equal(controls.after, true, 'locked adventures cannot be entered');
    await evaluate(
      `document.querySelector('#v2Competition [data-competition-tab="challenges"]').click()`,
    );
    await settled();
    await evaluate(`document.querySelector('[data-competition-play]').click()`);
    await waitFor(`!document.getElementById('dailyIntro').hidden`);
    await evaluate(`document.getElementById('dailyStart').click()`);
    await waitFor(`document.getElementById('dailyIntro').hidden`);
    await acknowledgeLearningMilestones(evaluate);
    const fit = await evaluate(
      `(()=>{const b=document.getElementById('board').getBoundingClientRect(),a=document.querySelector('.actions').getBoundingClientRect(),nav=document.getElementById('v2Nav').getBoundingClientRect();return {fit:b.bottom<=a.top+1&&a.bottom<=nav.top+1,scroll:document.documentElement.scrollHeight>innerHeight+1,title:document.querySelector('.v2-play-quest').textContent}})()`,
    );
    assert.equal(fit.fit, true, locale + ' daily grid/actions must fit');
    assert.equal(fit.scroll, false, locale + ' no game scroll');
    await capture('daily-grid-' + locale + '-360');
  }
  results.push({ locales: ['fr', 'en', 'es'], viewport: [360, 640], lockedAdventureBounds: true });
  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} catch (error) {
  console.error(
    await evaluate(
      `JSON.stringify({url:location.href,body:document.body.className,attempt:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'null'),visible:[...document.querySelectorAll('[role=dialog]')].filter(e=>!e.hidden&&e.getClientRects().length).map(e=>[e.id,e.textContent.slice(0,300)])})`,
    ),
  );
  throw error;
} finally {
  await send('Browser.close').catch(() => {});
}
