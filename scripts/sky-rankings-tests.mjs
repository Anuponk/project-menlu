// #1617: the grouped places of « Mon ciel » are read rarely and never mixed between accounts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSkyPlaces } from '../src/ui/sky-rankings.js';

function client(answers) {
  const c = { at: 0, user: 'a', on: true, calls: 0 };
  c.places = createSkyPlaces({
    rpc: async (name) => {
      assert.equal(name, 'lumen_my_sky_places');
      const answer = answers[Math.min(c.calls++, answers.length - 1)];
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(c) : answer;
    },
    owner: () => c.user,
    online: () => c.on,
    now: () => c.at,
  });
  return c;
}
const ok = { data: { v: 1, places: { 'real-01': [1, 9] } } };

test('one read a minute, another after it, another for another account', async () => {
  const c = client([ok]);
  assert.deepEqual(await c.places(), { 'real-01': [1, 9] });
  await c.places();
  assert.equal(c.calls, 1);
  c.at = 60001;
  await c.places();
  assert.equal(c.calls, 2);
  c.user = 'b';
  await c.places();
  assert.equal(c.calls, 3);
});
test('a guest or an offline device asks nothing', async () => {
  const c = client([ok]);
  c.user = null;
  assert.equal(await c.places(), null);
  c.user = 'a';
  c.on = false;
  assert.equal(await c.places(), null);
  assert.equal(c.calls, 0);
});
test('an answer arriving after an account change is not given', async () => {
  const c = client([(self) => ((self.user = 'b'), ok)]);
  assert.equal(await c.places(), null);
});
test('a failure is asked again; a server without the function is not', async () => {
  const c = client([new Error('down'), { error: { code: 'XX000' } }, ok]);
  assert.equal(await c.places(), null);
  assert.equal(await c.places(), null);
  assert.deepEqual(await c.places(), { 'real-01': [1, 9] });
  const old = client([{ error: { code: 'PGRST202' } }]);
  assert.equal(await old.places(), null);
  old.at = 1e9;
  assert.equal(await old.places(), null);
  assert.equal(old.calls, 1);
});
