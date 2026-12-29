// #1469, #1475: what a change adds to the structure of the game. Static reading of src/ with
// acorn, nothing is run.
//   blocking    : a new static import cycle; a missing import; a test file no gate runs.
//   informative : unused exports, modules past their reference size, copied functions. These are
//                 heuristics: a dynamic use may escape them. They are listed, never blocking.
// Known gaps live in scripts/architecture-baseline.json, each with its reason and its ticket.
// Usage: node scripts/architecture-check.mjs [--root dir] [--baseline file] [--write-baseline]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
function* nodes(node) {
  if (!node || typeof node.type !== 'string') return;
  yield node;
  for (const value of Object.values(node))
    if (Array.isArray(value)) for (const item of value) yield* nodes(item);
    else if (value && typeof value === 'object') yield* nodes(value);
}
const text = (node) => (node?.type === 'Literal' && typeof node.value === 'string' ? node.value
  : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null);

// Imports, exports and uses of one module.
export function readModule(source) {
  const out = { source, imports: [], dynamic: [], opaque: 0, exports: [], used: [], functions: [] };
  const spaces = new Map();
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  for (const n of nodes(ast)) {
    if (n.type === 'ImportDeclaration') {
      out.imports.push(n.source.value);
      for (const s of n.specifiers) {
        if (s.type === 'ImportSpecifier') out.used.push([n.source.value, s.imported.name ?? s.imported.value]);
        else if (s.type === 'ImportDefaultSpecifier') out.used.push([n.source.value, 'default']);
        else spaces.set(s.local.name, n.source.value);
      }
    } else if (n.type === 'ExportAllDeclaration') {
      out.imports.push(n.source.value);
      out.used.push([n.source.value, '*']);
    } else if (n.type === 'ExportNamedDeclaration') {
      if (n.source) out.imports.push(n.source.value);
      for (const s of n.specifiers) {
        out.exports.push(s.exported.name ?? s.exported.value);
        if (n.source) out.used.push([n.source.value, s.local.name ?? s.local.value]);
      }
      const d = n.declaration;
      if (d?.id) out.exports.push(d.id.name);
      for (const v of d?.declarations ?? []) if (v.id.type === 'Identifier') out.exports.push(v.id.name);
    } else if (n.type === 'ExportDefaultDeclaration') out.exports.push('default');
    else if (n.type === 'ImportExpression') {
      const target = text(n.source);
      if (target === null) out.opaque++;
      else { out.dynamic.push(target); out.used.push([target, '*']); }
    }
    if (/Function/.test(n.type) && n.body?.type === 'BlockStatement') {
      const body = source.slice(n.body.start, n.body.end).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
      if (body.length >= 400) out.functions.push({ name: n.id?.name ?? '(anonyme)', body });
    }
  }
  // import * as ns: only the members named in the text count as used.
  for (const [local, from] of spaces) {
    const members = [...source.matchAll(new RegExp('\\b' + local.replace('$', '\\$') + '\\s*\\.\\s*([A-Za-z_$][\\w$]*)', 'g'))].map((m) => m[1]);
    const bare = [...source.matchAll(new RegExp('(?<![\\w$.])' + local.replace('$', '\\$') + '(?![\\w$]|\\s*\\.)', 'g'))].length > 1;
    if (bare) out.used.push([from, '*']);
    for (const m of members) out.used.push([from, m]);
  }
  return out;
}
const resolve = (file, target) => (/^\.{1,2}\//.test(target) ? path.posix.normalize(path.posix.join(path.posix.dirname(file), target.split(/[?#]/)[0])) : null);

// Every elementary cycle family once: strongly connected groups, each with one exact path.
export function findCycles(graph) {
  const index = new Map(), low = new Map(), stack = [], on = new Set(), groups = [];
  let count = 0;
  const visit = (v) => {
    index.set(v, count); low.set(v, count++); stack.push(v); on.add(v);
    for (const w of graph.get(v) ?? []) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) !== index.get(v)) return;
    const group = [];
    for (let w; w !== v; ) { w = stack.pop(); on.delete(w); group.push(w); }
    if (group.length > 1 || (graph.get(v) ?? []).includes(v)) groups.push(group);
  };
  for (const v of graph.keys()) if (!index.has(v)) visit(v);
  return groups.map((group) => {
    const inside = new Set(group), start = [...group].sort()[0], from = new Map(), queue = [start];
    for (const v of queue) for (const w of graph.get(v) ?? []) {
      if (w === start) { const chain = [start]; for (let x = v; x !== start; x = from.get(x)) chain.splice(1, 0, x); return [...chain, start]; }
      if (inside.has(w) && !from.has(w)) { from.set(w, v); queue.push(w); }
    }
    return [start];
  });
}

