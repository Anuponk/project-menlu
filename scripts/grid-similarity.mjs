// #1175: catalogue-level similarity between territory grids, offline only.
// A grid is "the same experience" as another when a square symmetry and a
// renaming of territories map one onto the other; it is a near-duplicate when
// that mapping only leaves a few cells, guardians or deductions apart.
// Nothing here is imported by the player runtime.
import { rateLogicalDifficulty } from '../src/game/logical-difficulty.js';

/** The eight symmetries of a square, as [row, column] -> [row, column]. */
export const SQUARE_SYMMETRIES = Object.freeze([
  { id: 'identity', map: (r, c) => [r, c] },
  { id: 'rotate-90', map: (r, c, n) => [c, n - 1 - r] },
  { id: 'rotate-180', map: (r, c, n) => [n - 1 - r, n - 1 - c] },
  { id: 'rotate-270', map: (r, c, n) => [n - 1 - c, r] },
  { id: 'mirror-columns', map: (r, c, n) => [r, n - 1 - c] },
  { id: 'mirror-rows', map: (r, c, n) => [n - 1 - r, c] },
  { id: 'transpose', map: (r, c) => [c, r] },
  { id: 'anti-transpose', map: (r, c, n) => [n - 1 - c, n - 1 - r] },
]);

function assertSquare(reg) {
  const n = reg?.length;
  if (!Number.isInteger(n) || n < 2 || reg.some((row) => !Array.isArray(row) || row.length !== n))
    throw Error('Territory matrix must be square');
  return n;
}

/** Territory names by first appearance in reading order: colours carry no meaning. */
export function relabelTerritories(reg) {
  const ids = new Map();
  return reg.map((row) =>
    row.map((value) => {
      if (!ids.has(value)) ids.set(value, ids.size);
      return ids.get(value);
    }),
  );
}

export function transformGrid(reg, symmetry) {
  const n = assertSquare(reg),
    out = Array.from({ length: n }, () => Array(n));
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const [y, x] = symmetry.map(r, c, n);
      out[y][x] = reg[r][c];
    }
  return out;
}

/** `sol` holds one guardian column per row; the image keeps that representation. */
export function transformSolution(sol, symmetry) {
  const n = sol.length,
    out = Array(n);
  sol.forEach((c, r) => {
    const [y, x] = symmetry.map(r, c, n);
    out[y] = x;
  });
  return out;
}

const key = (reg) => reg.map((row) => row.join(',')).join(',');

/**
 * The same canonical signature as `signature()` in generate-diverse-grids.mjs
 * (the smallest relabelled image over the eight symmetries), with the image
 * itself, so that a deduction profile can be read on one fixed orientation.
 */
export function canonicalGrid(reg) {
  assertSquare(reg);
  let best = null;
  for (const symmetry of SQUARE_SYMMETRIES) {
    const image = relabelTerritories(transformGrid(reg, symmetry)),
      signature = key(image);
    if (!best || signature < best.signature)
      best = { signature, reg: image, symmetry: symmetry.id };
  }
  return best;
}

export const canonicalSignature = (reg) => canonicalGrid(reg).signature;
/** Same cells and same territories up to their names, without any symmetry. */
export const exactSignature = (reg) => key(relabelTerritories(reg));

// Largest number of cells two partitions can share once territories are
// paired one-to-one: an assignment problem over at most ten territories.
function bestOverlap(a, b, n) {
  const overlap = new Int16Array(n * n);
  for (let i = 0; i < a.length; i++) overlap[a[i] * n + b[i]]++;
  const size = 1 << n,
    best = new Int16Array(size).fill(-1);
  best[0] = 0;
  for (let mask = 0; mask < size; mask++) {
    if (best[mask] < 0) continue;
    let row = 0;
    for (let bits = mask; bits; bits &= bits - 1) row++;
    if (row === n) continue;
    for (let column = 0; column < n; column++) {
      const bit = 1 << column;
      if (mask & bit) continue;
      const value = best[mask] + overlap[row * n + column];
      if (value > best[mask | bit]) best[mask | bit] = value;
    }
  }
  return best[size - 1];
}

