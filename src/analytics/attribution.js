// #1507 (docs/ACQUISITION_1507.md): where a player comes from, decided once, at the first
// arrival this device can measure, and never changed by a later visit.
//
// Three facts stay apart: the marketing source (Facebook…), the platform (Android…) and
// the destination (Google Play or the web). A source is only named with a proof: a tagged
// link, the referrer Google Play gives after an install, the kind of link opened, or a
// recognised referring site. A device or an in-app browser proves nothing: « unknown ».
//
// Closed lists and short campaign codes only: no address, no click identifier, no IP, no
// user agent. Erased by the audience opt-out (#1251). Every function tolerates a missing
// or refused storage and never throws into a page.
import { audienceOptedOut } from './audience.js';

export const FIRST_TOUCH_KEY = 'lumenAcquisitionV1';
export const PENDING_CONTEXT_KEY = 'lumenPendingLinkV1';
export const PENDING_CONTEXT_MS = 7 * 24 * 3600 * 1000;
export const ACQUISITION_SOURCES = Object.freeze([
  'facebook',
  'instagram',
  'linkedin',
  'tiktok',
  'youtube',
  'whatsapp',
  'google_search',
  'google_play',
  'player_invite',
  'player_share',
  'challenge',
  'website',
  'direct',
  'other',
  'unknown',
]);
export const ACQUISITION_METHODS = Object.freeze(['tagged_link', 'play_referrer', 'entry_link', 'referrer', 'none']);
export const ACQUISITION_PLATFORMS = Object.freeze(['android_app', 'android_web', 'iphone', 'desktop']);
export const ACQUISITION_ENTRIES = Object.freeze([
  'smart_link',
  'daily_link',
  'discovery',
  'logic_page',
  'learning_pages',
  'challenge_link',
  'game',
]);
const CONFIDENCE = Object.freeze({
  tagged_link: 'high',
  play_referrer: 'high',
  entry_link: 'high',
  referrer: 'medium',
  none: 'none',
});
const MEDIA = Object.freeze({
  facebook: 'social',
  instagram: 'social',
  linkedin: 'social',
  tiktok: 'social',
  youtube: 'social',
  whatsapp: 'messaging',
  google_search: 'organic',
  google_play: 'organic',
  player_invite: 'referral',
  player_share: 'referral',
  challenge: 'referral',
  website: 'referral',
  direct: 'direct',
});
// Short codes of the smart link, and the codes of links already published.
const ALIASES = Object.freeze({
  fb: 'facebook',
  facebook_daily: 'facebook',
  'facebook.com': 'facebook',
  ig: 'instagram',
  instagram_reels: 'instagram',
  'instagram.com': 'instagram',
  in: 'linkedin',
  'linkedin.com': 'linkedin',
  tt: 'tiktok',
  'tiktok.com': 'tiktok',
  yt: 'youtube',
  youtube_shorts: 'youtube',
  wa: 'whatsapp',
  google: 'google_search',
  'google-play': 'google_play',
  invite: 'player_invite',
  share: 'player_share',
  mini_share: 'player_share',
  defi: 'challenge',
  challenge_link: 'challenge',
  mini_puzzle: 'website',
  qr: 'direct',
});
const SITES = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/^play\.google\.com$/, 'google_play'],
  [/^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/, 'google_search'],
];
const APPS = Object.freeze({
  'com.facebook.katana': 'facebook',
  'com.facebook.lite': 'facebook',
  'com.facebook.orca': 'facebook',
  'com.instagram.android': 'instagram',
  'com.linkedin.android': 'linkedin',
  'com.zhiliaoapp.musically': 'tiktok',
  'com.ss.android.ugc.trill': 'tiktok',
  'com.google.android.youtube': 'youtube',
  'com.whatsapp': 'whatsapp',
  'com.whatsapp.w4b': 'whatsapp',
  'com.google.android.googlequicksearchbox': 'google_search',
  'com.android.vending': 'google_play',
});
export const LUMEN_PACKAGE = 'com.nopuna.lumen';
const HOST = /^(?=.{4,60}$)([a-z0-9-]+\.)+[a-z]{2,24}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CIRCLE = /^[A-Za-z0-9_-]{16,80}$/;

