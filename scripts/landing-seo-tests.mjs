// #736: presentation page and search-engine basics. Facts on the page are derived from
// the catalogue so that a content change cannot silently make them false.
import { gameScreenSource } from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { CONSTELLATION_FACTS } from '../src/campaign/constellation-facts.js';
import { renderConstellations } from './render-constellations.mjs';
import {CONTENT_PACKS,CONTENT_CONSTELLATIONS} from '../src/campaign/content.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';

const read=p=>fs.readFileSync(p,'utf8');
const index=read('index.html'),page=read('decouvrir.html'),english=read('discover.html'),robots=read('robots.txt'),sitemap=read('sitemap.xml');
// #932: acquisition copy explicitly promises the free first 100 puzzles, without ads.
// #1507: guides stay readable without JavaScript; their only script notes the first arrival and,
// on Android, turns the play buttons into Google Play ones.
const guideScripts=(html,label)=>assert.deepEqual([...html.matchAll(/<script\b(?![^>]*application\/ld\+json)[^>]*>/g)].map(m=>m[0]),['<script type="module" src="/src/landing/acquisition.js" data-acquisition="learning_pages" data-play="'+label+'" data-play-title="'+{Té:'Téléchargez LUMEN gratuitement',Ge:'Download LUMEN for free',De:'Descarga LUMEN gratis'}[label.slice(0,2)]+'">']);
const promoSource=read('scripts/promo-og-assets.mjs');
for(const phrase of ['Un jeu de logique dans les étoiles','100 puzzles gratuits et sans pub','A logic puzzle among the stars','100 free puzzles · No ads','Un juego de lógica entre las estrellas','100 puzles gratis y sin anuncios'])
 assert(promoSource.includes(phrase), 'FR/EN/ES OG promotional copy: '+phrase);

const meta=(html,attr,name)=>html.match(new RegExp('<meta '+attr+'="'+name+'" content="([^"]*)"'))?.[1];
function checkPresentationScripts(html){
 assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map(match=>match[0]),[
  '<script type="application/ld+json">',
  '<script type="module" src="/src/landing/install.js">',
 ],'The presentation page loads only structured data and the install module');
 assert.match(html,/<a class="play" href="\/"[^>]*>[^<]+<\/a>/,'The game link is available without JavaScript');
}

// Game page head: description and social preview, still without inline logic.
for(const html of [index,page,english]){
 const description=meta(html,'name','description');assert(description&&description.length>=70&&description.length<=170,'Meta description between 70 and 170 characters');
 for(const p of ['og:title','og:description','og:image','og:url'])assert(meta(html,'property',p),'Open Graph '+p);
 assert.equal(meta(html,'name','twitter:card'),'summary_large_image');
 assert.match(html,/<link rel="canonical" href="https:\/\/lumen\.nopuna\.fr\/[^"]*">/);
 assert.equal(meta(html,'property','og:image'),'https://lumen.nopuna.fr/src/landing/'+(html===english?'og-en.jpg':'og.jpg'));
}
assert.doesNotMatch(index,/application\/ld\+json/,'The game shell keeps no inline script (module-structure contract)');

// Presentation page: readable without JavaScript, structured data, real facts.
 for(const field of ['title','description','image','image:alt']){
  assert.equal(meta(page,'name','twitter:'+field),meta(page,'property','og:'+field));
 }
 assert.equal(meta(page,'property','og:image:width'),'1200');
 assert.equal(meta(page,'property','og:image:height'),'630');
