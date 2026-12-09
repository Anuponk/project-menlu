// #1267: grids of Chapters III to X, out of production. Reuses the Chapter II chain
// (independent builder, exact uniqueness, replay of the game's proof engine, similarity
// under the eight symmetries) and adds what 8,000 grids need: one file per adventure
// slot, resume after an interruption, a lineage cache that lets several processes
// prepare candidates in parallel, and a comparison with every grid retained before.
//
// An adventure is addressed by chapter and play position (1 to 10), never by its
// catalogue id: the difficulty follows the order of play, the catalogue decides later
// which adventure sits at which position.
//
//   node scripts/expansion-grids.mjs warm --chapters 3-10 --jobs 7 --cache DIR
//   node scripts/expansion-grids.mjs generate --chapter 3 --cache DIR
//   node scripts/expansion-grids.mjs status
//
// `warm` only fills the cache (same seeds, same grids, nothing retained). `generate`
// is the authority: sequential, deterministic, chapter after chapter, and it gives the
// same files with or without a cache.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { logicalDifficultyTier } from '../src/campaign/logical-difficulty-bands.js';
import {
  SIMILARITY_THRESHOLDS,
  canonicalSignature,
  compareGrids,
  deductionProfile,
  relabelTerritories,
} from './grid-similarity.mjs';
import { BUILDER_VERSION, buildLineage } from './independent-grid-builder.mjs';
import {
  auditCandidate,
  describeCurve,
  generateAdventure,
  slotTargets,
  solutionMotif,
} from './chapter-ii-pilot.mjs';

const pad = (value, width = 2) => String(value).padStart(width, '0');

export const EXPANSION = Object.freeze({
  schema: 'lumen-expansion-candidates-v1',
  seed: 1249,
  chapters: Object.freeze([3, 4, 5, 6, 7, 8, 9, 10]),
  positions: 10,
  constellations: 10,
  questsPerConstellation: 10,
  size: 8,
  // Typical logic-v1 score. Chapter II ran from 150 to 195 on 8×8 grids, close to what
  // deduction alone can reach on that format (peaks capped at 215). Each new chapter
  // opens lower than the previous one ended, a breath after a finale, and climbs again;
  // the opening level itself rises from chapter to chapter (150 to 157), and the last
  // adventure of Chapter X is the highest of the game (197.5). A steeper slope would
  // only pile more quests on the ceiling: 35 of 100 at a level of 201.
  difficulty: Object.freeze({
    firstMedian: 150,
    stepPerChapter: 1,
    stepPerAdventure: 4.5,
    span: 80,
    tolerance: 5,
    peakCeiling: 215,
  }),
  neighbourCombined: 0.6,
  attemptsPerSlot: 80,
});

/** Chapter II used adventures 10 to 19; Chapter III opens at 20. */
export const adventureNumber = (chapter, position) => (chapter - 1) * 10 + position - 1;
export const chapterOfAdventure = (number) => Math.floor(number / 10) + 1;
export const positionOfAdventure = (number) => (number % 10) + 1;

export const expansionQuestId = (number, slot) =>
  `expansion-c${pad(chapterOfAdventure(number))}-p${pad(positionOfAdventure(number))}` +
  `-k${pad(slot.constellation)}-q${pad(slot.quest)}`;

