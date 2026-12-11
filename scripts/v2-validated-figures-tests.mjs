// #1212 · Validated figures of the Real Sky in LUMEN V2: nineteen constellations take
// the figure the owner validated, the 69 others and the Western atlas do not move, no
// star is invented, and what a player had lit stays lit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildValidatedFigures,
  illuminationOrder,
  validatedFigureInputs,
} from './build-v2-validated-figures.mjs';
import { auditAstronomicalFigures, astronomyAuditInputs } from './audit-astronomical-figures.mjs';
import {
  astronomyVisualMetadata,
  iauForConstellation,
  validatedFigureCodes,
  verifiedAstronomicalFigure,
} from '../src/ui/astronomical-catalogue.js';
import {
  astronomicalIllumination,
  astronomicalPrimarySvg,
} from '../src/ui/astronomical-reference-svg.js';
import { CONTENT_CONSTELLATIONS, CONTENT_PACKS } from '../src/campaign/content.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const read = (relative) => JSON.parse(fs.readFileSync(new URL(relative, import.meta.url), 'utf8'));
const runtime = read('../src/data/astronomy/v2-validated-figures.json');
const inputs = validatedFigureInputs();
const atlas = inputs.atlas;
// Validated on 4 December 2026 (issue #1212): code, stars, segments, source.
const VALIDATED = [
  ['Men', 4, 4, 'lumen'],
  ['Ant', 3, 2, 'modern'],
  ['For', 3, 2, 'modern'],
  ['Sex', 4, 3, 'modern'],
  ['Tel', 3, 2, 'modern'],
  ['Aps', 4, 3, 'modern'],
  ['Cae', 4, 3, 'modern'],
  ['Cha', 5, 5, 'modern'],
  ['Hor', 6, 5, 'modern'],
  ['Pyx', 4, 3, 'modern'],
  ['Mic', 4, 4, 'lumen'],
  ['Ind', 5, 5, 'modern'],
  ['Ari', 10, 12, 'rey'],
  ['Cam', 8, 7, 'modern'],
  ['LMi', 5, 5, 'modern'],
  ['Nor', 4, 4, 'modern'],
  ['Oph', 17, 18, 'modern'],
  ['PsA', 8, 9, 'modern'],
  ['Tuc', 6, 6, 'modern'],
];
const realSky = new Set(CONTENT_PACKS.filter((p) => p.skyId === 'real-sky').map((p) => p.id));
const real = CONTENT_CONSTELLATIONS.filter((c) => realSky.has(c.packId));
const questCount = new Map();
for (const quest of canonicalQuestList())
  questCount.set(quest.constellationId, (questCount.get(quest.constellationId) ?? 0) + 1);
const litHips = (figure, entry, earned, total) =>
  new Set(
    [...astronomicalIllumination(entry, earned, total).litIndices].map((i) => figure.hipIds[i]),
  );

test('the runtime file is exactly what its sources build', () => {
  assert.deepEqual(runtime, buildValidatedFigures(inputs));
  assert.deepEqual(
    Object.keys(runtime.figures),
    VALIDATED.map(([iau]) => iau),
  );
  assert.deepEqual(
    validatedFigureCodes(),
    VALIDATED.map(([iau]) => iau),
  );
});

test('19 figures hold the validated stars and segments: 41 more stars, 49 more segments', () => {
  let stars = 0;
  let segments = 0;
  for (const [iau, count, edges, source] of VALIDATED) {
    const figure = runtime.figures[iau];
    assert.equal(figure.count, count, iau + ' stars');
    assert.equal(figure.edges.length, edges, iau + ' segments');
    assert.equal(figure.source, source, iau + ' source');
    stars += count - atlas.figures[iau].count;
    segments += edges - atlas.figures[iau].edges.length;
  }
  assert.equal(stars, 41);
  assert.equal(segments, 49);
});

