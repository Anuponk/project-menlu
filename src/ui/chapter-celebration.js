// Chapter transition (#1175). Presentation only: it validates no win and writes no
// progress. The caller decides when it is due and what the buttons do.
//
// The sequence lasts about 24 seconds:
//   0–3 s    the constellation of the last victory is drawn star by star, close up;
//   3–16 s   the camera pulls back (the whole sky is in view by about 6 s) while the other
//            constellations appear one by one, anywhere in the sky and in no reading
//            order: the stars fade in one after the other, the lines follow, the whole
//            drawing shines brighter than its neighbours, then comes back to the common
//            brightness. A soft burst and a note go with each one;
//   16–20 s  the complete sky, still, with the title of the finished chapter;
//   20–24 s  the sky mirrors in the water and a first light rises under the surface,
//            with the title of the next chapter. No imaginary constellation is shown.
// Then the final screen: both titles, the copy and the two choices. « Passer » leads
// to it at any time, and reduced motion shows it at once. Sounds follow the player's
// sound setting; « Passer » and reduced motion play none.
//
// Chapters III to X (#1265) play the same sequence in a scene of their own (see
// chapter-scenes.js): the constellations stand in the layout of the scene, appear in
// play order, over a decor, with the colours and the voice of the chapter. The last
// chapter has no next one: its final screen closes the game instead of opening a sky.
import { chapterSceneLayout } from './chapter-scenes.js';

export const CHAPTER_SEQUENCE = Object.freeze({
  opening: 3000,
  figureDraw: 1500,
  starsIn: 520,
  reconstruction: 16000,
  complete: 20000,
  total: 24000,
});

// How long the appearance of a constellation lasts, its longest animation included
// (styles.css: chapterShine 4.6 s for the opening one, 2.6 s for the others).
const FIGURE_ANIMATION = Object.freeze({ opening: 4700, other: 2700 });
const FIGURE_WIDTH = 290;
const FIGURE_HEIGHT = 115;
// The side of the square frame a figure is drawn in, in a themed scene.
export const CHAPTER_SCENE_FIGURE = 120;
const round = (value) => Math.round(value * 10) / 10;

// Where each constellation sits in the sky: a deterministic, slightly jittered grid in
// play order, so that the same sky is drawn on every device of the same shape and no
// two drawings overlap. `aspect` is the width of the sky divided by its height.
export function chapterSkyLayout(count, aspect = 0.8) {
  const ratio = Math.min(3, Math.max(0.4, Number(aspect) || 0.8));
  const width = 1000;
  const height = Math.round(width / ratio);
  // Cells keep roughly the proportions of a figure.
  let columns = Math.max(
    1,
    Math.round(Math.sqrt((count * ratio * FIGURE_HEIGHT * 1.6) / FIGURE_WIDTH)),
  );
  columns = Math.min(columns, Math.max(1, count));
  const rows = Math.max(1, Math.ceil(count / columns));
  const cellW = width / columns;
  const cellH = height / rows;
  const scale = Math.min((cellW * 0.82) / FIGURE_WIDTH, (cellH * 0.74) / FIGURE_HEIGHT);
  let seed = 1175;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const cells = [];
  for (let index = 0; index < count; index++) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const freeX = cellW - FIGURE_WIDTH * scale;
    const freeY = cellH - FIGURE_HEIGHT * scale;
    cells.push({
      x: round(column * cellW + freeX * (0.2 + 0.6 * next())),
      y: round(row * cellH + freeY * (0.2 + 0.6 * next())),
      scale: Math.round(scale * 1000) / 1000,
    });
  }
  return { width, height, columns, rows, cells };
}

