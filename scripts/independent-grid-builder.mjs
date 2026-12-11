// #1175: one grid per lineage. Every grid starts from its own random layout and
// is shaped alone towards a logical score; no grid is derived from another one,
// which is what produced the look-alike boards measured in the Real Sky.
// Offline tooling: deterministic for a given seed and BUILDER_VERSION.
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';
import { connected, generate, rng } from './generate-diverse-grids.mjs';
import { relabelTerritories } from './grid-similarity.mjs';

export const BUILDER_VERSION = 'lumen-independent-builder-v1';
const NEIGHBOURS = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]);

function findSolutions(reg, limit) {
  const n = reg.length,
    found = [],
    current = [];
  (function walk(row, columns, territories, previous) {
    if (found.length >= limit) return;
    if (row === n) {
      found.push([...current]);
      return;
    }
    for (let column = 0; column < n; column++) {
      const bit = 1 << column,
        territory = 1 << reg[row][column];
      if (columns & bit || territories & territory || (row && Math.abs(column - previous) <= 1))
        continue;
      current.push(column);
      walk(row + 1, columns | bit, territories | territory, column);
      current.pop();
    }
  })(0, 0, 0, -9);
  return found;
}

// A cell may leave its territory when at least two cells remain, still in one piece.
function canLeave(reg, row, column) {
  const n = reg.length,
    territory = reg[row][column],
    cells = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (reg[r][c] === territory && (r !== row || c !== column)) cells.push(r * n + c);
  if (cells.length < 2) return false;
  const seen = new Set([cells[0]]),
    todo = [cells[0]];
  while (todo.length) {
    const cell = todo.pop(),
      r = Math.floor(cell / n),
      c = cell % n;
    for (const [dy, dx] of NEIGHBOURS) {
      const y = r + dy,
        x = c + dx;
      if (y < 0 || x < 0 || y >= n || x >= n || reg[y][x] !== territory) continue;
      if (y === row && x === column) continue;
      if (!seen.has(y * n + x)) {
        seen.add(y * n + x);
        todo.push(y * n + x);
      }
    }
  }
  return seen.size === cells.length;
}

/**
 * Removes every other solution while keeping the intended one. A rival
 * solution has one guardian per territory, so moving one of its guardians'
 * cells into a neighbouring territory puts two of its guardians together.
 * Returns the number of cells moved, or -1 when the layout cannot be repaired.
 */
export function makeUnique(puzzle, random, maxRepairs = 200) {
  for (let repairs = 0; repairs <= maxRepairs; repairs++) {
    const found = findSolutions(puzzle.reg, 2);
    if (found.length === 1) return repairs;
    const rival = found.find((sol) => sol.some((column, row) => column !== puzzle.sol[row]));
    const moves = [];
    rival.forEach((column, row) => {
      if (puzzle.sol[row] === column || !canLeave(puzzle.reg, row, column)) return;
      for (const [dy, dx] of NEIGHBOURS) {
        const next = puzzle.reg[row + dy]?.[column + dx];
        if (next !== undefined && next !== puzzle.reg[row][column]) moves.push([row, column, next]);
      }
    });
    if (!moves.length) return -1;
    const [row, column, next] = moves[Math.floor(random() * moves.length)];
    puzzle.reg[row][column] = next;
  }
  return -1;
}

const bitCount = (value) => {
  let count = 0;
  for (; value; value &= value - 1) count++;
  return count;
};

/**
 * Whether the in-game hint engine can finish the grid: the fixed point of the
 * rules `proofEngine` explains (a single remaining cell, a territory confined
 * to one line, two or three territories confined to as many lines). These
 * eliminations are sound and order-independent, so this is the same answer as
 * replaying `proofEngine`, without its per-step cost. The pipeline still replays
 * the real engine on every retained grid.
 */
export function hintSolvable(reg) {
  const n = reg.length,
    open = Array.from({ length: n }, () => Array(n).fill(true)),
    rowDone = Array(n).fill(false),
    columnDone = Array(n).fill(false),
    territoryDone = Array(n).fill(false);
  let placed = 0;
  const place = (row, column) => {
    rowDone[row] = columnDone[column] = territoryDone[reg[row][column]] = true;
    placed++;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (
          r === row ||
          c === column ||
          reg[r][c] === reg[row][column] ||
          (Math.abs(r - row) <= 1 && Math.abs(c - column) <= 1)
        )
          open[r][c] = false;
  };
  const single = () => {
    const count = Array(n).fill(0),
      last = Array(n);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (open[r][c]) {
          count[reg[r][c]]++;
          last[reg[r][c]] = [r, c];
        }
    for (let g = 0; g < n; g++)
      if (!territoryDone[g]) {
        if (!count[g]) return null;
        if (count[g] === 1) return last[g];
      }
    for (let r = 0; r < n; r++)
      if (!rowDone[r]) {
        const columns = open[r].flatMap((free, c) => (free ? [c] : []));
        if (!columns.length) return null;
        if (columns.length === 1) return [r, columns[0]];
      }
    for (let c = 0; c < n; c++)
      if (!columnDone[c]) {
        const rows = open.flatMap((line, r) => (line[c] ? [r] : []));
        if (!rows.length) return null;
        if (rows.length === 1) return [rows[0], c];
      }
    return undefined;
  };
  const reserve = () => {
    const rows = Array(n).fill(0),
      columns = Array(n).fill(0);
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (open[r][c]) {
          rows[reg[r][c]] |= 1 << r;
          columns[reg[r][c]] |= 1 << c;
        }
    const pending = [];
    for (let g = 0; g < n; g++) if (!territoryDone[g]) pending.push(g);
    const clear = (lines, byRow, group) => {
      let changed = false;
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (open[r][c] && (lines >> (byRow ? r : c)) & 1 && !((group >> reg[r][c]) & 1)) {
            open[r][c] = false;
            changed = true;
          }
      return changed;
    };
    for (let size = 1; size <= 3; size++) {
      const chosen = [];
      const visit = (start) => {
        if (chosen.length === size) {
          let rowMask = 0,
            columnMask = 0,
            group = 0;
          for (const g of chosen) {
            rowMask |= rows[g];
            columnMask |= columns[g];
            group |= 1 << g;
          }
          return (
            (bitCount(columnMask) === size && clear(columnMask, false, group)) ||
            (bitCount(rowMask) === size && clear(rowMask, true, group))
          );
        }
        for (let i = start; i < pending.length; i++) {
          chosen.push(pending[i]);
          if (visit(i + 1)) return true;
          chosen.pop();
        }
        return false;
      };
      if (visit(0)) return true;
    }
    return false;
  };
  while (placed < n) {
    const cell = single();
    if (cell === null) return false;
    if (cell) place(...cell);
    else if (!reserve()) return false;
  }
  return true;
}

