// Chapters III to X in the real page, seen as published (#1266), without publishing
// anything: this suite runs itself again under the preview loader and serves the page
// from a server of its own, which answers the three files of the publication switch with
// the staged chapters that have audited grids. Fixture backend, shipped V2, 390 x 844.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  const ready = [];
  for (const chapter of [3, 4, 5, 6, 7, 8, 9, 10]) {
    const grids = path.join(
      root,
      'content/generated/expansion/chapter-' + String(chapter).padStart(2, '0') + '-grids.json',
    );
    if (!fs.existsSync(grids)) break;
    ready.push(chapter);
  }
  const run = spawnSync(
    process.execPath,
    [
      '--import',
      './scripts/expansion-published-loader.mjs',
      fileURLToPath(import.meta.url),
      ...process.argv.slice(2),
    ],
    {
      cwd: root,
      env: { ...process.env, LUMEN_EXPANSION_PREVIEW: ready.join(',') },
      stdio: 'inherit',
    },
  );
  process.exit(run.status ?? 1);
}

const published = process.env.LUMEN_EXPANSION_PREVIEW.split(',').map(Number);
const { EXPANSION_FILES, expansionPublicationFiles } = await import('./publish-expansion.mjs');
const { connectBrowser, navigateAndWait, acknowledgeLearningMilestones, openV2Constellation } =
  await import('./cdp-client.mjs');
const { OWNER, fixture } = await import('./v2-browser-fixture.mjs');
const { blockRunner } = await import('./v2-sky-driver.mjs');
const { canonicalQuestList } = await import('../src/campaign/canonical-quests.js');
const { CONTENT_PACKS, CONTENT_CONSTELLATIONS } = await import('../src/campaign/content.js');
const { CHAPTERS, chapterSeenKey } = await import('../src/campaign/chapters.js');
const { createTranslator } = await import('../src/ui/i18n.js');

// The page server: the repository, with the publication switch answered by the preview.
const preview = expansionPublicationFiles({ chapters: published });
const switched = new Map(
  Object.keys(EXPANSION_FILES).map((key) => [
    '/' + EXPANSION_FILES[key],
    JSON.stringify(preview[key]),
  ]),
);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const server = http.createServer((request, response) => {
  const raw = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  if (switched.has(raw)) {
    response.writeHead(200, { 'Content-Type': types['.json'], 'Cache-Control': 'no-store' });
    response.end(switched.get(raw));
    return;
  }
  const file = path.resolve(root, raw === '/' ? 'index.html' : raw.replace(/^\/+/, ''));
  if (
    path.relative(root, file).startsWith('..') ||
    !fs.existsSync(file) ||
    fs.statSync(file).isDirectory()
  ) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const BASE = 'http://127.0.0.1:' + server.address().port + '/';

const { send, evaluate, errors } = await connectBrowser();
await send('Page.enable');
await send('Runtime.enable');
// The fixture backend stands for the server: the real client library is never loaded.
await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const { block, report } = blockRunner();
const t = createTranslator({ locale: 'fr' }).t;
const quests = canonicalQuestList();
const chapterOf = (quest) =>
  CHAPTERS.find(
    (chapter) => chapter.skyId === CONTENT_PACKS.find((pack) => pack.id === quest.packId).skyId,
  );
const FIRST_PACK = 'expansion-c03-p01';
const FIRST = 'expansion-c03-p01-k01';
const firstQuests = quests.filter((quest) => quest.constellationId === FIRST);
const figures = JSON.parse(
  fs.readFileSync(path.join(root, 'content/catalogue/expansion/chapter-03-figures.json'), 'utf8'),
).figures;
// Stars of the first drawing revealed after `step` solved quests (x, y, size, step).
const starsAt = (step) => {
  const stars = figures.find((entry) => entry.id === FIRST).stars;
  let count = 0;
  for (let i = 3; i < stars.length; i += 4) if (stars[i] <= step) count++;
  return count;
};

// Real Sky and Chapter II finished, Premium active; `solved` quests of the first
// constellation of Chapter III; `seen` chapters whose announcement was already shown.
async function open({ solved = 0, seen = ['chapter-01', 'chapter-02'] } = {}) {
  const done = [
    ...quests.filter((quest) => quest.legacyIndex === null && chapterOf(quest).number === 2),
    ...firstQuests.slice(0, solved),
  ].map((quest) => quest.id);
  const extra = `{
    localStorage.setItem('lumenSound','off');
    const p=JSON.parse(localStorage.getItem('lumenProgressV1'));
    for(const id of ${JSON.stringify(done)})p.canonicalQuestState[id]={solved:true,version:3,badges:{}};
    localStorage.setItem('lumenProgressV1',JSON.stringify(p));
    for(const key of ${JSON.stringify(seen.map((id) => chapterSeenKey(id, OWNER)))})localStorage.setItem(key,'1');
  }`;
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    mobile: true,
    deviceScaleFactor: 1,
  });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: fixture(true, null, 'chapter-premium') + extra,
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1200);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}
const until = async (expression, label = expression) => {
  for (let i = 0; i < 120; i++) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw Error('Timeout: ' + label);
};
const enterSky = async () => {
  await evaluate(`(()=>{const map=document.getElementById('mapModal');
    if(map.hidden)document.querySelector('#v2Nav [data-v2-tab="sky"]').click()})()`);
  await until(
    `!document.getElementById('mapModal').hidden&&!document.getElementById('v2Sky').hidden`,
    'Mon ciel',
  );
};
const transition = () =>
  evaluate(`(()=>{const r=document.getElementById('chapterTransition');if(!r||r.hidden)return null;
    return {scene:r.dataset.scene??null,finale:r.dataset.finale??null,settled:r.classList.contains('is-settled'),
     finished:r.querySelector('.chapter-finished').textContent,next:r.querySelector('.chapter-next').textContent,
     copy:r.querySelector('.chapter-copy').textContent,explore:r.querySelector('.chapter-explore')?.textContent??null,
     lights:r.querySelectorAll('.chapter-camera .chapter-figure').length}})()`);
