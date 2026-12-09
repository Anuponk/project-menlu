// Drawings of chapters III to X on the screens (#1266): one chapter fetched at a time,
// revealed in ten steps, and nothing a player has not earned in the markup. The second
// half runs this file again under the preview loader, with Chapter III as published.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createExpansionFigureStore } from '../src/campaign/expansion-figure-store.js';
import { decodeExpansionFigure } from '../src/campaign/expansion-figures.js';

const chapterFile = (chapter) =>
  JSON.parse(
    fs.readFileSync(
      new URL(
        '../content/catalogue/expansion/chapter-' +
          String(chapter).padStart(2, '0') +
          '-figures.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
const CONSTELLATION = 'expansion-c03-p01-k01';

if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  test('a chapter that is not published is never fetched', async () => {
    const asked = [];
    const store = createExpansionFigureStore({
      chapters: [3],
      load: async (chapter) => (asked.push(chapter), chapterFile(chapter)),
    });
    assert.equal(store.chapterOf('expansion-c04-p01-k01'), null);
    assert.equal(store.figure('expansion-c04-p01-k01'), null);
    assert.equal(await store.ensure(4), false);
    assert.equal(store.figure('real-01'), null);
    assert.equal(store.figure(null), null);
    assert.deepEqual(asked, []);
  });

  test('a published chapter is fetched once, on the first drawing asked, and announced', async () => {
    const asked = [];
    const heard = [];
    const store = createExpansionFigureStore({
      chapters: [3, 4],
      load: async (chapter) => (asked.push(chapter), chapterFile(chapter)),
    });
    const stop = store.subscribe((chapter) => heard.push(chapter));
    assert.equal(store.figure(CONSTELLATION), null);
    assert.equal(store.figure('expansion-c03-p02-k05'), null);
    assert.equal(store.loaded(3), false);
    assert.equal(await store.ensure(3), true);
    assert.deepEqual(asked, [3]);
    assert.deepEqual(heard, [3]);
    assert.equal(store.loaded(3), true);
    assert.equal(store.loaded(4), false);
    const source = chapterFile(3).figures.find((entry) => entry.id === CONSTELLATION);
    assert.deepEqual(store.figure(CONSTELLATION), decodeExpansionFigure(source));
    assert.equal(store.figure('expansion-c03-p11-k01'), null);
    assert.equal(await store.ensure(3), true);
    assert.deepEqual(asked, [3]);
    stop();
    await store.ensure(4);
    assert.deepEqual(heard, [3]);
  });

  test('a failed fetch is not remembered: the next request tries again', async () => {
    let online = false;
    let calls = 0;
    const heard = [];
    const store = createExpansionFigureStore({
      chapters: [3],
      load: async (chapter) => {
        calls++;
        if (!online) throw Error('offline');
        return chapterFile(chapter);
      },
    });
    store.subscribe((chapter) => heard.push(chapter));
    assert.equal(await store.ensure(3), false);
    assert.equal(store.figure(CONSTELLATION), null);
    assert.equal(await store.ensure(3), false);
    assert.deepEqual(heard, []);
    online = true;
    assert.equal(await store.ensure(3), true);
    assert.ok(calls >= 3);
    assert.ok(store.figure(CONSTELLATION));
    // A malformed file is a failure too, never a half-loaded chapter.
    const broken = createExpansionFigureStore({ chapters: [3], load: async () => ({}) });
    assert.equal(await broken.ensure(3), false);
    assert.equal(broken.loaded(3), false);
  });

  test('the screens draw the drawings of chapters III to X only once the switch is open', async () => {
    const { astronomicalIllumination, astronomicalPrimarySvg, expansionDrawing } = await import(
      '../src/ui/astronomical-reference-svg.js'
    );
    const { expansionFigures } = await import('../src/campaign/expansion-figure-store.js');
    const open =
      JSON.parse(
        fs.readFileSync(
          new URL('../content/catalogue/expansion-publication.json', import.meta.url),
          'utf8',
        ),
      ).chapters.length > 0;
    if (open) {
      // Open: the eight chapters are known, and a drawing waits for its chapter file.
      assert.equal(expansionFigures.chapterOf(CONSTELLATION), 3);
      assert.equal(expansionFigures.chapterOf('expansion-c10-p10-k10'), 10);
      assert.equal(astronomicalPrimarySvg({ id: CONSTELLATION }, 10, 10), '');
      assert.equal(await expansionFigures.ensure(3), true);
      assert.notEqual(astronomicalPrimarySvg({ id: CONSTELLATION }, 10, 10), '');
    } else {
      assert.equal(expansionFigures.chapterOf(CONSTELLATION), null);
      assert.equal(await expansionFigures.ensure(3), false);
      assert.equal(expansionDrawing(CONSTELLATION, 10, 10), null);
      assert.equal(astronomicalIllumination({ id: CONSTELLATION }, 10, 10), null);
      assert.equal(astronomicalPrimarySvg({ id: CONSTELLATION }, 10, 10), '');
    }
    // The real sky is drawn as before.
    assert.match(astronomicalPrimarySvg({ id: 'real-01' }, 3, 7), /^<line class="sky-line /);
  });

  test('the drawings on the screens with Chapter III published', () => {
    const run = spawnSync(
      process.execPath,
      ['--import', './scripts/expansion-published-loader.mjs', fileURLToPath(import.meta.url)],
      {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, LUMEN_EXPANSION_PREVIEW: '3', NODE_TEST_CONTEXT: '' },
        encoding: 'utf8',
      },
    );
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });
} else {
  const {
    EXPANSION_FRAME,
    astronomicalIllumination,
    astronomicalPrimarySvg,
    expansionDrawing,
    questSecondaryStarsSvg,
  } = await import('../src/ui/astronomical-reference-svg.js');
  const { verifiedAstronomicalFigure } = await import('../src/ui/astronomical-catalogue.js');
  const { expansionFigures } = await import('../src/campaign/expansion-figure-store.js');
  const { projectFigure, visibleFigure } = await import('../src/campaign/expansion-figures.js');
  const entry = { id: CONSTELLATION };
  const circles = (svg) => [
    ...svg.matchAll(/<circle class="sky-star on[^"]*" cx="([^"]+)" cy="([^"]+)"/g),
  ];

  test('nothing is drawn before the chapter has arrived, then the screen is told', async () => {
    const heard = [];
    const stop = expansionFigures.subscribe((chapter) => heard.push(chapter));
    assert.equal(astronomicalPrimarySvg(entry, 5, 10), '');
    assert.equal(astronomicalIllumination(entry, 5, 10), null);
    assert.equal(await expansionFigures.ensure(3), true);
    stop();
    assert.deepEqual(heard, [3]);
    assert.notEqual(astronomicalPrimarySvg(entry, 5, 10), '');
  });

  test('each solved quest reveals its part of the drawing and nothing more', async () => {
    await expansionFigures.ensure(3);
    const full = expansionFigures.figure(CONSTELLATION);
    const whole = projectFigure(visibleFigure(full, 10), EXPANSION_FRAME).pts;
    assert.equal(astronomicalPrimarySvg(entry, 0, 10), '');
    let previous = 0;
    for (let step = 1; step <= 10; step++) {
      const svg = astronomicalPrimarySvg(entry, step, 10);
      const expected = full.stars.filter((star) => star.step <= step).length;
      const drawn = circles(svg);
      assert.equal(drawn.length, expected, 'step ' + step);
      assert.ok(expected > previous, 'step ' + step + ' adds stars');
      previous = expected;
      assert.equal(
        (svg.match(/<line /g) ?? []).length,
        full.segments.filter((segment) => segment.step <= step).length,
      );
      // The stars already shown stay where they were: one frame for the ten steps.
      full.stars.forEach((star, index) => {
        const at = 'cx="' + whole[index][0] + '" cy="' + whole[index][1] + '"';
        assert.equal(svg.includes(at), star.step <= step, 'step ' + step + ' star ' + index);
      });
      assert.match(
        svg,
        new RegExp('^<g class="sky-drawing" data-figure="expansion" data-step="' + step + '">'),
      );
      // Every part shown is lit: no dim placeholder for what is still to come.
      assert.doesNotMatch(svg, /class="sky-(line|star) "/);
      const data = astronomicalIllumination(entry, step, 10);
      assert.equal(data.figure.pts.length, expected);
      assert.equal(data.litIndices.size, expected);
      assert.deepEqual(data.figure.frame, [87.5, 0, 115, 115]);
      assert.equal(questSecondaryStarsSvg(entry, step, 10), '');
    }
    assert.equal(astronomicalIllumination(entry, 10, 10).figure.complete, true);
    assert.equal(expansionDrawing(CONSTELLATION, 99, 10).count, full.stars.length);
  });

  test('the part a victory has just revealed is the one that is animated', async () => {
    await expansionFigures.ensure(3);
    const full = expansionFigures.figure(CONSTELLATION);
    const settled = astronomicalPrimarySvg(entry, 4, 10);
    assert.doesNotMatch(settled, /new-star|new-line/);
    const fresh = astronomicalPrimarySvg(entry, 4, 10, 3);
    assert.equal(
      (fresh.match(/class="sky-star on new-star/g) ?? []).length,
      full.stars.filter((star) => star.step === 4).length,
    );
    assert.equal(
      (fresh.match(/class="sky-line on new-line"/g) ?? []).length,
      full.segments.filter((segment) => segment.step === 4).length,
    );
    // The first victory reveals the first part whole.
    const first = astronomicalPrimarySvg(entry, 1, 10, 0);
    assert.equal(
      (first.match(/class="sky-star on new-star/g) ?? []).length,
      full.stars.filter((star) => star.step === 1).length,
    );
  });

  test('the principal star is marked once it is visible, and the real sky is untouched', async () => {
    await expansionFigures.ensure(3);
    const full = expansionFigures.figure(CONSTELLATION);
    const step = full.stars[full.principal].step;
    if (step > 1) assert.doesNotMatch(astronomicalPrimarySvg(entry, step - 1, 10), /sky-principal/);
    const svg = astronomicalPrimarySvg(entry, step, 10);
    assert.equal((svg.match(/class="sky-principal/g) ?? []).length, 1);
    assert.equal((svg.match(/ principal"/g) ?? []).length, 1);
    // The earlier screens ask this function for a whole figure: it gives none here.
    assert.equal(verifiedAstronomicalFigure(entry), null);
    assert.match(astronomicalPrimarySvg({ id: 'real-01' }, 3, 7), /^<line class="sky-line /);
  });

  test('every drawing of the chapter can be shown at every step', async () => {
    await expansionFigures.ensure(3);
    for (const source of chapterFile(3).figures)
      for (let step = 1; step <= 10; step++) {
        const svg = astronomicalPrimarySvg({ id: source.id }, step, 10, step - 1);
        assert.ok(circles(svg).length > 0, source.id + ' step ' + step);
        assert.doesNotMatch(svg, /NaN|undefined/);
      }
  });
}
