// #1530, #1571 · L'allemand, l'italien et le portugais du Brésil sont publiés : sains, chargés à
// la demande, repliés sur l'anglais, et jamais transmis au serveur, à Stripe ni aux courriels.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ACCOUNT_LOCALE_FIELD, ON_DEMAND_LOCALES, browserLocalePreference, createLocalePreference, createTranslator, loadLocale, locales, publishedLocale,
} from '../src/ui/i18n.js';
import { PREPARED, expectedMessages, preparedReport, readReview } from './i18n-prepared.mjs';
import { gameScreenSource } from './game-screen-source.mjs';

const place = (href) => new URL(href);
const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
};
const NEW = ['de', 'it', 'pt'];
const expected = await expectedMessages();
const reviewed = readReview();

test('six languages in the choice, the first three unchanged', () => {
  const preference = createLocalePreference({ storage: memory() });
  assert.deepEqual(preference.options, [
    { code: 'fr', nativeName: 'Français' }, { code: 'en', nativeName: 'English' }, { code: 'es', nativeName: 'Español' },
    { code: 'de', nativeName: 'Deutsch' }, { code: 'it', nativeName: 'Italiano' }, { code: 'pt', nativeName: 'Português (Brasil)' },
  ]);
  assert.deepEqual(Object.keys(locales), ['fr', 'en', 'es'], 'the catalogue loaded at start does not change');
  assert.equal(preference.loading(), undefined, 'French: nothing to wait for');
  for (const code of ['fr', 'en', 'es']) assert.equal(createLocalePreference({ storage: memory({ 'lumen.locale': code }) }).loading(), undefined);
  // A test registry (other screens) keeps its own languages only.
  assert.deepEqual(createLocalePreference({ registry: { fr: locales.fr } }).options.map(({ code }) => code), ['fr']);
});

test('the device, the Android app or the account chooses them', () => {
  const auto = (languages) => createLocalePreference({ storage: memory(), languages }).locale;
  assert.deepEqual([['de-AT'], ['it-CH'], ['pt-BR'], ['pt-PT'], ['nl', 'de'], ['es-MX', 'de']].map(auto), ['de', 'it', 'pt', 'pt', 'de', 'es']);
  const app = browserLocalePreference({ storage: memory(), sessionStorage: memory(), navigator: { languages: ['fr-FR'] }, location: place('https://lumen.nopuna.fr/#lumen-app-language=it') });
  assert.equal(app.locale, 'it');
  const stored = browserLocalePreference({ storage: memory({ 'lumen.locale': 'de' }), sessionStorage: memory(), navigator: { languages: ['fr-FR'] }, location: place('https://lumen.nopuna.fr/') });
  assert.equal(stored.locale, 'de');
  assert.equal(stored.setMode('pt'), true);
  assert.equal(stored.locale, 'pt');
  assert.equal(stored.setMode('pt-PT'), false, 'no European Portuguese catalogue');
  const signedIn = createLocalePreference({ storage: memory(), languages: ['fr'] });
  signedIn.setAccount({ id: 'a', user_metadata: { [ACCOUNT_LOCALE_FIELD]: { mode: 'it', at: 5 } } });
  assert.equal(signedIn.locale, 'it', 'the choice made on another device');
});

test('loaded on demand: English without a warning while it loads, then the language', async () => {
  // A fresh copy of the module: nothing loaded yet in it.
  const fresh = await import('../src/ui/i18n.js?on-demand');
  const missing = [];
  const preference = fresh.createLocalePreference({ storage: memory({ 'lumen.locale': 'de' }) });
  assert.equal(preference.locale, 'de');
  const before = fresh.createTranslator({ locale: 'de', onMissing: (...entry) => missing.push(entry) });
  assert.equal(before.t('board.undo'), locales.en.messages['board.undo']);
  assert.deepEqual(missing, [], 'no warning per text before the catalogue is there');
  const loading = preference.loading();
  assert.equal(typeof loading?.then, 'function');
  assert.equal(fresh.loadLocale('de'), loading, 'one download per language');
  assert.equal(await loading, true);
  assert.equal(preference.loading(), undefined);
  assert.equal(preference.translator().t('board.undo'), PREPARED.de.messages['board.undo']);
  assert.equal(fresh.createTranslator({ locale: 'es' }).t('board.undo'), locales.es.messages['board.undo']);
});

