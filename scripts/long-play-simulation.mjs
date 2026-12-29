// #1527: ninety days of play in a few minutes, with the game's real commands and queues against
// the REAL SQL of a disposable PostgreSQL, whose clock is simulated too.
//
//   PGPASSWORD=… node scripts/long-play-simulation.mjs                 90 days, by hand
//   … --smoke                                                          the short run of the CI
//   … --seed 7 --days 31 --only acheteur                               replay what a failure prints
//   … --sabotage score                                                 a divergence it must detect
//
// Four fictitious players: one every day on two devices; a guest who creates an account; a buyer
// whose payment notices arrive twice, then a refund; one who disappears for days with victories
// waiting. The period crosses a change to summer time. After every return to the network:
//   no command waits; one receipt per victory and per hint; no quest, badge or purchase is lost;
//   each published score is the best accepted run and never gets worse; the daily challenge keeps
//   the day it was started on; both devices read the same profile; a closed week never changes.
// Works in its own database, a copy dropped at the end. It never reaches any other host.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';
import { loadVerifiedProfile, sameCloudProfile } from '../src/persistence/cloud-profile.js';
import { clientOf } from './fixtures/client-version.mjs';
import { openRealSql } from './fixtures/real-sql.mjs';
import { deviceFactory, FAULTS, generator } from './fixtures/simulated-device.mjs';

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const SMOKE = process.argv.includes('--smoke');
const SEED = Number(arg('--seed', 1527)), DAYS = Number(arg('--days', SMOKE ? 16 : 90)), ONLY = arg('--only', null), SABOTAGE = arg('--sabotage', null);
const SABOTAGES = ['receipt', 'progress', 'score', 'purchase', 'daily', 'queue'];
if (SABOTAGE && !SABOTAGES.includes(SABOTAGE)) throw Error('--sabotage: ' + SABOTAGES.join(', '));
// Sunday 28 March 2027: 02:00 becomes 03:00 in Paris. The short run is placed around it.
const START = Date.parse(SMOKE ? '2027-03-17T06:00:00Z' : '2027-01-18T06:00:00Z'), HOUR = 3600000, MINUTE = 60000;

const host = process.env.PGHOST || 'localhost', DB = `lumen_long_play_${process.pid}`, SOURCE = process.env.PGDATABASE || 'lumen_test';
if (!/^(localhost|127\.0\.0\.1|\/)/.test(host)) throw Error('refused: ' + host + ' is not this machine');
const admin = (...statements) => execFileSync('psql', ['-h', host, '-U', process.env.PGUSER || 'postgres', '-d', 'postgres', '-qX', '-v', 'ON_ERROR_STOP=1', ...statements.flatMap((s) => ['-c', s])], { stdio: ['ignore', 'pipe', 'pipe'] });
admin(`create database ${DB} template ${SOURCE}`);
process.env.PGDATABASE = DB;
let finished = false;
const drop = () => { if (finished) return; finished = true; try { admin(`drop database if exists ${DB} with (force)`); } catch {} };
process.on('exit', drop);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));

let clock = START;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } };
const real = await openRealSql('long_play');
const { sql, strict, quote } = real;
// The clock of the server: every function, default and trigger of this copy reads the same time.
await strict(`set allow_system_table_mods=on;
create or replace function pg_catalog.now() returns timestamptz language sql stable as $c$ select coalesce(nullif(current_setting('sim.now',true),''),'2027-01-01T00:00:00Z')::timestamptz $c$;
create or replace function pg_catalog.clock_timestamp() returns timestamptz language sql volatile as $c$ select coalesce(nullif(current_setting('sim.now',true),''),'2027-01-01T00:00:00Z')::timestamptz $c$;
reset allow_system_table_mods;
update lumen_commands.feature_flags set enabled=true where name in ('daily_challenge','guest_rankings');`);
let told = null;
const tell = async () => { if (told !== clock) { told = clock; await strict(`set sim.now=${quote(new Date(clock).toISOString())};`); } };
const rpc = async (user, name, args = {}, options) => { await tell(); return real.rpc(user, name, args, options); };
const read = async (query) => { await tell(); return JSON.parse(await strict(query)); };
const wait = (ms) => { clock += Math.round(ms); };
const parisClock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'medium' });
const paris = (at = clock) => parisClock.format(at), day = (at = clock) => paris(at).slice(0, 10);
// The next instant when Paris reads this time: midnight and the hour change need no arithmetic.
const until = (time) => { const target = Date.parse(paris().slice(0, 10) + 'T' + time + 'Z'); let at = clock; for (let i = 0; i < 4; i++) at += target - Date.parse(paris(at).replace(' ', 'T') + 'Z'); if (at > clock) clock = at; };

