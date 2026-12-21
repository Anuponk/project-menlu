// #1369 · Inviter les joueurs Android à noter Lumen, avec la carte native de Google Play
// (In-App Review), jamais un faux dialogue. Dans l'application Android uniquement (TWA),
// à partir du code natif qui sait ouvrir la carte (ReviewActivity), après la fermeture
// d'un écran de résultat, une fois cinq quêtes terminées sur au moins deux sessions.
// Même règle pour les invités et les comptes ; pas de question préalable, de filtrage,
// de récompense ni de relance : une demande automatique au plus tous les 90 jours par
// installation, décomptée avant l'ouverture. Play seul décide d'afficher la carte et ne
// dit jamais si un avis a été écrit. Rien n'est envoyé au serveur.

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
function readState(storage) {
  try {
    const raw = JSON.parse(storage.getItem(STORE_REVIEW_KEY) || 'null');
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, quests: 0, sessions: 0, lastSession: null, lastAttempt: null, askedAt: null };
    return {
      v: 1,
      quests: count(raw.quests),
      sessions: count(raw.sessions),
      lastSession: typeof raw.lastSession === 'string' ? raw.lastSession : null,
      lastAttempt: typeof raw.lastAttempt === 'string' ? raw.lastAttempt : null,
      askedAt: Number.isFinite(raw.askedAt) ? raw.askedAt : null,
    };
  } catch {
    return null;
  }
}
function writeState(storage, state) {
  try {
    const raw = JSON.stringify(state);
    storage.setItem(STORE_REVIEW_KEY, raw);
    return storage.getItem(STORE_REVIEW_KEY) === raw;
  } catch {
    return false;
  }
}

// #1402: when the review card was last asked for (null if never), for the pacing of the
// other spontaneous requests. Reading it never changes the record.
export function storeReviewAskedAt(storage) {
  return readState(storage)?.askedAt ?? null;
}

// where(): 'android-app' | … (pushContext). safe(): Mon ciel is shown and free (no
// dialog, no quest running, page visible, online). openUrl opens the native intent.
export function createStoreReview({
  storage,
  session,
  where,
  nativeVersion,
  safe,
  openUrl,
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
  const eligible = (state) =>
    !!state &&
    canAskStoreReview(where(), nativeVersion) &&
    state.quests >= REVIEW_MIN_QUESTS &&
    state.sessions >= REVIEW_MIN_SESSIONS &&
    (state.askedAt === null || now() - state.askedAt >= REVIEW_INTERVAL_MS || state.askedAt > now());
  // A finished quest (normal victory), counted once per attempt. Its result screen
  // covers Mon ciel: the request can only follow once that screen is closed.
  function questCompleted(attemptId) {
    if (!sessionId || typeof attemptId !== 'string' || !attemptId) return;
    const state = readState(storage);
    if (!state || state.lastAttempt === attemptId) return;
    state.quests = Math.min(state.quests + 1, 1_000_000);
    if (state.lastSession !== sessionId) {
      state.sessions = Math.min(state.sessions + 1, 1_000_000);
      state.lastSession = sessionId;
    }
    state.lastAttempt = attemptId;
    if (writeState(storage, state)) pending = true;
  }
  function cancel() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  // Called whenever Mon ciel may have become free. Never asks twice for one result.
  function check() {
    if (!pending || timer !== null) return false;
    if (!eligible(readState(storage)) || !safe()) return false;
    timer = setTimer(() => {
      timer = null;
      const state = readState(storage);
      if (!pending || !eligible(state) || !safe()) return;
      pending = false;
      // Counted before opening: whatever Play does, no new request for 90 days.
      state.askedAt = now();
      if (!writeState(storage, state)) return;
      try {
        openUrl(REVIEW_INTENT);
      } catch {
        // Play shows nothing: carry on, nothing to retry.
      }
    }, REVIEW_SETTLE_MS);
    return true;
  }
  return { questCompleted, check, cancel };
}