test('an unreachable catalogue (offline before its first use) reads in English', async () => {
  const fresh = await import('../src/ui/i18n.js?offline');
  const preference = fresh.createLocalePreference({ storage: memory({ 'lumen.locale': 'it' }) });
  assert.equal(await fresh.loadLocale('it', () => Promise.reject(Error('offline'))), false);
  assert.equal(preference.loading(), undefined, 'no loop: English for this session');
  const missing = [];
  const { t } = fresh.createTranslator({ locale: 'it', onMissing: (...entry) => missing.push(entry) });
  assert.equal(t('board.undo'), locales.en.messages['board.undo']);
  assert.deepEqual(missing, []);
  assert.equal(fresh.publishedLocale(preference.locale), 'en');
  assert.equal(await fresh.loadLocale('pt', async () => ({ default: { 'board.undo': 'Voltar' } })), true);
  assert.equal(fresh.createTranslator({ locale: 'pt' }).t('board.undo'), 'Voltar');
});

test('the catalogues stay out of every player’s first download and offline copy', () => {
  // The same reading as sw.js (staticDependencies): quoted imports from the entry points.
  const patterns = [/(?:import|export)\s+(?:[^'";]*?\s+from\s*)?["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g];
  const visited = new Set(), pending = ['/src/main.js', '/src/ui/game-screen.js', '/src/ui/account-switch-boot.js'];
  while (pending.length) {
    const file = pending.shift();
    if (visited.has(file) || !/\.(js|mjs)$/.test(file)) { visited.add(file); continue; }
    visited.add(file);
    const source = fs.readFileSync('.' + file, 'utf8');
    for (const pattern of patterns) for (const [, target] of source.matchAll(pattern)) {
      if (!target.startsWith('.') && !target.startsWith('/')) continue;
      const resolved = new URL(target, 'https://lumen.test' + file).pathname;
      if (/^\/(src|content)\//.test(resolved)) pending.push(resolved);
    }
  }
  assert(visited.has('/src/ui/locales/es/board.js'));
  for (const code of NEW) {
    assert(!visited.has('/src/ui/locales/' + code + '.js'), code + ' would be downloaded by every player');
    assert(fs.existsSync('src/ui/locales/' + code + '.js'), code + ' is published with src/');
  }
  assert.match(fs.readFileSync('src/ui/i18n.js', 'utf8'), /import\(`\.\/locales\/\$\{code\}\.js`\)/);
  assert.match(fs.readFileSync('scripts/build-static.mjs', 'utf8'), /"src"/);
});

test('each catalogue displays every key it holds', () => {
  assert.deepEqual(Object.keys(PREPARED), NEW);
  assert.deepEqual(Object.keys(ON_DEMAND_LOCALES), NEW);
  for (const [code, { messages }] of Object.entries(PREPARED)) assert.deepEqual(preparedReport(code, messages, expected, reviewed).errors, []);
});

test('the check sees each kind of defect', () => {
  const source = { a: 'Quest {n}', b: { one: '{count} star', other: '{count} stars' }, c: 'Guardian placed', d: ' · earned' };
  const report = (messages) => preparedReport('de', messages, source, new Set());
  const good = { a: 'Quest {n}', b: { one: '{count} Stern', other: '{count} Sterne' }, c: 'Wächter gesetzt', d: ' · verdient' };
  assert.deepEqual(report(good).errors, []);
  assert.deepEqual(report(good).outdated, ['a', 'b', 'c', 'd']);
  for (const broken of [{ a: 'Quest' }, { a: ' ' }, { a: 'Quest {m}' }, { b: '{count} Sterne' }, { b: { other: '{count} Sterne' } }, { b: { one: '{count} Stern', other: 'Sterne' } }, { c: 'the Wächter' }, { d: 'verdient' }])
    assert.equal(report({ ...good, ...broken }).errors.length, 1, JSON.stringify(broken));
  assert.deepEqual(report({ ...good, c: 'Guardian gesetzt' }).terms, ['c']);
  const { a, ...partial } = good;
  assert.deepEqual(report({ ...partial, z: 'alt' }).missing.concat(report({ ...partial, z: 'alt' }).obsolete), ['a', 'z']);
});

test('variables, plurals, numbers and dates in each language; English for the rest', async () => {
  for (const code of NEW) await loadLocale(code);
  const missing = [], german = createTranslator({ locale: 'de-AT', onMissing: (...entry) => missing.push(entry) });
  assert.equal(german.number(12345.5), '12.345,5');
  assert.equal(createTranslator({ locale: 'it' }).number(12345.5), '12.345,5');
  assert.equal(createTranslator({ locale: 'pt' }).number(12345.5), '12.345,5');
  const day = Date.UTC(2026, 11, 30, 12);
  assert.match(german.date(day, { month: 'long', timeZone: 'UTC' }), /Dezember/);
  assert.match(createTranslator({ locale: 'it' }).date(day, { month: 'long', timeZone: 'UTC' }), /dicembre/);
  assert.match(createTranslator({ locale: 'pt' }).date(day, { month: 'long', timeZone: 'UTC' }), /dezembro/);
  const internal = Object.keys(locales.en.messages).find((key) => !Object.hasOwn(expected, key) && typeof locales.en.messages[key] === 'string' && !locales.en.messages[key].includes('{'));
  assert.equal(german.t(internal), locales.en.messages[internal], 'an untranslated text is read in English');
  assert.deepEqual(missing.at(-1), ['de', internal]);
  for (const code of NEW) {
    const { t } = createTranslator({ locale: code, onMissing() {} });
    const plural = Object.entries(PREPARED[code].messages).find(([, value]) => typeof value === 'object' && value.one && value.one !== value.other);
    assert.notEqual(t(plural[0], { count: 1 }).replace('1', '#'), t(plural[0], { count: 2 }).replace('2', '#'));
    assert.match(t('board.checkErrors', { count: 3 }), /\b3\b/);
    assert.doesNotMatch(t('board.checkErrors', { count: 3 }), /\{|\}/);
    // The word typed to erase one's data is the same in every language.
    const erase = Object.keys(locales.fr.messages).filter((key) => /SUPPRIMER/.test(JSON.stringify(locales.fr.messages[key])));
    assert(erase.length);
    for (const key of erase) assert.match(t(key), /SUPPRIMER/, code + ' · ' + key);
  }
});

test('nothing outside the game receives German, Italian or Portuguese', () => {
  for (const code of NEW) assert.equal(publishedLocale(code), 'en');
  assert.deepEqual(['fr', 'en', 'es', 'xx', undefined].map(publishedLocale), ['fr', 'en', 'es', 'fr', 'fr']);
  const screen = gameScreenSource();
  assert.match(screen, /const contentLocale=\(\)=>publishedLocale\(localePreference\?\.locale\?\?'fr'\);/);
  // Account mails (lumen-auth-mail), payment (lumen-stripe-checkout), notifications (p_locale),
  // share and circle links, manifest and legal links.
  assert.match(screen, /getLocale:\(\)=>contentLocale\(\),/);
  assert.match(screen, /startStripeCheckout\(\{[^}]*locale:contentLocale\(\)/);
  assert.match(screen, /createDailyPushClient\(\{\s*win:window,getOwner:[^\n]*locale:contentLocale,/);
  assert.match(screen, /createSocialPushClient\(\{win:window,getOwner:[^\n]*locale:contentLocale,/);
  assert.match(screen, /createShareDialog\(document,navigator,t,\{locale:contentLocale,/);
  assert.match(screen, /smartLinkUrl\(contentLocale\(\),\{challenge:id\}\)/);
  for (const [file, pattern] of [['src/persistence/cloud.js', /locale:hooks\.getLocale\?\.\(\)/], ['src/ui/daily-push.js', /p_locale:language/], ['src/ui/social-push.js', /p_locale:language/]])
    assert.match(fs.readFileSync(file, 'utf8'), pattern, file);
  // No other raw locale towards the server.
  const outward = [...screen.matchAll(/p_locale|getLocale:|startStripeCheckout\(/g)].length;
  assert.equal(outward, 2, 'a new outward locale needs publishedLocale and a line here');
  assert.match(fs.readFileSync('src/ui/v2-competition.js', 'utf8'), /dailyPresentation\(state\.day, publishedLocale\(locale\(\)\)\)/);
});