const known = new Map(await read('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;'));
const quests = canonicalQuestList().filter((q) => q.legacyIndex === null && known.has(q.id) && (q.gridRevision ?? 0) === known.get(q.id)).slice(0, 60);
assert(quests.length === 60, 'the disposable database carries the quest rules');
const seen = Object.fromEntries([...FAULTS, 'storage full', 'abrupt stop'].map((k) => [k, 0]));
const facts = Object.fromEntries(['victoires', 'rejeux', 'indices', 'défis', 'défis passés minuit', 'défis abandonnés', 'reprises contrôlées', 'jours hors ligne', 'semaines closes', 'comptes créés', 'achats', 'remboursements'].map((k) => [k, 0]));
const current = await clientOf(null);
const serve = (user, world, name, args) => rpc(user, name, args, { anonymous: world.guest });
const createDevice = deviceFactory({ serve, quests, seen });
const ok = (answer, what) => { assert(!answer.error, what + ': ' + JSON.stringify(answer.error)); return answer.data; };

async function open(player, payload) {
  const id = randomUUID();
  await tell();
  await strict(`insert into auth.users(id,email_confirmed_at,is_anonymous,created_at) values(${quote(id)},${player.world.guest ? 'null' : 'now()'},${player.world.guest},now());`);
  ok(await rpc(id, 'lumen_initialize_profile', { p_payload: payload, p_expected_user_id: id }, { anonymous: player.world.guest }), 'profile');
  if (!player.world.guest) {
    await current.commitWalletCommand({ rpc: (n, a) => rpc(id, n, a) }, id, 'wallet-establish-v1', { kind: 'establish' });
    await strict(`insert into lumen.profiles(user_id,nickname,nickname_ready) values(${quote(id)},${quote('S' + id.slice(0, 8))},true)
 on conflict(user_id) do update set nickname=excluded.nickname,nickname_ready=true;`);
    ok(await rpc(id, 'lumen_ranking_membership', { p_enabled: true, p_nickname: 'S' + id.slice(0, 8) }), 'ranking');
  }
  player.id = id;
  // A guest lives in one browser: its progress is on the device, not on the server.
  player.devices = (player.world.guest ? [0] : [0, 1]).map(() => createDevice(id, player.world, player.random, current));
  for (const d of player.devices) d.base = await loadVerifiedProfile({ rpc: (n, a) => rpc(id, n, a, { anonymous: player.world.guest }) }, { userId: id });
  Object.assign(player, { victories: [], hints: [], daily: new Map(), scores: {} });
}
const blank = () => ({ solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, daily: { dates: {}, rewards: {} }, challenges: {}, xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 30 });
const PLAYERS = [
  { name: 'assidu', presence: 0.95, outage: 0.25, offline: 0.05 },
  { name: 'invité', presence: 0.85, outage: 0.15, offline: 0.05, guest: true, signup: SMOKE ? 4 : 12 },
  { name: 'acheteur', presence: 0.7, outage: 0.2, offline: 0.1, buys: SMOKE ? 3 : 20, refund: SMOKE ? 9 : 55 },
  { name: 'intermittent', presence: 0.35, outage: 0.3, offline: 0.6 },
];

