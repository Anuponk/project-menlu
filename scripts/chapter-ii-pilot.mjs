// #1175: Chapter II candidates, out of production. Builds the grids of one or
// several adventures of the Imaginary Sky, slot by slot, and never writes the
// catalogue: the output is a candidate file and a report for review.
//   node scripts/chapter-ii-pilot.mjs --from 10 --to 10 --out scripts/generated/chapter-ii/abysses-pilot.json --report docs/validation/chapter-ii-abysses-pilot.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { logicalDifficultyTier } from '../src/campaign/logical-difficulty-bands.js';
import { connected, countSolutions, replay } from './generate-diverse-grids.mjs';
import {
  SIMILARITY_THRESHOLDS,
  SQUARE_SYMMETRIES,
  compareGrids,
  deductionProfile,
  transformSolution,
} from './grid-similarity.mjs';
import { BUILDER_VERSION, LINEAGE_FAMILIES, buildLineage } from './independent-grid-builder.mjs';
import { pacingIntensity } from './mixed-difficulty-policy.mjs';
import { auditDiversity, renderPair } from './catalogue-diversity-audit.mjs';

export const CHAPTER_II = Object.freeze({
  schema: 'lumen-chapter-ii-candidates-v1',
  seed: 1175,
  constellations: 10,
  questsPerConstellation: 10,
  adventures: Object.freeze([
    'Les Abysses',
    'Les Jardins engloutis',
    'La Cité de verre',
    'La Forêt aux mille yeux',
    'Le Désert des horloges',
    'Les Îles du vent',
    'La Forge des orages',
    'Le Carnaval des lunes',
    'La Bibliothèque des rêves',
    'Le Ciel à l’envers',
  ]),
  firstAdventure: 10,
  // Typical logic-v1 score of an adventure, and how far a constellation swings around it.
  // Peaks stop at `peakCeiling`: above it an 8×8 grid that deduction alone can
  // finish is rarely reachable (format trial: 0 of 15 lineages at 235), and the
  // chapter stays 8×8 (owner decision, 2 December 2026).
  difficulty: Object.freeze({
    firstMedian: 150,
    stepPerAdventure: 5,
    span: 80,
    tolerance: 5,
    peakCeiling: 215,
  }),
  // Quests of one constellation, or two quests in a row, must be further apart than catalogue-wide.
  neighbourCombined: 0.6,
  // Attempts are tried in order, so raising this never changes a slot already filled.
  // 40 left one peak slot of Adventure 18 empty; it is reached at the 55th attempt.
  attemptsPerSlot: 80,
});

const FAMILY_ORDER = Object.keys(LINEAGE_FAMILIES);
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b),
    middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Target scores of one adventure in play order. Each constellation follows the
 * #640 pacing (opening, peak, relief, final peak) around the adventure's level;
 * constellations rise overall with a zigzag, so nothing is sorted globally.
 */
export function slotTargets(adventureNumber, plan = CHAPTER_II) {
  const { constellations, questsPerConstellation: quests, difficulty } = plan,
    level =
      difficulty.firstMedian +
      difficulty.stepPerAdventure * (adventureNumber - plan.firstAdventure),
    shape = Array.from({ length: quests }, (_, i) => pacingIntensity(i, quests)),
    centre = median(shape),
    slots = [];
  for (let c = 0; c < constellations; c++) {
    const drift = 12 * (c / (constellations - 1) - 0.5) + (c % 2 ? -6 : 6);
    for (let q = 0; q < quests; q++)
      slots.push({
        adventure: adventureNumber,
        constellation: c + 1,
        quest: q + 1,
        intensity: Number(shape[q].toFixed(3)),
        target: Math.min(
          difficulty.peakCeiling ?? Infinity,
          Math.round(level + drift + difficulty.span * (shape[q] - centre)),
        ),
        family: FAMILY_ORDER[(q + 2 * c) % FAMILY_ORDER.length],
      });
  }
  return slots;
}

