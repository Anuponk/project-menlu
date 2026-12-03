// Chapter transition (#1175, Jalon 1). Presentation only: it validates no win and
// writes no progress. The caller decides when it is due and what the buttons do.
//
// The scene: the lights of the finished chapter come up and fill the sky, the water
// below mirrors them, then a first glow rises from the deep. With reduced motion, or
// once skipped, the final picture is shown at once.

// Deterministic positions, so the same sky is drawn on every device and in tests.
export function chapterSkyLights(count) {
  const lights = [];
  let seed = 1175;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 0; index < count; index++)
    lights.push({
      x: Math.round((4 + 92 * next()) * 10) / 10,
      y: Math.round((6 + 84 * next()) * 10) / 10,
      r: Math.round((0.7 + 0.9 * next()) * 10) / 10,
    });
  return lights;
}

export function createChapterCelebration({
  document,
  reducedMotion = () =>
    !!document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  setTimer = (run, ms) => document.defaultView.setTimeout(run, ms),
  clearTimer = (id) => document.defaultView.clearTimeout(id),
}) {
  let root = null;
  let timers = [];
  let origin = null;
  let settle = () => {};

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
    if (origin?.isConnected) origin.focus?.({ preventScroll: true });
    origin = null;
    return true;
  }

  // labels: { finished, next, copy, explore, later, skip }; lights: finished constellations.
  function show({ labels, lights = 0, onExplore = () => {}, onLater = () => {} }) {
    clear();
    origin = document.activeElement;
    root = el('div', 'chapter-transition');
    root.id = 'chapterTransition';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'chapterTransitionTitle');
    root.setAttribute('aria-describedby', 'chapterTransitionCopy');

    const scene = el('div', 'chapter-scene');
    scene.setAttribute('aria-hidden', 'true');
    const points = chapterSkyLights(lights);
    const draw = (className, mirrored = false) => {
      const half = el('div', className);
      for (const [index, light] of points.entries()) {
        const dot = el('i', 'chapter-light');
        dot.style.left = light.x + '%';
        dot.style.top = (mirrored ? 100 - light.y : light.y) + '%';
        dot.style.setProperty('--size', light.r * 3 + 'px');
        dot.style.setProperty(
          '--delay',
          Math.round((index / Math.max(1, points.length)) * 2200) + 'ms',
        );
        half.append(dot);
      }
      return half;
    };
    const water = draw('chapter-water', true);
    water.append(el('span', 'chapter-glow'));
    scene.append(draw('chapter-sky'), el('span', 'chapter-horizon'), water);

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
    const later = el('button', 'chapter-later', labels.later);
    const skip = el('button', 'chapter-skip', labels.skip);
    for (const button of [explore, later, skip]) button.type = 'button';
    actions.append(explore, later);
    card.append(title, copy, actions);
    root.append(scene, skip, card);

    // The final picture: everything lit, both titles, the two choices.
    settle = () => {
      timers.forEach(clearTimer);
      timers = [];
      if (!root || root.classList.contains('is-settled')) return;
      const focusOnSkip = document.activeElement === skip;
      root.classList.add('is-settled');
      skip.hidden = true;
      if (focusOnSkip || !root.contains(document.activeElement))
        explore.focus({ preventScroll: true });
    };
    const leave = (action) => () => {
      if (!clear()) return;
      action();
    };
    explore.addEventListener('click', leave(onExplore));
    later.addEventListener('click', leave(onLater));
    skip.addEventListener('click', settle);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        leave(onLater)();
        return;
      }
      if (event.key !== 'Tab') return;
      const buttons = [...root.querySelectorAll('button')].filter((b) => !b.hidden);
      const index = buttons.indexOf(document.activeElement);
      event.preventDefault();
      buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    });

    document.body.append(root);
    if (reducedMotion()) settle();
    else {
      skip.focus({ preventScroll: true });
      timers.push(setTimer(settle, 6400));
    }
    return true;
  }

  return { show, clear, skip: () => settle(), active: () => !!root };
}
