// #1530, #1571 · Allemand, italien et portugais du Brésil, dans le vrai jeu et sur écran
// étroit : ils sont dans le choix, chargés à la demande, tout l'écran change de langue, la
// partie ne bouge pas, et aucun texte ne déborde là où le français, l'anglais et l'espagnol
// tiennent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { connectBrowser, navigateAndWait } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const url = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const output = process.argv[2];
const PUBLISHED = ['fr', 'en', 'es'], PREPARED = ['de', 'it', 'pt'];
const results = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (expression, label) => {
  for (let i = 0; i < 160; i++) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw Error('Attente dépassée : ' + label);
};

const MEASURE = `(()=>{
  const width=document.documentElement.clientWidth,found=[];
  const name=node=>node.id?'#'+node.id:node.tagName.toLowerCase()+[...node.classList].map(c=>'.'+c).join('')+(node.parentElement?.id?' < #'+node.parentElement.id:'');
  for(const node of document.body.querySelectorAll('*')){
    if(![...node.childNodes].some(child=>child.nodeType===3&&child.data.trim()))continue;
    if(!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
    const range=document.createRange();range.selectNodeContents(node);
    const text=range.getBoundingClientRect(),box=node.getBoundingClientRect(),style=getComputedStyle(node);
    if(!text.width||box.width<2||style.clipPath!=='none')continue;
    let scroller=false;
    for(let parent=node;parent&&parent!==document.body;parent=parent.parentElement)if(/auto|scroll/.test(getComputedStyle(parent).overflowX)&&parent.scrollWidth>parent.clientWidth+1)scroller=true;
    if(!scroller&&(text.right>width+1||text.left<-1))found.push(name(node)+' hors écran');
    else if(style.display!=='inline'&&node.scrollWidth>node.clientWidth+1&&style.textOverflow!=='ellipsis')found.push(name(node)+' déborde');
    // A button cut by « … » loses its meaning, whichever box inside it does the cutting.
    const button=node.closest('button');
    for(let box=node;button&&box&&button.contains(box);box=box.parentElement)if(getComputedStyle(box).textOverflow==='ellipsis'&&box.scrollWidth>box.clientWidth+1){found.push(name(node)+' tronqué');break}
  }
  return [...new Set(found)];
})()`;

const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const SCREENS = [
  ['mon-ciel', () => click('#v2Nav [data-v2-tab="sky"]')],
  ['classements', () => click('#v2Nav [data-v2-tab="rankings"]')],
  ['social', () => click('#v2Nav [data-v2-tab="social"]')],
  ['jouer', () => click('#v2Nav [data-v2-tab="play"]')],
  ['mon-espace', async () => {
    await click('#mobileAccount');
    await evaluate(`document.querySelectorAll('#mobileAuthPopover details').forEach(d=>d.open=true)`);
  }],
  ['aide', () => click('#tutorialHelp')],
  ['compte', async () => {
    await click('#closeRulesModal');
    await click('#mobileAccount');
    await click('#mobileAuthAction');
  }],
];

async function open(query, locale, seed = true) {
  const profile = { solved: { 0: 1, 1: 1, 2: 1 }, badges: {} };
  const fixture = await send('Page.addScriptToEvaluateOnNewDocument', { source: `performance.setResourceTimingBufferSize(5000);localStorage.clear();sessionStorage.clear();
    localStorage.setItem('lumenSound','off');${locale ? `localStorage.setItem('lumen.locale','${locale}');` : ''}
    ${seed ? `localStorage.setItem('lumenIntroPresentedV1','1');localStorage.setItem('lumenSkyTourSeen','1');localStorage.setItem('lumenTutorialCompletedV1','1');
    localStorage.setItem('lumenProgressV1',${JSON.stringify(JSON.stringify(profile))});` : ''}` });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: url + query });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fixture.identifier });
  await waitFor(`document.querySelectorAll('#board .cell').length>0&&document.getElementById('gameLocaleMode').options.length>1`, 'jeu ouvert');
  await sleep(250);
}
const options = () => evaluate(`[...document.getElementById('gameLocaleMode').options].map(option=>option.value).filter(Boolean)`);

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });

  const catalogues = `performance.getEntriesByType('resource').map(entry=>new URL(entry.name).pathname).filter(path=>/^\\/src\\/ui\\/locales\\/[a-z]+\\.js$/.test(path))`;
  await open('', 'fr');
  assert.deepEqual(await options(), ['auto', ...PUBLISHED, ...PREPARED]);
  assert.deepEqual(await evaluate(catalogues), [], 'En français, aucun catalogue de plus');
  await open('', 'de');
  assert.equal(await evaluate('document.documentElement.lang'), 'de', 'Un choix enregistré ouvre le jeu dans sa langue');
  assert.equal(await evaluate(`document.getElementById('gameLocaleMode').value`), 'de');
  assert.deepEqual(await evaluate(catalogues), ['/src/ui/locales/de.js'], 'Seul le catalogue lu est chargé');
  results.push('six langues ; seul le catalogue choisi est chargé, aucun en français');

  await open('', 'fr');
  const state = `JSON.stringify([lumenDiagnostics.snapshot().state,lumenDiagnostics.snapshot().progress])`;
  const before = await evaluate(state);
  for (const locale of PREPARED) {
    await evaluate(`(()=>{const s=document.getElementById('gameLocaleMode');s.value='${locale}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    await waitFor(`document.documentElement.lang==='${locale}'`, 'langue ' + locale + ' chargée');
    assert.equal(await evaluate(state), before, 'Changer de langue garde la partie et la progression');
    assert.equal(await evaluate(`document.getElementById('accountDeletionRequestLink').getAttribute('href')`), '/delete-account.html');
    assert.equal(await evaluate(`document.querySelector('link[rel="manifest"]').getAttribute('href')`), '/manifest-en.webmanifest');
  }
  results.push('changement en direct : liens légaux et manifeste anglais, partie intacte');

  const seen = {};
  for (const width of [320, 360]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 1, mobile: true });
    for (const locale of [...PUBLISHED, ...PREPARED]) {
      await open('', locale);
      const found = (seen[width + locale] = new Set());
      for (const [screen, go] of [['quete', async () => {}], ...SCREENS]) {
        await go();
        await sleep(350);
        for (const issue of await evaluate(MEASURE)) found.add(screen + ' · ' + issue);
        if (output && width === 320 && PREPARED.includes(locale)) {
          const shot = await send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(path.dirname(output), `langue-${locale}-${screen}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
      await open('', locale, false);
      for (const issue of await evaluate(MEASURE)) found.add('accueil · ' + issue);
    }
  }
  const failures = [];
  for (const width of [320, 360]) {
    const known = new Set(PUBLISHED.flatMap((locale) => [...seen[width + locale]]));
    if (process.env.LUMEN_LANGUAGES_VERBOSE) console.log(width, [...known]);
    for (const locale of PREPARED) for (const issue of seen[width + locale]) if (!known.has(issue)) failures.push(width + ' px · ' + locale + ' · ' + issue);
  }
  assert.deepEqual(failures, [], 'Texte qui déborde en allemand, italien ou portugais seulement');
  results.push('320 et 360 px : neuf écrans, aucun débordement propre à DE, IT, PT');
  assert.deepEqual(errors, []);
  if (output) fs.writeFileSync(output, JSON.stringify({ results }, null, 2));
  console.log(results.join('\n'));
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