/** Guardian layout up to the eight symmetries. */
export function solutionMotif(sol) {
  return SQUARE_SYMMETRIES.map((symmetry) => transformSolution(sol, symmetry).join(',')).sort()[0];
}

/** Independent re-check of a grid: unique, connected, and finished by the game's own proof engine. */
export function auditCandidate(puzzle) {
  if (!connected(puzzle.reg)) return { ok: false, reason: 'territories' };
  if (countSolutions(puzzle) !== 1) return { ok: false, reason: 'not-unique' };
  const proof = replay(puzzle);
  if (!proof) return { ok: false, reason: 'needs-guess' };
  return {
    ok: true,
    solutions: 1,
    proofSteps: proof.proofSteps,
    rules: proof.rules,
    hardestRule: proof.hardestRule,
  };
}

/**
 * Fills the slots of `adventureNumber`. `reference` are published grids and
 * `chapter` the candidates already retained for earlier adventures; a new grid
 * must be distinct from all of them.
 */
export function generateAdventure({
  adventureNumber,
  size = 8,
  reference = [],
  chapter = [],
  plan = CHAPTER_II,
  onSlot = () => {},
  // #1267: a caller may serve lineages from a cache; same arguments, same grid.
  build = buildLineage,
}) {
  const started = Date.now(),
    slots = slotTargets(adventureNumber, plan),
    profiles = new Map(),
    profile = (q) => {
      if (!profiles.has(q)) profiles.set(q, deductionProfile(q.reg));
      return profiles.get(q);
    },
    retained = [],
    motifs = new Set(),
    rejections = {},
    shortfall = [];
  let candidates = 0,
    evaluations = 0;
  const reject = (reason) => {
    rejections[reason] = (rejections[reason] || 0) + 1;
    return null;
  };
  const others = (pool) => pool.filter((q) => q.reg.length === size);
  const tryCandidate = (slot, index, attempt) => {
    const family = FAMILY_ORDER[(FAMILY_ORDER.indexOf(slot.family) + Math.floor(attempt / 8)) % 5],
      seed = plan.seed * 1e7 + adventureNumber * 1e5 + index * 100 + attempt,
      grid = build({
        size,
        family,
        seed,
        target: slot.target,
        tolerance: plan.difficulty.tolerance,
      });
    candidates++;
    if (!grid) return reject('no-playable-start');
    evaluations += grid.evaluations;
    if (!grid.reached) return reject('off-target');
    const audit = auditCandidate(grid);
    if (!audit.ok) return reject(audit.reason);
    const motif = solutionMotif(grid.sol);
    if (motifs.has(motif)) return reject('guardian-layout-reused');
    const own = deductionProfile(grid.reg);
    let closestReference = null;
    for (const q of others(reference)) {
      const result = compareGrids(grid, q, { profileA: own, profileB: profile(q) });
      if (result.kind !== 'distinct') return reject('close-to-real-sky');
      if (!closestReference || result.combined > closestReference.combined)
        closestReference = {
          id: q.id,
          combined: result.combined,
          differingCells: result.differingCells,
        };
    }
    let closestChapter = null;
    for (const q of others([...chapter, ...retained])) {
      const result = compareGrids(grid, q, { profileA: own, profileB: profile(q) });
      if (result.kind !== 'distinct') return reject('close-to-chapter');
      const neighbour =
        q.adventure === adventureNumber &&
        (q.constellation === slot.constellation || q.slot === index - 1);
      if (neighbour && result.combined >= plan.neighbourCombined)
        return reject('close-to-neighbour');
      if (!closestChapter || result.combined > closestChapter.combined)
        closestChapter = {
          id: q.id,
          combined: result.combined,
          differingCells: result.differingCells,
        };
    }
    motifs.add(motif);
    return {
      id: plan.questId
        ? plan.questId(adventureNumber, slot)
        : `chapter-ii-a${adventureNumber}-c${String(slot.constellation).padStart(2, '0')}-q${String(slot.quest).padStart(2, '0')}`,
      slot: index,
      ...slot,
      family,
      size,
      seed,
      attempts: attempt + 1,
      tier: logicalDifficultyTier(grid.logical.score),
      reg: grid.reg,
      sol: grid.sol,
      logical: grid.logical,
      features: grid.features,
      audit,
      closestReference,
      closestChapter,
    };
  };
  slots.forEach((slot, index) => {
    let quest = null;
    for (let attempt = 0; attempt < plan.attemptsPerSlot && !quest; attempt++)
      quest = tryCandidate(slot, index, attempt);
    if (quest) retained.push(quest);
    else shortfall.push({ slot: index, target: slot.target });
    onSlot(index, quest);
  });
  return {
    adventure: adventureNumber,
    name: plan.adventures?.[adventureNumber - plan.firstAdventure] ?? null,
    size,
    quests: retained,
    shortfall,
    stats: {
      candidates,
      retained: retained.length,
      rejections,
      evaluations,
      seconds: Math.round((Date.now() - started) / 1000),
    },
  };
}

