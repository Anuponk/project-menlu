// #740: visible CC BY-SA attribution (account menu) and a licence notice next to the derived data.
import {gameScreenSource} from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CREDITS_ATTRIBUTION,CREDITS_LINKS} from '../src/ui/credits.js';
const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const html=read('index.html'),js=gameScreenSource(),notice=read('src/data/astronomy/NOTICE.md'),doc=read('docs/ASTRONOMY_DATA_ATTRIBUTION.md');
const menu=html.slice(html.indexOf('id="mobileAuthPopover"'),html.indexOf('id="administrationEntry"'));
assert.ok(menu.includes('id="showCredits"')&&menu.includes('id="creditsPanel"'),'Credits live in the account menu, outside Administration');
const sky=html.slice(html.indexOf('id="mapModal"'));
assert.ok(!sky.includes('id="creditsPanel"'),'Not in Mon ciel (owner decision)');
const panel=menu.slice(menu.indexOf('id="creditsPanel"'));
assert.ok(panel.includes(CREDITS_ATTRIBUTION),'The exact attribution is shown');
for(const href of Object.values(CREDITS_LINKS))assert.ok(panel.includes(href.replace(/&/g,'&amp;')),'Link present: '+href);
// #1212: the nineteen validated figures name their sources beside the attribution.
const frShell=(await import('../src/ui/locales/fr/shell.js')).default;
assert.ok(panel.includes(frShell['credits.validated']),'The validated figures are credited in the panel');
for(const text of ['Modern (IAU)','H. A. Rey','CC BY-SA 4.0','Hipparcos II'])assert.ok(frShell['credits.validated'].includes(text),text);
assert.ok(notice.includes('v2-validated-figures.json')&&doc.includes('v2-validated-figures.json'),'Notice and documentation name the validated data');
assert.ok(doc.includes('Données de constellations Western © équipe Stellarium, CC BY-SA ; coordonnées stellaires Hipparcos II'),'Same attribution as the repository documentation');
assert.match(js,/import \{setupCredits\} from "\.\/credits\.js";/);
assert.match(js,/ menu\.onclick=\(e\)=>\{[^\n]*e\.stopPropagation\(\)\};[\s\S]{0,400}?\n setupCredits\(document\);/);
assert.match(notice,/stellarium-western-figures\.json/);assert.match(notice,/CC BY-SA/);assert.match(notice,/ne s’applique pas au jeu/);
console.log('credits-tests: account-menu attribution, links and data notice OK');
