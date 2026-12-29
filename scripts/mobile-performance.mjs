// #1528: what a modest phone lives, measured in a throttled Chrome. By hand, never in the CI gate.
//   node scripts/mobile-performance.mjs [--runs 5] [--root <checkout>] [--only cold,warm,play] [--json out.json]
// Serves the checkout over HTTP/2 with compression, like the published site, then measures:
//   cold  first visit: empty cache, no service worker
//   warm  return: assets kept by the service worker for this release
//   play  twenty quests solved in one session: frames of the board, memory after collection
// Profile: processor slowed 4 times, 1.6 Mb/s, 150 ms per request, 390 × 844. It is a model, not a
// phone: compare two checkouts on the same machine, never quote it as the time of a real device.
import fs from 'node:fs';
import http2 from 'node:http2';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';
import { connectBrowser, closeBrowser } from './cdp-client.mjs';

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const RUNS = Number(arg('--runs', 5)), ROOT = path.resolve(arg('--root', '.')), ONLY = arg('--only', 'cold,warm,play').split(',');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-perf-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-keyout', work + '/k.pem', '-out', work + '/c.pem'], { stdio: 'ignore' });
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
const packed = new Map(), sha = '1'.repeat(40);
const server = http2.createSecureServer({ key: fs.readFileSync(work + '/k.pem'), cert: fs.readFileSync(work + '/c.pem'), allowHTTP1: true }, (req, res) => {
  let name = decodeURIComponent(new URL(req.url, 'https://localhost').pathname);
  if (name.endsWith('/')) name += 'index.html';
  const file = path.join(ROOT, name);
  let body = packed.get(name);
  if (!body) {
    if (name === '/build-info.json') body = { raw: Buffer.from(JSON.stringify({ version: '1.11.2+1', sha })), type: 'application/json' };
    else if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    else body = { raw: fs.readFileSync(file), type: types[path.extname(name).slice(1)] || 'application/octet-stream' };
    if (/text|json|svg/.test(body.type)) body.br = zlib.brotliCompressSync(body.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
    packed.set(name, body);
  }
  res.writeHead(200, { 'content-type': body.type, 'cache-control': 'no-cache', ...(body.br ? { 'content-encoding': 'br' } : {}) });
  res.end(body.br ?? body.raw);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `https://localhost:${server.address().port}/`;
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--lang=fr-FR', '--ignore-certificate-errors', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--remote-debugging-port=9333', '--user-data-dir=' + work + '/chrome', 'about:blank'], { stdio: 'ignore' });
process.env.LUMEN_CDP_URL = 'http://127.0.0.1:9333';
await sleep(3000);
const { send, evaluate } = await connectBrowser();
const NET = { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 94000 };
await send('Page.enable'); await send('Network.enable'); await send('Performance.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
const slow = async (on = true) => { await send('Emulation.setCPUThrottlingRate', { rate: on ? 4 : 1 }); await send('Network.emulateNetworkConditions', on ? NET : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); };
await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.protocol==='https:'){performance.setResourceTimingBufferSize(3000);
try{for(const k of ['lumenIntroPresentedV1','lumenTutorialSeen','lumenTutorialCompletedV1','lumenSkipFirstGridTutorial'])localStorage.setItem(k,'1');localStorage.setItem('lumenSound','off');localStorage.setItem('lumenPushChoice','later');localStorage.setItem('lumenInstallLater',String(Date.now()))}catch{}
window.__perf={long:0,block:0};new PerformanceObserver(l=>{for(const e of l.getEntries()){__perf.long++;__perf.block+=Math.max(0,e.duration-50)}}).observe({type:'longtask',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())__perf.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
(function ready(){if(window.lumenDiagnostics&&document.querySelectorAll('#board .cell').length&&document.documentElement.dataset.ux){window.__perf.ready??=performance.now()}else requestAnimationFrame(ready)})();}` });
async function visit() {
  await send('Page.navigate', { url });
  for (let i = 0; i < 600; i++) { await sleep(100); if (await evaluate('!!window.__perf?.ready&&document.readyState==="complete"').catch(() => false)) break; }
  await sleep(1500);
  return evaluate(`(()=>{const r=performance.getEntriesByType('resource'),n=performance.getEntriesByType('navigation')[0];
   return {ready:__perf.ready,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,lcp:__perf.lcp,blocked:__perf.block,requests:r.filter(e=>e.startTime<__perf.ready).length+1,kilobytes:(r.filter(e=>e.startTime<__perf.ready).reduce((s,e)=>s+e.transferSize,0)+n.transferSize)/1024,controlled:!!navigator.serviceWorker?.controller}})()`);
}
const out = {}, add = (kind, row) => (out[kind] ??= []).push(row);
const wipe = () => send('Storage.clearDataForOrigin', { origin: url.slice(0, -1), storageTypes: 'all' }).then(() => send('Network.clearBrowserCache'));
if (ONLY.includes('cold')) for (let i = 0; i <= RUNS; i++) {
  await send('Page.navigate', { url: 'about:blank' }); await wipe(); await slow();
  const row = await visit(); if (i) add('cold', row); // the first run warms the server
}
if (ONLY.includes('warm')) {
  await slow(false); await send('Page.navigate', { url: 'about:blank' }); await wipe(); await visit();
  // The game registers its worker, which keeps every asset of the release.
  for (let i = 0; i < 300; i++) { if (await evaluate(`caches.open('lumen-assets-v24').then(c=>c.keys()).then(k=>k.some(r=>/release_pin/.test(r.url)))`, true).catch(() => false)) break; await sleep(200); }
  for (let i = 0; i <= RUNS; i++) { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await slow(); const row = await visit(); if (i) add('warm', row); await slow(false); }
}
if (ONLY.includes('play')) for (let run = 0; run < Math.min(RUNS, 3); run++) {
  await slow(false); await send('Page.navigate', { url: 'about:blank' }); await wipe(); await visit();
  await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]')?.click()`); await sleep(500);
  const heap = async () => { await send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return { megabytes: m.JSHeapUsedSize / 1048576, nodes: m.Nodes, listeners: m.JSEventListeners }; };
  const first = await heap(), frames = [], taps = [];
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (let q = 0; q < 20; q++) {
    await evaluate(`lumenDiagnostics.setupQuest(${q})`); await sleep(120);
    const played = await evaluate(`(async()=>{const next=()=>new Promise(r=>requestAnimationFrame(r)),s=lumenDiagnostics.snapshot(),t=[],f=[];
     document.getElementById('attemptMask')?.click();document.getElementById('questGo')?.click();await next();
     for(let r=0;r<s.n;r++)for(let k=0;k<2;k++){const c=document.querySelector('#board .cell[data-row="'+r+'"][data-col="'+s.puz.sol[r]+'"]');const a=performance.now();c.click();c.offsetWidth;t.push(performance.now()-a);const b=await next();f.push(await next()-b)}
     return {t,f,done:lumenDiagnostics.snapshot().celebrated}})()`, true);
    taps.push(...played.t); frames.push(...played.f);
    await sleep(250);
  }
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const last = await heap(), p = (list, q) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];
  add('play', { tap50: p(taps, 0.5), tap95: p(taps, 0.95), frame95: p(frames, 0.95), heapStart: first.megabytes, heapEnd: last.megabytes, nodesStart: first.nodes, nodesEnd: last.nodes, listenersEnd: last.listeners });
}
const gone = new Promise((r) => chrome.once('exit', r));
await closeBrowser(send).catch(() => {}); chrome.kill(); server.close(); await Promise.race([gone, sleep(3000)]);
try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
for (const [kind, rows] of Object.entries(out)) {
  console.log(`\n${kind} · ${rows.length} essais · médiane [min – max]`);
  for (const key of Object.keys(rows[0])) { const v = rows.map((r) => Number(r[key])); console.log(`  ${key.padEnd(14)} ${median(v).toFixed(1)}  [${Math.min(...v).toFixed(1)} – ${Math.max(...v).toFixed(1)}]`); }
}
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify({ at: new Date().toISOString(), root: ROOT, node: process.version, rows: out }, null, 1));
process.exit(0);