/** The plan `generateAdventure` and `slotTargets` read, for one chapter. */
export function chapterPlan(chapter, expansion = EXPANSION) {
  if (!expansion.chapters.includes(chapter)) throw Error('Chapters run from 3 to 10');
  const { difficulty } = expansion;
  return Object.freeze({
    schema: expansion.schema,
    seed: expansion.seed,
    constellations: expansion.constellations,
    questsPerConstellation: expansion.questsPerConstellation,
    firstAdventure: adventureNumber(chapter, 1),
    difficulty: Object.freeze({
      firstMedian: difficulty.firstMedian + difficulty.stepPerChapter * (chapter - 3),
      stepPerAdventure: difficulty.stepPerAdventure,
      span: difficulty.span,
      tolerance: difficulty.tolerance,
      peakCeiling: difficulty.peakCeiling,
    }),
    neighbourCombined: expansion.neighbourCombined,
    attemptsPerSlot: expansion.attemptsPerSlot,
    questId: expansionQuestId,
  });
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const EXPANSION_ROOT = path.join(HERE, 'generated', 'expansion');
export const positionFile = (chapter, position, root = EXPANSION_ROOT) =>
  path.join(root, `chapter-${pad(chapter)}`, `position-${pad(position)}.json`);

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
/** What a retained file depends on: a file built under another plan is never reused. */
export const planDigest = (chapter) =>
  sha256(
    JSON.stringify({
      builder: BUILDER_VERSION,
      plan: { ...chapterPlan(chapter), questId: undefined },
      thresholds: SIMILARITY_THRESHOLDS,
      size: EXPANSION.size,
    }),
  ).slice(0, 16);

// ---- lineage cache -------------------------------------------------------------
// One append-only JSON-lines file per adventure. A line is the exact answer of
// `buildLineage` for its arguments, so a cached run and a fresh run retain the same
// grids. Unreadable lines (a process stopped while writing) are ignored.
const lineageKey = ({ size, family, seed, target, tolerance }) =>
  [BUILDER_VERSION, size, family, seed, target, tolerance].join('|');

export function lineageCache(directory, number) {
  const known = new Map();
  const stats = { hits: 0, misses: 0 };
  if (!directory) return { build: buildLineage, stats };
  fs.mkdirSync(directory, { recursive: true });
  const prefix = `adventure-${pad(number)}`;
  for (const name of fs.readdirSync(directory)) {
    if (!name.startsWith(prefix) || !name.endsWith('.jsonl')) continue;
    for (const line of fs.readFileSync(path.join(directory, name), 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const [key, grid] = JSON.parse(line);
        known.set(key, grid);
      } catch {
        // A truncated last line: the lineage is simply built again.
      }
    }
  }
  const target = path.join(directory, `${prefix}.${process.pid}.jsonl`);
  return {
    stats,
    build(options) {
      const key = lineageKey(options);
      if (known.has(key)) {
        stats.hits++;
        return known.get(key);
      }
      stats.misses++;
      // Through JSON, so that a fresh answer and a cached one are the same object.
      const grid = JSON.parse(JSON.stringify(buildLineage(options)));
      known.set(key, grid);
      fs.appendFileSync(target, JSON.stringify([key, grid]) + '\n');
      return grid;
    },
  };
}

// ---- files ---------------------------------------------------------------------
const compactQuest = (quest) => ({
  id: quest.id,
  slot: quest.slot,
  adventure: quest.adventure,
  constellation: quest.constellation,
  quest: quest.quest,
  intensity: quest.intensity,
  target: quest.target,
  family: quest.family,
  size: quest.size,
  seed: quest.seed,
  attempts: quest.attempts,
  tier: quest.tier,
  reg: quest.reg,
  sol: quest.sol,
  logical: quest.logical,
  features: quest.features,
  audit: quest.audit,
  closestReference: quest.closestReference,
  closestChapter: quest.closestChapter,
});

/** One quest per line: a readable diff, and a file that can be read partially. */
export function serializePosition(file) {
  const { quests, ...head } = file;
  return (
    JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "quests": [\n') +
    quests.map((quest) => '  ' + JSON.stringify(quest)).join(',\n') +
    '\n ]\n}\n'
  );
}

export function readPosition(chapter, position, root = EXPANSION_ROOT) {
  const file = positionFile(chapter, position, root);
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.schema !== EXPANSION.schema || data.planDigest !== planDigest(chapter))
    throw Error(`${file} was built under another plan; move it away before generating again`);
  return data;
}

/** Every retained grid of the chapters before `chapter`, in play order. */
export function retainedBefore(chapter, root = EXPANSION_ROOT) {
  const quests = [];
  for (const earlier of EXPANSION.chapters) {
    if (earlier >= chapter) break;
    for (let position = 1; position <= EXPANSION.positions; position++) {
      const data = readPosition(earlier, position, root);
      if (!data || data.shortfall.length)
        throw Error(
          `Chapter ${earlier}, position ${position} is not complete: generate it before chapter ${chapter}`,
        );
      quests.push(...data.quests);
    }
  }
  return quests;
}

async function referenceGrids() {
  const { canonicalQuestList } = await import('../src/campaign/canonical-quests.js');
  return canonicalQuestList();
}

// ---- commands ------------------------------------------------------------------
export async function generateChapter({
  chapter,
  from = 1,
  to = EXPANSION.positions,
  cache = null,
  root = EXPANSION_ROOT,
  log = console.error,
}) {
  const plan = chapterPlan(chapter),
    reference = await referenceGrids(),
    previous = retainedBefore(chapter, root),
    own = [];
  let incomplete = false;
  for (let position = 1; position <= to; position++) {
    const number = adventureNumber(chapter, position);
    let data = readPosition(chapter, position, root);
    if (!data && position < from)
      throw Error(`Position ${position} of chapter ${chapter} comes first`);
    if (!data) {
      const store = lineageCache(cache, number);
      const result = generateAdventure({
        adventureNumber: number,
        size: EXPANSION.size,
        reference,
        chapter: [...previous, ...own],
        plan,
        build: store.build,
        onSlot: (index, quest) => {
          if (index % 10 === 9)
            log(
              `chapter ${chapter} position ${position}: ${index + 1}/100` +
                (quest ? '' : ' (slot missing)'),
            );
        },
      });
      data = {
        schema: EXPANSION.schema,
        status: 'candidate-not-published',
        builder: BUILDER_VERSION,
        seed: EXPANSION.seed,
        planDigest: planDigest(chapter),
        chapter,
        position,
        adventure: number,
        size: EXPANSION.size,
        difficulty: plan.difficulty,
        thresholds: SIMILARITY_THRESHOLDS,
        comparedWith: {
          published: reference.length,
          earlierChapters: previous.length,
          earlierPositions: own.length,
        },
        stats: { ...result.stats, cache: store.stats },
        shortfall: result.shortfall,
        curve: describeCurve(result.quests, plan),
        quests: result.quests.map(compactQuest),
      };
      const file = positionFile(chapter, position, root);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', serializePosition(data));
      fs.renameSync(file + '.tmp', file);
      log(
        JSON.stringify({
          chapter,
          position,
          ...data.stats,
          shortfall: data.shortfall.length,
          median: data.curve.median,
        }),
      );
    }
    if (data.shortfall.length) {
      incomplete = true;
      break;
    }
    own.push(...data.quests);
  }
  return { chapter, retained: own.length, incomplete };
}

/** Fills the cache for one adventure: what a run without any other chapter would ask for. */
export async function warmAdventure({ number, cache }) {
  const chapter = chapterOfAdventure(number),
    store = lineageCache(cache, number),
    result = generateAdventure({
      adventureNumber: number,
      size: EXPANSION.size,
      reference: await referenceGrids(),
      chapter: [],
      plan: chapterPlan(chapter),
      build: store.build,
    });
  return { number, ...result.stats, cache: store.stats, shortfall: result.shortfall.length };
}

// ---- independent audit ---------------------------------------------------------
// Reads the written files only, and proves every grid again: nothing is taken from
// what the generator recorded. `deep` also compares every pair of grids.
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function auditQuest(quest, { chapter, position, index, plan }) {
  const problems = [],
    number = adventureNumber(chapter, position),
    slot = slotTargets(number, plan)[index],
    n = EXPANSION.size,
    flag = (code, detail) => problems.push(detail === undefined ? code : `${code}: ${detail}`);
  if (quest.id !== expansionQuestId(number, slot)) flag('id', quest.id);
  if (quest.slot !== index) flag('slot', quest.slot);
  for (const key of ['adventure', 'constellation', 'quest', 'intensity', 'target'])
    if (quest[key] !== slot[key]) flag(key, quest[key]);
  if (quest.seed !== plan.seed * 1e7 + number * 1e5 + index * 100 + quest.attempts - 1)
    flag('seed', quest.seed);
  if (!(quest.attempts >= 1 && quest.attempts <= plan.attemptsPerSlot))
    flag('attempts', quest.attempts);
  const square =
    Array.isArray(quest.reg) &&
    quest.reg.length === n &&
    quest.reg.every(
      (row) =>
        Array.isArray(row) &&
        row.length === n &&
        row.every((cell) => Number.isInteger(cell) && cell >= 0 && cell < n),
    );
  if (!square) return [...problems, 'territories-shape'];
  if (new Set(quest.reg.flat()).size !== n) flag('territory-count');
  if (!sameJson(relabelTerritories(quest.reg), quest.reg)) flag('territory-labels');
  const guardians =
    Array.isArray(quest.sol) &&
    quest.sol.length === n &&
    new Set(quest.sol).size === n &&
    quest.sol.every((column) => Number.isInteger(column) && column >= 0 && column < n);
  if (!guardians) return [...problems, 'solution-shape'];
  if (new Set(quest.sol.map((column, row) => quest.reg[row][column])).size !== n)
    flag('solution-territories');
  if (quest.sol.some((column, row) => row && Math.abs(column - quest.sol[row - 1]) <= 1))
    flag('solution-touching');
  const proof = auditCandidate({ reg: quest.reg, sol: quest.sol });
  if (!proof.ok) flag('proof', proof.reason);
  else if (!sameJson(proof, quest.audit)) flag('proof-record');
  const rating = rateLogicalDifficulty(quest.reg, { trace: false });
  if (!rating.solved) flag('rating-unsolved');
  if (rating.score !== quest.logical?.score) flag('score-record', rating.score);
  if (Math.abs(rating.score - slot.target) > plan.difficulty.tolerance)
    flag('off-target', `${rating.score} for ${slot.target}`);
  if (quest.tier !== logicalDifficultyTier(rating.score)) flag('tier', quest.tier);
  return problems;
}

export async function auditChapters({
  chapters,
  root = EXPANSION_ROOT,
  deep = false,
  log = () => {},
}) {
  const reference = await referenceGrids(),
    last = Math.max(...chapters),
    signatures = new Map(reference.map((q) => [canonicalSignature(q.reg), q.id])),
    ids = new Set(reference.map((q) => q.id)),
    earlier = reference.filter((q) => q.reg.length === EXPANSION.size),
    profiles = new Map(),
    profile = (q) => {
      if (!profiles.has(q)) profiles.set(q, deductionProfile(q.reg));
      return profiles.get(q);
    },
    report = { deep, published: reference.length, chapters: [] };
  for (const chapter of EXPANSION.chapters) {
    if (chapter > last) break;
    const plan = chapterPlan(chapter),
      entry = { chapter, audited: chapters.includes(chapter), quests: 0, problems: [], pairs: 0 };
    for (let position = 1; position <= EXPANSION.positions; position++) {
      const data = readPosition(chapter, position, root),
        number = adventureNumber(chapter, position),
        where = `C${pad(chapter)} P${pad(position)}`;
      if (!data) {
        entry.problems.push(`${where}: missing file`);
        continue;
      }
      if (data.shortfall.length || data.quests.length !== 100)
        entry.problems.push(`${where}: ${data.quests.length} quests`);
      const motifs = new Set();
      data.quests.forEach((quest, index) => {
        const problems = entry.audited ? auditQuest(quest, { chapter, position, index, plan }) : [];
        if (ids.has(quest.id)) problems.push('id-reused');
        ids.add(quest.id);
        const signature = canonicalSignature(quest.reg);
        if (signatures.has(signature)) problems.push(`same-grid-as ${signatures.get(signature)}`);
        else signatures.set(signature, quest.id);
        const motif = solutionMotif(quest.sol);
        if (motifs.has(motif)) problems.push('guardian-layout-reused');
        motifs.add(motif);
        if (deep && entry.audited)
          for (const other of earlier) {
            entry.pairs++;
            const result = compareGrids(quest, other, {
              profileA: profile(quest),
              profileB: profile(other),
            });
            const neighbour =
              other.adventure === number &&
              (other.constellation === quest.constellation || other.slot === index - 1);
            if (result.kind !== 'distinct') problems.push(`${result.kind}-to ${other.id}`);
            else if (neighbour && result.combined >= plan.neighbourCombined)
              problems.push(`close-to-neighbour ${other.id}`);
          }
        earlier.push(quest);
        for (const problem of problems) entry.problems.push(`${quest.id}: ${problem}`);
      });
      entry.quests += data.quests.length;
      log(`${where}: ${data.quests.length} grids, ${entry.problems.length} problem(s) so far`);
    }
    report.chapters.push(entry);
  }
  report.ok = report.chapters.every((entry) => !entry.problems.length);
  return report;
}

// ---- chapter report ------------------------------------------------------------
const tally = (values) => {
  const out = {};
  for (const value of values) out[value] = (out[value] || 0) + 1;
  return out;
};
const sum = (values) => values.reduce((a, b) => a + b, 0);

export function chapterSummary(chapter, root = EXPANSION_ROOT) {
  const plan = chapterPlan(chapter),
    positions = [];
  for (let position = 1; position <= EXPANSION.positions; position++) {
    const data = readPosition(chapter, position, root);
    if (!data) continue;
    const scores = data.quests.map((q) => q.logical.score),
      attempts = data.quests.map((q) => q.attempts),
      closest = (key) => Math.max(0, ...data.quests.map((q) => q[key]?.combined ?? 0));
    positions.push({
      position,
      adventure: data.adventure,
      level:
        plan.difficulty.firstMedian +
        plan.difficulty.stepPerAdventure * (data.adventure - plan.firstAdventure),
      quests: data.quests.length,
      shortfall: data.shortfall.length,
      median: data.curve.median,
      minimum: Math.min(...scores),
      maximum: Math.max(...scores),
      tiers: tally(data.quests.map((q) => q.tier)),
      families: tally(data.quests.map((q) => q.family)),
      meanAttempts: Number((sum(attempts) / attempts.length).toFixed(2)),
      maxAttempts: Math.max(...attempts),
      candidates: data.stats.candidates,
      rejections: data.stats.rejections,
      closestPublished: Number(closest('closestReference').toFixed(3)),
      closestExpansion: Number(closest('closestChapter').toFixed(3)),
      longestHardRun: data.curve.longestHardRun,
      reliefs: data.curve.reliefs.length,
    });
  }
  return {
    schema: 'lumen-expansion-report-v1',
    chapter,
    builder: BUILDER_VERSION,
    seed: EXPANSION.seed,
    planDigest: planDigest(chapter),
    thresholds: SIMILARITY_THRESHOLDS,
    difficulty: plan.difficulty,
    quests: sum(positions.map((p) => p.quests)),
    positions,
  };
}

export function chapterMarkdown(summary, audit) {
  const row = (cells) => `| ${cells.join(' | ')} |`,
    pairs = (object) =>
      Object.entries(object)
        .map(([key, value]) => `${key} ${value}`)
        .join(', ') || '—',
    lines = [
      `# Grilles candidates — chapitre ${summary.chapter}`,
      '',
      `Statut : candidates, non publiées. ${summary.quests} grilles 8×8 dans ` +
        `${summary.positions.length} aventures. Graine ${summary.seed}, constructeur ` +
        `\`${summary.builder}\`, plan \`${summary.planDigest}\`.`,
      '',
      '## Audit indépendant',
      '',
    ];
  if (!audit) lines.push('Non exécuté pour ce rapport.');
  else {
    lines.push(
      `Chaque grille est relue depuis son fichier : forme, identifiant, graine, solution ` +
        `unique, résolution sans hypothèse par le moteur du jeu, score recalculé, écart à la ` +
        `cible, doublon sous huit symétries contre les ${audit.published} grilles publiées et ` +
        `toutes les grilles candidates précédentes.` +
        (audit.deep
          ? ` Comparaison complète paire à paire : ${audit.pairs} paires.`
          : ' Comparaison paire à paire non rejouée (option `--deep`).'),
      '',
      audit.problems.length
        ? `**${audit.problems.length} problème(s)** :`
        : `**0 problème sur ${audit.quests} grilles.**`,
      ...audit.problems.slice(0, 50).map((problem) => `- ${problem}`),
    );
  }
  lines.push(
    '',
    '## Difficulté par aventure',
    '',
    row([
      'Aventure',
      'Niveau visé',
      'Médiane',
      'Min',
      'Max',
      'Paliers',
      'Séries dures',
      'Respirations',
    ]),
    row(Array(8).fill('---')),
    ...summary.positions.map((p) =>
      row([
        p.position,
        p.level,
        p.median,
        p.minimum,
        p.maximum,
        pairs(p.tiers),
        p.longestHardRun,
        p.reliefs,
      ]),
    ),
    '',
    `Tolérance autour de la cible : ±${summary.difficulty.tolerance}. Plafond des pics : ` +
      `${summary.difficulty.peakCeiling}.`,
    '',
    '## Production',
    '',
    row([
      'Aventure',
      'Retenues',
      'Manquantes',
      'Candidates',
      'Essais moyens',
      'Essais max',
      'Rejets',
    ]),
    row(Array(7).fill('---')),
    ...summary.positions.map((p) =>
      row([
        p.position,
        p.quests,
        p.shortfall,
        p.candidates,
        p.meanAttempts,
        p.maxAttempts,
        pairs(p.rejections),
      ]),
    ),
    '',
    '## Proximité maximale',
    '',
    `Seuils : tracé ${summary.thresholds.layout}, combiné ${summary.thresholds.combined}. ` +
      'Une grille au-dessus du seuil est rejetée à la génération.',
    '',
    row(['Aventure', 'Familles', 'Plus proche publiée', 'Plus proche candidate']),
    row(Array(4).fill('---')),
    ...summary.positions.map((p) =>
      row([p.position, pairs(p.families), p.closestPublished, p.closestExpansion]),
    ),
    '',
  );
  return lines.join('\n');
}

function parseChapters(text) {
  const [first, last = first] = String(text).split('-').map(Number);
  return EXPANSION.chapters.filter((chapter) => chapter >= first && chapter <= last);
}

async function warm({ chapters, jobs, cache, from, to }) {
  const queue = chapters.flatMap((chapter) =>
    Array.from({ length: to - from + 1 }, (_, i) => adventureNumber(chapter, from + i)),
  );
  let failed = 0;
  const worker = async () => {
    for (let number = queue.shift(); number !== undefined; number = queue.shift()) {
      const code = await new Promise((resolve) =>
        spawn(
          process.execPath,
          [fileURLToPath(import.meta.url), 'warm-one', '--adventure', number, '--cache', cache],
          { stdio: 'inherit' },
        ).on('exit', resolve),
      );
      if (code) failed++;
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  if (failed) process.exitCode = 1;
}

function status(root = EXPANSION_ROOT) {
  for (const chapter of EXPANSION.chapters) {
    const cells = [];
    for (let position = 1; position <= EXPANSION.positions; position++) {
      let data = null;
      try {
        data = readPosition(chapter, position, root);
      } catch {
        cells.push('plan?');
        continue;
      }
      cells.push(
        !data ? '—' : data.shortfall.length ? `${data.quests.length}!` : String(data.quests.length),
      );
    }
    console.log(`C${pad(chapter)}  ${cells.join('  ')}`);
  }
}

async function cli() {
  const [command, ...args] = process.argv.slice(2),
    option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback),
    cache = option('--cache', null);
  if (command === 'generate') {
    for (const chapter of parseChapters(option('--chapter', option('--chapters', '3')))) {
      const result = await generateChapter({
        chapter,
        from: Number(option('--from', 1)),
        to: Number(option('--to', EXPANSION.positions)),
        cache,
        root: option('--root', EXPANSION_ROOT),
      });
      console.log(JSON.stringify(result));
      if (result.incomplete) {
        process.exitCode = 2;
        break;
      }
    }
  } else if (command === 'warm') {
    if (!cache) throw Error('warm needs --cache');
    await warm({
      chapters: parseChapters(option('--chapters', '3-10')),
      jobs: Number(option('--jobs', Math.max(1, os.cpus().length - 1))),
      from: Number(option('--from', 1)),
      to: Number(option('--to', EXPANSION.positions)),
      cache,
    });
  } else if (command === 'warm-one') {
    console.log(
      JSON.stringify(await warmAdventure({ number: Number(option('--adventure')), cache })),
    );
  } else if (command === 'status') status(option('--root', EXPANSION_ROOT));
  else if (command === 'audit' || command === 'report') {
    const root = option('--root', EXPANSION_ROOT),
      chapters = parseChapters(option('--chapter', option('--chapters', '3'))),
      audit = await auditChapters({
        chapters,
        root,
        deep: args.includes('--deep'),
        log: console.error,
      });
    if (command === 'report') {
      const out = option('--out', path.join(HERE, '..', 'docs', 'validation', 'expansion-grids'));
      fs.mkdirSync(out, { recursive: true });
      for (const chapter of chapters) {
        const summary = chapterSummary(chapter, root),
          entry = audit.chapters.find((item) => item.chapter === chapter),
          own = { ...entry, deep: audit.deep, published: audit.published },
          name = path.join(out, `chapter-${pad(chapter)}`);
        fs.writeFileSync(name + '.md', chapterMarkdown(summary, own));
        fs.writeFileSync(
          name + '.json',
          JSON.stringify({ ...summary, audit: own }, null, 1) + '\n',
        );
      }
    }
    console.log(
      JSON.stringify(
        audit.chapters.map(({ chapter, audited, quests, pairs, problems }) => ({
          chapter,
          audited,
          quests,
          pairs,
          problems: problems.length,
          first: problems.slice(0, 5),
        })),
      ),
    );
    if (!audit.ok) process.exitCode = 3;
  } else throw Error('Commands: generate, warm, status, audit, report');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await cli();
