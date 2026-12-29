// #1469, #1475: the structure check on small invented games, then on the real one.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('./architecture-check.mjs', import.meta.url));
function check(files, baseline = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'lumen-architecture-'));
  try {
    const all = { 'package.json': '{}', 'scripts/architecture-baseline.json': JSON.stringify(baseline), '.github/workflows/ci.yml': 'run: node scripts/a-tests.mjs', 'scripts/a-tests.mjs': '', ...files };
    for (const [name, content] of Object.entries(all)) { mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); writeFileSync(path.join(root, name), content); }
    const r = spawnSync(process.execPath, [tool, '--root', root], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: '' } });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const long = (name) => `export function ${name}(list){${Array.from({ length: 30 }, (_, i) => `const v${i}=list.filter(x=>x>${i});`).join('\n')}return v0}`;

test('a legitimate dependency passes, even shared or loaded on demand', () => {
  const r = check({ 'src/main.js': "import {b} from './b.js';import {c} from './c.js';b();c();", 'src/b.js': "import {c} from './c.js';export const b=()=>c();", 'src/c.js': "export const c=()=>import('./main.js');" });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Rien de nouveau/);
});
test('a new cycle is refused with its exact path, whatever the form of the import', () => {
  const r = check({ 'src/main.js': "import {b} from './ui/b.js';b();", 'src/ui/b.js': "export * from '../c.js';export const b=1;", 'src/c.js': "import '../src/d.js';export const c=1;", 'src/d.js': "import {b} from './ui/b.js';export const d=b;" });
  assert.equal(r.status, 1);
  assert.match(r.out, /src\/c\.js → src\/d\.js → src\/ui\/b\.js → src\/c\.js/);
});
test('a known cycle passes only with a reason and a ticket', () => {
  const files = { 'src/a.js': "import {b} from './b.js';export const a=()=>b;a();", 'src/b.js': "import {a} from './a.js';export const b=()=>a;" }, id = 'src/a.js → src/b.js → src/a.js';
  assert.equal(check(files, { cycles: [{ id, reason: 'historique', issue: 1469 }] }).status, 0);
  const r = check(files, { cycles: [{ id }] });
  assert.equal(r.status, 1);
  assert.match(r.out, /sans motif ou sans ticket/);
});
test('a missing import and a test the CI never runs are refused', () => {
  assert.match(check({ 'src/main.js': "import './absent.js';" }).out, /Import introuvable/);
  const r = check({ 'src/main.js': '', 'scripts/oublie-tests.mjs': '', 'scripts/fixtures/perdue.sql': '', 'scripts/a-tests.mjs': "// oublie-tests.mjs is only named in a comment\nimport './aide.mjs';", 'scripts/aide.mjs': "run('fixtures/jouee.sql')", 'scripts/fixtures/jouee.sql': '' });
  assert.equal(r.status, 1);
  assert.match(r.out, /scripts\/oublie-tests\.mjs/);
  assert.match(r.out, /scripts\/fixtures\/perdue\.sql/);
  assert.doesNotMatch(r.out, /jouee|a-tests/);
});
test('a dead export, a copied function and a growing module are told, never blocking', () => {
  const r = check({ 'src/main.js': "import {used} from './b.js';import {copy} from './c.js';import * as d from './d.js';used();copy();d.named();", 'src/b.js': long('used') + 'export const dead=1;export const own=2;console.log(own);',
    'src/c.js': long('copy') + '/*' + 'x'.repeat(70000) + '*/', 'src/d.js': 'export const named=()=>1;export const forgotten=2;' });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /src\/b\.js#dead/);
  assert.match(r.out, /src\/d\.js#forgotten/);
  assert.doesNotMatch(r.out, /#own|#named|- `src\/b\.js#used`/);
  assert.match(r.out, /src\/b\.js#used = src\/c\.js#copy/);
  assert.match(r.out, /src\/c\.js : 7\d Ko/);
});
test('the game itself brings nothing new', () => {
  const r = spawnSync(process.execPath, [tool], { encoding: 'utf8' });
  console.log(r.stdout);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
