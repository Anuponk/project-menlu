// #1458: emergency pauses on the client and their cockpit panel.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { applyStillness, createModulePauses, guardPausedCalls, PAUSABLE_MODULES, PAUSED_CALLS, PAUSED_CODE, PAUSES_ABSENT_MS, PAUSES_KEEP_MS, PAUSES_KEY, PAUSES_READ_MS } from '../src/persistence/module-pauses.js';
import { gameScreenSource } from './game-screen-source.mjs';
import { pausableModules, pauseFormHtml, pausePayload, pausesModel, pausesPanel } from '../src/admin/operations.js';

const memory = (start = {}) => {
  const map = new Map(Object.entries(start));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k), map };
};
const answer = (data) => async () => ({ data, error: null });

test('each module is paused alone, then resumed, and remembered for the next opening', async () => {
  for (const module of PAUSABLE_MODULES) {
    let time = 1e12;
    const storage = memory(), changes = [];
    const pauses = createModulePauses({ storage, now: () => time, onChange: (c) => changes.push(...c) });
    assert.deepEqual(pauses.list(), []);
    await pauses.refresh(answer([module, 'unknown']));
    assert.deepEqual(pauses.list(), [module]);
    assert.deepEqual(createModulePauses({ storage, now: () => time + 1000 }).list(), [module], 'applies before the first read');
    time += PAUSES_READ_MS;
    await pauses.refresh(answer([]));
    assert.deepEqual([pauses.list(), changes, storage.map.size], [[], [module, module], 0]);
  }
});

test('an unreadable configuration pauses nothing, keeps the last pause a day, and is not asked in a loop', async () => {
  let time = 1e12, reads = 0;
  const failures = [async () => ({ data: null, error: { code: 'PGRST202' } }), async () => { throw Error('offline'); }, answer('daily'), answer(null)];
  for (const failure of failures) {
    const pauses = createModulePauses({ storage: memory(), now: () => time });
    assert.equal(await pauses.refresh(failure), false);
    assert.deepEqual(pauses.list(), []);
  }
  const pauses = createModulePauses({ storage: memory({ [PAUSES_KEY]: JSON.stringify({ at: time - 1000, paused: ['daily'] }) }), now: () => time });
  const failing = async () => { reads++; throw Error('offline'); };
  for (let n = 0; n < 20; n++) await pauses.refresh(failing);
  assert.equal(reads, 1, 'one attempt per quarter of an hour, even after a failure');
  assert.equal(pauses.isPaused('daily'), true, 'the known pause holds');
  time += PAUSES_KEEP_MS;
  assert.equal(pauses.isPaused('daily'), false, 'and ends without news after a day');
  for (const broken of ['{', '[]', '{"at":"x","paused":["daily"]}', JSON.stringify({ at: time + 1e6, paused: ['daily'] })])
    assert.deepEqual(createModulePauses({ storage: memory({ [PAUSES_KEY]: broken }), now: () => time }).list(), []);
  const denied = { getItem() { throw Error('denied'); }, setItem() { throw Error('full'); }, removeItem() {} };
  const full = createModulePauses({ storage: denied, now: () => time });
  await full.refresh(answer(['social']));
  assert.equal(full.isPaused('social'), true, 'a full store does not cancel the pause');
});

test('before the migration, the missing function is asked once in six hours, also across openings', async () => {
  let time = 1e12, reads = 0;
  const storage = memory(), read = async () => { reads++; return { data: null, error: { code: 'PGRST202' } }; };
  await createModulePauses({ storage, now: () => time }).refresh(read);
  for (let n = 0; n < 5; n++) { time += PAUSES_READ_MS; await createModulePauses({ storage, now: () => time }).refresh(read); }
  assert.equal(reads, 1);
  time += PAUSES_ABSENT_MS;
  const later = createModulePauses({ storage, now: () => time });
  await later.refresh(answer(['daily']));
  assert.deepEqual(later.list(), ['daily'], 'then the pauses work without a new version');
});

test('paused calls never leave; what is started, owned or pending always does', async () => {
  const sent = [];
  const client = { rpc(name) { assert.equal(this, client, 'the client keeps its context'); sent.push(name); return Promise.resolve({ data: name, error: null }); } };
  const pauses = createModulePauses({ storage: null });
  guardPausedCalls(client, pauses);
  await client.rpc('lumen_daily_begin');
  assert.deepEqual(sent.splice(0), ['lumen_daily_begin'], 'nothing is held without a pause');
  await pauses.refresh(answer(PAUSABLE_MODULES));
  for (const name of Object.values(PAUSED_CALLS).flat()) {
    const reply = await client.rpc(name, {});
    if (name === 'lumen_daily_today') assert.deepEqual(reply, { data: { enabled: false }, error: null });
    else assert.equal(reply.error.code, PAUSED_CODE);
  }
  assert.deepEqual(sent, []);
  const kept = ['lumen_ranking_begin', 'lumen_ranking_finish', 'lumen_daily_finish', 'lumen_commit_quest_command', 'lumen_commit_canonical_victory', 'lumen_cas_profile', 'lumen_get_entitlements',
    'lumen_get_commerce_state', 'lumen_daily_push_v1', 'lumen_social_push_v1', 'lumen_friend_remove', 'lumen_friend_respond', 'lumen_circle_leave', 'lumen_circle_delete', 'lumen_paused_modules'];
  for (const name of kept) await client.rpc(name);
  assert.deepEqual(sent, kept);
});