async function victory(player, device) {
  const { random, world } = player, replay = player.victories.length > 3 && random.chance(0.3);
  const quest = replay ? random.pick(quests.filter((q) => player.victories.some((v) => v.questId === q.id))) : quests[new Set(player.victories.map((v) => v.questId)).size % quests.length];
  const hint = random.chance(0.25), helpUses = { hint: hint ? 1 + Math.floor(random.next() * 3) : 0, verify: random.chance(0.2) ? 1 : 0, guided: 0 };
  const attempt = { attemptId: randomUUID(), resetCount: 0, rankingVersion: 1, startedAt: clock, qualifying: true, helpUses };
  try { await device.ranking.begin(quest, attempt); } catch {}
  const seconds = 25 + Math.floor(random.next() * 240);
  wait(seconds * 1000 + 5000);
  const at = new Date(attempt.startedAt).toISOString(), result = { seconds, assistanceUsed: helpUses.hint + helpUses.verify > 0, mistakeCommitted: random.chance(0.2), qualifying: true, hintUsed: hint, challengeFailed: false,
    qualifiedDay: at.slice(0, 10), qualifiedAt: at, timing: { version: 1, gridRevision: quest.gridRevision ?? 0, helpUses } };
  const operationId = device.code.attemptOperationId(attempt);
  if (random.chance(0.03)) {
    seen['storage full']++;
    device.storage.full = true;
    await assert.rejects(device.victories.enqueue(player.id, quest.id, { facts: result }, { operationId }), /durably recorded/);
    device.storage.full = false;
  }
  await device.victories.enqueue(player.id, quest.id, { facts: result }, { operationId });
  device.ranking.stage(quest, attempt);
  player.victories.push({ operationId, questId: quest.id });
  if (player.local) applyQuestVictory(player.local, quest, result);
  facts[replay ? 'rejeux' : 'victoires']++;
  if (random.chance(0.08)) { seen['abrupt stop']++; device.start(); } else if (!world.offline) try { await device.wake(); } catch {}
  return `${replay ? 'rejoue' : 'gagne'} ${quest.id}${world.offline ? ' hors ligne' : ''}`;
}
async function hint(player, device) {
  // The game offers a paid hint only while stardust remains; a refusal for want of it is kept for review.
  if ((player.profile?.shards ?? 0) - (player.spent ?? 0) < 2) return null;
  player.spent = (player.spent ?? 0) + 2;
  const spend = device.code.walletSpendIdentity('hint', { attemptId: device.attempt }, ++device.sequence);
  player.hints.push(spend.operationId);
  facts.indices++;
  try { await device.code.submitWalletCommand(device.wallet, device.client, player.id, spend.operationId, spend.request); } catch {}
  return 'utilise un indice';
}
// Started on its Paris day, finished whenever: after midnight, twice, or never.
async function challenge(player, { late = false } = {}) {
  if (player.world.guest || player.daily.has(day())) return null;
  const today = day(), operation = 'defi-' + randomUUID(), { random } = player;
  const begun = ok(await rpc(player.id, 'lumen_daily_begin', { p_operation_id: operation }), 'daily begin');
  assert.equal(begun.day, today, 'the challenge belongs to the day in Paris');
  const other = ok(await rpc(player.id, 'lumen_daily_begin', { p_operation_id: 'autre-' + operation }), 'daily on the other device');
  assert.equal(other.operation_id, operation, 'the second device continues the same run');
  const abandoned = random.chance(0.1), seconds = 40 + Math.floor(random.next() * 300);
  wait(late ? 10 * MINUTE : seconds * 1000 + 3000);
  const args = { p_day: today, p_operation_id: operation, p_status: abandoned ? 'abandoned' : 'completed', p_seconds: seconds, p_hint: random.chance(0.3) ? 1 : 0, p_verify: 0, p_guided: 0 };
  const done = ok(await rpc(player.id, 'lumen_daily_finish', args), 'daily finish');
  // The answer was lost: the same request again, then a better time, change nothing.
  const again = ok(await rpc(player.id, 'lumen_daily_finish', { ...args, p_seconds: 1, p_status: 'completed' }), 'daily finish twice');
  assert.deepEqual([again.status, again.score], [done.status, done.score], 'a second answer changed the challenge');
  player.daily.set(today, { status: args.p_status, score: abandoned ? null : seconds + 15 * args.p_hint });
  facts['défis']++;
  if (abandoned) facts['défis abandonnés']++;
  if (day() !== today) facts['défis passés minuit']++;
  return `défi du ${today}${abandoned ? ' abandonné' : ''}${day() !== today ? ', fini le lendemain' : ''}`;
}
async function signup(player) {
  // The guest leaves everything it won: its own progress, its scores through the ticket.
  const guest = player.id, before = player.local, scores = player.scores, ticket = ok(await rpc(guest, 'lumen_guest_merge_ticket', {}, { anonymous: true }), 'ticket');
  player.world.guest = false;
  player.former = { victories: player.victories, scores };
  await open(player, before);
  for (let i = 0; i < 2; i++) assert.equal(ok(await rpc(player.id, 'lumen_guest_merge', { p_ticket: ticket }), 'merge').status, 'merged');
  player.local = null;
  player.carried = Object.entries(before.canonicalQuestState ?? {}).filter(([, s]) => s.solved).map(([id]) => id);
  player.scores = scores;
  player.profile = before;
  facts['comptes créés']++;
  return `crée son compte avec ${player.carried.length} quêtes`;
}
async function purchase(player, status) {
  const args = { p_provider: 'play', p_provider_ref: 'simulation-' + player.id, p_user_id: player.id, p_product_id: 'real-adventure-02', p_amount_cents: 299, p_currency: 'EUR', p_status: status, p_purchased_at: null };
  // The payment provider repeats its notices.
  for (let i = 0; i < 2; i++) await read(`select to_jsonb(lumen_commands.record_purchase(${Object.values(args).map((v) => (v === null ? 'null' : quote(v))).join(',')}));`);
  player.purchases = status === 'paid' ? ['real-adventure-02'] : [];
  facts[status === 'paid' ? 'achats' : 'remboursements']++;
  return status === 'paid' ? 'achète une aventure' : 'est remboursé';
}

