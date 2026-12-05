import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SWIPE_MIN, attachSwipe, swipeDelta } from '../src/ui/v2-swipe.js';

test('D45: a left swipe goes forward, a right swipe back', () => {
  assert.equal(swipeDelta(-80, 10), 1);
  assert.equal(swipeDelta(80, -10), -1);
});

test('short, vertical or diagonal strokes are taps or scrolls, never swipes', () => {
  assert.equal(swipeDelta(-(SWIPE_MIN - 1), 0), 0);
  assert.equal(swipeDelta(-60, 60), 0);
  assert.equal(swipeDelta(-90, 59), 1);
  assert.equal(swipeDelta(-90, 61), 0);
  assert.equal(swipeDelta(0, 200), 0);
});

test('a swipe keeps its origin and suppresses only the trailing pointer click', () => {
  const handlers = new Map();
  const surface = {
    dataset: {},
    style: {},
    addEventListener(type, handler) { handlers.set(type, handler); },
  };
  const origin = { closest: () => null };
  const calls = [];
  attachSwipe(surface, (delta, target) => { calls.push([delta, target]); return true; });
  const point = (type, x, y) => handlers.get(type)({target:origin,clientX:x,clientY:y,pointerId:1});
  const click = (detail) => {
    let prevented = false;
    handlers.get('click')({detail,preventDefault:()=>{prevented=true},stopImmediatePropagation(){}});
    return prevented;
  };
  point('pointerdown', 130, 10);
  point('pointerup', 40, 14);
  assert.deepEqual(calls, [[1, origin]]);
  assert.equal(click(0), false, 'keyboard click works immediately after swiping');
  assert.equal(click(1), true, 'the trailing pointer click cannot activate a quest');
  point('pointerdown', 130, 10);
  point('pointerup', 40, 14);
  point('pointerdown', 40, 14);
  point('pointerup', 40, 14);
  assert.equal(click(1), false, 'a new tap works even when no trailing click arrived');
  point('pointerdown', 110, 30);
  point('pointerup', 105, 150);
  assert.equal(calls.length, 2, 'vertical motion is left to the scroller');
});
