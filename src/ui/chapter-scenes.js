// Scenes of the chapter celebrations of chapters III to X (#1265). Pure layout: where
// the hundred constellations of a finished chapter stand, and the decor drawn behind
// them. One scene per chapter, named in content/catalogue/expansion/
// chapter-NN-celebrations.fr.json. Nothing here knows a player or grants anything.

export const CHAPTER_SCENES = Object.freeze([
  'parade',
  'portee',
  'galerie',
  'generique',
  'planisphere',
  'frise',
  'mobile',
  'aube',
]);

const WIDTH = 1000;
const round = (value) => Math.round(value * 10) / 10;
const line = (x1, y1, x2, y2) =>
  '<path d="M' + round(x1) + ' ' + round(y1) + 'L' + round(x2) + ' ' + round(y2) + '"/>';
const ring = (cx, cy, rx, ry = rx) =>
  '<ellipse cx="' +
  round(cx) +
  '" cy="' +
  round(cy) +
  '" rx="' +
  round(rx) +
  '" ry="' +
  round(ry) +
  '"/>';
const polyline = (points) =>
  '<path d="M' + points.map(([x, y]) => round(x) + ' ' + round(y)).join('L') + '"/>';

// Each scene returns the centre of every figure, wave by wave (one wave per adventure),
// and its decor. `rows` is the number of waves, `per` the figures in a wave.
const SCENES = {
  // Ten rows that sway like a procession; every other row is shifted half a step.
  parade({ height, rows, per }) {
    const rowH = (height * 0.9) / rows,
      colW = 880 / per,
      centres = [],
      decor = [];
    for (let r = 0; r < rows; r++) {
      const y = height * 0.05 + (r + 0.5) * rowH,
        shift = (r % 2 ? 0.2 : -0.2) * colW,
        points = [];
      for (let i = 0; i < per; i++) {
        const x = 60 + (i + 0.5) * colW + shift,
          sway = Math.sin((i / Math.max(1, per - 1)) * Math.PI * 2 + r) * rowH * 0.16;
        centres.push([x, y + sway]);
        points.push([x, y + sway + rowH * 0.36]);
      }
      decor.push(polyline(points));
    }
    return { centres, decor };
  },
  // Ten staves of five lines; the constellations sit on them like notes of a melody.
  portee({ height, rows, per }) {
    const rowH = (height * 0.92) / rows,
      colW = 900 / per,
      melody = [0, 1, 2, 1, 0, -1, -2, -1, 0, 1],
      centres = [],
      decor = [];
    for (let r = 0; r < rows; r++) {
      const y = height * 0.04 + (r + 0.5) * rowH;
      for (let l = -2; l <= 2; l++)
        decor.push(line(40, y + l * rowH * 0.1, 960, y + l * rowH * 0.1));
      for (let i = 0; i < per; i++)
        centres.push([50 + (i + 0.5) * colW, y + melody[(i + 3 * r) % melody.length] * rowH * 0.1]);
    }
    return { centres, decor };
  },
  // A gallery: ten framed pictures hung in two staggered columns, each holding two rows
  // of five. A picture rail runs above them.
  galerie({ height, rows, per }) {
    const lines = Math.ceil(rows / 2),
      cellH = (height * 0.92) / (lines + 0.3),
      half = Math.ceil(per / 2),
      frameW = 440,
      frameH = cellH * 0.86,
      centres = [],
      decor = [line(20, height * 0.012, 980, height * 0.012)];
    for (let r = 0; r < rows; r++) {
      const left = r % 2 ? 530 : 30,
        top = height * 0.04 + (Math.floor(r / 2) + (r % 2 ? 0.3 : 0)) * cellH;
      decor.push(
        polyline([
          [left, top],
          [left + frameW, top],
          [left + frameW, top + frameH],
          [left, top + frameH],
          [left, top],
        ]),
        line(left + frameW / 2, top, left + frameW / 2, top - cellH * 0.07),
      );
      for (let i = 0; i < per; i++)
        centres.push([
          left + ((i % half) + 0.5) * (frameW / half),
          top + (Math.floor(i / half) + 0.5) * (frameH / 2),
        ]);
    }
    return { centres, decor };
  },
  // A strip of film: ten frames between two rows of perforations. A frame holds its
  // ten skies on one row, or on two when the strip is tall enough.
  generique({ height, rows, per }) {
    const frameH = (height * 0.96) / rows,
      half = Math.ceil(per / 2),
      across = Math.min(760 / half, frameH / 2) > Math.min(760 / per, frameH) ? half : per,
      lines = Math.ceil(per / across),
      colW = 760 / across,
      centres = [],
      decor = [line(100, 0, 100, height), line(900, 0, 900, height)];
    for (let r = 0; r < rows; r++) {
      const top = height * 0.02 + r * frameH;
      decor.push(line(100, top, 900, top));
      for (const side of [50, 950])
        for (let hole = 0; hole < 3; hole++)
          decor.push(ring(side, top + ((hole + 0.5) * frameH) / 3, 14, frameH / 14));
      for (let i = 0; i < per; i++)
        centres.push([
          120 + ((i % across) + 0.5) * colW,
          top + (Math.floor(i / across) + 0.5) * (frameH / lines),
        ]);
    }
    decor.push(line(100, height * 0.98, 900, height * 0.98));
    return { centres, decor };
  },
  // A map of the whole world: ten parallels inside the rounded outline of a planisphere,
  // shorter towards the poles and bent like the lines of a globe, between meridians.
  planisphere({ height, rows, per }) {
    const cx = 500,
      cy = height / 2,
      a = 480,
      b = height * 0.48,
      power = 3.5,
      reach = 0.86,
      // Half the width of the map at a height t (-1 at the north pole, 1 at the south).
      half = (t) => a * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), power)), 1 / power),
      outline = (shrink) => {
        const points = [];
        for (let k = 0; k <= 96; k++) {
          const t = Math.cos((k / 96) * Math.PI * 2),
            side = k <= 48 ? 1 : -1;
          points.push([cx + side * half(t) * shrink, cy + t * b]);
        }
        return polyline(points);
      },
      centres = [],
      decor = [outline(1), outline(2 / 3), outline(1 / 3), line(cx - a, cy, cx + a, cy)];
    for (let r = 0; r < rows; r++) {
      const t = rows > 1 ? (r / (rows - 1)) * 2 * reach - reach : 0,
        width = half(t) - 30,
        colW = (2 * width) / per;
      for (let i = 0; i < per; i++) {
        const along = per > 1 ? (i / (per - 1)) * 2 - 1 : 0;
        centres.push([
          cx - width + (i + 0.5) * colW,
          cy + t * b + t * (1 - along * along) * b * 0.035,
        ]);
      }
    }
    return { centres, decor };
  },
  // A frieze that goes down the sky in zigzag: one era per row, each row climbing the
  // other way, under the sweep of a clock hand.
  frise({ height, rows, per }) {
    const rowH = (height * 0.92) / rows,
      colW = 880 / per,
      centres = [],
      path = [];
    for (let r = 0; r < rows; r++) {
      const base = height * 0.04 + (r + 0.5) * rowH;
      for (let i = 0; i < per; i++) {
        const along = r % 2 ? per - 1 - i : i,
          x = 60 + (along + 0.5) * colW,
          y = base + (i / Math.max(1, per - 1) - 0.5) * rowH * 0.34;
        centres.push([x, y]);
        path.push([x, y + rowH * 0.3]);
      }
    }
    return { centres, decor: [polyline(path), line(500, 0, 500, height * 0.03)] };
  },
  // A mobile: ten threads of unequal length hang from one bar, ten skies on each.
  mobile({ height, rows, per }) {
    const colW = 920 / rows,
      drop = [0, 0.6, 0.2, 0.9, 0.4, 1, 0.1, 0.7, 0.3, 0.8],
      slack = height * 0.07,
      pitch = (height * 0.86) / per,
      centres = [],
      decor = [line(40, height * 0.02, 960, height * 0.02)];
    for (let r = 0; r < rows; r++) {
      const x = 40 + (r + 0.5) * colW,
        top = height * 0.04 + drop[r % drop.length] * slack;
      decor.push(line(x, height * 0.02, x, top + (per - 0.5) * pitch));
      for (let i = 0; i < per; i++) centres.push([x, top + (i + 0.5) * pitch]);
    }
    return { centres, decor };
  },
  // The last scene: every sky turns around the first star, from the centre outwards,
  // inside ten rings (one per chapter of the whole game).
  aube({ height, rows, per }) {
    const total = rows * per,
      cx = 500,
      cy = height / 2,
      rx = 455,
      ry = height * 0.47,
      centres = [],
      decor = [];
    for (let n = 0; n < total; n++) {
      const distance = Math.sqrt((n + 0.5) / total),
        angle = n * 2.399963229728653;
      centres.push([cx + Math.cos(angle) * rx * distance, cy + Math.sin(angle) * ry * distance]);
    }
    for (let k = 1; k <= 10; k++)
      decor.push(
        ring(cx, cy, (rx * k) / 10, (ry * k) / 10).replace(
          '<ellipse',
          '<ellipse style="--ring:' + k + '"',
        ),
      );
    return { centres, decor };
  },
};

