#!/usr/bin/env node
// #1526: the playable logic pages in English and Spanish, next to jeu-de-logique/index.html.
//   node scripts/logic-pages.mjs           write the pages, the language links and the sitemap lines
//   node scripts/logic-pages.mjs --check   fail when a written file no longer matches
// A page is offered to search engines only when its text has been read by a person: add its
// language to REVIEWED, run the script, commit. Until then it is playable but « noindex »,
// absent from the sitemap and from the language links of the French page.
import fs from 'node:fs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

export const REVIEWED = Object.freeze([]);
export const SITE = 'https://lumen.nopuna.fr/';
export const FRENCH = 'jeu-de-logique/';
const store = 'https://play.google.com/store/apps/details?id=com.nopuna.lumen';
const quest = canonicalQuestList()[0];

export const PAGES = Object.freeze({
  en: {
    file: 'logic-puzzle.html', locale: 'en_US', image: 'og-en.jpg', badge: 'google-play-en.png',
    title: 'Star placement logic puzzle, free online | Lumen',
    description: 'Solve a star placement logic puzzle in your browser: one Guardian per row, column and color, never touching. No ads, no sign-up to start.',
    alt: 'A Lumen logic grid and a constellation',
    genre: ['Logic puzzle', 'Deduction puzzle', 'Star Battle'],
    eyebrow: 'LUMEN · STAR PLACEMENT PUZZLE', h1: 'A logic puzzle you solve without guessing',
    lead: 'Five colors, five Guardians. Each row, each column and each color takes exactly one, and two Guardians never touch, not even at a corner.',
    next: 'Continue with Lumen', download: 'Download LUMEN for free', badgeAlt: 'Get Lumen on Google Play', playStore: 'Get it on Google Play', play: 'Play on the web', alsoAndroid: 'Also on Android, from Google Play',
    tryIt: 'The grid on this page is the real first quest. Nothing to install, nothing to fill in.',
    boardTitle: 'Your first grid', placed: 'Guardians placed', gridAlt: 'The first grid: five colored territories', noscript: 'Turn on JavaScript to play this grid.',
    controls: 'Tap once to rule a cell out, tap again to place a Guardian. On a touch screen, a long press places one directly. With a keyboard: arrows to move, Enter to change the cell.',
    undo: 'Undo', hint: 'Hint', reset: 'Start over',
    aboutEyebrow: 'WHAT COMES NEXT', aboutTitle: 'Every solved grid lights a star',
    about: 'Grids grow from 5 to 8 cells a side. Each one you solve lights a star of a real constellation, until the whole figure appears.',
    offer: ['The first adventure is free: 100 puzzles, no ads.', 'The game also runs offline once it is loaded.'],
    howEyebrow: 'HOW TO SOLVE IT', howTitle: 'Three moves that open most grids',
    how: ['Look for the smallest color. If it has a single cell, its Guardian is there.',
      'Rule out what that Guardian forbids: its row, its column, the cells touching it by a corner and the rest of its color.',
      'Look again. One color, one row or one column now has a single cell left. Repeat.'],
    rules: ['/how-to-play.html', 'See the illustrated rules and a worked example'],
    faqTitle: 'Good to know',
    faq: [['Is it the same as Star Battle or Queens?', 'The placement rule is the same family: one piece per row, column and region, with no contact. Lumen adds a campaign, daily challenges and a sky to light up. It is an independent game, not affiliated with LinkedIn or any other puzzle publisher.'],
      ['Do I ever have to guess?', 'No. Every campaign grid has one solution, and hints explain a deduction instead of filling the grid for you.'],
      ['Do I need an account?', 'Not to start: you can play the campaign as a guest. An account keeps your progress on several devices and opens the daily challenge.']],
    footer: 'Lumen · An independent logic game', discover: ['/discover.html', 'About Lumen'],
  },
  es: {
    file: 'juego-de-logica.html', locale: 'es_ES', image: 'og-es.jpg', badge: 'google-play-es.png',
    title: 'Juego de lógica gratis y sin anuncios | Lumen',
    description: 'Resuelve un juego de lógica en tu navegador: un Guardián por fila, columna y color, sin que se toquen. Sin anuncios y sin registro para empezar.',
    alt: 'Una cuadrícula de lógica de Lumen y una constelación',
    genre: ['Juego de lógica', 'Puzle de deducción', 'Star Battle'],
    eyebrow: 'LUMEN · PUZLE DE COLOCACIÓN', h1: 'Un juego de lógica que se resuelve sin adivinar',
    lead: 'Cinco colores y cinco Guardianes. En cada fila, cada columna y cada color va exactamente uno, y dos Guardianes nunca se tocan, ni por una esquina.',
    next: 'Seguir con Lumen', download: 'Descarga LUMEN gratis', badgeAlt: 'Descargar Lumen en Google Play', playStore: 'Descargar en Google Play', play: 'Jugar en la web', alsoAndroid: 'También en Android, en Google Play',
    tryIt: 'La cuadrícula de esta página es la primera misión real. No hay nada que instalar ni que rellenar.',
    boardTitle: 'Tu primera cuadrícula', placed: 'Guardianes colocados', gridAlt: 'La primera cuadrícula: cinco territorios de colores', noscript: 'Activa JavaScript para jugar esta cuadrícula.',
    controls: 'Toca una vez para descartar una casilla y otra para colocar un Guardián. En pantalla táctil, una pulsación larga lo coloca directamente. Con teclado: flechas para moverte e Intro para cambiar la casilla.',
    undo: 'Deshacer', hint: 'Pista', reset: 'Empezar de nuevo',
    aboutEyebrow: 'LO QUE VIENE DESPUÉS', aboutTitle: 'Cada cuadrícula resuelta enciende una estrella',
    about: 'Las cuadrículas crecen de 5 a 8 casillas de lado. Cada una enciende una estrella de una constelación real, hasta completar la figura.',
    offer: ['La primera aventura es gratis: 100 puzles, sin anuncios.', 'Una vez cargado, el juego también funciona sin conexión.'],
    howEyebrow: 'CÓMO RESOLVERLA', howTitle: 'Tres pasos que abren casi todas las cuadrículas',
    how: ['Busca el color más pequeño. Si tiene una sola casilla, ahí va su Guardián.',
      'Descarta lo que ese Guardián impide: su fila, su columna, las casillas que lo tocan por una esquina y el resto de su color.',
      'Vuelve a mirar. A un color, una fila o una columna le queda una sola casilla. Repite.'],
    rules: ['/como-jugar.html', 'Ver las reglas ilustradas y un ejemplo resuelto'],
    faqTitle: 'Conviene saber',
    faq: [['¿Es lo mismo que Star Battle o Queens?', 'La regla de colocación es de la misma familia: una pieza por fila, columna y región, sin contacto. Lumen añade una campaña, desafíos diarios y un cielo que encender. Es un juego independiente, sin relación con LinkedIn ni con otros editores de puzles.'],
      ['¿Hay que adivinar alguna vez?', 'No. Cada cuadrícula de la campaña tiene una única solución, y las pistas explican una deducción en vez de rellenarla por ti.'],
      ['¿Necesito una cuenta?', 'Para empezar, no: puedes jugar la campaña como invitado. Una cuenta guarda tu progreso en varios dispositivos y abre el desafío del día.']],
    footer: 'Lumen · Juego de lógica independiente', discover: ['/descubrir.html', 'Descubrir Lumen'],
  },
});

