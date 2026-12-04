// #1175 · Jalon 3: the hand-drawn silhouettes of the 100 imaginary constellations.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  CHAPTER_II_FIGURE_ADVENTURES,
  figureFromStrokes,
  imaginaryFigure,
} from '../src/campaign/chapter-ii-figures.js';
import {
  CHAPTER_II_STAGING_CONSTELLATIONS,
  CHAPTER_II_STAGING_PACKS,
} from '../src/campaign/chapter-ii-staging.js';
import { verifiedAstronomicalFigure } from '../src/ui/astronomical-catalogue.js';
import { locales } from '../src/ui/i18n.js';
import { adventureDisplayName } from '../src/ui/adventure-copy.js';
import { constellationDisplayName } from '../src/campaign/constellation-facts.js';
import {
  astronomicalIllumination,
  astronomicalPrimarySvg,
} from '../src/ui/astronomical-reference-svg.js';

const atlas = JSON.parse(
  readFileSync(new URL('../src/data/astronomy/stellarium-western-figures.json', import.meta.url)),
);
const validated = JSON.parse(
  readFileSync(new URL('../src/data/astronomy/v2-validated-figures.json', import.meta.url)),
);
const all = CHAPTER_II_FIGURE_ADVENTURES.flatMap((a) => a.constellations);

// Shape signature independent of position and size: sorted points on a coarse grid.
function signature(figure) {
  const xs = figure.pts.map(([x]) => x);
  const ys = figure.pts.map(([, y]) => y);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 1);
  return figure.pts
    .map(([x, y]) => Math.round(((x - x0) / span) * 12) + ':' + Math.round(((y - y0) / span) * 12))
    .sort()
    .join(' ');
}

test('strokes become stars and lines; a repeated point is one star', () => {
  const figure = figureFromStrokes('1,0.5 28,0.5 28,10.5 1,0.5; 28,10.5 28,0.5');
  assert.deepEqual(figure.pts, [
    [12, 12],
    [278, 12],
    [278, 103],
  ]);
  assert.deepEqual(figure.edges, [
    [0, 1],
    [1, 2],
    [2, 0],
  ]);
  assert.equal(figure.count, 3);
  assert.throws(() => figureFromStrokes('1,a 2,2'));
});

test('ten adventures of ten constellations, the same ids and names as the staging', () => {
  assert.equal(CHAPTER_II_FIGURE_ADVENTURES.length, 10);
  assert.deepEqual(
    CHAPTER_II_FIGURE_ADVENTURES.map((a) => [a.id, a.displayName]),
    CHAPTER_II_STAGING_PACKS.map((p) => [p.id, p.displayName]),
  );
  assert.deepEqual(
    all.map((c) => [c.id, c.name]),
    CHAPTER_II_STAGING_CONSTELLATIONS.map((c) => [c.id, c.label]),
  );
  assert.equal(new Set(all.map((c) => c.id)).size, 100);
  assert.equal(new Set(all.map((c) => c.name)).size, 100);
  all.forEach((c, i) => {
    const adventure = 10 + Math.floor(i / 10);
    assert.equal(c.id, `imaginary-a${adventure}-c${String((i % 10) + 1).padStart(2, '0')}`);
  });
});

test('every figure is drawable: in the frame, readable stars, valid lines', () => {
  for (const { id, figure } of all) {
    assert.ok(figure.count >= 6 && figure.count <= 19, id + ' star count ' + figure.count);
    assert.ok(figure.edges.length >= figure.count - 6, id + ' has too many loose stars');
    for (const [x, y] of figure.pts)
      assert.ok(x >= 12 && x <= 278 && y >= 12 && y <= 103, id + ' leaves the frame');
    for (const [a, b] of figure.edges)
      assert.ok(a !== b && a >= 0 && b >= 0 && a < figure.count && b < figure.count, id);
    // Two stars never overlap (a lit star has a radius of 4; one grid step apart at least).
    for (let i = 0; i < figure.count; i++)
      for (let j = i + 1; j < figure.count; j++)
        assert.ok(
          Math.hypot(figure.pts[i][0] - figure.pts[j][0], figure.pts[i][1] - figure.pts[j][1]) >= 9,
          id + ' has two stars too close',
        );
    // Every star belongs to a line.
    const linked = new Set(figure.edges.flat());
    assert.equal(linked.size, figure.count, id + ' has an isolated star');
  }
});

test('no two imaginary figures share a shape, and none copies a real constellation', () => {
  const seen = new Map();
  for (const { id, figure } of all) {
    const key = signature(figure);
    assert.equal(seen.get(key), undefined, id + ' repeats ' + seen.get(key));
    seen.set(key, id);
  }
  // #1212: the Western figures and the nineteen validated for LUMEN V2.
  for (const real of [...Object.values(atlas.figures), ...Object.values(validated.figures)])
    assert.equal(seen.get(signature(real)), undefined, real.iau + ' is copied');
});

test('the drawing code of the real sky draws an imaginary figure, lit by progress', () => {
  const entry = { id: 'imaginary-a10-c01' };
  const figure = verifiedAstronomicalFigure(entry);
  assert.equal(figure.count, imaginaryFigure(entry.id).count);
  assert.equal(figure.imaginary, true);
  assert.equal(verifiedAstronomicalFigure({ id: 'imaginary-a99-c01' }), null);
  assert.equal(astronomicalIllumination(entry, 0, 10).litIndices.size, 0);
  assert.equal(astronomicalIllumination(entry, 10, 10).litIndices.size, figure.count);
  const half = astronomicalIllumination(entry, 5, 10).litIndices.size;
  assert.ok(half > 0 && half < figure.count);
  const svg = astronomicalPrimarySvg(entry, 10, 10);
  assert.equal(svg.split('<circle class="sky-star on').length - 1, figure.count);
  // The real sky is untouched.
  assert.equal(verifiedAstronomicalFigure({ id: 'x', legacyIndex: 3 }).iau, 'Lyr');
});

test('every imaginary constellation and adventure is named in French, English and Spanish', () => {
  const key = (id) => 'constellation.' + id + '.name';
  // French is the validated staging name, word for word.
  for (const c of all) assert.equal(locales.fr.messages[key(c.id)], c.name);
  for (const pack of CHAPTER_II_STAGING_PACKS)
    assert.equal(locales.fr.messages['adventure.' + pack.id], pack.displayName);
  for (const code of ['en', 'es']) {
    const messages = locales[code].messages;
    const names = all.map((c) => messages[key(c.id)]);
    assert.ok(
      names.every((name) => typeof name === 'string' && name.trim() === name && name.length > 2),
      code,
    );
    assert.equal(new Set(names).size, 100, 'no two constellations share a name in ' + code);
    assert.ok(names.filter((name, i) => name === all[i].name).length < 5, code + ' is translated');
    const adventures = CHAPTER_II_STAGING_PACKS.map((pack) => messages['adventure.' + pack.id]);
    assert.equal(new Set(adventures.filter(Boolean)).size, 10, 'ten adventure names in ' + code);
    // The game reads them through the same two functions as the real sky.
    const t = (k) => messages[k];
    assert.equal(constellationDisplayName(all[0].id, t, all[0].name), names[0]);
    assert.equal(adventureDisplayName(CHAPTER_II_STAGING_PACKS[9], t), adventures[9]);
  }
  // A real constellation still goes through its fact sheet; an unknown id falls back.
  assert.equal(
    constellationDisplayName('unknown-id', () => 'x', 'fallback'),
    'fallback',
  );
});