assert.match(page,/<h1>[^<]{10,}<\/h1>/);
checkPresentationScripts(page);
const ld=JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(ld['@type'],'VideoGame');assert.equal(ld.name,'Lumen');assert.equal(ld.url,'https://lumen.nopuna.fr/');assert.equal(ld.offers.price,'0');
assert(page.includes('href="/"'),'The page leads to the game');
// The public page presents the Real Sky; Chapter II is not advertised there.
const realPacks=CONTENT_PACKS.filter(p=>p.skyId==='real-sky'),realIds=new Set(realPacks.map(p=>p.id));
const quests=canonicalQuestList().filter(q=>realIds.has(q.packId)),first=CONTENT_PACKS.find(p=>p.access==='included');
assert(page.includes(CONTENT_CONSTELLATIONS.filter(c=>c.skyId==='real-sky').length+' constellations officielles'),'Constellation count from the catalogue');
assert(page.includes(quests.length+' quêtes'),'Quest count from the catalogue');
assert(page.includes(realPacks.length+' aventures'),'Adventure count from the catalogue');
assert(page.includes('('+quests.filter(q=>q.packId===first.id).length+' quêtes) est offerte'),'Free Adventure size from the catalogue');
assert.match(page,/un Gardien par ligne, par colonne et par territoire/i,'In-game terminology');
assert.match(page,/ne se touchent jamais, même en diagonale/,'The adjacency rule of GAMEPLAY.md');
assert.match(page,/Stellarium/);assert.match(page,/CC BY-SA/);assert.match(page,/Hipparcos/,'Astronomy attribution (#740)');
assert.match(page,/petit studio indépendant/);assert.doesNotMatch(page,/pas (pour|à) gagner|sans but lucratif/i,'Intention wording only (#732)');
for(const img of page.matchAll(/<img src="\/([^"]+)" width="(\d+)" height="(\d+)"/g)){
 assert(fs.existsSync(img[1]),'Image exists: '+img[1]);assert(fs.statSync(img[1]).size<250000,'Image stays light: '+img[1]);
}
for(const filename of ['og.jpg','og-en.jpg','og-es.jpg']){
 const og=fs.readFileSync('src/landing/'+filename);
 assert(og.length<250000,filename+' stays light');
 assert.equal(og[0],0xff);assert.equal(og[1],0xd8,filename+' is a JPEG');
 let i=2,size=null;
 while(i<og.length){
  const marker=og[i+1],len=og.readUInt16BE(i+2);
  if(marker>=0xc0&&marker<=0xc3){size=[og.readUInt16BE(i+7),og.readUInt16BE(i+5)];break}
  i+=2+len;
 }
 assert.deepEqual(size,[1200,630],filename+' is 1200×630');
}

