// LUMEN V2 · horizontal swipe (#1081 D45). One rule everywhere it is attached:
// a mostly horizontal stroke of at least 55 px moves to the next (left swipe) or
// previous (right swipe) item, like the arrows. Vertical scrolling, taps and text
// fields keep their behaviour; a click ending a swipe is swallowed. Never attached
// to the board, whose drag marks cells.

export const SWIPE_MIN = 55;

// Pure decision (unit tested): -1, +1 or 0.
export function swipeDelta(dx, dy) {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= 1.5 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function attachSwipe(element, onSwipe) {
  if (!element || element.dataset.v2Swipe) return;
  element.dataset.v2Swipe = 'on';
  element.style.touchAction = 'pan-y';
  let start = null;
  // Only the click that ends the swipe gesture is swallowed (it follows within ms).
  let swipedAt = -Infinity;
  element.addEventListener('pointerdown', (event) => {
    swipedAt = -Infinity;
    start = event.target.closest?.('input,select,textarea,[contenteditable="true"]')
      ? null
      : { x: event.clientX, y: event.clientY, id: event.pointerId, target: event.target };
  });
  element.addEventListener('pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const { target } = start;
    const delta = swipeDelta(event.clientX - start.x, event.clientY - start.y);
    start = null;
    if (!delta) return;
    if (onSwipe(delta, target)) swipedAt = Date.now();
  });
  element.addEventListener('pointercancel', () => {
    start = null;
  });
  element.addEventListener(
    'click',
    (event) => {
      if (event.detail === 0 || Date.now() - swipedAt > 400) return;
      swipedAt = -Infinity;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}
