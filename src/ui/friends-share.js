// #1402 · « Lumen, c'est plus sympa entre amis ! » — invite a player to show the game to a
// friend. A generic share of Lumen through the existing « Partager Lumen » journey (#779):
// no challenge, no imposed grid, no friend request, no account. Nothing is sent by itself
// and the contacts are never asked for: the native sheet opens only after a tap, and the
// existing fallback offers « Copier le lien ».
//
// When: from the second completed constellation, in a second session or later, on the
// result screen once its celebration is over. Guests and accounts alike. At most one
// automatic display per installation: « Pas maintenant », closing the window or cancelling
// the share never reopens it. Never over another dialog, never in the same visit as
// « Défier un ami » (#1380) or the Google Play review card (#1369), and never within seven
// days of either. A busy moment waits for another eligible result screen.

export const FRIENDS_SHARE_KEY = 'lumenFriendsShareV1';
export const FRIENDS_SHARE_SESSION_KEY = 'lumenFriendsShareSessionV1';
export const FRIENDS_SHARE_MIN_CONSTELLATIONS = 2;
export const FRIENDS_SHARE_PACING_MS = 7 * 24 * 3600 * 1000;

function readState(storage, key) {
  try {
    const raw = JSON.parse(storage.getItem(key) || 'null');
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return { v: 1, firstSession: null, shownAt: null, shownSession: null };
    return {
      v: 1,
      firstSession: typeof raw.firstSession === 'string' ? raw.firstSession : null,
      shownAt: Number.isFinite(raw.shownAt) ? raw.shownAt : null,
      shownSession: typeof raw.shownSession === 'string' ? raw.shownSession : null,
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

// What this installation remembers: the session it was first opened in, and when the
// window was shown (once, ever). `session` is sessionStorage: one visit, one session.
export function createFriendsShareMemory({
  storage,
  session,
  key = FRIENDS_SHARE_KEY,
  sessionKey = FRIENDS_SHARE_SESSION_KEY,
  now = () => Date.now(),
  random = () => Math.random().toString(36).slice(2, 10),
} = {}) {
  let current = null;
  try {
    current = session.getItem(sessionKey);
    if (!current) {
      current = now().toString(36) + '-' + random();
      session.setItem(sessionKey, current);
    }
  } catch {
    current = null;
  }
  const first = readState(storage, key);
  if (current && first && !first.firstSession) writeState(storage, key, { ...first, firstSession: current });
  return {
    // The first session ever counts nothing: a damaged record or an unknown visit neither.
    laterSession() {
      const state = readState(storage, key);
      return !!current && !!state?.firstSession && state.firstSession !== current;
    },
    shown() {
      const state = readState(storage, key);
      return !state || state.shownAt !== null;
    },
    // The window was shown during this visit: no other spontaneous request follows it.
    shownThisSession() {
      const state = readState(storage, key);
      return !!current && state?.shownSession === current;
    },
    // Written before the window opens; a record that cannot be written shows nothing.
    mark() {
      const state = readState(storage, key);
      if (!state || !current) return false;
      return writeState(storage, key, { ...state, shownAt: now(), shownSession: current });
    },
    read: () => readState(storage, key),
  };
}

// True when this victory may show the window. `others`: when the other spontaneous
// requests about sharing or the review were last made (challenge invitation, review card).
export function friendsShareDue({ memory, completedConstellations = 0, others = [], now = Date.now() }) {
  if (!memory || memory.shown() || !memory.laterSession()) return false;
  if (!(completedConstellations >= FRIENDS_SHARE_MIN_CONSTELLATIONS)) return false;
  return others.every((at) => {
    if (!Number.isFinite(at)) return true;
    const age = now - at;
    // A clock moved backwards never silences the window for ever.
    return !(age >= 0 && age < FRIENDS_SHARE_PACING_MS);
  });
}

// The window (`id`: #1496 reuses it for the Google Play invitation). `show()` returns false when it is already open or missing. « Partager Lumen »
// calls `onShare` inside the tap (the native sheet needs it); « Pas maintenant », Escape or a
// tap outside the card call `onDecline`.
export function createFriendsSharePrompt({ document, id = 'friendsShare', onShare = () => {}, onDecline = () => {} }) {
  const root = document.getElementById(id);
  const share = document.getElementById(id + 'Accept');
  const later = document.getElementById(id + 'Decline');
  const open = () => !!root && !root.hidden;
  function close() {
    if (root) root.hidden = true;
  }
  function declined() {
    if (!open()) return;
    close();
    onDecline();
  }
  function accepted() {
    if (!open()) return;
    close();
    onShare();
  }
  function show() {
    if (!root || !share || !later || open()) return false;
    root.hidden = false;
    share.focus({ preventScroll: true });
    return true;
  }
  share?.addEventListener('click', accepted);
  later?.addEventListener('click', declined);
  root?.addEventListener('click', (event) => {
    if (event.target === root) declined();
  });
  root?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open()) {
      event.stopPropagation();
      declined();
    }
  });
  return { show, close, open };
}
