// #1081 PR 2 · Real page: the shipped V2 Mon ciel overview (fixture backend). Arrival
// in Mon ciel, one card per catalogue constellation, vertical scrolling, overview
// filter, detail and return, and the same V2 without any former preview grant (#1115).
// #1257: independent blocks — each opens its own page, all of them run, and every
// failure is listed in one pass. Mon ciel is driven through `v2-sky-driver.mjs`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { CHAPTERS } from '../src/campaign/chapters.js';
import { verifyChapterProgress, verifySkyChapterNavigation } from './v2-sky-chapter-browser.mjs';

const { send, evaluate, errors } = await connectBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
import { OWNER, BASE, DAY, dailyQuest, fixture } from './v2-browser-fixture.mjs';
import { skyDriver, blockRunner } from './v2-sky-driver.mjs';
const monCiel = skyDriver({ evaluate, sleep });
const { block, report } = blockRunner();
async function open({
  width,
  height,
  grant = true,
  daily = null,
  variant,
  controlled = false,
  locale = 'fr',
  extra = '',
}) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile: width < 700,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(grant, daily, variant, controlled, locale) + extra,
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1200);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const state = () =>
  evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none'&&!el.closest('[hidden]');
    const sheet=document.querySelector('#mapModal .map-sheet'),sky=document.getElementById('v2Sky');
    const nav=document.getElementById('v2Nav');
    const bottom=Math.max(...[...(sky?.querySelectorAll('*')??[])].map(e=>e.getBoundingClientRect().bottom));
    return {ux:document.documentElement.dataset.ux??'v1',map:!document.getElementById('mapModal').hidden,
     sky:v(sky),v1:v(document.getElementById('sectorTabs')),detail:v(document.getElementById('mapDetail')),
     cards:sky?sky.querySelectorAll('.v2-compact-slide,.v2-card').length:0,mode:sky?.dataset.mode,rows:sky?sky.querySelectorAll('.v2-quest-row').length:0,
     fits:!!sheet&&sheet.scrollHeight<=sheet.clientHeight+1&&bottom<=(nav&&!nav.hidden?nav.getBoundingClientRect().top:innerHeight)+1,
     states:[...(sky?.querySelectorAll('.v2-compact-slide')??[])].map(c=>c.dataset.state),
     percents:[...(sky?.querySelectorAll('.v2-card-percent')??[])].map(c=>c.textContent),
     notice:!document.getElementById('adventureNotice')?.hidden,inline:!!sky?.querySelector('.v2-premium-banner'),
     locked:sky?.dataset.locked==='true'}})()`);

const results = [];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  await block("#1235: the portrait touch layout combines the existing entry points.", async () => {
  // #1235: the portrait touch layout combines the existing entry points.
  {
    const inherited = canonicalQuestList().find((q) => q.id === 'base-q022');
    const replay = canonicalQuestList()[0];
    const qa = `{
      const create = window.supabase.createClient;
      window.supabase.createClient = (...args) => {
        const client = create(...args);
        const rpc = client.rpc;
        client.rpc = (name, args) => {
          if (name === 'lumen_my_revised_quest_stats' && args.p_constellation === '${inherited.constellationId}') {
            window.__revisedReads = (window.__revisedReads || 0) + 1;
            return Promise.resolve({ data: {
              places: { '${inherited.id}': 8 },
              records: { '${inherited.id}': { ${inherited.previousGridRevision}: 27 } },
            }});
          }
          return rpc(name, args);
        };
        return client;
      };
      localStorage.setItem('lumenQualifyingStartsV1', JSON.stringify({
        '${OWNER}': { '${inherited.id}': new Date().toISOString(), '${replay.id}': new Date().toISOString() },
      }));
    }`;
    const click = (selector) =>
      evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    async function capturePortrait(name) {
      if (!process.env.LUMEN_SKY_CAPTURE_DIR) return;
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        process.env.LUMEN_SKY_CAPTURE_DIR + '/' + name + '.png',
        Buffer.from(data, 'base64'),
      );
    }
    const caption = () =>
      evaluate(`({
      adventure: v2Sky.querySelector('.v2-sky-back')?.dataset.adventure ?? null,
      constellation: v2Sky.querySelector('.v2-compact-panel')?.dataset.constellationId,
      position: v2Sky.querySelector('.v2-compact-carousel h3')?.textContent,
    })`);
    const swipe = async (selector, direction = 1) => {
      const p =
        await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return [r.left + r.width*.74, r.left + r.width*.25, r.top + r.height*.55]})()`);
      const [x0, x1, y] = direction === 1 ? p : [p[1], p[0], p[2]];
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(180);
    };
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await open({ width: 412, height: 915, variant: 'mixed', daily: 'open', extra: qa });
    await click('#v2Nav [data-v2-tab=rankings]');
    assert.equal(await evaluate("!document.getElementById('v2Competition').hidden"), true);
    await click('#v2Nav [data-v2-tab=sky]');
    assert.equal(await evaluate('v2Sky.dataset.mode'), 'compact');
    assert.equal(
      await evaluate(
        "document.querySelector('#v2Nav [data-v2-tab=rankings]').classList.contains('has-daily')",
      ),
      true,
    );
    const first = await caption();
    // #1315 (navigation): one line at the top names the chapter and the adventure. No
    // adventure banner, no chapter selector, no adventure arrows, no composite percentage.
    assert.deepEqual(
      await evaluate(`(()=>{const back=v2Sky.querySelector('.v2-sky-back');
        return {view:v2Sky.dataset.view,chapter:back.querySelector('.v2-sky-back-chapter').textContent,
          adventure:!!back.querySelector('.v2-sky-back-adventure').textContent,
          former:v2Sky.querySelectorAll('.v2-sky-summary,[data-v2-step],.v2-sky-percent,.v2-sky-progress,.v2-chapter-page,.v2-sky-explore,.v2-sky-explorer').length
            +document.querySelectorAll('#v2ChapterButton,#v2ChapterMenu').length,
          pages:v2Sky.querySelectorAll('.v2-compact-pages').length,
          counters:[...v2Sky.querySelectorAll('.v2-detail-total > span')].map(e=>e.textContent.replace(/\\d+/g,'n').replace(/s$/,''))}})()`),
      {
        view: 'sky',
        chapter: 'Chapitre I',
        adventure: true,
        former: 0,
        pages: 0,
        // #1318: two separate counters, solved then mastered.
        counters: ['n/n résolue', 'n/n maîtrisée'],
      },
    );
    await click('.v2-detail-total');
    assert.match(
      await evaluate("v2Sky.querySelector('.v2-progress-explanation:not([hidden]) .v2-count-adventure').textContent"),
      /^Aventure : \d+\/\d+ résolues? · \d+\/\d+ maîtrisées?$/,
    );
    await click('.v2-detail-total');

    const snapshot = () =>
      evaluate(`(()=>{
      const rows=[...v2Sky.querySelectorAll('.v2-quest-row')];
      const nav=document.querySelector('#v2Nav').getBoundingClientRect();
      return {numbers:rows.map(r=>+r.querySelector('.v2-quest-number').textContent),
        lines:[...rows.reduce((counts,row)=>{const top=Math.round(row.getBoundingClientRect().top);return counts.set(top,(counts.get(top)||0)+1)},new Map())].sort((a,b)=>a[0]-b[0]).map(e=>e[1]),
        states:[...new Set(rows.map(r=>r.dataset.state))],
        fits:rows.every(r=>r.getBoundingClientRect().bottom<=nav.top),
        badges:rows.map(r=>r.querySelectorAll('.v2-quest-badge').length)};
    })()`);
    let layout = await snapshot();
    assert.deepEqual(layout.numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Dismiss the first-visit mastery tip through its own button. While it occupies
    // space the same fit check is allowed to keep the smaller journey.
    await evaluate("v2Sky.querySelector('.v2-hint-close')?.click() ?? null");
    await sleep(100);
    layout = await snapshot();
    assert.deepEqual(layout.lines, [4, 3, 3], 'Pixel 6 has room for 4/3/3');
    await capturePortrait('pixel-6-4-3-3');
    assert.ok(layout.fits, 'ten quests fit in the Pixel 6 portrait');
    assert.ok(layout.badges.every((count) => count === 4));
    // #1318: « Résolue » / « Maîtrisée » stay in the foreground; the badge dots, the rank
    // and the time of each quest show with the badge detail only.
    assert.equal(await evaluate("getComputedStyle(v2Sky.querySelector('.v2-quest-badges')).display"), 'none');
    await click('.v2-detail-total');
    assert.equal(await evaluate("v2Sky.hasAttribute('data-badge-detail')"), true);
    // #1255: the four dots sit on the lower arc of each circle, symmetrical, in order.
    const arcs = await evaluate(`[...v2Sky.querySelectorAll('.v2-quest-row')].map(row=>{
      const c=row.querySelector('.v2-quest-number').getBoundingClientRect(),
        d=[...row.querySelectorAll('.v2-quest-badge')].map(e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,e.dataset.badge]});
      const cx=c.left+c.width/2,cy=c.top+c.height/2,rad=c.width/2;
      return {order:d.map(x=>x[2]).join(),below:d.every(([,y])=>y>cy),
        onEdge:d.every(([x,y])=>Math.abs(Math.hypot(x-cx,y-cy)-rad)<=2.5),
        symmetric:Math.abs((d[0][0]+d[3][0])/2-cx)<1.5&&Math.abs(d[0][1]-d[3][1])<1&&Math.abs(d[1][1]-d[2][1])<1,
        leftToRight:d.every((p,i)=>!i||p[0]>d[i-1][0]),separateRow:!!row.querySelector('.v2-quest-badges:not(.v2-quest-number *)')}})`);
    for (const arc of arcs)
      assert.deepEqual(arc, {
        order: 'speed,autonomy,noError,mastery',
        below: true,
        onEdge: true,
        symmetric: true,
        leftToRight: true,
        separateRow: false,
      });
    await click('.v2-detail-total');
    assert.equal(await evaluate("v2Sky.hasAttribute('data-badge-detail')"), false);
    await swipe('.v2-compact-rail');
    assert.equal(
      (await caption()).adventure,
      first.adventure,
      '#1083: constellation swipe leaves adventure alone',
    );
    assert.notEqual((await caption()).constellation, first.constellation);
    await swipe('.v2-quest-rows', -1);
    assert.deepEqual(
      await caption(),
      first,
      'swiping across quest buttons changes only the constellation',
    );
    assert.equal(
      await evaluate("document.getElementById('skyReveal').hidden"),
      true,
      'the swipe does not open a quest',
    );
    await swipe('.v2-quest-rows');
    assert.notEqual((await caption()).constellation, first.constellation);
    await click('[data-v2-constellation-step="-1"]');
    assert.deepEqual(await caption(), first);
    const previous = '[data-v2-constellation-step="-1"]';
    for (
      let moves = 0;
      moves < 10 && (await evaluate(`!document.querySelector('${previous}').disabled`));
      moves++
    )
      await click(previous);
    assert.ok(await evaluate(`document.querySelector('${previous}').disabled`));
    const boundary = await caption();
    await swipe('.v2-compact-rail', -1);
    assert.deepEqual(await caption(), boundary, 'no wrap at the start of the sky');

    // #1315 (navigation): arrows and swipes stay inside the adventure shown. After its last
    // constellation nothing moves, even with another accessible adventure after it.
    await evaluate(
      `(async()=>{
      const { contentMapModel }=await import('./src/campaign/content.js');
      const model=contentMapModel();
      const packs=model.skies[0].packs.map((pack,i)=>i===1?{...pack,accessible:true}:pack);
      lumenDiagnostics.setSkyCatalogue({...model,skies:[{...model.skies[0],packs}]});
    })()`,
      true,
    );
    const following = '[data-v2-constellation-step="1"]';
    for (
      let moves = 0;
      moves < 12 && (await evaluate(`!document.querySelector('${following}').disabled`));
      moves++
    )
      await click(following);
    const end = await caption();
    assert.equal(end.adventure, first.adventure, 'the arrows never leave the adventure');
    const [, last, count] = /(\d+) \/ (\d+)$/.exec(end.position);
    assert.equal(last, count, 'the last constellation of the adventure');
    await swipe('.v2-compact-rail');
    assert.deepEqual(await caption(), end, 'no swipe into the next adventure');
    await capturePortrait('carrousel-fin-aventure');

    // « Chapitres et aventures » opens from the line at the top: one row per chapter, the
    // chapter of the adventure unfolded, its card marked; coming back moves nothing.
    const beforeList = await caption();
    await click('.v2-sky-back');
    assert.deepEqual(
      await evaluate(`(()=>{const rows=[...v2Sky.querySelectorAll('.v2-chapter-row[data-chapter]')],open=rows.filter(r=>r.dataset.open==='true');
        const current=v2Sky.querySelectorAll('.v2-adventure-card[data-current=true]');
        return {view:v2Sky.dataset.view,title:v2Sky.querySelector('.v2-chapters-head h2').textContent,rows:rows.length,
          open:open.map(r=>r.dataset.chapter).join(),expanded:open[0]?.querySelector('.v2-chapter-line').getAttribute('aria-expanded'),
          percents:rows.every(r=>/^Terminé \\d+\\s%$/.test(r.querySelector('.v2-progress-done .v2-progress-full').textContent)&&/^Maîtrisé \\d+\\s%$/.test(r.querySelector('.v2-progress-mastered .v2-progress-full').textContent)),
          locked:rows.filter(r=>r.dataset.state==='locked').length,
          current:current.length,here:current[0]?.dataset.adventure,label:current[0]?.querySelector('.v2-adventure-state').textContent,
          carousel:!!v2Sky.querySelector('.v2-compact-carousel'),focus:document.activeElement.matches('.v2-adventure-card[data-current=true] .v2-adventure-open')}})()`),
      {
        view: 'chapters',
        title: 'Chapitres et aventures',
        rows: CHAPTERS.length,
        open: 'chapter-01',
        expanded: 'true',
        percents: true,
        // #1266: every published chapter is listed, closed ones behind their padlock.
        locked: CHAPTERS.length - 1,
        current: 1,
        here: first.adventure,
        label: 'Aventure actuelle',
        carousel: false,
        focus: true,
      },
    );
    // Touching the line again folds the chapter; touching it once more unfolds it.
    await click('.v2-chapter-row[data-chapter=chapter-01] .v2-chapter-line');
    assert.equal(await evaluate("v2Sky.querySelectorAll('.v2-chapter-row[data-open=true],.v2-adventure-card').length"), 0);
    await click('.v2-chapter-row[data-chapter=chapter-01] .v2-chapter-line');
    // A closed chapter says when it opens, and folds the one that was open.
    await click('.v2-chapter-row[data-chapter=chapter-02] .v2-chapter-line');
    assert.deepEqual(
      await evaluate(`({open:[...v2Sky.querySelectorAll('.v2-chapter-row[data-open=true]')].map(r=>r.dataset.chapter).join(),
        reason:!!v2Sky.querySelector('.v2-chapter-row[data-chapter=chapter-02] .v2-chapter-reason')?.textContent,cards:v2Sky.querySelectorAll('.v2-adventure-card').length})`),
      { open: 'chapter-02', reason: true, cards: 0 },
    );
    assert.equal(await monCiel.openAdventure(first.adventure), true);
    assert.deepEqual(await caption(), beforeList, 'back on the same constellation, no quest opened');
    assert.deepEqual(
      await evaluate("({reveal:document.getElementById('skyReveal').hidden,focus:document.activeElement.className})"),
      { reveal: true, focus: 'v2-sky-back' },
    );
    // The constellation of the inherited record is reached with the carousel arrows.
    for (const direction of [-1, 1])
      for (
        let moves = 0;
        moves < 40 &&
        (await caption()).constellation !== inherited.constellationId &&
        (await evaluate(`!v2Sky.querySelector('[data-v2-constellation-step="${direction}"]').disabled`));
        moves++
      )
        await click(`[data-v2-constellation-step="${direction}"]`);
    assert.equal((await caption()).constellation, inherited.constellationId);
    layout = await snapshot();
    assert.ok(layout.states.includes('solved') && layout.states.includes('locked'));
    const row = `[data-quest-id="${inherited.id}"]`;
    assert.deepEqual(
      await evaluate(`(()=>{const row=v2Sky.querySelector('${row}');
      return {rank:row.querySelector('.v2-quest-rank').textContent,time:row.querySelector('.v2-quest-time').textContent,
        earned:row.querySelectorAll('.is-earned').length,cooldown:!!row.querySelector('.v2-quest-cooldown')};})()`),
      { rank: '#8', time: '0:27', earned: 3, cooldown: true },
    );
    assert.equal(
      await evaluate('window.__revisedReads'),
      1,
      'one grouped read for ranks and inherited time',
    );
    await click('.v2-quest-row[data-state=locked]');
    assert.ok(
      await evaluate("v2Sky.querySelector('.v2-quest-reason:not([hidden])')?.textContent.length"),
    );
    assert.equal(await evaluate("v2Sky.querySelectorAll('[data-badges-view]').length"), 0);
    assert.equal(await evaluate("getComputedStyle(v2Sky.querySelector('.v2-quest-time')).display"), 'none');
    await click('.v2-detail-total');
    assert.notEqual(
      await evaluate("getComputedStyle(v2Sky.querySelector('.v2-quest-time')).display"),
      'none',
    );
    await click('.v2-detail-total');
    assert.equal(await evaluate("v2Sky.querySelectorAll('.v2-detail-count').length"), 4);
    await click('.v2-detail-badges');
    assert.equal(await evaluate("!document.querySelector('#badgeRulesModal').hidden"), true);
    await click('#closeBadgeRules');
    await click('.v2-detail-fact');
    assert.equal(await evaluate("document.querySelector('#constellationFact').open"), true);
    await click('#constellationFact header button');
    // The sheet gives the focus back to its button once closed: let it settle.
    await sleep(200);
    // #1315: two rankings, each on its own perimeter. The one of the constellation opens
    // from Mon ciel; the one of the adventure from its card.
    await click('.v2-constellation-ranking');
    assert.deepEqual(
      await evaluate("({open:!document.getElementById('groupRankingModal').hidden,title:document.getElementById('groupRankingTitle').textContent})"),
      { open: true, title: 'Classement de la constellation' },
    );
    await click('#groupRankingClose');
    assert.equal(
      await evaluate("(e=>e.tagName+'#'+e.id+'.'+e.className+' modal:'+document.getElementById('groupRankingModal').hidden+' links:'+v2Sky.querySelectorAll('.v2-constellation-ranking').length)(document.activeElement)"),
      'BUTTON#.v2-constellation-ranking modal:true links:1',
    );
    const beforeRanking = await caption();
    await monCiel.showChapters();
    await click('.v2-adventure-card[data-current=true] .v2-adventure-ranking');
    assert.equal(await evaluate("!document.querySelector('#v2Competition').hidden"), true);
    await click('#v2CompetitionClose');
    assert.deepEqual(
      await evaluate("({view:v2Sky.dataset.view,open:v2Sky.querySelector('.v2-chapter-row[data-open=true]')?.dataset.chapter,focus:document.activeElement.matches('.v2-adventure-card[data-current=true] .v2-adventure-ranking')})"),
      { view: 'chapters', open: 'chapter-01', focus: true },
    );
    assert.equal(await monCiel.openAdventure(first.adventure), true);
    assert.deepEqual(await caption(), beforeRanking, 'the selection is kept across the adventure ranking');
    for (
      let moves = 0;
      moves < 10 && (await caption()).constellation !== replay.constellationId;
      moves++
    )
      await click(previous);
    const filter = '.v2-sky-filter';
    const pressed = () => evaluate(`v2Sky.querySelector('${filter}').getAttribute('aria-pressed')`);
    const filterLayout = await evaluate(`(() => {
      const button = v2Sky.querySelector('.v2-sky-filter');
      const title = button.previousElementSibling;
      return { buttons: v2Sky.querySelectorAll('.v2-sky-filter, .v2-detail-filter, .v2-show-all').length,
        label: button.textContent, right: button.getBoundingClientRect().left >= title.getBoundingClientRect().right };
    })()`);
    assert.deepEqual(filterLayout, { buttons: 1, label: 'À maîtriser', right: true });
    const adventureStats = () => evaluate("v2Sky.querySelector('.v2-count-adventure').textContent");
    const globalTotals = await adventureStats();
    await click(filter);
    assert.equal(
      await adventureStats(),
      globalTotals,
      'the adventure statistics use the full scope',
    );
    assert.equal(await pressed(), 'true');
    assert.notEqual(
      (await caption()).constellation,
      replay.constellationId,
      'the shared filter hides the mastered constellation',
    );
    assert.equal(await evaluate("!!v2Sky.querySelector('.v2-quest-row.is-mastered')"), false);
    await swipe('.v2-quest-rows');
    assert.equal(await pressed(), 'true');
    assert.equal((await caption()).adventure, first.adventure);
    assert.equal(await evaluate("document.getElementById('skyReveal').hidden"), true);
    await swipe('.v2-compact-rail', -1);
    assert.equal(await pressed(), 'true');
    // The same filter follows to another adventure, chosen on its card, and back.
    assert.equal(await monCiel.stepAdventure(1, 80), true);
    assert.equal(await pressed(), 'true');
    assert.notEqual((await caption()).adventure, first.adventure);
    assert.equal(await monCiel.stepAdventure(-1, 80), true);
    assert.equal(await pressed(), 'true');
    assert.equal((await caption()).adventure, first.adventure);
    await click(filter);
    assert.equal(await pressed(), 'false');
    for (
      let moves = 0;
      moves < 10 && (await caption()).constellation !== replay.constellationId;
      moves++
    )
      await click(previous);
    assert.equal((await caption()).constellation, replay.constellationId);
    assert.equal((await snapshot()).numbers.length, 10);
    await click('.v2-quest-row[data-quest-id="' + replay.id + '"]');
    assert.equal(
      await evaluate("document.querySelector('#skyReveal').matches('.quest-review:not([hidden])')"),
      true,
    );
    await click('#skyRevealRetry');
    assert.equal(await evaluate("!document.querySelector('#replayCooldownModal').hidden"), true);
    await open({ width: 412, height: 915, variant: 'mastered' });
    await evaluate(`v2Sky.querySelector('${filter}').focus()`);
    for (const type of ['keyDown', 'keyUp'])
      await send('Input.dispatchKeyEvent', {
        type,
        key: 'Enter',
        code: 'Enter',
        windowsVirtualKeyCode: 13,
        ...(type === 'keyDown' ? { text: '\r' } : {}),
      });
    assert.equal(await pressed(), 'true');
    assert.equal(await evaluate("!!v2Sky.querySelector('.v2-sky-empty,.v2-empty-check')"), true);
    assert.equal(await evaluate(`document.activeElement.matches('${filter}')`), true);
    assert.equal((await snapshot()).numbers.length, 0);
    await click(filter);
    assert.equal((await snapshot()).numbers.length, 10);
    await open({ width: 412, height: 915, variant: 'journey' });
    const available = '.v2-quest-row[data-state=ready]';
    assert.ok(await evaluate(`!!v2Sky.querySelector('${available}')`));
    const adventure = (await caption()).adventure;
    assert.equal(await monCiel.stepAdventure(1, 120), true, 'the card of the locked adventure is tapped');
    // #1240: the locked adventure is shown in place with its banner, never the shop dialog;
    // #1315: it is reached from its card. #1240 (owner, 2026-12-10): the same carousel and
    // constellation sheet as an open adventure, every quest padlocked, no fact sheet.
    assert.equal(await evaluate("document.querySelector('#adventureNotice').hidden"), true);
    assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-premium-banner')"), true);
    assert.notEqual((await caption()).adventure, adventure);
    assert.deepEqual(
      await evaluate(`(()=>{const rows=[...v2Sky.querySelectorAll('.v2-quest-row')];
        return {locked:v2Sky.dataset.locked,rail:!!v2Sky.querySelector('.v2-compact-rail'),
        sheet:v2Sky.querySelector('.v2-compact-panel')?.hasAttribute('data-locked')&&v2Sky.querySelector('.v2-compact-panel').dataset.constellationId===v2Sky.querySelector('.v2-compact-slide[aria-current=true]').dataset.constellationId,
        quests:rows.length>0,padlocked:rows.every(r=>r.dataset.state!=='ready'),tiles:v2Sky.querySelectorAll('.v2-card').length,
        fact:!!v2Sky.querySelector('.v2-detail-fact')}})()`),
      { locked: 'true', rail: true, sheet: true, quests: true, padlocked: true, tiles: 0, fact: false },
    );
    await capturePortrait('aventure-verrouillee');
    assert.equal(await monCiel.stepAdventure(-1, 120), true);
    assert.equal((await caption()).adventure, adventure, 'back from the locked adventure');
    await open({ width: 390, height: 779, variant: 'mixed' });
    await evaluate("v2Sky.querySelector('.v2-hint-close')?.click() ?? null");
    await sleep(100);
    const short = await snapshot();
    // #1315: three rows for ten quests as long as they fit above the navigation.
    assert.deepEqual(short.lines, [4, 3, 3], 'a shorter portrait keeps three rows');
    assert.ok(short.fits, 'the three rows stay above the navigation');
    await capturePortrait('portrait-court-4-3-3');
    assert.equal((await snapshot()).numbers.length, 10);
    for (const [locale, title, badgeLabel, filterLabel] of [
      ['fr', 'Quêtes', 'Maîtrise', 'À maîtriser'],
      ['en', 'Quests', 'Mastery', 'To master'],
      ['es', 'Misiones', 'Dominio', 'Por dominar'],
    ]) {
      await open({ width: 320, height: 480, variant: 'mixed', locale });
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-detail-list-title').textContent"),
        title,
      );
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-detail-badges').textContent"),
        badgeLabel,
      );
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-sky-filter').textContent"),
        filterLabel,
      );
      await evaluate("document.documentElement.style.fontSize='200%'");
      await sleep(100);
      assert.deepEqual((await snapshot()).lines, [5, 5]);
      if (locale === 'fr') {
        const before = await caption();
        const point = await evaluate(`(()=>{
          const panel=v2Sky.querySelector('.v2-compact-panel'),box=()=>v2Sky.getBoundingClientRect();
          // Leave room to scroll further: the screen is shorter since it sheds content.
          v2Sky.scrollTop = Math.max(0,Math.min(panel.getBoundingClientRect().top-box().top,v2Sky.scrollHeight-v2Sky.clientHeight-140));
          const top=Math.max(panel.getBoundingClientRect().top,box().top);
          return {x:v2Sky.clientWidth/2,y:Math.min(top+165,box().bottom-12),top:v2Sky.scrollTop,room:v2Sky.scrollHeight-v2Sky.clientHeight};
        })()`);
        await send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: point.x, y: point.y }],
        });
        for (const distance of [25, 65, 125])
          await send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: point.x, y: point.y - distance }],
          });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await sleep(180);
        assert.ok(
          (await evaluate('v2Sky.scrollTop')) > point.top,
          'vertical swipe over the quest panel scrolls',
        );
        assert.deepEqual(await caption(), before);
      }
      const geometry = await evaluate(`(()=>{
        v2Sky.scrollTop=v2Sky.scrollHeight;
        const fact=v2Sky.querySelector('.v2-detail-fact').getBoundingClientRect();
        return {vertical:v2Sky.scrollTop>0,horizontal:v2Sky.scrollWidth>v2Sky.clientWidth+1,
          factVisible:fact.bottom<=v2Sky.getBoundingClientRect().bottom+1};
      })()`);
      const wide = await evaluate(
        `JSON.stringify([...v2Sky.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>v2Sky.getBoundingClientRect().right+1&&e.getClientRects().length).slice(0,6).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right-v2Sky.getBoundingClientRect().right)))`,
      );
      assert.deepEqual(
        geometry,
        { vertical: true, horizontal: false, factVisible: true },
        locale + ' — wider than the screen: ' + wide,
      );
    }
    for (const [variant, mastered] of [
      ['mastered', true],
      ['almost-mastered', false],
    ]) {
      await open({ width: 412, height: 915, variant });
      // #1315: the name of the adventure turns champagne only when all of it is mastered;
      // its card says so in words, colour is never the only cue.
      const mastery = await evaluate(`(()=>{const name=v2Sky.querySelector('.v2-sky-back-adventure');
        const gold=name.dataset.mastered==='true',tint=getComputedStyle(name).color;
        v2Sky.querySelector('.v2-sky-back').click();
        const card=v2Sky.querySelector('.v2-adventure-card[data-current=true]');
        return {gold,champagne:tint==='rgb(220, 195, 148)',card:card.dataset.mastered==='true',
          percent:v2Sky.querySelector('.v2-chapter-row[data-open=true] .v2-progress-done .v2-progress-full').textContent,
          share:card.querySelector('.v2-progress-meter').dataset.mastered}})()`);
      assert.deepEqual(
        { gold: mastery.gold, champagne: mastery.champagne, card: mastery.card },
        { gold: mastered, champagne: mastered, card: mastered },
      );
      assert.match(mastery.percent, /^Terminé \d+\s%$/);
      // #1329: only a fully mastered adventure reads « Maîtrisé 100 % ».
      assert.equal(mastery.share === '100', mastered);
      if (mastered) await capturePortrait('pixel-6-aventure-maitrisee');
    }
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await open({ width: 1366, height: 768, variant: 'mixed' });
    // #1255 · #1315: a computer shows the same single screen, one constellation at a time.
    assert.deepEqual(
      await evaluate(`({mode:v2Sky.dataset.mode,band:v2Sky.dataset.band,slides:v2Sky.querySelector('.v2-compact-slides').dataset.slides,
        old:v2Sky.querySelectorAll('.v2-card,.v2-detail-back,.v2-detail-top').length,back:!!v2Sky.querySelector('.v2-sky-back'),
        rows:v2Sky.querySelector('.v2-compact-panel').dataset.questRows})`),
      { mode: 'compact', band: 'wide', slides: '1', old: 0, back: true, rows: '3' },
    );
    assert.equal((await state()).rows, 10);
    results.push({
      compactPortrait: 'Pixel 6 and 320 × 480 at 200%',
      locale: ['fr', 'en', 'es'],
      inheritedStats: true,
    });
  }
  });
  await block("#1315: « Chapitres et aventures » across chapters (v2-sky-chapter-browser)", async () => {
  results.push(await verifySkyChapterNavigation({ open, send, evaluate, sleep }));
  });
  await block("#1101: choose the owned canonical frontier, including the final adventure.", async () => {
  // #1101: choose the owned canonical frontier, including the final adventure.
  await open({ width: 390, height: 804, variant: 'frontier' });
  assert.equal(
    await evaluate('window.__startupGridShown'),
    false,
    'V2 startup never paints the playing grid',
  );
  // #1266: Chapter I only (chapters III to X, once published, come after Chapter II).
  const realSky = canonicalQuestList().filter(
    (q) => !q.packId.startsWith('imaginary-adventure-') && !q.packId.startsWith('expansion-'),
  );
  const frontier = realSky.find((q) => q.packId === realSky.at(-1).packId);
  // Mon ciel opens on the adventure of the frontier, named on the line at its top.
  assert.equal(await monCiel.adventure(), frontier.packId);
  assert.equal(await evaluate("v2Sky.querySelector('.v2-sky-back-chapter').textContent"), 'Chapitre I');
  await evaluate("document.querySelector('#v2Nav [data-v2-tab=play]').click()");
  await sleep(200);
  const localPosition = await evaluate(
    `(async()=>{const {canonicalQuestList}=await import('./src/campaign/canonical-quests.js');const q=canonicalQuestList().find(q=>q.legacyIndex===lumenDiagnostics.snapshot().levelIndex);return q.position})()`,
    true,
  );
  assert.match(
    await evaluate("document.getElementById('v2HeaderContext').textContent"),
    new RegExp('Quête ' + localPosition + '\\b'),
  );
  });
  await block("#1315: two ranks on their own perimeters, the constellation in Mon ciel and the adventure on its card.", async () => {
  await open({ width: 390, height: 804, controlled: true });
  const pair = await evaluate(
    `(async()=>{
    const {contentMapModel}=await import('./src/campaign/content.js');
    const model=contentMapModel();
    const packs=model.skies.flatMap(s=>s.packs).slice(0,2).map(p=>({...p,accessible:true,constellations:p.constellations.map(c=>({...c,accessible:true}))}));
    lumenDiagnostics.setSkyCatalogue({...model,skies:[{...model.skies[0],packs}]});
    return packs.map(p=>p.id);
  })()`,
    true,
  );
  const rankCopy = () =>
    evaluate(
      "(link=>link.querySelector('.v2-sky-rank').textContent+'|'+link.querySelector('.v2-ranking-label').textContent)(v2Sky.querySelector('.v2-constellation-ranking'))",
    );
  const shown = () => evaluate("v2Sky.querySelector('.v2-compact-panel').dataset.constellationId");
  const pending = () => evaluate("window.__rankPending.map(r=>r.kind+':'+r.id)");
  const stepConstellation = async (delta) => {
    await monCiel.stepConstellation(delta);
    await sleep(80);
  };
  const first = await shown();
  // No rank yet: a link to the ranking, never a fictitious place.
  assert.equal(await rankCopy(), '|Voir le classement');
  await stepConstellation(1);
  const second = await shown();
  assert.notEqual(second, first);
  assert.deepEqual(await pending(), ['constellation:' + first, 'constellation:' + second]);
  const answer = async (index, place) =>
    evaluate(`(()=>{
    const pending=window.__rankPending[${index}];
    pending.resolve({data:{scoringVersion:2,participating:true,participants:30,questTotal:10,
      personal:${place === null ? 'null' : JSON.stringify({ place, points: 10, quests: 1 })},top:[],rows:[],more:false}});
  })()`);
  await answer(1, 7);
  await sleep(60);
  assert.equal(await rankCopy(), '7e|Classement');
  await answer(0, 20);
  await sleep(60);
  assert.equal(await rankCopy(), '7e|Classement', 'a late answer never lands on another constellation');
  await stepConstellation(-1);
  assert.equal(await rankCopy(), '20e|Classement');
  assert.equal(await evaluate('window.__rankingReads'), 2, 'coming back uses the cache');
  await stepConstellation(1);
  await evaluate("window.__rankClockOffset=61000;v2Sky.querySelector('.v2-sky-filter').click()");
  await sleep(60);
  assert.equal(await rankCopy(), '|Voir le classement', 'an expired rank is hidden while refreshing');
  await answer(2, null);
  await sleep(60);
  assert.equal(await rankCopy(), '|Voir le classement', 'no official rank leaves a usable link');
  // The link of the constellation opens the ranking of that constellation.
  await evaluate("v2Sky.querySelector('.v2-constellation-ranking').click()");
  await sleep(60);
  assert.deepEqual(
    await evaluate("({open:!document.getElementById('groupRankingModal').hidden,title:document.getElementById('groupRankingTitle').textContent,target:window.__rankPending.at(-1).kind+':'+window.__rankPending.at(-1).id})"),
    { open: true, title: 'Classement de la constellation', target: 'constellation:' + second },
  );
  await evaluate("document.getElementById('groupRankingClose').click()");
  assert.equal(await shown(), second, 'the constellation is kept');
  // The rank of an adventure sits on its card; its link opens the ranking of that adventure.
  await monCiel.showChapters(80);
  const cardCopy = (id) =>
    evaluate(
      `(link=>link?link.querySelector('.v2-sky-rank').textContent+'|'+link.querySelector('.v2-ranking-label').textContent:null)(v2Sky.querySelector('.v2-adventure-card[data-adventure="${id}"] .v2-adventure-ranking'))`,
    );
  assert.deepEqual([await cardCopy(pair[0]), await cardCopy(pair[1])], ['|Voir le classement', '|Voir le classement']);
  const adventureReads = (await pending()).filter((entry) => entry.startsWith('adventure:'));
  assert.deepEqual(adventureReads, ['adventure:' + pair[0]], 'only an adventure with a solved quest asks for its rank');
  await evaluate(`v2Sky.querySelector('.v2-adventure-card[data-adventure="${pair[1]}"] .v2-adventure-ranking').click()`);
  await sleep(60);
  assert.equal(
    await evaluate('window.__competitionRequests.at(-1).p_id'),
    pair[1],
    'the link of a card opens the ranking of its adventure',
  );
  assert.equal(await evaluate("!document.getElementById('v2Competition').hidden"), true);
  await evaluate("document.getElementById('v2CompetitionClose').click()");
  assert.deepEqual(
    await evaluate("({view:v2Sky.dataset.view,current:v2Sky.querySelector('.v2-adventure-card[data-current=true]')?.dataset.adventure})"),
    { view: 'chapters', current: pair[0] },
    'back on « Chapitres et aventures », the adventure left is still the current one',
  );
  // #1417: a started chapter carries its own rank, read on demand once, beside its line
  // (outside its toggle); its link opens the ranking of that chapter.
  const chapterLink =
    "v2Sky.querySelector('.v2-chapter-row[data-chapter=\"chapter-01\"] .v2-chapter-ranking')";
  const chapterReads = (await pending()).filter((entry) => entry.startsWith('chapter:'));
  assert.deepEqual(chapterReads, ['chapter:chapter-01'], 'one read for the started chapter only');
  assert.equal(
    await evaluate(`(l=>!!l&&!l.closest('.v2-chapter-line')&&l.getAttribute('aria-label'))(${chapterLink})`),
    'Classement du chapitre Le Ciel réel',
  );
  await evaluate(
    "window.__rankPending.find(r=>r.kind==='chapter').resolve({data:{scoringVersion:2,participating:true,participants:12,questTotal:10,personal:{place:3,points:10,quests:1},top:[],rows:[],more:false}})",
  );
  await sleep(60);
  await monCiel.showChapters(80);
  assert.equal(
    await evaluate(
      `(l=>l.querySelector('.v2-sky-rank').textContent+'|'+l.querySelector('.v2-ranking-label').textContent+'|'+l.getAttribute('aria-label'))(${chapterLink})`,
    ),
    '3e|Classement|Classement du chapitre Le Ciel réel, rang 3',
  );
  await evaluate(`${chapterLink}.click()`);
  await sleep(60);
  assert.deepEqual(
    await evaluate(
      "({open:!document.getElementById('groupRankingModal').hidden,title:document.getElementById('groupRankingTitle').textContent,name:document.getElementById('groupRankingName').textContent,target:window.__rankPending.at(-1).kind+':'+window.__rankPending.at(-1).id})",
    ),
    { open: true, title: 'Classement du chapitre', name: 'Le Ciel réel', target: 'chapter:chapter-01' },
  );
  await evaluate("document.getElementById('groupRankingClose').click()");
  await sleep(60);
  assert.equal(
    await evaluate(
      "document.activeElement?.matches('.v2-chapter-row[data-chapter=\"chapter-01\"] .v2-chapter-ranking')",
    ),
    true,
    'closing the chapter ranking gives the focus back to its link',
  );
  assert.equal(await monCiel.openAdventure(pair[0]), true);
  assert.equal(await shown(), second);
  await evaluate('Date.now=window.__realNow');
  results.push({
    twoPerimeters: true,
    reversedResponses: true,
    expiredRank: true,
    noRankLink: true,
    destinationAndReturn: true,
    chapterRank: true,
  });
  });
  await block("Arrival, carousel and quests at each phone size", async () => {
  for (const [width, height] of [
    [390, 804],
    [412, 915],
  ]) {
    for (const variant of ['mixed', 'mastered']) {
      await open({ width, height, variant });
      const measure = () =>
        evaluate(`(()=>{
        const root=document.getElementById('v2Sky'), cards=[...root.querySelectorAll('.v2-compact-slide')];
        const box=root.getBoundingClientRect(), navTop=document.getElementById("v2Nav").getBoundingClientRect().top;
        return { visible:cards.filter(c=>{const r=c.getBoundingClientRect();return r.top>=box.top && r.bottom<=Math.min(box.bottom,navTop)}).length,
          top:cards[0]?.getBoundingClientRect().top, figure:cards[0]?.querySelector('svg')?.getBoundingClientRect().height,
          states:cards.map(c=>c.dataset.state),
          pressed:root.querySelector('.v2-sky-filter').getAttribute('aria-pressed') };
      })()`);
      const first = await measure();
      const capture = async (position) => {
        if (!process.env.LUMEN_SKY_CAPTURE_DIR) return;
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          process.env.LUMEN_SKY_CAPTURE_DIR + '/' + variant + '-' + width + '-' + position + '.png',
          Buffer.from(data, 'base64'),
        );
      };
      const rank = () =>
        evaluate(
          "(link=>link.querySelector('.v2-sky-rank').textContent+'|'+link.querySelector('.v2-ranking-label').textContent)(v2Sky.querySelector('.v2-constellation-ranking'))",
        );
      // #1315: the rank shown in Mon ciel is the one of the constellation.
      assert.equal(await rank(), '20e|Classement');
      assert.deepEqual(await evaluate('[window.__rankingReads,window.__rankTargets.join()]'), [
        1,
        await evaluate("v2Sky.querySelector('.v2-compact-panel').dataset.constellationId"),
      ]);
      await capture('open');
      assert.equal(
        await evaluate("v2Sky.querySelectorAll('.v2-progress-explanation:not([hidden])').length"),
        0,
        'the badge detail starts closed',
      );
      // #1318: two counters, solved then mastered; no percentage anywhere.
      assert.match(
        await evaluate("[...v2Sky.querySelectorAll('.v2-detail-total > span')].map(e=>e.textContent).join(' · ')"),
        /^\d+\/10 résolues? · \d+\/10 maîtrisées?$/,
      );
      assert.equal(await evaluate("/%/.test(v2Sky.textContent)"), false);
      await evaluate("v2Sky.querySelector('.v2-detail-total').click()");
      assert.match(
        await evaluate("v2Sky.querySelector('.v2-progress-explanation:not([hidden])').textContent"),
        /Aventure : \d+\/\d+ résolues?/,
      );
      assert.equal(await evaluate('v2Sky.dataset.mode'), 'compact');
      await capture('help');
      await evaluate("v2Sky.querySelector('.v2-detail-total').click()");
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-detail-total').getAttribute('aria-expanded')"),
        'false',
      );
      results.push({ width, height, variant, visible: first.visible, figure: first.figure });
      assert.equal(first.pressed, 'false');
      assert.equal(first.visible, 1, 'the constellation is entirely visible under the line of the chapter');
      assert(first.figure >= 30);
      assert.equal(first.states.every((s) => s === 'mastered'), variant === 'mastered');
      await evaluate('v2Sky.scrollTop=v2Sky.scrollHeight');
      await capture('scroll');
      const beforeRank = await evaluate("v2Sky.querySelector('.v2-detail-name').textContent");
      await evaluate('v2Sky.scrollTop=0');
      const linkBox = await evaluate(
        "(()=>{const r=v2Sky.querySelector('.v2-constellation-ranking').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
      );
      await send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        ...linkBox,
        button: 'left',
        clickCount: 1,
      });
      await send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        ...linkBox,
        button: 'left',
        clickCount: 1,
      });
      await sleep(200);
      assert.equal(await evaluate("!document.getElementById('groupRankingModal').hidden"), true);
      await evaluate("document.getElementById('groupRankingClose').click()");
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-detail-name').textContent"),
        beforeRank,
      );
      assert.equal(await rank(), '20e|Classement');
      assert.equal(await evaluate('document.activeElement.className'), 'v2-constellation-ranking');
      assert.equal(await evaluate('window.__rankingReads'), 2, 'the rank of the link is cached: only the board was read');
      assert.equal(await evaluate('document.activeElement.matches(":focus-visible")'), false);
      await evaluate('v2Sky.scrollTop=0');
      await capture('rank');
      const title = await evaluate("v2Sky.querySelector('.v2-sky-back-adventure').textContent");
      for (const [dx, dy] of [
        [10, 160],
        [70, 100],
        [100, 0],
      ]) {
        await evaluate(`(()=>{
          const card=v2Sky.querySelector('.v2-compact-slide[aria-current]');
          card.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,clientX:40,clientY:300}));
          card.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1,clientX:40+${dx},clientY:300+${dy}}));
          if(${dy}===0)card.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
        })()`);
        assert.equal(await evaluate("v2Sky.querySelector('.v2-sky-back-adventure').textContent"), title);
      }
      await send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: 200,
        y: 400,
        deltaX: 0,
        deltaY: 150,
      });
      await sleep(100);
      // The single screen may fit entirely; the wheel scrolls it whenever it does not.
      assert(
        await evaluate('v2Sky.scrollTop > 0 || v2Sky.scrollHeight <= v2Sky.clientHeight + 1'),
        'the wheel scrolls a screen that does not fit: ' +
          JSON.stringify({ width, height, variant, ...(await evaluate('({top:v2Sky.scrollTop,scroll:v2Sky.scrollHeight,client:v2Sky.clientHeight,mode:v2Sky.dataset.mode})')) }),
      );

      if (variant === 'mastered') {
        await evaluate("v2Sky.querySelector('.v2-sky-filter').click()");
        assert.equal(await evaluate("!!v2Sky.querySelector('.v2-sky-empty,.v2-empty-check')"), true);
        await evaluate("v2Sky.querySelector('.v2-sky-filter').click()");
        assert.equal(await evaluate("!!v2Sky.querySelector('.v2-sky-empty,.v2-empty-check')"), false);
        assert.equal(await evaluate("v2Sky.querySelectorAll('.v2-quest-row').length"), 10);
      }
    }
  }
  });
  await block("#1098: exercise an eligible quest and its real hint handler in the V2 layout.", async () => {
  // #1098: exercise an eligible quest and its real hint handler in the V2 layout.
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(250);
  // Jouer V2: no game in progress → the Jouer home; « Ouvrir la grille » shows the board.
  assert.equal(
    await evaluate(`document.getElementById('v2PlayHome').hidden`),
    true,
    'Jouer opens the grid',
  );
  await evaluate(`(()=>{
    const go=()=>{if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()};
    go();
    lumenDiagnostics.setupQuest(13);
    go();
    document.querySelector('#board .cell').click();
  })()`);
  await sleep(200);
  const boardRect = () =>
    evaluate(
      `JSON.stringify(['board','time'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.top,r.left,r.width,r.height].map(Math.round)}).concat([document.querySelector('.actions').getBoundingClientRect().top|0]))`,
    );
  const beforeHint = await boardRect();
  await evaluate(`document.getElementById('hint').click()`);
  await sleep(300);
  const clue = await evaluate(`(()=>{
    const hint=document.getElementById('hintCard'),commands=document.querySelector('.actions'),nav=document.getElementById('v2Nav');
    const copy=document.getElementById('hintCopy');
    return {copy:hint.hidden?'':copy.textContent.trim(),color:getComputedStyle(copy).color,
     after:hint.getBoundingClientRect().top>=commands.getBoundingClientRect().bottom-1,
     commands:getComputedStyle(commands).visibility,blocked:commands.inert,
     fits:hint.getBoundingClientRect().bottom<=nav.getBoundingClientRect().top+1&&document.documentElement.scrollHeight<=innerHeight+1,
     time:document.getElementById('time').textContent.trim()};
  })()`);
  // Jouer V2: the hint opens in the reserved zone; board, clock and commands do not move.
  assert.equal(await boardRect(), beforeHint, 'the hint never moves nor shrinks the board');
  // Header: « Constellation · Quête x/y » in full, the difficulty without « n × n », the
  // official clock and its reserved Rapidité band (the existing countdown, near the threshold).
  const header = await evaluate(
    `(()=>{const c=document.getElementById('speedCountdown');
    const q=document.querySelector('.v2-play-quest'),d=document.querySelector('.v2-play-difficulty');
    const before=document.getElementById('board').getBoundingClientRect().top;
    const force=()=>{if(c.hidden||c.dataset.remaining!=='5'){c.hidden=false;c.dataset.remaining='5'}};force();const keep=new MutationObserver(force);keep.observe(c,{attributes:true});
    return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const out={wraps:getComputedStyle(q).whiteSpace!=='nowrap'&&q.scrollWidth<=q.clientWidth+1,
        title:q.textContent.includes(' · ')&&q.textContent.includes('/')&&!q.textContent.includes('('),size:/×/.test(d.textContent),
        band:document.querySelector('.v2-play-speed').classList.contains('is-visible'),
        still:document.getElementById('board').getBoundingClientRect().top===before,
        inClock:!!c.closest('.v2-play-clock'),scroll:document.documentElement.scrollHeight<=innerHeight+1};
      keep.disconnect();c.hidden=true;done(out)})))})()`,
    true,
  );
  assert.deepEqual(
    header,
    { wraps: true, title: true, size: false, band: true, still: true, inClock: true, scroll: true },
    'V2 game header at 360 × 640',
  );
  // #1101: without an active notification the bell is neutral.
  assert.equal(
    await evaluate(`document.getElementById('v2Bell').classList.contains('is-active')`),
    false,
    'neutral bell with no active notification',
  );
  assert.match(clue.copy, /^.+ · \+15 s$/, 'the live hint includes its penalty');
  assert.equal(clue.color, 'rgb(255, 223, 153)', 'the feedback retains the gold from E11');
  assert.equal(clue.after, true, 'the hint appears beneath the command row');
  assert.equal(clue.commands, 'visible', 'commands stay visible above the hint');
  assert.equal(clue.blocked, true, 'showing the controls does not enable new actions');
  assert.equal(clue.fits, true, 'the hint fits above the bottom bar at 360 × 640');
  assert.match(clue.time, /0:1[56]/, 'the existing hint penalty is reflected in the clock');
  // #1098: the open hint never blocks the grid. One touch on a cell plays it once and
  // closes the hint in the same gesture, without moving the board.
  {
    const target = await evaluate(`(()=>{const d=lumenDiagnostics.snapshot();
      for(const cell of document.querySelectorAll('#board .cell')){const r=+cell.dataset.row,c=+cell.dataset.col;
        if(d.state[r][c]===0){const b=cell.getBoundingClientRect();return {r,c,x:b.left+b.width/2,y:b.top+b.height/2}}}return null})()`);
    assert.ok(target, 'an empty cell to touch');
    const boardBefore = await boardRect();
    for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', {
        type,
        x: target.x,
        y: target.y,
        button: 'left',
        clickCount: 1,
      });
    await sleep(250);
    const played = await evaluate(
      `({hint:document.getElementById('hintCard').hidden,state:lumenDiagnostics.snapshot().state[${target.r}][${target.c}],time:document.getElementById('time').textContent.trim()})`,
    );
    assert.equal(played.hint, true, '#1098: touching the grid closes the hint');
    assert.equal(played.state, 1, '#1098: the same touch plays the cell exactly once');
    assert.equal(await boardRect(), boardBefore, '#1098: closing the hint never moves the board');
    results.push({ hintClosesOnBoardTouch: true });
    await evaluate(`document.getElementById('hint').click()`);
    await sleep(300);
  }
  await evaluate(`document.getElementById('hintClose').click()`);
  assert.equal(
    await evaluate(
      `document.getElementById('hintCard').hidden&&document.activeElement.id==='hint'`,
    ),
    true,
    'dismissing the hint returns focus to Indice',
  );
  results.push({ hintBelowCommands: true });
  });
  const selectedTab = () =>
    evaluate(`document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab`);
  await block("#1082: primary tab changes create history entries within the same document.", async () => {
  // #1082: primary tab changes create history entries within the same document.
  await open({ width: 390, height: 844 });
  const selectTab = (tab) =>
    evaluate(`document.querySelector('#v2Nav [data-v2-tab="${tab}"]').click()`);
  const origin = await evaluate('performance.timeOrigin');
  await selectTab('rankings');
  await sleep(150);
  await selectTab('sky');
  await sleep(250);
  assert.equal(await selectedTab(), 'sky');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Retour opens the previous tab');
  await evaluate('history.back()');
  await sleep(200);
  assert.equal(await selectedTab(), 'sky', 'Retour reaches the original Mon ciel');
  await evaluate('history.forward()');
  await sleep(200);
  assert.equal(await selectedTab(), 'rankings', 'Forward restores the next tab');
  assert.equal(await evaluate('performance.timeOrigin'), origin, 'navigation stays in the app');
  results.push({ browserBack: true });
  });
  await block("#1240 (was D18): stepping to a locked adventure shows it in place, banner and", async () => {
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    await open({ width, height });
    let s = await state();
    assert.equal(s.ux, 'v2', 'the shipped interface renders V2');
    assert.equal(s.map, true, 'D6: V2 arrives in Mon ciel');
    assert.equal(s.sky && !s.v1 && !s.detail, true, 'the V2 overview replaces the V1 pages');
    const expected = s.cards;
    assert(s.cards === 1 && s.rows >= 1, 'one constellation and its quests share the screen');
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('.v2-compact-slide strong')].every(e=>getComputedStyle(e).whiteSpace!=='nowrap'&&e.scrollWidth<=e.clientWidth+1)`,
      ),
      true,
      'long constellation names can wrap without clipping',
    );
    // #1318: no percentage mixing quests and badges on the constellation.
    assert.deepEqual(s.percents, []);
    assert.equal(await evaluate("/%/.test(v2Sky.textContent)"), false);
    assert(s.states.includes('active') || s.states.includes('complete'), 'progress is reflected');
    await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    assert.equal(
      await evaluate(`!!document.querySelector('#v2Sky .v2-compact-slide[data-state="mastered"]')`),
      false,
    );
    await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    await monCiel.firstConstellation();
    await sleep(200);
    s = await state();
    assert.equal(s.mode, 'compact', 'the constellation and its quests are on the single screen');
    assert.equal(s.sky && !s.detail && !s.v1, true, 'the V1 detail stays hidden behind the V2 one');
    assert(s.rows >= 1 && s.rows <= 10, 'one row per quest: ' + s.rows);
    // #1101 §6 · #1261: no scrolling; a short phone sheds secondary content by tiers, never
    // the touch targets, and the tile drawing keeps at least 30 px at 360 × 640.
    // (A first-visit hint adds a line for a few seconds; the no-scroll layouts are checked
    // by the #1235 and star-journey cases.)
    if (width >= 390 && !(await evaluate("!!v2Sky.querySelector('.v2-hint,.v2-sky-hint')")))
      assert.equal(s.fits, true, 'the screen fits ' + width + 'x' + height + ' without scrolling');
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-row')].every(r=>r.getBoundingClientRect().height>=38)&&document.querySelector('#v2Sky .v2-compact-slide[aria-current] svg').getBoundingClientRect().height>=30`,
      ),
      true,
      'rows keep their touch height and the drawing its size',
    );
    // D9: a locked row reveals its prerequisite.
    const reason =
      await evaluate(`(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');if(!row)return 'none';row.click();
      const again=document.querySelector('#v2Sky .v2-quest-row[data-state="locked"]');const r=document.getElementById(again.getAttribute('aria-controls'));return r&&!r.hidden&&r.textContent.trim().length>0})()`);
    assert.notEqual(reason, false, 'a locked quest explains its prerequisite');
    // #1101: rows are numbered 1–10 within the constellation, without prefix; every quest
    // is listed by default (« À maîtriser » offered, inactive) and the fact sheet keeps its name.
    const rows = await evaluate(
      `JSON.stringify({numbers:[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>e.textContent),
        filter:document.querySelector('#v2Sky .v2-sky-filter')?.getAttribute('aria-pressed')??null,fact:document.querySelector('#v2Sky .v2-detail-fact')?.textContent.trim()??null,
        ranks:[...document.querySelectorAll('#v2Sky .v2-quest-rank')].map(e=>e.textContent)})`,
    ).then(JSON.parse);
    assert.deepEqual(
      rows.numbers,
      rows.numbers.map((_, i) => String(i + 1)),
      'quests numbered from 1 without prefix',
    );
    assert.equal(rows.filter, 'false', '« À maîtriser » is offered and inactive by default');
    assert.equal(rows.numbers.length, s.rows, 'every quest is listed');
    if (rows.fact !== null) assert.match(rows.fact, /Fiche astronomique$/);
    assert(
      rows.ranks.every((rank) => rank === ''),
      'no invented place without a server answer',
    );
    await evaluate(`void 0`);
    await sleep(150);
    s = await state();
    assert.equal(s.mode === 'compact' && s.sky, true);
    results.push({
      width,
      height,
      overviewCards: expected,
      singleScreen: s.mode === 'compact',
    });
  }
  // #1240 (was D18) · #1315: the card of a locked adventure shows it in place, its line and
  // its constellations kept, its compact offer under the line; no shop dialog. Touching
  // a locked constellation brings the offer forward.
  let locked = null;
  for (let i = 0; i < 12 && !locked; i++) {
    if (!(await monCiel.stepAdventure(1, 150))) break;
    const s = await state();
    assert.equal(s.notice, false, 'never a shop dialog while browsing adventures');
    if (s.locked) locked = s;
  }
  assert.ok(locked, 'a locked adventure is reached');
  assert.equal(locked.inline, true, 'its « Découvrir Premium » strip sits under the line of the chapter');
  assert.ok(locked.cards > 0, 'its constellations stay visible');
  const touched =
    await evaluate(`(()=>{const card=document.querySelector('#v2Sky .v2-compact-slide[aria-current=true]');card?.click();
    return {notice:!document.getElementById('adventureNotice').hidden,focus:!!document.activeElement?.classList.contains('v2-premium-banner')}})()`);
  assert.deepEqual(
    touched,
    { notice: false, focus: true },
    'a locked constellation points to the banner, no redirect',
  );
  // #1240: a padlocked quest says why it is locked, in place; it never opens a grid.
  const row = await evaluate(`(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state=locked]');row?.click();
    return new Promise(done=>setTimeout(()=>{const id=row?.dataset.questId,reason=document.getElementById('v2Reason-'+id);
      done({row:!!row,reason:!!reason&&!reason.hidden&&reason.textContent.trim().length>0,notice:!document.getElementById('adventureNotice').hidden,
        game:!document.getElementById('v2Sky').closest('[hidden]')})},150))})()`, true);
  assert.deepEqual(row, { row: true, reason: true, notice: false, game: true }, 'a padlocked quest explains itself');
  // Only the « Découvrir Premium » strip opens the shop, as a dialog over the adventure.
  await evaluate(`document.querySelector('#v2Sky .v2-premium-banner').click()`);
  await sleep(150);
  assert.equal((await state()).notice, true, 'the banner opens the shop');
  await evaluate(`document.getElementById('adventureNoticeClose').click()`);
  await sleep(150);
  assert.equal((await state()).locked, true, 'closing the shop keeps the locked adventure');
  results.push({ lockedAdventureInline: true });
  });
  await block("#1302: a small padlock beside the name of a locked adventure, none on an open one.", async () => {
  // Owner's test (11 December 2026, Pixel): a locked adventure padlocks its constellations
  // and quests, and says so beside its name too. #1315: the name now sits on the line at
  // the top of Mon ciel and on the card of the adventure. The padlock is a state read by
  // screen readers with the name, never a control of its own. Narrow, portrait and wide.
  const line = () =>
    evaluate(`(()=>{const back=v2Sky.querySelector('.v2-sky-back'),name=back.querySelector('.v2-sky-back-adventure'),lock=back.querySelector('.v2-sky-lock');
      const out={adventure:back.dataset.adventure,locked:v2Sky.dataset.locked==='true',locks:back.querySelectorAll('.v2-sky-lock').length,label:back.getAttribute('aria-label'),name:name.textContent};
      if(!lock)return out;
      const r=lock.getBoundingClientRect(),n=name.getBoundingClientRect(),b=back.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {...out,tag:lock.tagName,hidden:lock.getAttribute('aria-hidden'),focusable:lock.tabIndex>=0,
        size:[Math.round(r.width),Math.round(r.height)],inLine:r.width>0&&r.left>=b.left&&r.right<=b.right+1,
        fits:b.right<=v2Sky.getBoundingClientRect().right+1,onTop:!!hit&&back.contains(hit),
        afterName:r.left>=n.right-1,besideName:r.left-n.right<=12&&r.top<n.bottom&&r.bottom>n.top,
        glyph:getComputedStyle(lock,'::before').content,nameOnly:!/\\uD83D\\uDD12/.test(name.textContent)}})()`);
  const card = (id) =>
    evaluate(`(()=>{const card=v2Sky.querySelector('.v2-adventure-card[data-adventure="${id}"]'),lock=card.querySelector('.v2-adventure-lock'),open=card.querySelector('.v2-adventure-open');
      const r=lock?.getBoundingClientRect(),c=card.getBoundingClientRect();
      return {state:card.dataset.state,current:card.dataset.current??null,locks:card.querySelectorAll('.v2-adventure-lock').length,hidden:lock?.getAttribute('aria-hidden')??null,
        inside:!!r&&r.width>0&&r.left>=c.left&&r.right<=c.right&&r.top>=c.top&&r.bottom<=c.bottom,label:open.getAttribute('aria-label'),words:card.querySelector('.v2-adventure-state').textContent}})()`);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1280, 800],
  ]) {
    await open({ width, height });
    let at = await line();
    assert.equal(at.locked, false, 'Mon ciel opens on an open adventure');
    const home = at.adventure;
    let found = null;
    for (let i = 0; i < 12 && !found; i++) {
      assert.equal(at.locks, 0, width + ': no padlock on the open adventure ' + at.adventure);
      const moved = await monCiel.stepAdventure(1, 150);
      if (!moved) break;
      const next = await line();
      if (next.adventure === at.adventure) break;
      at = next;
      if (at.locked) found = at;
    }
    assert.ok(found, width + ': a locked adventure is reached');
    assert.equal(found.locks, 1, width + ': one padlock on the line of the locked adventure');
    assert.deepEqual([found.tag, found.hidden], ['SPAN', 'true'], 'a drawn sign, not read twice');
    assert.match(found.label, /, Verrouillée(,|$)/, 'the state is read with the name of the line: ' + found.label);
    assert.equal(found.focusable, false, 'the padlock is not a control of its own');
    assert.deepEqual([found.glyph, found.nameOnly], ['"🔒"', true], 'a padlock drawn by the style sheet: the text stays the name alone');
    assert.equal(found.inLine && found.onTop && found.fits, true, width + ': the padlock is visible on the line, inside the screen');
    assert.equal(found.afterName && found.besideName, true, width + ': right beside the name');
    assert.ok(found.size[0] >= 9 && found.size[0] <= 22, width + ': a small padlock (' + found.size + ')');
    // Its card: the same padlock, the state in words for a screen reader, and « Aventure
    // actuelle » while it is the one Mon ciel shows. The open adventure has none.
    await monCiel.showChapters(80);
    const lockedCard = await card(found.adventure);
    assert.deepEqual(
      [lockedCard.state, lockedCard.current, lockedCard.locks, lockedCard.hidden, lockedCard.inside, lockedCard.words],
      ['locked', 'true', 1, 'true', true, 'Aventure actuelle'],
      width + ': the card of the locked adventure',
    );
    assert.match(lockedCard.label, /, Aventure actuelle, Verrouillée(,|$)/, lockedCard.label);
    const openCard = await card(home);
    assert.deepEqual([openCard.locks, openCard.current], [0, null], width + ': no padlock on the card of an open adventure');
    assert.equal(await evaluate("!document.getElementById('adventureNotice').hidden"), false, 'no shop on the way');
    // Back on the open adventure: the padlock leaves with the locked state.
    assert.equal(await monCiel.openAdventure(home, 150), true);
    at = await line();
    assert.deepEqual([at.locked, at.locks], [false, 0], width + ': back on an open adventure, no padlock');
  }
  // The state follows the language of the interface.
  for (const [locale, label] of [
    ['en', 'Locked'],
    ['es', 'Bloqueada'],
  ]) {
    await open({ width: 390, height: 844, locale });
    let at = await line();
    for (let i = 0; i < 12 && !at.locked; i++) {
      if (!(await monCiel.stepAdventure(1, 150))) break;
      at = await line();
    }
    assert.ok(at.label.split(', ').includes(label), locale + ': the state is named in the language shown: ' + at.label);
  }
  results.push({ adventurePadlock: true });
  });
  await block("A quest row acts through the V1 card (same access guards and holds): a solved,", async () => {
  // A quest row acts through the V1 card (same access guards and holds): a solved,
  // replayable quest leaves Mon ciel for its review or replay.
  await open({ width: 390, height: 844 });
  await monCiel.firstConstellation();
  await sleep(150);
  assert.equal(
    await evaluate(
      `(()=>{const row=document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]');if(!row)return false;row.click();return true})()`,
    ),
    true,
    'a solved quest row exists',
  );
  await sleep(400);
  assert.equal(
    await evaluate(
      `document.getElementById('mapModal').hidden||!document.getElementById('skyReveal').hidden`,
    ),
    true,
    'a quest row leaves Mon ciel for the quest',
  );
  results.push({ questRowActs: true });
  });
  await block("§11: Mon ciel links to the existing adventure board and scope controls.", async () => {
  // §11 · #1315: the card of an adventure links to the existing adventure board and its
  // scope controls.
  await open({ width: 360, height: 640 });
  await monCiel.showChapters(80);
  await evaluate(`document.querySelector('.v2-adventure-card[data-current=true] .v2-adventure-ranking').click()`);
  await sleep(200);
  const ranking = await evaluate(
    `({open:!document.getElementById('v2Competition').hidden,tab:document.querySelector('#v2Nav [aria-current]')?.dataset.v2Tab,friends:!!document.querySelector('#v2Competition .is-scope button:last-child:not(:disabled)'),nav:!document.getElementById('v2Nav').hidden})`,
  );
  assert.deepEqual(ranking, { open: true, tab: 'sky', friends: true, nav: true });
  assert.deepEqual(
    await evaluate(
      `[...document.querySelectorAll('#v2Competition .lumen-rank-row')].map(row=>Number(row.dataset.position))`,
    ),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    'adventure list is open immediately below the podium',
  );
  await evaluate(`document.querySelector('#v2Competition .is-scope button:last-child').click()`);
  await sleep(100);
  assert.equal(
    await evaluate(
      `document.querySelector('#v2Competition .is-scope button:last-child').getAttribute('aria-pressed')`,
    ),
    'true',
  );
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(
      `document.getElementById('v2Competition').hidden&&!document.getElementById('mapModal').hidden`,
    ),
    true,
    'another tab closes Competition',
  );
  results.push({ rankings: true });
  });
  await block("D12/D44: « Reprendre » shows the V2 game screen (header, quest line, labelled status, bar).", async () => {
  // D12/D44: « Reprendre » shows the V2 game screen (header, quest line, labelled status, bar).
  await open({ width: 360, height: 640 });
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('#v2PlayHome .v2-home-quest .v2-home-action')?.click()`);
  await evaluate(
    `(()=>{const go=document.getElementById('questGo');if(go&&!document.getElementById('questStart').hidden)go.click()})()`,
  );
  await evaluate(`document.querySelector('#board .cell')?.click()`);
  await sleep(300);
  const play =
    await evaluate(`(()=>{const v=el=>!!el&&getComputedStyle(el).display!=='none';const head=document.getElementById('v2PlayHead');
    return {head:v(head),v1Head:v(document.querySelector('.game-core>.head')),journey:v(document.querySelector('.game-core>.journey')),
     nav:!document.getElementById('v2Nav').hidden,labels:document.querySelectorAll('.v2-play-clock-label,.v2-play-guardians-label').length,
     pause:v(document.querySelector('#v2PlayBar .v2-play-pause')),
     mastery:document.querySelector('.actions')?.nextElementSibling?.id==='v2PlayZone'?document.getElementById('rewardLive').parentElement.id:null,
     fits:document.documentElement.scrollHeight<=innerHeight+1}})()`);
  assert.deepEqual(play, {
    head: true,
    v1Head: false,
    journey: false,
    nav: true,
    labels: 2,
    pause: true,
    mastery: 'v2PlayZone',
    fits: true,
  });
  await evaluate(`document.querySelector('#v2PlayBar .v2-play-pause').click()`);
  await sleep(150);
  assert.equal(
    await evaluate(`!document.getElementById('attemptMask').hidden`),
    true,
    'Pause in the V2 header pauses the attempt',
  );
  // D44: the bar stays on the board; Mon ciel is one tab away.
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await sleep(200);
  assert.equal(
    await evaluate(`!document.getElementById('mapModal').hidden`),
    true,
    'the Mon ciel tab leaves the grid',
  );
  assert.equal(
    await evaluate(
      `getComputedStyle(document.getElementById('mobileAccount')).display!=='none'&&document.getElementById('mobileAccount').getBoundingClientRect().top<60`,
    ),
    true,
    'Mon espace stays reachable above Mon ciel',
  );
  const boardBeforeBack = await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
  await evaluate('history.back()');
  await sleep(250);
  assert.equal(await selectedTab(), 'play', 'Retour reopens the paused board');
  assert.equal(
    await evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)'),
    boardBeforeBack,
    'Retour preserves the marked cells',
  );
  results.push({ game: true });
  });
  await block("D45: swipes act like the arrows (constellation in the detail, adventure on the overview).", async () => {
  // D45 · #1315: swipes act like the arrows, from one constellation to the next inside the
  // adventure shown. An adventure is changed on « Chapitres et aventures » only.
  await open({ width: 390, height: 844 });
  const swipe = (x0, x1) =>
    evaluate(`(()=>{const el=document.getElementById('v2Sky'),r=el.getBoundingClientRect(),y=r.top+r.height/2;
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:${x0},clientY:y,pointerId:7}));
      el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:${x1},clientY:y+5,pointerId:7}))})()`);
  await monCiel.firstConstellation();
  await sleep(150);
  const page = () => evaluate(`document.querySelector('#v2Sky .v2-compact-carousel h3')?.textContent`);
  const before = await page();
  await swipe(320, 80);
  await sleep(150);
  assert.notEqual(await page(), before, 'a left swipe shows the next constellation');
  await swipe(80, 320);
  await sleep(150);
  assert.equal(await page(), before, 'a right swipe comes back');
  await sleep(450); // past the click that ends a swipe
  // Past the last constellation of the adventure nothing moves: no other adventure, no
  // locked one, no shop.
  const adventure = await monCiel.adventure();
  let last = await page();
  for (let i = 0; i < 14; i++) {
    await swipe(320, 80);
    await sleep(150);
    const now = await page();
    if (now === last) break;
    last = now;
  }
  assert.match(last, /(\d+) \/ \1$/, 'the last constellation of the adventure: ' + last);
  await sleep(450);
  await swipe(320, 80);
  await sleep(150);
  let s = await state();
  assert.deepEqual(
    [await page(), await monCiel.adventure(), s.notice, s.inline, s.locked],
    [last, adventure, false, false, false],
    'a swipe never leaves the adventure',
  );
  // On « Chapitres et aventures » a swipe changes nothing.
  await sleep(450);
  await monCiel.showChapters(80);
  const listed = () =>
    evaluate("v2Sky.dataset.view+':'+v2Sky.querySelector('.v2-chapter-row[data-open=true]')?.dataset.chapter+':'+v2Sky.querySelector('.v2-adventure-card[data-current=true]')?.dataset.adventure");
  const list = await listed();
  await swipe(320, 80);
  await sleep(150);
  await swipe(80, 320);
  await sleep(150);
  assert.equal(await listed(), list);
  assert.equal((await state()).notice, false);
  results.push({ swipe: true });
  });
  await block("#1023: a language change from Mon espace re-translates the V2 screen already shown", async () => {
  // #1023: a language change from Mon espace re-translates the V2 screen already shown
  // (Mon ciel detail, then Défis), keeping its state, without visiting another tab.
  {
    await open({ width: 390, height: 844, locale: 'fr' });
    await monCiel.firstConstellation();
    await sleep(150);
    const sky = () =>
      evaluate(
        `({mode:document.getElementById('v2Sky').dataset.mode,title:document.querySelector('#v2Sky .v2-detail-list-title')?.textContent,lang:document.documentElement.lang})`,
      );
    const before = await sky();
    const choose = (value) =>
      evaluate(
        `(()=>{const s=document.getElementById('gameLocaleMode');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      );
    await choose('en');
    await sleep(150);
    const after = await sky();
    assert.equal(after.mode, 'compact', '#1023: Mon ciel keeps its screen');
    assert.equal(after.lang, 'en');
    assert.notEqual(
      after.title,
      before.title,
      '#1023: Mon ciel re-translates at once ' + JSON.stringify({ before, after }),
    );
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
    await sleep(400);
    const scope = () =>
      evaluate(
        `document.getElementById('v2Competition').innerText.replace(/\s+/g,' ').slice(0,160)`,
      );
    const english = await scope();
    await choose('fr');
    await sleep(150);
    const french = await scope();
    assert.equal(await evaluate('document.documentElement.lang'), 'fr');
    assert.notEqual(
      french,
      english,
      '#1023: Défis re-translates at once (' + english + ' → ' + french + ')',
    );
    assert.equal(
      await evaluate(`!document.getElementById('v2Competition').hidden`),
      true,
      '#1023: Défis stays open',
    );
    results.push({ languageRefresh: ['sky', 'challenges'] });
  }
  });
  await block("#1115 lot 2d: at 320 × 568 a quest review keeps the V2 header and bar reserved;", async () => {
  // #1115 lot 2d: at 320 × 568 a quest review keeps the V2 header and bar reserved;
  // the drawing yields first (≥ 72 px) so the badges stay in view above the bar.
  // (With a ranking, the full list below may scroll by design.)
  {
    await open({ width: 320, height: 568 });
    await monCiel.firstConstellation();
    await sleep(150);
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row[data-state="solved"]').click()`);
    await sleep(500);
    const review =
      await evaluate(`(()=>{const o=document.getElementById('skyReveal'),card=o.querySelector('.sky-reveal-card'),canvas=document.getElementById('skyRevealCanvas'),nav=document.getElementById('v2Nav');
      const c=card.getBoundingClientRect(),badges=document.getElementById('skyRevealRewards').getBoundingClientRect();
      return {review:!o.hidden&&o.classList.contains('quest-review'),canvas:Math.round(canvas.getBoundingClientRect().height),
        nav:!nav.hidden&&getComputedStyle(nav).display!=='none',clear:c.bottom<=nav.getBoundingClientRect().top+1,
        badges:badges.top>=c.top&&badges.bottom<=c.bottom}})()`);
    assert.deepEqual(
      { ...review, canvas: review.canvas >= 72 && review.canvas < 100 },
      { review: true, canvas: true, nav: true, clear: true, badges: true },
      'the review yields its drawing at 320 × 568: ' + JSON.stringify(review),
    );
    results.push({ reviewFits320: true });
  }
  });
  await block("#1084: two contextual hints at most, one at a time, dismissible, once per account,", async () => {
  // #1084: two contextual hints at most, one at a time, dismissible, once per account,
  // never over the grid. Badges in the detail first, then today's challenge.
  {
    await open({ width: 390, height: 844, variant: 'mixed', daily: 'open' });
    const hints = () =>
      evaluate(`({list:[...document.querySelectorAll('.v2-hint')].filter(e=>e.getClientRects().length).map(e=>e.dataset.hint),
        progress:(()=>{const p=JSON.parse(localStorage.getItem('lumenProgressV1')||'{}');return [p.badgesHintSeen??0,p.dailyHintSeen??0]})()})`);
    await sleep(300);
    const arrival = await hints();
    assert.deepEqual(
      arrival.list,
      ['badges'],
      'single screen: the quests are in view on arrival, so the badges hint comes first',
    );
    await monCiel.firstConstellation();
    await sleep(400);
    assert.deepEqual(
      (await hints()).list,
      ['badges'],
      'one hint at a time, badges first in the detail',
    );
    assert.equal(
      await evaluate(`!!document.querySelector('.v2-hint-badges').closest('.v2-detail-subline')?.querySelector('.v2-detail-badges')`),
      true,
      'anchored under « Maîtrise ⓘ »',
    );
    assert.equal(
      await evaluate(
        `(()=>{const h=document.querySelector('.v2-hint-badges').getBoundingClientRect(),hit=document.elementFromPoint(h.x+h.width/3,h.y+h.height/2);return !hit?.closest('.v2-hint')})()`,
      ),
      true,
      'the tip never blocks what it covers (only ✕ is interactive)',
    );
    await evaluate(`document.querySelector('.v2-hint-badges .v2-hint-close').click()`);
    await sleep(300);
    const afterBadges = await hints();
    assert.deepEqual(
      afterBadges.progress,
      [1, 0],
      'closing remembers the badges hint for the account',
    );
    assert(!afterBadges.list.includes('badges'), 'the badges hint never comes back');
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(300);
    assert.deepEqual((await hints()).list, [], 'no hint over the grid');
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
    await sleep(400);
    assert.equal((await hints()).progress[1], 1, 'touching Défis acknowledges the daily hint');
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
    await sleep(400);
    assert.deepEqual((await hints()).list, [], 'both hints seen: none again');
    results.push({ contextualHints: true });
  }
  });
  await block("#1123 · #1255: badges stay readable without colour (Samsung Internet dark sites,", async () => {
  // #1123 · #1255: badges stay readable without colour (Samsung Internet dark sites,
  // greyscale): four dots on the lower arc of each circle, an earned dot filled bright and
  // larger, a missing one smaller and grey, the state in the row's accessible name; gold
  // circle only at 4/4, blue for a solved quest without every badge.
  for (const [width, height] of [
    [320, 568],
    [390, 804],
  ]) {
    await open({ width, height, variant: 'mixed' });
    // The second constellation of the adventure.
    await monCiel.firstConstellation();
    await monCiel.stepConstellation(1);
    await sleep(200);
    // #1318: « Résolue » / « Maîtrisée » are told apart without colour, by a sign and a
    // word; the badge dots show with the badge detail, opened here.
    const marks = await evaluate(`[...document.querySelectorAll('#v2Sky .v2-quest-row[data-state=solved]')].map(r=>({mark:r.dataset.mark,
      sign:r.querySelector('.v2-quest-status').textContent,label:r.getAttribute('aria-label'),dots:getComputedStyle(r.querySelector('.v2-quest-badges')).display}))`);
    assert(marks.length > 0, 'solved quests in the sample');
    for (const m of marks) {
      assert.equal(m.sign, m.mark === 'mastered' ? '✦' : '✓', 'a sign of its own for each state');
      assert.match(m.label, m.mark === 'mastered' ? /, Maîtrisée,/ : /, Résolue,/, 'the state is named');
      assert.equal(m.dots, 'none', 'no badge dot in the foreground');
    }
    await evaluate("v2Sky.querySelector('.v2-detail-total').click()");
    await sleep(100);
    const badges =
      await evaluate(`(()=>{const rows=[...document.querySelectorAll('#v2Sky .v2-quest-row')];
      const lum=c=>{const [r,g,b]=c.match(/\\d+(\\.\\d+)?/g).map(Number);return .2126*r+.7152*g+.0722*b};
      const look=e=>{const c=getComputedStyle(e);return {earned:e.classList.contains('is-earned'),lum:lum(c.backgroundColor),size:Math.round(e.getBoundingClientRect().width)}};
      return {meta:document.querySelector('meta[name="color-scheme"]')?.content,scheme:getComputedStyle(document.documentElement).colorScheme,
        order:rows.map(r=>[...r.querySelectorAll('.v2-quest-badge')].map(e=>e.dataset.badge).join()),
        inCircle:rows.every(r=>r.querySelectorAll('.v2-quest-number .v2-quest-badge').length===4),
        rows:rows.map(r=>({state:r.dataset.state,tone:r.dataset.tone,gold:r.classList.contains('is-mastered'),
          earned:r.querySelectorAll('.v2-quest-badge.is-earned').length,label:r.getAttribute('aria-label')})),
        looks:rows.flatMap(r=>[...r.querySelectorAll('.v2-quest-badge')]).map(look)}})()`);
    assert.equal(badges.meta, 'dark', 'color-scheme meta declared');
    assert.equal(badges.scheme, 'dark', 'color-scheme: dark on :root');
    assert(
      badges.looks.some((b) => b.earned) && badges.looks.some((b) => !b.earned),
      'mixed sample',
    );
    assert(
      badges.order.every((o) => o === 'speed,autonomy,noError,mastery'),
      'four dots in their order on every quest, locked included',
    );
    assert.equal(badges.inCircle, true, 'dots on the circle, not a separate row');
    const earnedLook = badges.looks.filter((b) => b.earned);
    const missingLook = badges.looks.filter((b) => !b.earned);
    assert(
      Math.min(...earnedLook.map((b) => b.lum)) > Math.max(...missingLook.map((b) => b.lum)) + 60,
      'earned dots are much brighter than missing ones (greyscale)',
    );
    assert(
      Math.min(...earnedLook.map((b) => b.size)) > Math.max(...missingLook.map((b) => b.size)),
      'earned dots are larger',
    );
    for (const row of badges.rows) {
      assert.match(row.label, new RegExp(row.earned + ' badges sur 4'), 'textual count');
      assert.equal(row.gold, row.state === 'solved' && row.earned === 4, 'gold only at 4/4');
      assert.equal(row.tone, row.state !== 'solved' ? 'none' : row.earned === 4 ? 'gold' : 'blue');
      assert.equal((row.label.match(/, (obtenu|manquant)/g) ?? []).length, 4, 'each badge named');
    }
    results.push({ badgesWithoutColour: width });
  }
  });
  await block("#1101 §6: constellation detail — the drawing first, ten rows without scrolling at", async () => {
  // #1101 §6: constellation detail — the drawing first, ten rows without scrolling at
  // 390 × 804, gold only when mastered, « À compléter », « Badges ⓘ », swipes never open a quest.
  {
    await open({ width: 390, height: 804, variant: 'mixed' });
    await monCiel.firstConstellation();
    await sleep(200);
    const detail = () =>
      evaluate(`JSON.stringify((()=>{const s=document.getElementById('v2Sky'),h=s.querySelector('.v2-detail-hero');
        return {state:h.dataset.state,gold:h.dataset.state==='mastered',page:s.querySelector('.v2-compact-carousel h3').textContent,
          rows:s.querySelectorAll('.v2-quest-row').length,numbers:[...s.querySelectorAll('.v2-quest-number')].map(e=>e.textContent),
          title:s.querySelector('.v2-detail-list-title').textContent,empty:s.querySelector('.v2-quest-empty strong')?.textContent??null,
          pressed:s.querySelector('.v2-sky-filter').getAttribute('aria-pressed'),scroll:s.scrollHeight>s.clientHeight+1,
          times:[...s.querySelectorAll('.v2-quest-time')].map(e=>e.textContent),
          adventureArrows:s.querySelectorAll('[data-v2-adventure-step],.v2-detail-bottom').length,
          layout:{band:s.dataset.band,room:s.clientHeight,over:s.scrollHeight-s.clientHeight,shape:s.querySelector('.v2-compact-panel')?.dataset.questRows,tips:[...document.querySelectorAll('.v2-hint,.v2-sky-hint')].map(e=>e.className),parts:[...s.children].map(e=>e.className.split(' ')[0]+':'+Math.round(e.getBoundingClientRect().height)),panel:[...s.querySelector('.v2-compact-panel').children].map(e=>e.className.split(' ')[0]+':'+Math.round(e.getBoundingClientRect().height))},
          figure:Math.round(s.querySelector('.v2-detail-figure').getBoundingClientRect().height)}})())`).then(
        JSON.parse,
      );
    assert.equal(await evaluate("v2Sky.querySelectorAll('.v2-quest-row.is-mastered').length"), 10);
    // #1318: a mastered quest wears its sign in the foreground, not a row of badge dots.
    assert.equal(
      await evaluate(
        "[...v2Sky.querySelectorAll('.v2-quest-row[data-state=solved]')].every(r=>r.dataset.mark==='mastered'&&r.querySelector('.v2-quest-status').textContent==='✦'&&getComputedStyle(r.querySelector('.v2-quest-status')).display!=='none')",
      ),
      true,
      'every mastered quest shows its sign',
    );
    let d = await detail();
    const timed = canonicalQuestList().find(
      (q) =>
        q.constellationId === canonicalQuestList()[0].constellationId &&
        q.legacyIndex === null &&
        q.position !== 3,
    );
    assert.match(
      await evaluate(
        `document.querySelector('[data-quest-id="${timed.id}"] .v2-quest-time').textContent`,
      ),
      new RegExp(
        Math.floor((23 + timed.position * 7) / 60) +
          ':' +
          String((23 + timed.position * 7) % 60).padStart(2, '0'),
      ),
      'canonical official times stored on the quest remain visible',
    );
    assert.deepEqual(
      [d.state, d.gold, d.rows, d.scroll, d.adventureArrows, d.pressed, d.title],
      ['mastered', true, 10, false, 0, 'false', 'Quêtes'],
      'mastered constellation, ten rows, no scrolling at 390 × 804, a single navigation: ' +
        JSON.stringify(d.layout),
    );
    assert(d.figure >= 20, 'the drawing heads the quests');
    assert(
      d.times.every((time) => /^(\d+:\d\d|—)$/.test(time)),
      'best times in m:ss or —',
    );
    // Toggling on a mastered constellation moves to the next one to complete.
    await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    assert.deepEqual(
      await evaluate(`({
      mode:v2Sky.dataset.mode, shown:!!v2Sky.querySelector('.v2-compact-slide[data-state=mastered]:not(.is-other-adventure)'),
      pressed:document.activeElement.getAttribute('aria-pressed'), focus:document.activeElement.matches('.v2-sky-filter')
    })`),
      { mode: 'compact', shown: false, pressed: 'true', focus: true },
    );
    // The first constellation still to complete: every quest solved, badges missing.
    await evaluate(
      `(()=>{for(let i=0;i<12;i++){const b=v2Sky.querySelector('[data-v2-constellation-step="-1"]:not(:disabled)');if(!b||v2Sky.querySelector('.v2-compact-slide[aria-current=true]').dataset.state==='complete')break;b.click()}})()`,
    );
    await sleep(150);
    d = await detail();
    assert.deepEqual(
      [d.state, d.gold, d.title, d.pressed],
      ['complete', false, 'Quêtes', 'true'],
      'completed quests with missing badges stay visible with the shared filter',
    );
    assert.equal(d.rows, 10);
    assert.equal(d.empty, null);
    // « Badges ⓘ » opens the existing rules panel; Escape closes it and returns focus.
    await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
    assert.equal(await evaluate(`!document.getElementById('badgeRulesModal').hidden`), true);
    await evaluate(
      `document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
    );
    assert.deepEqual(
      await evaluate(
        `({open:!document.getElementById('badgeRulesModal').hidden,focus:document.activeElement.classList.contains('v2-detail-badges'),page:document.querySelector('#v2Sky .v2-compact-carousel h3').textContent})`,
      ),
      { open: false, focus: true, page: d.page },
      'the panel closes back on « Badges ⓘ », same constellation',
    );
    // A swipe that ends on a quest row changes constellation and never opens the quest.
    const row = await evaluate(
      `JSON.stringify(document.querySelector('#v2Sky .v2-quest-row').getBoundingClientRect())`,
    ).then(JSON.parse);
    await evaluate(`(()=>{const r=document.querySelector('#v2Sky .v2-quest-row');const y=${row.y + row.height / 2};
      r.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:320,clientY:y,pointerId:9}));
      r.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:80,clientY:y+4,pointerId:9}));
      r.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:80,clientY:y+4}))})()`);
    await sleep(200);
    assert.deepEqual(
      await evaluate(
        `({map:!document.getElementById('mapModal').hidden,mode:document.getElementById('v2Sky').dataset.mode,page:document.querySelector('#v2Sky .v2-compact-carousel h3').textContent})`,
      ),
      {
        map: true,
        mode: 'compact',
        page: d.page.replace(/\d+(?= \/)/, (n) => String(+n + 1)),
      },
    );
    // #1315: the arrows end with the adventure. #1240: the next (locked) adventure opens in
    // place from its card, with its strip (its quests padlocked, never the shop dialog).
    for (let i = 0; i < 12; i++) {
      const moved = await evaluate(
        `(()=>{const next=document.querySelector('#v2Sky [data-v2-constellation-step="1"]:not(:disabled)');next?.click();return !!next})()`,
      );
      if (!moved) break;
      await sleep(80);
    }
    assert.deepEqual(
      await evaluate(`({notice:document.getElementById('adventureNotice').hidden,inline:!!document.querySelector('#v2Sky .v2-premium-banner'),
        end:/(\\d+) \\/ \\1$/.test(document.querySelector('#v2Sky .v2-compact-carousel h3').textContent)})`),
      { notice: true, inline: false, end: true },
      'the arrows stop on the last constellation of the adventure',
    );
    let inline = false;
    for (let i = 0; i < 10 && !inline; i++) {
      if (!(await monCiel.stepAdventure(1, 150))) break;
      assert.equal(await evaluate(`document.getElementById('adventureNotice').hidden`), true);
      inline = await evaluate(`!!document.querySelector('#v2Sky .v2-premium-banner')`);
    }
    assert.equal(inline, true, 'a locked neighbouring adventure opens in place with its strip');
    results.push({ constellationDetail: true });
  }
  });
  await block("The overview has no challenge or resume row in either daily state.", async () => {
  // The overview has no challenge or resume row in either daily state.
  for (const daily of ['open', 'done']) {
    await open({ width: 360, height: 640, daily });
    assert.equal(
      await evaluate(`!!document.querySelector('#v2Sky .v2-sky-resume,#v2Sky .v2-daily-card')`),
      false,
    );
  }
  // #1094: tapping the backdrop of a listed dialog closes it; inside never does.
  const dismiss =
    await evaluate(`(()=>{const m=document.getElementById('friendPickerModal');m.hidden=false;
    const card=m.firstElementChild;const tap=el=>{el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));el.dispatchEvent(new MouseEvent('click',{bubbles:true}))};
    tap(card);const inside=m.hidden;tap(m);return {inside,outside:m.hidden}})()`);
  assert.deepEqual(dismiss, { inside: false, outside: true });
  results.push({ overviewDailyRemoved: true, outsideTap: true });
  });
  await block("Jouer opens the existing quest directly and preserves its attempt across tabs.", async () => {
  // Jouer opens the existing quest directly and preserves its attempt across tabs.
  {
    await open({ width: 390, height: 804, daily: 'open' });
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    assert.equal(await evaluate(`document.getElementById('v2PlayHome').hidden`), true);
    await evaluate(
      `(()=>{if(!document.getElementById('questStart').hidden)document.getElementById('questGo').click()})()`,
    );
    await sleep(400);
    // #1170: before the first gesture the ⋯ menu stays above the start mask; opening
    // it, the rules, or closing it by an outside tap never starts the game.
    {
      const waiting = () =>
        evaluate(`(()=>{const mask=document.getElementById('attemptMask');return JSON.stringify({mask:!mask.hidden,
          menu:!document.getElementById('v2PlayMenu').hidden,rules:!document.getElementById('rulesModal').hidden,
          attempt:localStorage.getItem('lumenActiveAttemptV1')})})()`).then(JSON.parse);
      const before = await waiting();
      assert.equal(before.mask, true, 'the quest waits for its first gesture');
      await evaluate(`document.getElementById('v2PlayMore').click()`);
      assert.deepEqual(
        await evaluate(`[...document.querySelectorAll('#v2PlayMenu .v2-play-menu-title,#v2PlayMenu #guidedErrors,#v2PlayMenu .v2-play-menu-item:not([hidden])')].map(e=>{
          const b=e.getBoundingClientRect(),top=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return top===e||e.contains(top)})`),
        // Quitter is not offered before the first gesture: title, option and rules.
        [true, true, true],
        'every menu entry is on top of the start mask',
      );
      await evaluate(`document.querySelector('[data-v2-menu="rules"]').click()`);
      await sleep(200);
      assert.deepEqual(await waiting(), { ...before, rules: true });
      await evaluate(
        `document.getElementById('rulesModal').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
      );
      await sleep(200);
      assert.deepEqual(await waiting(), before, 'the rules open and close without starting');
      await evaluate(`document.getElementById('v2PlayMore').click()`);
      const tap = async () => {
        for (const type of ['mousePressed', 'mouseReleased'])
          await send('Input.dispatchMouseEvent', {
            type,
            x: 195,
            y: 560,
            button: 'left',
            clickCount: 1,
          });
        await sleep(250);
      };
      assert.equal(
        await evaluate(`document.elementFromPoint(195,560)?.closest('#attemptMask')?.id`),
        'attemptMask',
      );
      await tap();
      assert.deepEqual(await waiting(), before, 'the outside tap only closes the menu');
      await tap();
      assert.equal((await waiting()).mask, false, 'the next tap starts the game as before');
    }
    await evaluate(`document.querySelector('#board .cell').click()`);
    await sleep(1200);
    const attempt = () =>
      evaluate(
        `JSON.stringify({id:JSON.parse(localStorage.getItem('lumenActiveAttemptV1')||'{}').attemptId,home:!document.getElementById('v2PlayHome').hidden})`,
      ).then(JSON.parse);
    const playing = await attempt();
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
    await sleep(400);
    await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
    await sleep(250);
    assert.deepEqual(
      await attempt(),
      { ...playing, home: false },
      'Jouer reopens the same game directly',
    );
    // ⋯ : Options de partie (Contrôle guidé), Règles, Quitter; Escape closes and returns focus.
    await evaluate(`document.getElementById('v2PlayMore').click()`);
    assert.deepEqual(
      await evaluate(`(()=>{const m=document.getElementById('v2PlayMenu');return {open:!m.hidden,guided:!!m.querySelector('#guidedErrors'),
        items:[...m.querySelectorAll('.v2-play-menu-item:not([hidden])')].map(b=>b.dataset.v2Menu),
        expanded:document.getElementById('v2PlayMore').getAttribute('aria-expanded')}})()`),
      { open: true, guided: true, items: ['rules', 'quit'], expanded: 'true' },
    );
    await evaluate(
      `document.getElementById('v2PlayMenu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
    );
    assert.deepEqual(
      await evaluate(
        `({open:!document.getElementById('v2PlayMenu').hidden,focus:document.activeElement.id})`,
      ),
      { open: false, focus: 'v2PlayMore' },
    );
    results.push({ directQuest: true, sameGame: true, menu: true, menuAboveStartMask: true });
  }
  });
  await block("The rank response may arrive while Badges is open: its origin must survive render.", async () => {
  // The rank response may arrive while Badges is open: its origin must survive render.
  {
    // Single screen: the quests, hence their places, are read on arrival.
    await open({
      width: 390,
      height: 804,
      variant: 'journey',
      extra: 'window.__delayQuestPlaces=true;',
    });
    for (let i = 0; i < 40 && !(await evaluate("typeof window.__lateQuestPlaces==='function'")); i++)
      await sleep(50);
    await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
    await evaluate(`window.__lateQuestPlaces()`);
    await sleep(100);
    assert.equal(await evaluate(`!document.getElementById('badgeRulesModal').hidden`), true);
    await evaluate(`document.getElementById('closeBadgeRules').click()`);
    assert.equal(
      await evaluate(`document.activeElement.classList.contains('v2-detail-badges')`),
      true,
      'late rank refresh preserves the dialog origin',
    );
    results.push({ lateQuestRankDialogFocus: true });
  }
  });
  await block("#1101 §6 star journey: the six reference states, normal entry, synthetic accounts.", async () => {
  // #1101 §6 star journey: the six reference states, normal entry, synthetic accounts.
  {
    const dir = process.env.LUMEN_STARPATH_CAPTURE_DIR;
    if (dir) fs.mkdirSync(dir, { recursive: true });
    const capture = async (name) => {
      if (!dir) return;
      for (let tries = 0; tries < 40; tries++) {
        if (await evaluate(`!v2Nav.hidden`)) break;
        await sleep(50);
      }
      assert.equal(await evaluate(`!v2Nav.hidden`), true, 'navigation is settled before capture');
      await send('Page.bringToFront');
      await evaluate(
        `new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`,
        true,
      );
      await evaluate(`v2Nav.getBoundingClientRect().bottom`);
      await sleep(200); // allow fixed navigation and focus paint to settle
      await send('Page.captureScreenshot', { format: 'png' }); // flush the headless compositor after navigation
      await sleep(80);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`${dir}/${name}.png`, Buffer.from(data, 'base64'));
    };
    const arrow = async (delta) => {
      await evaluate(
        `document.querySelector('#v2Sky [data-v2-constellation-step="${delta}"]').click()`,
      );
      await sleep(100);
    };
    const toggle = () => evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
    await open({ width: 390, height: 804, variant: 'mixed' });
    await monCiel.firstConstellation();
    await capture('04-mastered-390');
    await open({ width: 390, height: 804, variant: 'complete' });
    await monCiel.firstConstellation();
    await capture('03-complete-missing-badges-390');
    await toggle();
    assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-quest-row').length`), 10);
    await capture('05-empty-390');
    await toggle();
    assert.equal(await evaluate(`document.querySelectorAll('#v2Sky .v2-quest-row').length`), 10);
    await open({ width: 390, height: 804, variant: 'journey' });
    await monCiel.firstConstellation();
    await sleep(100);
    await capture('01-progress-locks-390');
    assert.equal(
      await evaluate(`!v2Nav.hidden&&v2Nav.getBoundingClientRect().bottom<=innerHeight`),
      true,
      'bottom navigation remains visible',
    );
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>Number(e.textContent))`,
      ),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(
      await evaluate(
        `!!document.querySelector('#v2Sky .v2-quest-row[data-state="locked"] :is(.v2-quest-rank,.v2-quest-time,.v2-quest-badge.is-earned)')`,
      ),
      false,
      'a lock shows no record and four grey dots',
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#v2Sky .v2-quest-row[data-state="ready"] .v2-quest-status').textContent`,
      ),
      // #1315: « Jouer » is attached to the quest to play.
      'Jouer',
    );
    assert.equal(
      await evaluate(`v2Sky.scrollHeight<=v2Sky.clientHeight+1`),
      true,
      'ten journey steps fit at 390 × 804',
    );
    const visual = await evaluate(
      `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y]})`,
    );
    // Rows in catalogue order, each travelled the other way round (left to right first).
    const lines = [];
    for (const [x, y] of visual) {
      const line = lines.at(-1);
      if (line && Math.abs(line.y - y) < 4) line.xs.push(x);
      else lines.push({ y, xs: [x] });
    }
    assert(
      lines.length > 1 &&
        lines.every((line, row) => row === 0 || line.y > lines[row - 1].y) &&
        lines.every(({ xs }, row) =>
          xs.every((x, i) => i === 0 || (row % 2 ? x < xs[i - 1] : x > xs[i - 1])),
        ),
      'the winding path keeps catalogue DOM order: ' + JSON.stringify(lines),
    );
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row').focus()`);
    for (let number = 1; number <= 10; number++) {
      assert.equal(
        await evaluate(
          `Number(document.activeElement.querySelector('.v2-quest-number')?.textContent)`,
        ),
        number,
        'Tab follows the catalogue',
      );
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
    }
    const badgeLabels = await evaluate(
      `[...document.querySelectorAll('#v2Sky .v2-quest-row[data-state="solved"]')][0].getAttribute('aria-label')`,
    );
    assert.match(
      badgeLabels,
      /Rapidité.*obtenu.*Autonomie.*obtenu.*Sans erreur.*obtenu.*Maîtrise.*manquant/,
    );
    await toggle();
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('#v2Sky .v2-quest-number')].map(e=>Number(e.textContent))`,
      ),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    await capture('02-filtered-390');
    await toggle();
    await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
    await capture('06-rules-390');
    await evaluate(`document.getElementById('closeBadgeRules').click()`);
    assert.equal(
      await evaluate(`document.activeElement.classList.contains('v2-detail-badges')`),
      true,
    );
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      mobile: true,
      deviceScaleFactor: 1,
    });
    await capture('progress-360');
    // No scrolling by construction: a short phone sheds secondary content by tiers
    // (lower tiles and no legend under 700 px, labels and a bare band under 600 px).
    // The sheet stays named in words beside the counters (an icon alone was missed).
    const tier = () =>
      evaluate(`JSON.stringify({over:v2Sky.scrollHeight-v2Sky.clientHeight,legend:!!v2Sky.querySelector('.v2-quest-legend')?.getClientRects().length,
        figures:[...v2Sky.querySelectorAll('.v2-compact-slide .v2-card-figure')].some(e=>e.getClientRects().length),
        ranking:!!v2Sky.querySelector('.v2-constellation-ranking')?.getClientRects().length,fact:(l=>!!l&&l.getBoundingClientRect().width>40&&l.getBoundingClientRect().right<=v2Sky.getBoundingClientRect().right)(v2Sky.querySelector('.v2-detail-meta .constellation-fact-button .v2-detail-fact-label')),
        rows:v2Sky.querySelectorAll('.v2-quest-row').length,parts:[...v2Sky.children].map(e=>e.className.split(' ')[0]+':'+Math.round(e.getBoundingClientRect().height))})`).then(JSON.parse);
    await sleep(250);
    const tight = await tier();
    assert.deepEqual(
      { over: tight.over <= 1, legend: tight.legend, figures: tight.figures, ranking: tight.ranking, fact: tight.fact, rows: tight.rows },
      { over: true, legend: false, figures: true, ranking: true, fact: true, rows: 10 },
      'tight tier at 360 × 640: nothing scrolls, the legend goes: ' + JSON.stringify(tight),
    );
    await send('Emulation.setDeviceMetricsOverride', {
      width: 320,
      height: 568,
      mobile: true,
      deviceScaleFactor: 1,
    });
    await sleep(250);
    await capture('very-small-320');
    const small = await tier();
    // #1315: the smallest phone keeps the drawing, the rank of the constellation and its
    // sheet; only the legend and the hint line go.
    assert.deepEqual(
      { over: small.over <= 1, legend: small.legend, figures: small.figures, ranking: small.ranking, fact: small.fact, rows: small.rows },
      { over: true, legend: false, figures: true, ranking: true, fact: true, rows: 10 },
      'very small tier at 320 × 568: nothing scrolls, the drawing and its ranking stay: ' + JSON.stringify(small),
    );
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      mobile: true,
      deviceScaleFactor: 1,
    });
    await sleep(250);
    assert.equal(
      await evaluate(`v2Sky.scrollWidth<=v2Sky.clientWidth`),
      true,
      'no horizontal clipping',
    );
    await evaluate(`document.documentElement.style.fontSize='24px'`);
    assert.equal(
      await evaluate(`v2Sky.scrollHeight>v2Sky.clientHeight`),
      true,
      'enlarged root text keeps scrolling',
    );
    await capture('text-150-360');
    for (const [locale, play, badges, filterLabel] of [
      ['en', 'Play', 'Mastery', 'To master'],
      ['es', 'Jugar', 'Dominio', 'Por dominar'],
    ]) {
      await open({ width: 360, height: 640, variant: 'journey', locale });
      await monCiel.firstConstellation();
      assert.equal(await evaluate(`document.documentElement.lang`), locale);
      assert.equal(
        await evaluate(
          `document.querySelector('#v2Sky .v2-quest-row[data-state="ready"] .v2-quest-status').textContent`,
        ),
        play,
      );
      assert.match(
        await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').textContent`),
        new RegExp(badges),
      );
      assert.equal(
        await evaluate("v2Sky.querySelector('.v2-sky-filter').textContent"),
        filterLabel,
      );
      await capture(locale + '-360');
      await toggle();
      const before = await evaluate(`v2Sky.querySelector('.v2-compact-carousel h3').textContent`);
      await evaluate(`document.querySelector('#v2Sky .v2-detail-badges').click()`);
      await capture(locale + '-rules-360');
      await evaluate(`document.getElementById('badgeRulesModal').click()`);
      assert.equal(
        await evaluate(
          `document.getElementById('badgeRulesModal').hidden&&document.activeElement.classList.contains('v2-detail-badges')`,
        ),
        true,
      );
      assert.equal(await evaluate(`v2Sky.scrollWidth<=v2Sky.clientWidth`), true);
      assert.equal(
        await evaluate(`v2Sky.querySelector('.v2-sky-filter').getAttribute('aria-pressed')`),
        'true',
      );
      assert.equal(await evaluate(`v2Sky.querySelector('.v2-compact-carousel h3').textContent`), before);
    }
    await open({ width: 390, height: 804, variant: 'journey' });
    await monCiel.firstConstellation();
    await evaluate(`document.querySelector('#v2Sky .v2-quest-row[data-state="ready"]').click()`);
    assert.equal(
      await evaluate(`document.getElementById('mapModal').hidden`),
      true,
      'Jouer uses the existing quest destination',
    );
    results.push({
      starJourney: true,
      sixReferenceStates: true,
      shortScreenScroll: true,
      locales: ['fr', 'en', 'es'],
      enlargedRootText: true,
    });
  }
  // #1115 lot 1: no LUMEN Lab any more. A player without the former preview grant gets
  // the same shipped V2 and its arrival in Mon ciel; nobody reads lumen_ux_v2_access.
  assert.equal(await evaluate('window.__labReads'), 0, 'a former grant holder never reads the Lab');
  });
  await block("#1115: the same V2 without any former preview grant", async () => {
  await open({ width: 390, height: 844, grant: false, daily: 'open' });
  const ordinary = await state();
  assert.equal(ordinary.ux, 'v2', 'ordinary players get the shipped V2');
  assert.equal(ordinary.map && ordinary.sky && !ordinary.v1, true, 'D6: Mon ciel V2 on arrival');
  assert.deepEqual(
    await evaluate(
      `({lab:!!document.getElementById('uxLabPreference'),reads:window.__labReads,boot:document.documentElement.dataset.v2Boot??null})`,
    ),
    { lab: false, reads: 0, boot: null },
    'no Lab selector, no Lab read, no Lab boot hint',
  );
  results.push({ withoutGrant: 'v2', labReads: 0 });
  });
  const go = async (expression) => {
    await evaluate(expression);
    await sleep(450);
  };
  await block("#1078: screens opened are counted for the signed-in account, per day, with the", async () => {
  // #1078: screens opened are counted for the signed-in account, per day, with the
  // screen they were reached from. One opening per arrival; nothing is sent nor stored
  // while the player navigates (the counters wait in memory for the background or a pause).
  await open({ width: 390, height: 844 });
  const counted = () =>
    evaluate(
      `Object.fromEntries(Object.entries(lumenDiagnostics.screens()?.pending??{}).map(([k,n])=>[k.split('|').slice(1).join('<'),n]))`,
    );
  assert.deepEqual(await counted(), { 'sky<none': 1 }, 'arrival in Mon ciel is the first screen');
  // #1255: Mon ciel is one screen; choosing a constellation is no longer a screen change.
  await go(`document.querySelector('#v2Sky [data-v2-constellation-step="1"]').click()`);
  await go(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  await go(`document.querySelector('#v2Nav [data-v2-tab="social"]').click()`);
  await go(`document.querySelector('#v2Nav [data-v2-tab="social"]').click()`);
  await go(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await go(`document.getElementById('mobileAccount').click()`);
  assert.deepEqual(
    await counted(),
    {
      'sky<none': 1,
      'challenges<sky': 1,
      'social<challenges': 1,
      'sky<social': 1,
      'account<sky': 1,
    },
    'one opening per arrival, with the screen it came from; the same tab touched twice is one opening',
  );
  assert.deepEqual(
    await evaluate(
      `({owner:lumenDiagnostics.screens().owner,stored:Object.keys(localStorage).filter(k=>k.startsWith('lumenScreenJournalV1:')).length})`,
    ),
    { owner: OWNER, stored: 0 },
    'counted in memory for the signed-in account: nothing is written to local storage while navigating',
  );
  results.push({ screensCounted: 7 });
  // #1251: the per-device opposition in Mon espace forgets the waiting counters and
  // stops counting; ticking it again resumes the measurement.
  assert.equal(await evaluate(`document.getElementById('audienceMeasure').checked`), true, 'measured by default');
  await evaluate(`document.getElementById('audienceMeasure').click()`);
  assert.deepEqual(
    await evaluate(
      `({stored:localStorage.getItem('lumenAudienceOptOutV1'),pending:Object.keys(lumenDiagnostics.screens().pending).length})`,
    ),
    { stored: '1', pending: 0 },
    'opposition stored on the device, waiting counters forgotten',
  );
  await go(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  assert.deepEqual(await counted(), {}, 'nothing is counted while the device objects');
  await evaluate(`document.getElementById('audienceMeasure').click()`);
  assert.equal(await evaluate(`localStorage.getItem('lumenAudienceOptOutV1')`), null);
  results.push({ audienceOptOut: true });
  });
  // #1175 · Jalon 1: the chapter transition and the staged Chapter II, through the admin
  // preview (the published catalogue holds Chapter I only). Nothing is written.
  const chapter = () =>
    evaluate(`(()=>{const r=document.getElementById('chapterTransition');if(!r)return null;
      const v=e=>!!e&&!e.hidden&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length>0;
      const card=r.querySelector('.chapter-card').getBoundingClientRect();
      return {role:r.getAttribute('role'),settled:r.classList.contains('is-settled'),skip:v(r.querySelector('.chapter-skip')),
       explore:v(r.querySelector('.chapter-explore')),later:v(r.querySelector('.chapter-later')),
       finished:r.querySelector('.chapter-finished').textContent,next:r.querySelector('.chapter-next').textContent,
       exploreLabel:r.querySelector('.chapter-explore').textContent,lights:r.querySelectorAll('.chapter-camera .chapter-figure').length,opening:r.dataset.opening,
       drawn:[...r.querySelectorAll('.chapter-camera .chapter-figure path')].filter(p=>parseFloat(getComputedStyle(p).strokeDashoffset)<0.05).length,
       starsLit:[...r.querySelectorAll('.chapter-camera .chapter-figure:not(.is-opening) .chapter-stars')].filter(g=>getComputedStyle(g).visibility==='visible'&&[...g.querySelectorAll('circle')].every(c=>{const s=getComputedStyle(c);return Number(s.opacity)*Number(s.fillOpacity)>0.9})).length,
       animations:document.getAnimations().length,
       shining:[...r.querySelectorAll('.chapter-camera .chapter-figure')].filter(g=>Number(getComputedStyle(g).opacity)>0.9).length,
       bursts:[...r.querySelectorAll('.chapter-camera .chapter-burst')].filter(c=>Number(getComputedStyle(c).opacity)>0.02).length,
       mirror:Number(getComputedStyle(r.querySelector('.chapter-mirror')).opacity),glow:Number(getComputedStyle(r.querySelector('.chapter-glow')).opacity),
       titles:[r.querySelector('.chapter-finished'),r.querySelector('.chapter-next')].map(e=>Number(getComputedStyle(e).opacity)>0.9),
       skyFits:(()=>{const b=r.querySelector('.chapter-figures').getBoundingClientRect();return b.width>0&&b.height>0})(),
       fits:card.bottom<=innerHeight+1&&r.scrollWidth<=innerWidth+1,focus:document.activeElement?.className}})()`);
  await block("#1175 · Jalon 1: the chapter transition and the staged Chapter II, through the admin", async () => {
  const allPacks = [...new Set(canonicalQuestList().map((q) => q.packId))];
  const imaginaryPacks = allPacks.filter((id) => id.startsWith('imaginary-adventure-'));
  const realPacks = allPacks.filter((id) => !imaginaryPacks.includes(id) && !id.startsWith('expansion-'));
  const skyHead = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky');return {map:!document.getElementById('mapModal').hidden,
      chapter:s.querySelector('.v2-sky-back-chapter')?.textContent??null,adventure:s.querySelector('.v2-sky-back-adventure')?.textContent??null,
      id:s.querySelector('.v2-sky-back')?.dataset.adventure??null,cards:Number(s.querySelector('.v2-compact-carousel h3')?.textContent.split('/')[1]),
      slides:s.querySelectorAll('.v2-compact-slide').length,
      veiled:s.querySelectorAll('.v2-compact-slide svg.is-veiled').length,lines:s.querySelectorAll('.v2-compact-slide :is(line,path)').length,
      names:[...s.querySelectorAll('.v2-detail-name')].filter(n=>n.textContent.trim()).length,
      seen:Object.keys(localStorage).filter(k=>k.startsWith('lumenChapterTransitionSeen')).length}})()`);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
  ]) {
    await open({ width, height, variant: 'frontier' });
    // #1315: the chapter stays at the top of Mon ciel, on the line that leads to the list.
    assert.equal((await skyHead()).chapter, 'Chapitre I');
    assert.equal(await evaluate('lumenDiagnostics.previewChapter()'), true);
    const playing = await chapter();
    assert.deepEqual(
      {
        role: playing.role,
        settled: playing.settled,
        skip: playing.skip,
        explore: playing.explore,
        lights: playing.lights,
        opening: playing.opening,
        titles: playing.titles,
        mirror: playing.mirror,
      },
      {
        role: 'dialog',
        settled: false,
        skip: true,
        explore: false,
        lights: 88,
        opening: 'iau-umi',
        titles: [false, false],
        mirror: 0,
      },
      'the sequence starts: 88 real drawings, a deterministic opening, « Passer » at once, no title, no reflection, no choice yet',
    );
    assert.ok(
      playing.drawn < 5 && playing.starsLit === 0,
      'only the opening constellation is being drawn at first',
    );
    await go(`document.querySelector('#chapterTransition .chapter-skip').click()`);
    const final = await chapter();
    assert.deepEqual(
      {
        settled: final.settled,
        skip: final.skip,
        explore: final.explore,
        later: final.later,
        fits: final.fits,
        focus: final.focus,
        drawn: final.drawn,
        starsLit: final.starsLit,
        titles: final.titles,
        mirror: final.mirror > 0.3,
        glow: final.glow > 0.8,
        skyFits: final.skyFits,
      },
      {
        settled: true,
        skip: false,
        explore: true,
        later: true,
        fits: true,
        focus: 'chapter-explore',
        drawn: 88,
        starsLit: 87,
        titles: [true, true],
        mirror: true,
        glow: true,
        skyFits: true,
      },
      `final picture at ${width}×${height}: both choices, no scroll, focus on the main one`,
    );
    assert.equal(final.finished, 'Chapitre I terminé · Le Ciel réel');
    assert.equal(final.next, 'Chapitre II · Le Ciel imaginaire');
    assert.equal(final.exploreLabel, 'Explorer Les Abysses');
    await go(`document.querySelector('#chapterTransition .chapter-explore').click()`);
    assert.equal(await chapter(), null);
    const abysses = await skyHead();
    assert.deepEqual(
      abysses,
      {
        map: true,
        chapter: 'Chapitre II',
        adventure: 'Les Abysses',
        id: imaginaryPacks[0],
        cards: 10,
        slides: abysses.slides,
        veiled: abysses.slides,
        lines: 0,
        names: abysses.slides,
        seen: 0,
      },
      'Les Abysses follows adventure 9: ten constellations, named, every drawing hidden, nothing recorded',
    );
    assert.equal(abysses.slides, 1, 'one constellation at a time');
    // #1315: no chapter page; the last adventure of Chapter I is the card before it, in
    // the chapter before, on « Chapitres et aventures ».
    assert.equal(await monCiel.stepAdventure(-1, 150), true);
    const real = await skyHead();
    assert.deepEqual([real.chapter, real.id], ['Chapitre I', realPacks.at(-1)]);
    assert.equal(real.veiled, 0, 'real drawings stay visible');
    assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-chapter-page')"), false);
    assert.equal(await monCiel.stepAdventure(1, 150), true);
    assert.equal((await skyHead()).adventure, 'Les Abysses', 'the next card leads back');
    // The list opens on the chapter of the adventure shown, one chapter at a time, and
    // reaches any adventure of Chapter I directly.
    await monCiel.showChapters(100);
    const list = () =>
      evaluate(`({open:[...v2Sky.querySelectorAll('.v2-chapter-row[data-open=true]')].map(r=>r.dataset.chapter).join(),
        current:v2Sky.querySelector('.v2-adventure-card[data-current=true]')?.dataset.adventure??null,cards:v2Sky.querySelectorAll('.v2-adventure-card').length})`);
    assert.deepEqual(await list(), { open: 'chapter-02', current: imaginaryPacks[0], cards: imaginaryPacks.length });
    await go(`document.querySelector('#v2Sky .v2-chapter-row[data-chapter="chapter-01"] .v2-chapter-line').click()`);
    assert.deepEqual(await list(), { open: 'chapter-01', current: null, cards: realPacks.length });
    assert.equal(await monCiel.openAdventure(realPacks.at(-1), 150), true);
    assert.equal((await skyHead()).id, real.id, 'a card of Chapter I opens its adventure');
    assert.equal(await monCiel.openAdventure(imaginaryPacks[0], 150), true);
    assert.equal((await skyHead()).adventure, 'Les Abysses');
  }
  });
  await block("The whole sequence once, unskipped, on a small screen: measured duration and the", async () => {
  // The whole sequence once, unskipped, on a small screen: measured duration and the
  // state of each phase (nothing but the opening before 3 s, the complete sky and the
  // first title before 20 s, the reflection and the second title after).
  {
    await open({ width: 360, height: 640, variant: 'frontier' });
    const started = Date.now();
    assert.equal(await evaluate('lumenDiagnostics.previewChapter()'), true);
    const at = async (ms) => {
      await sleep(Math.max(0, ms - (Date.now() - started)));
      return chapter();
    };
    const opening = await at(2000);
    assert.deepEqual(
      [opening.starsLit, opening.titles, opening.skip],
      [0, [false, false], true],
      '0–3 s: the last victory alone',
    );
    const rebuilding = await at(10000);
    assert.ok(
      rebuilding.starsLit > 20 && rebuilding.starsLit < 87,
      '3–16 s: constellations come one by one (' + rebuilding.starsLit + ')',
    );
    // A constellation is animated only while it appears: the whole sky, animated from the
    // start, ran over a thousand animations at once and lagged on phones.
    assert.ok(
      rebuilding.animations < 300,
      'only the newcomers are animated (' + rebuilding.animations + ' animations)',
    );
    assert.ok(
      rebuilding.shining >= 1 && rebuilding.shining <= 25,
      'only the newcomers shine brighter than the others (' + rebuilding.shining + ')',
    );
    assert.ok(
      rebuilding.bursts >= 1 && rebuilding.bursts <= 12,
      'a burst goes with each newcomer (' + rebuilding.bursts + ')',
    );
    const complete = await at(18500);
    assert.deepEqual(
      {
        drawn: complete.drawn,
        starsLit: complete.starsLit,
        shining: complete.shining,
        bursts: complete.bursts,
        titles: complete.titles,
        mirror: complete.mirror,
        settled: complete.settled,
        explore: complete.explore,
      },
      {
        drawn: 88,
        starsLit: 87,
        shining: 0,
        bursts: 0,
        titles: [true, false],
        mirror: 0,
        settled: false,
        explore: false,
      },
      '16–20 s: the complete sky, still, with the first title only',
    );
    const abyss = await at(23300);
    assert.ok(
      abyss.mirror > 0.25 && abyss.glow > 0.3 && abyss.titles[1] && !abyss.settled,
      '20–24 s: reflection, first light, second title',
    );
    let end = await chapter();
    for (let i = 0; i < 80 && !end.settled; i++) {
      await sleep(50);
      end = await chapter();
    }
    const measured = Date.now() - started;
    assert.ok(
      end.settled && measured >= 23800 && measured <= 26500,
      'the sequence lasts about 24 s (measured ' + measured + ' ms)',
    );
    assert.deepEqual(
      [end.explore, end.later, end.fits, end.skip],
      [true, true, true, false],
      'final screen at 360×640',
    );
    await go("document.querySelector('#chapterTransition .chapter-later').click()");
    assert.equal(await chapter(), null);
    results.push({ chapterSequenceMs: measured });
  }
  // « Plus tard » leaves the player where they were; the preview ends with it.
  assert.equal(await evaluate('lumenDiagnostics.previewChapter()'), true);
  await evaluate(`document.querySelector('#chapterTransition .chapter-skip').click()`);
  await go(`document.querySelector('#chapterTransition .chapter-later').click()`);
  assert.equal(await chapter(), null);
  await go(`document.querySelector('#v2Nav [data-v2-tab="rankings"]').click()`);
  await go(`document.querySelector('#v2Nav [data-v2-tab="sky"]').click()`);
  await monCiel.showChapters(100);
  assert.equal(
    await evaluate(`v2Sky.querySelector('.v2-chapter-row[data-chapter="chapter-02"]')?.dataset.state`),
    'locked',
    'an ordinary opening of Mon ciel shows the published catalogue again (Chapter II closed)',
  );
  await evaluate(`v2Sky.querySelector('.v2-adventure-card[data-current=true] .v2-adventure-open').click()`);
  // Reduced motion: the final picture at once.
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  assert.equal(await evaluate('lumenDiagnostics.previewChapter()'), true);
  const still = await chapter();
  assert.deepEqual(
    { settled: still.settled, skip: still.skip, explore: still.explore, fits: still.fits },
    { settled: true, skip: false, explore: true, fits: true },
    'reduced motion: no animation to wait for or to skip',
  );
  await evaluate(
    `document.querySelector('#chapterTransition').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`,
  );
  assert.equal(await chapter(), null, 'Escape closes like « Plus tard »');
  await send('Emulation.setEmulatedMedia', { features: [] });
  results.push({ chapterTransition: 'preview', abyssesCards: 10 });
  });
  // Last: it signs another fictitious player in (fixtures/mastery-states.mjs), whose save
  // must not follow into a block that uses the fixture of this suite.
  await block('#1329: « Terminé » and « Maîtrisé » on every chapter line and adventure card.', async () => {
    results.push(await verifyChapterProgress({ send, evaluate, sleep }));
  });
  await block('no JavaScript error on the page', async () => assert.deepEqual(errors, []));
  report();
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
