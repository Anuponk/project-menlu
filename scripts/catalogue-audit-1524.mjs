// #1524 · Audit hors ligne de toutes les grilles que le jeu livre, verrouillées comprises.
// Lecture seule : aucune quête n'est modifiée. Le solveur est écrit ici, sans rien prendre
// aux générateurs, pour ne pas répéter une de leurs erreurs.
//   node scripts/catalogue-audit-1524.mjs                          tout, puis le résumé
//   … --state FICHIER [--batch N]   par lots : relancer la même commande reprend où on en est
//   … --write                       met à jour docs/validation/catalogue-1524.json
//   … --budget N                    essais par grille avant de déclarer un calcul interrompu
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { rateLogicalDifficulty, LOGICAL_RATING_VERSION } from '../src/game/logical-difficulty.js';
import { canonicalSignature, SQUARE_SYMMETRIES, transformGrid } from './grid-similarity.mjs';

export const AUDIT_VERSION = 'lumen-catalogue-audit-1524-v2';
export const DEFAULT_BUDGET = 2_000_000;

const median = (values) => {
  const list = [...values].sort((a, b) => a - b), half = list.length >> 1;
  return list.length % 2 ? list[half] : (list[half - 1] + list[half]) / 2;
};
// ---- une grille ---------------------------------------------------------------
/** Défauts de forme et de règles d'une grille et de sa solution enregistrée. */
export function ruleProblems({ reg, sol, size }) {
  const n = Array.isArray(reg) ? reg.length : 0;
  if (n < 4 || reg.some((row) => !Array.isArray(row) || row.length !== n)) return ['grille non carrée'];
  const problems = [];
  if (size !== undefined && size !== n) problems.push('taille annoncée différente');
  const cells = new Map();
  reg.forEach((row, r) => row.forEach((id, c) => cells.set(id, [...(cells.get(id) ?? []), r * n + c])));
  if (cells.size !== n || [...cells.keys()].some((id) => !Number.isInteger(id) || id < 0 || id >= n)) problems.push('nombre de territoires différent de la taille');
  for (const list of cells.values()) {
    const left = new Set(list), queue = [list[0]];
    left.delete(list[0]);
    while (queue.length) {
      const cell = queue.pop(), c = cell % n;
      for (const next of [cell - n, cell + n, ...(c ? [cell - 1] : []), ...(c < n - 1 ? [cell + 1] : [])]) if (left.delete(next)) queue.push(next);
    }
    if (left.size) { problems.push('territoire en plusieurs morceaux'); break; }
  }
  if (!Array.isArray(sol) || sol.length !== n || sol.some((c) => !Number.isInteger(c) || c < 0 || c >= n)) return [...problems, 'solution enregistrée mal formée'];
  if (new Set(sol).size !== n) problems.push('solution : deux gardiens dans une colonne');
  if (new Set(sol.map((c, r) => reg[r][c])).size !== n) problems.push('solution : deux gardiens dans un territoire');
  if (sol.some((c, r) => r && Math.abs(c - sol[r - 1]) <= 1)) problems.push('solution : deux gardiens se touchent');
  return problems;
}

/** Compte les solutions jusqu'à deux. `complete: false` : arrêt au budget, rien n'est prouvé. */
export function countSolutions(reg, budget = DEFAULT_BUDGET) {
  const n = reg.length, columns = Array(n).fill(false), territories = new Map(), current = [], found = [];
  let steps = 0, complete = true;
  const place = (r) => {
    if (r === n) return void found.push([...current]);
    for (let c = 0; c < n && found.length < 2; c++) {
      if (++steps > budget) return void (complete = false);
      const id = reg[r][c];
      if (columns[c] || territories.get(id) || (r && Math.abs(c - current[r - 1]) <= 1)) continue;
      columns[c] = true; territories.set(id, true); current.push(c);
      place(r + 1);
      columns[c] = false; territories.set(id, false); current.pop();
      if (!complete) return;
    }
  };
  place(0);
  return { solutions: found, complete: complete || found.length > 1, steps };
}

/**
 * Difficulté d'une grille : la médiane du score lumen-logic-v1 sous les huit symétries. Le score
 * d'une seule orientation dépend de l'ordre dans lequel le programme lit les lignes : deux
 * grilles identiques à un miroir près peuvent différer de plus de cent points.
 */