test('every star is a Hipparcos II star with a position, and every segment is a validated one', () => {
  const selection = new Map(inputs.selection.constellations.map((c) => [c.iau, c]));
  const added = read('./fixtures/astronomy/hipparcos-v2-validated-coordinates.json');
  assert.equal(Object.keys(added.stars).length, 47);
  assert.equal(added.catalogue, 'I/311/hip2');
  for (const hip of Object.keys(added.stars))
    assert.equal(read('./fixtures/astronomy/hipparcos-line-coordinates.json')[hip], undefined);
  for (const figure of Object.values(runtime.figures)) {
    for (const hip of figure.hipIds) {
      const c = inputs.coordinates[hip];
      assert.ok(c && c.raDeg >= 0 && c.raDeg < 360 && Math.abs(c.decDeg) <= 90, 'HIP ' + hip);
    }
    assert.equal(new Set(figure.hipIds).size, figure.count, figure.iau + ' repeats a star');
    for (const [x, y] of figure.pts) assert.ok(x >= 0 && x <= 290 && y >= 0 && y <= 115);
    assert.deepEqual(
      figure.edges.map(([a, b]) => [Number(figure.hipIds[a]), Number(figure.hipIds[b])]),
      selection.get(figure.iau).lines,
      figure.iau + ' segments',
    );
    // No isolated star: each one belongs to a segment.
    assert.equal(new Set(figure.edges.flat()).size, figure.count, figure.iau);
  }
});

test('a missing position or an unknown star stops the build instead of inventing one', () => {
  const broken = structuredClone(inputs);
  delete broken.coordinates['22871'];
  assert.throws(() => buildValidatedFigures(broken), /No Hipparcos II position for HIP 22871/);
  const unknown = structuredClone(inputs);
  unknown.selection.constellations[0].iau = 'Zzz';
  assert.throws(() => buildValidatedFigures(unknown), /Unknown or repeated constellation/);
});

test('the Western atlas is untouched and still equals its sources', () => {
  assert.equal(auditAstronomicalFigures(astronomyAuditInputs()).ok, true);
  assert.equal(Object.keys(atlas.figures).length, 88);
  assert.equal(atlas.figures.Men.count, 2, 'the reference keeps the two-star Western figure');
});

test('the 88 real constellations: 19 validated, 69 unchanged; the imaginary sky is not concerned', () => {
  assert.equal(real.length, 88);
  let validated = 0;
  for (const entry of real) {
    const figure = verifiedAstronomicalFigure(entry);
    const iau = iauForConstellation(entry);
    if (runtime.figures[iau]) {
      validated++;
      assert.equal(figure.validated, true, entry.id);
      assert.equal(figure.iau, iau);
      assert.deepEqual(figure.pts, runtime.figures[iau].pts);
    } else {
      assert.equal(figure.validated, undefined, entry.id);
      const western = atlas.figures[iau === 'TrA' ? 'Tra' : iau];
      assert.deepEqual(figure.pts, western.pts, entry.id + ' keeps Stellarium Western');
      assert.deepEqual(figure.edges, western.edges);
    }
  }
  assert.equal(validated, 19);
  // Chapters III to X, once published, draw from their own figures fetched per chapter:
  // expansion-drawings-tests.mjs covers them.
  for (const entry of CONTENT_CONSTELLATIONS.filter(
    (c) => !realSky.has(c.packId) && !c.expansion,
  )) {
    const figure = verifiedAstronomicalFigure(entry);
    assert.equal(figure.imaginary, true, entry.id);
    assert.equal(figure.validated, undefined, entry.id);
  }
  assert.equal(astronomyVisualMetadata().validated.count, 19);
});

test('stars already in a figure are lit first, in the order they were lit before', () => {
  for (const figure of Object.values(runtime.figures)) {
    const before = atlas.figures[figure.iau];
    const kept = illuminationOrder(before)
      .map((i) => before.hipIds[i])
      .filter((hip) => figure.hipIds.includes(hip));
    assert.deepEqual(figure.hipIds.slice(0, kept.length), kept, figure.iau);
    assert.deepEqual(
      figure.order,
      figure.hipIds.map((_, i) => i),
    );
  }
  // Mensa: γ and μ Mensae stay the first two lights.
  assert.deepEqual(runtime.figures.Men.hipIds.slice(0, 2), ['25918', '21949']);
});

