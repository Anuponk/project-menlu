// #1507: where a player comes from (attribution) and where a shared link leads (smart link).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FIRST_TOUCH_KEY,
  PENDING_CONTEXT_KEY,
  PENDING_CONTEXT_MS,
  acquisitionSource,
  campaignCode,
  captureFirstTouch,
  markLogicInteraction,
  createAttributionSender,
  fromPlayReferrer,
  fromReferrer,
  insideLumenApp,
  rememberPendingLink,
  storeReferrer,
  takePendingLink,
} from '../src/analytics/attribution.js';
import { inAppBrowser, mountSmartLink, pageRoute, smartRoute } from '../src/acquisition/smart-link.js';
import { dailyDestination } from '../src/acquisition/daily-link.js';
import { mountPublicPage } from '../src/landing/acquisition.js';
import { gameScreenSource } from './game-screen-source.mjs';
import { ACQUISITION_ENTRIES, ACQUISITION_METHODS, ACQUISITION_PLATFORMS, ACQUISITION_SOURCES } from '../src/analytics/attribution.js';
import { acquisitionPeriod, buildAcquisitionModel, renderAcquisitionSources } from '../src/ui/analytics-acquisition-sources.js';
import { inviteShareUrlFor, playerShareUrlFor, smartLinkUrl } from '../src/analytics/acquisition.js';

const SITE = 'https://lumen.nopuna.fr';
const ID = '00000000-0000-4000-8000-000000001507';
const UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36',
  facebook: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/540.0.0;]',
  instagram: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0 Mobile Safari/537.36 Instagram 400.0.0 Android',
  linkedin: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0 Mobile Safari/537.36 [LinkedInApp]',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  iphoneFacebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/540.0]',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36',
};
const memory = (values = {}) => {
  const map = new Map(Object.entries(values));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
};
function browser(path, { ua = UA.desktop, referrer = '', storage = memory(), session = memory(), touch = 0, webdriver = false } = {}) {
  const win = {
    navigator: { userAgent: ua, maxTouchPoints: touch, webdriver },
    document: { referrer },
    localStorage: storage,
    sessionStorage: session,
    matchMedia: () => ({ matches: false }),
    moved: [],
  };
  const url = new URL(path, SITE);
  win.location = { href: url.href, search: url.search, hash: url.hash, pathname: url.pathname, origin: url.origin, replace: (to) => win.moved.push(to) };
  return win;
}
const touchOf = (win, options = {}) => captureFirstTouch({ win, ...options })?.touch;
const now = Date.parse('2026-12-26T10:00:00Z');

// ---- Sources: named only with a proof ----
for (const [code, source] of [['fb', 'facebook'], ['Facebook', 'facebook'], ['facebook_daily', 'facebook'], ['ig', 'instagram'], ['in', 'linkedin'], ['tt', 'tiktok'], ['wa', 'whatsapp'], ['invite', 'player_invite'], ['newsletter', 'other']])
  assert.equal(acquisitionSource(code), source, code);
