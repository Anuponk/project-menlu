// #1585 to #1590 without a browser: the catalogue and its SQL copy, levels at their thresholds,
// the client (rare reads, memory, account change, closing), invitations, the cockpit switch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { DEFAULT_LOOK, GRADE_STEPS, ITEMS, SLOTS, TITLE_STEPS, celebration, dressedLook, praised, roman, stepById, voyagerModel } from '../src/campaign/voyager-catalogue.js';
import { VOYAGER_CLOSED_MS, VOYAGER_KEEP_MS, VOYAGER_OPENED_MS, VOYAGER_OPEN_MS, createVoyager } from '../src/persistence/voyager.js';
import { INVITE_KEEP_MS, createInviteReceiver, inviteUrl } from '../src/acquisition/invite-code.js';
import { avatarSvg, iconSvg, itemSvg } from '../src/ui/voyager-avatar.js';
import { voyagerFormHtml, voyagerPanel, voyagerPayload } from '../src/admin/voyager.js';
import { locales } from '../src/ui/i18n.js';

const sql = fs.readFileSync(new URL('../supabase/migrations/20270101100000_celestial_voyager_1585.sql', import.meta.url), 'utf8');
const avatars = fs.readFileSync(new URL('../supabase/migrations/20270102120000_voyager_avatars_1588.sql', import.meta.url), 'utf8');
const memory = () => {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
};
const answer = (extra = {}) => ({
  v: 1, active: true, xp: 70, metrics: { quests: 7, dailyStreak: 9 }, streak: { current: 2 }, fresh: [],
  steps: ['scout-1', 'scout-2', 'scout-3', 'guardian-1', 'first_light-1'].map((id) => ({ id, at: null })), look: { ...DEFAULT_LOOK }, ...extra,
});

