// #1468: load on a DISPOSABLE local PostgreSQL only, never on a shared or production project:
// any host other than this machine is refused. Not part of the CI. Players arrive at a given
// rate, whatever the server does (open loop), and share a small pool of connections, like
// PostgREST. A step stops being held when the queue grows instead of emptying.
// Usage: PGPASSWORD=… node scripts/load-test.mjs [--steps 2,5,10] [--seconds 15] [--pool 10] [--seed n]
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openRealSql } from './fixtures/real-sql.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';

const text = (name, value) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : value);
const STEPS = text('--steps', '2,5,10,20,40').split(',').map(Number), SECONDS = Number(text('--seconds', 15)), POOL = Number(text('--pool', 10)), TIMEOUT = 10000;
assert.ok(['localhost', '127.0.0.1', '::1'].includes(process.env.PGHOST || 'localhost'), 'refused: disposable local database only');
assert.ok(STEPS.every((s) => s > 0 && s <= 200) && SECONDS >= 5 && SECONDS <= 120 && POOL >= 1 && POOL <= 40, 'bounded steps only');
let seed = Number(text('--seed', 1468)) >>> 0;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pick = (list) => list[Math.floor(random() * list.length)];

const connections = [];
for (let i = 0; i < POOL; i++) connections.push(await openRealSql('load_test_' + i));
const [{ strict: sql, quote, rpc, forget }] = connections;
const known = new Map(JSON.parse(await sql('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;')));
const quests = canonicalQuestList().filter((q) => known.has(q.id) && (q.gridRevision ?? 0) === known.get(q.id));
const playable = quests.filter((q) => q.legacyIndex === null && known.get(q.id) === 0);

// --- Players of three sizes, most of them small, from the game's own rules -----------------------
const SIZES = [['petit', 8, 60], ['moyen', 120, 30], ['grand', 600, 10]], players = [], first = {};
for (const [size, count, number] of SIZES) {
  const profile = { solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, daily: { dates: {}, rewards: {} }, challenges: {},
    xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 9 };
  quests.slice(0, count).forEach((q, i) => applyQuestVictory(profile, q, { seconds: 40 + (i % 200), qualifying: true, qualifiedDay: '2026-12-01', qualifiedAt: '2026-12-01T10:00:00.000Z' }));
  for (let i = 0; i < number; i++) {
    const id = randomUUID(), nickname = 'L' + id.slice(0, 8);
    await sql(`insert into auth.users(id,email_confirmed_at) values(${quote(id)},now());`);
    const made = await rpc(id, 'lumen_initialize_profile', { p_payload: profile, p_expected_user_id: id });
    assert(!made.error, size + ' ' + JSON.stringify(made.error));
    await rpc(id, 'lumen_commit_wallet_command', { p_operation_id: 'wallet-establish-v1', p_expected_user_id: id, p_request: { kind: 'establish' } });
    await sql(`insert into lumen.profiles(user_id,nickname,nickname_ready) values(${quote(id)},${quote(nickname)},true) on conflict(user_id) do update set nickname=excluded.nickname,nickname_ready=true;`);
    await rpc(id, 'lumen_ranking_membership', { p_enabled: true, p_nickname: nickname });
    // The very first victory of an account already far along rebuilds its rankings, once: an
    // ordinary player is past it. Measured apart, or it would hide everything else.
    const at = new Date(Date.now() - 3600000).toISOString(), began = performance.now();
    const won = await rpc(id, 'lumen_commit_quest_command', { p_operation_id: randomUUID(), p_expected_user_id: id, p_quest_id: playable[0].id, p_base_sha256: null,
      p_facts: { seconds: 300, assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: false, qualifiedDay: at.slice(0, 10), qualifiedAt: at } });
    assert(!won.error, JSON.stringify(won.error));
    (first[size] ??= []).push(performance.now() - began);
    players.push({ id, size });
  }
}
await sql('analyze;');
const size = JSON.parse(await sql(`select jsonb_object_agg(size,ko) from (select case when n<50 then 'petit' when n<300 then 'moyen' else 'grand' end as size,round(avg(length(payload::text))/1000) as ko from (select payload,(select count(*) from jsonb_object_keys(payload->'performances'))+(select count(*) from jsonb_object_keys(coalesce(payload->'canonicalQuestState','{}'))) as n from lumen.profile_snapshots where user_id=any(array[${players.map((p) => quote(p.id)).join(',')}]::uuid[])) x group by 1) y;`));
for (const [name, count, number] of SIZES) console.log(`${number} joueurs « ${name} » : ${count} quêtes, ${size[name]} Ko, première victoire du compte ${Math.round(first[name].reduce((a, b) => a + b) / first[name].length)} ms`);