// The layout of one scene. `waves` is the number of figures in each wave; `figure` the
// side of the square frame a figure is drawn in; `aspect` the width of the sky divided
// by its height (a wider sky keeps the scene centred). Cells are in figure order (wave
// after wave): { x, y, scale }, the top-left corner and scale of each figure, as the
// chapter celebration expects them.
export function chapterSceneLayout(scene, { waves = [], aspect = 0.8, figure = 120 } = {}) {
  const build = SCENES[scene];
  if (!build) throw Error('Unknown chapter scene: ' + scene);
  const rows = waves.length,
    per = Math.max(1, ...waves),
    ratio = Math.min(1.25, Math.max(0.5, Number(aspect) || 0.8)),
    height = Math.round(WIDTH / ratio),
    { centres, decor } = build({ height, rows, per });
  // A wave shorter than the longest one keeps the first places of its row.
  const kept = waves.flatMap((count, r) => centres.slice(r * per, r * per + count));
  let nearest = Infinity;
  for (let a = 0; a < kept.length; a++)
    for (let b = a + 1; b < kept.length; b++)
      nearest = Math.min(nearest, Math.hypot(kept[a][0] - kept[b][0], kept[a][1] - kept[b][1]));
  if (!Number.isFinite(nearest)) nearest = 400;
  // Neighbours keep a fifth of their distance free.
  const scale = Math.round((nearest * 0.8 * 1000) / figure) / 1000;
  return {
    scene,
    width: WIDTH,
    height,
    nearest: round(nearest),
    cells: kept.map(([x, y]) => ({
      x: round(x - (figure * scale) / 2),
      y: round(y - (figure * scale) / 2),
      scale,
    })),
    // SVG elements, to be wrapped by the caller in a group that sets the stroke.
    decor: decor.join(''),
  };
}