export function fairDifficulty(reg) {
  const scores = SQUARE_SYMMETRIES.map((symmetry) => rateLogicalDifficulty(transformGrid(reg, symmetry), { trace: false }).score);
  return { fair: Math.round(median(scores) * 1000) / 1000, range: Math.round((Math.max(...scores) - Math.min(...scores)) * 1000) / 1000 };
}

/** Résultat d'une grille : `anomalies` est prouvé, `interrupted` ne l'est pas. */
export function auditGrid(grid, { budget = DEFAULT_BUDGET } = {}) {
  const anomalies = ruleProblems(grid);
  if (anomalies.includes('grille non carrée')) return { anomalies, interrupted: false };
  const { solutions, complete, steps } = countSolutions(grid.reg, budget);
  if (solutions.length > 1) anomalies.push('plusieurs solutions');
  else if (complete && !solutions.length) anomalies.push('aucune solution');
  else if (complete && JSON.stringify(solutions[0]) !== JSON.stringify(grid.sol)) anomalies.push('solution enregistrée différente de la vraie');
  let score = null, solved = false, fairness = { fair: null, range: null };
  if (!anomalies.some((name) => name.startsWith('nombre de territoires'))) {
    const rating = rateLogicalDifficulty(grid.reg, { trace: false });
    solved = rating.solved;
    score = rating.score;
    fairness = fairDifficulty(grid.reg);
    if (solved && JSON.stringify(rating.solution) !== JSON.stringify(grid.sol)) anomalies.push('déduction contraire à la solution');
  }
  return { anomalies, interrupted: !complete, steps, score, ...fairness, solved, signature: createHash('sha256').update(canonicalSignature(grid.reg)).digest('hex').slice(0, 20) };
}

// ---- tout le catalogue --------------------------------------------------------
/** Groupes de grilles identiques, à une rotation ou un miroir et aux couleurs près. */
export function duplicateGroups(entries) {
  const groups = new Map();
  for (const entry of entries) if (entry.signature) groups.set(entry.signature, [...(groups.get(entry.signature) ?? []), entry]);
  return [...groups.values()].filter((group) => new Set(group.map((entry) => entry.id)).size > 1).map((group) => {
    const places = group.map((entry) => entry.ordinal).sort((a, b) => a - b);
    return { quests: group.map((entry) => entry.id), ordinals: places, closest: Math.min(...places.slice(1).map((place, index) => place - places[index])) };
  }).sort((a, b) => a.closest - b.closest || a.ordinals[0] - b.ordinals[0]);
}

const round = (value) => Math.round(value * 10) / 10;

export const BREAK_RULE = Object.freeze({ window: 5, deviations: 3.5, minimum: 20, step: 20, edge: 10 });
/**
 * Ruptures de difficulté dans l'ordre du jeu, contre ce que le joueur peut attendre :
 * - chapitre I, sans rythme commun : la médiane des cinq quêtes d'avant et des cinq d'après,
 *   dans la même aventure ;
 * - chapitres II et suivants, bâtis sur un même rythme en vagues : la médiane de la même place
 *   dans l'aventure de même rang des autres chapitres.
 * L'écart normal est mesuré sur le chapitre (médiane des écarts absolus) ; une rupture dépasse
 * 3,5 fois cet écart et 20 points.
 */