// Back on the network: everything leaves, then every promise is checked.
async function settle(player) {
  const { world, id } = player, outage = world.outage;
  world.outage = 0;
  while (world.late.length) await (player.random.chance(0.5) ? world.late.pop() : world.late.shift())();
  for (let i = 0; i < 3; i++) for (const d of i % 2 ? player.devices : [...player.devices].reverse()) { d.start(); await d.wake(); }
  world.outage = outage;
  facts['reprises contrôlées']++;
  for (const [i, d] of player.devices.entries()) {
    assert.equal(d.ranking.entries(id).length, 0, `device ${i} still holds a score`);
    for (const queue of [d.victories, d.wallet]) {
      const state = await queue.inspect(id);
      assert.deepEqual([state.pending.length, state.paused.length, state.issues.length], [0, 0, 0], `device ${i} ${queue.domain} still blocked`);
    }
  }
  const client = { rpc: (n, a) => rpc(id, n, a, { anonymous: world.guest }) };
  const [one, two] = [await loadVerifiedProfile(client, { userId: id }), await loadVerifiedProfile(client, { userId: id })];
  assert(sameCloudProfile(one, two), 'two devices read two profiles');
  player.devices.forEach((d) => (d.base = one));
  const now = await read(`select jsonb_build_object(
 'receipts',(select coalesce(jsonb_agg(operation_id),'[]') from lumen_commands.canonical_receipts where user_id=${quote(id)}),
 'hints',(select count(*) from lumen_commands.wallet_receipts where user_id=${quote(id)} and request->>'kind'='hint'),
 'scores',(select coalesce(jsonb_object_agg(quest_id,score),'{}') from lumen_commands.ranking_scores where user_id=${quote(id)}),
 'runs',(select coalesce(jsonb_agg(jsonb_build_object('quest',r.quest_id,'eligible',r.eligible,'status',r.result->>'status','facts',c.request->'facts','counts',r.counts)),'[]')
   from lumen_commands.ranking_runs r left join lumen_commands.canonical_receipts c using(user_id,operation_id) where r.user_id=${quote(id)}),
 'purchases',(select coalesce(jsonb_agg(entitlement order by entitlement),'[]') from lumen.entitlements where user_id=${quote(id)} and (expires_at is null or expires_at>now())),
 'daily',(select coalesce(jsonb_object_agg(day,jsonb_build_object('status',status,'score',score)),'{}') from lumen_commands.daily_runs where user_id=${quote(id)}));`);
  assert.deepEqual([...now.receipts].sort(), player.victories.map((v) => v.operationId).sort(), 'one receipt per victory');
  assert.equal(now.hints, player.hints.length, 'one debit per hint');
  for (const quest of new Set([...player.victories.map((v) => v.questId), ...(player.carried ?? [])])) assert(one.canonicalQuestState?.[quest]?.solved, quest + ' is no longer solved');
  for (const [quest, state] of Object.entries(player.profile?.canonicalQuestState ?? {})) for (const [badge, won] of Object.entries(state.badges ?? {})) if (won) assert(one.canonicalQuestState?.[quest]?.badges?.[badge], `badge ${badge} of ${quest} lost`);
  assert((one.xp ?? 0) >= (player.profile?.xp ?? 0), 'XP went down');
  const best = { ...(player.former?.scores ?? {}) };
  for (const run of now.runs) {
    const accepted = run.eligible && run.facts?.qualifying;
    assert.equal(run.status, accepted ? 'confirmed' : 'ineligible', 'ranking answer of ' + run.quest);
    if (accepted) best[run.quest] = Math.min(best[run.quest] ?? Infinity, run.facts.seconds + 15 * run.counts.hint + 5 * run.counts.verify);
  }
  assert.deepEqual(now.scores, best, 'published scores');
  for (const [quest, score] of Object.entries(player.scores)) assert(now.scores[quest] <= score, 'a published score got worse on ' + quest);
  assert.deepEqual(now.purchases, player.purchases ?? [], 'purchases');
  assert.deepEqual(now.daily, Object.fromEntries(player.daily), 'daily challenges');
  Object.assign(player, { scores: now.scores, profile: one, spent: 0 });
}
// What happens to a closed week: finished once, then never again.
const closed = new Map();
async function weeks() {
  const table = (monday) => read(`select coalesce(jsonb_agg(to_jsonb(s) order by user_id),'[]') from lumen_commands.daily_week_standings s where monday=${quote(monday)};`);
  const monday = day(Date.parse(day() + 'T12:00:00Z') - 7 * 24 * HOUR);
  if (new Date(day() + 'T12:00:00Z').getUTCDay() === 1 && monday >= day(START)) {
    until('06:30:00');
    assert.equal(await read(`select to_jsonb(lumen_commands.daily_week_finalize(${quote(monday)}));`), true, 'the week closes on Monday morning');
    const standings = await table(monday), end = day(Date.parse(monday + 'T12:00:00Z') + 6 * 24 * HOUR);
    for (const p of players.filter((x) => !x.world.guest)) {
      const mine = [...p.daily].filter(([d, r]) => d >= monday && d <= end && r.status === 'completed'), row = standings.find((s) => s.user_id === p.id);
      assert.equal(row?.played ?? 0, mine.length, `${p.name}: challenges counted for the week of ${monday}`);
      if (mine.length) assert.equal(row.seconds, mine.reduce((n, [, r]) => n + r.score, 0), `${p.name}: time of the week of ${monday}`);
    }
    closed.set(monday, JSON.stringify(standings));
    facts['semaines closes']++;
  }
  for (const [monday, before] of closed) assert.equal(JSON.stringify(await table(monday)), before, 'the closed week of ' + monday + ' changed');
}
async function sabotage(player) {
  const id = quote(player.id), device = player.devices[0];
  if (SABOTAGE === 'queue') {
    // The device forgets a victory it had recorded: the player would never know.
    player.world.offline = true; player.world.outage = 1;
    await victory(player, device);
    for (let i = device.storage.length - 1; i >= 0; i--) device.storage.removeItem(device.storage.key(i));
    player.world.offline = false; player.world.outage = 0;
    return;
  }
  const quest = quote(Object.keys(player.scores)[0] ?? player.victories[0].questId);
  await strict(`set session_replication_role=replica;
${{ receipt: `delete from lumen_commands.canonical_receipts where ctid in (select ctid from lumen_commands.canonical_receipts where user_id=${id} limit 1)`,
    progress: `update lumen.profile_snapshots set payload=payload #- array['canonicalQuestState',${quote(player.victories[0].questId)}] where user_id=${id}`,
    score: `update lumen_commands.ranking_scores set seconds=seconds+1 where user_id=${id} and quest_id=${quest}`,
    purchase: `insert into lumen.entitlements(user_id,entitlement,source) values(${id},'real-adventure-03','test')`,
    daily: `update lumen_commands.daily_runs set score=score+1 where ctid in (select ctid from lumen_commands.daily_runs where user_id=${id} and status='completed' limit 1)` }[SABOTAGE]};