for (const bad of ['', null, 'unknown?', 'a@b.fr', 'https://x.test/?a=b', '0612345678901', 'x'.repeat(80)]) assert.equal(acquisitionSource(bad), null, String(bad));
assert.equal(campaignCode('Noël 2026'), null);
assert.equal(campaignCode('Avent 2026'), 'avent_2026');
{
  const tagged = touchOf(browser('/go/?s=fb&c=noel&p=post-1&fbclid=SECRET', { referrer: 'https://l.instagram.com/' }), { entry: 'smart_link', now });
  assert.deepEqual(tagged, {
    source: 'facebook', medium: 'social', campaign: 'noel', content: 'post-1', domain: null, method: 'tagged_link', confidence: 'high',
    at: '2026-12-26T10:00:00.000Z', platform: 'desktop', entry: 'smart_link', destination: 'web',
  }, 'a tagged link wins over the referrer; the click identifier is not kept');
  // Two publications of the same campaign stay apart.
  assert.equal(touchOf(browser('/?utm_source=facebook&utm_medium=paid&utm_campaign=noel&utm_content=post-2')).content, 'post-2');
  for (const [referrer, source, domain] of [
    ['https://l.facebook.com/l.php?u=PRIVATE', 'facebook', null],
    ['https://www.linkedin.com/feed/', 'linkedin', null],
    ['https://www.google.fr/', 'google_search', null],
    ['https://www.google.co.uk/search?q=PRIVATE', 'google_search', null],
    ['android-app://com.linkedin.android/', 'linkedin', null],
    ['android-app://com.google.android.googlequicksearchbox/', 'google_search', null],
    ['android-app://com.whatsapp/', 'whatsapp', null],
    ['https://www.jeux-logique.example/avis/lumen?user=PRIVATE', 'website', 'jeux-logique.example'],
  ]) {
    const t = touchOf(browser('/', { referrer }));
    assert.deepEqual([t.source, t.domain, t.method, t.confidence], [source, domain, 'referrer', 'medium'], referrer);
    assert.doesNotMatch(JSON.stringify(t), /PRIVATE|https?:/);
  }
  for (const referrer of ['', 'https://nopuna.fr/', SITE + '/decouvrir.html', 'android-app://com.example.browser/', 'https://192.168.0.1/', 'malformed'])
    assert.deepEqual([touchOf(browser('/', { referrer })).source, touchOf(browser('/', { referrer })).confidence], ['unknown', 'none'], referrer);
  // The in-app browser alone proves nothing.
  assert.equal(touchOf(browser('/', { ua: UA.facebook })).source, 'unknown');
  assert.equal(fromReferrer('https://google.com.phishing.example/', SITE).source, 'website');
}
// ---- Google Play's own answer after an install ----
{
  assert.equal(fromPlayReferrer('utm_source=google-play&utm_medium=organic').source, 'google_play');
  assert.equal(fromPlayReferrer('utm_source=facebook&utm_medium=social&utm_campaign=noel&utm_content=p1').campaign, 'noel');
  for (const nothing of ['', null, 'utm_source=(not%20set)&utm_medium=(not%20set)', 'x'.repeat(600)]) assert.equal(fromPlayReferrer(nothing), null);
  const launch = (raw) => '/#lumen-app-language=fr&lumen-native=1.1.0+20&lumen-referrer=' + encodeURIComponent(raw);
  const t = touchOf(browser(launch('utm_source=instagram&utm_medium=social&utm_campaign=noel')), { app: true });
  assert.deepEqual([t.source, t.method, t.platform, t.destination], ['instagram', 'play_referrer', 'android_app', 'google_play']);
  // It completes an origin that was unknown, never a proven one.
  const storage = memory();
  captureFirstTouch({ win: browser('/', { storage }), now });
  assert.equal(captureFirstTouch({ win: browser(launch('utm_source=linkedin'), { storage }), app: true }).touch.source, 'linkedin');
  assert.equal(captureFirstTouch({ win: browser(launch('utm_source=facebook'), { storage }), app: true }).touch.source, 'linkedin');
}
// ---- The first arrival is the one kept ----
{
  const storage = memory();
  captureFirstTouch({ win: browser('/go/?s=fb', { storage }), now });
  assert.equal(captureFirstTouch({ win: browser('/go/?s=in', { storage }), now: now + 1e9 }).touch.source, 'facebook', 'a return through another channel');
  // A device already in use before this measurement: no invented origin.
  for (const key of ['lumenProgressV1', 'sb-x-auth-token', 'lumenGuestAuthV1', 'lumenIntroPresentedV1'])
    assert.deepEqual(captureFirstTouch({ win: browser('/go/?s=fb', { storage: memory({ [key]: '1' }) }) }), { v: 1, before: true }, key);
  assert.equal(touchOf(browser('/?challenge=' + ID)).source, 'challenge');
  assert.equal(touchOf(browser('/?challenge=' + ID)).entry, 'challenge_link');
  assert.doesNotMatch(JSON.stringify(touchOf(browser('/?challenge=' + ID))), new RegExp(ID), 'the challenge itself is not kept');
  // Opposition, automation, refused storage: nothing.
  const refused = memory({ lumenAudienceOptOutV1: '1', [FIRST_TOUCH_KEY]: '{"v":1}' });
  assert.equal(captureFirstTouch({ win: browser('/go/?s=fb', { storage: refused }) }), null);
  assert.equal(refused.getItem(FIRST_TOUCH_KEY), null);
  assert.equal(captureFirstTouch({ win: browser('/go/?s=fb', { webdriver: true }) }), null);
  const blocked = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); }, removeItem() {}, length: 0, key: () => null };
  assert.doesNotThrow(() => pageRoute({ win: browser('/go/?s=fb', { storage: blocked }), entry: 'smart_link', locale: 'fr' }));
}
// ---- Where the smart link leads ----
const go = (path, options) => {
  const win = browser(path, options);
  return { win, route: pageRoute({ win, entry: 'smart_link', locale: 'fr' }) };
};
{
  const store = (referrer) => 'https://play.google.com/store/apps/details?id=com.nopuna.lumen&referrer=' + encodeURIComponent(referrer);
  const { route } = go('/go/?s=fb&c=noel&p=post-1', { ua: UA.chrome });
  assert.equal(route.store, store('utm_source=facebook&utm_medium=social&utm_campaign=noel&utm_content=post-1'));
  assert.equal(route.redirect, route.app, 'Chrome: the application, else its store page');
  assert.ok(route.app.startsWith('intent://lumen.nopuna.fr/#Intent;scheme=https;package=com.nopuna.lumen;S.browser_fallback_url=https%3A%2F%2Fplay.google.com'));
  for (const ua of [UA.facebook, UA.instagram, UA.linkedin]) {
    assert.equal(inAppBrowser(ua), true);
    const embedded = go('/go/?s=fb&c=noel&p=post-1', { ua }).route;
    assert.equal(embedded.redirect, embedded.store, 'no intent: address inside another application');
    assert.equal(embedded.android, embedded.store);
    assert.ok(embedded.app.startsWith('intent:'), 'the application stays one tap away');
  }
  // iPhone and computers: the web, embedded browser or not.
  for (const ua of [UA.iphone, UA.iphoneFacebook, UA.desktop, UA.linux]) assert.equal(go('/go/?s=fb&c=noel', { ua }).route.redirect, '/', ua);
  assert.equal(go('/go/?s=invite', { ua: UA.iphone }).route.redirect, '/decouvrir.html?utm_source=player_invite&utm_medium=referral');
  assert.equal(go('/go/?s=invite&to=friends', { ua: UA.iphone }).route.redirect, '/jeu-de-logique/?utm_source=player_invite&utm_medium=referral');
  assert.equal(go('/go/?to=daily', { ua: UA.iphone }).route.redirect, '/?daily=1&dailyLink=1');
  // A device that cannot be told apart chooses.
  const unsure = go('/go/?s=fb', { ua: UA.linux, touch: 5 }).route;
  assert.deepEqual([unsure.device, unsure.redirect], ['unsure', null]);
  // Someone already playing in this Android browser is not moved by force.
  const playing = go('/go/?s=fb', { ua: UA.chrome, storage: memory({ lumenProgressV1: '{}' }) }).route;
  assert.deepEqual([playing.device, playing.redirect, playing.playing], ['android', null, true]);
  // An arbitrary address never becomes a destination.
  for (const evil of ['/go/?challenge=https://evil.example', '/go/?to=//evil.example', '/go/?circle=../x', '/go/?challenge=' + ID + '%26x=1'])
    assert.equal(go(evil, { ua: UA.desktop }).route.redirect, '/', evil);
}
// ---- A challenge survives the installation ----
{
  const chrome = memory();
  const { route } = go('/go/?challenge=' + ID, { ua: UA.chrome, storage: chrome });
  assert.ok(route.app.startsWith('intent://lumen.nopuna.fr/?challenge=' + ID + '#Intent;'), 'installed: the challenge itself');
  const carried = new URL(route.store).searchParams.get('referrer');
  assert.equal(carried, 'utm_source=challenge&utm_medium=referral&lumen_to=challenge.' + ID);
  // Installed from Chrome: the application shares its storage, once and for a week.
  const later = { storage: chrome, now: Date.now() + 1000 };
  assert.equal(takePendingLink(later), '/?challenge=' + ID);
  assert.equal(takePendingLink(later), null, 'a single time');
  rememberPendingLink({ to: 'daily' }, { storage: chrome, now });
  assert.equal(takePendingLink({ storage: chrome, now: now + PENDING_CONTEXT_MS + 1 }), null, 'too late');
  // Installed from Facebook: Google Play's referrer carries it.
  assert.equal(takePendingLink({ storage: memory(), hash: '#lumen-native=1.1.0+20&lumen-referrer=' + encodeURIComponent(carried) }), '/?challenge=' + ID);
  assert.equal(takePendingLink({ storage: memory({ [PENDING_CONTEXT_KEY]: '{"v":1,"at":1,"to":"//evil"}' }), now: 2 }), null);
  assert.equal(storeReferrer({ params: new URLSearchParams('s=wa'), context: { to: 'daily' } }), 'utm_source=whatsapp&utm_medium=messaging&lumen_to=daily');
  assert.equal(storeReferrer({}), '', 'nothing known: Google Play reports its own source');
  // Inside the application a link opens its content, never the store.
  const session = memory();
  const inside = go('/go/?challenge=' + ID, { ua: UA.chrome, referrer: 'android-app://com.nopuna.lumen/', session }).route;
  assert.deepEqual([inside.device, inside.redirect], ['inside', '/?challenge=' + ID]);
  assert.equal(session.getItem('lumenAndroidAppV1'), '1', 'the game knows it runs in the application');
  assert.equal(insideLumenApp(browser('/', { referrer: 'android-app://com.whatsapp/' })), false);
  assert.equal(insideLumenApp(browser('/', { referrer: 'android-app://com.nopuna.lumen/' })), true);
  assert.equal(insideLumenApp(browser('/#lumen-native=1.1.0+20')), true);
}
// ---- The page: one automatic move, then buttons ----
const node = () => ({ hidden: false, href: '', textContent: '', dataset: {} });
function page(locale = 'fr') {
  const parts = Object.fromEntries(['store', 'open', 'web', 'resume', 'store-note', 'open-line', 'resume-line', 'web-line'].map((n) => [n, node()]));
  return { parts, dataset: { locale }, querySelector: (q) => parts[/data-smart="([^"]+)"/.exec(q)[1]] };
}
{
  const session = memory(), storage = memory();
  const first = browser('/go/?s=fb', { ua: UA.chrome, session, storage });
  const root = page();
  mountSmartLink(root, { win: first });
  assert.equal(first.moved.length, 1);
  assert.deepEqual([root.parts['web-line'].hidden, root.parts['open-line'].hidden, root.parts['resume-line'].hidden], [true, false, true], 'no web play on Android');
  assert.match(root.parts.store.href, /^https:\/\/play\.google\.com/, 'the badge opens Google Play');
  assert.equal(root.parts.open.href, first.moved[0]);
  const back = browser('/go/?s=fb', { ua: UA.chrome, session, storage });
  mountSmartLink(page(), { win: back });
  assert.equal(back.moved.length, 0, 'coming back shows the buttons: no loop');
  const known = page();
  mountSmartLink(known, { win: browser('/go/?s=fb', { ua: UA.chrome, storage: memory({ lumenProgressV1: '{}' }) }) });
  assert.equal(known.parts['resume-line'].hidden, false, 'an existing session stays reachable');
}
// ---- Public pages on Android: the badge first, its arrows decorative ----
{
  const element = (tag) => {
    const classes = new Set();
    return { tag, children: [], attributes: {}, classList: { add: (...names) => names.forEach((n) => classes.add(n)) }, classes,
      setAttribute(k, v) { this.attributes[k] = v; }, append(...nodes) { this.children.push(...nodes); } };
  };
  const link = (href) => ({ href, textContent: 'Jouer', closest() { return this; }, replaceWith(node) { this.replaced = node; } });
  const build = () => {
    const parts = { first: link(SITE + '/'), other: link(SITE + '/comment-jouer.html'), last: link(SITE + '/'), store: link('https://play.google.com/store/apps/details?id=com.nopuna.lumen') };
    return { ...parts, documentElement: { lang: 'fr' }, createElement: element, querySelectorAll: (q) => (q === 'a.play' ? [parts.first, parts.other, parts.last] : [parts.store]) };
  };
  const labels = { label: 'Télécharger sur Google Play', title: 'Téléchargez LUMEN gratuitement' };
  for (const ua of [UA.desktop, UA.iphone, UA.iphoneFacebook]) {
    const doc = build();
    mountPublicPage(doc, browser('/comment-jouer.html', { ua }), 'learning_pages', labels);
    assert.deepEqual([doc.first.href, doc.first.replaced, doc.last.textContent], [SITE + '/', undefined, 'Jouer'], ua);
  }
  for (const ua of [UA.chrome, UA.facebook, UA.instagram]) {
    const doc = build();
    mountPublicPage(doc, browser('/comment-jouer.html?utm_source=facebook', { ua }), 'learning_pages', labels);
    const [title, row] = doc.first.replaced.children;
    assert.equal(title.textContent, 'Téléchargez LUMEN gratuitement');
    const [start, badge, end] = row.children;
    assert.match(badge.href, /^https:\/\/play\.google\.com.*facebook/, 'the badge always opens Google Play');
    assert.deepEqual([badge.children[0].src, badge.children[0].alt], ['/src/landing/google-play-fr.png', 'Télécharger sur Google Play']);
    for (const arrow of [start, end]) assert.deepEqual([arrow.tag, arrow.attributes, arrow.children], ['span', { 'aria-hidden': 'true' }, []], 'decorative only');
    assert.deepEqual([doc.last.textContent, doc.last.href, doc.store.href], ['Télécharger sur Google Play', badge.href, badge.href]);
    assert.equal(doc.other.href, SITE + '/comment-jouer.html');
  }
  const css = fs.readFileSync('src/landing/play-callout.css', 'utf8');
  assert.match(css, /\.play-arrow\{[^}]*pointer-events:none/);
  const [still, moving] = css.split('@media (prefers-reduced-motion:no-preference)');
  assert.doesNotMatch(still, /animation:/, 'still by default');
  assert.equal((moving.match(/animation:play-arrow-(?:start|end) 2s ease-in-out 3\}/g) || []).length, 2, 'three cycles of two seconds, then still');
  for (const [file, title] of [['decouvrir.html', 'Téléchargez LUMEN gratuitement'], ['discover.html', 'Download LUMEN for free'], ['descubrir.html', 'Descarga LUMEN gratis'], ['go/index.html', 'Téléchargez LUMEN gratuitement'], ['jeu-de-logique/index.html', 'Téléchargez LUMEN gratuitement'], ['constellations/en.html', 'Download LUMEN for free'], ['como-jugar.html', 'Descarga LUMEN gratis']]) {
    const html = fs.readFileSync(file, 'utf8');
    assert.ok(html.includes(title) && html.includes('/src/landing/play-callout.css'), file);
  }
}
// ---- One call, once ----
{
  const storage = memory(), calls = [];
  let answer = { data: true, error: null };
  const client = { rpc: async (name, args) => (calls.push({ name, args }), answer) };
  const sender = createAttributionSender({ storage, platform: () => 'android_app' });
  assert.equal(await sender.send(client), false, 'nothing noted');
  captureFirstTouch({ win: browser('/go/?s=fb&c=noel&p=post-1', { storage }), now });
  assert.equal(await sender.send(null), false, 'no identity: it waits');
  answer = { data: null, error: { message: 'offline' } };
  assert.equal(await sender.send(client), false);
  answer = { data: true, error: null };
  assert.equal(await sender.send(client), true);
  assert.equal(await sender.send(client), false, 'never twice');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].name, 'lumen_acquisition_first_touch');
  assert.equal(calls[1].args.p_touch.opened_platform, 'android_app');
  sender.forget();
  assert.equal(storage.getItem(FIRST_TOUCH_KEY), null);
}
// ---- What players share ----
assert.equal(playerShareUrlFor('en-GB'), SITE + '/go/en/?s=share');
assert.equal(inviteShareUrlFor('de'), SITE + '/go/?s=invite');
assert.equal(smartLinkUrl('es', { challenge: ID }), SITE + '/go/es/?challenge=' + ID);
assert.equal(dailyDestination('2026-12-26', { today: '2026-12-26', search: '?utm_source=facebook_daily&utm_content=defi_2026-12-26&token=x' }).href, '/?daily=1&dailyLink=1&utm_source=facebook_daily&utm_content=defi_2026-12-26');
// ---- Static pages: both choices without JavaScript, Google Play first ----
for (const file of ['go/index.html', 'go/en/index.html', 'go/es/index.html']) {
  const html = fs.readFileSync(file, 'utf8');
  assert.ok(html.indexOf('play.google.com') < html.indexOf('data-smart="web"'), file);
  assert.match(html, /iPhone/);
  assert.match(html, /property="og:image"/);
  assert.doesNotMatch(html, /og:url|rel="canonical"/, 'the shared address keeps its campaign and its challenge');
}
// ---- The database accepts exactly the closed lists of the client ----
{
  const sql = fs.readFileSync('supabase/migrations/20261227090000_acquisition_1507.sql', 'utf8').replace(/\s+/g, '');
  for (const [column, list] of [['source', ACQUISITION_SOURCES], ['method', ACQUISITION_METHODS], ['platform', ACQUISITION_PLATFORMS], ['entry', ACQUISITION_ENTRIES]])
    assert.ok(sql.includes(column + "in('" + list.join("','") + "')"), column);
}
// ---- The game: noted before anything writes, sent once, opposition respected ----
{
  const source = gameScreenSource();
  assert.ok(source.indexOf('captureFirstTouch({win:window,app})') < source.indexOf('claimFirstWelcome(localStorage'), 'before the first welcome');
  assert.match(source, /if\(qaActive\|\|authSessionPending\|\|!lumenSupabase\)return;\s*await acquisition\.send/);
  assert.match(source, /guestJourney\.forget\(\);acquisition\.forget\(\)/);
  assert.match(source, /offer\.url=challengeShareUrl\(id\)/);
  assert.match(source, /setupCircles\(\{t,client:circleClient,baseUrl:/);
}
// ---- Cockpit: counts, denominators, the unknown origin apart ----
{
  assert.deepEqual(acquisitionPeriod(7, Date.parse('2026-12-31T23:30:00Z')), { from: '2026-12-26', to: '2027-01-01' });
  assert.equal(buildAcquisitionModel(null).available, false);
  const line = (key, players, more = {}) => ({ key, players, q1: 6, q6: 3, q7: 2, guests: players, converted: 1, d1Due: 9, d1Returned: 3, d7Due: 0, d7Returned: 0, ...more });
  const data = { from: '2026-12-01', to: '2026-12-26', measuredSince: '2026-12-26T10:00:00Z', total: line(null, 20), unmeasured: 4, groups: { source: [line('unknown', 12), line('facebook', 8, { d1Due: 8 })] } };
  const m = buildAcquisitionModel(data);
  assert.deepEqual(m.total.q1, { count: 6, of: 20, rate: 30 });
  assert.deepEqual(m.groups.source[1].q1, { count: 6, of: 8, rate: null }, 'no rate on a handful');
  assert.deepEqual(m.total.d7, { count: 0, of: 0, rate: null }, 'an unfinished window is not a loss');
  const host = { innerHTML: '', querySelectorAll: () => [], querySelector: () => ({ addEventListener() {} }) };
  renderAcquisitionSources(host, { data, filters: { source: '<img>' } });
  assert.ok(host.innerHTML.indexOf('Facebook') < host.innerHTML.lastIndexOf('Origine inconnue'));
  assert.doesNotMatch(host.innerHTML, /<img>|admin\.activity/);
  renderAcquisitionSources(host, { failed: true });
  assert.match(host.innerHTML, /data-aq-days="7"/, 'the choices stay reachable after a failure');
}
// #1526: one bounded first-touch record, no guest/network action.
{
  const win = browser('/jeu-de-logique/');
  markLogicInteraction(win);
  assert.equal(touchOf(win).logic_demo_started, false);
  assert.equal(touchOf(win).logic_cta_clicked, false);
  markLogicInteraction(win, 'started');
  markLogicInteraction(win, 'started');
  markLogicInteraction(win, 'cta');
  const held = touchOf(win);
  assert.equal(held.logic_demo_started, true);
  assert.equal(held.logic_cta_clicked, true);
  let payload;
  await createAttributionSender({storage: win.localStorage}).send({rpc: async (_,p) => {payload=p;return {error:null};}});
  assert.equal(payload.p_touch.logic_demo_started,true);
  assert.equal(payload.p_touch.logic_cta_clicked,true);
  const old = browser('/');
  touchOf(old);
  markLogicInteraction(old,'started');
  assert.equal(touchOf(old).logic_demo_started,undefined,'never reassign first arrival');
  const privacy = browser('/jeu-de-logique/');
  privacy.navigator.globalPrivacyControl=true;
  markLogicInteraction(privacy,'cta');
  assert.equal(privacy.localStorage.getItem(FIRST_TOUCH_KEY),null);
  const model=buildAcquisitionModel({groups:{},logicPage:{arrivals:3,observed:2,demoStarted:1,ctaClicked:1,gameStarted:2}});
  assert.deepEqual(model.logicPage,{arrivals:3,observed:2,demoStarted:1,ctaClicked:1,gameStarted:2});
}
console.log('acquisition #1507/#1526: ok');