/** Difficulty in play order: medians, reliefs after a peak and hard runs. */
export function describeCurve(quests, plan = CHAPTER_II) {
  const scores = quests.map((q) => q.logical.score),
    level = median(scores),
    reliefs = [],
    runs = [];
  let run = 0;
  scores.forEach((score, i) => {
    if (i && scores[i - 1] >= level + 15 && scores[i - 1] - score >= 25)
      reliefs.push({
        after: quests[i - 1].id,
        at: quests[i].id,
        drop: Number((scores[i - 1] - score).toFixed(1)),
      });
    run = score >= level + 15 ? run + 1 : 0;
    if (run >= 2) runs.push({ endsAt: quests[i].id, length: run });
  });
  const byConstellation = {};
  for (const q of quests) (byConstellation[q.constellation] ??= []).push(q.logical.score);
  return {
    median: level,
    minimum: Math.min(...scores),
    maximum: Math.max(...scores),
    constellationMedians: Object.values(byConstellation).map(median),
    reliefs,
    longestHardRun: Math.max(0, ...runs.map((r) => r.length)),
    risingSteps: scores.filter((score, i) => i && score > scores[i - 1]).length,
    fallingSteps: scores.filter((score, i) => i && score < scores[i - 1]).length,
    span: plan.difficulty.span,
  };
}

const count = (values) => {
  const out = {};
  for (const value of values) out[value] = (out[value] || 0) + 1;
  return out;
};
const TIERS = ['Intermédiaire', 'Avancé', 'Expert', 'Maître'];