// A campaign code, or null: anything that is not one (an address, a sentence, a long
// identifier) is dropped rather than shortened into something that looks valid.
export function campaignCode(value) {
  const text = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  return /^[a-z0-9][a-z0-9_.-]{0,59}$/.test(text) && !/\d{9,}/.test(text) ? text : null;
}
export function acquisitionSource(value) {
  const code = campaignCode(value);
  if (!code) return null;
  if (Object.hasOwn(ALIASES, code)) return ALIASES[code];
  return ACQUISITION_SOURCES.includes(code) && code !== 'unknown' ? code : 'other';
}
export const defaultMedium = (source) => MEDIA[source] ?? null;

function fromParams(params, method) {
  const names = ['utm_source', 's'].filter((name) => params.getAll(name).length === 1);
  if (params.getAll('utm_source').length > 1 || !names.length) return null;
  const source = acquisitionSource(params.get(names[0]));
  if (!source) return null;
  const read = (long, short) => campaignCode(params.get(long) ?? params.get(short));
  return {
    source,
    medium: campaignCode(params.get('utm_medium')) ?? defaultMedium(source),
    campaign: read('utm_campaign', 'c'),
    content: read('utm_content', 'p'),
    domain: null,
    method,
  };
}

// What Google Play hands to the application after an install. Google writes the organic
// value itself; anything else is what our own link to the store carried.
export function fromPlayReferrer(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 500) return null;
  const params = new URLSearchParams(raw);
  if (/^google-play$/i.test(params.get('utm_source') ?? '') && /^organic$/i.test(params.get('utm_medium') ?? ''))
    return { source: 'google_play', medium: 'organic', campaign: null, content: null, domain: null, method: 'play_referrer' };
  return fromParams(params, 'play_referrer');
}

// The referring site or Android application, as a category; an unlisted site keeps its
// domain only, never the page.
export function fromReferrer(referrer, origin) {
  try {
    const url = new URL(referrer);
    if (url.origin === origin) return null;
    const base = { campaign: null, content: null, method: 'referrer' };
    if (url.protocol === 'android-app:') {
      const source = APPS[url.hostname || url.pathname.replace(/^\/+/, '').split('/')[0]];
      return source ? { source, medium: defaultMedium(source), domain: null, ...base } : null;
    }
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/^(www|m|l|lm|mobile)\./, '');
    const known = SITES.find(([site]) => site.test(url.hostname.toLowerCase()) || site.test(host));
    if (known) return { source: known[1], medium: defaultMedium(known[1]), domain: null, ...base };
    // Our own family of sites is not a player's origin.
    if (/(^|\.)nopuna\.fr$/.test(host) || !HOST.test(host)) return null;
    return { source: 'website', medium: 'referral', domain: host, ...base };
  } catch {
    return null;
  }
}

// The content a shared link leads to: kept through the store, never an arbitrary address.
export function linkContext(params) {
  const challenge = params.get('challenge'),
    circle = params.get('circle');
  if (UUID.test(challenge ?? '')) return { to: 'challenge', id: challenge.toLowerCase() };
  if (CIRCLE.test(circle ?? '')) return { to: 'circle', id: circle };
  return ['daily', 'friends'].includes(params.get('to')) ? { to: params.get('to') } : null;
}
export function contextFromPlayReferrer(raw) {
  try {
    const [to, id] = String(new URLSearchParams(raw).get('lumen_to') ?? '').split('.');
    return linkContext(new URLSearchParams(id ? { [to]: id } : { to }));
  } catch {
    return null;
  }
}
export function contextHref(context) {
  if (context?.to === 'challenge') return '/?challenge=' + context.id;
  if (context?.to === 'circle') return '/?circle=' + context.id;
  return context?.to === 'daily' ? '/?daily=1&dailyLink=1' : null;
}

export function acquisitionPlatform(win, { app = false } = {}) {
  const { userAgent = '', userAgentData, maxTouchPoints = 0 } = win.navigator ?? {};
  if (app) return 'android_app';
  if (/^android$/i.test(userAgentData?.platform ?? '') || /Android/i.test(userAgent)) return 'android_web';
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) ? 'iphone' : 'desktop';
}

