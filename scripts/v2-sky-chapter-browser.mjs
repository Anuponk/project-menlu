import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAPTERS, chapterSeenKey } from '../src/campaign/chapters.js';
import { OWNER } from './v2-browser-fixture.mjs';
import { canonicalQuestList, realSkyQuestList } from '../src/campaign/canonical-quests.js';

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
  const prev = '#v2Sky [data-v2-step="-1"]';
  const next = '#v2Sky [data-v2-step="1"]';
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const mode = () => evaluate("document.getElementById('v2Sky').dataset.mode");
  const page = () => evaluate("document.querySelector('#v2Sky .v2-sky-page')?.textContent");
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
  async function goToNinth() {
    // All Chapter I adventures in these fixtures have been earned or started.
    for (let steps = 0; steps < 10; steps++) {
      const current = await page();
      if (/\b9 \/ (9|19)$/.test(current ?? '')) return;
      await click((await mode()) === 'chapter' || /\b1\d \/ 19$/.test(current) ? prev : next);
    }
    throw Error('Could not reach adventure 9 through Mon ciel');
  }
  async function capture(name) {
    if (!process.env.LUMEN_SKY_CAPTURE_DIR) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(
      process.env.LUMEN_SKY_CAPTURE_DIR + '/' + name + '.png',
      Buffer.from(data, 'base64'),
    );
  }

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await open({ width: 412, height: 915, variant: 'frontier', extra: extra(false) });
  await goToNinth();
  assert.match(await page(), /9 \/ 9$/);
  const unfinished = await progress();
  await slide('.v2-sky-summary', 1);
  assert.equal(await mode(), 'chapter');
  assert.match(
    await evaluate("v2Sky.querySelector('.v2-chapter-copy').textContent"),
    /Termine toutes les quêtes/,
  );
  assert.doesNotMatch(await evaluate('v2Sky.textContent'), /Chapitre I terminé/);
  assert.equal(
    await evaluate("!!v2Sky.querySelector('.v2-chapter-replay,.v2-chapter-explore')"),
    false,
  );
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(next)}).disabled`), true);
  await slide('.v2-chapter-card', 1);
  assert.equal(await mode(), 'chapter');
  await capture('pixel-6-chapitre-incomplet');
  await slide('.v2-chapter-card', -1);
  assert.match(await page(), /9 \/ 9$/);
  assert.equal(await progress(), unfinished);
  assert.deepEqual(await marker(), { value: null, writes: 0 });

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
  await goToNinth();
  assert.match(await page(), /9 \/ 19$/);
  const completed = await progress();
  await sleep(180);
  assert.equal(
    await evaluate(
      `(()=>{const arrow=document.querySelector(${JSON.stringify(next)});arrow.focus();return document.activeElement===arrow})()`,
    ),
    true,
  );
  await key('Enter', 13);
  assert.equal(await mode(), 'chapter');
  await until("document.activeElement?.id==='v2SkyChapterTitle'");
  assert.match(await evaluate('v2Sky.textContent'), /Chapitre I terminé · Le Ciel réel/);
  assert.equal(
    await evaluate("v2Sky.querySelector('.v2-chapter-title').textContent"),
    'Chapitre II · Le Ciel imaginaire',
  );
  assert.equal(
    await evaluate("!!document.querySelector('#chapterTransition')"),
    false,
    'browsing never auto-replays',
  );
  await capture('pixel-6-chapitre-termine');

  const replay = '#v2Sky .v2-chapter-replay';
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
  assert.equal(await mode(), 'chapter');
  assert.equal(await evaluate("document.activeElement.matches('.v2-chapter-replay')"), true);
  await click(replay);
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    false,
  );
  await evaluate('history.back()');
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  assert.equal(await mode(), 'chapter');
  assert.equal(await evaluate('window.__replaySounds'), 0, 'muted replay stays silent');

  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await click(replay);
  assert.equal(
    await evaluate("document.querySelector('#chapterTransition').classList.contains('is-settled')"),
    true,
  );
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  await key('Tab', 9);
  assert.equal(await evaluate('document.activeElement.textContent'), 'Fermer');
  await key('Escape', 27);
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  await click(replay);
  await click('#chapterTransition .chapter-later');
  await until("!document.querySelector('#chapterTransition')&&!history.state?.lumenChapterReplay");
  assert.equal(await mode(), 'chapter');
  await send('Emulation.setEmulatedMedia', { features: [] });
  // #1240: under the chapter, the Premium strip and the eight chapters still to come.
  assert.deepEqual(
    await evaluate(
      `[...v2Sky.querySelectorAll('.v2-future-chapter strong')].map(e=>e.textContent)`,
    ),
    ['III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].map((n) => 'Chapitre ' + n),
  );
  assert.equal(
    await evaluate(
      `v2Sky.querySelectorAll('.v2-future-chapter')[0].textContent.includes('Bientôt')`,
    ),
    true,
    'names stay a mystery',
  );
  assert.equal(
    await evaluate(
      "v2Sky.querySelector('.v2-premium-banner')?.textContent.includes('Découvrir Premium')",
    ),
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
  assert.equal(await mode(), 'chapter');
  await capture('pixel-6-chapitres-a-venir');
  await click('.v2-chapter-explore');
  // #1240: the first Chapter II adventure opens in place, locked, under its strip.
  assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
  assert.equal(await evaluate("!!document.querySelector('#v2Sky .v2-premium-banner')"), true);
  assert.match(await page(), /10 \/ 19$/);
  assert.equal(await evaluate('v2Sky.dataset.locked'), 'true');
  assert.equal(
    await evaluate(
      "v2Sky.querySelectorAll('.v2-card').length>0&&!v2Sky.querySelector('.v2-compact-carousel')",
    ),
    true,
    'every constellation on rows, no carousel',
  );
  await capture('pixel-6-aventure-verrouillee');
  await slide('.v2-sky-summary', -1);
  assert.equal(await mode(), 'chapter', 'back to the transition by the same gesture');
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
    await goToNinth();
    const before = await progress();
    const filter = '#v2Sky .v2-sky-filter';
    const filtered = () =>
      evaluate(`document.querySelector(${JSON.stringify(filter)})?.getAttribute('aria-pressed')`);
    await click(filter);
    assert.equal(await filtered(), 'true');
    await click(next);
    await click('.v2-chapter-explore');
    assert.match(
      await page(),
      /10 \/ 19$/,
      'the acquired adventure opens without another celebration',
    );
    assert.equal(await filtered(), 'true');
    if (variant === 'chapter-started') {
      const completed = canonicalQuestList()[realSkyQuestList().length];
      const row = `#v2Sky .v2-quest-row[data-quest-id="${completed.id}"]`;
      assert.equal(
        await evaluate(`document.querySelector(${JSON.stringify(row)})?.dataset.state`),
        'solved',
      );
    }
    await slide('.v2-sky-summary', -1);
    assert.equal(await mode(), 'chapter');
    assert.equal(await evaluate("v2Sky.querySelector('.v2-chapter-title').textContent"), title);
    assert.equal(await evaluate("v2Sky.querySelector('.v2-chapter-replay').textContent"), action);
    await click(replay);
    await click('#chapterTransition .chapter-skip');
    await until('!history.state?.lumenChapterReplay');
    await slide('.v2-chapter-card', -1);
    assert.match(await page(), /9 \/ 19$/);
    assert.equal(await filtered(), 'true');
    await slide('.v2-sky-summary', 1);
    assert.equal(await mode(), 'chapter');
    if (locale === 'en') await slide('.v2-chapter-card', 1);
    else await click('.v2-chapter-explore');
    assert.match(await page(), /10 \/ 19$/);
    assert.equal(await evaluate("document.getElementById('adventureNotice').hidden"), true);
    assert.equal(await progress(), before);
    assert.deepEqual(await marker(), { value: '1', writes: 0 });
  }
  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await open({ width: 1440, height: 900, variant: 'chapter-premium', extra: extra() });
  await goToNinth();
  await click(next);
  await click(next);
  assert.match(await page(), /10 \/ 19$/);
  await click(prev);
  assert.equal(await mode(), 'chapter');
  await click(prev);
  assert.match(await page(), /9 \/ 19$/);
  await click(next);
  assert.equal(await mode(), 'chapter');
  await click(next);
  assert.match(await page(), /10 \/ 19$/);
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
