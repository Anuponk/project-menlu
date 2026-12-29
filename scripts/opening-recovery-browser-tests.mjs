// #1343: the opening « Ton ciel s’éveille… » never stays without a way out. When the game
// shell cannot load (a module refused by the host) or stops on an error, the plain boot
// script alone says so and offers « Réessayer » and « Réparer l’application ». Real Chrome,
// real app, own static server answering like the hosting filter on demand.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { connectBrowser, closeBrowser } from './cdp-client.mjs';

const { send, evaluate } = await connectBrowser();
const appRoot = path.resolve('.');
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
// ok: the application as shipped. refused: the host answers 429 to one module of the shell.
// throws: the shell stops on an error while starting. slow: the entry module never answers.
let mode = 'ok';
const appServer = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  // An empty same-origin page, to prepare the device storage before a start.
  if (pathname === '/seed') return void res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>seed</title>');
  const file = path.resolve(appRoot, pathname === '/' ? 'index.html' : pathname.replace(/^\//, ''));
  if (path.relative(appRoot, file).startsWith('..') || !fs.existsSync(file)) return void res.writeHead(404).end();
  if (mode === 'refused' && pathname === '/src/ui/game-screen.js')
    return void res.writeHead(429, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }).end('<html>Too Many Requests</html>');
  if (mode === 'slow' && pathname === '/src/main.js') return;
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (mode === 'throws' && pathname === '/src/main.js') return void res.end("throw new Error('synthetic shell failure')");
  fs.createReadStream(file).pipe(res);
});
const SESSION = 'sb-tjdjlavmusmncuszhsuw-auth-token';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(expression, label, seconds = 12) {
  for (let i = 0; i < seconds * 10; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await wait(100);
  }
  throw Error('Timed out: ' + label + ' · ' + (await evaluate(CARD).catch(() => 'no page')));
}
// What the player sees: an element counts only when it is really displayed.
const CARD = `JSON.stringify((()=>{const shown=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&e.getClientRects().length>0};
 const text=id=>document.getElementById(id)?.textContent??'';
 return {hold:shown('accountSwitchHold'),opening:!!document.querySelector('#accountSwitchHold .opening-scene')?.getClientRects().length,
  retry:shown('accountSwitchHoldRetry'),repair:shown('accountSwitchHoldRepair'),title:text('accountSwitchHoldTitle'),copy:text('accountSwitchHoldText'),
  detail:shown('accountSwitchHoldBootDetail')?text('accountSwitchHoldBootDetail'):'',signout:shown('accountSwitchHoldSignout'),
  retryLabel:text('accountSwitchHoldRetry'),repairLabel:text('accountSwitchHoldRepair'),report:shown('accountSwitchHoldBootReport'),reportLabel:text('accountSwitchHoldBootReport')}})())`;