/**
 * How far apart two grids of the same size are after the best alignment among
 * the eight symmetries. `cells` is the number of cells that would have to
 * change territory for the layouts to coincide; `guardians` the number of
 * guardians standing on the same cell in that alignment.
 */
export function alignGrids(a, b) {
  const n = assertSquare(a.reg);
  if (assertSquare(b.reg) !== n) throw Error('Grids of different sizes cannot be aligned');
  const left = relabelTerritories(a.reg).flat();
  let best = null;
  for (const symmetry of SQUARE_SYMMETRIES) {
    const right = relabelTerritories(transformGrid(b.reg, symmetry)).flat(),
      cells = n * n - bestOverlap(left, right, n);
    let guardians = null;
    if (a.sol && b.sol) {
      const image = transformSolution(b.sol, symmetry);
      guardians = a.sol.filter((column, row) => image[row] === column).length;
    }
    if (
      !best ||
      cells < best.cells ||
      (cells === best.cells && (guardians ?? 0) > (best.guardians ?? 0))
    )
      best = { cells, guardians, symmetry: symmetry.id };
  }
  return best;
}

const PROFILE_AXES = Object.freeze([
  'locked',
  'adjacency',
  'pair',
  'triple',
  'deductionsBeforeFirst',
  'firstPlacementDepth',
  'dependencyDepth',
]);

/**
 * Entry point, chain and techniques of the logic-v1 replay, read on the
 * canonical orientation so that a mirrored grid has the profile of its source.
 */
export function deductionProfile(reg) {
  const rating = rateLogicalDifficulty(canonicalGrid(reg).reg, { trace: false });
  return Object.freeze({
    solved: rating.solved,
    score: rating.score,
    locked: rating.rules.locked || 0,
    adjacency: rating.rules.adjacency || 0,
    pair: rating.rules.pair || 0,
    triple: rating.rules.triple || 0,
    deductionsBeforeFirst: rating.deductionsBeforeFirst,
    firstPlacementDepth: rating.firstPlacementDepth ?? 0,
    dependencyDepth: rating.dependencyDepth,
  });
}

/** Weighted Jaccard (Ružička) similarity of two profiles, in [0, 1]. */
export function profileSimilarity(a, b) {
  let shared = 0,
    total = 0;
  for (const axis of PROFILE_AXES) {
    shared += Math.min(a[axis], b[axis]);
    total += Math.max(a[axis], b[axis]);
  }
  return total ? shared / total : 1;
}

/**
 * Calibrated on the Real Sky catalogue (docs/validation/catalogue-diversity-1175.md).
 * Do not relax these to fill a quota: improve the generator instead.
 */
export const SIMILARITY_THRESHOLDS = Object.freeze({
  // A layout that keeps three cells out of four after the best alignment is
  // the same picture, whatever the solution does.
  layout: 0.75,
  // Otherwise the three axes together must stay under this weighted score.
  combined: 0.75,
  weights: Object.freeze({ layout: 0.6, guardians: 0.25, profile: 0.15 }),
});

export function compareGrids(
  a,
  b,
  { profileA, profileB, thresholds = SIMILARITY_THRESHOLDS } = {},
) {
  const n = a.reg.length,
    alignment = alignGrids(a, b),
    layout = 1 - alignment.cells / (n * n),
    guardians = alignment.guardians === null ? 0 : alignment.guardians / n,
    profile = profileSimilarity(
      profileA ?? deductionProfile(a.reg),
      profileB ?? deductionProfile(b.reg),
    ),
    { weights } = thresholds,
    combined = weights.layout * layout + weights.guardians * guardians + weights.profile * profile;
  const kind =
    alignment.cells === 0
      ? alignment.symmetry === 'identity'
        ? 'exact'
        : 'symmetric'
      : layout >= thresholds.layout || combined >= thresholds.combined
        ? 'near'
        : 'distinct';
  return {
    kind,
    symmetry: alignment.symmetry,
    differingCells: alignment.cells,
    sharedGuardians: alignment.guardians,
    layout: Number(layout.toFixed(4)),
    guardians: Number(guardians.toFixed(4)),
    profile: Number(profile.toFixed(4)),
    combined: Number(combined.toFixed(4)),
  };
}