test('zero, intermediate and complete states: lit stars only grow, and nothing a player saw lit goes out', () => {
  for (const entry of real) {
    const iau = iauForConstellation(entry);
    const figure = verifiedAstronomicalFigure(entry);
    const total = questCount.get(entry.id);
    assert.ok(total > 0, entry.id);
    const western = atlas.figures[iau === 'TrA' ? 'Tra' : iau];
    const westernOrder = illuminationOrder(western);
    assert.equal(astronomicalIllumination(entry, 0, total).litIndices.size, 0, entry.id);
    assert.equal(
      astronomicalIllumination(entry, total, total).litIndices.size,
      figure.count,
      entry.id,
    );
    let previous = new Set();
    for (let earned = 0; earned <= total; earned++) {
      const data = astronomicalIllumination(entry, earned, total);
      assert.equal(
        data.displayCount,
        earned,
        'the count comes from the quests, never from the figure',
      );
      assert.equal(data.slotCount, total);
      for (const i of previous)
        assert.ok(data.litIndices.has(i), entry.id + ' loses a star at ' + earned);
      previous = data.litIndices;
      if (!figure.validated) continue;
      // What the Western figure showed lit for the same progress, when still in the figure.
      const lit =
        westernOrder.length >= total
          ? Math.floor((earned * westernOrder.length) / total)
          : Math.min(earned, westernOrder.length);
      const now = litHips(figure, entry, earned, total);
      for (const hip of westernOrder.slice(0, lit).map((i) => western.hipIds[i]))
        if (figure.hipIds.includes(hip))
          assert.ok(now.has(hip), entry.id + ' HIP ' + hip + ' at ' + earned);
    }
  }
});

test('the drawing shows every validated star and segment, and marks only the new arrivals', () => {
  const entry = real.find((c) => iauForConstellation(c) === 'Men');
  const total = questCount.get(entry.id);
  const complete = astronomicalPrimarySvg(entry, total, total);
  assert.equal(complete.split('class="sky-line on').length - 1, 4);
  assert.equal(complete.split('class="sky-star on').length - 1, 4);
  const resumed = astronomicalPrimarySvg(entry, 3, total, 2);
  assert.equal(resumed.split('new-star').length - 1, 1, 'one star arrives with one victory');
  // A pending victory shown again draws the same picture as the confirmed one.
  assert.equal(astronomicalPrimarySvg(entry, 3, total, 2), resumed);
  assert.equal(astronomicalPrimarySvg(entry, 0, total).includes('sky-star on'), false);
});

test('every surface draws through the shared choice', () => {
  const source = (file) => fs.readFileSync(new URL('../src/ui/' + file, import.meta.url), 'utf8');
  assert.match(source('astronomical-reference-svg.js'), /verifiedAstronomicalFigure\(entry\)/);
  for (const file of ['v2-sky.js', 'sky-navigation.js', 'game-screen.js'])
    assert.match(
      source(file),
      /astronomicalPrimarySvg|verifiedAstronomicalFigure|astronomicalIllumination/,
      file,
    );
  for (const file of [
    'v2-sky.js',
    'sky-navigation.js',
    'game-screen.js',
    'chapter-celebration.js',
    'lumen-share.js',
  ])
    assert.doesNotMatch(
      source(file),
      /stellarium-western-figures|v2-validated-figures/,
      file + ' reads no atlas itself',
    );
});

test('sources and licence travel with the data', () => {
  assert.equal(runtime.license, 'CC BY-SA 4.0');
  assert.deepEqual(Object.keys(runtime.sources), ['modern', 'rey', 'lumen']);
  const lines = inputs.selection;
  for (const id of ['modern', 'rey']) {
    assert.match(
      lines.sources[id].url,
      /Stellarium\/stellarium\/blob\/8149c83cd436133d50b093721e875d8027da50ad\//,
    );
    assert.equal(lines.sources[id].license, 'CC BY-SA 4.0');
  }
  const notice = fs.readFileSync(
    new URL('../src/data/astronomy/NOTICE.md', import.meta.url),
    'utf8',
  );
  for (const text of ['v2-validated-figures.json', 'Modern (IAU)', 'H. A. Rey', 'CC BY-SA 4.0'])
    assert.ok(notice.includes(text), 'NOTICE.md: ' + text);
});