function markdown(result, reference) {
  const lines = [],
    table = (head, rows) => {
      lines.push('| ' + head.join(' | ') + ' |', '|' + '---|'.repeat(head.length));
      for (const row of rows) lines.push('| ' + row.join(' | ') + ' |');
      lines.push('');
    },
    all = result.adventures.flatMap((a) => a.quests),
    byId = new Map([...reference, ...all].map((q) => [q.id, q])),
    diversity = result.diversity;
  lines.push(
    `# Chapitre II — génération à blanc, aventures ${result.adventures[0].adventure} à ${result.adventures.at(-1).adventure} (#1175)`,
    '',
    'Produit par `scripts/chapter-ii-pilot.mjs`, hors production : le catalogue, les IDs publiés et les',
    `sauvegardes ne sont pas touchés. Constructeur \`${result.builder}\`, graine ${result.seed}. Chaque grille`,
    'part de son propre découpage aléatoire et est façonnée seule vers un score cible ; aucune n’est',
    'dérivée d’une autre. Une grille n’est retenue que si elle a une solution unique et si le moteur de',
    'preuve du jeu la termine par déductions seules, sans hypothèse ni essai.',
    '',
    '## Bilan',
    '',
  );
  table(
    [
      'Aventure',
      'Retenues',
      'Manquantes',
      'Candidates',
      'Durée',
      'Médiane',
      'Min',
      'Max',
      'Respirations',
    ],
    result.adventures.map((a) => [
      a.adventure + ' · ' + a.name,
      a.quests.length,
      a.shortfall.length,
      a.stats.candidates,
      a.stats.seconds + ' s',
      a.curve.median,
      a.curve.minimum,
      a.curve.maximum,
      a.curve.reliefs.length,
    ]),
  );
  const rejections = {};
  for (const a of result.adventures)
    for (const [reason, n] of Object.entries(a.stats.rejections))
      rejections[reason] = (rejections[reason] || 0) + n;
  const reasons = {
    'no-playable-start': 'aucun départ déductible',
    'off-target': 'score cible non atteint',
    'guardian-layout-reused': 'disposition de gardiens déjà utilisée dans l’aventure',
    'close-to-real-sky': 'trop proche d’une grille du Ciel réel',
    'close-to-chapter': 'trop proche d’une autre grille du chapitre',
    'close-to-neighbour': 'trop proche d’une quête de la même constellation ou voisine',
    'needs-guess': 'non terminée par le moteur de preuve du jeu',
    'not-unique': 'plusieurs solutions',
    territories: 'territoire invalide',
  };
  lines.push('Rejets par motif :', '');
  table(
    ['Motif', 'Candidates rejetées'],
    Object.entries(rejections).map(([reason, n]) => [reasons[reason] ?? reason, n]),
  );
  lines.push('## Diversité', '');
  const closestReal = [...all].sort(
      (a, b) => (b.closestReference?.combined ?? 0) - (a.closestReference?.combined ?? 0),
    ),
    closestOwn = [...all].sort(
      (a, b) => (b.closestChapter?.combined ?? 0) - (a.closestChapter?.combined ?? 0),
    );
  lines.push(
    `- ${all.length} grilles retenues, ${diversity.families.distinct} familles : ${diversity.duplicates.redundantBySymmetry} copie par symétrie, ${diversity.nearDuplicates.pairs} paire de quasi-doublons`,
    `  (seuils ${SIMILARITY_THRESHOLDS.layout} / ${SIMILARITY_THRESHOLDS.combined}, inchangés).`,
    `- Face au Ciel réel (${reference.length} grilles) : aucune copie ni quasi-doublon ; score combiné le plus élevé`,
    `  ${closestReal[0]?.closestReference?.combined ?? '—'} (${closestReal[0]?.closestReference?.differingCells ?? '—'} cases d’écart).`,
    `- Entre grilles du chapitre : score combiné le plus élevé ${closestOwn[0]?.closestChapter?.combined ?? '—'} (${closestOwn[0]?.closestChapter?.differingCells ?? '—'} cases d’écart).`,
    `- Dispositions de gardiens : ${new Set(all.map((q) => solutionMotif(q.sol))).size} différentes pour ${all.length} grilles.`,
    '',
  );
  table(
    ['Répartition', 'Détail'],
    [
      [
        'Taille',
        Object.entries(count(all.map((q) => q.size + '×' + q.size)))
          .map(([k, v]) => k + ' : ' + v)
          .join(', '),
      ],
      [
        'Niveau mesuré',
        TIERS.map((name, tier) => name + ' : ' + all.filter((q) => q.tier === tier).length).join(
          ', ',
        ),
      ],
      [
        'Forme mesurée',
        Object.entries(count(all.map((q) => q.features.shape)))
          .map(([k, v]) => k + ' : ' + v)
          .join(', '),
      ],
      [
        'Profil de croissance',
        Object.entries(count(all.map((q) => q.family)))
          .map(([k, v]) => k + ' : ' + v)
          .join(', '),
      ],
    ],
  );
  lines.push('Paires les plus proches à revoir visuellement (toutes sous les seuils) :', '');
  for (const [label, quest, closest] of [
    ['Ciel réel', closestReal[0], closestReal[0]?.closestReference],
    ['chapitre', closestOwn[0], closestOwn[0]?.closestChapter],
  ]) {
    if (!closest) continue;
    lines.push(
      `\`${quest.id}\` / \`${closest.id}\` (${label}) — ${closest.differingCells} cases d’écart, score combiné ${closest.combined}`,
      '',
      '```',
      renderPair(quest, byId.get(closest.id)),
      '```',
      '',
    );
  }
  lines.push('## Courbe de difficulté en ordre de jeu', '');
  lines.push(
    'Score `lumen-logic-v1` de chaque quête, une ligne par constellation. Une respiration est une quête au',
    'moins 25 points sous la précédente quand celle-ci dépassait la médiane de l’aventure de 15 points.',
    '',
  );
  for (const a of result.adventures) {
    lines.push(`### ${a.adventure} · ${a.name}`, '');
    const rows = {};
    for (const q of a.quests)
      (rows[q.constellation] ??= Array(10).fill('—'))[q.quest - 1] = Math.round(q.logical.score);
    table(
      ['Constellation', ...Array.from({ length: 10 }, (_, i) => 'Q' + (i + 1)), 'Médiane'],
      Object.entries(rows).map(([c, scores]) => [
        c,
        ...scores,
        a.curve.constellationMedians[c - 1],
      ]),
    );
    lines.push(
      `Médiane ${a.curve.median}, de ${a.curve.minimum} à ${a.curve.maximum} ; ${a.curve.risingSteps} montées et ${a.curve.fallingSteps} baisses d’une quête à la suivante ;`,
      `${a.curve.reliefs.length} respirations ; plus longue série difficile : ${a.curve.longestHardRun} quêtes.`,
      '',
    );
  }
  return lines.join('\n');
}

