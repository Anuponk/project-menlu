// #876 · Direct Google sign-in (Google Identity Services + signInWithIdToken), with
// Google and Supabase simulated: the switch, the nonce, the on-demand script, the
// official button, success, refusal, fallback, double tap, late answers, and the
// identity token staying out of every log, diagnostic and analytics call.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, webcrypto } from 'node:crypto';
import fs from 'node:fs';
import {
  GOOGLE_CLIENT_ID,
  GOOGLE_DIRECT_DEFAULT,
  GOOGLE_IDENTITY_SCRIPT,
  createGoogleDirect,
  createGoogleNonce,
  googleDirectEnabled,
  googleDirectSupported,
  loadGoogleIdentity,
} from '../src/ui/google-direct.js';
import { locales } from '../src/ui/i18n.js';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.synthetic-identity-token.signature';

const storage = (initial = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
};

function fakeWindow({ google = null } = {}) {
  const timers = [];
  return {
    google,
    crypto: webcrypto,
    TextEncoder,
    timers,
    setTimeout: (run) => timers.push(run),
    clearTimeout: () => {},
  };
}
function fakeDocument() {
  const scripts = [];
  return {
    scripts,
    head: { append: (node) => scripts.push(node) },
    createElement: () => ({
      remove() {
        this.removed = true;
      },
    }),
  };
}
// Google's object, as far as Lumen uses it.
function fakeGoogle() {
  const api = {
    inits: [],
    buttons: [],
    cancelled: 0,
    initialize: (options) => api.inits.push(options),
    renderButton: (host, options) => api.buttons.push({ host, options }),
    cancel: () => api.cancelled++,
    answer: (response, index = api.inits.length - 1) => api.inits[index].callback(response),
  };
  return api;
}
const fakeHost = () => ({
  clientWidth: 320,
  cleared: 0,
  replaceChildren() {
    this.cleared++;
  },
});

test('the switch ships off, and a recette device turns it on and off for itself', () => {
  assert.equal(GOOGLE_DIRECT_DEFAULT, false, 'off for every player');
  const localStorage = storage();
  assert.equal(googleDirectEnabled({ search: '', localStorage }), false);
  assert.equal(googleDirectEnabled({ search: '?googleDirect=1', localStorage }), true);
  assert.equal(googleDirectEnabled({ search: '', localStorage }), true, 'kept on that device');
  assert.equal(googleDirectEnabled({ search: '?googleDirect=0', localStorage }), false);
  assert.equal(googleDirectEnabled({ search: '', localStorage }), false, 'and removed');
  assert.equal(googleDirectEnabled({ search: '?googleDirect=yes', localStorage }), false);
  const broken = {
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('blocked');
    },
  };
  assert.equal(googleDirectEnabled({ search: '', localStorage: broken }), false);
  // A later general activation is one constant; a device can still opt out.
  assert.equal(googleDirectEnabled({ search: '', localStorage, defaultOn: true }), true);
  assert.equal(
    googleDirectEnabled({ search: '?googleDirect=0', localStorage, defaultOn: true }),
    false,
  );
});

test('without Web Crypto the direct sign-in is not offered', () => {
  assert.equal(googleDirectSupported(fakeWindow()), true);
  assert.equal(googleDirectSupported({ crypto: {} }), false);
  assert.equal(googleDirectSupported(null), false);
});

test('each attempt has its own nonce: SHA-256 for Google, raw value for Supabase', async () => {
  const a = await createGoogleNonce(webcrypto);
  const b = await createGoogleNonce(webcrypto);
  assert.match(a.raw, /^[0-9a-f]{64}$/, '256 random bits');
  assert.notEqual(a.raw, b.raw);
  assert.equal(a.hashed, createHash('sha256').update(a.raw).digest('hex'));
  assert.notEqual(a.hashed, a.raw);
});

test("Google's script is requested on demand only, once, and its absence is an error", async () => {
  const window = fakeWindow();
  const document = fakeDocument();
  assert.equal(document.scripts.length, 0, 'nothing before the player asks');
  const first = loadGoogleIdentity({ window, document });
  const second = loadGoogleIdentity({ window, document });
  assert.equal(document.scripts.length, 1, 'one script for two requests');
  assert.equal(document.scripts[0].src, GOOGLE_IDENTITY_SCRIPT);
  assert.equal(GOOGLE_IDENTITY_SCRIPT, 'https://accounts.google.com/gsi/client');
  const api = fakeGoogle();
  window.google = { accounts: { id: api } };
  document.scripts[0].onload();
  assert.equal(await first, api);
  assert.equal(await second, api);
  assert.equal(await loadGoogleIdentity({ window, document }), api);
  assert.equal(document.scripts.length, 1, 'already there: no second request');

  for (const fail of ['onerror', 'timeout', 'empty']) {
    const w = fakeWindow();
    const d = fakeDocument();
    const pending = loadGoogleIdentity({ window: w, document: d });
    if (fail === 'onerror') d.scripts[0].onerror();
    else if (fail === 'timeout') w.timers[0]();
    else d.scripts[0].onload();
    await assert.rejects(pending, /google_identity_unavailable/, fail);
    assert.equal(d.scripts[0].removed, true, 'the failed script is removed');
    void loadGoogleIdentity({ window: w, document: d }).catch(() => {});
    assert.equal(d.scripts.length, 2, 'a later tap may try again after ' + fail);
  }
});

