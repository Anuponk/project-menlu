// #1471: a broken signature and a closed function are named with their caller; an added
// optional argument stays compatible. No database.
import assert from 'node:assert/strict';
import test from 'node:test';
import { callsOf, confront, lastMigration } from './rpc-contracts.mjs';

const source = `const a=await client.rpc('lumen_one',{p_a:1,p_b:2});
await rpc(client,'lumen_two');
await supabase.rpc("lumen_three",{...common,p_c:3});
await client.rpc('lumen_four',payload);
note('lumen_not_a_call',{x:1});`;
const calls = callsOf(source, 'src/x.js');
const signature = (name, args, required = args.length, open = true) => ({ name, args, required, open });
const good = [signature('lumen_one', ['p_a', 'p_b']), signature('lumen_two', []), signature('lumen_three', ['p_a', 'p_c']), signature('lumen_four', ['p_z'])];

test('calls are read with their arguments and their line', () => {
  assert.deepEqual(calls.map((c) => [c.name, c.args, c.where]), [['lumen_one', ['p_a', 'p_b'], 'src/x.js:1'], ['lumen_two', [], 'src/x.js:2'],
    ['lumen_three', ['...', 'p_c'], 'src/x.js:3'], ['lumen_four', ['...'], 'src/x.js:4']]);
});
test('the same contract, or one more optional argument, is accepted', () => {
  assert.deepEqual(confront(calls, good), { broken: [], absent: [] });
  assert.deepEqual(confront(calls, [signature('lumen_one', ['p_a', 'p_b', 'p_new'], 2), ...good.slice(1)]).broken, []);
});
test('a renamed argument, a new required one, a closed or missing function are told apart', () => {
  const first = (s) => confront(calls, [s, ...good.slice(1)]);
  assert.match(first(signature('lumen_one', ['p_a', 'p_other'])).broken[0].why, /p_other/);
  assert.equal(first(signature('lumen_one', ['p_a', 'p_b', 'p_new'])).broken[0].where, 'src/x.js:1');
  assert.match(first(signature('lumen_one', ['p_a', 'p_b'], 2, false)).broken[0].why, /aucun joueur/);
  assert.deepEqual(confront(calls, good.slice(1)).absent, [{ name: 'lumen_one', where: 'src/x.js:1' }]);
  assert.match(confront(calls, [...good.slice(0, 2), signature('lumen_three', ['p_a']), good[3]]).broken[0].why, /p_a/);
});
test('a function leads to the migration that last defined it', () => {
  assert.match(lastMigration('lumen_admin_module_pause'), /module_pauses_1458/);
});
