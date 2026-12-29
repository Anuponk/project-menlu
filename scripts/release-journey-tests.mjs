// #1457: the post-publication journey on a local copy of the site: a healthy version, then
// versions that all answer HTTP 200 (or are refused by the host) but must not look alike.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { allowed, refusedByHost } from './release-journey.mjs';

const SHA = 'a'.repeat(40);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const root = path.resolve('.');
let override = () => null;
let requests = [];
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  requests.push(req.method + ' ' + name);
  const special = override(name) || (name === 'build-info.json' ? { body: JSON.stringify({ sha: SHA, version: '1.0.0+1' }), type: 'application/json' } : null);
  if (special) return void res.writeHead(special.status || 200, { 'Content-Type': special.type }).end(special.body);
  const file = path.resolve(root, name);
  if (path.relative(root, file).startsWith('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return void res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

function run(env = {}) {
  requests = [];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/release-journey.mjs'], {
      env: { ...process.env, LUMEN_JOURNEY_URL: 'http://127.0.0.1:' + server.address().port + '/', LUMEN_JOURNEY_SHA: '', LUMEN_JOURNEY_SERVICE: '', ...env },
    });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    child.on('exit', (code) => {
      const line = out.split('\n').find((text) => text.startsWith('{'));
      assert.ok(line, 'a report is always written: ' + out.slice(0, 500));
      resolve({ code, out, report: JSON.parse(line) });
    });
  });
}

try {
  const origin = 'https://lumen.nopuna.fr';
  assert.equal(allowed('GET', origin + '/src/main.js', origin), true);
  assert.equal(allowed('POST', origin + '/anything', origin), false, 'no write, even to the site');
  assert.equal(allowed('GET', 'https://service.example/rest/v1/x', origin), false, 'no other host');
  assert.equal(allowed('GET', origin + '.evil.example/', origin), false);
  assert.equal(refusedByHost(503, 'text/html; charset=UTF-8'), true);
  assert.equal(refusedByHost(500, 'text/html'), false, 'a server error is not a filter');

  const healthy = await run({ LUMEN_JOURNEY_SHA: SHA });
  assert.equal(healthy.code, 0, healthy.out);
  assert.equal(healthy.report.result, 'played');
  assert.equal(healthy.report.sha, SHA);
  for (const step of ['version', 'demarrage', 'catalogue', 'quete', 'placement', 'victoire', 'sauvegarde', 'rechargement']) assert.equal(typeof healthy.report.steps[step], 'number', step);
  assert.equal(healthy.report.steps.classement, 'non testé', 'what was not read is said');
  assert.ok(requests.every((line) => /^(GET|HEAD) /.test(line)), 'the site only receives reads');

  // #1458: with the six modules paused, the main game is played, won, saved and reloaded.
  const paused = await run({ LUMEN_JOURNEY_PAUSED: '1' });
  assert.deepEqual([paused.code, paused.report.result, paused.report.pageErrors], [0, 'played', []], paused.out);

  const short = { LUMEN_JOURNEY_STEP_MS: '5000' };
  // HTTP 200 everywhere, but the game never starts: what an HTTP and SHA check cannot see.
  override = (name) => (name === 'src/main.js' ? { body: 'throw new Error("boot");', type: 'text/javascript' } : null);
  const boot = await run(short);
  assert.equal(boot.code, 1);
  assert.equal(boot.report.failed, 'demarrage');
  assert.match(boot.out, /::error title=Parcours joueur cassé::Version aaaaaaa, étape « demarrage »/);
  assert.ok(boot.report.pageErrors.some((text) => text.includes('boot')), 'the page error is kept');

  // The game starts, but nothing can be saved on the device.
  const main = fs.readFileSync('src/main.js', 'utf8');
  override = (name) => (name === 'src/main.js' ? { body: main + ';{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k!=="lumenProgressV1")set.call(this,k,v)}}', type: 'text/javascript' } : null);
  const save = await run(short);
  assert.deepEqual([save.code, save.report.failed], [1, 'sauvegarde'], save.out);

  override = () => null;
  const other = await run({ LUMEN_JOURNEY_SHA: 'b'.repeat(40) });
  assert.deepEqual([other.code, other.report.failed], [1, 'version']);

  // The hosting filter refuses the runner: neither validated nor blamed.
  override = () => ({ status: 503, body: '<html>filter</html>', type: 'text/html' });
  const filtered = await run();
  assert.deepEqual([filtered.code, filtered.report.result], [0, 'unreadable']);
  assert.match(filtered.out, /::warning title=Parcours joueur non vérifié/);

  // The filter wakes up at the reload only (29/12/2026): the played version is not blamed.
  let pages = 0;
  override = (name) => {
    if (name === 'index.html') pages++;
    return pages > 1 && /^src\/ui\//.test(name) ? { status: 429, body: '<html>filter</html>', type: 'text/html' } : null;
  };
  const late = await run(short);
  assert.deepEqual([late.code, late.report.result, late.report.failed], [0, 'unreadable', 'rechargement'], late.out);
  assert.match(late.out, /refusé\(s\) par le filtre de l’hébergeur/);
  // A file really missing after the reload stays a broken version.
  pages = 0;
  override = (name) => {
    if (name === 'index.html') pages++;
    return pages > 1 && name === 'src/ui/game-screen.js' ? { status: 500, body: 'broken', type: 'text/plain' } : null;
  };
  const missing = await run(short);
  assert.deepEqual([missing.code, missing.report.result, missing.report.failed], [1, 'broken', 'rechargement'], missing.out);

  const result = { ok: true, healthyMs: Object.values(healthy.report.steps).reduce((sum, value) => sum + (Number(value) || 0), 0), simulated: ['boot', 'save', 'sha', 'hosting-filter', 'hosting-filter-at-reload', 'missing-after-reload'] };
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  server.close();
}
