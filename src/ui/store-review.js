// #1369 · Inviter les joueurs Android à noter Lumen, avec la carte native de Google Play
// (In-App Review), jamais un faux dialogue. Dans l'application Android uniquement (TWA),
// à partir du code natif qui sait ouvrir la carte (ReviewActivity), après la fermeture
// d'un écran de résultat, une fois cinq quêtes terminées sur au moins deux sessions.
// Même règle pour les invités et les comptes ; pas de question préalable, de filtrage,
// de récompense ni de relance : une demande automatique au plus tous les 90 jours par
// installation, décomptée avant l'ouverture. Play seul décide d'afficher la carte et ne
// dit jamais si un avis a été écrit. Rien n'est envoyé au serveur.
//
// La demande part de l'écran de résultat, une fois sa célébration finie (« Quête suivante »
// ne passe pas par Mon ciel), ou de Mon ciel s'il est libre après une victoire.
//
// #1496 · Android hors application (navigateur, PWA) : noter sur Play suppose d'avoir
// installé l'application. Au même seuil, une fenêtre invite donc à l'installer, avec sa
// propre date (`webAskedAt`) : elle ne retarde pas la carte native. Jamais sur un appareil
// où l'application a déjà été ouverte, ni sur iOS ou ordinateur. « Ne plus demander d'avis »
// (`optOut`, dans l'Aide) coupe les deux demandes.

export const STORE_REVIEW_KEY = 'lumenStoreReviewV1';
export const STORE_REVIEW_SESSION_KEY = 'lumenStoreReviewSessionV1';
// The native activity exists from this versionCode (1.0.10+12 has none).
export const REVIEW_BRIDGE_CODE = 13;
export const REVIEW_INTENT = 'intent://review#Intent;scheme=lumen-app;package=com.nopuna.lumen;end';
export const REVIEW_MIN_QUESTS = 5;
export const REVIEW_MIN_SESSIONS = 2;
export const REVIEW_INTERVAL_MS = 90 * 24 * 60 * 60 * 1000;
// Mon ciel must stay free this long before asking: a daily recap or an invitation
// that opens meanwhile wins, and the request waits for the next result screen.
export const REVIEW_SETTLE_MS = 1500;

export function canAskStoreReview(where, nativeVersion) {
  const code = Number(String(nativeVersion || '').split('+')[1]);
  return where === 'android-app' && Number.isInteger(code) && code >= REVIEW_BRIDGE_CODE;
}

const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
function readState(storage, key) {
  try {
    const raw = JSON.parse(storage.getItem(key) || 'null');
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, quests: 0, sessions: 0, lastSession: null, lastAttempt: null, askedAt: null, webAskedAt: null, optOut: false, appSeen: false };
    return {
      v: 1,
      quests: count(raw.quests),
      sessions: count(raw.sessions),
      lastSession: typeof raw.lastSession === 'string' ? raw.lastSession : null,
      lastAttempt: typeof raw.lastAttempt === 'string' ? raw.lastAttempt : null,
      askedAt: Number.isFinite(raw.askedAt) ? raw.askedAt : null,
      webAskedAt: Number.isFinite(raw.webAskedAt) ? raw.webAskedAt : null,
      optOut: raw.optOut === true,
      appSeen: raw.appSeen === true,
    };
  } catch {
    return null;
  }
}
function writeState(storage, key, state) {
  try {
    const raw = JSON.stringify(state);
    storage.setItem(key, raw);
    return storage.getItem(key) === raw;
  } catch {
    return false;
  }
}

// #1402: when the review card or the #1496 window was last asked for (null if never), for
// the pacing of the other spontaneous requests. Reading it never changes the record.
export function storeReviewAskedAt(storage, key = STORE_REVIEW_KEY) {
  const state = readState(storage, key);
  const dates = [state?.askedAt, state?.webAskedAt].filter(Number.isFinite);
  return dates.length ? Math.max(...dates) : null;
}

// where(): 'android-app' | … (pushContext). safe(): Mon ciel or a finished result screen
// is shown and free (no dialog, no quest running, page visible, online). openUrl opens
// the native intent; invite() shows the #1496 window.
export function createStoreReview({
  storage,
  session,
  where,
  nativeVersion,
  safe,
  openUrl,
  invite = () => {},
  key = STORE_REVIEW_KEY,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  random = () => Math.random().toString(36).slice(2, 10),
}) {
  let sessionId = null,
    pending = false,
    timer = null;
  try {
    sessionId = session.getItem(STORE_REVIEW_SESSION_KEY);
    if (!sessionId) {
      sessionId = now().toString(36) + '-' + random();
      session.setItem(STORE_REVIEW_SESSION_KEY, sessionId);
    }
  } catch {
    sessionId = null;
  }
  const load = () => readState(storage, key);
  const save = (state) => writeState(storage, key, state);
  // The browser and the installed application share this record on the same phone.
  if (where() === 'android-app') {
    const state = load();
    if (state && !state.appSeen) save({ ...state, appSeen: true });
  }
  // Which date this place counts: the native card, the web window, or no request at all.
  const dateField = (state) => {
    if (canAskStoreReview(where(), nativeVersion)) return 'askedAt';
    return where() === 'android-browser' && !state.appSeen ? 'webAskedAt' : null;
  };
  const eligible = (state) => {
    const field = state && !state.optOut ? dateField(state) : null;
    if (!field || state.quests < REVIEW_MIN_QUESTS || state.sessions < REVIEW_MIN_SESSIONS) return false;
    const at = state[field];
    return at === null || now() - at >= REVIEW_INTERVAL_MS || at > now();
  };
  // A finished quest (normal victory), counted once per attempt. The request follows on
  // its result screen or, failing that, on Mon ciel; otherwise at the next victory.
  function questCompleted(attemptId) {
    if (!sessionId || typeof attemptId !== 'string' || !attemptId) return;
    const state = load();
    if (!state || state.lastAttempt === attemptId) return;
    state.quests = Math.min(state.quests + 1, 1_000_000);
    if (state.lastSession !== sessionId) {
      state.sessions = Math.min(state.sessions + 1, 1_000_000);
      state.lastSession = sessionId;
    }
    state.lastAttempt = attemptId;
    if (save(state)) pending = true;
  }
  function cancel() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  // Called whenever Mon ciel or the result screen may have become free. Never asks twice for one result.
  function check() {
    if (!pending || timer !== null) return false;
    if (!eligible(load()) || !safe()) return false;
    timer = setTimer(() => {
      timer = null;
      const state = load();
      if (!pending || !eligible(state) || !safe()) return;
      pending = false;
      // Counted before opening: whatever Play does, no new request for 90 days.
      const field = dateField(state);
      state[field] = now();
      if (!save(state)) return;
      try {
        if (field === 'askedAt') openUrl(REVIEW_INTENT);
        else invite();
      } catch {
        // Play shows nothing: carry on, nothing to retry.
      }
    }, REVIEW_SETTLE_MS);
    return true;
  }
  // « Ne plus demander d'avis » : the player's choice, kept on this device only.
  const optedOut = () => load()?.optOut === true;
  function setOptOut(value) {
    const state = load();
    return !!state && save({ ...state, optOut: value === true });
  }
  return { questCompleted, check, cancel, optedOut, setOptOut };
}
