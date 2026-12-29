// #1472: what each important server call costs, for an ordinary and a very large profile, on a
// disposable PostgreSQL (job `ledger-sql`). Separate measures, so that a change is understood:
//   blocks : 8 KB pages the database touches; almost the same on every machine: blocking.
//   answer : bytes sent to the phone: blocking.   calls : requests per journey: blocking.
//   ms     : shown only; a shared machine cannot judge it.
// Usage: PGPASSWORD=… node scripts/server-budgets.mjs [--write] [--degrade]
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openRealSql } from './fixtures/real-sql.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';
import { commitQuestCommand } from '../src/persistence/quest-command.js';
import { compareAndSwapCloudProfile, loadVerifiedProfile, loadVerifiedProfileFromBase } from '../src/persistence/cloud-profile.js';

// Room above the reference: normal variation passes, a new scan or a full profile does not.
export const ROOM = { blocks: 1.4, answer: 1.15, calls: 1 };
export function exceeded(measured, budgets) {
  const out = [];
  for (const [name, m] of Object.entries(measured)) {
    const b = budgets[name];
    if (!b) { out.push(`${name} : aucune référence`); continue; }
    for (const [key, room] of Object.entries(ROOM)) if (m[key] > b[key] * room) out.push(`${name} · ${key} : ${m[key]} pour une référence de ${b[key]} (limite ${Math.floor(b[key] * room)})`);
  }
  for (const name of Object.keys(budgets)) if (!measured[name]) out.push(`${name} : n'est plus mesuré`);
  return out;
}

