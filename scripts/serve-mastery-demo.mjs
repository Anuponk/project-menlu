// #1315 · #1316 · #1318 · #1319 — local demo of Mon ciel V2 on fictitious data.
//
//   node scripts/serve-mastery-demo.mjs [port] [--lan --cert <cert.pem> --key <key.pem>]
//
// Serves this working tree with a signed-in fictitious player and a fake backend living
// in the page (`scripts/fixtures/mastery-states.mjs`). It never talks to Supabase: the
// vendor client and the project configuration are replaced by stubs, the service worker
// is not served, and the Content-Security-Policy only allows this origin.
//
//   /demo                 the index of the states
//   /?demo=quests         3/10 solved, 1/10 mastered
//   /?demo=done           10/10 solved, 3/10 mastered
//   /?demo=constellation  constellation mastered
//   /?demo=adventure      adventure mastered
//   /?demo=chapter        chapter mastered
//   /?demo=nav            chapters and adventures: chapter II started, locked cards
//   &rank=none            a player without any rank (« Voir le classement »)
//
// `--lan` also listens in HTTPS on every interface for a phone on the same network
// (the app needs a secure context); it requires a certificate and its key.
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { createReadStream, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { MASTERY_STATES, masteryFixture } from './fixtures/mastery-states.mjs';

const root = new URL('../', import.meta.url);
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const port = Number(args.find((arg) => /^\d+$/.test(arg)) || 10915);
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};
const headers = (type) => ({
  'Content-Type': type,
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  // No request can leave this server: nothing reaches the production project.
  'Content-Security-Policy': "connect-src 'self'; form-action 'self'",
});
// Never the real client nor the real project: the page only knows the fake backend.
const STUBS = {
  '/src/vendor/supabase-2.118.0.js': '/* demo: the fake backend is installed by the page */',
  '/src/persistence/config.js':
    'export const LUMEN_SUPABASE_URL="https://demo.invalid";export const LUMEN_SUPABASE_KEY="demo";',
  '/build-info.json': JSON.stringify({ sha: 'demo', demo: true }),
};
const LABELS = {
  quests: '01 · Quêtes en cours — 3/10 résolues, 1/10 maîtrisée',
  done: 'Constellation terminée, pas encore maîtrisée — 10/10 résolues, 3/10 maîtrisées',
  constellation: '02 · Constellation maîtrisée',
  adventure: '03 · Aventure maîtrisée',
  chapter: '04 · Chapitre maîtrisé',
  nav: 'Navigation · chapitre I terminé, chapitre II commencé, aventures verrouillées et sans rang',
};
const index = () => `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lumen · démo Mon ciel</title><style>body{margin:0;padding:20px;background:#0b1626;color:#e8f6ff;font:16px/1.45 system-ui,sans-serif}
a{display:block;margin:10px 0;padding:14px 16px;border:1px solid #2f4a78;border-radius:12px;color:#e8f6ff;text-decoration:none;background:#10203a}
small{display:block;color:#9fc4d8}h1{font-size:20px}p{color:#9fc4d8}</style>
<h1>Lumen · démo locale Mon ciel V2</h1><p>Données fictives, aucun accès à Supabase. Chaque lien repart d’une sauvegarde neuve.</p>
${MASTERY_STATES.map((state) => `<a href="/?demo=${state}&reset=1">${LABELS[state]}<small>/?demo=${state}</small></a>`).join('')}
<a href="/?demo=quests&rank=none&reset=1">Sans rang — « Voir le classement »<small>/?demo=quests&amp;rank=none</small></a></html>`;

async function page(url) {
  const requested = url.searchParams.get('demo');
  const state = MASTERY_STATES.includes(requested) ? requested : 'quests';
  const rank = url.searchParams.get('rank') === 'none' ? 'none' : 'ranked';
  // A new state, or `reset`, starts from a new save; otherwise the tab keeps its own.
  const reset = `(()=>{const q=new URLSearchParams(location.search),want=q.get('demo'),rank=q.get('rank')==='none'?'none':'ranked';
 if(q.has('reset')||(want&&sessionStorage.getItem('lumenDemoState')!==want)||(q.has('rank')&&sessionStorage.getItem('lumenDemoRank')!==rank)){sessionStorage.clear();localStorage.clear()}
 if(q.has('reset')){q.delete('reset');history.replaceState(null,'',location.pathname+(q.size?'?'+q:''))}
 if(navigator.serviceWorker){navigator.serviceWorker.getRegistrations().then(all=>all.forEach(one=>one.unregister())).catch(()=>{});try{delete Object.getPrototypeOf(navigator).serviceWorker}catch{}}})();`;
  const html = await readFile(new URL('./index.html', root), 'utf8');
  const script = '<script>' + (reset + masteryFixture(state, { rank })).replace(/<\/script/gi, '<\\/script') + '</script>';
  const at = html.indexOf('<script');
  if (at < 0) throw Error('index.html has no script');
  return html.slice(0, at) + script + html.slice(at);
}

async function handle(request, response) {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (!['GET', 'HEAD'].includes(request.method)) return void response.writeHead(405).end();
    if (url.pathname === '/demo') return void response.writeHead(200, headers(types.html)).end(index());
    if (url.pathname === '/' || url.pathname === '/index.html')
      return void response.writeHead(200, headers(types.html)).end(await page(url));
    if (Object.hasOwn(STUBS, url.pathname)) {
      const extension = url.pathname.split('.').at(-1);
      return void response.writeHead(200, headers(types[extension])).end(STUBS[url.pathname]);
    }
    const extension = url.pathname.split('.').at(-1);
    const file = new URL('.' + decodeURIComponent(url.pathname), root);
    if (
      url.pathname === '/sw.js' ||
      /(^|\/)\./.test(url.pathname) ||
      /^\/(node_modules|scripts|supabase|docs)\//.test(url.pathname) ||
      !types[extension] ||
      !file.href.startsWith(root.href) ||
      !(await stat(file)).isFile()
    )
      return void response.writeHead(404).end();
    response.writeHead(200, headers(types[extension]));
    if (request.method === 'HEAD') response.end();
    else
      createReadStream(file)
        .on('error', () => response.destroy())
        .pipe(response);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
}

createServer(handle).listen(port, '127.0.0.1', () => {
  console.log('Lumen · démo Mon ciel (données fictives) · http://127.0.0.1:' + port + '/demo');
});
if (args.includes('--lan')) {
  const cert = option('--cert'),
    key = option('--key');
  if (!cert || !key) throw Error('--lan needs --cert <cert.pem> and --key <key.pem>');
  const securePort = port + 1;
  createSecureServer({ cert: readFileSync(cert), key: readFileSync(key) }, handle).listen(securePort, '0.0.0.0', () => {
    const addresses = Object.values(networkInterfaces())
      .flat()
      .filter((address) => address?.family === 'IPv4' && !address.internal)
      .map((address) => 'https://' + address.address + ':' + securePort + '/demo');
    console.log('Téléphone, même réseau (certificat local à accepter) · ' + addresses.join(' · '));
  });
}
