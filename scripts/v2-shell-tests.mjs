import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shellState, isV2StableReveal } from '../src/ui/v2-shell.js';

test('consultation and final results allow navigation; animations and pending rewards keep their guard', () => {
  const host = (phase, review = false, sync = '') => ({
    id: 'skyReveal',
    hidden: false,
    dataset: { victoryPhase: phase, sync },
    classList: { contains: (key) => key === 'quest-review' && review },
  });
  assert.equal(isV2StableReveal(host(undefined, true)), true);
  assert.equal(isV2StableReveal(host('combined')), true);
  assert.equal(isV2StableReveal(host('celebration')), false);
  assert.equal(isV2StableReveal(host('combined', false, 'pending')), false);
  assert.equal(isV2StableReveal(null), false);
});

test('D44: on the board the bar and the bell stay, with Jouer as the current tab', () => {
  const state = shellState({});
  assert.equal(state.tab, 'play');
  assert.equal(state.navVisible, true);
  assert.equal(state.bellVisible, true);
});

test('each navigation screen maps to its tab and shows the bar and the bell', () => {
  assert.deepEqual(
    [
      shellState({ mapOpen: true }),
      shellState({ hubOpen: true }),
      shellState({ hubOpen: true, hubView: 'rankings' }),
      shellState({ rankingOpen: true }),
      shellState({ hubOpen: true, hubView: 'notifications' }),
    ].map(({ tab, navVisible, bellVisible }) => [tab, navVisible, bellVisible]),
    [
      ['sky', true, true],
      ['social', true, true],
      ['rankings', true, true],
      ['rankings', true, true],
      ['social', true, true],
    ],
  );
});

test('victory, quest start or a tour above Mon ciel hide the chrome', () => {
  const state = shellState({ mapOpen: true, blockingOverlay: true });
  assert.equal(state.navVisible, false);
  assert.equal(state.bellVisible, false);
});

test('D7: the bell reuses the social counter, capped for display and never negative', () => {
  assert.equal(shellState({ mapOpen: true, socialCount: 3 }).bellText, '3');
  assert.equal(shellState({ mapOpen: true, socialCount: 120 }).bellText, '99+');
  assert.equal(shellState({ mapOpen: true, socialCount: -2 }).bellText, '');
  assert.equal(shellState({ mapOpen: true, socialCount: Number.NaN }).bellCount, 0);
});

test('D29: the Jouer dot only shows while the visible challenge is open and unplayed', () => {
  assert.equal(shellState({ dailyChip: { hidden: false, state: 'open' } }).dailyDot, true);
  assert.equal(shellState({ dailyChip: { hidden: false, state: 'done' } }).dailyDot, false);
  assert.equal(shellState({ dailyChip: { hidden: true, state: 'open' } }).dailyDot, false);
  assert.equal(shellState({ dailyChip: null }).dailyDot, false);
});