export function difficultyBreaks(entries, rule = BREAK_RULE) {
  const chapters = new Map();
  for (const entry of entries) if (entry.fair !== null && entry.solved) chapters.set(entry.chapter, [...(chapters.get(entry.chapter) ?? []), entry]);
  const breaks = [], steps = [], spread = {}, waves = new Map(), slots = new Map();
  for (const [chapter, list] of chapters) {
    if (chapter < 2) continue;
    const order = [...new Set(list.map((entry) => entry.packId))], places = {};
    for (const entry of list) {
      const slot = order.indexOf(entry.packId) + '/' + (places[entry.packId] = (places[entry.packId] ?? 0) + 1);
      slots.set(entry, slot);
      waves.set(slot, [...(waves.get(slot) ?? []), entry]);
    }
  }
  for (const [chapter, list] of chapters) {
    const gaps = list.map((entry, index) => {
      const same = waves.get(slots.get(entry))?.filter((other) => other !== entry) ?? [];
      if (same.length >= 3) return entry.fair - median(same.map((other) => other.fair));
      const near = list.slice(Math.max(0, index - rule.window), index + rule.window + 1).filter((other) => other !== entry && other.packId === entry.packId);
      return near.length ? entry.fair - median(near.map((other) => other.fair)) : 0;
    });
    const usual = 1.4826 * median(gaps.map(Math.abs)), limit = Math.max(rule.minimum, rule.deviations * usual);
    spread[chapter] = { usual: round(usual), limit: round(limit), largest: round(Math.max(...gaps.map(Math.abs))) };
    list.forEach((entry, index) => {
      if (Math.abs(gaps[index]) > limit) breaks.push({ id: entry.id, ordinal: entry.ordinal, chapter, label: entry.label ?? null, kind: gaps[index] > 0 ? 'pic' : 'creux', score: round(entry.fair), range: round(entry.range), gap: round(gaps[index]) });
    });
  }
  const packs = new Map();
  for (const list of chapters.values()) for (const entry of list) packs.set(entry.packId, [...(packs.get(entry.packId) ?? []), entry]);
  const ordered = [...packs].map(([packId, list]) => ({ packId, chapter: list[0].chapter, first: median(list.slice(0, rule.edge).map((e) => e.fair)), last: median(list.slice(-rule.edge).map((e) => e.fair)), middle: median(list.map((e) => e.fair)) }));
  for (let i = 1; i < ordered.length; i++) {
    const gap = ordered[i].middle - ordered[i - 1].middle;
    if (Math.abs(gap) > rule.step) steps.push({ from: ordered[i - 1].packId, to: ordered[i].packId, chapterChange: ordered[i].chapter !== ordered[i - 1].chapter, gap: round(gap) });
  }
  // A break met early, and a peak rather than a dip, costs the most players.
  const weight = (entry) => (entry.ordinal <= 100 ? 1000 : entry.ordinal <= 880 ? 500 : 0) + (entry.kind === 'pic' ? 200 : 0) + Math.abs(entry.gap);
  breaks.sort((a, b) => weight(b) - weight(a) || a.ordinal - b.ordinal);
  return { rule, spread, breaks, steps };
}

export async function deliveredCatalogue() {
  const { canonicalQuestList, canonicalQuestListForRevision } = await import('../src/campaign/canonical-quests.js');
  const { CONTENT_PACKS, EXPANSION_CONTENT } = await import('../src/campaign/content.js');
  const chapterOf = (packId) => (/^expansion-c(\d+)/.exec(packId) ? Number(/^expansion-c(\d+)/.exec(packId)[1]) : packId.startsWith('imaginary-') ? 2 : 1);
  const quests = canonicalQuestList(), current = quests.map((quest) => ({ quest, id: quest.id, ordinal: quest.ordinal, packId: quest.packId, chapter: chapterOf(quest.packId), revision: quest.gridRevision ?? 0, label: quest.difficulty?.label ?? null, recorded: quest.logical?.score ?? null }));
  const now = new Map(quests.map((quest) => [quest.id, JSON.stringify(quest.reg)])), seen = new Set(), former = [];
  for (const revision of [0, 1, 2, 3])
    for (const quest of canonicalQuestListForRevision(revision)) {
      const grid = quest.id + JSON.stringify(quest.reg);
      if (now.get(quest.id) === JSON.stringify(quest.reg) || seen.has(grid)) continue;
      seen.add(grid);
      former.push({ quest, id: quest.id, ordinal: quest.ordinal, packId: quest.packId, chapter: chapterOf(quest.packId), revision: quest.gridRevision ?? 0 });
    }
  return { current, former, packs: CONTENT_PACKS, chapters: EXPANSION_CONTENT.numbers };
}

/** Résultats déjà calculés, un par ligne. Une ligne coupée par un arrêt est ignorée et refaite. */
export function openState(file, budget) {
  const done = new Map(), head = AUDIT_VERSION + '|' + LOGICAL_RATING_VERSION;
  if (file && fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split('\n')) {
      try {
        const { key, head: written, result } = JSON.parse(line);
        // An interrupted computation is tried again as soon as the budget is larger.
        if (written === head && !(result.interrupted && result.budget < budget)) done.set(key, result);
      } catch { /* cut line */ }
    }
    if (text && !text.endsWith('\n')) fs.appendFileSync(file, '\n');
  }
  return {
    key: ({ reg, sol, size }) => createHash('sha256').update(JSON.stringify([reg, sol, size])).digest('hex').slice(0, 24),
    get: (key) => done.get(key),
    set(key, result) {
      const kept = result.interrupted ? { ...result, budget } : result;
      done.set(key, kept);
      if (file) fs.appendFileSync(file, JSON.stringify({ key, head, result: kept }) + '\n');
    },
  };
}

