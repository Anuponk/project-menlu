// #1596: « Inscription » and « Dernière tentative » sort by instant, not by their French text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRows, stamp } from '../src/admin/presentation.js';
import { playerHeaders, playerRows } from '../src/admin/views.js';

const JOINED = playerHeaders.indexOf('Inscription');
const LAST = playerHeaders.indexOf('Dernière tentative');
const page = (dates) =>
  playerRows(
    {
      rows: dates.map(([id, at], i) => ({
        user_id: id + '-0000',
        nickname: id,
        created_at: at,
        temporary: i % 3 === 1,
        premium: { active: i % 3 === 2 },
        activity: { last: at, played: i + 9 },
      })),
    },
    false,
  );
const sorted = (rows, index, order) =>
  [...rows].sort((a, b) => compareRows(a, b, { index, order })).map((r) => r.values[0]);
const both = (dates, ascending, descending) => {
  for (const index of [JOINED, LAST]) {
    assert.deepEqual(sorted(page(dates), index, 1), ascending);
    assert.deepEqual(sorted(page(dates), index, -1), descending);
  }
};

test('the year boundary is chronological in both directions', () =>
  both(
    [
      ['first', '2026-12-31T22:59:00Z'],
      ['third', '2027-01-02T07:13:00Z'],
      ['second', '2026-12-31T23:01:00Z'],
    ],
    ['first', 'second', 'third'],
    ['third', 'second', 'first'],
  ));
test('the month comes before the day, then the hour of one day', () =>
  both(
    [
      ['dec', '2026-12-01T08:00:00Z'],
      ['late', '2026-11-30T19:00:00Z'],
      ['early', '2026-11-30T07:00:00Z'],
    ],
    ['early', 'late', 'dec'],
    ['dec', 'late', 'early'],
  ));
test('the repeated hour of the Paris clock change keeps its real order', () => {
  const summer = '2026-10-25T00:45:00Z', winter = '2026-10-25T01:15:00Z';
  assert.ok(stamp(summer).includes('02:45') && stamp(winter).includes('02:15'));
  both([['winter', winter], ['summer', summer]], ['summer', 'winter'], ['winter', 'summer']);
});
test('absent dates stay at the bottom, equal dates keep the order received', () => {
  const at = '2027-01-01T10:00:00Z';
  both(
    [['none', null], ['a', at], ['bad', 'not-a-date'], ['b', at], ['new', '2027-01-02T10:00:00Z']],
    ['a', 'b', 'new', 'none', 'bad'],
    ['new', 'a', 'b', 'none', 'bad'],
  );
  assert.equal(page([['none', null]])[0].values[LAST], '—');
});
test('the displayed and exported text is unchanged, and so are number and text columns', () => {
  const rows = page([['b10', '2027-01-02T07:13:00Z'], ['b9', '2026-12-31T22:59:00Z']]);
  assert.equal(rows[0].values[LAST], stamp('2027-01-02T07:13:00Z'));
  assert.deepEqual(sorted(rows, 0, 1), ['b9', 'b10']);
  assert.deepEqual(sorted(rows, playerHeaders.indexOf('Tentatives'), -1), ['b9', 'b10']);
});
