// Temporary diagnostic (#1331): Safari on iOS simulators, device screenshots.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const out = path.resolve(process.argv[2] || 'diag-out');
fs.mkdirSync(out, { recursive: true });
const root = path.resolve('.');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const reports = [];
let waiter = null;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__diag-report') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const r = JSON.parse(body);
        reports.push(r);
        console.log('report', r.variant, r.stage);
        if (waiter && r.variant === waiter.variant) waiter.resolve(r);
      } catch {}
      res.writeHead(204);
      res.end();
    });
    return;
  }
  if (url.pathname === '/__diag.js') {
    res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(path.join(root, '.github/diag/inject.js')));
  }
  if (url.pathname === '/sw.js') {
    res.writeHead(404);
    return res.end();
  }
  const pathname = decodeURIComponent(url.pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (path.relative(root, file).startsWith('..') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (file === path.join(root, 'index.html'))
    return res.end(fs.readFileSync(file, 'utf8').replace(/<head>/i, '<head><script src="/__diag.js"></script>'));
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8765, '127.0.0.1', r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sim = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const list = JSON.parse(sim('list', 'devices', 'available', '-j')).devices;
const wanted = (process.env.DIAG_RUNTIMES || '').split(',').filter(Boolean);
const picks = [];
for (const [runtime, devices] of Object.entries(list)) {
  if (!/iOS/.test(runtime)) continue;
  const phones = devices.filter((d) => /^iPhone/.test(d.name));
  const phone = phones.find((d) => /^iPhone \d+$/.test(d.name)) || phones.find((d) => /Pro$/.test(d.name)) || phones[0];
  if (phone) picks.push({ runtime: runtime.split('.').pop(), ...phone });
}
picks.sort((a, b) => b.runtime.localeCompare(a.runtime, 'en', { numeric: true }));
console.log('runtimes with an iPhone:', picks.map((p) => `${p.runtime} ${p.name}`).join(' | '));
const byMajor = new Map();
for (const p of picks) {
  const major = p.runtime.match(/iOS-(\d+)/)?.[1];
  if (!byMajor.has(major)) byMajor.set(major, p);
}
let chosen = [...byMajor.values()].slice(0, 3);
if (wanted.length) chosen = picks.filter((p) => wanted.includes(p.runtime));
const variants = (process.env.DIAG_VARIANTS || 'home,quest,quest-tap,quest-scroll').split(',');
const css = process.env.DIAG_CSS || '';

for (const device of chosen) {
  const tag = device.runtime + '_' + device.name.replace(/\W+/g, '-');
  console.log('booting', tag);
  try {
    sim('boot', device.udid);
  } catch (e) {
    console.log('boot:', String(e.stderr || e.message).slice(0, 200));
  }
  spawnSync('xcrun', ['simctl', 'bootstatus', device.udid, '-b'], { stdio: 'inherit', timeout: 600000 });
  await sleep(5000);
  for (const variant of variants) {
    const url = `http://127.0.0.1:8765/?diag=${variant}&t=${Date.now()}${css ? '&css=' + encodeURIComponent(css) : ''}`;
    const got = new Promise((resolve) => (waiter = { variant, resolve }));
    try {
      sim('openurl', device.udid, url);
    } catch (e) {
      console.log('openurl:', String(e.stderr || e.message).slice(0, 200));
    }
    const report = await Promise.race([got, sleep(variant === variants[0] ? 120000 : 60000).then(() => null)]);
    if (!report) console.log('no report for', tag, variant);
    await sleep(2500);
    for (let shot = 0; shot < (report ? 1 : 2); shot++) {
      try {
        sim('io', device.udid, 'screenshot', path.join(out, `${tag}_${variant}${shot ? '_late' : ''}.png`));
      } catch (e) {
        console.log('screenshot:', String(e.stderr || e.message).slice(0, 200));
      }
      if (!report) await sleep(20000);
    }
  }
  try {
    sim('shutdown', device.udid);
  } catch {}
}
fs.writeFileSync(path.join(out, 'reports.json'), JSON.stringify(reports, null, 1));
server.close();
console.log('done', reports.length, 'reports');
process.exit(0);
