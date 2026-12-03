// Silhouettes of the imaginary constellations (#1175, Jalon 3). Hand-drawn, independent
// of the puzzles, staging-only until Chapter II is published. Each figure is drawn as
// polylines on a 29 x 11 grid and projected into the frame the real-sky figures use
// (290 x 115, 12 px padding), so the same drawing code serves both chapters.
import source from '../../content/catalogue/chapter-ii-figures.json' with { type: 'json' };

if (source.schema !== 'lumen-chapter-figures-v1' || source.status !== 'staging-only')
  throw Error('chapter-ii-figures.json');

const px = (x) => Number((12 + (x - 1) * (266 / 27)).toFixed(2));
const py = (y) => Number((12 + (y - 0.5) * 9.1).toFixed(2));

// « 1,2 3,4; 3,4 5,6 » → stars (same coordinates, same star) and the lines between them.
export function figureFromStrokes(strokes) {
  const index = new Map();
  const pts = [];
  const edges = [];
  const seen = new Set();
  for (const stroke of String(strokes).split(';')) {
    let previous = null;
    for (const word of stroke.trim().split(/\s+/).filter(Boolean)) {
      const [x, y] = word.split(',').map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Invalid figure point ' + word);
      const key = x + ',' + y;
      if (!index.has(key)) {
        index.set(key, pts.length);
        pts.push([px(x), py(y)]);
      }
      const current = index.get(key);
      if (previous !== null && previous !== current) {
        const edge = Math.min(previous, current) + '-' + Math.max(previous, current);
        if (!seen.has(edge)) {
          seen.add(edge);
          edges.push([previous, current]);
        }
      }
      previous = current;
    }
  }
  return Object.freeze({ pts: Object.freeze(pts), edges: Object.freeze(edges), count: pts.length });
}

export const CHAPTER_II_FIGURE_ADVENTURES = Object.freeze(
  source.adventures.map((adventure) =>
    Object.freeze({
      id: adventure.id,
      displayName: adventure.displayName,
      shortDescription: adventure.shortDescription,
      constellations: Object.freeze(
        adventure.constellations.map((c) =>
          Object.freeze({ id: c.id, name: c.name, figure: figureFromStrokes(c.strokes) }),
        ),
      ),
    }),
  ),
);
const byId = new Map(
  CHAPTER_II_FIGURE_ADVENTURES.flatMap((a) => a.constellations.map((c) => [c.id, c.figure])),
);
// The figure of an imaginary constellation, or null.
export function imaginaryFigure(id) {
  return byId.get(id) ?? null;
}