const sky = () =>
  evaluate(`(()=>{const s=document.getElementById('v2Sky');
    const cards=[...s.querySelectorAll('.v2-compact-slide,.v2-card')];
    return {adventure:s.querySelector('.v2-sky-summary')?.dataset.adventure??null,
     chapter:[...document.querySelectorAll('#v2ChapterButton :is(.v2-chapter-kicker,.v2-chapter-name)')].map(e=>e.textContent).join(' · '),
     cards:cards.map(c=>c.dataset.constellationId),
     veiled:cards.filter(c=>c.querySelector('.v2-card-figure.is-veiled')).length,
     drawings:document.querySelectorAll('[data-figure="expansion"]').length,
     stars:document.querySelectorAll('[data-figure="expansion"] .sky-star').length,
     text:s.textContent}})()`);
const results = [];

try {
  await block('Chapter II finished: Chapter III is announced once, then explored', async () => {
    await open({ seen: ['chapter-01'] });
    await enterSky();
    await until(
      `(()=>{const r=document.getElementById('chapterTransition');return !!r&&!r.hidden})()`,
      'the announcement',
    );
    const playing = await transition();
    assert.equal(playing.scene, null, 'Chapter II keeps the scene of chapters I and II');
    assert.equal(playing.finale, null);
    assert.equal(playing.finished, t('chapter.imaginarySkyFinished'));
    assert.equal(playing.next, t('chapter.chapter-03'));
    assert.equal(playing.copy, t('chapter.endCopy'));
    assert.equal(playing.lights, 100, 'the hundred drawings of Chapter II');
    await evaluate(`document.querySelector('#chapterTransition .chapter-skip').click()`);
    await until(
      `document.getElementById('chapterTransition').classList.contains('is-settled')`,
      'settled',
    );
    assert.equal(
      await evaluate(
        `localStorage.getItem(${JSON.stringify(chapterSeenKey('chapter-02', OWNER))})`,
      ),
      null,
      'nothing is recorded before the player answers',
    );
    await evaluate(`document.querySelector('#chapterTransition .chapter-explore').click()`);
    await until(
      `document.getElementById('v2Sky').querySelector('.v2-sky-summary')?.dataset.adventure===${JSON.stringify(FIRST_PACK)}`,
      'the first adventure of Chapter III',
    );
    assert.equal(
      await evaluate(
        `localStorage.getItem(${JSON.stringify(chapterSeenKey('chapter-02', OWNER))})`,
      ),
      '1',
    );
    const shown = await sky();
    assert.match(shown.chapter, /^Chapitre III/);
    // The portrait carousel shows the constellation, the one before and the one after.
    const third = CONTENT_CONSTELLATIONS.filter((entry) => entry.packId === FIRST_PACK);
    assert.deepEqual(shown.cards.slice(-2), [third[0].id, third[1].id]);
    assert.equal(shown.veiled, 2, 'no drawing before the first victory');
    assert.equal(shown.drawings, 0);
    // Opened again, the announcement does not come back.
    await open();
    await enterSky();
    await sleep(600);
    assert.equal(await transition(), null);
    results.push({ announced: 'chapter-03', veiled: shown.veiled });
  });

  await block('a drawing shows what the solved quests revealed, and nothing else', async () => {
    for (const solved of [3, 10]) {
      await open({ solved });
      await enterSky();
      await until(
        `document.querySelectorAll('[data-figure="expansion"]').length>0`,
        'the drawings of the chapter',
      );
      const shown = await sky();
      assert.equal(shown.adventure, FIRST_PACK);
      const card =
        await evaluate(`(()=>{const c=document.querySelector('#v2Sky [data-constellation-id="${FIRST}"]');
        const svg=c.querySelector('svg.v2-card-figure'),g=svg.querySelector('g[data-figure="expansion"]');
        return {viewBox:svg.getAttribute('viewBox'),step:g.dataset.step,stars:g.querySelectorAll('.sky-star').length,
         dim:g.querySelectorAll('.sky-star:not(.on),.sky-line:not(.on)').length,
         box:(()=>{const b=svg.getBoundingClientRect();return b.width>20&&b.height>20})()}})()`);
      assert.deepEqual(card, {
        viewBox: '87.5 0 115 115',
        step: String(solved),
        stars: starsAt(solved),
        dim: 0,
        box: true,
      });
      // One constellation started: the next one stays veiled, and the page holds no
      // star of a part still to reveal (the card and the detail draw the same part).
      assert.equal(shown.veiled, 1);
      assert.equal(shown.drawings, 2);
      assert.equal(shown.stars, 2 * starsAt(solved));
      assert.equal(
        await evaluate(
          `[...document.querySelectorAll('[data-figure="expansion"]')].every(g=>g.dataset.step===${JSON.stringify(String(solved))})`,
        ),
        true,
      );
      assert.ok(
        shown.text.includes(CONTENT_CONSTELLATIONS.find((entry) => entry.id === FIRST).label),
      );
    }
    assert.ok(starsAt(3) < starsAt(10));
    results.push({ stars: [starsAt(3), starsAt(10)] });
  });

  await block('the card of a constellation: its legend, labelled imaginary', async () => {
    await open({ solved: 3 });
    await enterSky();
    await until(
      `[...document.querySelectorAll('#v2Sky .expansion-card-button')].some(b=>b.getClientRects().length>0)`,
      'the card button',
    );
    const label =
      await evaluate(`(()=>{const b=[...document.querySelectorAll('#v2Sky .expansion-card-button')].find(b=>b.getClientRects().length>0);
      const out={id:b.dataset.cardId,text:b.textContent.trim(),name:b.getAttribute('aria-label')};b.focus();b.click();return out})()`);
    assert.equal(label.id, FIRST);
    assert.equal(label.text, t('v2.storySheet'));
    const entry = CONTENT_CONSTELLATIONS.find((constellation) => constellation.id === FIRST);
    assert.equal(label.name, t('card.open', { name: entry.label }));
    await until(
      `(()=>{const d=document.getElementById('expansionCard');return !!d&&d.open&&!d.querySelector('[data-card-body]').hidden})()`,
      'the card',
    );
    const expected = JSON.parse(
      fs.readFileSync(
        path.join(root, 'content/catalogue/expansion/chapter-03-cards.fr.json'),
        'utf8',
      ),
    ).cards.find((card) => card.id === FIRST);
    const shown =
      await evaluate(`(()=>{const d=document.getElementById('expansionCard'),q=s=>d.querySelector(s);
      return {title:q('h2').textContent,latin:q('[data-card-latin]').textContent,star:q('[data-card-star]').textContent,
       legend:q('[data-card-legend]').textContent,trivia:q('[data-card-trivia]').textContent,
       kinds:[...d.querySelectorAll('.expansion-card-kind')].map(n=>n.textContent),
       sources:q('[data-card-sources]').hidden,status:q('[data-card-status]').hidden,
       lang:q('[data-card-body]').getAttribute('lang'),
       fits:d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().right<=innerWidth,
       focus:document.activeElement===q('[data-card-close]')}})()`);
    assert.deepEqual(shown, {
      title: entry.label,
      latin: expected.latin,
      star: expected.star,
      legend: expected.legend,
      trivia: expected.trivia,
      kinds: [t('card.kindFiction'), t('card.kindFiction'), t('card.kindFiction')],
      sources: true,
      status: true,
      lang: null,
      fits: true,
      focus: true,
    });
    await evaluate(`document.querySelector('#expansionCard [data-card-close]').click()`);
    assert.equal(
      await evaluate(
        `!document.getElementById('expansionCard').open&&document.activeElement?.dataset.cardId`,
      ),
      FIRST,
      'closing gives the focus back to the button',
    );
    results.push({ card: FIRST });
  });

  await block(
    'the chapter menu: earned chapters, then every published chapter named behind its padlock',
    async () => {
      await open({ solved: 3 });
      await enterSky();
      await evaluate(`document.getElementById('v2ChapterButton').click()`);
      await until(`!document.getElementById('v2ChapterMenu').hidden`, 'the chapter menu');
      const menu = await evaluate(`(()=>{const m=document.getElementById('v2ChapterMenu');
      return {rows:[...m.querySelectorAll('.v2-chapter-item')].map(r=>r.dataset.chapter+':'+r.dataset.state),
       replays:[...m.querySelectorAll('.v2-chapter-item')].filter(r=>r.querySelector('.v2-chapter-replay')).map(r=>r.dataset.chapter),
       closed:[...m.querySelectorAll('.v2-chapter-item[data-state=closed]')].map(r=>r.querySelector('strong').textContent+'|'+r.querySelector('small').textContent),
       future:[...m.querySelectorAll('.v2-future-chapter')].map(r=>r.querySelector('strong').textContent+'|'+r.querySelector('span:last-child').textContent),
       text:m.textContent,fits:m.scrollWidth<=m.clientWidth+1}})()`);
      // #1266 (owner, 10 December 2026): every published chapter is named in the menu.
      const later = published.filter((number) => number > 3).sort((a, b) => a - b);
      const named = later.map((number) => 'chapter-' + String(number).padStart(2, '0') + ':closed');
      assert.deepEqual(menu.rows, [
        'chapter-01:open',
        'chapter-02:open',
        'chapter-03:current',
        ...named,
      ]);
      assert.deepEqual(menu.replays, ['chapter-01', 'chapter-02']);
      const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
      const title = (number) =>
        preview.publication.chapters.find((chapter) => chapter.number === number);
      assert.deepEqual(
        menu.closed,
        later.map(
          (number, index) =>
            t('chapter.numbered', { number: roman[number] }) +
            ' · ' +
            title(number).title +
            '|' +
            (index
              ? t('chapter.opensAfter', { number: roman[number - 1] })
              : t('v2.chapterClosed')),
        ),
      );
      const expected = [];
      for (let number = 4 + later.length; number <= 10; number++)
        expected.push(
          t('chapter.numbered', { number: roman[number] }) + '|' + t('chapter.mystery'),
        );
      assert.deepEqual(menu.future, expected);
      assert.equal(menu.fits, true);
      // Seeing the end of Chapter II again plays its scene and records nothing.
      await evaluate(
        `document.querySelector('.v2-chapter-item[data-chapter="chapter-02"] .v2-chapter-replay').click()`,
      );
      await until(
        `(()=>{const r=document.getElementById('chapterTransition');return !!r&&!r.hidden})()`,
        'the replay',
      );
      const replay = await transition();
      assert.equal(replay.finished, t('chapter.imaginarySkyFinished'));
      assert.equal(replay.next, t('chapter.chapter-03'));
      assert.equal(replay.explore, null, 'a replay offers nothing to explore');
      const seenBefore = await evaluate(
        `JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('lumenChapterTransitionSeen')).sort())`,
      );
      await evaluate(`document.querySelector('#chapterTransition .chapter-skip').click()`);
      await until(
        `(()=>{const r=document.getElementById('chapterTransition');return !r||r.hidden})()`,
        'closed',
      );
      assert.equal(
        await evaluate(
          `JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('lumenChapterTransitionSeen')).sort())`,
        ),
        seenBefore,
      );
      results.push({ menu: menu.rows.length, future: menu.future.length });
    },
  );

  await block(
    'a quest of Chapter III is its audited grid, and the tenth ends the constellation with its gesture',
    async () => {
      // The administrator's local QA profile: same model and screens, nothing sent.
      const entry = CONTENT_CONSTELLATIONS.find((constellation) => constellation.id === FIRST);
      const last = firstQuests[9];
      const done = [
        ...quests.filter((quest) => chapterOf(quest).number <= 2),
        ...firstQuests.slice(0, 9),
      ];
      const progress = {
        solved: Object.fromEntries(
          done.filter((q) => q.legacyIndex !== null).map((q) => [q.legacyIndex, 1]),
        ),
        performances: {},
        canonicalQuestState: Object.fromEntries(
          done
            .filter((q) => q.legacyIndex === null)
            .map((q) => [q.id, { solved: true, stars: 1, badges: {} }]),
        ),
        shards: 7,
        xp: 123,
        badges: { historical: 1 },
        autoCrossUnlockSeen: 1,
        fullBadgeIntroSeen: 1,
      };
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        mobile: true,
        deviceScaleFactor: 1,
      });
      await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE + '?qa=new' });
      // Nothing of the signed-in fixture of the blocks above stays behind.
      await evaluate(
        `localStorage.clear();localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});localStorage.removeItem('lumenQaActiveAttemptV1');localStorage.removeItem('lumenActiveAttemptV1');localStorage.setItem('lumenSound','off')`,
      );
      await navigateAndWait({ send, evaluate }, 'Page.reload', { ignoreCache: true });
      await acknowledgeLearningMilestones(evaluate).catch(() => {});
      await until('!!window.lumenDiagnostics?.uxArrived?.()', 'arrival');
      await until(
        `!!document.querySelector('#v2Sky [data-constellation-id="${FIRST}"]')`,
        'the sky of Chapter III',
      );
      assert.equal(await openV2Constellation(evaluate, { constellationId: FIRST }), 'detail');
      await evaluate(
        `document.querySelector('#v2Sky .v2-quest-row[data-quest-id="${last.id}"]').click()`,
      );
      await acknowledgeLearningMilestones(evaluate).catch(() => {});
      await until(
        `document.getElementById('mapModal').hidden&&lumenDiagnostics.snapshot().n===8`,
        'the 8 x 8 board',
      );
      const board = await evaluate(
        `(()=>{const s=lumenDiagnostics.snapshot();return {n:s.n,reg:s.puz.reg,sol:s.puz.sol}})()`,
      );
      assert.deepEqual(
        board,
        { n: 8, reg: last.reg, sol: last.sol },
        'the board is the audited grid',
      );
      await evaluate(
        `document.getElementById('attemptMask').click();(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`,
      );
      await until(
        `!document.getElementById('skyReveal').hidden&&!!document.getElementById('skyReveal').dataset.celestial`,
        'the celebration',
      );
      const celebration = await evaluate(`(()=>{const r=document.getElementById('skyReveal');
      return {kind:r.dataset.celestial,gesture:r.dataset.gesture??null,fresco:r.dataset.fresco??null,title:document.getElementById('skyRevealTitle').textContent,
       stars:r.querySelectorAll('.celestial-figure [data-figure="expansion"] .sky-star').length,
       fresh:r.querySelectorAll('.celestial-figure [data-figure="expansion"] .sky-star.new-star').length,
       step:r.querySelector('.celestial-figure [data-figure="expansion"]')?.dataset.step??null,
       caption:r.querySelector('.celestial-figure figcaption')?.textContent??null}})()`);
      const ending = preview.publication.chapters[0].celebrations.constellations.find(
        (item) => item.id === FIRST,
      );
      assert.equal(celebration.kind, 'constellation');
      assert.equal(celebration.gesture, ending.gesture);
      assert.equal(celebration.fresco, null);
      assert.ok(celebration.title.includes(entry.label), celebration.title);
      assert.equal(celebration.caption, entry.label);
      assert.equal(celebration.step, '10');
      assert.equal(celebration.stars, starsAt(10));
      assert.equal(celebration.fresh, starsAt(10) - starsAt(9), 'only the last part arrives');
      assert.equal(
        await evaluate(
          `!!lumenDiagnostics.snapshot().progress.canonicalQuestState[${JSON.stringify(last.id)}]?.solved`,
        ),
        true,
      );
      results.push({ quest: last.id, gesture: celebration.gesture });
    },
  );

  await block('no JavaScript error on the page', async () => assert.deepEqual(errors, []));
  report();
  if (process.argv[2])
    fs.writeFileSync(
      process.argv[2],
      JSON.stringify({ results, published, physicalDevice: false }, null, 2),
    );
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
  server.close();
}