// A fixed shuffle: the same « random » order on every device and at every showing.
function shuffled(count, seed) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const order = Array.from({ length: count }, (_, index) => index);
  for (let index = count - 1; index > 0; index--) {
    const other = Math.floor(next() * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order;
}

// The whole scene as data: every constellation with its place, wave and start time.
// After the opening one, the constellations appear one at a time in a shuffled order,
// evenly spread until the sky is complete.
// waves: one list per adventure of { id, pts, edges }. opening: the id of the
// constellation of the last victory; unknown or absent, the last constellation of the
// last adventure opens, so that the sequence is the same at every showing.
// skyWidth: the width of the sky on screen, in CSS pixels, so that lines and stars keep
// the same size on a phone and on a large screen.
// scene: the name of a themed scene (#1265). Its figures are drawn in a square frame
// of CHAPTER_SCENE_FIGURE, stand where the scene puts them and appear in play order.
export function chapterSkyScene({
  waves = [],
  opening = null,
  aspect = 0.8,
  skyWidth = 360,
  scene = null,
} = {}) {
  const kept = waves.map((wave) =>
    (wave ?? []).filter(
      (figure) => figure?.id && figure.pts?.length && Array.isArray(figure.edges),
    ),
  );
  const figures = kept.flatMap((wave, waveIndex) =>
    wave.map((figure) => ({ ...figure, wave: waveIndex })),
  );
  const layout = scene
    ? chapterSceneLayout(scene, {
        waves: kept.map((wave) => wave.length),
        aspect,
        figure: CHAPTER_SCENE_FIGURE,
      })
    : chapterSkyLayout(figures.length, aspect);
  const first = figures.find((figure) => figure.id === opening) ?? figures.at(-1) ?? null;
  const others = figures.filter((figure) => figure !== first);
  const rank = new Map();
  if (scene) others.forEach((figure, position) => rank.set(figure, position));
  else
    shuffled(others.length, 1175 + others.length).forEach((from, position) =>
      rank.set(others[from], position),
    );
  const span =
    CHAPTER_SEQUENCE.reconstruction - CHAPTER_SEQUENCE.opening - CHAPTER_SEQUENCE.figureDraw;
  const step = others.length > 1 ? span / (others.length - 1) : 0;
  const placed = figures.map((figure, index) => {
    const cell = layout.cells[index];
    const isOpening = figure === first;
    return {
      id: figure.id,
      wave: figure.wave,
      opening: isOpening,
      x: cell.x,
      y: cell.y,
      scale: cell.scale,
      rank: isOpening ? -1 : rank.get(figure),
      delay: isOpening ? 0 : Math.round(CHAPTER_SEQUENCE.opening + rank.get(figure) * step),
      pts: figure.pts,
      edges: figure.edges,
      // Where the figure stands from the middle of the sky: some scenes bring it in
      // from there.
      ...(scene
        ? {
            fromCentre: [
              round(cell.x + (CHAPTER_SCENE_FIGURE * cell.scale) / 2 - layout.width / 2),
              round(cell.y + (CHAPTER_SCENE_FIGURE * cell.scale) / 2 - layout.height / 2),
            ],
          }
        : {}),
    };
  });
  const focus = placed.find((figure) => figure.opening) ?? null;
  // The camera starts on the opening constellation: its own drawing, not its cell,
  // fills most of the frame.
  const box = focus
    ? {
        x0: Math.min(...focus.pts.map(([x]) => x)),
        x1: Math.max(...focus.pts.map(([x]) => x)),
        y0: Math.min(...focus.pts.map(([, y]) => y)),
        y1: Math.max(...focus.pts.map(([, y]) => y)),
      }
    : null;
  const zoom = focus
    ? Math.max(
        1,
        Math.min(
          7,
          round(
            Math.min(
              (layout.width * 0.6) / Math.max(1, (box.x1 - box.x0) * focus.scale),
              (layout.height * 0.5) / Math.max(1, (box.y1 - box.y0) * focus.scale),
            ),
          ),
        ),
      )
    : 1;
  const half = { x: layout.width / zoom / 2, y: layout.height / zoom / 2 };
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const centre = focus
    ? {
        x: clamp(focus.x + ((box.x0 + box.x1) / 2) * focus.scale, half.x, layout.width - half.x),
        y: clamp(focus.y + ((box.y0 + box.y1) / 2) * focus.scale, half.y, layout.height - half.y),
      }
    : { x: layout.width / 2, y: layout.height / 2 };
  // Scaling around this point brings `centre` to the middle of the frame.
  const origin =
    zoom > 1
      ? {
          x: round(((centre.x * zoom - layout.width / 2) / (zoom - 1) / layout.width) * 100),
          y: round(((centre.y * zoom - layout.height / 2) / (zoom - 1) / layout.height) * 100),
        }
      : { x: 50, y: 50 };
  const unit = layout.width / Math.min(2000, Math.max(280, Number(skyWidth) || 360));
  return {
    width: layout.width,
    height: layout.height,
    placed,
    zoom,
    origin,
    unit: round(unit),
    ...(scene ? { scene, decor: layout.decor } : {}),
  };
}

const pathOf = (figure) =>
  figure.edges
    .filter(([a, b]) => figure.pts[a] && figure.pts[b])
    .map(([a, b]) => 'M' + figure.pts[a].join(' ') + 'L' + figure.pts[b].join(' '))
    .join('');

// The sky as SVG. `still` draws the final picture without any animation (mirror).
export function chapterSkySvg(scene, { still = false } = {}) {
  const groups = scene.placed
    .map((figure) => {
      const strokes = (0.6 * scene.unit) / figure.scale;
      const radius = (0.95 * scene.unit) / figure.scale;
      // Stars come one by one, in their own shuffled order.
      const turn = shuffled(figure.pts.length, 7 + figure.pts.length * 31 + figure.rank * 17);
      const spread = figure.opening ? CHAPTER_SEQUENCE.opening - 700 : CHAPTER_SEQUENCE.starsIn;
      const stars = figure.pts
        .map(([x, y], index) => {
          const delay = still
            ? ''
            : ' style="--star:' +
              Math.round((turn.indexOf(index) / figure.pts.length) * spread) +
              'ms"';
          return '<circle cx="' + x + '" cy="' + y + '" r="' + round(radius) + '"' + delay + '/>';
        })
        .join('');
      const xs = figure.pts.map(([x]) => x);
      const ys = figure.pts.map(([, y]) => y);
      const burst = still
        ? ''
        : '<circle class="chapter-burst" pathLength="24" cx="' +
          round((Math.min(...xs) + Math.max(...xs)) / 2) +
          '" cy="' +
          round((Math.min(...ys) + Math.max(...ys)) / 2) +
          '" r="' +
          round(
            Math.max(
              26,
              (Math.max(...xs) - Math.min(...xs)) / 2,
              Math.max(...ys) - Math.min(...ys),
            ),
          ) +
          '" stroke-width="' +
          round(strokes * 3) +
          '"/>';
      return (
        '<g class="chapter-figure' +
        (figure.opening ? ' is-opening' : '') +
        '" data-wave="' +
        figure.wave +
        '" transform="translate(' +
        figure.x +
        ' ' +
        figure.y +
        ') scale(' +
        figure.scale +
        ')"' +
        (still
          ? ''
          : ' style="--delay:' +
            figure.delay +
            'ms' +
            (figure.fromCentre
              ? ';--cx:' + figure.fromCentre[0] + 'px;--cy:' + figure.fromCentre[1] + 'px'
              : '') +
            '"') +
        '><path pathLength="1" stroke-width="' +
        round(strokes) +
        '" d="' +
        pathOf(figure) +
        '"/><g class="chapter-stars">' +
        stars +
        '</g>' +
        burst +
        '</g>'
      );
    })
    .join('');
  const decor = scene.decor
    ? '<g class="chapter-decor" stroke-width="' +
      round(0.5 * scene.unit) +
      '">' +
      scene.decor +
      '</g>'
    : '';
  return (
    '<svg class="chapter-figures" viewBox="0 0 ' +
    scene.width +
    ' ' +
    scene.height +
    '">' +
    decor +
    groups +
    '</svg>'
  );
}

export function createChapterCelebration({
  document,
  reducedMotion = () =>
    !!document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  setTimer = (run, ms) => document.defaultView.setTimeout(run, ms),
  clearTimer = (id) => document.defaultView.clearTimeout(id),
  // { opening(stars, voice), pop(rank, count, voice), complete(voice), abyss(voice) }:
  // each is optional. `voice` is the sound of a themed scene, undefined otherwise.
  sounds = {},
  skyAspect = () => {
    const view = document.defaultView;
    const width = view?.innerWidth || 390;
    const height = (view?.innerHeight || 844) * 0.58;
    return width / Math.max(1, height);
  },
}) {
  let root = null;
  let timers = [];
  let origin = null;
  let settle = () => {};
  const view = document.defaultView;
  const history = view?.history;
  let replayEntry = null;
  let removingReplayEntry = false;
  let replayCount = 0;

  // Keep the system Back gesture in Mon ciel during a voluntary replay.
  function suppressTabBack() {
    if (!view || view.lumenDialogBack) return;
    view.lumenDialogBack = true;
    queueMicrotask(() =>
      queueMicrotask(() => {
        view.lumenDialogBack = false;
      }),
    );
  }

  view?.addEventListener?.(
    'popstate',
    () => {
      if (removingReplayEntry) {
        removingReplayEntry = false;
        suppressTabBack();
      } else if (replayEntry && history?.state?.lumenChapterReplay !== replayEntry) {
        replayEntry = null;
        suppressTabBack();
        clear();
      }
    },
    { capture: true },
  );

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function clear() {
    timers.forEach(clearTimer);
    timers = [];
    if (!root) return false;
    root.remove();
    root = null;
    const entry = replayEntry;
    replayEntry = null;
    if (entry && history?.state?.lumenChapterReplay === entry) {
      removingReplayEntry = true;
      history.back();
    }
    const focus = origin?.isConnected
      ? origin
      : document.querySelector?.('#v2Sky .v2-chapter-replay');
    focus?.focus?.({ preventScroll: true });
    origin = null;
    return true;
  }

  // labels: { finished, next, copy, explore, complete, later, skip }; waves: the finished
  // constellations by adventure, each { id, pts, edges }; opening: a constellation id.
  // theme: { scene, sound, finale } for a themed chapter; without it the sequence is
  // the one of #1175, unchanged. Without an `explore` label there is no first choice.
  // #1303: a `complete` label adds « Compléter mon ciel » beside the usual choices,
  // in a replay too; the usual choices and their order of focus are unchanged.
  function show({
    labels,
    waves = [],
    opening = null,
    theme = null,
    onExplore = () => {},
    onComplete = () => {},
    onLater = () => {},
    replay = false,
    returnFocus = document.activeElement,
  }) {
    if (replay && (root || removingReplayEntry)) return false;
    clear();
    origin = returnFocus;
    root = el('div', 'chapter-transition');
    if (replay) {
      root.dataset.replay = 'true';
      try {
        const entry = String(view.performance.timeOrigin) + ':' + ++replayCount;
        history.pushState({ ...history.state, lumenChapterReplay: entry }, '');
        replayEntry = entry;
      } catch {
        // The visible Skip and Close actions still work when history is unavailable.
      }
    }
    root.id = 'chapterTransition';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'chapterTransitionTitle');
    root.setAttribute('aria-describedby', 'chapterTransitionCopy');

    const voice = theme?.sound || undefined;
    if (theme?.scene) root.setAttribute('data-scene', theme.scene);
    if (theme?.finale) root.setAttribute('data-finale', 'true');
    const picture = chapterSkyScene({
      waves,
      opening,
      aspect: skyAspect(),
      skyWidth: document.defaultView?.innerWidth,
      scene: theme?.scene || null,
    });
    root.setAttribute('data-figures', String(picture.placed.length));
    root.setAttribute('data-opening', picture.placed.find((figure) => figure.opening)?.id ?? '');
    const scene = el('div', 'chapter-scene');
    scene.setAttribute('aria-hidden', 'true');
    const sky = el('div', 'chapter-sky');
    const camera = el('div', 'chapter-camera');
    camera.style.setProperty('--zoom', String(picture.zoom));
    camera.style.setProperty('--origin', picture.origin.x + '% ' + picture.origin.y + '%');
    camera.innerHTML = chapterSkySvg(picture);
    sky.append(camera);
    const water = el('div', 'chapter-water');
    const mirror = el('div', 'chapter-mirror');
    mirror.innerHTML = chapterSkySvg(picture, { still: true });
    water.append(mirror, el('span', 'chapter-glow'));
    scene.append(sky, el('span', 'chapter-horizon'), water);

    const card = el('div', 'chapter-card');
    const title = el('h2', 'chapter-title');
    title.id = 'chapterTransitionTitle';
    title.append(
      el('span', 'chapter-finished', labels.finished),
      el('span', 'chapter-next', labels.next),
    );
    const copy = el('p', 'chapter-copy', labels.copy);
    copy.id = 'chapterTransitionCopy';
    const actions = el('div', 'chapter-actions');
    const explore = el('button', 'chapter-explore', labels.explore);
    const complete = el('button', 'chapter-complete', labels.complete ?? '');
    const later = el('button', 'chapter-later', labels.later);
    const skip = el('button', 'chapter-skip', labels.skip);
    for (const button of [explore, complete, later, skip]) button.type = 'button';
    const offersExplore = !replay && !!labels.explore;
    if (offersExplore) actions.append(explore);
    if (labels.complete) actions.append(complete);
    actions.append(later);
    card.append(title, copy, actions);
    root.append(scene, skip, card);

    // The final screen: the whole sky, its reflection, the light, both titles, the choices.
    settle = () => {
      timers.forEach(clearTimer);
      timers = [];
      if (!root || root.classList.contains('is-settled')) return;
      const focusOnSkip = document.activeElement === skip;
      root.classList.add('is-settled');
      skip.hidden = true;
      if (focusOnSkip || !root.contains(document.activeElement))
        (offersExplore ? explore : later).focus({ preventScroll: true });
    };
    const leave = (action) => () => {
      if (!clear()) return;
      action();
    };
    explore.addEventListener('click', leave(onExplore));
    complete.addEventListener('click', leave(onComplete));
    later.addEventListener('click', leave(onLater));
    skip.addEventListener('click', replay ? leave(onLater) : settle);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (replay) event.stopPropagation();
        leave(onLater)();
        return;
      }
      if (event.key !== 'Tab') return;
      const buttons = [...root.querySelectorAll('button')].filter(
        (b) => !b.hidden && b.getClientRects().length,
      );
      const index = buttons.indexOf(document.activeElement);
      event.preventDefault();
      buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    });

    document.body.append(root);
    if (reducedMotion()) settle();
    else {
      skip.focus({ preventScroll: true });
      timers.push(setTimer(settle, CHAPTER_SEQUENCE.total));
      // A constellation is animated only while it appears: armed when it arrives (its
      // delays then count from that moment), still once its drawing is complete. A
      // chapter holds a hundred constellations and thousands of stars; animated all at
      // once from the start, they made a phone drop to a few frames a second.
      const nodes = camera.querySelectorAll?.('.chapter-figure') ?? [];
      picture.placed.forEach((figure, index) => {
        const node = nodes[index];
        if (!node) return;
        const arm = () => {
          node.style.setProperty('--delay', '0ms');
          node.classList.add('is-lit');
        };
        if (figure.delay <= 0) arm();
        else timers.push(setTimer(arm, figure.delay));
        const lasts = figure.opening ? FIGURE_ANIMATION.opening : FIGURE_ANIMATION.other;
        timers.push(setTimer(() => node.classList.add('is-done'), figure.delay + lasts));
      });
      // Sounds are cues on the same clock; « Passer » clears those still to come.
      const cue = (run, ms) => {
        if (!run) return;
        if (ms <= 0) run();
        else timers.push(setTimer(run, ms));
      };
      const first = picture.placed.find((figure) => figure.opening);
      const count = picture.placed.length - (first ? 1 : 0);
      if (first && sounds.opening) cue(() => sounds.opening(first.pts.length, voice), 0);
      if (sounds.pop)
        for (const figure of picture.placed)
          if (!figure.opening) cue(() => sounds.pop(figure.rank, count, voice), figure.delay);
      if (sounds.complete) cue(() => sounds.complete(voice), CHAPTER_SEQUENCE.reconstruction);
      if (sounds.abyss) cue(() => sounds.abyss(voice), CHAPTER_SEQUENCE.complete);
    }
    return true;
  }

  return { show, clear, skip: () => settle(), active: () => !!root };
}
