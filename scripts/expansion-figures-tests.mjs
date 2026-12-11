// #1266: drawings of chapters III to X, revealed step by step. Pure functions, run
// over the 800 staged figures; nothing here is wired to the game yet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  REVEAL_STEPS,
  decodeExpansionFigure,
  expansionFigureIndex,
  projectFigure,
  revealStep,
  visibleFigure,
} from '../src/campaign/expansion-figures.js';
import { CATALOGUE_ROOT, EXPANSION_CHAPTERS } from './build-expansion-catalogue.mjs';

// The step is the unbroken run of solved quests from the first one.
assert.equal(revealStep([]), 0);
assert.equal(revealStep(null), 0);
assert.equal(revealStep([true, true, false, true]), 2);
assert.equal(revealStep([false, true, true]), 0);
assert.equal(revealStep(Array(10).fill(true)), 10);
assert.equal(revealStep(Array(14).fill(true)), 10);

let figures = 0;
for (const chapter of EXPANSION_CHAPTERS) {
  const file = JSON.parse(
      fs.readFileSync(
        path.join(CATALOGUE_ROOT, `chapter-${String(chapter).padStart(2, '0')}-figures.json`),
        'utf8',
      ),
    ),
    index = expansionFigureIndex(file);
  assert.equal(index.size, 100);
  for (const figure of index.values()) {
    figures++;
    // Nothing before the first victory: no star, no line, no principal.
    const hidden = visibleFigure(figure, 0);
    assert.deepEqual([hidden.stars, hidden.segments, hidden.principal], [[], [], null]);
    let previous = hidden;
    for (let step = 1; step <= REVEAL_STEPS; step++) {
      const shown = visibleFigure(figure, step);
      // Each victory adds something and takes nothing back.
      assert.ok(
        shown.stars.length + shown.segments.length >
          previous.stars.length + previous.segments.length,
        `${figure.id}: step ${step} shows nothing new`,
      );
      assert.deepEqual(
        shown.stars.filter((s) => !s.added).map((s) => s.index),
        previous.stars.map((s) => s.index),
        `${figure.id}: step ${step} removed or reordered a star`,
      );
      assert.ok(shown.stars.some((s) => s.added) || shown.segments.some((s) => s.added));
      // A line always joins two visible stars, and nothing hidden is returned.
      for (const segment of shown.segments)
        assert.ok(shown.stars[segment.from] && shown.stars[segment.to], figure.id);
      for (const star of shown.stars) assert.ok(figure.stars[star.index].step <= step);
      assert.equal(shown.complete, step === REVEAL_STEPS);
      previous = shown;
    }
    assert.equal(previous.stars.length, figure.stars.length);
    assert.equal(previous.segments.length, figure.segments.length);
    assert.equal(previous.stars[previous.principal].index, figure.principal);
    // Out-of-range steps are clamped, never an error and never more than the drawing.
    assert.equal(visibleFigure(figure, -3).stars.length, 0);
    assert.equal(visibleFigure(figure, 99).stars.length, figure.stars.length);
    assert.equal(visibleFigure(figure, 'x').stars.length, 0);

    // Projection: inside the frame with its margin, same place at every step, square.
    for (const frame of [
      { width: 290, height: 115, padding: 12 },
      { width: 200, height: 200, padding: 10 },
      { width: 120, height: 300, padding: 8 },
    ]) {
      const full = projectFigure(previous, frame),
        third = visibleFigure(figure, 3),
        early = projectFigure(third, frame);
      for (const [x, y] of full.pts) {
        assert.ok(x >= frame.padding && x <= frame.width - frame.padding, figure.id);
        assert.ok(y >= frame.padding && y <= frame.height - frame.padding, figure.id);
      }
      // `previous` is the complete drawing: its stars are in the order of the figure.
      early.pts.forEach((point, i) => assert.deepEqual(point, full.pts[third.stars[i].index]));
      assert.equal(full.edges.length, figure.segments.length);
    }
  }
}
assert.equal(figures, 800);

// Damaged entries are refused instead of drawn.
const sample = {
  id: 'x',
  principal: 0,
  stars: [0, 0, 100, 1, 500, 500, 100, 2],
  segments: [0, 1, 2],
};
assert.equal(decodeExpansionFigure(sample).segments.length, 1);
for (const broken of [
  { ...sample, segments: [0, 1, 1] }, // a line before its second star
  { ...sample, segments: [0, 5, 2] }, // an unknown star
  { ...sample, segments: [1, 1, 2] }, // a line from a star to itself
  { ...sample, stars: [0, 0, 100, 1, 1500, 500, 100, 2] }, // outside the frame
  { ...sample, stars: [0, 0, 100, 0, 500, 500, 100, 2] }, // step 0
  { ...sample, stars: [0, 0, 100, 1, 500, 500, 100] }, // truncated
  { ...sample, principal: 4 },
  null,
])
  assert.throws(() => decodeExpansionFigure(broken), /expansion-figure/);
assert.throws(
  () => expansionFigureIndex({ schema: 'other', figures: [] }),
  /expansion-figures-file$/,
);

console.log('expansion figures: 800 drawings revealed step by step, nothing shown early');
