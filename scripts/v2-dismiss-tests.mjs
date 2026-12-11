import assert from 'node:assert/strict';
import { test } from 'node:test';
import { V2_DISMISSIBLE, dismissTarget } from '../src/ui/v2-dismiss.js';

const backdrop = (id) => ({ id });

test('#1094: a tap starting and ending on a listed backdrop closes that dialog', () => {
  const week = backdrop('dailyWeekModal');
  assert.equal(dismissTarget({ downOn: week, upOn: week }), 'dailyWeekClose');
});

test('a gesture started inside, ended elsewhere, or on a closed dialog never closes', () => {
  const week = backdrop('dailyWeekModal');
  assert.equal(dismissTarget({ downOn: null, upOn: week }), null);
  assert.equal(dismissTarget({ downOn: week, upOn: backdrop('inner') }), null);
  assert.equal(dismissTarget({ downOn: week, upOn: week, open: () => false }), null);
});

test('confirmations, unsaved input, results and celebrations are never dismissible', () => {
  for (const id of [
    'abandonConfirm',
    'lumenConfirm',
    'feedbackModal',
    'challengeNameModal',
    'dailyResultModal',
    'replayCooldownModal',
    'dailyCelebration',
    'skyReveal',
  ]) {
    assert.equal(Object.hasOwn(V2_DISMISSIBLE, id), false, id);
    assert.equal(dismissTarget({ downOn: backdrop(id), upOn: backdrop(id) }), null, id);
  }
});