// #754: language alternatives point both ways and each page owns its canonical URL.
const frenchUrl='https://lumen.nopuna.fr/decouvrir.html',englishUrl='https://lumen.nopuna.fr/discover.html',spanishUrl='https://lumen.nopuna.fr/descubrir.html';
const spanish=read('descubrir.html');
for(const [lang,html,canonical,alternateLocale] of [['fr',page,frenchUrl,'en_US'],['en',english,englishUrl,'fr_FR'],['es',spanish,spanishUrl,'fr_FR']]){
 assert(html.includes('<html lang="'+lang+'">'));
 assert(html.includes('<link rel="canonical" href="'+canonical+'">'));
 assert.equal(meta(html,'property','og:url'),canonical);
 assert.equal(meta(html,'property','og:locale:alternate'),alternateLocale);
 assert.deepEqual(Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(([,language,url])=>[language,url])),{fr:frenchUrl,en:englishUrl,es:spanishUrl,'x-default':frenchUrl});
}
// #945 Lot C: Spanish discovery page, same facts and rules as the French reference.
assert.match(page,/<a href="\/descubrir\.html" lang="es" hreflang="es">Español<\/a>/);
assert.match(english,/<a href="\/descubrir\.html" lang="es" hreflang="es">Español<\/a>/);
assert.match(spanish,/<a href="\/decouvrir\.html" lang="fr" hreflang="fr">Français<\/a> · <a href="\/discover\.html" lang="en" hreflang="en">English<\/a>/);
assert.equal(meta(spanish,'property','og:locale'),'es_ES');
assert.equal(meta(spanish,'property','og:image'),'https://lumen.nopuna.fr/src/landing/og-es.jpg');
for(const field of ['title','description','image','image:alt'])assert.equal(meta(spanish,'name','twitter:'+field),meta(spanish,'property','og:'+field));
{const d=meta(spanish,'name','description');assert(d&&d.length>=70&&d.length<=170,'Spanish meta description length')}
assert.match(spanish,/<a class="play" href="\/">Jugar a Lumen<\/a>/);
for (const [file, label] of [['aviso-legal.html', 'Aviso legal'], ['politica-privacidad.html', 'Política de privacidad']]) {
  assert(spanish.includes(`<a href="/${file}" hreflang="es">${label}</a>`), `Spanish discovery links to ${file} in Spanish`);
  assert.match(read(file), /<html lang="es">/);
}
assert.match(spanish,/nunca se tocan, ni siquiera en diagonal/);
assert.match(spanish,/100 puzles gratis y sin anuncios/);
assert.match(spanish,/Stellarium.*CC BY-SA.*Hipparcos/);
assert(spanish.includes(CONTENT_CONSTELLATIONS.filter(c=>c.skyId==='real-sky').length+' constelaciones oficiales'));
assert(spanish.includes(quests.length+' misiones')&&spanish.includes(realPacks.length+' Aventuras'));
assert(spanish.includes('('+quests.filter(q=>q.packId===first.id).length+' misiones) es gratis'));
checkPresentationScripts(spanish);
{const ld=JSON.parse(spanish.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.equal(ld['@type'],'VideoGame');assert.equal(ld.mainEntityOfPage.inLanguage,'es');assert.equal(ld.mainEntityOfPage['@id'],spanishUrl);assert.equal(ld.offers.price,'0')}
for(const [,target] of spanish.matchAll(/<a [^>]*href="(\/[^"]*)"/g)){
 const path=new URL(target,spanishUrl).pathname;
 assert(fs.existsSync(path.endsWith('/')?path.slice(1)+'index.html':path.slice(1)),'Spanish discovery link exists: '+target);
}
// #945 Lot C: Spanish « Cómo jugar », same worked example as the English page.
{
 const como=read('como-jugar.html'),howEn=read('how-to-play.html');
 assert.match(como,/<html lang="es">/);assert.match(como,/<h1>Cómo jugar a Lumen<\/h1>/);
 assert.match(como,/<link rel="canonical" href="https:\/\/lumen\.nopuna\.fr\/como-jugar\.html">/);
 for(const html of [como,howEn,read('comment-jouer.html')])assert(html.includes('hreflang="es" href="https://lumen.nopuna.fr/como-jugar.html"'),'hreflang es on every how-to page');
 assert.equal(meta(como,'property','og:image'),'https://lumen.nopuna.fr/src/landing/og-es.jpg');
 guideScripts(como,'Descargar en Google Play');
 assert.equal(JSON.parse(como.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).step.length,3);
 assert.deepEqual([...como.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),[...howEn.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),'Same example grids');
 const cells=html=>[...html.matchAll(/(?:row|fila) (\d), (?:column|columna) (\d)/g)].map(m=>m[1]+','+m[2]);
 assert.deepEqual(cells(como),cells(howEn),'Same worked example cells');
 assert.match(como,/nunca se tocan, ni siquiera en diagonal/);
}
assert.match(page,/<a href="\/discover\.html" lang="en" hreflang="en">English<\/a>/);
assert.match(english,/<a href="\/decouvrir\.html" lang="fr" hreflang="fr">Français<\/a>/);
assert.match(english,/<a class="play" href="\/">Play Lumen<\/a>/);
assert.match(english,/never touch, even diagonally/);
assert.match(english,/Stellarium.*CC BY-SA.*Hipparcos/);
assert(english.includes(CONTENT_CONSTELLATIONS.filter(c=>c.skyId==='real-sky').length+' official constellations'));
assert(english.includes(quests.length+' quests')&&english.includes(realPacks.length+' Adventures'));
assert(english.includes('('+quests.filter(q=>q.packId===first.id).length+' quests) is free'));
assert.equal(meta(english,'property','og:locale'),'en_US');
for(const field of ['title','description','image','image:alt'])
 assert.equal(meta(english,'name','twitter:'+field),meta(english,'property','og:'+field));
checkPresentationScripts(english);
const englishLd=JSON.parse(english.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(englishLd['@type'],'VideoGame');
assert.equal(englishLd.inLanguage,'fr','Structured data declares the primary game language');
assert.equal(englishLd.mainEntityOfPage.inLanguage,'en');
assert.equal(englishLd.mainEntityOfPage['@id'],englishUrl);
for(const [,target] of english.matchAll(/<a [^>]*href="(\/[^"]*)"/g)){
 const path=new URL(target,englishUrl).pathname;
 assert(fs.existsSync(path.endsWith('/')?path.slice(1)+'index.html':path.slice(1)),'English discovery link exists: '+target);
}