export function analyse(root) {
  const rel = (f) => path.relative(root, f).split(path.sep).join('/');
  const files = walk(path.join(root, 'src')).filter((f) => f.endsWith('.js')).map(rel).sort();
  const modules = new Map(files.map((f) => [f, readModule(fs.readFileSync(path.join(root, f), 'utf8'))]));
  const missing = [], graph = new Map(), uses = new Map();
  const use = (file, target, name) => { const t = resolve(file, target); if (t) (uses.get(t) ?? uses.set(t, new Set()).get(t)).add(name); };
  for (const [file, m] of modules) {
    graph.set(file, m.imports.map((t) => resolve(file, t)).filter(Boolean));
    for (const t of [...m.imports, ...m.dynamic]) { const r = resolve(file, t); if (r && !fs.existsSync(path.join(root, r))) missing.push(`${file} → ${t}`); }
    for (const [t, name] of m.used) use(file, t, name);
  }
  // Tools, tests and pages use the game too: an export they need is not dead, only untold.
  const outside = [...walk(path.join(root, 'scripts')), ...walk(path.join(root, 'admin')), ...fs.readdirSync(root).filter((f) => /\.(html|js|mjs)$/.test(f)).map((f) => path.join(root, f))]
    .filter((f) => /\.(m?js|html)$/.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const words = new Set(outside.match(/[A-Za-z_$][\w$]*/g));
  const unused = [], untold = [];
  // Used in its own file: a needless `export`, not dead code; not reported.
  const local = (source, name) => (source.match(new RegExp('(?<![\\w$])' + name.replaceAll('$', '\\$') + '(?![\\w$])', 'g')) ?? []).length > 1;
  for (const [file, m] of modules) for (const name of new Set(m.exports)) {
    const set = uses.get(file);
    if (set?.has(name) || set?.has('*') || local(m.source, name)) continue;
    (words.has(name) && name !== 'default' ? untold : unused).push(`${file}#${name}`);
  }
  const copies = new Map();
  for (const [file, m] of modules) for (const f of m.functions) (copies.get(f.body) ?? copies.set(f.body, []).get(f.body)).push(`${file}#${f.name}`);
  return { modules: files.length, cycles: findCycles(graph), missing, unused, onlyOutside: untold.length,
    duplicates: [...copies.values()].filter((l) => new Set(l.map((x) => x.split('#')[0])).size > 1).map((l) => l.join(' = ')),
    sizes: Object.fromEntries(files.map((f) => [f, fs.statSync(path.join(root, f)).size])),
    opaque: files.filter((f) => modules.get(f).opaque) };
}

// A test file is run when a gate list, a workflow or another executed script names it.
export function disconnectedTests(root) {
  const scripts = path.join(root, 'scripts');
  const tests = fs.readdirSync(scripts).filter((f) => /tests?\.(m?js|py|sh)$/.test(f));
  const flows = path.join(root, '.github/workflows');
  const runners = [...(fs.existsSync(flows) ? fs.readdirSync(flows).map((f) => path.join(flows, f)) : []), path.join(root, 'package.json')].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8'));
  // Follow the names from what the CI launches, script by script.
  const all = fs.readdirSync(scripts).filter((f) => /\.(m?js|py|sh)$/.test(f)), reached = new Set(), queue = [...runners];
  while (queue.length) {
    const source = queue.pop();
    for (const f of all) if (!reached.has(f) && source.includes(f)) { reached.add(f); queue.push(fs.readFileSync(path.join(scripts, f), 'utf8').replace(/^\s*(\/\/|#).*$/gm, '')); }
  }
  // SQL fixtures (#1453): named by a workflow, by a reached script or by a fixture itself run.
  const folder = path.join(scripts, 'fixtures'), fixtures = fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith('.sql')) : [];
  const live = [...runners, ...[...reached].map((f) => fs.readFileSync(path.join(scripts, f), 'utf8'))], played = new Set();
  for (let i = 0; i < live.length; i++) for (const f of fixtures) if (!played.has(f) && live[i].includes(f)) { played.add(f); live.push(fs.readFileSync(path.join(folder, f), 'utf8')); }
  return [...tests.filter((f) => !reached.has(f)).map((f) => 'scripts/' + f), ...fixtures.filter((f) => !played.has(f)).map((f) => 'scripts/fixtures/' + f)];
}

const GROWTH = 1.1, BIG = 60000;
export function compare(found, disconnected, baseline) {
  const known = (kind) => new Map((baseline[kind] ?? []).map((e) => [e.id, e]));
  const fresh = (kind, list) => list.filter((x) => !known(kind).has(x));
  const cycles = found.cycles.map((c) => c.join(' → '));
  const incomplete = Object.entries(baseline).flatMap(([kind, list]) => (Array.isArray(list) ? list.filter((e) => !e.reason || !e.issue).map((e) => `${kind}: ${e.id}`) : []));
  return {
    blocking: { 'Nouveau cycle d’imports': fresh('cycles', cycles), 'Import introuvable': found.missing,
      'Test que la CI ne lance pas': fresh('disconnected', disconnected), 'Exception sans motif ou sans ticket': incomplete },
    informative: { 'Export inutilisé': fresh('unused', found.unused), 'Fonction copiée': fresh('duplicates', found.duplicates),
      'Module qui grossit': Object.entries(found.sizes).filter(([f, n]) => n > BIG && n > (baseline.sizes?.[f] ?? BIG) * GROWTH).map(([f, n]) => `${f} : ${Math.round(n / 1000)} Ko (référence ${Math.round((baseline.sizes?.[f] ?? 0) / 1000)} Ko)`) },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name, value) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : value);
  const root = path.resolve(option('--root', fileURLToPath(new URL('..', import.meta.url))));
  const file = option('--baseline', path.join(root, 'scripts/architecture-baseline.json'));
  const baseline = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const found = analyse(root), disconnected = disconnectedTests(root);
  if (process.argv.includes('--write-baseline')) {
    console.log(JSON.stringify({ cycles: found.cycles.map((c) => c.join(' → ')), unused: found.unused, duplicates: found.duplicates, disconnected, opaque: found.opaque,
      sizes: Object.fromEntries(Object.entries(found.sizes).filter(([, n]) => n > BIG)) }, null, 2));
    process.exit(0);
  }
  const { blocking, informative } = compare(found, disconnected, baseline);
  const lines = ['## Structure du jeu : écarts nouveaux', '', `${found.modules} modules lus ; ${found.cycles.length} cycle(s) ; ${found.unused.length} export(s) sans usage, ${found.onlyOutside} utilisés seulement par les tests ou outils.`];
  for (const [title, group] of [['Bloquant', blocking], ['Pour information', informative]])
    for (const [name, list] of Object.entries(group)) if (list.length) lines.push('', `**${title} · ${name}**`, ...list.slice(0, 20).map((x) => '- `' + x + '`'), ...(list.length > 20 ? [`- … ${list.length - 20} de plus`] : []));
  const failed = Object.values(blocking).some((l) => l.length);
  if (!failed && !Object.values(informative).some((l) => l.length)) lines.push('', 'Rien de nouveau.');
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  process.exit(failed ? 1 : 0);
}
