// #1507: the one link to share, https://lumen.nopuna.fr/go/ (docs/ACQUISITION_1507.md).
//   /go/?s=fb&c=noel&p=post-1     a campaign, or the usual utm_* names
//   /go/?challenge=<id>           a challenge between friends
//   /go/?to=daily                 the Défi du jour
//
// Android: the installed application, else its Google Play page. iPhone and computers: the
// web. A device that cannot be told apart gets both choices, Google Play first. A page
// moves on by itself at most once: coming back always shows the buttons.
import { installationChannel, PLAY_STORE_URL } from '../ui/install-request.js';
import { campaignUrl, discoveryUrlFor, friendsPageFor } from '../analytics/acquisition.js';
import {
  LUMEN_PACKAGE,
  captureFirstTouch,
  contextHref,
  deviceHasPlayed,
  linkContext,
  rememberPendingLink,
  storeReferrer,
} from '../analytics/attribution.js';
import { audienceOptedOut } from '../analytics/audience.js';
import { createInviteReceiver } from './invite-code.js';

const SITE_HOST = 'lumen.nopuna.fr';
const TRIED_KEY = 'lumenSmartLinkTriedV1';
// Browsers inside other applications: an intent: address ends there on an error page.
const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|LinkedInApp|musical_ly|BytedanceWebview|TikTok|Snapchat|Pinterest|Twitter|Line\/|; wv\)/i;

export const playStoreUrl = (referrer = '') => PLAY_STORE_URL + (referrer ? '&referrer=' + encodeURIComponent(referrer) : '');
export const inAppBrowser = (userAgent) => IN_APP.test(String(userAgent || ''));
// Opens the application when it is installed; the browser follows the store page otherwise.
export function openAppUrl(path, storeUrl) {
  return (
    'intent://' + SITE_HOST + path + '#Intent;scheme=https;package=' + LUMEN_PACKAGE +
    ';S.browser_fallback_url=' + encodeURIComponent(storeUrl) + ';end'
  );
}

export function smartDevice(win) {
  const channel = installationChannel(win);
  if (channel === 'installed' || channel === 'android-pwa') return 'inside';
  if (channel === 'play') return 'android';
  const { userAgent = '', maxTouchPoints = 0 } = win.navigator;
  // « Desktop site » on an Android phone: a Linux computer with a touch screen.
  return /Linux/i.test(userAgent) && !/CrOS/i.test(userAgent) && maxTouchPoints > 1 ? 'unsure' : 'web';
}

function webDestination(context, params, locale) {
  const direct = contextHref(context);
  if (direct) return direct;
  const code = params.get('utm_source') ?? params.get('s');
  const player = { invite: 'player_invite', player_invite: 'player_invite', share: 'player_share', player_share: 'player_share' }[code];
  const page = (url, source) => campaignUrl(url, source).slice(new URL(url).origin.length);
  if (context?.to === 'friends') return page(friendsPageFor(locale), player ?? 'player_invite');
  // An invitation presents the game first; a campaign opens it. No parameter there: a
  // first visit keeps its welcome, the origin is already noted on this device.
  return player ? page(discoveryUrlFor(locale), player) : '/';
}

// Everything a public page needs to know, without touching it.
export function smartRoute({ win = globalThis, context, locale = 'fr', params, touch = null, playing = false }) {
  const device = smartDevice(win);
  const query = params ?? new URLSearchParams(win.location.search);
  const target = context === undefined ? linkContext(query) : context;
  const web = webDestination(target, query, locale);
  const store = playStoreUrl(storeReferrer({ params: query, context: target, touch }));
  const app = openAppUrl(contextHref(target) ?? '/', store);
  const embedded = inAppBrowser(win.navigator.userAgent);
  return {
    device,
    context: target,
    web,
    store,
    app,
    // The main button of an Android phone: application if installed, else the store.
    android: embedded ? store : app,
    // Someone who already plays in this browser chooses; nobody is moved by force.
    redirect: device === 'inside' || device === 'web' ? web : device === 'android' && !playing ? (embedded ? store : app) : null,
  };
}

// The game must know it runs in the application even when a link opened another page first.
function rememberInside(win) {
  try {
    if (String(win.document.referrer || '').startsWith('android-app://' + LUMEN_PACKAGE)) {
      win.sessionStorage.setItem('lumenAndroidAppV1', '1');
      win.sessionStorage.setItem('lumenPlayAppLaunch', '1');
    }
  } catch {}
}
function firstTry(win) {
  try {
    if (win.sessionStorage.getItem(TRIED_KEY) === win.location.href) return false;
    win.sessionStorage.setItem(TRIED_KEY, win.location.href);
    return true;
  } catch {
    return true;
  }
}

// Moves on, once. On the web nothing can loop: the destination never leads back here.
export function followSmartRoute(route, win) {
  if (!route.redirect) return false;
  if (route.device === 'android' && !firstTry(win)) return false;
  win.location.replace(route.redirect);
  return true;
}

export function pageRoute({ win = window, entry, context, locale }) {
  let storage = null;
  try {
    storage = win.localStorage;
  } catch {}
  const playing = !!storage && deviceHasPlayed(storage);
  rememberInside(win);
  const device = smartDevice(win);
  const record = storage && captureFirstTouch({ win, entry, storage, app: device === 'inside' && /Android/i.test(win.navigator.userAgent) });
  // #1589: a personal invitation, kept only on a device that has never played.
  if (storage && win.navigator.webdriver !== true)
    createInviteReceiver({ storage, optedOut: () => audienceOptedOut({ storage, navigator: win.navigator }) }).capture(win.location.href, { newPlayer: !playing });
  const route = smartRoute({ win, context, locale, touch: record?.touch, playing });
  if (storage && route.device === 'android') rememberPendingLink(route.context, { storage });
  return { ...route, playing };
}

export function mountSmartLink(root, { win = window, go = true } = {}) {
  const route = pageRoute({ win, entry: 'smart_link', locale: root.dataset.locale });
  root.dataset.device = route.device;
  const part = (name) => root.querySelector('[data-smart="' + name + '"]');
  part('store').href = route.store;
  part('open').href = route.app;
  part('web').href = route.web;
  part('resume').href = route.web;
  const android = route.device === 'android';
  part('store-note').hidden = android;
  part('open-line').hidden = !android;
  part('resume-line').hidden = !(android && route.playing);
  part('web-line').hidden = android;
  if (go) followSmartRoute(route, win);
  return route;
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('smart-link');
  if (root) mountSmartLink(root);
}