/** Measured shape of a layout, independent of how it was built. */
export function layoutFeatures(reg) {
  const n = reg.length,
    sizes = Array(n).fill(0);
  let boundaries = 0;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      sizes[reg[r][c]]++;
      if (c && reg[r][c - 1] !== reg[r][c]) boundaries++;
      if (r && reg[r - 1][c] !== reg[r][c]) boundaries++;
    }
  const largestShare = Math.max(...sizes) / (n * n),
    // 0 when every boundary is as short as n equal blocks allow, 1 when every edge is a boundary.
    intricacy = boundaries / (2 * n * (n - 1));
  const shape =
    largestShare >= 0.34
      ? 'dominante'
      : largestShare <= 0.2
        ? 'équilibrée'
        : intricacy >= 0.5
          ? 'entrelacée'
          : 'contrastée';
  return {
    shape,
    largestShare: Number(largestShare.toFixed(3)),
    smallest: Math.min(...sizes),
    boundaries,
    intricacy: Number(intricacy.toFixed(3)),
  };
}

// Growth profiles of #340, with how far one territory may spread while the
// grid is shaped, so that the families keep different silhouettes.
export const LINEAGE_FAMILIES = Object.freeze({
  classic: 0.4,
  hybrid: 0.4,
  serpentine: 0.34,
  mosaic: 0.3,
  balanced: 0.24,
});

/**
 * Builds one independent grid aimed at `target` (logic-v1 score). Returns the
 * closest grid reached, with `reached` telling whether it is within
 * `tolerance`; null when no playable start was found.
 */
// The logic-v1 replay scans territories in name order, so a layout is always
// rated under the names it will be stored with.
const rate = (reg) => rateLogicalDifficulty(relabelTerritories(reg), { trace: false });

export function buildLineage({
  size,
  family,
  seed,
  target,
  tolerance = 4,
  maxEvaluations = 6000,
  maxStarts = 60,
}) {
  if (!(family in LINEAGE_FAMILIES)) throw Error('Unknown lineage family: ' + family);
  if (!Number.isSafeInteger(seed) || seed < 0) throw Error('Seed must be a non-negative integer');
  if (!Number.isFinite(target) || target <= 0) throw Error('Target must be a positive score');
  const random = rng(seed),
    n = size,
    limit = Math.max(2, Math.round(n * n * LINEAGE_FAMILIES[family]));
  let puzzle = null,
    current = null,
    starts = 0;
  while (!puzzle && starts < maxStarts) {
    starts++;
    const start = generate(n, family, random);
    if (!start || makeUnique(start, random) < 0 || !connected(start.reg)) continue;
    if (!hintSolvable(start.reg)) continue;
    const rating = rate(start.reg);
    if (!rating.solved) continue;
    puzzle = start;
    current = rating;
  }
  if (!puzzle) return null;
  const sizes = Array(n).fill(0);
  for (const row of puzzle.reg) for (const territory of row) sizes[territory]++;
  const gap = (rating) => Math.abs(rating.score - target);
  let evaluations = 0,
    draws = 0;
  while (
    evaluations < maxEvaluations &&
    gap(current) > tolerance &&
    draws++ < maxEvaluations * 40
  ) {
    const row = Math.floor(random() * n),
      column = Math.floor(random() * n);
    if (puzzle.sol[row] === column) continue;
    const from = puzzle.reg[row][column],
      options = NEIGHBOURS.map(([dy, dx]) => puzzle.reg[row + dy]?.[column + dx]).filter(
        (territory) => territory !== undefined && territory !== from && sizes[territory] < limit,
      );
    if (!options.length || !canLeave(puzzle.reg, row, column)) continue;
    const to = options[Math.floor(random() * options.length)];
    puzzle.reg[row][column] = to;
    evaluations++;
    // Sound eliminations down to a full placement also prove the solution unique.
    const rating = hintSolvable(puzzle.reg) ? rate(puzzle.reg) : null;
    if (rating?.solved && gap(rating) <= gap(current)) {
      current = rating;
      sizes[from]--;
      sizes[to]++;
    } else puzzle.reg[row][column] = from;
  }
  const reg = relabelTerritories(puzzle.reg);
  return {
    size: n,
    family,
    seed,
    target,
    reached: gap(current) <= tolerance,
    starts,
    evaluations,
    reg,
    sol: puzzle.sol,
    logical: rate(reg),
    features: layoutFeatures(reg),
  };
}