// #758: « Comment jouer » — a public page readable without JavaScript whose example is the real first quest.
const howTo=read('comment-jouer.html');
{
 const description=meta(howTo,'name','description');assert(description&&description.length>=70&&description.length<=170,'How-to description length');
 for(const p of ['og:title','og:description','og:image','og:url'])assert(meta(howTo,'property',p),'How-to Open Graph '+p);
 assert.match(howTo,/<link rel="canonical" href="https:\/\/lumen\.nopuna\.fr\/comment-jouer\.html">/);
 assert.match(howTo,/<h1>Comment jouer à Lumen<\/h1>/);
 guideScripts(howTo,'Télécharger sur Google Play');
 const howLd=JSON.parse(howTo.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(howLd['@type'],'HowTo');assert.equal(howLd.step.length,3);
 assert.match(howTo,/<a class="play" href="\/">Jouer gratuitement<\/a>/,'Play CTA');
 assert(howTo.includes('href="/decouvrir.html"')&&page.includes('href="/comment-jouer.html"'),'Cross-links with the presentation page');
 // Rules as in GAMEPLAY.md, and the in-game interaction cycle.
 assert.match(howTo,/Un Gardien par ligne<\/strong> et <strong>un Gardien par colonne/);assert.match(howTo,/Un Gardien par territoire/);
 assert.match(howTo,/deux Gardiens ne se touchent jamais, même en diagonale/);
 assert.match(howTo,/la marque d’une croix \(case impossible\) ; un deuxième toucher y place un Gardien ; un troisième la vide/,'empty → excluded → Guardian → empty');
 // The worked example is derived from the catalogue and the rules.
 const {exampleModel,illustrations,SVG_FILES}=await import('./how-to-play.mjs');
 const ex=exampleModel(),drawn=illustrations(ex);
 const colourNames={'#8b70d7':'violet','#d38a54':'orange'},colours=JSON.parse(gameScreenSource().match(/const TERRITORY_COLORS=(\[[^\]]+\]);/)[1]);
 assert(howTo.includes('Le <strong>territoire '+colourNames[colours[ex.firstTerritory]]+'</strong> ne contient qu’une case ('+ex.label(ex.first)+')'),'Step 1 matches the grid');
 assert(howTo.includes('<strong>territoire '+colourNames[colours[ex.secondTerritory]]+'</strong> : après l’étape 1, il ne lui reste qu’une case libre ('+ex.label(ex.second)+')'),'Step 2 matches the grid');
 const rest=ex.sol.map((c,r)=>[r,c]).filter(([r,c])=>![ex.first,ex.second].some(p=>p[0]===r&&p[1]===c)).map(ex.label).join(' ; ').replace(/ ; ([^;]*)$/,' ; et $1');
 assert(howTo.includes('Les trois derniers vont en '+rest+'.'),'Remaining Gardiens match the unique solution: '+rest);
 for(const [name,file] of Object.entries(SVG_FILES)){
  assert.equal(read(file).replace(/\r\n/g,'\n'),drawn[name],file+' is up to date (node scripts/how-to-play.mjs)');
  assert(howTo.includes('src="/'+file+'"'),'Illustration used: '+file);assert(fs.statSync(file).size<20000,'Light SVG: '+file);
 }
}