set session_replication_role=default;`);
}

const players = [];
for (const [i, model] of PLAYERS.entries()) {
  if (ONLY && model.name !== ONLY) continue;
  // Its own draw: a player replayed alone does exactly what it did among the others.
  const player = { ...model, random: generator(SEED * 31 + i), trace: [], world: { late: [], outage: model.outage, guest: !!model.guest, offline: false, get clock() { return clock; }, set clock(v) { clock = v; } } };
  if (model.guest) player.local = blank();
  await open(player, model.guest ? { ...blank(), shards: 3 } : blank());
  players.push(player);
}
let failure = null, detail = null, changes = 0;
const started = RealDate.now();
for (let d = 0; d < DAYS && !failure; d++) {
  const today = day();
  for (const player of players) {
    const { random, world } = player, morning = clock;
    const log = (what) => what && player.trace.push(`${paris()} ${what}`);
    detail = player;
    try {
      if (player.signup === d) { until('09:00:00'); await settle(player); log(await signup(player)); }
      if (player.buys === d) log(await purchase(player, 'paid'));
      if (player.refund === d) log(await purchase(player, 'refunded'));
      if (random.chance(player.presence)) {
        world.offline = random.chance(player.offline);
        if (world.offline) { world.outage = 1; facts['jours hors ligne']++; }
        wait(random.next() * 9 * HOUR);
        for (let n = 1 + Math.floor(random.next() * 4); n > 0; n--) {
          const device = random.pick(player.devices);
          log(random.chance(0.8) || world.guest ? await victory(player, device) : await hint(player, device));
          wait(MINUTE * (1 + random.next() * 40));
        }
        if (!world.offline && random.chance(0.75)) {
          const late = random.chance(0.12);
          if (late) until('23:55:00');
          if (day() === today) log(await challenge(player, { late }));
        }
        world.outage = player.outage;
        // Offline, the queue waits for another day; otherwise the return is checked at once.
        if (!world.offline) { if (SABOTAGE && d >= DAYS / 2 && !player.broken && player.daily.size && Object.keys(player.scores).length) { player.broken = true; await sabotage(player); } await settle(player); log('reprise contrôlée'); }
        world.offline = false;
      }
    } catch (error) { failure = error; log('✗ ' + error.message.split('\n')[0]); break; }
    clock = morning;
  }
  if (failure) break;
  // The day changes at midnight in Paris, 23 or 25 hours later when the hour changes.
  detail = null;
  try {
    until('23:59:59');
    assert.equal(await read('select to_jsonb(lumen_commands.daily_today());'), today, 'still the same day at 23:59:59');
    const noon = Date.parse(today + 'T12:00:00Z'), offset = (at) => Date.parse(paris(at).replace(' ', 'T') + 'Z') - at;
    if (offset(noon) !== offset(noon + 24 * HOUR)) changes++;
    wait(1000);
    assert.equal(await read('select to_jsonb(lumen_commands.daily_today());'), day(), 'the new day at midnight');
    assert(day() > today);
    await weeks();
    until('07:00:00');
  } catch (error) { failure = error; }
}
if (!failure) for (const player of players) try { detail = player; await settle(player); } catch (error) { failure = error; break; }
const elapsed = ((RealDate.now() - started) / 1000).toFixed(0);
await real.close();
drop();
if (failure) {
  const daysPlayed = Math.min(DAYS, Math.floor((clock - START) / (24 * HOUR)) + 1);
  console.error(`✗ jour ${daysPlayed} (${paris()})${detail ? ', joueur « ' + detail.name + ' »' : ''} : ${failure.message}`);
  if (detail) console.error('   ' + detail.trace.slice(-12).join('\n   '));
  console.error(`rejouer : node scripts/long-play-simulation.mjs --seed ${SEED} --days ${daysPlayed}${SMOKE ? ' --smoke' : ''}${detail && !ONLY ? ' --only ' + detail.name : ONLY ? ' --only ' + ONLY : ''}${SABOTAGE ? ' --sabotage ' + SABOTAGE : ''}`);
  process.exit(1);
}
if (SABOTAGE) { console.error('✗ la divergence « ' + SABOTAGE + ' » est passée inaperçue'); process.exit(2); }
if (DAYS >= 90 && !ONLY) { assert.equal(changes, 1, 'the hour change was crossed'); for (const [name, count] of Object.entries(facts)) assert(count > 0, 'jamais joué : ' + name); }
console.log(`${DAYS} jours simulés en ${elapsed} s, graine ${SEED} : rien de perdu, doublé ni bloqué · ` + Object.entries({ ...facts, ...seen }).map(([k, v]) => `${k} ${v}`).join(', '));
