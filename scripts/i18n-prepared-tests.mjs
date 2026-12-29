// #1530 · Les langues préparées sont saines, se replient sur l'anglais et ne partent pas
// en production.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  browserLocalePreference, createLocalePreference, createTranslator, locales, preparedLanguagesRequested, publishedLocale, registerPreparedLocale,
} from '../src/ui/i18n.js';
import { expectedMessages, preparedReport } from './i18n-prepared.mjs';

const place = (href) => new URL(href);
const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
};
const options = () => createLocalePreference({ storage: memory() }).options.map(({ code }) => code);

test('without the test mode, the game only knows the published languages', () => {
  assert.deepEqual(options(), ['fr', 'en', 'es']);
  const german = browserLocalePreference({ storage: memory({ 'lumen.locale': 'de' }), sessionStorage: memory(), navigator: { languages: ['de-DE'] }, location: place('https://lumen.nopuna.fr/') });
  assert.equal(german.locale, 'fr');
  assert.equal(german.setMode('de'), false);
});

test('the test mode opens on a local server only', () => {
  const asked = (href, sessionStorage = memory()) => preparedLanguagesRequested({ location: place(href), sessionStorage });
  assert.equal(asked('https://lumen.nopuna.fr/?langues=recette'), false);
  assert.equal(asked('https://localhost.example.com/?langues=recette'), false);
  assert.equal(asked('https://lumen.nopuna.fr/', memory({ lumenPreparedLanguages: 'recette' })), false);
  assert.equal(asked('http://127.0.0.1:8000/'), false);
  const tab = memory();
  assert.equal(asked('http://127.0.0.1:8000/?langues=recette', tab), true);
  assert.equal(asked('http://127.0.0.1:8000/', tab), true, 'kept for the tab');
  assert.equal(asked('http://127.0.0.1:8000/?langues=non', tab), false);
  assert.equal(asked('http://127.0.0.1:8000/', tab), false);
});

test('no published file contains or caches the prepared languages', () => {
  const published = [...fs.readdirSync('scripts').filter((name) => /^o2switch-.*\.sh$/.test(name)).map((name) => 'scripts/' + name), 'scripts/build-static.mjs', 'scripts/pack-staging.mjs', 'sw.js'];
  for (const file of published) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /recette\/|["'\s]recette["'\s]/, file);
  // sw.js downloads every quoted import of the shell: an absent file would break the install.
  assert.doesNotMatch(fs.readFileSync('src/main.js', 'utf8'), /["'][^"'\n]*recette\//);
  for (const file of fs.readdirSync('src', { recursive: true }).filter((name) => name.endsWith('.js') && name !== 'main.js'))
    assert.doesNotMatch(fs.readFileSync('src/' + file, 'utf8'), /import[^\n]*recette\//, file);
});

const { PREPARED, installPreparedLocales } = await import('../recette/langues/index.js');
const expected = await expectedMessages();
const reviewed = JSON.parse(fs.readFileSync('scripts/i18n-prepared-review.json', 'utf8'));

test('each prepared catalogue displays every key it holds', () => {
  assert.deepEqual(Object.keys(PREPARED), ['de', 'it', 'pt']);
  for (const [code, { messages }] of Object.entries(PREPARED)) assert.deepEqual(preparedReport(code, messages, expected, reviewed).errors, []);
});

test('the check sees each kind of defect', () => {
  const source = { a: 'Quest {n}', b: { one: '{count} star', other: '{count} stars' }, c: 'Guardian placed', d: ' · earned' };
  const report = (messages) => preparedReport('de', messages, source, {});
  const good = { a: 'Quest {n}', b: { one: '{count} Stern', other: '{count} Sterne' }, c: 'Wächter gesetzt', d: ' · verdient' };
  assert.deepEqual(report(good).errors, []);
  assert.deepEqual(report(good).outdated, ['a', 'b', 'c', 'd']);
  for (const broken of [{ a: 'Quest' }, { a: ' ' }, { a: 'Quest {m}' }, { b: '{count} Sterne' }, { b: { other: '{count} Sterne' } }, { b: { one: '{count} Stern', other: 'Sterne' } }, { c: 'the Wächter' }, { d: 'verdient' }])
    assert.equal(report({ ...good, ...broken }).errors.length, 1, JSON.stringify(broken));
  assert.deepEqual(report({ ...good, c: 'Guardian gesetzt' }).terms, ['c']);
  const { a, ...partial } = good;
  assert.deepEqual(report({ ...partial, z: 'alt' }).missing.concat(report({ ...partial, z: 'alt' }).obsolete), ['a', 'z']);
});

test('in test mode: six languages, plurals, numbers, English fallback', () => {
  const spanish = () => createTranslator({ locale: 'es' }).t('board.undo'), published = spanish();
  installPreparedLocales();
  assert.deepEqual(options(), ['fr', 'en', 'es', 'de', 'it', 'pt']);
  assert.deepEqual(Object.keys(locales), ['fr', 'en', 'es'], 'the published registry does not change');
  assert.equal(spanish(), published);
  assert.throws(() => registerPreparedLocale('fr', { nativeName: 'x', messages: {} }));

  const missing = [], german = createTranslator({ locale: 'de-AT', onMissing: (...entry) => missing.push(entry) });
  assert.equal(german.number(12345.5), '12.345,5');
  const internal = Object.keys(locales.en.messages).find((key) => !Object.hasOwn(expected, key) && typeof locales.en.messages[key] === 'string' && !locales.en.messages[key].includes('{'));
  assert.equal(german.t(internal), locales.en.messages[internal], 'an untranslated text is read in English');
  assert.deepEqual(missing.at(-1), ['de', internal]);
  for (const code of ['de', 'it', 'pt']) {
    assert.equal(publishedLocale(code), 'en');
    const plural = Object.entries(PREPARED[code].messages).find(([, value]) => typeof value === 'object' && value.one && value.one !== value.other);
    const { t } = createTranslator({ locale: code, onMissing() {} });
    assert.notEqual(t(plural[0], { count: 1 }).replace('1', '#'), t(plural[0], { count: 2 }).replace('2', '#'));
  }
  assert.deepEqual(['fr', 'en', 'es', 'xx'].map(publishedLocale), ['fr', 'en', 'es', 'fr']);
  assert.equal(createLocalePreference({ storage: memory(), languages: ['pt-BR'] }).locale, 'pt');
});
