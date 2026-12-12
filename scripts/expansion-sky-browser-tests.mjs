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
// #1303: `finished` is the last chapter wholly solved (II by default); the first `perfect`
// quests of the catalogue hold their four badges, the others none.
async function open({
  solved = 0,
  seen = ['chapter-01', 'chapter-02'],
  finished = 2,
  perfect = 0,
  viewport = [390, 844],
} = {}) {
  const done = [
    ...quests.filter(
      (quest) =>
        quest.legacyIndex === null &&
        chapterOf(quest).number >= 2 &&
        chapterOf(quest).number <= finished,
    ),
    ...firstQuests.slice(0, solved),
  ].map((quest) => quest.id);
  const held = quests.slice(0, perfect).map((quest) => [quest.id, quest.legacyIndex]);
  const extra = `{
    localStorage.setItem('lumenSound','off');
    const p=JSON.parse(localStorage.getItem('lumenProgressV1'));
    for(const id of ${JSON.stringify(done)})p.canonicalQuestState[id]={solved:true,version:3,badges:{}};
    const all={autonomy:true,speed:true,noError:true,mastery:true};p.performances??={};
    for(const [id,legacy] of ${JSON.stringify(held)}){
      if(legacy===null){if(p.canonicalQuestState[id])p.canonicalQuestState[id].badges=all}
      else if(p.solved[legacy])p.performances[legacy]={...p.performances[legacy],version:3,badges:all};
    }
    localStorage.setItem('lumenProgressV1',JSON.stringify(p));
    for(const key of ${JSON.stringify(seen.map((id) => chapterSeenKey(id, OWNER)))})localStorage.setItem(key,'1');
  }`;
  await send('Emulation.setDeviceMetricsOverride', {
    width: viewport[0],
    height: viewport[1],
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
    return {adventure:s.querySelector('.v2-sky-back')?.dataset.adventure??null,
     chapter:s.querySelector('.v2-sky-back-chapter')?.textContent??'',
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
      `document.getElementById('v2Sky').querySelector('.v2-sky-back')?.dataset.adventure===${JSON.stringify(FIRST_PACK)}`,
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
    // #1315: Mon ciel shows one constellation at a time, the first one of the adventure.
    const third = CONTENT_CONSTELLATIONS.filter((entry) => entry.packId === FIRST_PACK);
    assert.deepEqual(shown.cards, [third[0].id]);
    assert.equal(shown.veiled, 1, 'no drawing before the first victory');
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
      // Mon ciel opens on the constellation to play next: the first one is shown on request.
      assert.equal(
        await openV2Constellation(evaluate, { constellationId: FIRST, enter: false }),
        'detail',
      );
      await until(
        `document.querySelectorAll('[data-figure="expansion"]').length>0`,
        'the drawing of the constellation',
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
      // #1315: the constellation is drawn once, and the page holds no star of a part still
      // to reveal.
      assert.equal(shown.veiled, 0);
      assert.equal(shown.drawings, 1);
      assert.equal(shown.stars, starsAt(solved));
      assert.equal(
        await evaluate(
          `[...document.querySelectorAll('[data-figure="expansion"]')].every(g=>g.dataset.step===${JSON.stringify(String(solved))})`,
        ),
        true,
      );
      assert.ok(
        shown.text.includes(CONTENT_CONSTELLATIONS.find((entry) => entry.id === FIRST).label),
      );
      // The next constellation, not started, stays veiled.
      await evaluate(`document.querySelector('#v2Sky [data-v2-constellation-step="1"]').click()`);
      await sleep(150);
      const next = await sky();
      assert.notDeepEqual(next.cards, [FIRST]);
      assert.equal(next.veiled, 1, 'nothing of a constellation before its first victory');
      assert.equal(next.drawings, 0);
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
    '« Chapitres et aventures »: earned chapters, then every published chapter named behind its padlock',
    async () => {
      await open({ solved: 3 });
      await enterSky();
      await evaluate(`document.querySelector('#v2Sky .v2-sky-back').click()`);
      await until(
        `document.getElementById('v2Sky').dataset.view==='chapters'`,
        'the list of chapters',
      );
      const row = (id) => `document.querySelector('#v2Sky .v2-chapter-row[data-chapter="${id}"]')`;
      const unfold = async (id) => {
        await evaluate(
          `(()=>{const r=${row(id)};if(r.dataset.open!=='true')r.querySelector('.v2-chapter-line').click()})()`,
        );
        await until(`${row(id)}.dataset.open==='true'`, id + ' unfolded');
      };
      const menu =
        await evaluate(`(()=>{const s=document.getElementById('v2Sky'),rows=[...s.querySelectorAll('.v2-chapter-row')];
      return {rows:rows.filter(r=>r.dataset.chapter).map(r=>r.dataset.chapter+':'+r.dataset.state),
       open:rows.filter(r=>r.dataset.open==='true').map(r=>r.dataset.chapter),
       closed:rows.filter(r=>r.dataset.chapter&&r.dataset.state==='locked').map(r=>r.querySelector('.v2-chapter-numeral').textContent+'|'+r.querySelector('.v2-chapter-title').textContent+'|'+r.querySelector('.v2-chapter-state').textContent),
       future:rows.filter(r=>r.dataset.state==='upcoming').map(r=>r.querySelector('strong').textContent+'|'+r.querySelector('small').textContent),
       fits:s.scrollWidth<=s.clientWidth+1}})()`);
      // #1266 (owner, 10 December 2026): every published chapter is named in the list.
      const later = published.filter((number) => number > 3).sort((a, b) => a - b);
      const code = (number) => 'chapter-' + String(number).padStart(2, '0');
      assert.deepEqual(menu.rows, [
        'chapter-01:complete',
        'chapter-02:complete',
        'chapter-03:active',
        ...later.map((number) => code(number) + ':locked'),
      ]);
      // #1315: the list opens on the chapter of the adventure that was on screen.
      assert.deepEqual(menu.open, ['chapter-03']);
      const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
      const title = (number) =>
        preview.publication.chapters.find((chapter) => chapter.number === number);
      assert.deepEqual(
        menu.closed,
        later.map(
          (number) => roman[number] + '|' + title(number).title + '|' + t('v2.chapterLocked'),
        ),
      );
      const expected = [];
      for (let number = 4 + later.length; number <= 10; number++)
        expected.push(
          t('chapter.numbered', { number: roman[number] }) + '|' + t('chapter.mystery'),
        );
      assert.deepEqual(menu.future, expected);
      assert.equal(menu.fits, true);
      // A closed chapter says what opens it once its line is touched, and shows no card.
      for (const [index, number] of later.entries()) {
        await unfold(code(number));
        assert.deepEqual(
          await evaluate(
            `({reason:${row(code(number))}.querySelector('.v2-chapter-reason')?.textContent??null,cards:document.querySelectorAll('#v2Sky .v2-adventure-card').length})`,
          ),
          {
            reason: index
              ? t('chapter.opensAfter', { number: roman[number - 1] })
              : t('v2.chapterClosed'),
            cards: 0,
          },
        );
      }
      // The celebration of a finished chapter is seen again from its unfolded group.
      const replays = [];
      for (const id of ['chapter-01', 'chapter-02', 'chapter-03']) {
        await unfold(id);
        if (await evaluate(`!!${row(id)}.querySelector('.v2-chapter-replay')`)) replays.push(id);
        assert.equal(
          await evaluate(
            `document.querySelectorAll('#v2Sky .v2-chapter-row[data-open=true]').length`,
          ),
          1,
        );
      }
      assert.deepEqual(replays, ['chapter-01', 'chapter-02']);
      await unfold('chapter-02');
      // Seeing the end of Chapter II again plays its scene and records nothing.
      await evaluate(`${row('chapter-02')}.querySelector('.v2-chapter-replay').click()`);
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

  // #1303 · #1319 « Maîtriser mon ciel ». The quest to complete first: the Real Sky is solved,
  // its first adventure and the start of the second one hold every badge, so the target
  // is the third quest of the second constellation of the second adventure of Chapter I.
  const secondPack = [...new Set(quests.map((quest) => quest.packId))][1];
  const secondConstellation = [
    ...new Set(
      quests.filter((quest) => quest.packId === secondPack).map((quest) => quest.constellationId),
    ),
  ][1];
  const lacking = quests.filter((quest) => quest.constellationId === secondConstellation)[2];
  const perfect = quests.indexOf(lacking);
  const choices = () =>
    evaluate(`(()=>{const r=document.getElementById('chapterTransition');if(!r||r.hidden)return null;
      const seen=e=>{const b=e.getBoundingClientRect();return getComputedStyle(e).visibility==='visible'&&b.width>0&&b.top>=0&&b.left>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1};
      const list=[...r.querySelectorAll('.chapter-actions button')];
      return {labels:list.map(b=>b.textContent),names:list.map(b=>b.className),shown:list.every(seen),
       tall:list.every(b=>b.getBoundingClientRect().height>=44),
       apart:list.every((b,i)=>!i||b.getBoundingClientRect().top>=list[i-1].getBoundingClientRect().bottom),
       focus:document.activeElement?.className??null}})()`);
  const place = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky'),f=s.querySelector('.v2-sky-filter'),h=document.getElementById('v2FilterHelp');
      const inside=e=>{if(!e)return null;const b=e.getBoundingClientRect();return b.width>0&&b.top>=0&&b.left>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1};
      const rows=[...s.querySelectorAll('.v2-quest-row')];
      return {map:!document.getElementById('mapModal').hidden&&!s.hidden,
       transition:(()=>{const r=document.getElementById('chapterTransition');return !!r&&!r.hidden})(),
       chapter:s.querySelector('.v2-sky-back-chapter')?.textContent??'',
       adventure:s.querySelector('.v2-sky-back')?.dataset.adventure??null,
       constellation:s.querySelector('.v2-compact-panel')?.dataset.constellationId??null,
       pressed:f?.getAttribute('aria-pressed')??null,described:f?.getAttribute('aria-describedby')??null,
       filterSeen:inside(f),help:h?.textContent??null,helpSeen:inside(h),
       rows:rows.map(r=>r.dataset.questId),
       guided:rows.filter(r=>r.classList.contains('is-guided')).map(r=>({id:r.dataset.questId,tag:r.tagName,kind:r.dataset.guided??null,
        described:r.getAttribute('aria-describedby'),seen:inside(r),focused:document.activeElement===r,disabled:r.disabled})),
       welcome:!!document.getElementById('v2SkyGuide'),hint:!!document.querySelector('.v2-hint'),
       attempt:localStorage.getItem('lumenActiveAttemptV1'),level:lumenDiagnostics.snapshot().levelIndex,
       progress:JSON.stringify(lumenDiagnostics.snapshot().progress)}})()`);
  const announced = async () => {
    await until(
      `(()=>{const r=document.getElementById('chapterTransition');return !!r&&!r.hidden})()`,
      'the celebration',
    );
    if (
      !(await evaluate(
        `document.getElementById('chapterTransition').classList.contains('is-settled')`,
      ))
    )
      await evaluate(`document.querySelector('#chapterTransition .chapter-skip').click()`);
    await until(
      `document.getElementById('chapterTransition').classList.contains('is-settled')`,
      'the final screen',
    );
  };
  // Mon ciel on the quest to complete: filter on and explained, the real button
  // highlighted, nothing launched.
  const expectCompletion = async (before, label) => {
    await until(`!!document.getElementById('v2FilterHelp')`, label + ': the help of the filter');
    await sleep(250);
    const at = await place();
    assert.equal(at.transition, false, label + ': the celebration is closed');
    assert.equal(at.map, true, label + ': Mon ciel is shown');
    assert.match(at.chapter, /^Chapitre I\b/, label);
    assert.equal(at.adventure, lacking.packId, label + ': the adventure of the quest');
    assert.equal(at.constellation, lacking.constellationId, label + ': its constellation');
    assert.equal(at.pressed, 'true', label + ': « À maîtriser » is on');
    assert.equal(at.described, 'v2FilterHelp', label);
    assert.equal(at.help, t('v2.filterCompleteHelp'), label);
    assert.equal(at.filterSeen, true, label + ': the filter is shown');
    assert.equal(at.helpSeen, true, label + ': its help is shown');
    // The two quests before hold every badge: the filter hides them.
    assert.equal(at.rows[0], lacking.id, label + ': the first quest listed');
    assert.deepEqual(
      at.guided,
      [
        {
          id: lacking.id,
          tag: 'BUTTON',
          kind: 'complete',
          described: 'v2FilterHelp',
          seen: true,
          focused: true,
          disabled: false,
        },
      ],
      label + ': the real button of the quest, highlighted, shown and focused',
    );
    assert.equal(at.welcome, false, label + ': no other help of Mon ciel');
    assert.equal(at.hint, false, label + ': no badges hint over it');
    assert.equal(at.attempt, before.attempt, label + ': no attempt started');
    assert.equal(at.level, before.level, label + ': no grid opened');
    assert.equal(at.progress, before.progress, label + ': progress untouched');
    return at;
  };

  await block(
    '#1303: after a chapter, « Maîtriser mon ciel » turns « À maîtriser » on and points at the first solved quest lacking a badge',
    async () => {
      const inConstellation = quests.filter(
        (quest) => quest.constellationId === lacking.constellationId,
      );
      for (const viewport of [
        [390, 844],
        [320, 568],
      ]) {
        const label = viewport.join('x');
        await open({ seen: ['chapter-01'], perfect, viewport });
        await enterSky();
        await announced();
        const before = await place();
        assert.notEqual(before.adventure, lacking.packId, 'the sky is elsewhere before');
        const offered = await choices();
        assert.match(offered.labels[0], /^Explorer \S/, label);
        assert.deepEqual(offered.labels.slice(1), ['Maîtriser mon ciel', 'Plus tard'], label);
        assert.deepEqual(offered.names, ['chapter-explore', 'chapter-complete', 'chapter-later']);
        assert.equal(offered.shown, true, label + ': the three choices fit the screen');
        assert.equal(offered.tall, true, label + ': touch targets');
        assert.equal(offered.apart, true, label + ': no overlap');
        assert.equal(offered.focus, 'chapter-explore', 'the main choice keeps the focus');
        if (viewport[0] === 320) {
          // Keyboard: Tab reaches the new choice, Enter takes it.
          await send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'Tab',
            code: 'Tab',
            windowsVirtualKeyCode: 9,
          });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' });
          assert.equal((await choices()).focus, 'chapter-complete');
          await send('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'Enter',
            code: 'Enter',
            windowsVirtualKeyCode: 13,
            text: '\r',
          });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' });
        } else
          await evaluate(`document.querySelector('#chapterTransition .chapter-complete').click()`);
        await expectCompletion(before, label);
        assert.equal(
          await evaluate(
            `localStorage.getItem(${JSON.stringify(chapterSeenKey('chapter-02', OWNER))})`,
          ),
          '1',
          'the celebration is answered: it does not come back',
        );
        // Touching the filter removes it, as the help says: every quest again, no help.
        await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
        await sleep(150);
        const off = await place();
        assert.equal(off.pressed, 'false', label);
        assert.equal(off.described, null);
        assert.equal(off.help, null, label + ': the help leaves with the filter');
        assert.deepEqual(off.guided, [], label + ': nothing stays highlighted');
        assert.equal(off.constellation, lacking.constellationId, label + ': same place');
        assert.deepEqual(
          off.rows,
          inConstellation.map((quest) => quest.id),
          label + ': every quest of the constellation',
        );
        // Turned on again by hand, it is the plain filter of before.
        await evaluate(`document.querySelector('#v2Sky .v2-sky-filter').click()`);
        await sleep(150);
        const again = await place();
        assert.equal(again.pressed, 'true');
        assert.equal(again.help, null);
        assert.deepEqual(again.guided, []);
        assert.equal(again.progress, before.progress);
      }
      // Opened again: no celebration, no help, the filter as on any arrival.
      await open({ perfect });
      await enterSky();
      await sleep(600);
      assert.equal(await transition(), null);
      const later = await place();
      assert.equal(later.help, null);
      assert.equal(later.pressed, 'false');
      results.push({ completeSky: lacking.id });
    },
  );

  await block(
    '#1303: seen again from the chapter list, the celebration still offers « Maîtriser mon ciel »',
    async () => {
      // Reduced motion: a replay shows its final screen at once.
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      });
      try {
        await open({ solved: 3, perfect });
        await enterSky();
        const before = await place();
        const seenBefore = await evaluate(
          `JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('lumenChapterTransitionSeen')).sort())`,
        );
        await evaluate(`document.querySelector('#v2Sky .v2-sky-back').click()`);
        await until(
          `document.getElementById('v2Sky').dataset.view==='chapters'`,
          'the list of chapters',
        );
        await evaluate(
          `(()=>{const r=document.querySelector('#v2Sky .v2-chapter-row[data-chapter="chapter-02"]');if(r.dataset.open!=='true')r.querySelector('.v2-chapter-line').click()})()`,
        );
        await evaluate(
          `document.querySelector('#v2Sky .v2-chapter-row[data-chapter="chapter-02"] .v2-chapter-replay').click()`,
        );
        await announced();
        const offered = await choices();
        assert.deepEqual(offered.labels, ['Maîtriser mon ciel', t('fact.close')]);
        assert.equal(offered.shown, true);
        await evaluate(`document.querySelector('#chapterTransition .chapter-complete').click()`);
        await expectCompletion(before, 'replay');
        assert.equal(
          await evaluate(
            `JSON.stringify(Object.keys(localStorage).filter(k=>k.startsWith('lumenChapterTransitionSeen')).sort())`,
          ),
          seenBefore,
          'a replay records nothing',
        );
        // Leaving Mon ciel ends the guidance; the filter stays as the player left it.
        await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]').click()`);
        await sleep(200);
        await enterSky();
        const back = await place();
        assert.equal(back.help, null);
        assert.deepEqual(back.guided, []);
        assert.equal(back.pressed, 'true');
      } finally {
        await send('Emulation.setEmulatedMedia', { features: [] });
      }
    },
  );

  await block(
    '#1303: no badge left to earn, no « Maîtriser mon ciel »; the usual choices stay',
    async () => {
      await open({ seen: ['chapter-01'], perfect: quests.length });
      await enterSky();
      await announced();
      const offered = await choices();
      assert.match(offered.labels[0], /^Explorer \S/);
      assert.deepEqual(offered.labels.slice(1), ['Plus tard']);
      assert.equal(offered.shown, true);
      await evaluate(`document.querySelector('#chapterTransition .chapter-later').click()`);
      await sleep(200);
      const at = await place();
      assert.equal(at.help, null);
      assert.equal(at.pressed, 'false');
    },
  );

  if (published.includes(10))
    await block(
      '#1303: the last chapter offers « Maîtriser mon ciel » beside « Revenir à Mon ciel »',
      async () => {
        await open({
          finished: 10,
          seen: CHAPTERS.filter((chapter) => chapter.number < 10).map((chapter) => chapter.id),
          perfect,
        });
        await enterSky();
        await announced();
        const before = await place();
        const offered = await choices();
        assert.deepEqual(offered.labels, ['Maîtriser mon ciel', 'Revenir à Mon ciel']);
        assert.equal(offered.shown, true);
        assert.equal((await transition()).finale, 'true');
        await evaluate(`document.querySelector('#chapterTransition .chapter-complete').click()`);
        await expectCompletion(before, 'chapter X');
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