test('every held call exists in the game: a renamed one would silently escape its pause', () => {
  const sources = fs.readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('module-pauses')).map((f) => fs.readFileSync('src/' + f, 'utf8')).join('\n');
  for (const name of Object.values(PAUSED_CALLS).flat()) assert.ok(new RegExp('[\'"`]' + name + '[\'"`]').test(sources), name);
  const game = gameScreenSource();
  assert.equal((game.match(/supabase\.createClient\(/g) || []).length, 2, 'a new client must be guarded too');
  assert.match(game, /createClient:\(\)=>guardPausedCalls\(governServiceCalls\(/);
  assert.match(game, /guardPausedCalls\(governServiceCalls\(lumenSupabase,serviceLoad,[^\n]*\),modulePauses\);/);
});

test('a purchase pause closes the three ways to pay, never the reading of a payment already made', () => {
  const game = gameScreenSource();
  const closed = /modulePauses\.isPaused\('purchases'\)/;
  for (const name of ['visitorPurchaseAvailable', 'purchaseWithStripe'])
    assert.match(game.slice(game.indexOf('function ' + name + '('), game.indexOf('\n}', game.indexOf('function ' + name + '('))).split('\n').slice(0, 3).join('\n'), closed, name);
  assert.match(game, /if\(!playBoundCheckoutAvailable\(\)\)return;\n if\(modulePauses\.isPaused\('purchases'\)\)/, 'Google Play');
  assert.match(game, /isPaused\('purchases'\)\?\{purchasesAvailable:false\}/, 'the offer says it is closed');
  assert.doesNotMatch(game.slice(game.indexOf('function stripeAvailable('), game.indexOf('async function stripeTransport')), closed, 'restoration shares this control');
  const back = game.slice(game.indexOf('async function handleStripeReturn'), game.indexOf('finally{stripeReturnInFlight=false}'));
  assert.doesNotMatch(back, closed, 'coming back from Stripe is never held');
});

test('animations at rest use the reduced motion of the system, and give it back', () => {
  const root = { attributes: new Set(), toggleAttribute(name, on) { on ? this.attributes.add(name) : this.attributes.delete(name); } };
  const native = (media) => ({ matches: false, media });
  const win = { document: { documentElement: root }, matchMedia: native };
  applyStillness(win, true);
  applyStillness(win, true);
  assert.equal(win.matchMedia('(prefers-reduced-motion: reduce)').matches, true);
  assert.equal(win.matchMedia('(max-width: 600px)').matches, false);
  assert.ok(root.attributes.has('data-lumen-still'));
  applyStillness(win, false);
  assert.equal(win.matchMedia, native);
  assert.equal(root.attributes.size, 0);
});

test('the cockpit says an unreadable state, escapes reasons and asks for one', () => {
  for (const reply of [null, {}, { v: 2, modules: [] }]) {
    assert.equal(pausesModel(reply), null);
    assert.match(pausesPanel(reply), /État illisible/);
    assert.doesNotMatch(pausesPanel(reply), /actifs|data-action/);
  }
  assert.deepEqual(Object.keys(pausableModules), PAUSABLE_MODULES);
  const reply = { v: 1, modules: PAUSABLE_MODULES.map((module) => ({ module, paused: module === 'daily', reason: module === 'daily' ? '<b>panne</b>' : null, updatedAt: '2026-12-28T21:00:00Z' })),
    history: [{ module: 'daily', action: 'pause', reason: 'panne', at: '2026-12-28T21:00:00Z', mine: true }, { module: 'other', action: 'pause' }] };
  const html = pausesPanel(reply);
  assert.match(html, /1 module\(s\) en pause/);
  assert.match(html, /resume:daily/);
  assert.match(html, /pause:rankings/);
  assert.doesNotMatch(html, /<b>panne/);
  assert.equal(pausesModel(reply).history.length, 1);
  assert.match(pauseFormHtml('pause:daily'), /name="reason"/);
  assert.doesNotMatch(pauseFormHtml('resume:daily'), /name="reason"/);
  assert.equal(pauseFormHtml('drop:daily') + pauseFormHtml('pause:toString'), '');
  assert.ok(pausePayload('pause:daily', { reason: ' a ' }, 'me').error);
  assert.deepEqual(pausePayload('pause:daily', { reason: ' panne ' }, 'me'), { name: 'lumen_admin_module_pause', payload: { p_expected_user_id: 'me', p_action: 'pause', p_module: 'daily', p_reason: 'panne' } });
});