const attr = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
// Reciprocal links between the reviewed languages; French is always one of them.
export function alternates(reviewed = REVIEWED) {
  if (!reviewed.length) return '';
  const urls = [['fr', FRENCH], ...reviewed.map(l => [l, PAGES[l].file]), ['x-default', FRENCH]];
  return urls.map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${p}">`).join('\n') + '\n';
}
export function render(lang, reviewed = REVIEWED) {
  const p = PAGES[lang], url = SITE + p.file, image = `${SITE}src/landing/${p.image}`, indexed = reviewed.includes(lang);
  const ld = { '@context': 'https://schema.org', '@type': 'VideoGame', name: 'Lumen – Star Puzzle', url: SITE, image, description: p.description, genre: p.genre, gamePlatform: ['Web browser', 'Android'], inLanguage: lang, publisher: { '@type': 'Organization', name: 'Nopuna', url: 'https://nopuna.fr/' }, sameAs: [store] };
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${attr(p.description)}">
${indexed ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${url}">
${indexed ? alternates(reviewed) : ''}<meta property="og:url" content="${url}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#222940">
<meta property="og:type" content="website">
<meta property="og:locale" content="${p.locale}">
<meta property="og:site_name" content="Lumen">
<meta property="og:title" content="${attr(p.title)}">
<meta property="og:description" content="${attr(p.description)}">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="${attr(p.alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(p.title)}">
<meta name="twitter:description" content="${attr(p.description)}">
<meta name="twitter:image" content="${image}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<link rel="stylesheet" href="/src/landing/jeu-de-logique.css">
<link rel="stylesheet" href="/src/landing/play-callout.css">
<script type="module" src="/src/landing/jeu-de-logique.js"></script>
<script type="module" src="/src/landing/acquisition.js" data-acquisition="logic_page" data-play="${attr(p.playStore)}"></script>
</head>
<body>
<header class="wrap bar"><span class="brand"><img src="/icon.svg" width="32" height="32" alt="">Lumen</span></header>
<main class="wrap">
<section class="hero" aria-labelledby="title">
<div class="intro">
<p class="eyebrow">${p.eyebrow}</p>
<h1 id="title">${p.h1}</h1>
<p class="lead">${p.lead}</p>
<div class="hero-actions" aria-label="${p.next}">
<div class="play-callout" data-lumen-platform="android" hidden><p class="play-callout-title">${p.download}</p><div class="play-callout-row"><span class="play-arrow play-arrow-start" aria-hidden="true"></span><a class="google-play-badge" href="${store}"><img src="/src/landing/${p.badge}" alt="${p.badgeAlt}" width="194" height="75"></a><span class="play-arrow play-arrow-end" aria-hidden="true"></span></div></div>
<a class="primary" data-lumen-platform="web" hidden href="/#lumen-app-language=${lang}">${p.play}</a>
</div>
<p class="small desktop-store" data-lumen-desktop hidden><a href="${store}">${p.alsoAndroid}</a></p>
<p class="small">${p.tryIt}</p>
</div>
<section class="game real-quest" aria-labelledby="first-quest">
<div class="game-head"><h2 id="first-quest">${p.boardTitle}</h2><span class="count" id="quest-count" aria-label="${p.placed}">0 / ${quest.n ?? quest.reg.length}</span></div>
<div class="quest-board" id="quest-board" role="group" aria-labelledby="first-quest" aria-describedby="quest-controls" data-quest-id="${quest.id}" data-regions="${JSON.stringify(quest.reg)}">
<img src="/src/landing/how-to-play-grid.svg" alt="${p.gridAlt}" width="248" height="248">
</div>
<noscript><p>${p.noscript}</p></noscript>
<p id="quest-controls" class="small">${p.controls}</p>
<div class="quest-actions" id="quest-actions" hidden>
<button type="button" id="quest-undo" disabled>${p.undo}</button>
<button type="button" id="quest-hint">${p.hint}</button>
<button type="button" id="quest-reset">${p.reset}</button>
</div>
<p class="quest-status" id="quest-status" role="status"></p>
</section>
</section>
<section class="how" aria-labelledby="how-title">
<p class="eyebrow">${p.howEyebrow}</p>
<h2 id="how-title">${p.howTitle}</h2>
<ol>${p.how.map(x => `<li>${x}</li>`).join('')}</ol>
<p><a href="${p.rules[0]}">${p.rules[1]}</a></p>
</section>
<section class="about" aria-labelledby="next">
<div><p class="eyebrow">${p.aboutEyebrow}</p><h2 id="next">${p.aboutTitle}</h2><p>${p.about}</p></div>
<div class="download"><p class="small"><strong>${p.offer[0]}</strong> ${p.offer[1]}</p></div>
</section>
<section class="faq" aria-labelledby="faq-title">
<h2 id="faq-title">${p.faqTitle}</h2>
${p.faq.map(([q, a], i) => `<details${i ? '' : ' open'}><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
</section>
</main>
<footer class="wrap foot"><span>${p.footer}</span> <a href="${p.discover[0]}">${p.discover[1]}</a></footer>
</body></html>
`;
}
// The French page and the sitemap follow the reviewed languages, and nothing else in them moves.
export function frenchPage(html, reviewed = REVIEWED) {
  return html.replace(/<link rel="alternate" hreflang="[^>]*>\n/g, '').replace(/(<link rel="canonical"[^>]*>\n)/, (m) => m + alternates(reviewed));
}
export function sitemapWith(xml, reviewed = REVIEWED) {
  const own = Object.values(PAGES).map(p => ` <url><loc>${SITE}${p.file}</loc></url>\n`);
  for (const line of own) xml = xml.replace(line, '');
  const french = ` <url><loc>${SITE}${FRENCH}</loc></url>\n`;
  return xml.replace(french, french + reviewed.map(l => ` <url><loc>${SITE}${PAGES[l].file}</loc></url>\n`).join(''));
}
export function outputs() {
  const read = f => fs.readFileSync(f, 'utf8');
  return { ...Object.fromEntries(Object.keys(PAGES).map(l => [PAGES[l].file, render(l)])),
    [FRENCH + 'index.html']: frenchPage(read(FRENCH + 'index.html')), 'sitemap.xml': sitemapWith(read('sitemap.xml')) };
}
if (process.argv[1]?.endsWith('logic-pages.mjs')) {
  const stale = Object.entries(outputs()).filter(([f, text]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text);
  if (process.argv.includes('--check')) { if (stale.length) { console.error('À régénérer : ' + stale.map(s => s[0]).join(', ')); process.exitCode = 1; } }
  else for (const [f, text] of stale) { fs.writeFileSync(f, text); console.log('écrit ' + f); }
}