// #769: « Apprendre les constellations en jouant » — facts from the catalogue, honest sky notes.
{
 const learn=read('apprendre-constellations.html');
 const description=meta(learn,'name','description');assert(description&&description.length>=70&&description.length<=170,'Learn description length');
 for(const p of ['og:title','og:description','og:image','og:url'])assert(meta(learn,'property',p),'Learn Open Graph '+p);
 assert(learn.includes('<link rel="canonical" href="https://lumen.nopuna.fr/apprendre-constellations.html">'),'Canonical');
 assert(learn.includes('<h1>Apprendre les constellations en jouant</h1>'),'H1');
 assert.doesNotMatch(learn,/<script/,'No script on the learn page');
 const names=CONTENT_CONSTELLATIONS.filter(c=>c.packId===first.id).map(c=>c.label);
 const listed=names.slice(0,-1).join(', ')+' et '+names.at(-1);
 assert(learn.includes('<span id="first-constellations">'+listed+'</span>'),'First Adventure constellations from the catalogue: '+listed);
 assert(learn.includes('<strong>'+quests.filter(q=>q.packId===first.id).length+' quêtes</strong> réparties sur <strong>'+names.length+' constellations</strong>'),'First Adventure size from the catalogue');
 assert(learn.includes('<strong>'+CONTENT_CONSTELLATIONS.filter(c=>c.skyId==='real-sky').length+' constellations officielles</strong>'));
 if(names.some(n=>/Croix du Sud/.test(n)))assert.match(learn,/ne se voit pas depuis la France métropolitaine/,'Honest note: the Southern Cross is not visible from France');
 assert.match(learn,/Stellarium/);assert.match(learn,/CC BY-SA/);assert.match(learn,/Hipparcos/);
 assert(learn.includes('href="/comment-jouer.html"')&&learn.includes('href="/decouvrir.html"')&&page.includes('href="/apprendre-constellations.html"'),'Cross-links');
 assert(learn.includes('<a class="play" href="/">Jouer gratuitement</a>'),'Play CTA');
}
// #855: the public directory is generated from the offline data without runtime fetching.
const publicDirectory=read('constellations/index.html').replace(/\r\n/g,'\n');
assert.equal(publicDirectory,renderConstellations(),'Regenerate via node scripts/render-constellations.mjs');
assert.equal((publicDirectory.match(/<h1>/g)||[]).length,1);
assert.match(publicDirectory,/<h1>Les 88 constellations du ciel<\/h1>/);
assert.match(publicDirectory,/<title>Les 88 constellations du ciel — Lumen<\/title>/);
const directoryDescription=meta(publicDirectory,'name','description');
assert(directoryDescription&&directoryDescription.length>=70&&directoryDescription.length<=170);
assert.match(publicDirectory,/<link rel="canonical" href="https:\/\/lumen\.nopuna\.fr\/constellations\/">/);
assert.equal(meta(publicDirectory,'property','og:url'),'https://lumen.nopuna.fr/constellations/');
assert.doesNotMatch(publicDirectory,/noindex/i);
const ids=[...publicDirectory.matchAll(/<article class="constellation-entry" id="([^"]+)">/g)].map(m=>m[1]);
assert.deepEqual(ids,[...CONSTELLATION_FACTS].sort((a,b)=>a.name.localeCompare(b.name,'fr',{sensitivity:'base'})).map(f=>f.id));
assert.equal(ids.length,88);
assert.equal(new Set(ids).size,88);
for(const field of ['Pourquoi ce nom','Le savais-tu','Surface apparente','Rang par taille']) {
 assert.equal(publicDirectory.split('<dt>'+field).length-1,88,field+' is in the initial HTML');
}
assert.doesNotMatch(publicDirectory,/<img\b|<iframe\b/);
assert.match(publicDirectory,/<a class="play" href="\/">Découvrir les constellations en jouant à Lumen<\/a>/);
assert(page.includes('href="/constellations/"')&&read('apprendre-constellations.html').includes('href="/constellations/"'));
assert.deepEqual([...publicDirectory.matchAll(/<script\b[^>]*>/g)].map(m=>m[0]),['<script src="/src/landing/constellations.js" type="module">','<script type="module" src="/src/landing/acquisition.js" data-acquisition="learning_pages" data-play="Télécharger sur Google Play" data-play-title="Téléchargez LUMEN gratuitement">']);
assert(gzipSync(publicDirectory).length<48*1024,'Compressed HTML is under 48 KiB');
assert(read('src/landing/constellations.css').length+read('src/landing/constellations.js').length<8*1024,'Search JS and directory-specific CSS stay lightweight');

