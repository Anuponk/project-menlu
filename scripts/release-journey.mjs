// #1457: plays the served version like a mobile visitor, after each publication.
// Usage: node scripts/release-journey.mjs [report.json]
//   LUMEN_JOURNEY_URL      site to play (default: production)
//   LUMEN_JOURNEY_SHA      commit expected online (optional)
//   LUMEN_JOURNEY_PAUSED   1: with every module paused (#1458), local copies only
//   LUMEN_JOURNEY_SERVICE  1: also reads one public, player-free value of the game service
// Production stays read-only. The page may only GET files of the site itself: the game
// service, analytics and every other host are refused inside the browser, before any
// request leaves it, so no profile, statistic, ranking or purchase can exist. The quest is
// played and saved in a throwaway browser profile, erased at the end.
// Exit 0: played, or the site refuses this runner (warning). Exit 1: the version is broken.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SITE = new URL(process.env.LUMEN_JOURNEY_URL || 'https://lumen.nopuna.fr/');
const EXPECTED = (process.env.LUMEN_JOURNEY_SHA || '').trim();
const STEP_MS = Number(process.env.LUMEN_JOURNEY_STEP_MS || 25000);
export const STEPS = ['version', 'demarrage', 'catalogue', 'quete', 'placement', 'victoire', 'sauvegarde', 'rechargement', 'classement'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Only reads of the played site leave the browser.
export function allowed(method, url, origin) {
  if (/^(data|blob|about):/.test(url)) return true;
  try {
    return ['GET', 'HEAD'].includes(method) && new URL(url).origin === origin;
  } catch {
    return false;
  }
}

// The hosting filter sometimes refuses GitHub runners. That says nothing about the version.
export function refusedByHost(status, type) {
  return [403, 429, 503].includes(status) && /text\/html/.test(type || '');
}

class Unreadable extends Error {}

async function servedSha() {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(3000);
    let response;
    try {
      response = await fetch(new URL('build-info.json', SITE), {
        headers: { 'User-Agent': 'lumen-release', 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      last = new Unreadable('site injoignable depuis ce poste (' + (error.cause?.code || error.name) + ')');
      continue;
    }
    if (refusedByHost(response.status, response.headers.get('content-type'))) {
      last = new Unreadable('filtre de l’hébergeur, HTTP ' + response.status);
      continue;
    }
    if (!response.ok) throw Error('build-info.json répond HTTP ' + response.status);
    const sha = (await response.json()).sha;
    if (!/^[a-f0-9]{40}$/.test(sha || '')) throw Error('build-info.json sans SHA valide');
    return sha;
  }
  throw last;
}

async function openBrowser() {
  const executable = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(
    (file) => file && fs.existsSync(file),
  );
  if (!executable) throw new Unreadable('Chrome absent de ce poste');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-journey-'));
  const child = spawn(
    executable,
    ['--headless=new', '--no-sandbox', '--no-first-run', '--lang=fr-FR', '--accept-lang=fr-FR', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { stdio: 'ignore' },
  );
  const close = async () => {
    const ended = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGKILL');
    await Promise.race([ended, sleep(3000)]);
    // Chrome's last helpers may still write: a leftover profile never blames the version.
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      /* The runner discards its temporary folder. */
    }
  };
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let n = 0; n < 100 && !fs.existsSync(portFile); n++) await sleep(150);
    if (!fs.existsSync(portFile)) throw new Unreadable('Chrome ne démarre pas sur ce poste');
    await sleep(200);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const target = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find((entry) => entry.type === 'page');
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));
    return { socket, close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function play(report, step) {
  const { socket, close } = await openBrowser();
  const pending = new Map();
  let id = 0;
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id;
      const timer = setTimeout(() => (pending.delete(key), reject(Error('navigateur muet : ' + method))), 15000);
      pending.set(key, (message) => (clearTimeout(timer), message.error ? reject(Error(message.error.message)) : resolve(message.result)));
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  socket.onmessage = ({ data }) => {
    const { id: key, method, params, result, error } = JSON.parse(data);
    if (key) {
      pending.get(key)?.({ result, error });
      pending.delete(key);
    } else if (method === 'Fetch.requestPaused') {
      const ok = allowed(params.request.method, params.request.url, SITE.origin);
      if (!ok) report.refused++;
      send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: params.requestId, ...(ok ? {} : { errorReason: 'BlockedByClient' }) }).catch(() => {});
    } else if (method === 'Runtime.exceptionThrown') {
      const detail = params.exceptionDetails;
      report.pageErrors.push(String(detail.exception?.description || detail.text).split('\n')[0].slice(0, 200));
    } else if (method === 'Network.responseReceived' && params.response.status >= 400 && report.httpErrors.length < 10) {
      report.httpErrors.push(params.response.status + ' ' + new URL(params.response.url).pathname);
    }
    // The filter also refuses a page in the middle of the game: hundreds of files in a few
    // seconds from one machine look like a robot (29/12/2026, HTTP 429 at the reload).
    if (method === 'Network.responseReceived' && refusedByHost(params.response.status, params.response.mimeType)) report.hostRefusals++;
  };
  const evaluate = async (expression) => {
    const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (answer.exceptionDetails) throw Error(String(answer.exceptionDetails.exception?.description || answer.exceptionDetails.text).split('\n')[0]);
    return answer.result.value;
  };
  const until = async (expression, what) => {
    for (const end = Date.now() + STEP_MS; Date.now() < end; await sleep(150)) {
      try {
        if (await evaluate(expression)) return;
      } catch {
        /* The page is still being replaced. */
      }
    }
    throw Error(what);
  };
  const started = 'document.readyState==="complete"&&!!window.lumenDiagnostics&&document.querySelectorAll("#board .cell").length>0';
  try {
    for (const domain of ['Page', 'Runtime', 'Network']) await send(domain + '.enable');
    await send('Network.setBypassServiceWorker', { bypass: true });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    // A visitor who already knows the rules; the page knows it is automated (#1503).
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `Object.defineProperty(navigator,'webdriver',{configurable:true,get:()=>true});
        try{if(!localStorage.getItem('lumenProgressV1')){for(const [k,v] of [['lumenTutorialSeen','1'],['lumenTutorialCompletedV1','1'],['lumenIntroPresentedV1','1'],['lumenSound','off']])localStorage.setItem(k,v);
        ${process.env.LUMEN_JOURNEY_PAUSED === '1' ? `localStorage.setItem('lumenModulePausesV1',JSON.stringify({at:Date.now(),paused:['rankings','daily','notifications','purchases','social','animations']}));` : ''}
        localStorage.setItem('lumenProgressV1',JSON.stringify({solved:{0:1,1:1,2:1},historyBackup:{0:1,1:1,2:1},badges:{},stars:{},performances:{},noHint:{},xp:0,skyScore:0}))}}catch{}`,
    });

    await step('demarrage', async () => {
      await send('Page.navigate', { url: SITE.href });
      await until(started, 'la page répond mais le jeu ne démarre pas');
    });
    await step('catalogue', async () => {
      await until(`(()=>{const sky=document.getElementById('v2Sky');if(!sky||sky.closest('[hidden]'))document.querySelector('#v2Nav [data-v2-tab="sky"]')?.click();
        return document.querySelectorAll('#v2Sky [data-constellation-id]').length>0})()`, 'aucune constellation affichée dans Mon ciel');
    });
    await step('quete', async () => {
      // The game opens Mon ciel once by itself after starting (#1115): leave it only then.
      await until('window.lumenDiagnostics.uxArrived?.()!==false', 'l’arrivée dans Mon ciel ne se termine pas');
      await evaluate(`document.querySelector('#v2Nav [data-v2-tab="play"]')?.click()`);
      await evaluate(`lumenDiagnostics.setupQuest(3);for(const id of ['returnToast','manualCrossTip','autonomyOverlay'])document.getElementById(id)?.setAttribute('hidden','')`);
      await until('(()=>{const s=lumenDiagnostics.snapshot();return s.n>0&&document.querySelectorAll("#board .cell").length===s.n*s.n})()', 'la grille est incomplète');
      await evaluate(`(()=>{const mask=document.getElementById('attemptMask');if(mask&&!mask.hidden)mask.click()})()`);
    });
    await step('placement', async () => {
      const { n, solution } = await evaluate('(()=>{const s=lumenDiagnostics.snapshot();return {n:s.n,solution:s.puz.sol}})()');
      for (let row = 0; row < n; row++) {
        const cell = row * n + solution[row];
        const read = () => evaluate(`lumenDiagnostics.snapshot().state[${row}][${solution[row]}]`);
        for (let tap = 0; tap < 4 && (await read()) !== 2; tap++) {
          const point = await evaluate(`(()=>{const e=document.querySelectorAll('#board .cell')[${cell}],r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,top=document.elementFromPoint(x,y);return {x,y,reach:!!top&&(e===top||e.contains(top)||!!top.closest('#board'))}})()`);
          if (!point.reach) throw Error('la case ' + (row + 1) + ' est recouverte, elle ne peut pas être touchée');
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y }] });
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await sleep(350);
        }
        if ((await read()) !== 2) throw Error('un appui ne pose pas l’étoile de la ligne ' + (row + 1));
      }
    });
    await step('victoire', () =>
      until('(()=>{const o=document.getElementById("skyReveal");return (!!o&&!o.hidden)||document.getElementById("successOverlay")?.classList.contains("show")})()', 'la grille est juste mais la victoire ne s’affiche pas'),
    );
    const saved = `!!JSON.parse(localStorage.getItem('lumenProgressV1')||'{}').solved?.[3]`;
    await step('sauvegarde', () => until(saved, 'la victoire n’est pas enregistrée sur l’appareil'));
    await step('rechargement', async () => {
      await evaluate('window.lumenJourneyOld=true');
      // Like a player: the browser keeps its cache and asks again only what it must.
      await send('Page.reload');
      await until('!window.lumenJourneyOld&&' + started, 'le jeu ne redémarre pas après rechargement');
      if (!(await evaluate(saved))) throw Error('la victoire a disparu après rechargement');
    });
  } finally {
    socket.close();
    await close();
  }
}

