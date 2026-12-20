// #1380: « Et si tu défiais un ami ? » — a moment of pride becomes an invitation to play.
// The game proposes, at two moments only, to challenge a friend on the grid just solved,
// through the existing « Défier » journey (#18). No sponsorship, no reward, nothing sent
// by itself. Spontaneous invitations are rare: each moment at most once, at most one
// invitation every seven days, never over another dialog, never during a quest.

// The first constellation completed; then the first mastery at the first attempt on
// another grid, once a constellation is complete.
export const CHALLENGE_INVITE_MOMENTS = Object.freeze(['first_constellation', 'first_mastery']);
export const CHALLENGE_INVITE_KEY = 'lumenChallengeInviteV1';
export const CHALLENGE_INVITE_PACING_MS = 7 * 24 * 3600 * 1000;

// What this device remembers (reload, app closed): the moments already used, the grids
// they were shown on, and when the last invitation was shown.
export function createChallengeInviteMemory({
  storage,
  key = CHALLENGE_INVITE_KEY,
  now = () => Date.now(),
  interval = CHALLENGE_INVITE_PACING_MS,
} = {}) {
  const read = () => {
    try {
      const value = JSON.parse(storage.getItem(key) || 'null');
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  };
  return {
    due() {
      const at = read().at;
      if (!Number.isFinite(at)) return true;
      const age = now() - at;
      // A clock moved backwards never silences the invitation for ever.
      return !(age >= 0 && age < interval);
    },
    used(moment) {
      return !!read().moments?.[moment];
    },
    shownOn(questId) {
      return Object.values(read().moments ?? {}).some((entry) => entry?.quest === questId);
    },
    mark(moment, questId) {
      const value = read();
      const at = now();
      try {
        storage.setItem(
          key,
          JSON.stringify({ at, moments: { ...(value.moments ?? {}), [moment]: { at, quest: questId } } }),
        );
      } catch {}
    },
    read,
  };
}

// The moment of this victory, or null. `eligible`: the « Défier » journey is open for this
// run (same rules as the button). `closesConstellation`: this first completion finishes its
// constellation; `completedConstellations`: complete constellations after this victory.
// `masteryFirstPlay`: a mastery obtained at the first attempt on this grid.
export function challengeInviteMoment({
  questId,
  eligible,
  closesConstellation = false,
  completedConstellations = 0,
  masteryFirstPlay = false,
  memory,
}) {
  if (!questId || !eligible || !memory || memory.shownOn(questId)) return null;
  const firstConstellation = closesConstellation && completedConstellations === 1;
  if (firstConstellation) return memory.used('first_constellation') ? null : 'first_constellation';
  const before = completedConstellations - (closesConstellation ? 1 : 0);
  if (masteryFirstPlay && before >= 1 && !memory.used('first_mastery')) return 'first_mastery';
  return null;
}

// The dialog. `show()` returns false when it is already open; `onAccept` opens the
// existing « Défier » journey, `onDecline` gives the result screen back. Closing (Escape
// or a tap outside the card) has the same effect as « Continuer sans partager ».
export function createChallengeInvite({ document, onAccept = () => {}, onDecline = () => {} }) {
  const root = document.getElementById('challengeInvite');
  const accept = document.getElementById('challengeInviteAccept');
  const decline = document.getElementById('challengeInviteDecline');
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
    onAccept();
  }
  function show() {
    if (!root || !accept || !decline || open()) return false;
    root.hidden = false;
    accept.focus({ preventScroll: true });
    return true;
  }
  accept?.addEventListener('click', accepted);
  decline?.addEventListener('click', declined);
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
