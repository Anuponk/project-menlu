import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { competitionFixture } from './v2-competition-fixture.mjs';
import { BASE, DAY } from './v2-browser-fixture.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { addDays } from '../src/campaign/daily-challenge.js';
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
// #1598: « Classements » is the week; « Défi du jour » shows the days again.
const WEEKLY = `document.querySelector('#v2Competition [data-competition-tab="rankings"]')?.getAttribute('aria-pressed')`;
const toDay = async () => {
  if ((await evaluate(WEEKLY)) !== 'true') return;
  await evaluate(`document.querySelector('#v2Competition [data-competition-tab="day"]').click()`);
  await waitFor(`!!document.querySelector('#v2Competition [data-daily-day]')`);
};
const openToday = async () => {
  await toDay();
  await evaluate(`document.querySelector('[data-daily-day="${DAY}"]').click()`);
  await settled();
};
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

  const campaign = () =>
    evaluate(
      "(()=>{const value=JSON.parse(localStorage.getItem('lumenActiveAttemptV1'));delete value.updatedAt;return JSON.stringify(value)})()",
    );
  const click = async (selector) => {
    await evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
    await sleep(150);
  };
  await open();
  await click('#v2Nav [data-v2-tab="play"]');
  assert.equal(await evaluate("document.getElementById('v2PlayHome').hidden"), true);
  await click('#questGo');
  await click('#attemptMask');
  await click('#board .cell');
  await click('#attemptPause');
  const normal = await campaign();
  const timing = await evaluate(
    `(()=>{const count=document.getElementById('count'),time=document.getElementById('time'),a=count.getBoundingClientRect(),b=time.getBoundingClientRect();return {line:Math.abs(a.top-b.top)<3,size:getComputedStyle(count).fontSize===getComputedStyle(time).fontSize,label:getComputedStyle(document.querySelector('.v2-play-clock-label')).display,scroll:document.documentElement.scrollHeight>innerHeight+1}})()`,
  );
  assert.deepEqual(
    timing,
    { line: true, size: true, label: 'none', scroll: false },
    'Gardiens and time share one line and size',
  );
  await tab();
  await settled();
  assert.equal(
    await evaluate("document.querySelector('#v2Nav .has-daily')!==null"),
    true,
    'unplayed daily has its dot',
  );
  assert.equal(await evaluate("document.querySelectorAll('[data-competition-tab]').length"), 3);
  assert.equal(await evaluate("Number(localStorage.getItem('__dailyBegins')||0)"), 0);
  await capture('01-challenges-before-390');
  await assertPages('#v2Competition .v2-competition-board', 27);
  await click('[data-competition-week]');
  await settled();
  await capture('04-week-390');
  // #1512: the card already read this week's general ranking; opening it reads nothing more.
  assert.deepEqual(
    await evaluate(
      "[window.__competitionRequests.filter(a=>a.p_kind==='week'&&a.p_scope==='general').length," +
        WEEKLY +
        ']',
    ),
    [1, 'true'],
  );
  await openToday();
  await click('[data-competition-play]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await evaluate("document.getElementById('dailyIntro').click()");
  await waitFor("document.getElementById('dailyIntro').hidden");
  await acknowledgeLearningMilestones(evaluate);
  assert.equal(
    await evaluate("Number(localStorage.getItem('__dailyBegins')||0)"),
    0,
    'opening the grid does not begin',
  );
  assert.equal(await campaign(), normal, 'opening keeps the campaign');
  await capture('02-before-first-gesture-390');
  assert.equal(
    await evaluate("document.getElementById('v2Nav').hidden"),
    false,
    await evaluate(
      "JSON.stringify(['skyReveal','successOverlay','questStart','tutorialOverlay','endgameOverlay','dailyCelebration'].map(id=>{const e=document.getElementById(id);return [id,e?.hidden,e?.className]}))",
    ),
  );
  await click('#v2Nav [data-v2-tab="sky"]');
  assert.equal(
    await evaluate("Number(localStorage.getItem('__dailyBegins')||0)"),
    0,
    'leaving before a gesture costs nothing',
  );
  await tab();
  await settled();
  await openToday();
  await click('[data-competition-play]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await evaluate("document.getElementById('dailyIntro').click()");
  await waitFor("document.getElementById('dailyIntro').hidden");
  await click('#attemptMask');
  await waitFor("Number(localStorage.getItem('__dailyBegins')||0)===1");
  await click('#board .cell');
  await click('#attemptPause');
  const official = await evaluate(
    "(()=>{const keys=Object.keys(localStorage).filter(k=>k.endsWith(':official'));return keys.map(k=>[k,JSON.parse(localStorage.getItem(k))]).find(([k,a])=>a.mode==='challenge')})()",
  );
  assert.equal(official[1].state, 'PAUSED');
  await capture('03-paused-390');
  await click('#v2Nav [data-v2-tab="play"]');
  assert.equal(await campaign(), normal, 'campaign restored byte for byte');
  await tab();
  await settled();
  await openToday();
  await click('[data-competition-play]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await evaluate("document.getElementById('dailyIntro').click()");
  await waitFor("document.getElementById('dailyIntro').hidden");
  assert.equal(
    await evaluate(
      'JSON.parse(localStorage.getItem(' + JSON.stringify(official[0]) + ')).attemptId',
    ),
    official[1].attemptId,
    'same daily attempt',
  );
  await click('#attemptMask');
  await evaluate(
    '(()=>{const d=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(d.puz.sol.map(c=>Array.from({length:d.n},(_,i)=>i===c?2:0)))})()',
  );
  await waitFor(
    "!document.getElementById('v2Competition').hidden&&!!document.querySelector('[data-competition-training]')",
  );
  await settled();
  await capture('04-result-390');
  assert.equal(
    await evaluate("document.querySelector('#v2Nav .has-daily')!==null"),
    false,
    'completed daily clears its dot immediately',
  );
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  await sleep(1400);
  await tab();
  await settled();
  // Défis opens on today's challenge (where it is played); the week is one tap away.
  assert.equal(await evaluate(WEEKLY), 'false', 'Défis opens on the day, not the week');
  assert.equal(
    await evaluate('!!document.querySelector(\'[data-daily-day][aria-pressed="true"]\')'),
    true,
    "today's day is selected",
  );
  await openToday();
  assert.equal(
    await evaluate("document.querySelector('#v2Nav .has-daily')!==null"),
    false,
    'completed daily stays clear after reload',
  );
  assert.equal(await evaluate("!!document.querySelector('[data-competition-play]')"), false);
  assert.equal(await campaign(), normal, 'victory keeps campaign');
  const beforeTraining = await evaluate("Number(localStorage.getItem('__dailyBegins'))");
  await click('[data-competition-training]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await evaluate("document.getElementById('dailyIntro').click()");
  await waitFor("document.getElementById('dailyIntro').hidden");
  await click('#attemptMask');
  await click('#board .cell');
  assert.match(
    await evaluate("document.getElementById('v2HeaderContext').textContent"),
    /non classé/,
  );
  await capture('05-training-390');
  await click('#v2Nav [data-v2-tab="rankings"]');
  await settled();
  assert.equal(
    await evaluate("document.querySelector('#v2Nav .has-daily')!==null"),
    false,
    'training and navigation do not restore the dot',
  );
  assert.equal(await evaluate("Number(localStorage.getItem('__dailyBegins'))"), beforeTraining);
  await click('#v2Nav [data-v2-tab="play"]');
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: installed });
  installed = (
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: competitionFixture('fr', true, addDays(DAY, 1)),
    })
  ).identifier;
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  await sleep(1400);
  assert.equal(
    await evaluate("document.querySelector('#v2Nav .has-daily')!==null"),
    true,
    'a new unplayed day restores the dot',
  );
  // #1315: the ranking of an adventure opens from its card of « Chapitres et aventures ».
  const skyView = () => evaluate("document.getElementById('v2Sky').dataset.view");
  const currentCard = '#v2Sky .v2-adventure-card[data-current="true"]';
  const adventureRanking = async () => {
    if ((await skyView()) !== 'chapters') await click('#v2Sky .v2-sky-back');
    await click(currentCard + ' .v2-adventure-ranking');
  };
  const adventureSky = async () => {
    if ((await skyView()) === 'chapters') await click(currentCard + ' .v2-adventure-open');
  };
  await click('#v2Nav [data-v2-tab="sky"]');
  await adventureRanking();
  await settled();
  await capture('06-adventure-390');
  await assertPages('#v2Competition .v2-competition-board', 27);
  const swipe = async (dx, dy = 0) => {
    await evaluate(`(()=>{const sheet=document.querySelector('.v2-competition-sheet');
      for(const [type,x,y] of [['pointerdown',180,280],['pointerup',180+${dx},280+${dy}]])
        sheet.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,clientX:x,clientY:y}));})()`);
    await sleep(420);
  };
  const title = () => evaluate("document.querySelector('.v2-competition-sheet h3').textContent");
  const firstTitle = await title();
  await swipe(-110);
  await settled();
  const secondTitle = await title();
  assert.notEqual(firstTitle, secondTitle);
  const catalogue = canonicalQuestList();
  const secondId = catalogue.find((q) => q.packId !== catalogue[0].packId).packId;
  const quests = catalogue.filter((q) => q.packId === secondId);
  assert.equal(await evaluate('window.__competitionRequests.at(-1).p_id'), secondId);
  await click('[data-competition-view="quest"]');
  await settled();
  const questLabel = () =>
    evaluate("document.querySelector('.v2-competition-adventure strong').textContent");
  assert.equal(await questLabel(), 'Quête 1');
  assert.equal(await title(), secondTitle);
  assert.equal(
    await evaluate("document.querySelector('.v2-competition-adventure button').disabled"),
    true,
  );
  assert.equal(
    await evaluate(
      "!!document.querySelector('.v2-competition-sheet .is-mine,.v2-competition-sheet .lumen-my-position,.v2-competition-sheet .v2-competition-primary')",
    ),
    false,
  );
  await swipe(10, -120);
  assert.equal(await questLabel(), 'Quête 1');
  await swipe(-110);
  assert.equal(await questLabel(), 'Quête 2');
  const request = await evaluate('window.__competitionRequests.at(-1)');
  assert.equal(request.p_id, quests[1].id);
  assert.equal(request.p_grid_revision, quests[1].gridRevision ?? 0);
  await click('.v2-competition-adventure button');
  assert.equal(await questLabel(), 'Quête 1');
  await capture('07-quest-390');
  // #1545: thirty virtual companions join the list of a quest: all reachable over the
  // pages, as plain rows without any notice (#1580). The times decide: one of them is second, on the podium.
  await evaluate(
    'window.__companions=Array.from({length:30},(_,i)=>({id:i,nickname:"Compagnon"+i,score:52+i*4}))',
  );
  await click('[data-competition-view="board"]');
  await click('#v2HeaderContext .v2-competition-back');
  await click('#v2Nav [data-v2-tab="sky"]');
  await adventureRanking();
  await settled();
  await swipe(-110);
  await settled();
  await click('[data-competition-view="quest"]');
  await settled();
  const companions = [];
  let humans = 0;
  for (;;) {
    await waitFor(
      `document.querySelector('.v2-competition-board').getAttribute('aria-busy')==='false'`,
    );
    const page = await evaluate(`(()=>{const root=document.querySelector('.v2-competition-board'),
      list=[...root.querySelectorAll('.lumen-rank-row.is-companion')],next=root.querySelector('.v2-competition-pages button:last-child');
      return {ids:list.map(e=>Number(e.dataset.companion)),tags:list.some(e=>/Virtuel|✧/.test(e.textContent)),notice:root.textContent.includes('temps simulés'),
       ranked:list.some(e=>e.dataset.place),humans:root.querySelectorAll('.lumen-rank-row:not(.is-companion)').length,
       podium:[...root.querySelectorAll('.lumen-step')].sort((a,b)=>a.dataset.position-b.dataset.position).map(e=>e.querySelector('.ranking-name').textContent),wide:root.scrollWidth>root.clientWidth,next:!!next&&!next.disabled}})()`);
    assert.deepEqual(
      [page.tags, page.notice, page.ranked, page.wide],
      [false, false, false, false],
    );
    assert.deepEqual(page.podium, ['All 1', 'Compagnon0', 'All 2'], 'the three best times');
    if (!companions.length) await capture('07-quest-companions-390');
    companions.push(...page.ids);
    humans += page.humans;
    if (!page.next) break;
    await click('.v2-competition-board .v2-competition-pages button:last-child');
  }
  assert.equal(humans, 25);
  assert.deepEqual(
    [...companions].sort((x, y) => x - y),
    Array.from({ length: 29 }, (_, i) => i + 1),
  );
  await evaluate('window.__companions=[]');
  await click('[data-competition-view="board"]');
  assert.equal(await title(), secondTitle);
  await swipe(110);
  assert.equal(await title(), firstTitle);
  assert.equal(await campaign(), normal);
  await click('#v2HeaderContext .v2-competition-back');
  assert.equal(await evaluate("!document.getElementById('mapModal').hidden"), true);

  // #1580, the owner's phone on 02/01: a solved quest with one player. Its podium showed one
  // card while the list below had lines 2 and 3; both now come from the same order.
  await evaluate(
    'window.__questPlayers=1;window.__companions=Array.from({length:9},(_,i)=>({id:i,nickname:"Repère "+i,score:44+i*41}))',
  );
  await click('#v2Nav [data-v2-tab="sky"]');
  await adventureSky();
  await click('#v2Sky .v2-quest-row[data-state="solved"]');
  await waitFor("document.querySelectorAll('#skyReveal .v2-competition-list > li').length>0");
  const review =
    await evaluate(`(()=>{const root=document.querySelector('#skyReveal .ranking'),steps=[...root.querySelectorAll('.lumen-step')].sort((a,b)=>a.dataset.position-b.dataset.position);
    return {podium:steps.map(e=>e.querySelector('.ranking-name').textContent),podiums:root.querySelectorAll('.lumen-podium').length,
     lines:[...root.querySelectorAll('.v2-competition-list .lumen-rank')].map(e=>Number(e.textContent)),names:[...root.querySelectorAll('.player-link')].map(e=>e.textContent),
     marked:/virtuel|simulé/i.test(root.textContent),wide:document.documentElement.scrollWidth>innerWidth}})()`);
  assert.deepEqual(review.podium, ['Repère 0', 'All 1', 'Repère 1']);
  assert.deepEqual(review.lines, [4, 5, 6, 7, 8, 9, 10]);
  assert.equal(new Set(review.names).size, 10, 'ten rows, no duplicate');
  assert.deepEqual([review.podiums, review.marked, review.wide], [1, false, false]);
  await capture('07-review-one-player');
  await evaluate('delete window.__questPlayers;window.__companions=[]');
  await click('#v2Nav [data-v2-tab="sky"]');

  // Both review entry points share the same shell; every tab must dismiss the review.
  for (const origin of ['sky', 'competition'])
    for (const destination of ['play', 'sky', 'rankings', 'social']) {
      await click('#v2Nav [data-v2-tab="sky"]');
      if (origin === 'sky') {
        await adventureSky();
        await click('#v2Sky .v2-quest-row[data-state="solved"]');
      } else {
        await adventureRanking();
        await settled();
        await click('[data-competition-view="quest"]');
        await settled();
      }
      if (origin === 'sky') await waitFor("!document.getElementById('skyReveal').hidden");
      assert.equal(
        await evaluate(
          `(()=>{const nav=document.getElementById('v2Nav');return !nav.hidden&&[...nav.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b})})()`,
        ),
        true,
        origin + ' review tabs are clickable',
      );
      await click('#v2Nav [data-v2-tab="' + destination + '"]');
      assert.equal(
        await evaluate("document.getElementById('skyReveal').hidden"),
        true,
        origin + ' → ' + destination + ' leaves the review',
      );
      assert.equal(await campaign(), normal, 'review navigation preserves the paused campaign');
    }

  // A fresh official attempt can be abandoned only after confirmation.
  await open();
  await tab();
  await settled();
  await openToday();
  await click('[data-competition-play]');
  await waitFor("document.body.classList.contains('daily-mode')");
  await evaluate("document.getElementById('dailyIntro').click()");
  await waitFor("document.getElementById('dailyIntro').hidden");
  // #1170: on a challenge grid the menu is usable above the start mask and closing it
  // by an outside tap never spends the single attempt.
  await click('#v2PlayMore');
  assert.equal(
    await evaluate(
      '(()=>{const e=document.querySelector(\'[data-v2-menu="rules"]\'),b=e.getBoundingClientRect();return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===e})()',
    ),
    true,
    'the menu is above the challenge start mask',
  );
  {
    const box = JSON.parse(
      await evaluate(
        "(()=>{const b=document.getElementById('attemptMask').getBoundingClientRect();return JSON.stringify({x:b.left+b.width/2,y:b.bottom-30})})()",
      ),
    );
    for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', { type, ...box, button: 'left', clickCount: 1 });
    await sleep(250);
  }
  assert.deepEqual(
    await evaluate(
      "({menu:document.getElementById('v2PlayMenu').hidden,mask:document.getElementById('attemptMask').hidden,begins:Number(localStorage.getItem('__dailyBegins')||0)})",
    ),
    { menu: true, mask: false, begins: 0 },
  );
  await evaluate('window.__failDailyBegin=true');
  await click('#attemptMask');
  assert.equal(
    await evaluate("Number(localStorage.getItem('__dailyBegins')||0)"),
    0,
    'failed begin never engages the local attempt',
  );
  assert.equal(await evaluate("document.getElementById('attemptMask').hidden"), false);
  await evaluate('window.__failDailyBegin=false');
  await click('#attemptMask');
  await waitFor("Number(localStorage.getItem('__dailyBegins')||0)===1");
  await click('#v2PlayMore');
  await click('[data-v2-menu="quit"]');
  await waitFor("!document.getElementById('abandonConfirm').hidden");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('__dailyRun')).status"), 'started');
  await capture('08-confirm-abandon-390');
  await click('#abandonConfirmYes');
  await waitFor("JSON.parse(localStorage.getItem('__dailyRun')).status==='abandoned'");
  assert.equal(
    await evaluate("JSON.parse(localStorage.getItem('__dailyRun')).status"),
    'abandoned',
  );
  for (const locale of ['fr', 'en', 'es']) {
    await open(locale, 360, 640);
    await tab();
    await settled();
    await capture('challenges-' + locale + '-360');
    await openToday();
    await click('[data-competition-play]');
    await waitFor("document.body.classList.contains('daily-mode')");
    await evaluate("document.getElementById('dailyIntro').click()");
    await waitFor("document.getElementById('dailyIntro').hidden");
    assert.equal(
      await evaluate('document.documentElement.scrollHeight<=innerHeight+1'),
      true,
      locale + ' grid fits',
    );
    assert.equal(await evaluate("document.querySelectorAll('#v2Nav button').length"), 4);
    await capture('grid-' + locale + '-360');
  }
  // Real placements cross the midpoint; feedback must never cover a cell or move the board.
  for (const [width, height, cramped] of [
    [360, 640, false],
    [390, 804, false],
    [360, 640, true],
  ]) {
    await open('fr', width, height);
    await click('#v2Nav [data-v2-tab="play"]');
    await evaluate(
      `(()=>{lumenDiagnostics.setupQuest(13);if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()})()`,
    );
    await click('#attemptMask');
    const targets = await evaluate(
      `(()=>{const d=lumenDiagnostics.snapshot();return d.puz.sol.slice(0,Math.ceil(d.n/2)).map((c,r)=>r*d.n+c)})()`,
    );
    const place = async (index) => {
      const selector = '#board .cell:nth-child(' + (index + 1) + ')';
      await click(selector);
      await click(selector);
    };
    for (const index of targets.slice(0, -1)) await place(index);
    if (cramped) {
      await evaluate("document.getElementById('v2PlayZone').style.height='1px'");
      // Let the existing ResizeObserver fit the artificial viewport before measuring.
      await evaluate(
        'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',
        true,
      );
    }
    const geometry = () =>
      evaluate(
        `JSON.stringify(['board','v2PlayHead','v2Nav'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}))`,
      );
    const before = await geometry();
    await place(targets.at(-1));
    await sleep(100);
    const feedback = () =>
      evaluate(
        `(()=>{const e=document.getElementById('rewardToast'),s=getComputedStyle(e),r=e.getBoundingClientRect(),z=document.getElementById('v2PlayZone').getBoundingClientRect();return {text:e.textContent,visible:s.visibility!=='hidden'&&s.display!=='none'&&Number(s.opacity)>0,fits:r.top>=z.top&&r.bottom<=z.bottom+1&&r.left>=z.left&&r.right<=z.right+1,scroll:document.documentElement.scrollHeight>innerHeight+1,cells:[...document.querySelectorAll('#board .cell')].every(c=>{const r=c.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.cell')===c})}})()`,
      );
    let shown = await feedback();
    assert.match(shown.text, /Mi-chemin/);
    assert.equal(
      shown.visible,
      !cramped,
      'midpoint is omitted when the reserved space is too small',
    );
    if (!cramped)
      assert.equal(shown.fits, true, 'midpoint fits below the commands in the hint space');
    assert.equal(shown.scroll, false);
    assert.equal(shown.cells, true, 'every cell remains reachable');
    assert.equal(await geometry(), before, 'midpoint never moves or shrinks the grid');
    if (!cramped) {
      await capture('midpoint-' + width);
      await click('#hint');
      await waitFor("!document.getElementById('hintCard').hidden");
      shown = await feedback();
      assert.equal(shown.visible, false, 'an opened hint immediately takes priority');
      assert.equal(await geometry(), before, 'hint priority does not move the grid');
      await capture('midpoint-hint-' + width);
    }
  }
  // #1133 follow-up: the week period is never cut on small phones.
  await open();
  await tab();
  await waitFor("document.querySelector('#v2Competition .v2-period-label')");
  for (const width of [320, 360, 390]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 740,
      mobile: true,
      deviceScaleFactor: 1,
    });
    await sleep(300);
    const header =
      await evaluate(`(()=>{const ctx=document.querySelector('.v2-competition-sheet'),p=ctx?.querySelector('.v2-period'),l=p?.querySelector('.v2-period-label');
      return p?{fits:p.scrollWidth<=ctx.clientWidth+0.5&&[...p.children].reduce((a,e)=>a+e.getBoundingClientRect().width,0)<=ctx.clientWidth+0.5,cut:l.scrollWidth>l.clientWidth+0.5,
        sound:!!document.getElementById('v2Sound')?.getClientRects().length,overflowX:document.documentElement.scrollWidth>innerWidth}:null})()`);
    assert.ok(header, 'week selector is present');
    assert.deepEqual(
      header,
      { fits: true, cut: false, sound: true, overflowX: false },
      'header period fits at ' + width,
    );
  }
  // #1057: Advent dressing of Défis (V2). The season is forced on/off on <body> so
  // the check does not depend on the real date; data and network are unchanged.
  for (const width of [320, 390]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 740,
      mobile: true,
      deviceScaleFactor: 1,
    });
    if (installed)
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: installed });
    await evaluate(
      `(()=>{try{localStorage.removeItem('__competitionSeeded');localStorage.removeItem('__dailyRun')}catch{}})()`,
    );
    installed = (
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: competitionFixture('fr', true, '2026-12-02'),
      })
    ).identifier;
    // The shared fixture's week is 23–29 November; serve the Advent week 30 Nov–6 Dec.
    const weekPatch = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(()=>{const make=window.supabase.createClient;window.supabase.createClient=(...a)=>{const c=make(...a),rpc=c.rpc;c.rpc=async(name,args)=>{
        if(name==='lumen_daily_week'){const today='2026-12-02',base=new Date((args?.p_day||today)+'T12:00:00Z'),mon=new Date(+base-((base.getUTCDay()+6)%7)*864e5);
          const days=Array.from({length:7},(_,i)=>{const d=new Date(+mon+i*864e5).toISOString().slice(0,10);return d>today?{day:d,state:'future'}:{day:d,state:'completed',final:d<today,run:{day:d,status:'completed',seconds:60,score:60}}});
          return {data:{monday:mon.toISOString().slice(0,10),days,scoring:'chrono',closed:false,premium:false,required:3,completed:3,server_now:today+'T12:00:00Z'}}}
        return rpc(name,args)};return c}})()`,
    });
    await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
    await sleep(1400);
    await acknowledgeLearningMilestones(evaluate);
    await click('#v2Nav [data-v2-tab="rankings"]');
    await settled();
    const look = async (day) => {
      if (day) await toDay();
      return evaluate(
        `(async()=>{${day ? `document.querySelector('[data-daily-day="${day}"]').click();` : `document.querySelector('[data-competition-week]').click();`}
        await new Promise(r=>setTimeout(r,500));const h=document.querySelector('.v2-competition-heading'),chip=h?.querySelector('.v2-advent-chip'),sheet=document.querySelector('.v2-competition-sheet');
        const deco=h?getComputedStyle(h,'::before').backgroundImage:'none',step=document.querySelector('.v2-competition-sheet .ranking-step-1');
        return {advent:h?.dataset.advent??null,chip:chip&&getComputedStyle(chip).display!=='none'?chip.textContent:null,label:chip?.getAttribute('aria-label')??null,
          garland:deco!=='none'&&deco!=='',podium:step?getComputedStyle(step).boxShadow!=='none':null,height:Math.round(h.getBoundingClientRect().height),
          scrollX:document.documentElement.scrollWidth>innerWidth,filters:document.querySelectorAll('.v2-competition-sheet [aria-pressed]').length}})()`,
        true,
      );
    };
    await evaluate(`document.body.dataset.seasonal='winter-stars'`);
    const advent = await look('2026-12-02');
    assert.equal(advent.advent, 'day');
    assert.equal(advent.chip, '✧ 2/24', 'the Advent case number on the existing heading');
    assert.equal(advent.label, 'Défi de l’Avent, Jour 2/24');
    assert.equal(advent.garland, true, 'a small garland in the existing space');
    if (advent.podium !== null)
      assert.equal(advent.podium, true, 'a discreet gold accent around the podium');
    assert.equal(advent.scrollX, false, 'no horizontal scroll at ' + width);
    const outside = await look('2026-11-30');
    assert.equal(outside.advent, null, 'a day outside the event gets no case number');
    assert.equal(outside.chip, null);
    const week = await look(null);
    assert.equal(week.advent, 'week', 'Ma semaine: palette and motif in its heading only');
    assert.equal(week.chip, null, 'no case number on the week');
    assert.equal(week.garland, true, 'the week heading keeps the garland motif');
    await evaluate(`delete document.body.dataset.seasonal`);
    const normal = await look('2026-12-02');
    assert.equal(
      normal.chip,
      null,
      'outside the season (from 25 December) the normal theme returns',
    );
    assert.equal(normal.garland, false);
    assert.equal(normal.height, advent.height, 'the dressing adds no height to the ranking');
    await capture('08-normal-day-' + width);
    const normalWeek = await look(null);
    assert.equal(normalWeek.garland, false);
    assert.equal(normalWeek.height, week.height, 'the week dressing adds no height either');
    await evaluate(`document.body.dataset.seasonal='winter-stars'`);
    await look('2026-12-02');
    await capture('06-advent-day-' + width);
    await evaluate(`document.querySelector('[data-competition-week]').click()`);
    await sleep(500);
    await capture('07-advent-week-' + width);
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: weekPatch.identifier });
    results.push({ adventDressing: width });
  }
  results.push({
    directPlay: true,
    selector: true,
    pagedRankings: true,
    firstGesture: true,
    campaignPreserved: true,
    resumedDaily: true,
    training: true,
    abandon: true,
    adventureAndQuestReturn: true,
  });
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