const englishDirectory=read('constellations/en.html').replace(/\r\n/g,'\n');
assert.equal(englishDirectory,renderConstellations('en'));
const spanishDirectory=read('constellations/es.html').replace(/\r\n/g,'\n');
assert.equal(spanishDirectory,renderConstellations('es'));
assert.equal((spanishDirectory.match(/class="constellation-entry"/g)||[]).length,88);
assert.match(spanishDirectory,/<html lang="es">/);
assert(read('aprender-constelaciones.html').includes('href="/constellations/es.html"'));
assert.match(englishDirectory,/<html lang="en">/);
assert.match(englishDirectory,/<h1>[^<]*88 constellations[^<]*<\/h1>/i);
assert.match(englishDirectory,/<link rel="canonical" href="https:\/\/lumen\.nopuna\.fr\/constellations\/en\.html">/);
for(const directory of [publicDirectory,englishDirectory]){
 assert(directory.includes('hreflang="fr" href="https://lumen.nopuna.fr/constellations/"'));
 assert(directory.includes('hreflang="en" href="https://lumen.nopuna.fr/constellations/en.html"'));
}
assert.deepEqual(new Set([...englishDirectory.matchAll(/<article class="constellation-entry" id="([^"]+)">/g)].map(m=>m[1])),new Set(ids));
assert.match(englishDirectory,/<h3>Ursa Major<\/h3>/);
assert.doesNotMatch(englishDirectory,/Pourquoi ce nom|Le savais-tu|Rang par taille/);
assert(english.includes('href="/constellations/en.html"')&&read('learn-constellations.html').includes('href="/constellations/en.html"'));
assert(gzipSync(englishDirectory).length<48*1024);

// The logic-first entry is distinct from the celestial presentation page.
const logicPage=read('jeu-de-logique/index.html');
const {landingChannel,landingDesktop}=await import('../src/landing/jeu-de-logique.js');
assert.equal(landingChannel({userAgentData:{platform:'Android'}}),'android');
assert.equal(landingChannel({userAgent:'Mozilla/5.0 (Linux; Android 15)'}),'android');
assert.equal(landingChannel({userAgent:'Mozilla/5.0 (iPhone)'}),'web');
assert.equal(landingChannel({userAgentData:{platform:'Windows'}}),'web');
// The Google Play link of a computer: not on Android (its badge is there), nor on an iPhone or iPad.
for(const [navigator,shown] of [
 [{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',maxTouchPoints:10},true],[{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',maxTouchPoints:0},true],
 [{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',maxTouchPoints:5},false],[{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'},false],
 [{userAgent:'Mozilla/5.0 (Linux; Android 15)'},false]
])assert.equal(landingDesktop(navigator),shown,navigator.userAgent);
for(const page of ['jeu-de-logique/index.html','logic-puzzle.html','juego-de-logica.html'])
 assert.equal((read(page).match(/data-lumen-desktop hidden><a href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.nopuna\.lumen">/g)||[]).length,1,page);
const firstQuest=canonicalQuestList().find(q=>q.id==='base-q001');
assert.deepEqual(JSON.parse(logicPage.match(/data-regions="([^"]+)"/)[1]),firstQuest.reg,
 'The playable grid is the actual first quest, not a reconstruction');
assert.equal((logicPage.match(/data-lumen-platform=/g)||[]).length,2);
assert.match(logicPage,/<div class="play-callout" data-lumen-platform="android" hidden>.*<a class="google-play-badge" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.nopuna\.lumen"/);
assert.match(logicPage,/data-lumen-platform="web" hidden href="\/#lumen-app-language=fr"/);
const logicUrl='https://lumen.nopuna.fr/jeu-de-logique/';
assert(logicPage.includes('<link rel="canonical" href="'+logicUrl+'">'));
assert.equal(meta(logicPage,'property','og:url'),logicUrl);
assert.doesNotMatch(logicPage,/noindex|\biframe\b/);
for(const asset of ['icon.svg','src/landing/how-to-play-grid.svg','src/landing/google-play-fr.png','src/landing/jeu-de-logique.css','src/landing/jeu-de-logique.js']){
 assert(logicPage.includes('/'+asset)&&fs.existsSync(asset),'Logic landing asset: '+asset);
}
assert(logicPage.includes('Queens sur LinkedIn')&&logicPage.includes('Meowdoku'));
assert.equal(JSON.parse(logicPage.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@type'],'VideoGame');
for(const p of ['decouvrir.html','comment-jouer.html'])assert(read(p).includes('href="/jeu-de-logique/"'));

// #1526: English and Spanish playable pages. Indexed only once their text has been reviewed.
{
 const {PAGES,REVIEWED,outputs,render,frenchPage,sitemapWith,alternates}=await import('./logic-pages.mjs');
 for(const [file,text] of Object.entries(outputs()))assert.equal(read(file),text,file+' must be regenerated: node scripts/logic-pages.mjs');
 const titles=new Set([logicPage.match(/<title>(.*?)<\/title>/)[1]]),french=logicPage.replace(/<[^>]+>/g,' ');
 for(const [lang,p] of Object.entries(PAGES)){
  const html=read(p.file),description=meta(html,'name','description');
  assert(html.includes('<html lang="'+lang+'">')&&html.includes('<link rel="canonical" href="https://lumen.nopuna.fr/'+p.file+'">'));
  assert(description.length>=70&&description.length<=170&&p.title.length<=60,'Search result texts of '+p.file);
  assert.equal(titles.has(p.title),false,'Each page has its own title');titles.add(p.title);
  assert.deepEqual(JSON.parse(html.match(/data-regions="([^"]+)"/)[1]),firstQuest.reg,'Real first quest');
  assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).inLanguage,lang);
  assert(html.includes('data-acquisition="logic_page"')&&html.includes('href="/#lumen-app-language='+lang+'"'),'Arrival and language are kept');
  for(const link of html.matchAll(/(?:href|src)="\/([^"#]+)"/g))assert(fs.existsSync(link[1]),p.file+' links to '+link[1]);
  assert.doesNotMatch(html,/[^\w](Jouer|Gardiens?|grille|[Tt]a )[^\w]/,'No French left on '+p.file);
  assert(read(lang==='en'?'discover.html':'descubrir.html').includes('href="/'+p.file+'"'),'Reachable from the presentation page');
  const indexed=REVIEWED.includes(lang);
  assert.equal(/<meta name="robots" content="noindex">/.test(html),!indexed);
  assert.equal(sitemap.includes(p.file),indexed);assert.equal(logicPage.includes(p.file),indexed);
 }
 // The day a language is reviewed: reciprocal links on every page, sitemap line, no « noindex ».
 const all=['en','es'],links=alternates(all).trim().split('\n');
 assert.equal(links.length,4);
 for(const html of [frenchPage(logicPage,all),render('en',all),render('es',all)])for(const link of links)assert.equal(html.split(link).length,2,link);
 assert.doesNotMatch(render('en',all),/noindex/);
 assert.equal((sitemapWith(sitemap,all).match(/logic-puzzle|juego-de-logica/g)||[]).length,2);
 assert.equal(sitemapWith(sitemapWith(sitemap,all),[]),sitemapWith(sitemap,[]),'Reversible');
 assert.equal(frenchPage(frenchPage(logicPage,all),[]),frenchPage(logicPage,[]));
 const {landingTexts}=await import('../src/landing/jeu-de-logique.js');
 for(const lang of all){const texts=await landingTexts(lang);assert(texts['landing.quest.solved']&&texts['hint.singleTerritory'],'Board and hints speak '+lang)}
}

// robots.txt and sitemap.
assert.match(robots,/^User-agent: \*$/m);assert.match(robots,/^Disallow: \/admin\/$/m);
assert.doesNotMatch(robots,/Disallow: \/src\//,'Never hide the code and styles Google needs to render the game');
assert.match(robots,/^Sitemap: https:\/\/lumen\.nopuna\.fr\/sitemap\.xml$/m);
const locs=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.deepEqual(locs,['https://lumen.nopuna.fr/','https://lumen.nopuna.fr/decouvrir.html','https://lumen.nopuna.fr/jeu-de-logique/','https://lumen.nopuna.fr/discover.html','https://lumen.nopuna.fr/descubrir.html','https://lumen.nopuna.fr/comment-jouer.html','https://lumen.nopuna.fr/how-to-play.html','https://lumen.nopuna.fr/como-jugar.html','https://lumen.nopuna.fr/apprendre-constellations.html','https://lumen.nopuna.fr/learn-constellations.html','https://lumen.nopuna.fr/constellations/','https://lumen.nopuna.fr/constellations/en.html','https://lumen.nopuna.fr/aprender-constelaciones.html','https://lumen.nopuna.fr/constellations/es.html']);
for(const l of locs){const path=new URL(l).pathname;assert(fs.existsSync(path.endsWith('/')?path.slice(1)+'index.html':path.slice(1)),'Sitemap URL exists: '+l)}

// Every new public file is published and verified by both release paths.
for(const file of ['decouvrir.html','jeu-de-logique/index.html','logic-puzzle.html','juego-de-logica.html','discover.html','descubrir.html','comment-jouer.html','how-to-play.html','como-jugar.html','apprendre-constellations.html','learn-constellations.html','constellations/index.html','constellations/en.html','aprender-constelaciones.html','constellations/es.html','robots.txt','sitemap.xml']){
 assert.match(read('scripts/o2switch-cron-publish.sh'),new RegExp('PUBLIC_PAGES=\\([^)]*'+file.replace('.','\\.')),'Cron publisher: '+file);
 assert.match(read('scripts/o2switch-safe-release.sh'),new RegExp('for page in [^;]*'+file.replace('.','\\.')),'Safe release: '+file);
 assert.match(read('scripts/o2switch-deploy-tests.py'),new RegExp('PUBLIC_PAGES = \\([^)]*"'+file.replace('.','\\.')+'"'),'Deploy tests: '+file);
}
console.log('landing-seo-tests: head, page facts, structured data, images, robots, sitemap and release lists OK');

for(const [frPath,enPath] of [['comment-jouer.html','how-to-play.html'],['apprendre-constellations.html','learn-constellations.html']]){
 const paths={fr:frPath,en:enPath,'x-default':frPath};
 for(const lang of ['fr','en']){
  const document=read(paths[lang]),counterpart=lang==='fr'?'en':'fr';
  const base='https://lumen.nopuna.fr/';
  assert(document.includes('<html lang="'+lang+'">'));
  assert(document.includes('<link rel="canonical" href="'+base+paths[lang]+'">'));
  assert.equal(meta(document,'property','og:url'),base+paths[lang]);
  assert.equal(meta(document,'property','og:locale'),lang==='fr'?'fr_FR':'en_US');
  assert.equal(meta(document,'property','og:locale:alternate'),lang==='fr'?'en_US':'fr_FR');
  assert.equal(meta(document,'property','og:image'),base+'src/landing/'+(lang==='fr'?'og.jpg':'og-en.jpg'));
  for(const [locale,route] of Object.entries(paths))assert(document.includes('<link rel="alternate" hreflang="'+locale+'" href="'+base+route+'">'));
  assert(document.includes('href="/'+paths[counterpart]+'" lang="'+counterpart+'" hreflang="'+counterpart+'"'));
  assert(sitemap.includes('<loc>'+base+paths[lang]+'</loc>'));
 }
 const englishGuide=read(enPath);
 assert(english.includes('href="/'+enPath+'"'),'English discovery leads to the English guide');
 assert.match(englishGuide,/<a class="play" href="\/">Play Lumen<\/a>/);
 assert.match(englishGuide,/Stellarium.*CC BY-SA.*Hipparcos/);
 guideScripts(englishGuide,'Get it on Google Play');
}

const englishRules=read('how-to-play.html'),englishLearn=read('learn-constellations.html');
const howToData=JSON.parse(englishRules.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(howToData['@type'],'HowTo');
assert.equal(howToData.inLanguage,'en');
assert.equal(howToData.step.length,3);
assert.match(englishRules,/one Guardian in each row.*one in each column/);
assert.match(englishRules,/one Guardian in each colored territory/);
assert.match(englishRules,/never touch, even diagonally/);
const {exampleModel,SVG_FILES}=await import('./how-to-play.mjs');
const example=exampleModel();
const coordinates=([row,col])=>'row '+(row+1)+', column '+(col+1);
for(const [row,col] of example.sol.map((col,row)=>[row,col]))assert(englishRules.includes(coordinates([row,col])));
for(const asset of Object.values(SVG_FILES))assert(englishRules.includes('src="/'+asset+'"'));
assert(englishLearn.includes('<strong>'+quests.filter(q=>q.packId===first.id).length+' quests</strong>'));
assert(englishLearn.includes('<strong>'+CONTENT_CONSTELLATIONS.filter(c=>c.packId===first.id).length+' constellations</strong>'));
assert(englishLearn.includes('<strong>'+CONTENT_CONSTELLATIONS.filter(c=>c.skyId==='real-sky').length+' official constellations</strong>'));
assert.match(englishLearn,/Southern Cross.+below the horizon from mainland France/);
assert(englishRules.includes('href="/learn-constellations.html"')&&englishLearn.includes('href="/how-to-play.html"'));
console.log('English guides: language metadata, puzzle solution, catalogue facts, links and release packaging OK');