async function cli() {
  const args = process.argv.slice(2),
    option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback),
    from = Number(option('--from', 10)),
    to = Number(option('--to', from)),
    size = Number(option('--size', 8)),
    out = option('--out', null),
    report = option('--report', null);
  if (!(from >= 10 && to <= 19 && from <= to)) throw Error('Adventures run from 10 to 19');
  const { canonicalQuestList } = await import('../src/campaign/canonical-quests.js');
  const reference = canonicalQuestList(),
    chapter = [],
    adventures = [];
  for (let adventureNumber = from; adventureNumber <= to; adventureNumber++) {
    const result = generateAdventure({
      adventureNumber,
      size,
      reference,
      chapter,
      onSlot: (index, quest) => {
        if (index % 10 === 9)
          console.error(
            `adventure ${adventureNumber}: ${index + 1}/100` + (quest ? '' : ' (slot missing)'),
          );
      },
    });
    chapter.push(...result.quests);
    adventures.push({ ...result, curve: describeCurve(result.quests) });
    console.log(
      JSON.stringify({
        adventure: adventureNumber,
        ...result.stats,
        shortfall: result.shortfall.length,
      }),
    );
  }
  const { closestPairs, ...diversity } = auditDiversity(chapter);
  const result = {
    schema: CHAPTER_II.schema,
    status: 'candidate-not-published',
    builder: BUILDER_VERSION,
    seed: CHAPTER_II.seed,
    plan: CHAPTER_II,
    thresholds: SIMILARITY_THRESHOLDS,
    adventures,
    diversity: { ...diversity, closestPairs: closestPairs.slice(0, 10) },
  };
  for (const [target, content] of [
    [out, JSON.stringify(result) + '\n'],
    [report, markdown(result, reference)],
  ]) {
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    console.log('Wrote ' + target);
  }
  if (adventures.some((a) => a.shortfall.length)) process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await cli();