export function auditAll(entries, { state = openState(null), budget = DEFAULT_BUDGET, batch = Infinity, log = () => {} } = {}) {
  let computed = 0;
  const pending = [], results = [];
  for (const entry of entries) {
    const key = state.key(entry.quest);
    let result = state.get(key);
    if (!result) {
      if (computed >= batch) { pending.push(entry.id); continue; }
      result = auditGrid(entry.quest, { budget });
      state.set(key, result);
      if (++computed % 1000 === 0) log(computed + ' grilles calculées');
    }
    const { quest, ...identity } = entry;
    results.push({ ...identity, size: quest.reg.length, ...result });
  }
  return { results, pending, computed };
}

const tally = (values) => values.reduce((counts, value) => ({ ...counts, [value]: (counts[value] ?? 0) + 1 }), {});

export function report({ current, former, packs }) {
  const anomalies = (list) => list.filter((entry) => entry.anomalies.length).map(({ id, ordinal, revision, anomalies: found }) => ({ id, ordinal, revision, anomalies: found }));
  const identical = (list) => { const ids = tally(list.map((entry) => entry.id)); return Object.keys(ids).filter((id) => ids[id] > 1); };
  const difficulty = difficultyBreaks(current);
  return {
    schema: AUDIT_VERSION, rating: LOGICAL_RATING_VERSION,
    inventory: {
      quests: current.length, adventures: new Set(current.map((entry) => entry.packId)).size, sizes: tally(current.map((entry) => entry.size)),
      chapters: tally(current.map((entry) => entry.chapter)),
      missing: packs.filter((pack) => !current.some((entry) => entry.packId === pack.id)).map((pack) => pack.id),
      repeatedIds: identical(current), brokenOrder: current.filter((entry, index) => entry.ordinal !== index + 1).map((entry) => entry.id),
      formerBoards: former.length,
    },
    anomalies: anomalies(current), interrupted: current.filter((entry) => entry.interrupted).map((entry) => entry.id),
    formerAnomalies: anomalies(former), formerInterrupted: former.filter((entry) => entry.interrupted).map((entry) => entry.id),
    duplicates: duplicateGroups(current),
    beyondRules: current.filter((entry) => !entry.solved && !entry.anomalies.length).map((entry) => entry.id),
    scoreDrift: current.filter((entry) => entry.recorded !== null && entry.recorded !== entry.score).map((entry) => entry.id),
    orientation: { medianRange: round(median(current.map((entry) => entry.range))), largestRange: round(Math.max(...current.map((entry) => entry.range))) },
    difficulty,
  };
}

async function main(args) {
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const budget = Number(option('--budget') ?? DEFAULT_BUDGET), batch = Number(option('--batch') ?? Infinity);
  if (!(budget > 0) || !(batch > 0)) throw Error('--budget et --batch attendent un nombre positif');
  const catalogue = await deliveredCatalogue(), state = openState(option('--state'), budget), log = (line) => console.error(line);
  const { results, pending, computed } = auditAll([...catalogue.current, ...catalogue.former], { state, budget, batch, log });
  if (pending.length) {
    console.log(`Lot terminé : ${computed} grilles calculées, ${pending.length} restantes. Relancer la même commande pour continuer.`);
    return;
  }
  const result = report({ current: results.slice(0, catalogue.current.length), former: results.slice(catalogue.current.length), packs: catalogue.packs });
  if (args.includes('--write')) fs.writeFileSync('docs/validation/catalogue-1524.json', JSON.stringify(result, null, 1) + '\n');
  const { inventory, difficulty } = result;
  console.log(JSON.stringify({ inventory, anomalies: result.anomalies.length, interrupted: result.interrupted.length, formerAnomalies: result.formerAnomalies.length, formerInterrupted: result.formerInterrupted.length, duplicates: result.duplicates.length, beyondRules: result.beyondRules.length, scoreDrift: result.scoreDrift.length, orientation: result.orientation, spread: difficulty.spread, breaks: difficulty.breaks.length, byKind: tally(difficulty.breaks.map((entry) => entry.chapter + ' ' + entry.kind)), steps: difficulty.steps, first: difficulty.breaks.slice(0, 25) }, null, 1));
  if (result.anomalies.length || inventory.missing.length || inventory.repeatedIds.length || inventory.brokenOrder.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