const card = async () => JSON.parse(await evaluate(CARD));
const results = [];
try {
  await new Promise((resolve) => appServer.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + appServer.address().port;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase.co*'] });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // A returning player: a stored session, a progression on the device, French.
  const seed = async (locale = 'fr') => {
    mode = 'ok';
    await send('Page.navigate', { url: origin + '/seed' });
    await wait(300);
    await evaluate(`localStorage.clear();sessionStorage.clear();localStorage.setItem('lumen.locale',${JSON.stringify(locale)});
     localStorage.setItem(${JSON.stringify(SESSION)},JSON.stringify({access_token:'synthetic',refresh_token:'synthetic',expires_at:1,user:{id:'synthetic-owner'}}));
     localStorage.setItem('lumenCloudOwnerId','synthetic-owner');localStorage.setItem('lumenProgressV1',JSON.stringify({solved:{0:1},badges:{}}));`);
  };

  // 0. #1528: a guest sees the same sky while the files load, never an empty page; it blocks no
  // touch, says nothing in a language not known yet, and leaves with the arrival.
  await send('Page.navigate', { url: origin + '/seed' });
  await wait(300);
  await evaluate("localStorage.clear();sessionStorage.clear();localStorage.setItem('lumenIntroPresentedV1','1')");
  mode = 'slow';
  await send('Page.navigate', { url: origin + '/' });
  await until("document.querySelector('#accountSwitchHold .opening-logo')?.getClientRects().length>0", 'sky of a guest while the files load');
  const guest = await evaluate(`(()=>{const h=document.getElementById('accountSwitchHold');return {hold:h.hidden,touch:getComputedStyle(h).pointerEvents,phrase:getComputedStyle(h.querySelector('.opening-scene span')).visibility}})()`);
  assert.deepEqual(guest, { hold: true, touch: 'none', phrase: 'hidden' }, 'the account hold itself stays closed');
  results.push({ step: 'guest opening' });

  // 1. A module of the shell is refused by the host (HTTP 429).
  await seed();
  mode = 'refused';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')`, 'failure card after a refused module');
  // The card is shown first; the host answers are read again and added to the detail.
  await until(`/HTTP 429/.test(document.getElementById('accountSwitchHoldBootDetail').textContent)`, 'host answer in the technical detail');
  let seen = await card();
  assert.equal(seen.hold && seen.retry && seen.repair, true, JSON.stringify(seen));
  assert.equal(seen.opening, false, 'The loading scene gives way to the failure card');
  assert.equal(seen.title, 'LUMEN n’a pas pu démarrer');
  assert.match(seen.copy, /progression n’est pas touchée/);
  assert.equal(seen.retryLabel, 'Réessayer');
  assert.equal(seen.repairLabel, 'Réparer l’application');
  assert.match(seen.detail, /HTTP 429/);
  assert.match(seen.detail, /\/src\/ui\/game-screen\.js/);
  assert.equal(seen.signout, false, 'Never a sign-out on a start that failed');
  assert.equal(seen.report, true, 'The failure card offers its own report');
  assert.equal(seen.reportLabel, 'Signaler le problème');
  results.push({ step: 'refused module', detail: seen.detail });

  // #1376: « Signaler le problème » sends one report from the card. The feedback endpoint is
  // answered inside the page (the real Supabase host stays blocked): first a server error,
  // then a receipt. The retry keeps the same reference, so the server never counts it twice.
  const { identifier: reportStub } = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(()=>{const real=window.fetch;window.fetch=function(input,init){const url=String(input&&input.url||input);
      if(!url.includes('/rest/v1/rpc/lumen_send_feedback_v4'))return real.apply(this,arguments);
      const log=JSON.parse(sessionStorage.getItem('bootReports')||'[]');log.push({url,headers:init&&init.headers,body:init&&init.body});
      sessionStorage.setItem('bootReports',JSON.stringify(log));const first=log.length===1;
      return Promise.resolve(new Response(first?'{"message":"boom"}':'{"id":7,"status":"received","duplicate":false}',{status:first?500:200,headers:{'content-type':'application/json'}}))}})()`,
  });
  await seed();
  mode = 'refused';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"report":true')&&/HTTP 429/.test(document.getElementById('accountSwitchHoldBootDetail').textContent)`, 'report button on the failure card');
  await evaluate(`document.getElementById('accountSwitchHoldBootReport').click()`);
  const form = JSON.parse(await evaluate(`JSON.stringify({form:!document.getElementById('accountSwitchHoldBootReportForm').hidden,button:!document.getElementById('accountSwitchHoldBootReport').hidden,
    placeholder:document.getElementById('accountSwitchHoldBootReportText').placeholder,notice:document.getElementById('accountSwitchHoldBootReportNotice').textContent,
    send:document.getElementById('accountSwitchHoldBootReportSend').textContent})`));
  assert.deepEqual(form, { form: true, button: false, placeholder: 'Que s’est-il passé ? (facultatif)', notice: 'Le signalement contient la version, le navigateur et le détail technique ci-dessus. Rien de personnel.', send: 'Envoyer le signalement' });
  await evaluate(`document.getElementById('accountSwitchHoldBootReportText').value='  Écran figé au lancement  ';document.getElementById('accountSwitchHoldBootReportSend').click()`);
  await until(`document.getElementById('accountSwitchHoldBootReportStatus').textContent==='Le signalement n’a pas pu partir. Réessaie un peu plus tard.'&&!document.getElementById('accountSwitchHoldBootReportSend').disabled`, 'report failure said, send offered again');
  await evaluate(`document.getElementById('accountSwitchHoldBootReportSend').click();document.getElementById('accountSwitchHoldBootReportSend').click()`);
  await until(`document.getElementById('accountSwitchHoldBootReportStatus').textContent==='Signalement envoyé. Merci !'`, 'report receipt');
  const sentReport = JSON.parse(await evaluate(`JSON.stringify({log:JSON.parse(sessionStorage.getItem('bootReports')||'[]'),refs:JSON.parse(localStorage.getItem('lumenFeedbackRefsV1')||'[]'),
    anonymous:localStorage.getItem('lumenAnonymousIdV1'),sendHidden:document.getElementById('accountSwitchHoldBootReportSend').hidden,readOnly:document.getElementById('accountSwitchHoldBootReportText').readOnly})`));
  assert.equal(sentReport.log.length, 2, 'One failed attempt, one retry; a double tap sends nothing more');
  const [firstReport, retriedReport] = sentReport.log.map((entry) => ({ ...entry, body: JSON.parse(entry.body) }));
  // The plain boot script cannot import the game's configuration: it must stay the same.
  const config = fs.readFileSync('src/persistence/config.js', 'utf8');
  const shipped = (name) => config.match(new RegExp(name + '="([^"]+)"'))[1];
  assert.equal(firstReport.url, shipped('LUMEN_SUPABASE_URL') + '/rest/v1/rpc/lumen_send_feedback_v4');
  assert.equal(firstReport.headers.apikey, shipped('LUMEN_SUPABASE_KEY'));
  assert.equal('authorization' in firstReport.headers, false, 'Never the session token');
  assert.match(firstReport.body.p_client_ref, /^boot-[a-z0-9]{24}$/);
  assert.equal(retriedReport.body.p_client_ref, firstReport.body.p_client_ref, 'The retry keeps the same reference');
  assert.equal(firstReport.body.p_kind, 'bug');
  assert.equal(firstReport.body.p_anonymous_id, sentReport.anonymous);
  assert.match(firstReport.body.p_message, /^Écran figé au lancement\n\nLUMEN n’a pas pu démarrer · /);
  assert.match(firstReport.body.p_message, /HTTP 429 \/src\/ui\/game-screen\.js/);
  assert.deepEqual(Object.keys(firstReport.body).sort(), ['p_anonymous_id', 'p_client_ref', 'p_context', 'p_kind', 'p_message']);
  const allowed = ['app_version', 'platform', 'browser', 'screen', 'locale', 'standalone', 'offline', 'surface', 'error_code'];
  assert.deepEqual(Object.keys(firstReport.body.p_context).filter((key) => !allowed.includes(key)), []);
  assert.equal(firstReport.body.p_context.surface, 'boot');
  assert.equal(firstReport.body.p_context.error_code, 'boot_host_refused');
  assert.equal(firstReport.body.p_context.browser, 'Chrome');
  assert.doesNotMatch(JSON.stringify(sentReport.log), /synthetic|lumenProgress|solved|access_token|refresh_token/, 'Nothing of the account, the session or the save');
  assert.equal(sentReport.refs.at(-1), firstReport.body.p_client_ref, '« Mes signalements » can show the answer later');
  assert.equal(sentReport.sendHidden && sentReport.readOnly, true);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: reportStub });
  results.push({ step: 'report from the card', attempts: sentReport.log.length, error_code: firstReport.body.p_context.error_code });

  // Back to the card of the first step, for « Réparer ».
  await seed();
  mode = 'refused';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')&&/HTTP 429/.test(document.getElementById('accountSwitchHoldBootDetail').textContent)`, 'failure card again');

  // #1374: « Réparer » after a host refusal reloads without emptying the asset caches (the
  // cached copy is what can still start the game). The session and the progression stay.
  await evaluate(`(async()=>{await (await caches.open('lumen-assets-v0')).put('/stale',new Response('old'));await (await caches.open('other-cache')).put('/kept',new Response('kept'));sessionStorage.setItem('beforeRepair','1')})()`, true);
  mode = 'ok';
  await evaluate(`document.getElementById('accountSwitchHoldRepair').click()`);
  await until(`!sessionStorage.getItem('beforeRepair')||performance.getEntriesByType('navigation')[0].type==='reload'&&!!window.lumenDiagnostics`, 'reload after repair');
  await until('!!window.lumenDiagnostics', 'shell started after repair');
  const kept = JSON.parse(await evaluate(`(async()=>JSON.stringify({stale:!!(await caches.match('/stale')),session:!!localStorage.getItem(${JSON.stringify(SESSION)}),owner:localStorage.getItem('lumenCloudOwnerId'),progress:localStorage.getItem('lumenProgressV1')}))()`, true));
  assert.equal(kept.stale, true, 'A host refusal never empties the asset caches');
  assert.equal(kept.session, true);
  assert.equal(kept.owner, 'synthetic-owner');
  assert.equal(JSON.parse(kept.progress).solved[0], 1);
  seen = await card();
  assert.equal(seen.repair, false, 'A started shell shows no failure card: ' + JSON.stringify(seen));
  results.push({ step: 'repair after a refusal', cachesKept: kept.stale });

  // #1374 (iPhone, 20/12): once the worker holds the shell, a module refused by the host
  // is answered by its cached copy and the game starts instead of the failure card.
  let cachedShell = false;
  for (let i = 0; i < 300 && !cachedShell; i++) {
    cachedShell = await evaluate(`(async()=>!!navigator.serviceWorker?.controller&&!!(await caches.match('/src/ui/game-screen.js')))()`, true).catch(() => false);
    if (!cachedShell) await wait(100);
  }
  assert.equal(cachedShell, true, 'The worker controls the page and holds the shell');
  await seed();
  mode = 'refused';
  await send('Page.navigate', { url: origin + '/' });
  await until('!!window.lumenDiagnostics', 'shell started from the cache despite the refusal');
  await wait(1500);
  seen = await card();
  assert.equal(seen.repair, false, 'A refusal answered by the cache shows no failure card: ' + JSON.stringify(seen));
  results.push({ step: 'refused module answered by the cache' });

  // « Réessayer » reloads; once the host answers again, the game starts (no worker here).
  await evaluate(`(async()=>{for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();for(const k of await caches.keys())await caches.delete(k)})()`, true);
  await seed();
  mode = 'refused';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')`, 'failure card before retry');
  mode = 'ok';
  await evaluate(`document.getElementById('accountSwitchHoldRetry').click()`);
  await until('!!window.lumenDiagnostics', 'shell started after retry');
  assert.equal((await card()).repair, false);
  results.push({ step: 'retry' });

  // 2. The shell stops on an error while starting.
  await seed('en');
  mode = 'throws';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')`, 'failure card after a start error');
  seen = await card();
  assert.equal(seen.title, 'LUMEN could not start');
  assert.equal(seen.retryLabel, 'Try again');
  assert.equal(seen.repairLabel, 'Repair the app');
  assert.equal(seen.reportLabel, 'Report the problem');
  assert.match(seen.detail, /synthetic shell failure/);
  assert.match(seen.detail, /\/src\/main\.js/);
  results.push({ step: 'start error', detail: seen.detail });

  // « Réparer » after a start error (not a host refusal) empties the LUMEN asset caches
  // only; the session and the progression stay.
  await evaluate(`(async()=>{await (await caches.open('lumen-assets-v0')).put('/stale',new Response('old'));await (await caches.open('other-cache')).put('/kept',new Response('kept'));sessionStorage.setItem('beforeRepair','1')})()`, true);
  mode = 'ok';
  await evaluate(`document.getElementById('accountSwitchHoldRepair').click()`);
  await until(`!sessionStorage.getItem('beforeRepair')||performance.getEntriesByType('navigation')[0].type==='reload'&&!!window.lumenDiagnostics`, 'reload after repair');
  await until('!!window.lumenDiagnostics', 'shell started after repair');
  const repaired = JSON.parse(await evaluate(`(async()=>JSON.stringify({caches:await caches.keys(),stale:!!(await caches.match('/stale')),session:!!localStorage.getItem(${JSON.stringify(SESSION)}),owner:localStorage.getItem('lumenCloudOwnerId'),progress:localStorage.getItem('lumenProgressV1')}))()`, true));
  // The restarted shell registers its worker, which may already have opened the
  // current cache again: what was stored before the repair is what must be gone.
  assert.equal(repaired.caches.includes('lumen-assets-v0'), false, JSON.stringify(repaired.caches));
  assert.equal(repaired.stale, false, 'No entry stored before the repair survives it');
  assert.equal(repaired.caches.includes('other-cache'), true, 'Only LUMEN asset caches are removed');
  assert.equal(repaired.session, true);
  assert.equal(repaired.owner, 'synthetic-owner');
  assert.equal(JSON.parse(repaired.progress).solved[0], 1);
  results.push({ step: 'repair', caches: repaired.caches });

  // 3. A guest (no session, no hold painted) is told too, in Spanish.
  mode = 'ok';
  await send('Page.navigate', { url: origin + '/seed' });
  await wait(300);
  await evaluate(`localStorage.clear();sessionStorage.clear();localStorage.setItem('lumen.locale','es')`);
  mode = 'throws';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')`, 'failure card for a guest');
  seen = await card();
  assert.equal(seen.title, 'LUMEN no ha podido iniciarse');
  assert.equal(seen.retryLabel, 'Reintentar');
  assert.equal(seen.reportLabel, 'Informar del problema');
  results.push({ step: 'guest', title: seen.title });

  // 4. The entry module never answers: after the wait, the card says the start is slow.
  await seed();
  await evaluate(`sessionStorage.setItem('lumenBootWatchMs','1500')`);
  mode = 'slow';
  await send('Page.navigate', { url: origin + '/' });
  await until(`(${CARD}).includes('"repair":true')`, 'slow start card');
  seen = await card();
  assert.equal(seen.title, 'Le démarrage est plus long que prévu');
  assert.equal(seen.retry, true);
  assert.equal(seen.report, true, 'A slow start can be reported too');
  results.push({ step: 'slow start', title: seen.title });

  // 5. A normal start never shows the card: guest, then a returning player.
  mode = 'ok';
  await send('Page.navigate', { url: origin + '/seed' });
  await wait(300);
  await evaluate(`localStorage.clear();sessionStorage.clear();localStorage.setItem('lumen.locale','fr')`);
  await send('Page.navigate', { url: origin + '/' });
  await until('!!window.lumenDiagnostics', 'guest shell started');
  await wait(2500);
  seen = await card();
  assert.equal(seen.repair, false, JSON.stringify(seen));
  assert.equal(seen.hold, false, 'A guest start shows no hold: ' + JSON.stringify(seen));
  assert.equal(seen.report, false, 'A normal start offers no start report');
  await seed();
  await send('Page.navigate', { url: origin + '/' });
  await until('!!window.lumenDiagnostics', 'returning player shell started');
  await wait(2500);
  seen = await card();
  assert.equal(seen.repair, false, JSON.stringify(seen));
  assert.equal(seen.detail, '');
  assert.notEqual(seen.title, 'LUMEN n’a pas pu démarrer');
  results.push({ step: 'normal starts' });

  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  // Last: a complete load installs the offline copy, which would hide the refusals above.
  mode = 'ok';
  await send('Page.navigate', { url: origin + '/seed' });
  await wait(300);
  await evaluate("localStorage.clear();sessionStorage.clear();localStorage.setItem('lumenIntroPresentedV1','1')");
  await send('Page.navigate', { url: origin + '/' });
  await until("!!window.lumenDiagnostics&&!document.documentElement.dataset.v2Boot", 'arrival of a guest');
  assert.equal(await evaluate("document.getElementById('accountSwitchHold').getClientRects().length"), 0, 'the sky leaves with the arrival');
  console.log(JSON.stringify(results));
} finally {
  await closeBrowser(send);
  appServer.closeAllConnections?.();
  appServer.close();
}