function surface({ signIn, stale = () => false, google = fakeGoogle(), load } = {}) {
  const window = fakeWindow({ google: { accounts: { id: google } } });
  const calls = [];
  const states = [];
  const results = [];
  const direct = createGoogleDirect({
    window,
    document: fakeDocument(),
    stale,
    locale: () => 'es',
    load,
    signInWithToken: async (token, nonce) => {
      calls.push({ token, nonce });
      return signIn ? signIn(token, nonce) : { ok: true };
    },
  });
  const host = fakeHost();
  const open = () =>
    direct.open(host, {
      onState: (state) => states.push(state),
      onResult: (result) => results.push(result),
    });
  return { direct, google, host, calls, states, results, open };
}

test('success: the official button, then the token and the raw nonce to Supabase', async () => {
  const s = surface();
  assert.deepEqual(await s.open(), { ok: true });
  assert.deepEqual(s.states, ['loading', 'ready']);
  assert.equal(s.google.inits.length, 1);
  const init = s.google.inits[0];
  assert.equal(init.client_id, GOOGLE_CLIENT_ID);
  assert.match(GOOGLE_CLIENT_ID, /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
  assert.match(init.nonce, /^[0-9a-f]{64}$/);
  assert.equal(init.auto_select, false, 'never signs in without a tap');
  assert.equal(s.google.buttons.length, 1, "Google's own button");
  assert.equal(s.google.buttons[0].host, s.host);
  assert.equal(s.google.buttons[0].options.locale, 'es');
  assert.equal(s.google.buttons[0].options.text, 'continue_with');
  assert.equal(s.calls.length, 0, 'nothing is sent before Google answers');

  await s.google.answer({ credential: TOKEN });
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].token, TOKEN);
  assert.equal(
    createHash('sha256').update(s.calls[0].nonce).digest('hex'),
    init.nonce,
    'Supabase receives the raw value of the nonce Google received hashed',
  );
  assert.deepEqual(s.results, [{ ok: true }]);
  assert.deepEqual(s.states, ['loading', 'ready', 'verifying']);

  // The same answer delivered twice signs in once.
  await s.google.answer({ credential: TOKEN }, 0);
  assert.equal(s.calls.length, 1);
});

test('the player closes Google or gives nothing: no sign-in, no fallback forced', async () => {
  const s = surface();
  await s.open();
  // Closing Google's window sends nothing at all: the surface simply stays.
  assert.equal(s.calls.length, 0);
  assert.deepEqual(s.results, []);
  // An empty answer is a refusal; the next tap gets a new nonce.
  await s.google.answer({});
  assert.equal(s.calls.length, 0);
  assert.deepEqual(s.results, [{ ok: false, reason: 'credential' }]);
  assert.equal(s.google.inits.length, 2);
  assert.notEqual(s.google.inits[1].nonce, s.google.inits[0].nonce, 'one nonce per attempt');
});

test('Supabase refuses the token: bounded reason, new nonce, the surface stays usable', async () => {
  const s = surface({ signIn: async () => ({ ok: false, reason: 'id_token', detail: TOKEN }) });
  await s.open();
  await s.google.answer({ credential: TOKEN });
  assert.deepEqual(s.results, [{ ok: false, reason: 'id_token' }], 'nothing but a reason');
  assert.equal(s.google.inits.length, 2);
  assert.equal(s.google.buttons.length, 2);
  const thrown = surface({
    signIn: async () => {
      throw Error(TOKEN);
    },
  });
  await thrown.open();
  await thrown.google.answer({ credential: TOKEN });
  assert.deepEqual(thrown.results, [{ ok: false, reason: 'id_token' }]);
});

test("Google's script unavailable or incomplete: the caller is told to fall back", async () => {
  const blocked = surface({ load: async () => Promise.reject(Error('blocked')) });
  assert.deepEqual(await blocked.open(), { ok: false, reason: 'script' });
  assert.equal(blocked.google.inits.length, 0);
  const partial = surface({ load: async () => ({ initialize() {} }) });
  assert.deepEqual(await partial.open(), { ok: false, reason: 'script' });
});

