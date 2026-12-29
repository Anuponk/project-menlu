// #1471: every Supabase function the game calls, with its arguments, against the signatures of
// a rebuilt database. Static reading of src/ on one side, the PostgreSQL catalogue on the other.
//   broken : no function of that name accepts these arguments, or no player may execute it.
//   absent : the disposable database does not hold it; known ones are listed with their reason.
// Usage: PGPASSWORD=… node scripts/rpc-contracts.mjs [--signatures file.json]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

// A call is any call whose argument is a literal 'lumen_…' directly followed by its arguments,
// through client.rpc or a helper: rpc(client, 'lumen_x', {p_a: …}).
export function callsOf(source, where) {
  const calls = [], visit = (n) => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'CallExpression') {
      const at = n.arguments.findIndex((a) => a.type === 'Literal' && /^lumen_[a-z0-9_]+$/.test(a.value));
      if (at >= 0 && /(?:rpc|read|call|Rpc|Read|request|mutate)$/i.test(source.slice(n.callee.start, n.callee.end))) {
        const args = n.arguments[at + 1];
        calls.push({ name: n.arguments[at].value, where: `${where}:${n.loc.start.line}`,
          args: !args ? [] : args.type === 'ObjectExpression' ? args.properties.map((p) => (p.type === 'SpreadElement' ? '...' : (p.key.name ?? p.key.value))) : ['...'] });
      }
    }
    for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === 'object') visit(v);
  };
  visit(parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true }));
  return calls;
}
// signatures: [{name, args: [all], required: n, open: boolean}]
export function confront(calls, signatures) {
  const by = Map.groupBy(signatures, (s) => s.name), broken = [], absent = new Map();
  for (const c of calls) {
    const list = by.get(c.name);
    if (!list) { absent.set(c.name, c.where); continue; }
    if (!list.some((s) => s.open)) { broken.push({ ...c, why: 'aucun joueur ne peut l’exécuter' }); continue; }
    const partial = c.args.includes('...'), given = c.args.filter((a) => a !== '...');
    const fits = list.some((s) => s.open && given.every((a) => s.args.includes(a)) && (partial || s.args.slice(0, s.required).every((a) => given.includes(a))));
    if (!fits) broken.push({ ...c, why: 'attendu ' + list.map((s) => `(${s.args.map((a, i) => (i < s.required ? a : `[${a}]`)).join(', ')})`).join(' ou ') });
  }
  return { broken, absent: [...absent].map(([name, where]) => ({ name, where })) };
}
// The migration that last defined a function: where to look first.
export function lastMigration(name) {
  const folder = path.join(root, 'supabase/migrations');
  return fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort().findLast((f) => new RegExp(`function\\s+public\\.${name}\\s*\\(`, 'i').test(fs.readFileSync(path.join(folder, f), 'utf8'))) ?? 'aucune migration du dépôt';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const calls = walk(path.join(root, 'src')).filter((f) => f.endsWith('.js') && !/[\\/](vendor|testing)[\\/]/.test(f)).flatMap((f) => callsOf(fs.readFileSync(f, 'utf8'), path.relative(root, f)));
  const file = process.argv.includes('--signatures') ? process.argv[process.argv.indexOf('--signatures') + 1] : null;
  let signatures;
  if (file) signatures = JSON.parse(fs.readFileSync(file, 'utf8'));
  else {
    if (!['localhost', '127.0.0.1', '::1'].includes(process.env.PGHOST || 'localhost')) throw Error('Disposable local database only');
    const r = spawnSync('psql', ['-h', 'localhost', '-U', process.env.PGUSER || 'postgres', '-d', process.env.PGDATABASE || 'lumen_test', '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c',
      `select jsonb_agg(jsonb_build_object('name',proname,'args',coalesce(proargnames[1:pronargs],'{}'),'required',pronargs-pronargdefaults,
       'open',has_function_privilege('authenticated',oid,'execute') or has_function_privilege('anon',oid,'execute'))) from pg_proc where pronamespace='public'::regnamespace and proname like 'lumen%'`], { encoding: 'utf8' });
    if (r.status) throw Error(r.stderr);
    signatures = JSON.parse(r.stdout);
  }
  const { broken, absent } = confront(calls, signatures);
  const known = JSON.parse(fs.readFileSync(new URL('./rpc-contracts-absent.json', import.meta.url), 'utf8'));
  const surprises = file ? absent : absent.filter((a) => !known.functions.includes(a.name));
  const back = file ? [] : known.functions.filter((n) => !absent.some((a) => a.name === n));
  for (const b of broken) console.log(`ROMPU ${b.name}(${b.args.join(', ')}) · ${b.where} · ${b.why} · ${lastMigration(b.name)}`);
  for (const a of surprises) console.log(`ABSENTE ${a.name} · ${a.where} · ${lastMigration(a.name)}`);
  for (const n of back) console.log(`À RETIRER de rpc-contracts-absent.json : ${n} (présente ou plus appelée)`);
  console.log(`${calls.length} appels, ${new Set(calls.map((c) => c.name)).size} fonctions ; ${broken.length} rompu(s), ${absent.length} hors de cette base.`);
  process.exit(broken.length || (!file && (surprises.length || back.length)) ? 1 : 0);
}