async function measure({ degrade }) {
  const { strict: sql, quote, rpc, forget, close } = await openRealSql('server_budgets');
  const known = new Map(JSON.parse(await sql('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;')));
  const quests = canonicalQuestList().filter((q) => (q.gridRevision ?? 0) === 0 && known.get(q.id) === 0), recent = quests.filter((q) => q.legacyIndex === null), accounts = [], measured = {};
  await sql('create table server_budgets.opened as select activated_at,automatic_after from lumen_commands.ranking_control;');
  await sql("update lumen_commands.ranking_control set activated_at=now()-interval '40 days',automatic_after=now()-interval '40 days';");
  const facts = (minutes) => {
    const at = new Date(Date.now() - minutes * 60000).toISOString();
    return { at, facts: { seconds: 60, assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: false, qualifiedDay: at.slice(0, 10), qualifiedAt: at,
      timing: { version: 1, gridRevision: 0, helpUses: { hint: 0, verify: 0, guided: 0 } } } };
  };
  if (degrade) await sql(`create function server_budgets.slow() returns trigger language plpgsql as $$begin perform count(*) from lumen_commands.quest_rules a where a.rules::text like '%zz%';perform count(*) from lumen_commands.quest_rules a where a.rules::text like '%yy%';return new;end$$;
create trigger server_budgets_slow after update on lumen.profile_snapshots for each row execute function server_budgets.slow();`);
  try {
    for (const [size, count] of [['médian', 60], ['volumineux', 600]]) {
      const user = randomUUID(), profile = { solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, daily: { dates: {}, rewards: {} }, challenges: {}, xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 9 };
      accounts.push(user);
      quests.slice(0, count).forEach((q, i) => applyQuestVictory(profile, q, { seconds: 40 + (i % 200), qualifying: true, qualifiedDay: '2026-12-01', qualifiedAt: '2026-12-01T10:00:00.000Z' }));
      await sql(`insert into auth.users(id,email_confirmed_at) values(${quote(user)},now());insert into lumen.profiles(user_id,nickname,nickname_ready) values(${quote(user)},${quote('B' + user.slice(0, 8))},true) on conflict(user_id) do update set nickname=excluded.nickname,nickname_ready=true;`);
      const plain = { rpc: (n, a) => rpc(user, n, a) };
      for (const [n, a] of [['lumen_initialize_profile', { p_payload: profile, p_expected_user_id: user }], ['lumen_commit_wallet_command', { p_operation_id: 'wallet-establish-v1', p_expected_user_id: user, p_request: { kind: 'establish' } }], ['lumen_ranking_membership', { p_enabled: true, p_nickname: 'B' + user.slice(0, 8) }]]) {
        const r = await plain.rpc(n, a);
        assert(!r.error, n + JSON.stringify(r.error));
      }
      // The same client code as the game; each of its requests is explained by PostgreSQL.
      let cost;
      const counted = { rpc: async (name, args = {}) => {
        const plan = JSON.parse(await sql(`explain (analyze,buffers,format json) select server_budgets.kept(${quote(user)},${quote(name)},${quote(JSON.stringify(args))}::jsonb);`))[0];
        cost.blocks += plan.Plan['Shared Hit Blocks'] + plan.Plan['Shared Read Blocks'];
        cost.ms += plan['Execution Time'];
        cost.calls++;
        const text = await sql('select answer::text from server_budgets.last;'), reply = JSON.parse(text);
        cost.answer += JSON.stringify(reply.data ?? null).length;
        return { data: null, error: null, ...reply };
      } };
      await sql(`create table if not exists server_budgets.last(answer jsonb);
create or replace function server_budgets.kept(u uuid,n text,a jsonb) returns void language plpgsql as $$declare r jsonb;begin r:=server_budgets.rpc(u,n,a);truncate server_budgets.last;insert into server_budgets.last values(r);end$$;`);
      let turn = 0;
      const journeys = {
        'démarrage, profil complet': () => loadVerifiedProfile(counted, { userId: user }),
        'démarrage, appareil à jour': async (base) => loadVerifiedProfileFromBase(counted, { userId: user, base }),
        'fin de quête': (base) => commitQuestCommand(counted, recent[70 + turn], { facts: facts(900 - turn * 20).facts }, randomUUID(), { userId: user, base }),
        'sauvegarde des réglages': (base) => compareAndSwapCloudProfile(counted, { ...base, skyScore: (base.skyScore ?? 0) + 1 }, base, { userId: user }),
        'score classé': async () => {
          const operation = randomUUID(), { at, facts: f } = facts(800 - turn * 20), quest = recent[110 + turn];
          await counted.rpc('lumen_ranking_begin', { p_operation_id: operation, p_quest_id: quest.id, p_grid_revision: 0, p_started_at: at });
          const won = await plain.rpc('lumen_commit_quest_command', { p_operation_id: operation, p_expected_user_id: user, p_quest_id: quest.id, p_facts: f });
          assert(!won.error, JSON.stringify(won.error));
          const done = await counted.rpc('lumen_ranking_finish', { p_operation_id: operation, p_hint_uses: 0, p_verify_uses: 0 });
          assert.equal(done.data?.status, 'confirmed', JSON.stringify(done));
        },
        'tableau d’une quête': () => counted.rpc('lumen_ranking_board', { p_quest_id: recent[0].id, p_grid_revision: 0 }),
      };
      // The first victory of an account builds its rankings once: played before measuring.
      await commitQuestCommand(plain, recent[200], { facts: facts(1000).facts }, randomUUID(), { userId: user });
      // Fresh statistics: without them PostgreSQL hesitates between two plans, seven times apart.
      await sql('vacuum analyze;');
      for (const [name, play] of Object.entries(journeys)) {
        const tries = [];
        for (let i = 0; i < 6; i++) {
          turn++;
          const base = await loadVerifiedProfile(plain, { userId: user });
          cost = { blocks: 0, answer: 0, calls: 0, ms: 0 };
          await play(base);
          if (i) tries.push(cost); // the first one fills the caches
        }
        const middle = (key) => tries.map((t) => t[key]).sort((a, b) => a - b)[2];
        measured[`${name} · ${size}`] = { blocks: middle('blocks'), answer: middle('answer'), calls: middle('calls'), ms: Math.round(middle('ms') * 10) / 10 };
      }
    }
  } finally {
    if (degrade) await sql('drop trigger if exists server_budgets_slow on lumen.profile_snapshots;');
    await forget(accounts);
    await sql('update lumen_commands.ranking_control c set activated_at=o.activated_at,automatic_after=o.automatic_after from server_budgets.opened o;');
    await close();
  }
  return measured;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('./server-budgets.json', import.meta.url), degrade = process.argv.includes('--degrade');
  const measured = await measure({ degrade });
  console.table(measured);
  if (process.argv.includes('--write')) {
    writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(measured).map(([k, { ms, ...v }]) => [k, v])), null, 2) + '\n');
    process.exit(0);
  }
  const over = exceeded(measured, JSON.parse(readFileSync(file, 'utf8')));
  for (const o of over) console.log('DÉPASSÉ ' + o);
  if (degrade) { assert(over.some((o) => /blocks/.test(o)), 'a deliberate slowdown must be seen'); console.log('ralentissement volontaire bien détecté'); process.exit(0); }
  console.log(over.length ? `${over.length} budget(s) dépassé(s)` : 'budgets serveur respectés');
  process.exit(over.length ? 1 : 0);
}