test('a double tap opens one surface', async () => {
  let release;
  const google = fakeGoogle();
  const s = surface({ google, load: () => new Promise((resolve) => (release = resolve)) });
  const first = s.open();
  assert.deepEqual(await s.open(), { ok: false, reason: 'busy' });
  release(google);
  assert.deepEqual(await first, { ok: true });
  assert.equal(google.inits.length, 1);
  assert.equal(google.buttons.length, 1);
});

test('the account changed or the dialog closed meanwhile: a late answer signs nobody in', async () => {
  let moved = false;
  const changed = surface({ stale: () => moved });
  await changed.open();
  moved = true;
  await changed.google.answer({ credential: TOKEN });
  assert.equal(changed.calls.length, 0, 'the token is not even sent');
  assert.deepEqual(changed.results, [{ ok: false, reason: 'stale' }]);

  const closed = surface();
  await closed.open();
  closed.direct.close(closed.host);
  assert.equal(closed.google.cancelled, 1);
  await closed.google.answer({ credential: TOKEN });
  assert.equal(closed.calls.length, 0);
  assert.deepEqual(closed.results, []);

  // Closed while Google's script was still loading.
  let release;
  const google = fakeGoogle();
  const slow = surface({ google, load: () => new Promise((resolve) => (release = resolve)) });
  const pending = slow.open();
  slow.direct.close(slow.host);
  release(google);
  assert.deepEqual(await pending, { ok: false, reason: 'stale' });
  assert.equal(google.inits.length, 0);
});

test('the identity token never reaches a log, a diagnostic or an analytics call', async () => {
  const seen = [];
  const original = { ...console };
  for (const level of ['log', 'info', 'warn', 'error', 'debug'])
    console[level] = (...args) => seen.push(args.map(String).join(' '));
  try {
    for (const signIn of [
      undefined,
      async () => ({ ok: false, reason: 'id_token' }),
      async () => {
        throw Error('refused ' + TOKEN);
      },
    ]) {
      const s = surface({ signIn });
      await s.open();
      await s.google.answer({ credential: TOKEN });
      seen.push(JSON.stringify(s.results), JSON.stringify(s.states));
    }
  } finally {
    Object.assign(console, original);
  }
  assert.ok(seen.length > 0);
  for (const line of seen) assert.ok(!line.includes('synthetic-identity-token'), line);

  // In the sources: the module and the cloud function log nothing, and the page
  // gives the result to its status line and to bounded analytics reasons only.
  const module = read('src/ui/google-direct.js');
  assert.doesNotMatch(module, /console\.|trackLumenEvent|localStorage\.setItem\([^D]/);
  const cloud = read('src/persistence/cloud.js');
  const start = cloud.indexOf('async function signInWithGoogleToken');
  const body = cloud.slice(start, cloud.indexOf('async function requestLumenAuthMail', start));
  assert.match(body, /auth\.signInWithIdToken\(\{provider:"google",token,nonce\}\)/);
  assert.doesNotMatch(body, /console\.|,error\}|error:/, 'no provider message leaves');
  assert.doesNotMatch(
    body,
    /signUp|linkIdentity|signInWithOAuth/,
    'no account creation or merge path',
  );
  const game = read('src/ui/game-screen.js');
  const from = game.indexOf('const googleDirect=createGoogleDirect');
  const wiring = game.slice(
    from,
    game.indexOf('async function acceptAccountOfferByRedirect', from),
  );
  assert.doesNotMatch(wiring, /console\./);
  for (const event of wiring.match(/trackLumenEvent\([^)]*\)/g) ?? [])
    assert.doesNotMatch(event, /token|nonce|credential/, event);
});

test('the redirect sign-in is kept as it was, as the fallback and as the default', () => {
  const cloud = read('src/persistence/cloud.js');
  assert.match(
    cloud,
    /auth\.signInWithOAuth\(\{provider:"google",options:\{redirectTo:target\}\}\)/,
    'the existing OAuth call is unchanged',
  );
  const game = read('src/ui/game-screen.js');
  assert.match(
    game,
    /async function acceptAccountOffer\(\)\{if\(googleDirectEnabled\(\{search:location\.search,localStorage\}\)&&googleDirectSupported\(window\)&&await openGoogleDirect\(\)\)return;return acceptAccountOfferByRedirect\(\)\}/,
    'switch off, unsupported or script missing: the redirect path runs',
  );
  assert.match(game, /fallback\.onclick=acceptAccountOfferByRedirect/, 'offered to the player too');
  const html = read('index.html');
  assert.doesNotMatch(html, /accounts\.google\.com/, 'no Google script in the page itself');
  assert.match(html, /id="accountGoogleDirect"[^>]*hidden/);
});

test('every text of the direct sign-in exists in the three languages', () => {
  const keys = [
    'account.googleLoading',
    'account.googleChoose',
    'account.googleFailed',
    'account.googleFallback',
  ];
  for (const locale of ['fr', 'en', 'es'])
    for (const key of keys) assert.ok(locales[locale].messages[key], locale + ' ' + key);
});