// Has this device already been used to play? Its origin is then unknown for good: the
// history is never reconstructed.
export function deviceHasPlayed(storage) {
  try {
    if (
      ['lumenProgressV1', 'lumenActiveAttemptV1', 'lumenCloudOwnerId', 'lumenLastSeen', 'lumenTutorialSeen', 'lumenIntroPresentedV1'].some(
        (key) => storage.getItem(key) !== null,
      )
    )
      return true;
    for (let i = 0; i < storage.length; i++)
      if (/^sb-|^lumenGuest|^lumen.*(?:Outbox|Recovery|Checkpoint)/i.test(storage.key(i) || '')) return true;
    return false;
  } catch {
    return true;
  }
}

// The application launched from Google Play says so itself: its own referrer, or the version
// its launcher adds. A link opened from another application is not enough.
export function insideLumenApp(win) {
  try {
    return (
      win.LUMEN_NATIVE_APP === true ||
      new RegExp('^android-app://' + LUMEN_PACKAGE.replace(/\./g, '\\.') + '(/|$)').test(win.document?.referrer || '') ||
      /(^#|&)lumen-native=/.test(win.location?.hash || '')
    );
  } catch {
    return false;
  }
}

export function launchReferrer(hash) {
  const part = String(hash || '')
    .replace(/^#/, '')
    .split('&')
    .find((item) => item.startsWith('lumen-referrer='));
  if (!part) return null;
  try {
    return decodeURIComponent(part.slice('lumen-referrer='.length)).slice(0, 500);
  } catch {
    return null;
  }
}

function readRecord(storage) {
  try {
    const record = JSON.parse(storage.getItem(FIRST_TOUCH_KEY) || 'null');
    return record?.v === 1 ? record : null;
  } catch {
    return null;
  }
}
const writeRecord = (storage, record) => {
  try {
    storage.setItem(FIRST_TOUCH_KEY, JSON.stringify(record));
  } catch {}
  return record;
};

// Called once by every public page and by the game, before anything else writes. Returns
// the kept record: { v, touch, sent } or { v, before: true } for a device already in use.
export function captureFirstTouch({
  win = globalThis,
  entry = 'game',
  app = false,
  now = Date.now(),
  storage = win.localStorage,
  optedOut = () => audienceOptedOut({ storage, navigator: win.navigator }),
} = {}) {
  try {
    if (win.navigator?.webdriver === true) return null;
    if (optedOut()) {
      storage.removeItem(FIRST_TOUCH_KEY);
      return null;
    }
    const url = new URL(win.location.href),
      play = fromPlayReferrer(launchReferrer(url.hash));
    const known = readRecord(storage);
    if (known) {
      // The store answers after the first opening at times: it may complete an unknown
      // origin, never replace a proven one.
      if (play && known.touch?.method === 'none') {
        const { at, platform, entry: first } = known.touch;
        return writeRecord(storage, {
          v: 1,
          touch: { ...known.touch, ...play, confidence: CONFIDENCE.play_referrer, at, platform, entry: first, destination: 'google_play' },
          sent: false,
        });
      }
      return known;
    }
    if (deviceHasPlayed(storage)) return writeRecord(storage, { v: 1, before: true });
    const context = linkContext(url.searchParams);
    const found = play ??
      fromParams(url.searchParams, 'tagged_link') ??
      (context?.to === 'challenge'
        ? { source: 'challenge', medium: 'referral', campaign: null, content: null, domain: null, method: 'entry_link' }
        : context?.to === 'circle'
          ? { source: 'player_invite', medium: 'referral', campaign: null, content: null, domain: null, method: 'entry_link' }
          : null) ??
      fromReferrer(win.document?.referrer || '', url.origin) ?? {
        source: 'unknown',
        medium: null,
        campaign: null,
        content: null,
        domain: null,
        method: 'none',
      };
    const platform = acquisitionPlatform(win, { app });
    return writeRecord(storage, {
      v: 1,
      touch: {
        ...found,
        confidence: CONFIDENCE[found.method],
        at: new Date(now).toISOString(),
        platform,
        entry: entry === 'game' && context?.to === 'challenge' ? 'challenge_link' : entry,
        // Where the entry leads: the game opened in an Android browser is the web.
        destination: platform === 'android_app' || (platform === 'android_web' && entry !== 'game') ? 'google_play' : 'web',
      },
      sent: false,
    });
  } catch {
    return null;
  }
}

// #1526: only the existing unsent first-touch record. No new identity, network call,
 // event stream or game command. An absent pair is not a measured zero.
export function markLogicInteraction(win, kind = 'shown') {
  try {
    const storage = win.localStorage;
    if (win.navigator?.webdriver === true || audienceOptedOut({ storage, navigator: win.navigator })) return;
    if (!['shown', 'started', 'cta'].includes(kind)) return;
    const record = captureFirstTouch({ win, entry: 'logic_page', storage });
    if (record?.sent || record?.touch?.entry !== 'logic_page') return;
    const touch = record.touch;
    const started = touch.logic_demo_started === true || kind === 'started';
    const clicked = touch.logic_cta_clicked === true || kind === 'cta';
    if (touch.logic_demo_started === started && touch.logic_cta_clicked === clicked) return;
    writeRecord(storage, { ...record, touch: { ...touch, logic_demo_started: started, logic_cta_clicked: clicked } });
  } catch {}
}

// The campaign carried to the store: this link's own tags, else the first arrival.
export function storeReferrer({ params = new URLSearchParams(), context = null, touch = null } = {}) {
  const from = fromParams(params, 'tagged_link') ?? (touch && touch.method !== 'none' ? touch : null);
  const out = new URLSearchParams();
  if (from) {
    out.set('utm_source', from.source);
    if (from.medium) out.set('utm_medium', from.medium);
    if (from.campaign) out.set('utm_campaign', from.campaign);
    if (from.content) out.set('utm_content', from.content);
  } else if (context) {
    const invited = context.to === 'circle' || context.to === 'friends';
    if (context.to !== 'daily') {
      out.set('utm_source', invited ? 'player_invite' : 'challenge');
      out.set('utm_medium', 'referral');
    }
  }
  if (contextHref(context)) out.set('lumen_to', context.id ? context.to + '.' + context.id : context.to);
  return out.toString();
}

// The application installed from Google Play shares the storage of Chrome: the content
// first asked for waits there, for a week, until the first opening uses it once.
export function rememberPendingLink(context, { storage, now = Date.now() }) {
  try {
    if (contextHref(context)) storage.setItem(PENDING_CONTEXT_KEY, JSON.stringify({ v: 1, at: now, ...context }));
  } catch {}
}
export function takePendingLink({ storage, hash = '', now = Date.now() }) {
  let found = contextFromPlayReferrer(launchReferrer(hash));
  try {
    const saved = JSON.parse(storage.getItem(PENDING_CONTEXT_KEY) || 'null');
    storage.removeItem(PENDING_CONTEXT_KEY);
    if (!found && saved?.v === 1 && now - saved.at >= 0 && now - saved.at < PENDING_CONTEXT_MS)
      found = linkContext(new URLSearchParams(saved.id ? { [saved.to]: saved.id } : { to: saved.to }));
  } catch {}
  return contextHref(found);
}

// One call for the life of the installation, once a server identity exists. The server
// keeps the first answer and says false when there is nothing to keep.
export function createAttributionSender({ storage = globalThis.localStorage, optedOut = () => false, platform = () => null, now = () => Date.now() } = {}) {
  let busy = null,
    refused = false;
  async function send(client) {
    const record = readRecord(storage);
    if (refused || !client || !record?.touch || record.sent || optedOut()) return false;
    const { error } = await client.rpc('lumen_acquisition_first_touch', {
      // Not the application: the browser that keeps this record, on the same device.
      p_touch: { ...record.touch, opened_platform: platform() ?? (record.touch.platform === 'android_app' ? 'android_web' : record.touch.platform) },
      p_sent_at: new Date(now()).toISOString(),
    });
    if (error?.code === 'PGRST202') refused = true;
    if (error && error.code !== '22023') return false;
    const current = readRecord(storage);
    if (current?.touch && current.touch.source === record.touch.source && current.touch.method === record.touch.method)
      writeRecord(storage, { ...current, sent: true });
    return true;
  }
  return {
    send: (client) =>
      (busy ??= send(client)
        .catch(() => false)
        .finally(() => {
          busy = null;
        })),
    forget() {
      try {
        storage.removeItem(FIRST_TOUCH_KEY);
        storage.removeItem(PENDING_CONTEXT_KEY);
      } catch {}
    },
  };
}
