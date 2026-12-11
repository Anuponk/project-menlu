// #1175, Jalon 2 point 5: larger formats, tried without imposing them. Builds
// the same number of independent grids at each size for the same logical
// targets, and reports what the builder, the proof engine and a small screen
// make of them. Offline tooling: nothing is written to the catalogue.
//   node scripts/chapter-ii-format-trial.mjs --report docs/validation/chapter-ii-format-trial.md --out scripts/generated/chapter-ii/format-trial.json
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditCandidate } from './chapter-ii-pilot.mjs';
import { BUILDER_VERSION, LINEAGE_FAMILIES, buildLineage } from './independent-grid-builder.mjs';

export const FORMAT_TRIAL = Object.freeze({
  schema: 'lumen-chapter-ii-format-trial-v1',
  seed: 11755,
  // 8 is the largest published format; 9 and 10 are the two formats above it.
  sizes: Object.freeze([8, 9, 10]),
  // Opening level of the chapter, its planned last median and its planned peaks.
  targets: Object.freeze([150, 195, 235]),
  lineagesPerCell: 15,
  tolerance: 5,
  // Territory colours the board can tell apart today (TERRITORY_COLORS).
  territoryColours: 9,
  // Board width measured in the V2 game screen (headless Chrome, 2 December 2026).
  // On short screens the board is limited by the height, not the width.
  screens: Object.freeze([
    Object.freeze({ viewport: '320×568', board: 183 }),
    Object.freeze({ viewport: '360×640', board: 253 }),
    Object.freeze({ viewport: '375×667', board: 280 }),
    Object.freeze({ viewport: '360×740', board: 340 }),
    Object.freeze({ viewport: '390×844', board: 370 }),
    Object.freeze({ viewport: '412×915', board: 392 }),
  ]),
});

const FAMILIES = Object.keys(LINEAGE_FAMILIES);
const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b),
    middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** One size at one target: how often the builder lands, at what cost, and what the proof looks like. */
export function tryFormat({ size, target, lineages, seed, tolerance = FORMAT_TRIAL.tolerance }) {
  const started = Date.now(),
    reached = [],
    rules = {},
    shapes = {};
  let noStart = 0,
    offTarget = 0,
    refused = 0,
    evaluations = 0;
  for (let i = 0; i < lineages; i++) {
    const grid = buildLineage({
      size,
      family: FAMILIES[i % FAMILIES.length],
      seed: seed + i,
      target,
      tolerance,
    });
    if (!grid) {
      noStart++;
      continue;
    }
    evaluations += grid.evaluations;
    if (!grid.reached) {
      offTarget++;
      continue;
    }
    // Same independent check as the pilot: unique, connected, finished by the game's proof engine.
    const audit = auditCandidate(grid);
    if (!audit.ok) {
      refused++;
      continue;
    }
    reached.push({ score: grid.logical.score, proofSteps: audit.proofSteps });
    rules[audit.hardestRule] = (rules[audit.hardestRule] || 0) + 1;
    shapes[grid.features.shape] = (shapes[grid.features.shape] || 0) + 1;
  }
  const seconds = (Date.now() - started) / 1000;
  return {
    size,
    target,
    lineages,
    retained: reached.length,
    noStart,
    offTarget,
    refused,
    evaluations,
    seconds: Number(seconds.toFixed(1)),
    secondsPerRetained: reached.length ? Number((seconds / reached.length).toFixed(1)) : null,
    medianProofSteps: median(reached.map((g) => g.proofSteps)),
    hardestRules: rules,
    shapes,
  };
}

/** Cell side of a format on each measured screen, and whether every territory keeps its own colour. */
export function screenFit(size, trial = FORMAT_TRIAL) {
  return {
    size,
    distinctColours: size <= trial.territoryColours,
    cells: trial.screens.map(({ viewport, board }) => ({
      viewport,
      cell: Number((board / size).toFixed(1)),
    })),
  };
}

function markdown(result) {
  const lines = [
    '# Chapitre II — essai des formats 9×9 et 10×10 (#1175)',
    '',
    `Constructeur \`${result.builder}\`, graine ${result.seed}, ${result.lineagesPerCell} lignées par case, tolérance ±${result.tolerance}.`,
    'Chaque grille comptée est à solution unique et terminée par le moteur de preuve du jeu, sans hypothèse.',
    'Rien n’est écrit dans le catalogue.',
    '',
    '## Construction à difficulté égale',
    '',
    '| Format | Cible | Retenues | Hors cible | Sans départ jouable | Secondes par grille retenue | Étapes de preuve (médiane) | Règle la plus difficile |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const cell of result.cells)
    lines.push(
      `| ${cell.size}×${cell.size} | ${cell.target} | ${cell.retained}/${cell.lineages} | ${cell.offTarget} | ${cell.noStart} | ${cell.secondsPerRetained ?? '—'} | ${cell.medianProofSteps ?? '—'} | ${
        Object.entries(cell.hardestRules)
          .map(([rule, count]) => `${rule} ${count}`)
          .join(', ') || '—'
      } |`,
    );
  lines.push(
    '',
    '## Lisibilité sur petit écran',
    '',
    'Côté d’une case en pixels CSS, d’après la largeur du plateau mesurée dans l’écran de jeu V2.',
    '',
    `| Format | ${result.screens.map((s) => s.viewport).join(' | ')} | Une couleur par territoire |`,
    `|---|${result.screens.map(() => '---|').join('')}---|`,
  );
  for (const fit of result.fits)
    lines.push(
      `| ${fit.size}×${fit.size} | ${fit.cells.map((c) => c.cell).join(' | ')} | ${fit.distinctColours ? 'oui' : 'non'} |`,
    );
  lines.push('');
  return lines.join('\n');
}

async function cli() {
  const args = process.argv.slice(2),
    option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback),
    out = option('--out', null),
    report = option('--report', null),
    lineages = Number(option('--lineages', FORMAT_TRIAL.lineagesPerCell)),
    // Re-renders a report from the cells of an earlier run, without building again.
    render = option('--render', null),
    cells = render ? JSON.parse(fs.readFileSync(render, 'utf8')).cells : [];
  if (!render)
    for (const size of FORMAT_TRIAL.sizes)
      for (const target of FORMAT_TRIAL.targets) {
        const cell = tryFormat({
          size,
          target,
          lineages,
          seed: FORMAT_TRIAL.seed * 1e5 + size * 1e4 + target * 10,
        });
        cells.push(cell);
        console.log(JSON.stringify(cell));
      }
  const result = {
    schema: FORMAT_TRIAL.schema,
    status: 'trial-not-published',
    builder: BUILDER_VERSION,
    seed: FORMAT_TRIAL.seed,
    lineagesPerCell: lineages,
    tolerance: FORMAT_TRIAL.tolerance,
    screens: FORMAT_TRIAL.screens,
    cells,
    fits: FORMAT_TRIAL.sizes.map((size) => screenFit(size)),
  };
  for (const [target, content] of [
    [out, JSON.stringify(result, null, 1) + '\n'],
    [report, markdown(result)],
  ]) {
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    console.log('Wrote ' + target);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await cli();
