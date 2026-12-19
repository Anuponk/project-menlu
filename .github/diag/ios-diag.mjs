// Temporary diagnostic (#1331): Safari and the home-screen app on an iOS simulator.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const out = path.resolve(process.argv[2] || 'diag-out');
fs.mkdirSync(out, { recursive: true });
const root = path.resolve('.');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const reports = [];
let waiter = null;
let serverVariant = '';
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__diag-variant') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    return res.end(serverVariant);
  }
  if (url.pathname === '/__diag-report') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const r = JSON.parse(body);
        reports.push(r);
        console.log('report', r.variant, r.stage, 'standalone=' + r.standalone, 'safeTop=' + r.safe?.top);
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
const shot = (name) => {
  try {
    sim('io', device.udid, 'screenshot', path.join(out, name + '.png'));
  } catch (e) {
    console.log('screenshot:', String(e.stderr || e.message).slice(0, 200));
  }
};

const list = JSON.parse(sim('list', 'devices', 'available', '-j')).devices;
const picks = [];
for (const [runtime, devices] of Object.entries(list)) {
  if (!/iOS/.test(runtime)) continue;
  const phones = devices.filter((d) => /^iPhone/.test(d.name));
  const phone = phones.find((d) => /^iPhone \d+$/.test(d.name)) || phones[0];
  if (phone) picks.push({ runtime: runtime.split('.').pop(), ...phone });
}
picks.sort((a, b) => b.runtime.localeCompare(a.runtime, 'en', { numeric: true }));
const device = picks.find((p) => p.runtime === (process.env.DIAG_RUNTIME || picks[0].runtime));
const tag = device.runtime;
console.log('device', tag, device.name, device.udid);
try {
  sim('boot', device.udid);
} catch (e) {
  console.log('boot:', String(e.stderr || e.message).slice(0, 200));
}
spawnSync('xcrun', ['simctl', 'bootstatus', device.udid, '-b'], { stdio: 'inherit', timeout: 600000 });
await sleep(5000);

async function open(variant, first) {
  const got = new Promise((resolve) => (waiter = { variant, resolve }));
  try {
    sim('openurl', device.udid, `http://127.0.0.1:8765/?diag=${variant}&t=${Date.now()}`);
  } catch (e) {
    console.log('openurl:', String(e.stderr || e.message).slice(0, 200));
  }
  const report = await Promise.race([got, sleep(first ? 150000 : 60000).then(() => null)]);
  if (!report) console.log('no report for', variant);
  await sleep(2500);
}
// 1. Safari: READY state and after the first move.
let first = true;
for (const variant of (process.env.DIAG_VARIANTS || 'quest,quest-tap').split(',')) {
  await open(variant, first);
  first = false;
  shot(`${tag}_safari_${variant}`);
}

