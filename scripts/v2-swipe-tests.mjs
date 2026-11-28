import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SWIPE_MIN, swipeDelta } from '../src/ui/v2-swipe.js';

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
