// #1530, #1571 · Contrôle de l'allemand, de l'italien et du portugais (src/ui/locales/de.js…)
// face au catalogue anglais. Une erreur casse l'affichage et échoue. Un texte absent, périmé
// ou obsolète se lit en anglais : il est seulement listé, à retraduire (--complete).
//   node scripts/i18n-prepared.mjs                 rapport ; code 1 si erreur
//   node scripts/i18n-prepared.mjs --complete de   code 1 si « de » n'est pas à jour
//   node scripts/i18n-prepared.mjs --sheet de      feuille de relecture (clé, anglais, traduction)
//   node scripts/i18n-prepared.mjs --review CLÉ…   enregistre des textes retraduits
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ON_DEMAND_LOCALES, locales } from '../src/ui/i18n.js';
import de from '../src/ui/locales/de.js';
import it from '../src/ui/locales/it.js';
import pt from '../src/ui/locales/pt.js';

// The three catalogues loaded on demand by the game (« pt » is Brazilian Portuguese).
export const PREPARED = Object.freeze(Object.fromEntries(Object.entries({ de, it, pt })
  .map(([code, messages]) => [code, Object.freeze({ nativeName: ON_DEMAND_LOCALES[code], messages })])));

const reviewPath = 'scripts/i18n-prepared-review.json';
// Internal screens and long editorial texts stay in English until a separate decision.
export const EXCLUDED_DOMAINS = ['admin.js', 'admin-activity.js', 'logic-landing.js'];
// Names and stories of the 88 constellations, and their public directory page.
const EXCLUDED_KEYS = /^(constellation\.|fact\.directory)/;

// One print per reviewed English text. The list holds no key: a print beside a key named
// « …Password » reads as a password to secret scanners (false alarm of PR #1556).
export const digest = (key, value) => createHash('sha256').update(JSON.stringify([key, value])).digest('hex').slice(0, 12);
const names = (text) => [...new Set(text.match(/\{\w+\}/g))].sort().join(',');
const forms = (entry) => (typeof entry === 'string' ? [entry] : Object.values(entry ?? {}));
// Several languages need fewer ordinal forms than English: only « other » is mandatory there.
const isOrdinal = (entry) => typeof entry === 'object' && Object.hasOwn(entry, 'two');

// One word per game term, in every sentence that uses it (docs/LANGUAGES_1530.md).
export const GLOSSARY = {
  de: [[/Guardian/, /Wächter/], [/\bconstellation/i, /Sternbild/i], [/Daily Challenge/, /Challenge/], [/leaderboard/i, /Rangliste|Rang/]],
  it: [[/Guardian/, /Guardian/], [/\bconstellation/i, /costellazion/i], [/Daily Challenge/, /Sfid[ae] del giorno/], [/leaderboard/i, /classific/i]],
  pt: [[/Guardian/, /Guardi(ão|ões)/i], [/\bconstellation/i, /constelaç/i], [/Daily Challenge/, /Desafios? do dia/i], [/leaderboard/i, /ranking/i]],
};
const FOREIGN = /\b(the|your|you|with|this|quest complete|votre|vos|avec|cette|quête|tu puedes|también)\b/i;

export async function expectedMessages() {
  const expected = {};
  for (const file of readdirSync('src/ui/locales/en').filter((name) => !EXCLUDED_DOMAINS.includes(name)))
    Object.assign(expected, (await import('../src/ui/locales/en/' + file)).default);
  return Object.fromEntries(Object.entries(expected).filter(([key]) => !EXCLUDED_KEYS.test(key)));
}

export function preparedReport(code, messages, expected, reviewed) {
  const errors = [], missing = [], outdated = [], obsolete = [], terms = [], identical = [];
  for (const [key, source] of Object.entries(expected)) {
    if (!Object.hasOwn(messages, key)) { missing.push(key); continue; }
    const entry = messages[key], texts = forms(entry), say = (reason) => errors.push(code + ' · ' + key + ' · ' + reason);
    if (!reviewed.has(digest(key, source))) outdated.push(key);
    if (!texts.length || texts.some((text) => typeof text !== 'string' || !text.trim())) { say('texte vide'); continue; }
    if ((typeof entry === 'object') !== (typeof source === 'object')) say('pluriel attendu ou en trop');
    if (typeof entry === 'object') {
      if (!Object.hasOwn(entry, 'other')) say('forme « other » absente');
      if (!isOrdinal(source) && !Object.hasOwn(entry, 'one')) say('forme « one » absente');
      if (Object.keys(entry).some((form) => !['one', 'many', 'other'].includes(form))) say('forme de pluriel inconnue');
    }
    if (texts.some((text) => names(text) !== names(forms(source).join(' ')))) say('variables différentes');
    if (texts.some((text) => FOREIGN.test(text))) say('mots d’une autre langue');
    const all = texts.join(' '), english = forms(source).join(' ');
    if (/^\s/.test(english) !== /^\s/.test(all) || /\s$/.test(english) !== /\s$/.test(all)) say('espace de bord différent');
    for (const [term, wanted] of GLOSSARY[code] ?? []) if (term.test(english) && !wanted.test(all)) terms.push(key);
    if (all === english && /\p{L}{4,}/u.test(all.replace(/\{\w+\}/g, ''))) identical.push(key);
  }
  for (const key of Object.keys(messages)) if (!Object.hasOwn(expected, key)) obsolete.push(key);
  return { errors, missing, outdated, obsolete, terms, identical };
}

export const readReview = () => new Set(JSON.parse(readFileSync(reviewPath, 'utf8')));

async function main([command, ...args]) {
  const expected = await expectedMessages();
  if (command === '--review' && args.length) {
    const reviewed = readReview();
    for (const key of args[0] === '--all' ? Object.keys(expected) : args) {
      if (!Object.hasOwn(expected, key)) throw Error('Clé anglaise inconnue : ' + key);
      reviewed.add(digest(key, expected[key]));
    }
    const kept = Object.entries(expected).map(([key, source]) => digest(key, source)).filter((print) => reviewed.has(print)).sort();
    writeFileSync(reviewPath, JSON.stringify(kept, null, 1) + '\n');
    return;
  }
  if (command === '--sheet' && PREPARED[args[0]]) {
    const cell = (value) => (typeof value === 'string' ? value : JSON.stringify(value)).replace(/\s*\n\s*/g, ' ⏎ ');
    for (const [key, source] of Object.entries(expected)) console.log([key, cell(source), cell(PREPARED[args[0]].messages[key] ?? '')].join('\t'));
    return;
  }
  const wanted = command === '--complete' ? args : [];
  if ((command && command !== '--complete') || wanted.some((code) => !PREPARED[code])) throw Error('Usage : i18n-prepared.mjs [--complete CODE… | --sheet CODE | --review CLÉ…]');
  const reviewed = readReview();
  for (const [code, { messages }] of Object.entries(PREPARED)) {
    const report = preparedReport(code, messages, expected, reviewed);
    console.log(code + ' · ' + Object.keys(messages).length + '/' + Object.keys(expected).length + ' textes · ' +
      Object.entries(report).map(([name, list]) => name + ' ' + list.length).join(' · '));
    for (const name of ['errors', 'missing', 'outdated', 'obsolete', 'terms', 'identical'])
      for (const line of report[name].slice(0, 40)) console.log('  ' + name + ' · ' + line);
    if (report.errors.length) process.exitCode = 1;
    if (wanted.includes(code) && (report.missing.length || report.outdated.length)) process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
