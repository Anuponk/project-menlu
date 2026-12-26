// #1507: the three static pages of the smart link (one social preview per language).
//   node scripts/smart-link-pages.mjs            write go/
//   node scripts/smart-link-pages.mjs --check    CI: go/ is up to date
// Without JavaScript, and for preview robots, both choices are there, Google Play first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://lumen.nopuna.fr';
const STORE = 'https://play.google.com/store/apps/details?id=com.nopuna.lumen';
const PAGES = {
  fr: {
    file: 'go/index.html', image: 'og.jpg', download: 'Téléchargez LUMEN gratuitement', phone: 'Pour les téléphones et tablettes Android', og: 'fr_FR', about: '/decouvrir.html',
    title: 'Lumen · Rallume les constellations',
    description: 'Un jeu de logique gratuit et sans publicité. Sur Android avec Google Play, sur iPhone et ordinateur dans le navigateur.',
    lead: 'Un jeu de logique gratuit, sans publicité.',
    store: 'Android : télécharger Lumen sur Google Play', open: 'Lumen est déjà installé ? Ouvrir l’application',
    web: 'iPhone et ordinateur : jouer sur le web', resume: 'Reprendre ma partie dans ce navigateur', more: 'Découvrir le jeu',
  },
  en: {
    file: 'go/en/index.html', image: 'og-en.jpg', download: 'Download LUMEN for free', phone: 'For Android phones and tablets', og: 'en_US', about: '/discover.html',
    title: 'Lumen · Relight the constellations',
    description: 'A free logic game with no ads. On Android with Google Play, on iPhone and computer in the browser.',
    lead: 'A free logic game, with no ads.',
    store: 'Android: get Lumen on Google Play', open: 'Lumen already installed? Open the app',
    web: 'iPhone and computer: play on the web', resume: 'Resume my game in this browser', more: 'About the game',
  },
  es: {
    file: 'go/es/index.html', image: 'og-es.jpg', download: 'Descarga LUMEN gratis', phone: 'Para teléfonos y tabletas Android', og: 'es_ES', about: '/descubrir.html',
    title: 'Lumen · Enciende las constelaciones',
    description: 'Un juego de lógica gratis y sin publicidad. En Android con Google Play, en iPhone y ordenador en el navegador.',
    lead: 'Un juego de lógica gratis, sin publicidad.',
    store: 'Android: descargar Lumen en Google Play', open: '¿Ya tienes Lumen instalado? Abrir la aplicación',
    web: 'iPhone y ordenador: jugar en la web', resume: 'Continuar mi partida en este navegador', more: 'Descubrir el juego',
  },
};
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// No canonical nor og:url: a social network would open that address and lose the campaign or
// the challenge carried by the shared link.
export function smartLinkPage(locale) {
  const raw = PAGES[locale];
  const p = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, escape(v)]));
  const url = SITE + '/' + raw.file.replace('index.html', '');
  const image = SITE + '/src/landing/' + raw.image;
  return `<!doctype html>
<html lang="${locale}">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${p.title}</title>
 <meta name="description" content="${p.description}">
 <meta name="robots" content="noindex">
 <meta property="og:type" content="website">
 <meta property="og:site_name" content="Lumen">
 <meta property="og:locale" content="${raw.og}">
 <meta property="og:title" content="${p.title}">
 <meta property="og:description" content="${p.description}">
 <meta property="og:image" content="${image}">
 <meta property="og:image:width" content="1200">
 <meta property="og:image:height" content="630">
 <meta name="twitter:card" content="summary_large_image">
 <meta name="theme-color" content="#07111d">
 <link rel="icon" href="/icon.svg" type="image/svg+xml">
 <link rel="stylesheet" href="/src/landing/landing.css">
 <link rel="stylesheet" href="/src/landing/play-callout.css">
 <script type="module" src="/src/acquisition/smart-link.js"></script>
</head>
<body>
 <main id="smart-link" class="daily-landing-card smart-link" data-locale="${locale}">
  <p class="brand">✦ LUMEN</p>
  <h1>${p.title.split(' · ')[1]}</h1>
  <p class="lead">${p.lead}</p>
  <div class="play-callout">
   <p class="play-callout-title">${p.download}</p>
   <div class="play-callout-row"><span class="play-arrow play-arrow-start" aria-hidden="true"></span><a class="google-play-badge" data-smart="store" href="${STORE}"><img src="/src/landing/google-play-${locale}.png" alt="${p.store}" width="194" height="75"></a><span class="play-arrow play-arrow-end" aria-hidden="true"></span></div>
   <p class="cta-note" data-smart="store-note">${p.phone}</p>
  </div>
  <p data-smart="open-line" hidden><a data-smart="open" href="${STORE}">${p.open}</a></p>
  <p data-smart="web-line"><a data-smart="web" href="/">${p.web}</a></p>
  <p data-smart="resume-line" hidden><a data-smart="resume" href="/">${p.resume}</a></p>
  <p class="cta-note"><a href="${raw.about}">${p.more}</a></p>
 </main>
</body>
</html>
`;
}

for (const [locale, page] of Object.entries(PAGES)) {
  const target = path.join(root, page.file),
    text = smartLinkPage(locale);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) throw Error('Stale ' + page.file);
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
}
console.log('smart-link-pages: go/ checked/generated');