// 2. Home-screen app, through Appium (XCUITest).
const APPIUM = 'http://127.0.0.1:4723';
const appium = spawn('npx', ['appium', '--port', '4723', '--log-level', 'error:info', '--log', path.join(out, 'appium.log')], { cwd: process.env.APPIUM_HOME, stdio: 'ignore' });
const wd = async (method, route, body) => {
  // node:http, not fetch: the first session builds WebDriverAgent for more than five
  // minutes, beyond fetch's fixed header timeout (run 3 failed there).
  const { request } = await import('node:http');
  const payload = body ? JSON.stringify(body) : '';
  const { status, text } = await new Promise((resolve, reject) => {
    const req = request(APPIUM + route, { method, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, text: data }));
    });
    req.setTimeout(0);
    req.on('error', reject);
    req.end(payload);
  });
  let json = {};
  try { json = JSON.parse(text); } catch {}
  if (status < 200 || status >= 300) throw Error(`${method} ${route}: ${JSON.stringify(json.value ?? json).slice(0, 300)}`);
  return json.value;
};
for (let i = 0; i < 60; i++) {
  if (await fetch(APPIUM + '/status').then((r) => r.ok, () => false)) break;
  await sleep(1000);
}
let n = 0;
try {
  const session = await wd('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        platformName: 'iOS',
        'appium:automationName': 'XCUITest',
        'appium:udid': device.udid,
        'appium:noReset': true,
        'appium:wdaLaunchTimeout': 600000,
        'appium:wdaConnectionTimeout': 600000,
        'appium:newCommandTimeout': 900,
        'appium:simulatorStartupTimeout': 600000,
      },
    },
  });
  const sid = session.sessionId ?? (await wd('GET', '/sessions'))[0].id;
  const S = '/session/' + sid;
  console.log('appium session', sid);
  const dump = async (label) => {
    n++;
    const name = `${tag}_step${String(n).padStart(2, '0')}_${label}`;
    shot(name);
    try {
      const xml = await wd('GET', S + '/source');
      fs.writeFileSync(path.join(out, name + '.xml'), xml);
      // A compact list of what can be tapped, for the log.
      const labels = [...xml.matchAll(/<XCUIElementType(Button|Icon|Cell|StaticText|Switch|Link|Other|MenuItem)[^>]*?name="([^"]{1,60})"[^>]*?label="([^"]{0,60})"[^>]*?visible="true"/g)].map((m) => `${m[1]}:${m[2]}|${m[3]}`);
      console.log(name, [...new Set(labels)].slice(0, 70).join(' ; '));
    } catch (e) {
      console.log('source:', e.message);
    }
  };
  const tap = async (label, predicates) => {
    for (const value of predicates) {
      try {
        const found = await wd('POST', S + '/elements', { using: '-ios predicate string', value });
        const visible = [];
        for (const el of found) {
          const id = Object.values(el)[0];
          if (await wd('GET', `${S}/element/${id}/displayed`).catch(() => false)) visible.push(id);
        }
        const id = visible[0] ?? (found[0] && Object.values(found[0])[0]);
        if (!id) continue;
        await wd('POST', `${S}/element/${id}/click`, {});
        console.log('tapped', label, 'with', value, `(${found.length} found, ${visible.length} visible)`);
        await sleep(2500);
        return true;
      } catch (e) {
        console.log('tap', label, value, e.message.slice(0, 200));
      }
    }
    console.log('NOT FOUND', label);
    return false;
  };
  const mobile = (script, args) => wd('POST', S + '/execute/sync', { script: 'mobile: ' + script, args: [args] });

  serverVariant = process.env.DIAG_APP_VARIANT || 'quest';
  await mobile('activateApp', { bundleId: 'com.apple.mobilesafari' });
  await sleep(3000);
  await dump('safari');
  await tap('more', ["name == 'MoreMenuButton'", "label == 'More' AND type == 'XCUIElementTypeButton'", "type == 'XCUIElementTypeButton' AND (label CONTAINS[c] 'more' OR name CONTAINS[c] 'more')", "label == 'Share' AND type == 'XCUIElementTypeButton'", "name == 'ShareButton'"]);
  await dump('after-more');
  await tap('share', ["label == 'Share' AND type == 'XCUIElementTypeButton'", "label BEGINSWITH 'Share'", "name == 'ShareButton'"]);
  await dump('share-sheet');
  if (!(await tap('add to home', ["label == 'Add to Home Screen'", "name CONTAINS[c] 'Add to Home'", "label CONTAINS[c] 'Home Screen'"]))) {
    // The action may sit lower in the sheet or behind "More".
    await mobile('swipe', { direction: 'up' }).catch((e) => console.log('swipe', e.message.slice(0, 120)));
    await sleep(1500);
    await dump('share-sheet-lower');
    if (!(await tap('add to home', ["label == 'Add to Home Screen'", "name CONTAINS[c] 'Add to Home'", "label CONTAINS[c] 'Home Screen'"]))) {
      await tap('view more', ["label == 'View More'", "label == 'More'", "label CONTAINS[c] 'more'"]);
      await dump('share-more');
      await tap('add to home', ["label == 'Add to Home Screen'", "name CONTAINS[c] 'Add to Home'", "label CONTAINS[c] 'Home Screen'"]);
    }
  }
  await dump('add-dialog');
  await tap('add', ["label == 'Add' AND type == 'XCUIElementTypeButton'", "name == 'Add'", "label == 'Done'"]);
  await sleep(3000);
  await dump('after-add');
  await mobile('pressButton', { name: 'home' }).catch((e) => console.log('home', e.message.slice(0, 120)));
  await sleep(2500);
  await mobile('activateApp', { bundleId: 'com.apple.springboard' }).catch((e) => console.log('springboard', e.message.slice(0, 120)));
  await sleep(2000);
  await dump('springboard');
  // The new icon lands on a later page of the home screen (run 4: found, not visible).
  const iconShown = async () => {
    const found = await wd('POST', S + '/elements', { using: '-ios predicate string', value: "type == 'XCUIElementTypeIcon' AND label BEGINSWITH 'LUMEN'" }).catch(() => []);
    for (const el of found) if (await wd('GET', `${S}/element/${Object.values(el)[0]}/displayed`).catch(() => false)) return true;
    return false;
  };
  for (let page = 0; page < 4 && !(await iconShown()); page++) {
    await mobile('swipe', { direction: 'left' }).catch((e) => console.log('swipe', e.message.slice(0, 120)));
    await sleep(1500);
    console.log('swiped to home page', page + 2);
  }
  await dump('icon-page');
  const got = new Promise((resolve) => (waiter = { variant: serverVariant, resolve }));
  await tap('icon', ["type == 'XCUIElementTypeIcon' AND label BEGINSWITH 'LUMEN'", "label BEGINSWITH 'LUMEN'", "type == 'XCUIElementTypeIcon' AND label CONTAINS[c] 'lumen'"]);
  const report = await Promise.race([got, sleep(60000).then(() => null)]);
  console.log(report ? 'home-screen app reported' : 'no report from the home-screen app');
  await sleep(3000);
  shot(`${tag}_app_${serverVariant}`);
  await dump('app');
  await wd('DELETE', S).catch(() => {});
} catch (e) {
  console.log('appium flow failed:', e.message);
  shot(`${tag}_failure`);
}
appium.kill();
fs.writeFileSync(path.join(out, 'reports.json'), JSON.stringify(reports, null, 1));
server.close();
console.log('done', reports.length, 'reports');
process.exit(0);
