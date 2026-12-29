import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {functionSource} from './source-tools.mjs';

const baseline='dcd9f3c872e623541be698edc212b64589d3b164';
const original=(process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):execFileSync('git',['show',baseline+':index.html'],{encoding:'utf8'})).replace(/\r/g,'');
const html=fs.readFileSync('index.html','utf8');
assert(!/<style\b|\sonclick\s*=/i.test(html),'Shell contains inline CSS or handlers');
for(const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
 assert(/\bsrc=/.test(script[1])&&!script[2].trim(),'Shell contains inline logic');
}
assert(html.includes('src="./src/main.js"'),'Module bootstrap missing');
// The modularization baseline guards the original regression cases below. CSS is now
// intentionally evolved by #27/#28 and later UX work, so compare structure instead of
// requiring byte-for-byte equality with the pre-responsive stylesheet.
const currentStyles=fs.readFileSync('src/ui/styles.css','utf8').replace(/\r/g,'').trim();
const primaryCTA='.success-actions #successNew.success-primary{background:linear-gradient(135deg,#68e7ff,#8b7cff);color:#07111d;border-color:transparent;box-shadow:0 0 22px rgba(104,231,255,.2)}';
assert(currentStyles.includes(primaryCTA),'Primary CTA styling missing');
assert(currentStyles.includes('max-height:calc(100dvh - 48px);overflow-y:auto;'),'Success card cannot scroll on small screens');
// #749: one layout. The former wide workspace (min-width:1100px) is gone; wide screens
// only center the phone layout in a column, and the phone rules apply at every width.
assert(!currentStyles.includes('@media (min-width:1100px)'),'Former wide workspace must not come back without a product decision');
assert(currentStyles.includes('#749: computers and tablets use the phone layout in a centered column'),'Centered column layout missing');
assert(currentStyles.includes('/* #749: formerly (max-width:700px); now every width */'),'Phone layout must apply at every width');
assert(currentStyles.includes('.attempt-mask'),'Attempt lifecycle mask styling missing');
const labels=source=>[...source.matchAll(/\btest\("([^"\n]+)"/g)].map(match=>match[1]);
const tests=labels(fs.readFileSync('src/testing/hint-tests.js','utf8'));
const originalTests=labels(functionSource(original,'runHintTests'));
const additionalTests=["UX : Quête suivante est le CTA principal après réussite","UX : les règles sont accessibles à la demande","Vocabulaire : les indices n'utilisent plus l'ancien thème de l'eau","UX : fermer Mon ciel après réussite enchaîne sur la quête suivante","UX : la prochaine quête débloquée est visible comme Nouvelle dans Mon ciel","UX : Mon ciel reste au-dessus du masque de tentative","UX mobile : les contrôles de tentative ne recouvrent pas le raccourci Mon ciel","Navigation : Quête suivante après rejeu reste relative à la quête jouée","Navigation : le rejeu conserve séparément la progression maximale","Apprentissage : poser un Gardien utilise le vrai cycle à deux touchers","Apprentissage : les cinq premières quêtes imposent le jeu manuel","Apprentissage : le Marquage auto se débloque à la quête 6 sans s’activer seul","Apprentissage : après la quête 2 Mon ciel propose une visite contextuelle"];
// New onboarding/assistance contracts remain explicit: deriving this list from
// the current suite would hide accidental removal of a regression case.
additionalTests.push(
 "Guidage : une exclusion qui supprime toute solution est refusée",
 "Apprentissage : la quête 1 s’ouvre sur la première case à jouer",
 "Apprentissage : la fin de quête 2 exige explicitement la découverte du ciel",
 "Apprentissage : le ciel est expliqué zone par zone",
 "Apprentissage : aucun déblocage de marquage automatique ne bloque le jeu",
 "Apprentissage : les fenêtres de jalons cachées ne bloquent pas le plateau",
 "Apprentissage : le choix du Contrôle guidé explique l’intervention réelle sur les badges",
 "Apprentissage : Rapidité est introduit exactement à la quête 3",
 "Apprentissage : Autonomie, Sans erreur et Maîtrise sont introduits à la quête 6",
 "Badges : les jalons pédagogiques suivent l’éligibilité réelle",
 "Onboarding : les jalons de badges suivent l’éligibilité réelle",
 "Badges : Sans erreur exige zéro assistance et zéro erreur confirmée",
 "Badges : Maîtrise exige les trois badges sur le même essai",
 "Tentative : reset campagne garde la tentative, le chrono, les aides et les erreurs (#36, #851)",
 "Tentative : reset défi reste one-shot",
 "UI badges : Mon ciel et les règles affichent Sans erreur",
 "Sans erreur : l’état d’erreur reste invisible pendant la partie",
 "Indice : une case unique de territoire passe avant les raisonnements complexes",
 "Indice : les formulations générées restent grammaticalement correctes",
 "PWA : compte et préférences QA préservés"
);
// Product decision #569/#576 (25 October): replace the former mandatory quest-2
// handoff/manual-through-five cases; retain their explicit coverage in the list.
const fluidRenames=new Map([
 ["Apprentissage : les cinq premières quêtes imposent le jeu manuel","Apprentissage : la première quête enseigne le manuel puis laisse le choix"],
 ["Apprentissage : le Marquage auto se débloque à la quête 6 sans s’activer seul","Apprentissage : la quête 6 reste manuelle malgré les anciennes préférences"],
 ["Apprentissage : la fin de quête 2 exige explicitement la découverte du ciel","Apprentissage : le ciel reste une action volontaire après la quête 2"],
 ["Apprentissage : Rapidité est introduit exactement à la quête 3","Apprentissage : les badges ne bloquent pas la quête 3"]
]);
for(let i=0;i<additionalTests.length;i++)additionalTests[i]=fluidRenames.get(additionalTests[i])||additionalTests[i];
// #1115 lot 7: the dead V1 sky tour left with its three learning cases (no
// learning step opens Mon ciel any more; V2 has no guided sky tour).
const retiredSkyTour=new Set(["Apprentissage : après la quête 2 Mon ciel propose une visite contextuelle","Apprentissage : le ciel reste une action volontaire après la quête 2","Apprentissage : le ciel est expliqué zone par zone"]);
for(let i=additionalTests.length-1;i>=0;i--)if(retiredSkyTour.has(additionalTests[i]))additionalTests.splice(i,1);
assert.equal(originalTests.length,66);
assert.equal(tests.length,originalTests.length+additionalTests.length);
const intentionalRenames=new Map([["PWA : installation proposée seulement après 3 quêtes","PWA : proposition différée après le parcours d'accueil"],["PWA : le mode standalone empêche de reproposer l’installation","PWA : une installation existante bloque la proposition"],["Tutoriel joué : quêtes 1 et 2 n’enseignent que les Gardiens","Apprentissage : les deux premières quêtes guident les actions réelles"],["Tutoriel joué : le glisser des exclusions est bloqué pendant le scénario","Apprentissage : le glissé utilise le plateau normal dans les étapes autorisées"],["Indice : bouton Revoir la quête présent","Indice : fermeture contextuelle remplace Revoir la quête"],["Tutoriel joué : Marquage auto verrouillée sur les deux premières quêtes","Tutoriel joué : Marquage auto verrouillé pendant les cinq premières quêtes"]]);
intentionalRenames.set("Campagne : 100 quêtes réparties sur 12 constellations","Campagne : les quêtes couvrent toutes les constellations du catalogue");
intentionalRenames.set("Campagne : le ciel contient exactement 150 étoiles","Campagne : les récompenses couvrent toutes les étoiles du catalogue");
intentionalRenames.set("Tutoriel joué : Marquage auto verrouillée sur les deux premières quêtes","Tutoriel joué : le marquage reste manuel à toutes les étapes");
intentionalRenames.set("Tip exclusions : apparaît au premier arrêt de le Marquage auto","Marquage retiré : une ancienne commande ne peut pas le réactiver");
// #779/#759 replaces the old player-derived URL and restores a real result action.
intentionalRenames.set("Partage : le résultat contient un lien de parrainage traçable","Partage : le lien public mène à la découverte de Lumen");
intentionalRenames.set("Partage : une carte image est générée quand le téléphone le permet","Partage : victoire et défi ont des actions distinctes");
const normalizedTests=tests.filter(label=>!additionalTests.includes(label)).map(label=>[...intentionalRenames].find(([,next])=>next===label)?.[0]||label);
assert.deepEqual(normalizedTests,originalTests,'Regression cases removed or renamed');
assert.deepEqual(tests.filter(label=>additionalTests.includes(label)).sort(),[...additionalTests].sort(),'UX regression cases missing');
const graph=new Map();
function visit(filename,stack=[]){
 const file=path.resolve(filename);
 assert(!stack.includes(file),'Module import cycle: '+[...stack,file].join(' -> '));
 if(graph.has(file))return;
 const source=fs.readFileSync(file,'utf8');
 const imports=[...source.matchAll(/\bimport\s+(?:[\s\S]*?\s+from\s+)?["'](\.[^"']+)["']/g)].map(match=>path.resolve(path.dirname(file),match[1]));
 graph.set(file,imports);
 for(const target of imports){assert(fs.existsSync(target),'Missing import '+target);visit(target,[...stack,file])}
}
visit('src/main.js');
console.log(JSON.stringify({baseline,modules:graph.size,acyclic:true,shell:true,css:'structural responsive and attempt guards passing',originalRegressionCases:originalTests.length,additionalRegressionCases:additionalTests.length,regressionCases:tests.length}));
