import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAPTERS, chapterSeenKey } from '../src/campaign/chapters.js';
import { OWNER } from './v2-browser-fixture.mjs';
import { canonicalQuestList, realSkyQuestList } from '../src/campaign/canonical-quests.js';
import { skyDriver } from './v2-sky-driver.mjs';

// #1315 (navigation, 12/12 — supersedes the #1255 chapter selector and adventure arrows):
// « Chapitres et aventures » lists every chapter on one line each; a line unfolds the
// adventure cards of its chapter, one chapter at a time. It carries the celebration
// replay of a finished chapter and the Premium strip. Mon ciel shows one adventure, named
// on the single line that leads back to the list; its arrows and swipes end with it.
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
  const nav = skyDriver({ evaluate, sleep });
  const next = '#v2Sky [data-v2-constellation-step="1"]';
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const head = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky'),back=s.querySelector('.v2-sky-back');return {
      view:s.dataset.view,chapter:back?.querySelector('.v2-sky-back-chapter')?.textContent??null,
      adventure:back?.dataset.adventure??null,name:back?.querySelector('.v2-sky-back-adventure')?.textContent??null,
      position:s.querySelector('.v2-compact-carousel h3')?.textContent??null,mode:s.dataset.mode}})()`);
  const list = () =>
    evaluate(`(()=>{const s=document.getElementById('v2Sky'),rows=[...s.querySelectorAll('.v2-chapter-row[data-chapter]')];return {
      view:s.dataset.view,rows:rows.length,open:rows.filter(r=>r.dataset.open==='true').map(r=>r.dataset.chapter).join(),
      states:rows.map(r=>r.dataset.state),current:s.querySelector('.v2-adventure-card[data-current=true]')?.dataset.adventure??null,
      cards:s.querySelectorAll('.v2-adventure-card').length}})()`);
  const line = (chapter) => `#v2Sky .v2-chapter-row[data-chapter="${chapter}"] .v2-chapter-line`;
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
  // An adventure is chosen on its card, across chapters.
  const goAdventure = async (id) => {
    assert.equal(await nav.openAdventure(id, 100), true, 'Could not reach adventure ' + id);
    assert.equal((await head()).adventure, id);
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
  const replay = '#v2Sky .v2-chapter-replay';
  const replayClosed = "!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay";

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  // Chapter I unfinished: the adventure ends with its last constellation, and the list
  // says how Chapter II opens.
  await open({ width: 412, height: 915, variant: 'frontier', extra: extra(false) });
  await goToChapterEnd();
  const unfinished = await progress();
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(next)}).disabled`), true);
  const end = await head();
  assert.deepEqual([end.chapter, end.adventure], ['Chapitre I', lastReal]);
  await slide('.v2-sky-back', 1);
  await slide('.v2-compact-rail', 1);
  assert.deepEqual(await head(), end, 'no wrap and no chapter page at the end of the adventure');
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-chapter-page')"), false);
  await click('#v2Sky .v2-sky-back');
  let listed = await list();
  assert.deepEqual(
    { view: listed.view, rows: listed.rows, open: listed.open, current: listed.current, cards: listed.cards },
    { view: 'chapters', rows: CHAPTERS.length, open: CHAPTERS[0].id, current: lastReal, cards: realPacks.length },
    'the list opens on the chapter of the adventure left, its card marked',
  );
  // #1266: chapters II to X are named, each behind its padlock.
  assert.deepEqual(listed.states.slice(1), Array(CHAPTERS.length - 1).fill('locked'));
  assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(replay)})`), false, 'no replay of an unfinished chapter');
  // Ten sober lines: number, name, state and the whole share of solved quests, no drawing.
  const rows = await evaluate(`[...v2Sky.querySelectorAll('.v2-chapter-row[data-chapter]')].map(r=>({numeral:r.querySelector('.v2-chapter-numeral').textContent,
    title:r.querySelector('.v2-chapter-title').textContent,state:r.querySelector('.v2-chapter-state').textContent,percent:r.querySelector('.v2-chapter-percent').textContent,
    drawing:r.querySelectorAll('.v2-chapter-line svg.v2-card-figure').length,button:r.querySelector('.v2-chapter-line').tagName}))`);
  assert.deepEqual(
    rows.map((row) => row.numeral),
    ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].slice(0, CHAPTERS.length),
  );
  assert.deepEqual([rows[0].title, rows[1].title, rows[1].state], ['Le Ciel réel', 'Le Ciel imaginaire', 'Verrouillé']);
  assert(rows.every((row) => /^\d{1,3}\s%$/.test(row.percent) && row.drawing === 0 && row.button === 'BUTTON'), JSON.stringify(rows));
  assert(rows.slice(1).every((row) => /^0\s%$/.test(row.percent)), 'a closed chapter has nothing solved');
  assert.notEqual(rows[0].percent.replace(/\s/, ' '), '100 %', 'never 100 % before the last quest of the chapter');
  // A closed chapter says how it opens, in place; it folds the chapter that was open.
  await click(line(CHAPTERS[1].id));
  assert.deepEqual(
    await evaluate(`({open:[...v2Sky.querySelectorAll('.v2-chapter-row[data-open=true]')].map(r=>r.dataset.chapter).join(),
      copy:v2Sky.querySelector('.v2-chapter-row[data-chapter="${CHAPTERS[1].id}"] .v2-chapter-reason')?.textContent??null,
      cards:v2Sky.querySelectorAll('.v2-adventure-card').length,expanded:document.querySelector(${JSON.stringify(line(CHAPTERS[1].id))}).getAttribute('aria-expanded')})`),
    {
      open: CHAPTERS[1].id,
      copy: 'S’ouvre quand toutes les quêtes du chapitre précédent sont terminées.',
      cards: 0,
      expanded: 'true',
    },
  );
  await click(line(CHAPTERS.at(-1).id));
  assert.match(
    await evaluate(`v2Sky.querySelector('.v2-chapter-row[data-chapter="${CHAPTERS.at(-1).id}"] .v2-chapter-reason').textContent`),
    /chapitre/i,
    'every closed chapter waits for the one before it',
  );
  await capture('pixel-6-liste-chapitre-incomplet');
  // Keyboard: Enter on a line unfolds its chapter, Enter again folds it; focus stays.
  await evaluate(`document.querySelector(${JSON.stringify(line(CHAPTERS[0].id))}).focus()`);
  await key('Enter', 13);
  assert.deepEqual(
    await evaluate(`({open:v2Sky.querySelector('.v2-chapter-row[data-open=true]')?.dataset.chapter??null,focus:document.activeElement.matches(${JSON.stringify(line(CHAPTERS[0].id))})})`),
    { open: CHAPTERS[0].id, focus: true },
  );
  await key('Enter', 13);
  assert.deepEqual(
    await evaluate(`({open:v2Sky.querySelector('.v2-chapter-row[data-open=true]')?.dataset.chapter??null,focus:document.activeElement.matches(${JSON.stringify(line(CHAPTERS[0].id))}),hint:!!v2Sky.querySelector('.v2-chapters-hint')})`),
    { open: null, focus: true, hint: true },
    'every chapter folded: a line says what to touch',
  );
  await goAdventure(lastReal);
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
  const completed = await progress();
  // The arrows end with the adventure: Chapter II is never entered from the carousel.
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(next)}).disabled`), true);
  const chapterEnd = await head();
  await slide('.v2-compact-rail', 1);
  assert.deepEqual(await head(), chapterEnd);
  assert.equal(
    await evaluate("!!document.querySelector('#chapterTransition')"),
    false,
    'browsing never auto-replays',
  );
  // The list carries the replay of the finished chapter, in its unfolded group.
  await nav.showChapters(100);
  listed = await list();
  assert.deepEqual([listed.open, listed.current, listed.states[0]], [CHAPTERS[0].id, lastReal, 'complete']);
  assert.match(await evaluate(`v2Sky.querySelector('.v2-chapter-row[data-chapter="${CHAPTERS[0].id}"] .v2-chapter-percent').textContent`), /^100\s%$/);
  assert.deepEqual(
    await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(replay)});return {chapter:b.closest('.v2-chapter-row').dataset.chapter,label:b.textContent,name:b.getAttribute('aria-label'),
      count:v2Sky.querySelectorAll('.v2-chapter-replay').length,premiumLast:v2Sky.lastElementChild.classList.contains('v2-premium-banner')||!v2Sky.querySelector('.v2-premium-banner')}})()`),
    {
      chapter: CHAPTERS[0].id,
      label: '✦ Revoir la célébration',
      name: 'Revoir la célébration · Chapitre I · Le Ciel réel',
      count: 1,
      premiumLast: true,
    },
  );
  await capture('pixel-6-liste-chapitres');
  const clickReplay = async () => {
    if ((await head()).view !== 'chapters') await nav.showChapters(100);
    await click(replay);
  };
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
  await until(replayClosed);
  assert.deepEqual(
    await evaluate(`({view:v2Sky.dataset.view,open:v2Sky.querySelector('.v2-chapter-row[data-open=true]')?.dataset.chapter??null,focus:document.activeElement.className})`),
    { view: 'chapters', open: CHAPTERS[0].id, focus: 'v2-chapter-replay' },
    'the replay closes back on its button, the list as it was',
  );
  await clickReplay();
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    false,
  );
  await evaluate('history.back()');
  await until(replayClosed);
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
  // #1303 · #1319: this profile still lacks badges, so the replay also offers « Maîtriser
  // mon ciel »; Tab stays inside the two choices.
  await key('Tab', 9);
  assert.equal(await evaluate('document.activeElement.textContent'), 'Maîtriser mon ciel');
  await key('Tab', 9);
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  await key('Escape', 27);
  await until(replayClosed);
  await clickReplay();
  await click('#chapterTransition .chapter-later');
  await until(replayClosed);
  await send('Emulation.setEmulatedMedia', { features: [] });
  // #1240: the Premium strip, now under the list of chapters.
  if ((await head()).view !== 'chapters') await nav.showChapters(100);
  assert.equal(
    await evaluate("v2Sky.querySelector('.v2-premium-banner')?.textContent.includes('Découvrir Premium')"),
    true,
  );
  await click('#v2Sky .v2-premium-banner');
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
  // Direct access: the cards of Chapter II show under its line, each behind its padlock;
  // the first one opens in place, locked, under its strip — never a quest, never the shop.
  await click(line(CHAPTERS[1].id));
  assert.deepEqual(
    await evaluate(`(()=>{const cards=[...v2Sky.querySelectorAll('.v2-adventure-card')];return {open:[...v2Sky.querySelectorAll('.v2-chapter-row[data-open=true]')].map(r=>r.dataset.chapter).join(),
      ids:cards.map(c=>c.dataset.adventure).join(),locked:cards.every(c=>c.dataset.state==='locked'&&c.querySelector('.v2-adventure-lock')),
      veiled:cards.every(c=>c.querySelector('svg.is-veiled')&&!c.querySelector('.v2-adventure-art :is(line,path)')),ranks:v2Sky.querySelectorAll('.v2-chapter-row[data-open=true] .v2-adventure-ranking').length}})()`),
    { open: CHAPTERS[1].id, ids: imaginaryPacks.join(), locked: true, veiled: true, ranks: 0 },
    'one chapter open at a time; a locked card shows no drawing ahead of its time and no rank',
  );
  await click(`#v2Sky .v2-adventure-card[data-adventure="${imaginaryPacks[0]}"] .v2-adventure-open`);
  const abysses = await head();
  assert.deepEqual([abysses.view, abysses.chapter, abysses.adventure], ['sky', 'Chapitre II', imaginaryPacks[0]]);
  assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
  assert.equal(await evaluate("document.getElementById('skyReveal').hidden"), true, 'no quest is launched');
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-premium-banner')"), true);
  assert.equal(await evaluate('v2Sky.dataset.locked'), 'true');
  assert.equal(
    await evaluate(
      "!v2Sky.querySelector('.v2-card')&&!!v2Sky.querySelector('.v2-compact-rail')&&!!v2Sky.querySelector('.v2-compact-panel[data-locked]')&&v2Sky.querySelectorAll('.v2-quest-row').length>0&&!v2Sky.querySelector('.v2-quest-row[data-state=ready]')",
    ),
    true,
    'the same carousel and constellation sheet as an open adventure, every quest padlocked',
  );
  await capture('pixel-6-aventure-verrouillee');
  // Back: the chapter left is unfolded again, its card says « Aventure actuelle ».
  await click('#v2Sky .v2-sky-back');
  listed = await list();
  assert.deepEqual([listed.open, listed.current], [CHAPTERS[1].id, imaginaryPacks[0]]);
  assert.equal(
    await evaluate("v2Sky.querySelector('.v2-adventure-card[data-current=true] .v2-adventure-state').textContent"),
    'Aventure actuelle',
  );
  await goAdventure(lastReal);
  assert.equal(await progress(), completed);
  assert.deepEqual(
    await marker(),
    { value: '1', writes: 1 },
    'only the first announcement wrote its marker',
  );

  for (const [variant, locale, chapter, action] of [
    ['chapter-premium', 'en', 'Chapter II', 'Replay the celebration'],
    ['chapter-started', 'es', 'Capítulo II', 'Volver a ver la celebración'],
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
    // The acquired chapter is open: its first adventure is the next card, the filter kept.
    assert.equal(await nav.stepAdventure(1, 120), true);
    assert.deepEqual(
      [(await head()).chapter, (await head()).adventure],
      [chapter, imaginaryPacks[0]],
      'the acquired chapter follows directly',
    );
    assert.equal(await filtered(), 'true');
    assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
    assert.equal(await evaluate('v2Sky.dataset.locked'), 'false');
    if (variant === 'chapter-started') {
      const completed = canonicalQuestList()[realSkyQuestList().length];
      const row = `#v2Sky .v2-quest-row[data-quest-id="${completed.id}"]`;
      assert.equal(
        await evaluate(`document.querySelector(${JSON.stringify(row)})?.dataset.state`),
        'solved',
      );
    }
    assert.equal(await nav.stepAdventure(-1, 120), true);
    assert.notEqual((await head()).chapter, chapter);
    assert.equal(await filtered(), 'true');
    await nav.showChapters(100);
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(replay)}).getAttribute('aria-label').split(' · ')[0]`), action);
    await click(replay);
    await click('#chapterTransition .chapter-skip');
    await until('!history.state?.lumenChapterReplay');
    assert.equal((await head()).view, 'chapters');
    await goAdventure(imaginaryPacks[0]);
    assert.equal((await head()).chapter, chapter);
    assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
    assert.equal(await progress(), before);
    assert.deepEqual(await marker(), { value: '1', writes: 0 });
  }
  // Computer: the same single screen and the same list of chapters.
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await open({ width: 1440, height: 900, variant: 'chapter-premium', extra: extra() });
  await goAdventure(lastReal);
  assert.equal((await head()).mode, 'compact');
  assert.equal(await evaluate("document.querySelector('#v2Sky .v2-compact-slides').dataset.slides"), '1');
  assert.equal(await nav.stepAdventure(1, 120), true);
  assert.equal((await head()).name, 'Les Abysses');
  assert.equal(await evaluate("document.querySelectorAll('#v2Sky .v2-card,#v2Sky .v2-detail-back').length"), 0);
  assert.equal(await nav.stepAdventure(-1, 120), true);
  assert.notEqual((await head()).name, 'Les Abysses');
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
