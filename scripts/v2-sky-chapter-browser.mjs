import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAPTERS, chapterSeenKey } from '../src/campaign/chapters.js';
import { OWNER } from './v2-browser-fixture.mjs';
import { canonicalQuestList, realSkyQuestList } from '../src/campaign/canonical-quests.js';

// #1255 (supersedes the #1228 chapter page): the adventure arrows and the constellation
// carousel both continue from Chapter I into Chapter II (when the map holds it), without
// a page between. The chapter is chosen from a drop-down list, which also carries the
// chapter's celebration replay, the Premium strip and the chapters still to come.
// Browsing never unlocks content, records a marker or replays the celebration by itself.
export async function verifySkyChapterNavigation({ open, send, evaluate, sleep }) {
  const seen = chapterSeenKey(CHAPTERS[0].id, OWNER);
  const extra = (seedMarker = true) => `{
    localStorage.setItem('lumenSound', 'off');
    if (${seedMarker}) localStorage.setItem(${JSON.stringify(seen)}, '1');
    window.__chapterMarkerWrites = 0;
    window.__replaySounds = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === ${JSON.stringify(seen)}) window.__chapterMarkerWrites++;
      return set.call(this, key, value);
    };
    const oscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function() {
      if (document.querySelector('#chapterTransition[data-replay=true]')) window.__replaySounds++;
      return oscillator.call(this);
    };
  }`;
  const realPacks = [...new Set(realSkyQuestList().map((q) => q.packId))];
  const imaginaryPacks = [
    ...new Set(
      canonicalQuestList()
        .map((q) => q.packId)
        // #1266: Chapter II only; chapters III to X, once published, follow it.
        .filter((id) => !realPacks.includes(id) && !id.startsWith('expansion-')),
    ),
  ];
  const lastReal = realPacks.at(-1);
  const published = CHAPTERS.length > 2;
  const prev = '#v2Sky [data-v2-constellation-step="-1"]';
  const next = '#v2Sky [data-v2-constellation-step="1"]';
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const head = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky');return {
      chapter:[...document.querySelectorAll('#v2ChapterButton :is(.v2-chapter-kicker,.v2-chapter-name)')].map(e=>e.textContent).join(' · '),
      adventure:s.querySelector('.v2-sky-summary')?.dataset.adventure,page:s.querySelector('.v2-sky-page')?.textContent,
      position:s.querySelector('.v2-compact-carousel h3')?.textContent??null,mode:s.dataset.mode}})()`);
  const page = async () => (await head()).page;
  const marker = () =>
    evaluate(
      `({value:localStorage.getItem(${JSON.stringify(seen)}),writes:window.__chapterMarkerWrites})`,
    );
  const progress = () => evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
  const until = async (expression) => {
    for (let i = 0; i < 80; i++) {
      if (await evaluate(expression)) return;
      await sleep(50);
    }
    throw Error('Chapter navigation timeout: ' + expression);
  };
  const key = async (key, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp'])
      await send('Input.dispatchKeyEvent', {
        type,
        key,
        code: key === ' ' ? 'Space' : key,
        windowsVirtualKeyCode,
        ...(type === 'keyDown' && key === 'Enter' ? { text: '\r' } : {}),
      });
  };
  const slide = async (selector, delta) => {
    const { left, width, top } = await evaluate(
      `document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`,
    );
    const y = top + 18;
    const points = [left + width * 0.75, left + width * 0.25];
    if (delta < 0) points.reverse();
    await send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: points[0], y }],
    });
    await send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: points[1], y }],
    });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(120);
  };
  const menuOpen = () => evaluate("document.getElementById('v2ChapterMenu')?.hidden===false");
  const openMenu = async () => {
    if (!(await menuOpen())) await click('#v2ChapterButton');
    assert.equal(await menuOpen(), true);
  };
  const order = [...realPacks, ...imaginaryPacks];
  // An adventure is reached with the banner's arrows, across chapters.
  const goAdventure = async (id) => {
    for (let steps = 0; steps < 60; steps++) {
      const at = (await head()).adventure;
      if (at === id) return;
      await click(`#v2Sky [data-v2-step="${order.indexOf(at) < order.indexOf(id) ? 1 : -1}"]`);
    }
    throw Error('Could not reach adventure ' + id);
  };
  // The last constellation of the last Chapter I adventure, through the arrows (never a
  // hardcoded count).
  async function goToChapterEnd() {
    await goAdventure(lastReal);
    for (let steps = 0; steps < 40; steps++) {
      const at = await head();
      const [, position, total] = /(\d+) \/ (\d+)$/.exec(at.position ?? '') ?? [];
      if (position && position === total) return;
      await click(next);
    }
    throw Error('Could not reach the end of Chapter I through Mon ciel');
  }
  async function capture(name) {
    if (!process.env.LUMEN_SKY_CAPTURE_DIR) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      process.env.LUMEN_SKY_CAPTURE_DIR + '/' + name + '.png',
      Buffer.from(data, 'base64'),
    );
  }
  const realPage = `Chapitre I · Aventure ${realPacks.length} / ${realPacks.length}`;
  const firstImaginaryPage = `Chapitre II · Aventure 1 / ${imaginaryPacks.length}`;

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  // Chapter I unfinished: the end of the published map is the end of the carousel.
  await open({ width: 412, height: 915, variant: 'frontier', extra: extra(false) });
  await goToChapterEnd();
  assert.equal(await page(), realPage);
  const unfinished = await progress();
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(next)}).disabled`), true);
  const end = await head();
  await slide('.v2-sky-summary', 1);
  await slide('.v2-compact-rail', 1);
  assert.deepEqual(await head(), end, 'no wrap and no chapter page at the end of the sky');
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-chapter-page')"), false);
  // The next adventure arrow then opens the chapter list, which says how Chapter II opens.
  await click('#v2Sky [data-v2-step="1"]');
  assert.equal(await menuOpen(), true);
  const closed = await evaluate(`(()=>{const s=document.getElementById('v2ChapterMenu');
    const block=s.querySelector('.v2-chapter-item[data-state=closed]');
    return {title:block?.querySelector('strong').textContent,copy:block?.querySelector('small').textContent,
      replay:!!s.querySelector('.v2-chapter-replay'),finished:/Chapitre I terminé/.test(s.textContent),
      future:[...s.querySelectorAll('.v2-future-chapter strong')].map(e=>e.textContent),
      named:[...s.querySelectorAll('.v2-chapter-item[data-state=closed] strong')].length}})()`);
  assert.deepEqual(closed, {
    title: 'Chapitre II · Le Ciel imaginaire',
    copy: 'S’ouvre quand toutes les quêtes du chapitre précédent sont terminées.',
    replay: false,
    finished: false,
    // #1266: once published, chapters III to X are named too, each behind its padlock.
    future: published ? [] : ['III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].map((n) => 'Chapitre ' + n),
    named: published ? CHAPTERS.length - 1 : 1,
  });
  await capture('pixel-6-liste-chapitre-incomplet');
  await key('Escape', 27);
  assert.equal(await menuOpen(), false, 'Escape closes the chapter list');
  assert.equal(await evaluate("document.activeElement.id"), 'v2ChapterButton');
  assert.deepEqual(await head(), end, 'the list moved nothing');
  assert.equal(await progress(), unfinished);
  assert.deepEqual(await marker(), { value: null, writes: 0 });

  // Chapter I finished, Chapter II in the map (locked, Premium).
  await open({ width: 412, height: 915, variant: 'chapter-complete', extra: extra(false) });
  await until("!!document.querySelector('#chapterTransition:not([data-replay])')");
  await click('#chapterTransition .chapter-skip');
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    true,
    'the first celebration still settles on Skip',
  );
  await click('#chapterTransition .chapter-later');
  assert.deepEqual(await marker(), { value: '1', writes: 1 });
  await goToChapterEnd();
  assert.equal(await page(), realPage);
  const completed = await progress();
  await sleep(180);
  assert.equal(
    await evaluate(
      `(()=>{const arrow=document.querySelector(${JSON.stringify(next)});arrow.focus();return document.activeElement===arrow})()`,
    ),
    true,
  );
  await key('Enter', 13);
  // The next constellation is the first of Chapter II: header updated and announced.
  const crossed = await head();
  assert.deepEqual(
    { chapter: crossed.chapter, page: crossed.page, position: /^Constellation 1 \//.test(crossed.position) },
    { chapter: 'Chapitre II · Le Ciel imaginaire', page: firstImaginaryPage, position: true },
  );
  assert.deepEqual(
    await evaluate(`(()=>{const s=document.getElementById('v2Sky');return {
      crossed:s.querySelector('.v2-sky-head').dataset.crossed,live:document.getElementById('v2SkyLive').textContent,
      locked:s.dataset.locked,strip:!!s.querySelector('.v2-premium-banner'),notice:!document.getElementById('adventureNotice').hidden,
      focus:document.activeElement?.dataset.v2ConstellationStep}})()`),
    {
      crossed: 'chapter',
      live: 'Chapitre II · Le Ciel imaginaire · Les Abysses · Aventure 1 / ' + imaginaryPacks.length,
      locked: 'true',
      strip: true,
      notice: false,
      focus: '1',
    },
  );
  assert.equal(
    await evaluate("!!document.querySelector('#chapterTransition')"),
    false,
    'browsing never auto-replays',
  );
  await capture('pixel-6-frontiere-chapitre');
  await click(prev);
  assert.equal(await page(), realPage, 'symmetric: back to the last constellation of Chapter I');
  assert.equal((await head()).chapter, 'Chapitre I · Le Ciel réel');
  // The adventure arrows cross the chapters the same way, in both directions.
  await click('#v2Sky [data-v2-step="1"]');
  assert.deepEqual(
    { chapter: (await head()).chapter, page: await page(), notice: await evaluate("!document.getElementById('adventureNotice').hidden") },
    { chapter: 'Chapitre II · Le Ciel imaginaire', page: firstImaginaryPage, notice: false },
  );
  assert.equal(await evaluate('document.activeElement?.dataset.v2Step'), '1', 'focus stays on the arrow used');
  await click('#v2Sky [data-v2-step="-1"]');
  assert.equal(await page(), realPage);

  // The chapter list carries the replay of the finished chapter.
  const replay = '#v2ChapterMenu .v2-chapter-replay';
  const clickReplay = async () => {
    await openMenu();
    await click(replay);
  };
  await openMenu();
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(replay)}).closest('.v2-chapter-item').dataset.chapter`,
    ),
    CHAPTERS[0].id,
  );
  // Owner's mock-up (8 December 2026): one line per chapter, two columns — the chapter
  // and its progress, then « Revoir » on the same line, under its heading.
  const lines = await evaluate(`(()=>{const m=document.getElementById('v2ChapterMenu'),mid=e=>{const r=e.getBoundingClientRect();return r.top+r.height/2};
    const b=m.querySelector('.v2-chapter-replay'),go=b.closest('.v2-chapter-item').querySelector('.v2-chapter-go');
    const rows=[...m.querySelectorAll('.v2-chapter-item,.v2-future-chapter')].map(e=>e.getBoundingClientRect());
    return {sameLine:Math.abs(mid(b)-mid(go))<3,right:b.getBoundingClientRect().left>=go.getBoundingClientRect().right-1,
      label:b.textContent,name:b.getAttribute('aria-label'),columns:[...m.querySelectorAll('.v2-chapter-columns span')].map(e=>e.textContent),
      oneLineEach:rows.every((r,i)=>!i||r.top>=rows[i-1].bottom-1),count:rows.length,
      premiumLast:m.lastElementChild.classList.contains('v2-premium-banner')||!m.querySelector('.v2-premium-banner')}})()`);
  assert.deepEqual(
    lines,
    {
      sameLine: true,
      right: true,
      label: '✦ Revoir',
      name: 'Revoir la célébration · Chapitre I · Le Ciel réel',
      columns: ['Chapitre', 'Célébration'],
      oneLineEach: true,
      count: 10,
      premiumLast: true,
    },
    'chapter list: one line per chapter, the celebration in its own column',
  );
  await click(replay);
  assert.deepEqual(
    await evaluate(`(()=>{
    const dialog=document.querySelector('#chapterTransition');return {replay:dialog.dataset.replay,opening:dialog.dataset.opening,
      settled:dialog.classList.contains('is-settled'),skipFocused:document.activeElement.classList.contains('chapter-skip'),
      figures:+dialog.dataset.figures};
  })()`),
    { replay: 'true', opening: 'iau-umi', settled: false, skipFocused: true, figures: 88 },
  );
  await capture('pixel-6-relecture-chapitre');
  await key('Enter', 13);
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  assert.equal(await menuOpen(), false);
  assert.equal(await evaluate('document.activeElement.id'), 'v2ChapterButton');
  await clickReplay();
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    false,
  );
  await evaluate('history.back()');
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  assert.equal(await evaluate('window.__replaySounds'), 0, 'muted replay stays silent');

  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await clickReplay();
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    true,
  );
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  // #1303: this profile still lacks badges, so the replay also offers « Compléter mon
  // ciel »; Tab stays inside the two choices.
  await key('Tab', 9);
  assert.equal(await evaluate('document.activeElement.textContent'), 'Compléter mon ciel');
  await key('Tab', 9);
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  await key('Escape', 27);
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  await clickReplay();
  await click('#chapterTransition .chapter-later');
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  await send('Emulation.setEmulatedMedia', { features: [] });
  // #1240: the Premium strip and the eight chapters still to come, now in the chapter list.
  await openMenu();
  assert.deepEqual(
    await evaluate(
      `[...v2ChapterMenu.querySelectorAll('.v2-future-chapter strong')].map(e=>e.textContent)`,
    ),
    // #1266: once chapters III to X are published, each is named in the list behind its
    // padlock: Chapter III opens after Chapter II, IV to X wait for the chapter before them.
    published ? [] : ['III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].map((n) => 'Chapitre ' + n),
  );
  assert.equal(
    await evaluate(
      published
        ? `[...v2ChapterMenu.querySelectorAll('.v2-chapter-item[data-state=closed]')].map(r=>r.textContent).join('|')`
        : `v2ChapterMenu.querySelectorAll('.v2-future-chapter')[0].textContent`,
    ).then((text) =>
      published
        ? text.includes(CHAPTERS[2].title ?? '') && text.includes('Chapitre X') && text.includes('S’ouvre après le chapitre IX')
        : text.includes('Bientôt'),
    ),
    true,
    published ? 'every closed chapter is named and waits for the one before it' : 'names stay a mystery',
  );
  assert.equal(
    await evaluate(
      "v2ChapterMenu.querySelector('.v2-premium-banner')?.textContent.includes('Découvrir Premium')",
    ),
    true,
  );
  await capture('pixel-6-liste-chapitres');
  await click('#v2ChapterMenu .v2-premium-banner');
  assert.equal(
    await evaluate(
      "!!document.querySelector('#adventureNotice:not([hidden]) [data-premium-offer]')",
    ),
    true,
    'the strip opens the Premium shop',
  );
  assert.match(
    await evaluate(
      "document.querySelector('#adventureNotice [data-offer-access]')?.textContent??''",
    ),
    /^Tu as accès à \d{1,2} % du jeu\. Découvre sans limite les \d{1,2} % restants !$/,
  );
  await click('#adventureNoticeClose');
  // Direct access: choosing Chapter II shows its first adventure in place, locked, under
  // its strip.
  await openMenu();
  await click(`#v2ChapterMenu [data-v2-chapter="${CHAPTERS[1].id}"]`);
  assert.equal(await menuOpen(), false);
  assert.equal((await head()).adventure, imaginaryPacks[0]);
  assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-premium-banner')"), true);
  assert.equal(await page(), firstImaginaryPage);
  assert.equal(await evaluate('v2Sky.dataset.locked'), 'true');
  assert.equal(
    await evaluate(
      "!v2Sky.querySelector('.v2-card')&&!!v2Sky.querySelector('.v2-compact-rail')&&!!v2Sky.querySelector('.v2-compact-panel[data-locked]')&&v2Sky.querySelectorAll('.v2-quest-row').length>0&&!v2Sky.querySelector('.v2-quest-row[data-state=ready]')",
    ),
    true,
    'the same carousel and constellation sheet as an open adventure, every quest padlocked',
  );
  await capture('pixel-6-aventure-verrouillee');
  await slide('.v2-sky-summary', -1);
  assert.equal(await page(), realPage, 'back across the chapter by the same gesture');
  assert.equal(await progress(), completed);
  assert.deepEqual(
    await marker(),
    { value: '1', writes: 1 },
    'only the first announcement wrote its marker',
  );

  for (const [variant, locale, title, action] of [
    ['chapter-premium', 'en', 'Chapter II · The Imaginary Sky', 'Replay the celebration'],
    ['chapter-started', 'es', 'Capítulo II · El Cielo imaginario', 'Volver a ver la celebración'],
  ]) {
    await open({ width: 390, height: 660, variant, locale, extra: extra() });
    assert.equal(await evaluate("!!document.querySelector('#chapterTransition')"), false);
    await goToChapterEnd();
    const before = await progress();
    const filter = '#v2Sky .v2-sky-filter';
    const filtered = () =>
      evaluate(`document.querySelector(${JSON.stringify(filter)})?.getAttribute('aria-pressed')`);
    await click(filter);
    assert.equal(await filtered(), 'true');
    // The filter may hide mastered constellations: the next visible one is in Chapter II.
    for (let steps = 0; steps < 12 && (await head()).chapter !== title; steps++) await click(next);
    assert.equal((await head()).chapter, title, 'the acquired chapter follows directly');
    assert.equal(await filtered(), 'true');
    assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
    if (variant === 'chapter-started') {
      const completed = canonicalQuestList()[realSkyQuestList().length];
      const row = `#v2Sky .v2-quest-row[data-quest-id="${completed.id}"]`;
      assert.equal(
        await evaluate(`document.querySelector(${JSON.stringify(row)})?.dataset.state`),
        'solved',
      );
    }
    await slide('.v2-sky-summary', -1);
    assert.notEqual((await head()).chapter, title);
    assert.equal(await filtered(), 'true');
    await openMenu();
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(replay)}).getAttribute('aria-label').split(' · ')[0]`), action);
    await click(replay);
    await click('#chapterTransition .chapter-skip');
    await until('!history.state?.lumenChapterReplay');
    assert.equal(await menuOpen(), false);
    await slide('.v2-sky-summary', 1);
    assert.equal((await head()).chapter, title);
    assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
    assert.equal(await progress(), before);
    assert.deepEqual(await marker(), { value: '1', writes: 0 });
  }
  // Computer: the same single screen (#1255, 8 December); the carousel crosses the chapter
  // the same way, without a page or a second screen between.
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await open({ width: 1440, height: 900, variant: 'chapter-premium', extra: extra() });
  await goAdventure(lastReal);
  const adventure = () => evaluate("document.querySelector('#v2Sky .v2-sky-adventure').textContent");
  assert.equal((await head()).mode, 'compact');
  assert.equal(await evaluate("document.querySelector('#v2Sky .v2-compact-slides').dataset.slides"), '5');
  for (let i = 0; i < 20 && (await adventure()) !== 'Les Abysses'; i++) await click(next);
  assert.equal(await adventure(), 'Les Abysses');
  assert.equal(await evaluate("document.querySelectorAll('#v2Sky .v2-card,#v2Sky .v2-detail-back').length"), 0);
  await click(prev);
  assert.notEqual(await adventure(), 'Les Abysses');
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-chapter-page')"), false);
  return {
    chapterNavigation: true,
    replay: true,
    incomplete: true,
    freeOffer: true,
    premium: true,
    chapterAlreadyStarted: true,
    keyboard: true,
    systemBack: true,
    localized: ['fr', 'en', 'es'],
  };
}
