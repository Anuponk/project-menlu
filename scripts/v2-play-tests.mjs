// Jouer V2 (#1081): pure models of the Jouer home and the game heading.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playHomeModel } from '../src/ui/v2-play-home.js';
import { difficultyWithoutSize, playHeading, questLabelParts } from '../src/ui/v2-play.js';

const t = (key, params = {}) => key + JSON.stringify(params);

test('home: Défi du jour first, one primary action per state, no invented rank', () => {
  const quest = { title: 'Lion', meta: 'Quête 56 · 6 × 6' };
  const open = playHomeModel({ daily: { state: 'open', week: true, rank: 4 }, quest });
  assert.deepEqual(open.daily, {
    state: 'open',
    subtitle: 'v2.homeDailyRule',
    action: 'v2.homeDailyPlay',
    primary: true,
    rank: null,
    week: true,
  });
  assert.equal(playHomeModel({ daily: { state: 'started' } }).daily.action, 'v2.homeDailyResume');
  const done = playHomeModel({ daily: { state: 'done', rank: 20, week: true }, quest }).daily;
  assert.deepEqual(
    [done.action, done.primary, done.rank, done.subtitle],
    ['v2.homeDailyResult', false, 20, 'v2.homeDailyDone'],
  );
  assert.equal(playHomeModel({ daily: { state: 'done', rank: 0 } }).daily.rank, null);
  assert.equal(playHomeModel({ daily: { state: 'done', rank: '3' } }).daily.rank, null);
  assert.equal(
    playHomeModel({ daily: { state: 'closed' } }).daily,
    null,
    'no card without an open day',
  );
  assert.equal(
    playHomeModel({ daily: { state: 'open' } }).daily.week,
    false,
    'the week only for accounts',
  );
  assert.deepEqual(playHomeModel({ quest }).quest, quest);
  assert.equal(playHomeModel({}).quest, null);
});

test('game heading: constellation · Quête x/y, qualification kept, size removed', () => {
  assert.deepEqual(
    playHeading({
      heading: { constellation: 'Grand Chien', position: 8, total: 10 },
      label: { quest: 'x', status: 'Tentative qualifiante' },
      t,
    }),
    {
      kicker: 'Tentative qualifiante',
      title: 'Grand Chien · v2.playQuestOf{"position":8,"total":10}',
    },
  );
  assert.equal(
    playHeading({ heading: { title: 'Défi du jour' }, label: { quest: 'x', status: '' }, t }).title,
    'Défi du jour',
  );
  assert.equal(
    playHeading({ heading: null, label: { quest: 'Quête 3 - Lyre (3/10)', status: '' }, t }).title,
    'Quête 3 - Lyre (3/10)',
  );
  assert.equal(difficultyWithoutSize('8 × 8 · Difficulté : Maître'), 'Difficulté : Maître');
  assert.equal(difficultyWithoutSize('6×6 · Difficulty: Easy'), 'Difficulty: Easy');
  assert.equal(difficultyWithoutSize('Difficulté : Facile'), 'Difficulté : Facile');
  assert.equal(difficultyWithoutSize(undefined), '');
  assert.deepEqual(questLabelParts(null), { quest: '', status: '' });
});