// One anonymous read of a boolean: are guest rankings open? No player, no write.
async function readRanking() {
  const source = await (await fetch(new URL('src/persistence/config.js', SITE), { signal: AbortSignal.timeout(15000) })).text();
  const url = /LUMEN_SUPABASE_URL\s*=\s*["'](https:\/\/[^"']+)/.exec(source)?.[1];
  const key = /LUMEN_SUPABASE_KEY\s*=\s*["']([^"']+)/.exec(source)?.[1];
  if (!url || !key) throw Error('adresse du service absente de la version servie');
  const response = await fetch(url + '/rest/v1/rpc/lumen_guest_rankings_open', {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || typeof (await response.json()) !== 'boolean') throw Error('lecture publique du classement : HTTP ' + response.status);
}

export async function journey() {
  const report = { site: SITE.origin, sha: null, expected: EXPECTED || null, result: 'played', failed: null, reason: null, steps: {}, refused: 0, hostRefusals: 0, pageErrors: [], httpErrors: [], at: new Date().toISOString() };
  const step = async (name, run) => {
    const begin = Date.now();
    report.failed = name;
    report.hostRefusals = 0;
    await run();
    report.steps[name] = Date.now() - begin;
    report.failed = null;
  };
  try {
    await step('version', async () => {
      report.sha = await servedSha();
      if (EXPECTED && report.sha !== EXPECTED) throw Error('version servie ' + report.sha.slice(0, 7) + ', attendue ' + EXPECTED.slice(0, 7));
    });
    await play(report, step);
    if (process.env.LUMEN_JOURNEY_SERVICE === '1') await step('classement', readRanking);
    else report.steps.classement = 'non testé';
  } catch (error) {
    report.result = error instanceof Unreadable || report.hostRefusals ? 'unreadable' : 'broken';
    report.reason = error.message + (report.hostRefusals ? ` ; ${report.hostRefusals} fichier(s) refusé(s) par le filtre de l’hébergeur` : '');
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const report = await journey();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  const sha = report.sha ? report.sha.slice(0, 7) : 'inconnue';
  if (report.result === 'broken') console.log(`::error title=Parcours joueur cassé::Version ${sha}, étape « ${report.failed} » : ${report.reason}`);
  if (report.result === 'unreadable') console.log(`::warning title=Parcours joueur non vérifié::${report.reason}. La version n’est ni validée ni mise en cause.`);
  process.exitCode = report.result === 'broken' ? 1 : 0;
}
