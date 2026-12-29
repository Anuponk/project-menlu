// #1464: the read-only audit scripts/progress-consistency-audit.sql, on fictitious accounts of
// a disposable PostgreSQL (job `ledger-sql`). A healthy account, even with a score on its way,
// a run that cannot be classified, a quest reset on purpose or a merged guest, shows no anomaly;
// each corruption injected here is named, alone, and nothing is written by the audit.
// Usage: PGPASSWORD=… node scripts/progress-consistency-tests.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { openRealSql } from './fixtures/real-sql.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const file = readFileSync(new URL('./progress-consistency-audit.sql', import.meta.url), 'utf8');
const { strict: sql, forget, quote, rpc, close } = await openRealSql('consistency_audit');
// The database guards refuse these corruptions: they are set aside here, on purpose.
const force = (text) => sql(`set session_replication_role=replica;${text}\nset session_replication_role=default;`);
const known = new Map(JSON.parse(await sql('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;')));
const all = canonicalQuestList().filter((q) => known.has(q.id) && (q.gridRevision ?? 0) === 0 && known.get(q.id) === 0);
const recent = all.filter((q) => q.legacyIndex === null), legacy = all.find((q) => q.legacyIndex !== null);
await sql('create table consistency_audit.opened as select activated_at,automatic_after from lumen_commands.ranking_control;');
await sql("update lumen_commands.ranking_control set activated_at=now()-interval '40 days',automatic_after=now()-interval '40 days';");

// The production file, bounded to one account: the last active one, which is ours.
assert.equal(file.split('100 as max_accounts').length, 2);
assert.ok(/begin transaction read only;/.test(file) && /rollback;\s*$/.test(file), 'the audit cannot write');
async function audit() {
  const lines = (await sql(file.replace('100 as max_accounts', '1 as max_accounts'))).split('\n').map((l) => l.split('|'));
  assert.equal(lines.find((l) => l[0] === 'scope')?.[2], '1', 'one account examined');
  const of = (severity) => lines.filter((l) => l[0] === severity).map((l) => l[1]);
  assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}/.test(JSON.stringify(lines)), 'no identity in the answer');
  return { anomalies: of('anomaly'), information: of('information') };
}
async function call(user, name, args) {
  const r = await rpc(user, name, args);
  assert(!r.error, name + ' ' + JSON.stringify(r.error));
  return r.data;
}
async function victory(user, quest, { minutes = 600, hint = 0, qualifying = true, seconds = 60, finish = true } = {}) {
  const operation = randomUUID(), at = new Date(Date.now() - minutes * 60000).toISOString();
  await call(user, 'lumen_ranking_begin', { p_operation_id: operation, p_quest_id: quest.id, p_grid_revision: 0, p_started_at: at });
  await call(user, 'lumen_commit_quest_command', { p_operation_id: operation, p_expected_user_id: user, p_quest_id: quest.id, p_facts: {
    seconds, assistanceUsed: hint > 0, mistakeCommitted: false, qualifying, hintUsed: hint > 0, challengeFailed: false, qualifiedDay: at.slice(0, 10), qualifiedAt: at,
    timing: { version: 1, gridRevision: 0, helpUses: { hint, verify: 0, guided: 0 } } } });
  if (finish) await call(user, 'lumen_ranking_finish', { p_operation_id: operation, p_hint_uses: hint, p_verify_uses: 0 });
  return operation;
}
const accounts = [];
async function player() {
  const user = randomUUID();
  accounts.push(user);
  await sql(`insert into auth.users(id,email_confirmed_at) values(${quote(user)},now());`);
  await call(user, 'lumen_initialize_profile', { p_expected_user_id: user, p_payload: { solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {},
    daily: { dates: {}, rewards: {} }, challenges: {}, xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 12 } });
  await call(user, 'lumen_commit_wallet_command', { p_operation_id: 'wallet-establish-v1', p_expected_user_id: user, p_request: { kind: 'establish' } });
  await sql(`insert into lumen.profiles(user_id,nickname,nickname_ready) values(${quote(user)},${quote('A' + user.slice(0, 8))},true)
 on conflict(user_id) do update set nickname=excluded.nickname,nickname_ready=true;`);
  await call(user, 'lumen_ranking_membership', { p_enabled: true, p_nickname: 'A' + user.slice(0, 8) });
  await sql(`insert into lumen_commands.purchases(provider,provider_ref,user_id,product_id,amount_cents,currency,status,purchased_at) values('stripe',${quote('test-' + user)},${quote(user)},'real-adventure-02',199,'EUR','paid',now());
select lumen_commands.sync_purchase_entitlements(${quote(user)});`);
  await victory(user, legacy);
  await victory(user, recent[0], { seconds: 80 });
  await victory(user, recent[1], { hint: 1 });
  return user;
}
const failures = [];
async function check(name, work) { try { await work(); } catch (error) { failures.push(name + ': ' + error.message.slice(0, 900)); } }

