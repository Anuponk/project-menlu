// #1194 (parent #1192): invitation to move from the Web/PWA to the Android application
// distributed by Google Play. It is shown only to an account an administrator enabled
// by hand, on Android, outside the application, and never blocks the Web: « Continuer
// sur le Web » is always there. The server decides who is invited; this module decides
// whether this device may ask, and draws the screen.

export const PLAY_PACKAGE = 'com.nopuna.lumen';
// Google Play's standard opt-in page of a closed test for this package.
export const PLAY_TESTING_URL = 'https://play.google.com/apps/testing/' + PLAY_PACKAGE;
// Opens the installed application; without it, Chrome follows the fallback above.
export const PLAY_OPEN_APP_URL =
  'intent://lumen.nopuna.fr/#Intent;scheme=https;package=' +
  PLAY_PACKAGE +
  ';S.browser_fallback_url=' +
  encodeURIComponent(PLAY_TESTING_URL) +
  ';end';

// After any of the three answers (install, open the application, continue on the Web),
// wait this long before inviting the account again. The server keeps the pause for the
// account; this device keeps its own copy in case the answer never reached the server.
export const PLAY_INVITATION_PAUSE_MS = 3 * 24 * 60 * 60 * 1000;
const SESSION_KEY = 'lumenPlayInvitationSessionV1';
const laterKey = (owner) => 'lumenPlayInvitationLaterV1:' + owner;
const nativeKey = (owner) => 'lumenPlayNativeReportedV1:' + owner;

// Android only, outside the application. 'android-app' is a native session.
export function playInvitationContext(pushContext) {
  if (pushContext === 'android-app') return 'native';
  return pushContext === 'android-browser' ? 'web' : 'none';
}

// May this device ask the server now? Guests, other platforms, a running game, an
// offline device and a second time in the same session never ask. The pause is decided
// after the answer: only the server knows whether the invitation was started again.
export function playInvitationMayAsk({
  context,
  owner,
  qa = false,
  busy = false,
  online = true,
  sessionStorage,
}) {
  if (context !== 'web' || !owner || qa || busy || !online) return false;
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return false;
  } catch {
    return false;
  }
  return true;
}

// One question per Web session, whatever the answer.
export function markPlayInvitationAsked(sessionStorage) {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {}
}

// The pause this device remembers belongs to one account and to one activation
// (`since`, given by the server): when an administrator invites the account again, the
// activation changes and an older pause no longer counts.
export function markPlayInvitationAnswered({
  owner,
  since = null,
  localStorage,
  now = Date.now(),
}) {
  try {
    localStorage.setItem(laterKey(owner), JSON.stringify({ at: now, since }));
  } catch {}
}

export function playInvitationPaused({ owner, since = null, localStorage, now = Date.now() }) {
  try {
    const kept = JSON.parse(localStorage.getItem(laterKey(owner)));
    if (!kept || typeof kept !== 'object' || kept.since !== since) return false;
    const at = Number(kept.at);
    return Number.isFinite(at) && at > 0 && Math.abs(now - at) < PLAY_INVITATION_PAUSE_MS;
  } catch {
    return false;
  }
}

// A native session tells the server at most once per civil day and account, so that
// an invited account stops being invited on the Web. Returns true when it is due.
export function playNativeReportDue({
  context,
  owner,
  qa = false,
  online = true,
  localStorage,
  day,
}) {
  if (context !== 'native' || !owner || qa || !online || !day) return false;
  try {
    if (localStorage.getItem(nativeKey(owner)) === day) return false;
    localStorage.setItem(nativeKey(owner), day);
  } catch {
    return false;
  }
  return true;
}

// The server's answer { invite, since }: an error never invites. `since` names the
// current activation of an invited account, null otherwise.
export async function readPlayInvitation(client, native = false) {
  try {
    const { data, error } = await client.rpc('lumen_play_invitation', { p_native: native });
    if (error || data?.invite !== true) return { invite: false, since: null };
    return { invite: true, since: typeof data.since === 'string' ? data.since : null };
  } catch {
    return { invite: false, since: null };
  }
}

// #1192: what happened to the invitation of an invited account (shown, install,
// open_app, later). Best effort: a failure never disturbs the player.
export function reportPlayInvitationEvent(client, action) {
  try {
    void Promise.resolve(client.rpc('lumen_play_invitation_event', { p_action: action })).catch(
      () => {},
    );
  } catch {}
}

// labels: { title, copy, install, open, stay }. Each action closes the screen once.
export function createPlayInvitation({ document }) {
  let root = null;
  let origin = null;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function clear() {
    if (!root) return false;
    root.remove();
    root = null;
    if (origin?.isConnected) origin.focus?.({ preventScroll: true });
    origin = null;
    return true;
  }

  function show({ labels, onInstall = () => {}, onOpen = () => {}, onStay = () => {} }) {
    clear();
    origin = document.activeElement;
    root = el('div', 'play-invitation');
    root.id = 'playInvitation';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'playInvitationTitle');
    root.setAttribute('aria-describedby', 'playInvitationCopy');

    const sky = el('div', 'play-invitation-sky');
    sky.setAttribute('aria-hidden', 'true');
    const card = el('div', 'play-invitation-card');
    const title = el('h2', 'play-invitation-title', labels.title);
    title.id = 'playInvitationTitle';
    const copy = el('p', 'play-invitation-copy', labels.copy);
    copy.id = 'playInvitationCopy';

    let done = false;
    const once = (run) => () => {
      if (done) return;
      done = true;
      clear();
      run();
    };
    const link = (className, text, href, run) => {
      const node = el('a', className, text);
      node.href = href;
      node.target = '_blank';
      node.rel = 'noopener';
      // The link itself navigates; the screen only closes and reports the choice.
      node.addEventListener('click', once(run));
      return node;
    };
    const install = link('play-invitation-install', labels.install, PLAY_TESTING_URL, onInstall);
    const open = link('play-invitation-open', labels.open, PLAY_OPEN_APP_URL, onOpen);
    const stay = el('button', 'play-invitation-stay', labels.stay);
    stay.type = 'button';
    const leave = once(onStay);
    stay.addEventListener('click', leave);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        leave();
      }
    });

    const actions = el('div', 'play-invitation-actions');
    actions.append(install, open, stay);
    card.append(title, copy, actions);
    root.append(sky, card);
    document.body.append(root);
    install.focus?.({ preventScroll: true });
    return true;
  }

  return { show, clear, active: () => !!root };
}
