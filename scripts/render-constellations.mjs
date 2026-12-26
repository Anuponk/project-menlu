import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CONSTELLATION_FACTS, localizedConstellationFact } from '../src/campaign/constellation-facts.js';
import { createTranslator, locales } from '../src/ui/i18n.js';

const editions={
 fr:{path:'/constellations/',file:'index.html',discovery:'decouvrir.html',guide:'apprendre-constellations.html',legal:'mentions-legales.html',privacy:'confidentialite.html',og:'fr_FR',image:'og.jpg'},
 en:{path:'/constellations/en.html',file:'en.html',discovery:'discover.html',guide:'learn-constellations.html',legal:'legal-notice.html',privacy:'privacy-policy.html',og:'en_US',image:'og-en.jpg'},
 es:{path:'/constellations/es.html',file:'es.html',discovery:'descubrir.html',guide:'aprender-constelaciones.html',legal:'aviso-legal.html',privacy:'politica-privacidad.html',og:'es_ES',image:'og-es.jpg'},
};
const site='https://lumen.nopuna.fr';

function html(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function sourceLink(source) {
  const url = new URL(source);
  if (url.protocol !== 'https:') throw new Error('An HTTPS source is required.');
  return html(url.href);
}

function renderCard(fact,total,locale,t) {
  const rank=t("fact.ordinal",{count:fact.areaRank},{type:"ordinal"});
  const surface=locale==="fr"?new Intl.NumberFormat("fr").format(fact.areaSqDeg)+"°²":t("fact.areaValue",{area:fact.areaSqDeg});
  return `    <article class="constellation-entry" id="${html(fact.id)}">
     <h3>${html(fact.name)}</h3>
     <dl class="constellation-story">
      <dt>${html(t("fact.origin"))}</dt>
      <dd>${html(fact.nameOrigin)}</dd>
      <dt>${html(t("fact.anecdote"))}</dt>
      <dd>${html(fact.funFact)}</dd>
     </dl>
     <dl class="constellation-metrics">
      <div><dt>${html(t("fact.area"))}</dt><dd>${html(surface)}</dd></div>
      <div><dt>${html(t("fact.directoryRank"))}</dt><dd>${html(t("fact.rankValue",{rank,total}))}</dd></div>
     </dl>
     <details class="constellation-sources">
      <summary>${html(t("fact.directorySources"))}<span class="constellation-visually-hidden">${html(t("fact.directorySourcesFor",{name:fact.name}))}</span></summary>
      <ul>${fact.sources.map((source, index) => `<li><a href="${sourceLink(source)}">${html(t("fact.directoryReference",{number:index+1}))} · ${html(new URL(source).hostname.replace(/^www\./, ''))}</a></li>`).join('')}</ul>
     </details>
    </article>`;
}

// #1507: the play button of an Android phone leads to Google Play.
const GOOGLE_PLAY_LABELS={fr:"Télécharger sur Google Play",en:"Get it on Google Play",es:"Descargar en Google Play"};
const GOOGLE_PLAY_TITLES={fr:"Téléchargez LUMEN gratuitement",en:"Download LUMEN for free",es:"Descarga LUMEN gratis"};
export function renderConstellations(locale="fr") {
  const {t}=createTranslator({locale});
  const edition=editions[locale],alternates=Object.entries(editions).filter(([code])=>code!==locale);
  const count=CONSTELLATION_FACTS.length;
  const title=html(t("fact.directoryTitle",{count}));
  const description=html(t("fact.directoryDescription",{count}));
  const order=new Intl.Collator(locale,{sensitivity:"base"});
  const entries=CONSTELLATION_FACTS.map(fact=>localizedConstellationFact(fact,t))
    .sort((a,b)=>order.compare(a.name,b.name)).map(fact=>renderCard(fact,count,locale,t)).join("\n");
  return `<!doctype html>
<!-- Généré depuis src/campaign/constellation-facts.js par node scripts/render-constellations.mjs. -->
<html lang="${locale}">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${title} — Lumen</title>
 <meta name="description" content="${description}">
 <link rel="canonical" href="${site+edition.path}">
 <link rel="alternate" hreflang="fr" href="${site+editions.fr.path}">
 <link rel="alternate" hreflang="en" href="${site+editions.en.path}">
 <link rel="alternate" hreflang="es" href="${site+editions.es.path}">
 <link rel="alternate" hreflang="x-default" href="${site+editions.fr.path}">
 <meta property="og:type" content="website">
 <meta property="og:locale" content="${edition.og}">
${alternates.map(([, alternate])=>` <meta property="og:locale:alternate" content="${alternate.og}">`).join("\n")}
 <meta property="og:site_name" content="Lumen">
 <meta property="og:title" content="${title}">
 <meta property="og:description" content="${description}">
 <meta property="og:url" content="${site+edition.path}">
 <meta property="og:image" content="https://lumen.nopuna.fr/src/landing/${edition.image}">
 <meta property="og:image:alt" content="${html(t("fact.directoryAlt"))}">
 <meta name="theme-color" content="#07111d">
 <link rel="icon" href="/icon.svg" type="image/svg+xml">
 <link rel="stylesheet" href="/src/landing/landing.css">
 <link rel="stylesheet" href="/src/landing/play-callout.css">
 <link rel="stylesheet" href="/src/landing/constellations.css">
 <script src="/src/landing/constellations.js" type="module"></script>
 <script type="module" src="/src/landing/acquisition.js" data-acquisition="learning_pages" data-play="${GOOGLE_PLAY_LABELS[locale]}" data-play-title="${GOOGLE_PLAY_TITLES[locale]}"></script>
</head>
<body>
 <header class="hero constellation-hero">
  <p class="brand"><a href="/${edition.discovery}">✦ LUMEN</a></p>
  <p>${alternates.map(([code, alternate])=>`<a href="${alternate.path}" hreflang="${code}" lang="${code}">${html(locales[code].nativeName)}</a>`).join(" · ")}</p>
  <h1>${title}</h1>
  <p class="lead">${html(t("fact.directoryLead",{count}))}</p>
  <p class="cta"><a class="play" href="/">${html(t("fact.directoryPlay"))}</a></p>
 </header>
 <main>
  <section aria-labelledby="constellation-list-title">
   <h2 id="constellation-list-title">${html(t("fact.directoryHeading"))}</h2>
   <p class="constellation-intro">${html(t("fact.directoryIntro"))}</p>
   <div class="constellation-search" id="constellation-search" hidden>
    <label for="constellation-name">${html(t("fact.directorySearch"))}</label>
    <input id="constellation-name" type="search" placeholder="${html(t("fact.directoryExample"))}" autocomplete="off">
    <p id="constellation-results" role="status" data-empty="${html(t("fact.directoryEmpty"))}" data-single="${html(t("fact.directoryCount",{count:1}))}" data-many="${html(locales[locale].messages["fact.directoryCount"].other.replace("{count}","%s"))}">${html(t("fact.directoryCount",{count}))}</p>
   </div>
   <div class="constellation-directory">
${entries}
   </div>
  </section>
 </main>
 <footer>
  <p><a href="/${edition.discovery}">${html(t("fact.directoryExplore"))}</a> · <a href="/${edition.guide}">${html(t("fact.directoryGuide"))}</a> · <a href="/${edition.legal}">${html(t("app.legal"))}</a> · <a href="/${edition.privacy}">${html(t("app.privacy"))}</a></p>
 </footer>
</body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);

  if (args.length && (args.length!==1 || args[0]!=="--check")) {
    console.error("Usage: node scripts/render-constellations.mjs [--check]");
    process.exitCode=2;
  } else for(const [locale,edition] of Object.entries(editions)){
    const file=new URL(`../constellations/${edition.file}`,import.meta.url);
    const generated=renderConstellations(locale);
    if(!args.length){writeFileSync(file,generated);continue}
    const current=existsSync(file)?readFileSync(file,"utf8").replace(/\r\n/g,"\n"):"";
    if(current!==generated){console.error("Regenerate the "+locale+" directory with node scripts/render-constellations.mjs");process.exitCode=1}
  }
}