// --- What a player asks for ------------------------------------------------------------------------
const journeys = {
  'démarrage': (p) => [['lumen_restore_profile', { p_expected_user_id: p.id }], ['lumen_ranking_account', {}]],
  'fin de quête': (p) => {
    const quest = pick(playable), id = randomUUID(), at = new Date(Date.now() - 300000).toISOString(), seconds = 20 + Math.floor(random() * 200);
    const facts = { seconds, assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: false, qualifiedDay: at.slice(0, 10), qualifiedAt: at,
      timing: { version: 1, gridRevision: 0, helpUses: { hint: 0, verify: 0, guided: 0 } } };
    return [['lumen_ranking_begin', { p_operation_id: id, p_quest_id: quest.id, p_grid_revision: 0, p_started_at: at }],
      ['lumen_commit_quest_command', { p_operation_id: id, p_expected_user_id: p.id, p_quest_id: quest.id, p_facts: facts, p_base_sha256: null }],
      ['lumen_ranking_finish', { p_operation_id: id, p_hint_uses: 0, p_verify_uses: 0 }]];
  },
  'classement': () => [['lumen_ranking_board', { p_quest_id: pick(playable).id, p_grid_revision: 0 }]],
};
const MIX = [['démarrage', 0.35], ['fin de quête', 0.45], ['classement', 0.2]];
const draw = () => { let r = random(); for (const [name, share] of MIX) if ((r -= share) < 0) return name; return MIX[0][0]; };

const free = [...connections], queue = [];
function connection() { return free.length ? Promise.resolve(free.pop()) : new Promise((resolve) => queue.push(resolve)); }
function release(c) { const next = queue.shift(); if (next) next(c); else free.push(c); }
async function call(player, name, args, stats) {
  const asked = performance.now(), c = await connection();
  let reply;
  // Past the ten seconds a browser would wait for a read, the player has already given up.
  if (performance.now() - asked > TIMEOUT) { release(c); stats.errors++; return false; }
  try { reply = await c.rpc(player.id, name, args); } finally { release(c); }
  stats.bytes += JSON.stringify(reply.data ?? '').length;
  stats.calls++;
  if (reply.error) { stats.errors++; stats.reasons.add(name + ' ' + reply.error.code + ' ' + String(reply.error.message).slice(0, 80)); return false; }
  return true;
}
async function journey(name, player, stats) {
  const from = performance.now();
  for (const [fn, args] of journeys[name](player)) if (!(await call(player, fn, args, stats))) return;
  (stats.times[name] ??= []).push(performance.now() - from);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const blank = () => ({ times: {}, calls: 0, bytes: 0, errors: 0, reasons: new Set() });
const quantile = (list, q) => (list?.length ? Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))]) : null);

const lines = [];
for (const rate of STEPS) {
  const stats = blank(), running = [], from = performance.now();
  for (let n = 0; n < rate * SECONDS; n++) {
    const wait = (n / rate) * 1000 - (performance.now() - from);
    if (wait > 0) await sleep(wait);
    running.push(journey(draw(), pick(players), stats));
  }
  const left = queue.length, stopped = performance.now();
  await Promise.all(running);
  const all = Object.values(stats.times).flat(), took = (performance.now() - from) / 1000;
  lines.push({ palier: rate + '/s', 'parcours servis/s': +(all.length / took).toFixed(1), 'P50 ms': quantile(all, 0.5), 'P95 ms': quantile(all, 0.95), 'fin de quête P95': quantile(stats.times['fin de quête'], 0.95),
    erreurs: stats.errors, 'Mo': +(stats.bytes / 1e6).toFixed(1), 'file à la fin': left, 'retour au calme ms': Math.round(performance.now() - stopped), tenu: left < POOL && stats.errors === 0 });
  for (const r of stats.reasons) console.log('  refus : ' + r);
  if (left > 1500) break;
}
// Everybody comes back at once after an outage.
const storm = blank(), from = performance.now();
await Promise.all(players.map((p) => journey('démarrage', p, storm)));
console.table(lines);
console.log(`reconnexion de ${players.length} joueurs ensemble : ${Math.round(performance.now() - from)} ms, P50 ${quantile(storm.times['démarrage'], 0.5)} ms, P95 ${quantile(storm.times['démarrage'], 0.95)} ms, ${(storm.bytes / 1e6).toFixed(1)} Mo, ${storm.errors} erreur`);
const firstBad = lines.find((l) => !l.tenu);
console.log(firstBad ? `premier palier non tenu : ${firstBad.palier}` : 'tous les paliers sont tenus');
const receipts = JSON.parse(await sql(`select jsonb_build_object('receipts',count(*),'lost',count(*) filter(where not coalesce((s.payload->'canonicalQuestState'->(c.request->>'questId')->>'solved')::boolean,false)))
 from lumen_commands.canonical_receipts c join lumen.profile_snapshots s using(user_id) where c.user_id=any(array[${players.map((p) => quote(p.id)).join(',')}]::uuid[]);`));
console.log(`victoires enregistrées : ${receipts.receipts}, absentes de la progression : ${receipts.lost}`);
await forget(players.map((p) => p.id));
for (const c of connections.reverse()) await c.close();
process.exit(receipts.lost ? 1 : 0);