test('the server and the game hold the same levels and items', () => {
  const read = (text) => [...text.slice(text.indexOf('-- BEGIN CATALOGUE'), text.indexOf('-- END CATALOGUE')).matchAll(/^ {2}\((.+?)\),?$/gm)].map((m) => m[1].split(',').map((v) => (v === 'null' ? null : v.startsWith("'") ? v.slice(1, -1) : Number(v))));
  const rows = read(sql), collection = read(avatars);
  const steps = [['grade', GRADE_STEPS], ['title', TITLE_STEPS]].flatMap(([kind, list]) => list.map((s, i) => [s.id, kind, s.track, s.level, i + 1, s.metric, s.target, s.xp]));
  assert.deepEqual(rows.filter((r) => r.length === 8), steps);
  assert.deepEqual(collection, ITEMS.map((i) => [i.slot, i.id, i.step, ITEMS.filter((o) => o.slot === i.slot).indexOf(i) + 1]));
  const known = new Map(ITEMS.map((i) => [i.slot + i.id, i.step]));
  for (const [slot, id, step] of rows.filter((r) => r.length === 3)) assert.equal(known.get(slot + id), step, 'a former item keeps its id and its level: ' + id);
  assert.ok(ITEMS.every((i) => !i.step || stepById(i.step)), 'every item opens with a known level');
});
test('grades rise on both conditions and XP never holds back a proven quest', () => {
  for (let i = 1; i < GRADE_STEPS.length; i++) {
    assert.ok(GRADE_STEPS[i].xp > GRADE_STEPS[i - 1].xp, GRADE_STEPS[i].id);
    if (GRADE_STEPS[i].metric === GRADE_STEPS[i - 1].metric) assert.ok(GRADE_STEPS[i].target > GRADE_STEPS[i - 1].target);
  }
  for (const step of GRADE_STEPS.filter((s) => s.metric === 'quests')) assert.equal(step.xp, 10 * step.target);
  assert.deepEqual([1, 4, 9, 10, 14, 40, 0].map(roman), ['I', 'IV', 'IX', 'X', 'XIV', 'XL', '']);
});
test('the model shows what the server granted, never more', () => {
  const m = voyagerModel(answer());
  // Seven quests, but Gardien II is not granted yet: the grade stays the granted one.
  assert.equal(m.grade.id, 'guardian-1');
  assert.deepEqual([m.next.step.id, m.next.have, m.next.need, m.next.xp, m.next.needXp], ['guardian-2', 5, 5, 50, 50]);
  assert.deepEqual(m.streak, { current: 2, best: 9 });
  assert.equal(m.items.find((i) => i.id === 'fox').unlocked, true);
  assert.equal(m.items.find((i) => i.id === 'owl').unlocked, false);
  assert.equal(m.nextItem.id, 'moon');
  assert.deepEqual(SLOTS.map((slot) => ITEMS.filter((i) => i.slot === slot && i.art).length), [40, 15, 15]);
  const top = voyagerModel(answer({ steps: GRADE_STEPS.map((s) => ({ id: s.id })) }));
  assert.equal(top.next, null);
  // A newer server: unknown levels, items and metrics change nothing and break nothing.
  const later = voyagerModel(answer({ steps: [{ id: 'sky_master-11' }, { id: 'guardian-1' }], look: { guardian: 'unicorn', frame: 'celestial', halo: null, title: 'later' }, fresh: ['sky_master-11'] }));
  assert.equal(later.grade.id, 'guardian-1');
  assert.deepEqual(later.look, { ...DEFAULT_LOOK, frame: 'celestial' });
  assert.deepEqual(later.fresh, []);
  for (const data of [null, {}, { v: 1, active: false }, { v: 2, active: true }]) assert.equal(voyagerModel(data), null);
  assert.equal(voyagerModel({ v: 1, active: true }).grade.id, 'scout-1', 'missing data is a start, not a crash');
});
test('one announcement: the highest new grade, else a title', () => {
  const say = (...ids) => celebration(voyagerModel(answer({ fresh: ids })));
  assert.equal(say(), null);
  const many = say('guardian-1', 'guardian-3', 'podium-1');
  assert.deepEqual([many.step.id, many.grade, many.items.map((i) => i.id)], ['guardian-3', true, ['fox', 'ice', 'lunar_veil', 'celestial', 'starry']]);
  assert.deepEqual([say('duelist-1').step.id, say('duelist-1').grade], ['duelist-1', false]);
});
test('congratulations: one grade, each title at its highest level, a beginner left in peace', () => {
  const said = (...ids) => praised(ids).map((step) => step.id);
  assert.deepEqual(said('scout-2', 'scout-3', 'first_light-1'), []);
  assert.deepEqual(said('guardian-1', 'guardian-3', 'podium-1', 'podium-2', 'explorer-1', 'podium-1'), ['guardian-3', 'podium-2', 'explorer-1']);
  assert.deepEqual(said('explorer-1', 'later-9'), ['explorer-1']);
});
test('an avatar dressed by itself: the best won on a starting guardian, never a choice', () => {
  const steps = ['guardian-1', 'podium-1', 'daily_watch-1'].map((id) => ({ id }));
  const said = (look) => dressedLook(voyagerModel(answer({ steps, look: { ...DEFAULT_LOOK, ...look } }))).map((i) => i.id);
  assert.deepEqual(said({ frame: 'celestial', halo: 'glow_snow' }), ['celestial', 'glow_snow']);
  assert.deepEqual(said({ frame: 'celestial' }), ['celestial']);
  assert.deepEqual(said({}), [], 'nothing worn');
  assert.deepEqual(said({ frame: 'podium', halo: 'glow_snow' }), [], 'a lesser frame was chosen');
  assert.deepEqual(said({ guardian: 'fox', frame: 'celestial', halo: 'glow_snow' }), [], 'a guardian is always chosen');
});
test('drawings: every item and track, an unknown one falls back, no outside file', () => {
  for (const item of ITEMS) assert.match(avatarSvg({ ...DEFAULT_LOOK, [item.slot]: item.id }, 10), /^<svg .*aria-hidden="true".*<\/svg>$/);
  assert.equal(avatarSvg({ guardian: 'constructor', frame: '<b>', halo: null }), avatarSvg(DEFAULT_LOOK));
  assert.equal(avatarSvg(null), avatarSvg(DEFAULT_LOOK));
  // In the collection, an item is shown alone.
  for (const item of ITEMS) {
    const alone = itemSvg(item.slot, item.id, 10), pictures = alone.match(/data-art="[^"]+"/g) ?? [];
    assert.match(alone, /^<svg .*<(image|path|circle) .*<\/svg>$/, item.id);
    assert.deepEqual(pictures, item.art ? [`data-art="${item.slot}:${item.id}"`] : []);
    assert.doesNotMatch(alone, /r="41"/, 'no background');
  }
  const all = ITEMS.map((i) => avatarSvg({ [i.slot]: i.id })).join('') + [...GRADE_STEPS, ...TITLE_STEPS].map((s) => iconSvg(s.track)).join('');
  assert.doesNotMatch(all, /url\(|NaN|undefined/);
  // Every illustration exists in both sizes, is used, stays light, and nothing else is kept.
  const folder = new URL('../src/ui/avatars/', import.meta.url), wanted = ITEMS.filter((i) => i.art).flatMap((i) => [128, 256].map((size) => `${i.slot}-${i.id}-${size}.webp`));
  assert.deepEqual(fs.readdirSync(folder).sort(), wanted.sort());
  for (const name of wanted) assert.ok(fs.statSync(new URL(name, folder)).size < (name.includes('-128') ? 12e3 : 30e3), name);
  for (const [, href] of all.matchAll(/href="([^"]+)"/g)) assert.ok(fs.existsSync(new URL(href)), href);
  assert.doesNotMatch(avatarSvg(DEFAULT_LOOK), /data-art="(frame|halo)/, 'the starting avatar: a guardian alone');
  assert.match(avatarSvg({ guardian: 'owl' }, 1, { large: true }), /guardian-owl-256\.webp/);
});
test('every level, item and condition has its words in six languages', async () => {
  const words = [...new Set([...GRADE_STEPS, ...TITLE_STEPS].flatMap((s) => ['name.' + s.track, 'need.' + s.metric, (GRADE_STEPS.includes(s) ? 'tip.' : 'goal.') + s.track])), ...ITEMS.map((i) => 'item.' + i.id)];
  for (const code of ['fr', 'en', 'es', 'de', 'it', 'pt']) {
    const messages = locales[code]?.messages ?? (await import(`../src/ui/locales/${code}.js`)).default;
    for (const word of words) assert.ok(messages['voyager.' + word], code + ' ' + word);
  }
});

function client({ data = answer(), who = 'a' } = {}) {
  const world = { now: 1e12, who, data, error: null, calls: [], changes: 0, storage: memory() };
  world.make = () => createVoyager({
    storage: world.storage, owner: () => world.who, now: () => world.now, onChange: () => world.changes++,
    rpc: async (name, args) => {
      world.calls.push([name, args]);
      await world.gate;
      return world.error ? { error: world.error } : { data: typeof world.data === 'function' ? world.data(name, args) : world.data };
    },
  });
  world.state = world.make();
  return world;
}
test('closed: nothing shown, asked rarely, sooner when Mon espace opens', async () => {
  const w = client({ data: { v: 1, active: false } });
  await w.state.refresh();
  assert.equal(w.state.active(), false);
  assert.equal(w.state.model(), null);
  await w.state.refresh();
  await w.state.refresh({ won: true });
  assert.equal(w.calls.length, 1, 'a win of a closed account costs nothing');
  w.now += VOYAGER_OPENED_MS;
  await w.state.refresh({ opened: true });
  assert.equal(w.calls.length, 2);
  w.now += VOYAGER_CLOSED_MS - 1;
  await w.state.refresh();
  assert.equal(w.calls.length, 2);
  w.now += 1;
  await w.state.refresh();
  assert.equal(w.calls.length, 3);
  assert.deepEqual([...(await w.state.looks(['Alice'])).keys()], []);
  assert.equal(w.calls.length, 3, 'no appearance asked');
});
test('open: kept on the device, read again after a win, never for another account', async () => {
  const w = client({ data: answer({ fresh: ['guardian-1'] }) });
  await w.state.refresh();
  assert.equal(w.state.active(), true);
  const reopened = w.make();
  assert.equal(reopened.model().grade.id, 'guardian-1');
  assert.deepEqual(reopened.model().fresh, [], 'announced once');
  await w.state.refresh();
  assert.equal(w.calls.length, 1);
  await w.state.refresh({ won: true });
  assert.equal(w.calls.length, 2);
  w.now += VOYAGER_OPEN_MS;
  await w.state.refresh();
  assert.equal(w.calls.length, 3);
  w.who = 'b';
  assert.equal(w.state.active(), false, 'another account on the same device');
  w.who = null;
  assert.equal(await w.state.refresh(), false);
  assert.equal(w.calls.length, 3, 'a guest asks nothing');
});
test('offline: the last voyage for a day, then nothing; damaged or future memory opens nothing', async () => {
  const w = client();
  await w.state.refresh();
  w.error = { message: 'Failed to fetch' };
  w.now += VOYAGER_KEEP_MS - 1;
  await w.state.refresh();
  assert.equal(w.state.active(), true);
  w.now += 1;
  assert.equal(w.state.active(), false);
  for (const text of ['{', '[]', JSON.stringify({ owner: 'a', at: w.now + 1, data: answer() })]) {
    w.storage.setItem('lumenVoyagerV1', text);
    assert.equal(w.make().active(), false, text);
  }
});
test('the pilot closes or the function is missing: the screens leave at once', async () => {
  for (const error of [{ code: '42501', message: 'voyager_unavailable' }, { code: 'PGRST202', message: 'none' }]) {
    const w = client();
    await w.state.refresh();
    w.error = error;
    await assert.rejects(w.state.equip(DEFAULT_LOOK));
    assert.equal(w.state.active(), false);
  }
  const w = client();
  await w.state.refresh();
  w.error = { code: '42501', message: 'account mismatch' };
  await assert.rejects(w.state.equip(DEFAULT_LOOK));
  assert.equal(w.state.active(), true, 'another refusal keeps the screens');
});
test('an answer for the previous account is dropped; a win during a read is asked again', async () => {
  const w = client();
  let open;
  w.gate = new Promise((done) => (open = done));
  const first = w.state.refresh();
  w.who = 'b';
  open();
  assert.equal(await first, false);
  assert.equal(w.state.active(), false);
  w.who = 'a';
  w.gate = null;
  await w.state.refresh();
  w.now += VOYAGER_OPEN_MS;
  w.gate = new Promise((done) => (open = done));
  const reading = w.state.refresh(), win = w.state.refresh({ won: true });
  open();
  await Promise.all([reading, win]);
  assert.equal(w.calls.length, 4);
});
test('appearances: one grouped read per ten minutes, missing names and failures included', async () => {
  const w = client({ data: (name) => (name === 'lumen_voyager' ? answer() : [{ nickname: 'Alice', guardian: 'owl' }]) });
  await w.state.refresh();
  const looks = await w.state.looks([' Alice', 'ALICE', 'Zoé', '', null]);
  assert.deepEqual([looks.get('alice').guardian, looks.get('zoé')], ['owl', null]);
  assert.deepEqual(w.calls.at(-1), ['lumen_voyager_looks', { p_nicknames: ['alice', 'zoé'] }]);
  await w.state.looks(['Alice', 'Zoé']);
  assert.equal(w.calls.length, 2);
  await w.state.looks(Array.from({ length: 90 }, (_, i) => 'n' + i));
  assert.equal(w.calls.at(-1)[1].p_nicknames.length, 60);
});
test('invitation: one code per account; kept for a new player only, given once', async () => {
  const w = client({ data: (name) => (name === 'lumen_voyager_invite' ? 'abcdef012345' : answer({ invites: true })) });
  await w.state.refresh();
  assert.equal(await w.state.inviteCode(), 'abcdef012345');
  assert.equal(await w.state.inviteCode(), 'abcdef012345');
  assert.equal(w.calls.length, 2);
  // The pilot, or a server that says nothing: no code is even asked for.
  for (const invites of [false, undefined]) {
    const pilot = client({ data: answer({ invites }) });
    await pilot.state.refresh();
    assert.equal(await pilot.state.inviteCode(), null);
    assert.equal(pilot.calls.length, 1);
    assert.equal(pilot.state.model().titles.some((title) => title.track === 'ambassador'), false);
  }
  const href = inviteUrl('https://lumen.nopuna.fr/go/?s=invite', 'abcdef012345');
  assert.equal(href, 'https://lumen.nopuna.fr/go/?s=invite&i=abcdef012345');
  let now = 1e12, out = false;
  const storage = memory(), sent = [];
  const receiver = createInviteReceiver({ storage, optedOut: () => out, now: () => now });
  const server = (error) => ({ rpc: async (name, args) => (sent.push([name, args]), { error }) });
  receiver.capture(href, { newPlayer: false });
  receiver.capture('https://lumen.nopuna.fr/go/?i=%3Cb%3E', { newPlayer: true });
  out = true;
  receiver.capture(href, { newPlayer: true });
  assert.equal(receiver.pending(), false);
  out = false;
  receiver.capture(href, { newPlayer: true });
  receiver.capture(href.replace('abcdef', '000000'), { newPlayer: true });
  await receiver.send(null);
  await receiver.send(server({ message: 'down' }));
  assert.equal(receiver.pending(), true, 'kept after a failure');
  await receiver.send(server(null));
  await receiver.send(server(null));
  assert.deepEqual(sent.map(([, a]) => a.p_code), ['abcdef012345', 'abcdef012345'], 'the first link, then nothing');
  receiver.capture(href, { newPlayer: true });
  now += INVITE_KEEP_MS;
  assert.equal(receiver.pending(), false, 'a week at most');
});
test('cockpit: starts with the pilot, opens in a second step, never guesses an unreadable state', () => {
  const html = (mode, extra = {}) => voyagerPanel({ v: 1, mode, usage: {}, history: [], ...extra });
  assert.match(html('off'), /Désactivé.*Allumer en pilote/s);
  assert.doesNotMatch(html('off'), /Ouvrir à tous|Éteindre/);
  const pilot = html('pilot', { pilot: { nickname: '<i>C', mine: true } });
  assert.match(pilot, /&lt;i&gt;C \(votre compte\).*Éteindre.*Ouvrir à tous/s);
  assert.match(html('all'), /Éteindre.*Revenir au pilote/s);
  for (const reply of [null, {}, { v: 1, mode: 'constructor' }]) assert.match(voyagerPanel(reply), /État illisible/);
  assert.doesNotMatch(voyagerPanel(null), /data-action="voyager-form"/);
  assert.match(voyagerFormHtml('all:pilot'), /name="confirm" required/);
  assert.equal(voyagerFormHtml('half:off'), '');
  assert.deepEqual(voyagerPayload('pilot:off', { reason: ' essai ', pilot: '' }, 'me').payload, {
    p_expected_user_id: 'me', p_action: 'set', p_mode: 'pilot', p_expected_mode: 'off', p_reason: 'essai', p_pilot_nickname: null,
  });
  assert.ok(voyagerPayload('all:pilot', { reason: 'essai' }, 'me').error);
  assert.ok(voyagerPayload('off:pilot', { reason: 'x' }, 'me').error);
});
test('the migration leaves the switch off and touches no paused function', () => {
  assert.match(sql, /mode text not null default 'off'/);
  assert.match(sql, /insert into lumen_commands\.voyager_control\(singleton\) values\(true\) on conflict do nothing/);
  assert.doesNotMatch(sql, /module_pauses|lumen_admin_module_pause|store_settings\s+set|cron\./);
});