// --- Healthy situations that look odd --------------------------------------------------------
const healthy = {
  'compte ordinaire': [async () => {}, null],
  'score en route': [(u) => victory(u, recent[2], { finish: false }), /on its way/],
  'score jamais publié': [async (u) => { await victory(u, recent[2], { finish: false }); await sql(`update lumen_commands.ranking_runs set issued_at=now()-interval '8 days' where user_id=${quote(u)} and quest_id=${quote(recent[2].id)};`); }, /never published/],
  'partie commencée': [(u) => call(u, 'lumen_ranking_begin', { p_operation_id: randomUUID(), p_quest_id: recent[3].id, p_grid_revision: 0, p_started_at: new Date(Date.now() - 6e5).toISOString() }), /not finished/],
  'rejouée aussitôt, meilleur temps non classable': [(u) => victory(u, recent[0], { minutes: 595, seconds: 20 }), /not classified/],
  'partie non qualifiante': [(u) => victory(u, recent[4], { qualifying: false }), /not classified/],
  'droit offert': [(u) => sql(`insert into lumen.entitlements(user_id,entitlement,source) values(${quote(u)},'real-adventure-04','admin');`), /without a purchase/],
  'quête remise à zéro': [(u) => force(`update lumen.profile_snapshots set payload=payload#-array['canonicalQuestState',${quote(recent[0].id)}] where user_id=${quote(u)};
insert into lumen_commands.quest_run_authority(user_id,quest_id,projection,reset_info) values(${quote(u)},${quote(recent[0].id)},'{}','{"revision":1,"resetAt":"2026-12-29T00:00:00Z"}')
 on conflict(user_id,quest_id) do update set reset_info=excluded.reset_info;`), null],
  'retiré du classement': [(u) => call(u, 'lumen_ranking_membership', { p_enabled: false, p_nickname: null }), null],
};
for (const [name, [change, expected]] of Object.entries(healthy)) await check(name, async () => {
  const user = await player();
  await change(user);
  const { anomalies, information } = await audit();
  assert.deepEqual(anomalies, []);
  if (expected) assert.ok(information.some((i) => expected.test(i)), 'expected as information: ' + JSON.stringify(information));
});

// --- Corruptions, one at a time -----------------------------------------------------------------
const saved = (user, expression) => force(`update lumen.profile_snapshots set payload=${expression} where user_id=${quote(user)};`);
const id = quote(recent[0].id);
const broken = {
  'quête récente perdue': [(u) => saved(u, `payload#-array['canonicalQuestState',${id}]`), /quest not completed/, /fewer attempts/],
  'quête historique perdue': [(u) => saved(u, `(payload#-array['solved','${legacy.legacyIndex}'])#-array['canonicalQuestState',${quote(legacy.id)}]`), /quest not completed/],
  'parties perdues': [async (u) => { await victory(u, recent[0], { minutes: 500 }); await saved(u, `jsonb_set(payload,array['canonicalQuestState',${id},'runPerformance','attempts'],'1')`); }, /fewer attempts/],
  'profil absent': [(u) => force(`delete from lumen.profile_snapshots where user_id=${quote(u)};`), /no saved progress/],
  'récompense en double': [(u) => force(`insert into lumen_commands.canonical_receipts(user_id,operation_id,request,outcome) select user_id,'double',jsonb_set(request,'{operationId}','"double"'),outcome from lumen_commands.canonical_receipts where user_id=${quote(u)} and request->>'questId'=${id};`), /rewarded twice/],
  'éclats divergents': [(u) => saved(u, `jsonb_set(payload,'{shards}','99')`), /stardust/],
  'achat sans droit': [(u) => force(`delete from lumen.entitlements where user_id=${quote(u)};`), /right missing/],
  'temps absent du classement': [(u) => force(`delete from lumen_commands.ranking_scores where user_id=${quote(u)} and quest_id=${id};`), /absent from the rankings/],
  'temps publié moins bon': [(u) => force(`update lumen_commands.ranking_scores set seconds=500 where user_id=${quote(u)} and quest_id=${id};`), /worse than an accepted/],
};
for (const [name, [corrupt, ...expected]] of Object.entries(broken)) await check(name, async () => {
  const user = await player();
  assert.deepEqual((await audit()).anomalies, [], 'healthy before');
  await corrupt(user);
  const { anomalies } = await audit();
  assert.equal(anomalies.length, expected.length, JSON.stringify(anomalies));
  for (const e of expected) assert.ok(anomalies.some((a) => e.test(a)), e + ' in ' + JSON.stringify(anomalies));
});
await check('invité fusionné', async () => {
  const user = await player(), guest = await player();
  await sql(`insert into lumen_commands.guest_merges(guest,account,merged_at) values(${quote(guest)},${quote(user)},now());delete from lumen_commands.ranking_scores where user_id=${quote(guest)};`);
  assert.deepEqual((await audit()).anomalies, []);
  await sql(`delete from lumen_commands.guest_merges where guest=${quote(guest)};`);
});

await forget(accounts);
await sql('update lumen_commands.ranking_control c set activated_at=o.activated_at,automatic_after=o.automatic_after from consistency_audit.opened o;');
await close();
if (failures.length) {
  console.error(`${failures.length} cases failed:\n- ` + failures.join('\n- '));
  process.exit(1);
}
console.log(`progress consistency audit: ${Object.keys(healthy).length + 1} healthy situations without a false alarm, ${Object.keys(broken).length} corruptions named one by one`);
