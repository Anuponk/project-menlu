// The game's calls against the REAL SQL of a disposable PostgreSQL (job `ledger-sql`), as
// role `authenticated`. Shared by guest-signup-matrix-tests and outage-matrix-tests.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { canonicalQuestList } from '../../src/campaign/canonical-quests.js';

export async function openRealSql(schema) {
  // One psql session per test run; each statement is its own transaction, like PostgREST.
  const psql = spawn(
    'psql',
    ['-h', process.env.PGHOST || 'localhost', '-U', process.env.PGUSER || 'postgres', '-d', process.env.PGDATABASE || 'lumen_test', '-qAtX', '-v', 'ON_ERROR_STOP=0'],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  );
  let buffer = '', problems = '';
  const waiting = [];
  psql.stderr.on('data', (d) => (problems += d));
  psql.stdout.on('data', (d) => {
    buffer += d;
    for (let end; waiting.length && (end = buffer.indexOf(waiting[0].mark + '\n')) >= 0; ) {
      const { resolve, mark } = waiting.shift();
      resolve(buffer.slice(0, end).trim());
      buffer = buffer.slice(end + mark.length + 1);
    }
  });
  psql.on('exit', () => waiting.splice(0).forEach((w) => w.reject(Error('psql stopped: ' + problems.slice(-600)))));
  const sql = (text) =>
    new Promise((resolve, reject) => {
      const mark = 'end-' + randomUUID();
      waiting.push({ mark, resolve, reject });
      psql.stdin.write(text + `\n\\echo ${mark}\n`);
    });
  const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
  await sql(`create schema if not exists ${schema};
  create or replace function ${schema}.rpc(p_user uuid,p_name text,p_args jsonb,p_anonymous boolean default false) returns jsonb language plpgsql as $f$
  declare f record;call text;answer jsonb;
  begin
   perform set_config('request.jwt.claim.sub',p_user::text,true);
   perform set_config('request.jwt.claims',jsonb_build_object('sub',p_user,'role','authenticated','is_anonymous',p_anonymous)::text,true);
   select p.oid,p.proretset,(select string_agg(format('%I => ($1->>%L)::%s',a.name,a.name,format_type(a.type,null)),',')
      from unnest(p.proargnames[1:p.pronargs],p.proargtypes::oid[]) a(name,type) where p_args ? a.name) as args into f
   from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=p_name
    and p_args <@ (select coalesce(jsonb_object_agg(n,null),'{}') || p_args from unnest(p.proargnames[1:p.pronargs]) n)
    and not exists(select 1 from jsonb_object_keys(p_args) k where not k=any(coalesce(p.proargnames[1:p.pronargs],'{}')))
    and (select count(*) from jsonb_object_keys(p_args))>=p.pronargs-p.pronargdefaults
   order by p.pronargs limit 1;
   if f.oid is null then return '{"error":{"code":"PGRST202","message":"function not found"},"status":404}';end if;
   set local role authenticated;
   call:=format('select to_jsonb(public.%I(%s))',p_name,coalesce(f.args,''));
   if f.proretset then call:=format('select coalesce(jsonb_agg(r),''[]'') from public.%I(%s) r',p_name,coalesce(f.args,''));end if;
   execute call into answer using p_args;
   reset role;
   return jsonb_build_object('data',answer);
  exception when others then
   return jsonb_build_object('error',jsonb_build_object('code',sqlstate,'message',sqlerrm),'status',400);
  end $f$;
  grant usage on schema ${schema} to authenticated;`);
  async function rpc(user, name, args = {}, { anonymous = false } = {}) {
    const out = await sql(`select ${schema}.rpc(${quote(user)},${quote(name)},${quote(JSON.stringify(args))}::jsonb${anonymous ? ',true' : ''});`);
    if (!out) throw Error(name + ': no answer from PostgreSQL ' + problems.slice(-600));
    const reply = JSON.parse(out);
    return { data: null, error: null, ...reply };
  }
  // The disposable database stops at an earlier grid revision of a few quests: play on the
  // published one, as in production. Restored at the end.
  await sql(`create table ${schema}.former as select quest_id,grid_revision from lumen_commands.quest_rules where false;
  with published as (select * from jsonb_to_recordset(${quote(JSON.stringify(canonicalQuestList().filter((q) => q.gridRevision > 1).map((q) => ({ id: q.id, revision: q.gridRevision }))))}::jsonb) p(id text,revision integer)),
   kept as (insert into ${schema}.former select q.quest_id,q.grid_revision from lumen_commands.quest_rules q join published p on p.id=q.quest_id where q.grid_revision<>p.revision returning quest_id)
  update lumen_commands.quest_rules q set grid_revision=p.revision from published p where p.id=q.quest_id and q.grid_revision<>p.revision;`);
  const close = async () => {
    await sql(`update lumen_commands.quest_rules q set grid_revision=f.grid_revision from ${schema}.former f where f.quest_id=q.quest_id;
drop schema ${schema} cascade;`);
    psql.stdin.end();
  };
  // For fixtures: a statement PostgreSQL refuses is an error, never a silent no-op.
  const strict = async (text) => {
    const before = problems.length, out = await sql(text);
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (/ERROR:/.test(problems.slice(before))) throw Error(problems.slice(before).trim().slice(0, 600));
    return out;
  };
  // Removes fictitious accounts and all their rows; the guards and the foreign keys refuse it.
  const forget = (users) => strict(`set session_replication_role=replica;
do $f$ declare t record; ids uuid[]:=array[${users.map(quote).join(',')}]::uuid[]; begin
 for t in select c.oid::regclass as name from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid
  where c.relkind='r' and n.nspname in ('lumen','lumen_commands') and a.attname='user_id' and a.atttypid='uuid'::regtype and not a.attisdropped
 loop execute format('delete from %s where user_id=any($1)',t.name) using ids; end loop;
 delete from auth.users where id=any(ids);
end $f$;
set session_replication_role=default;`);
  return { sql, strict, forget, quote, rpc, close };
}
