// Drawings of the constellations of chapters III to X (#1266). Pure functions over the
// compact figures of content/catalogue/expansion/chapter-NN-figures.json: nothing here
// loads a file, grants progress or knows a player. A drawing is revealed in ten steps,
// one per quest of its constellation; what is not revealed yet is never returned, so a
// caller cannot leak it through the DOM.

export const EXPANSION_FIGURES_SCHEMA = 'lumen-expansion-figures-v1';
export const REVEAL_STEPS = 10;

const whole = (value) => Number.isInteger(value);

// { id, principal, stars: [x, y, size, step, …], segments: [from, to, step, …] } →
// { id, principal, stars: [{ x, y, size, step }], segments: [{ from, to, step }] }.
// Coordinates stay in thousandths of a square frame, origin top left.
export function decodeExpansionFigure(entry) {
  if (
    !entry ||
    typeof entry.id !== 'string' ||
    !Array.isArray(entry.stars) ||
    !Array.isArray(entry.segments) ||
    entry.stars.length % 4 ||
    entry.segments.length % 3 ||
    !entry.stars.every(whole) ||
    !entry.segments.every(whole)
  )
    throw Error('expansion-figure');
  const stars = [];
  for (let i = 0; i < entry.stars.length; i += 4) {
    const [x, y, size, step] = entry.stars.slice(i, i + 4);
    if (x < 0 || x > 1000 || y < 0 || y > 1000 || size <= 0 || step < 1 || step > REVEAL_STEPS)
      throw Error('expansion-figure-star:' + entry.id);
    stars.push(Object.freeze({ x, y, size: size / 100, step }));
  }
  const segments = [];
  for (let i = 0; i < entry.segments.length; i += 3) {
    const [from, to, step] = entry.segments.slice(i, i + 3);
    if (
      from === to ||
      !stars[from] ||
      !stars[to] ||
      step > REVEAL_STEPS ||
      step < Math.max(stars[from].step, stars[to].step)
    )
      throw Error('expansion-figure-line:' + entry.id);
    segments.push(Object.freeze({ from, to, step }));
  }
  if (!stars[entry.principal]) throw Error('expansion-figure-principal:' + entry.id);
  return Object.freeze({
    id: entry.id,
    principal: entry.principal,
    stars: Object.freeze(stars),
    segments: Object.freeze(segments),
  });
}

// The reveal step a constellation has reached: the length of the unbroken run of solved
// quests from the first one. A quest solved out of order (a reconciliation, a moved
// prerequisite) never shows a later part of the drawing early.
export function revealStep(solvedInOrder) {
  let step = 0;
  for (const solved of solvedInOrder ?? []) {
    if (!solved || step >= REVEAL_STEPS) break;
    step++;
  }
  return step;
}

// What may be drawn at `step` (0 to 10), and nothing else. Stars keep their index in
// the full figure as `index`, so that a caller can animate the newcomers (`added`)
// without ever holding the hidden ones.
export function visibleFigure(figure, step) {
  const reached = Math.max(0, Math.min(REVEAL_STEPS, Math.floor(Number(step) || 0)));
  const position = new Map();
  const stars = [];
  figure.stars.forEach((star, index) => {
    if (star.step > reached) return;
    position.set(index, stars.length);
    stars.push({
      index,
      x: star.x,
      y: star.y,
      size: star.size,
      step: star.step,
      added: star.step === reached,
    });
  });
  const segments = figure.segments
    .filter((segment) => segment.step <= reached)
    .map((segment) => ({
      from: position.get(segment.from),
      to: position.get(segment.to),
      step: segment.step,
      added: segment.step === reached,
    }));
  return {
    id: figure.id,
    step: reached,
    complete: reached === REVEAL_STEPS,
    // The principal star is named on the card: it is marked only once it is visible.
    principal: position.get(figure.principal) ?? null,
    stars,
    segments,
  };
}

// Places a square drawing inside a frame without stretching it: uniform scale, centred,
// `padding` kept free on every side. The frame is the same at every step, so the first
// stars do not move when the others arrive. Returns { pts: [[x, y]], edges: [[a, b]] },
// the shape the existing drawing code uses.
export function projectFigure(visible, { width = 290, height = 115, padding = 12 } = {}) {
  const side = Math.max(1, Math.min(width, height) - 2 * padding);
  const left = (width - side) / 2;
  const top = (height - side) / 2;
  const place = (value, origin) => Math.round((origin + (value / 1000) * side) * 100) / 100;
  return {
    pts: visible.stars.map((star) => [place(star.x, left), place(star.y, top)]),
    edges: visible.segments.map((segment) => [segment.from, segment.to]),
    count: visible.stars.length,
  };
}

// The figures of one chapter file, by constellation id.
export function expansionFigureIndex(file) {
  if (file?.schema !== EXPANSION_FIGURES_SCHEMA || !Array.isArray(file.figures))
    throw Error('expansion-figures-file');
  const index = new Map(file.figures.map((entry) => [entry.id, decodeExpansionFigure(entry)]));
  if (index.size !== file.figures.length) throw Error('expansion-figures-duplicate');
  return index;
}
