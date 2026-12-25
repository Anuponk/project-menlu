// #1504 (docs/ANALYTICS_1504.md): where and in which circumstances a guest stops playing.
// The last known state of the journey and of each attempt, kept on the device and sent
// through the guest's own anonymous session (the server reads auth.uid()). Closed lists
// and counters only: no address, no user agent, no error message, no grid content.
//
// Footprint, on purpose minimal: a gesture only updates memory. Local storage is written
// when the state changes (start, end, background, return, technical error); one call goes
// out when the app is left or after an attempt ends, only if a guest session already
// exists: the measurement never opens one. A failure waits for the next occasion and
// never reaches the game. The audience opt-out (#1251) erases what the device holds.
//
// A missing event is never an abandon: `abandoned` is only the player's confirmed choice.
// Not `lumenGuest…`: that prefix tells the first welcome that this device has already played.
export const GUEST_JOURNEY_KEY = 'lumenJourneyV1';
export const JOURNEY_SCREENS = Object.freeze([
  'play',
  'sky',
  'constellation',
  'challenges',
  'rankings',
  'social',
  'account',
  'victory',
  'invitation',
]);
export const JOURNEY_ACTIONS = Object.freeze([
  'open',
  'start',
  'board',
  'hint',
  'verify',
  'guided',
  'mistake',
  'reset',
  'pause',
  'win',
  'abandon',
  'invite_shown',
  'invite_continue',
  'signup',
]);
export const JOURNEY_ERRORS = Object.freeze(['script', 'resource', 'storage', 'session', 'sync']);
// Errors that can stop a game; the others are told apart as synchronisation problems.
const BLOCKING = new Set(['script', 'storage']);
const ATTEMPTS = 30,
  BATCH = 10,
  DAYS = 10,
  CALLS = 60,
  ERRORS = 20;
const ID = /^[A-Za-z0-9._:-]{1,80}$/;
const VERSION = /^[A-Za-z0-9._+-]{1,40}$/;

// #1503: a browser driven by a test tool never plays as a guest of the real game.
export function automatedBrowser(nav = globalThis.navigator) {
  try {
    return nav?.webdriver === true;
  } catch {
    return false;
  }
}

// How this visit was entered: a category, never the address nor the referrer.
export function guestEntry(win = globalThis, platform = 'web') {
  try {
    const params = new URL(win.location.href).searchParams,
      source = params.get('utm_source');
    if (params.has('challenge')) return 'challenge';
    if (source === 'player_share') return 'share';
    if (source === 'player_invite') return 'invite';
    if (source === 'mini_puzzle') return 'mini_puzzle';
    if (params.has('daily')) return 'daily';
    if (source) return 'campaign';
    if (platform === 'android_app') return 'play';
    if (platform === 'ios_pwa' || win.matchMedia?.('(display-mode: standalone)')?.matches) return 'install';
    const referrer = String(win.document?.referrer || '');
    return referrer && new URL(referrer).origin !== win.location.origin ? 'referral' : 'direct';
  } catch {
    return 'unknown';
  }
}

// The category of a window error; null for what is not a fault of the game (an extension,
// a harmless browser notice, a lost connection).
export function journeyErrorKind(event, origin = globalThis.location?.origin) {
  try {
    if (event?.type === 'unhandledrejection') {
      const reason = event.reason;
      if (!(reason instanceof Error) || /fetch|network|load failed|abort/i.test(reason.name + ' ' + reason.message)) return null;
      return ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError'].includes(reason.name) ? 'script' : null;
    }
    const tag = event?.target?.tagName;
    if (tag === 'SCRIPT') return 'resource';
    if (tag) return null;
    return event?.error && String(event.filename || '').startsWith(origin) ? 'script' : null;
  } catch {
    return null;
  }
}

const parisDay = (at) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(at));
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
};
const count = (value) => (Number.isSafeInteger(value) && value > 0 ? Math.min(value, 999) : 0);
const seconds = (ms) => (Number.isFinite(ms) && ms > 0 ? Math.min(21600, Math.round(ms / 1000)) : 0);

// mode(): 'guest' (measured), 'account' (what the device holds is forgotten) or 'off'
// (QA, a session still being read: nothing is noted). session(): the existing guest
// session ({owner, client}) or null. attempt(): the live attempt, to read its active time.
// questOf(attempt): its catalogue identifier (the first quests keep a number on the device).
export function createGuestJourney({
  storage = globalThis.localStorage,
  mode = () => 'off',
  session = () => null,
  attempt = () => null,
  questOf = (a) => a.questId,
  optedOut = () => false,
  platform = () => 'web',
  version = () => null,
  queue = () => ({}),
  entry = () => 'unknown',
  shownAt = null,
  now = () => Date.now(),
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
  delayMs = 4000,
} = {}) {
  let state = null,
    hidden = false,
    timer = null,
    sending = null,
    calls = 0,
    errors = 0,
    refused = false,
    screen = null;
  // Attempts seen by this page: a stored one that is seen again is a return.
  const live = new Set();
  const iso = () => new Date(now()).toISOString();
  const safe = (fn, fallback) => {
    try {
      return fn() ?? fallback;
    } catch {
      return fallback;
    }
  };

  function read() {
    try {
      const saved = JSON.parse(storage.getItem(GUEST_JOURNEY_KEY) || 'null');
      if (saved?.v === 1 && Array.isArray(saved.items) && Number.isSafeInteger(saved.rev)) return saved;
    } catch {}
    return null;
  }
  function ready() {
    if (safe(optedOut, true)) {
      forget();
      return false;
    }
    const current = safe(mode, 'off');
    if (current === 'account') forget();
    if (current !== 'guest') return false;
    state ??= read() ?? {
      v: 1,
      owner: null,
      rev: 0,
      entry: safe(entry, 'unknown'),
      shownAt: shownAt ? new Date(shownAt).toISOString() : iso(),
      firstAt: null,
      screen: null,
      action: 'open',
      signal: 'start',
      at: iso(),
      error: null,
      errorAt: null,
      days: [],
      current: null,
      items: [],
      dirty: true,
    };
    return true;
  }
  function persist() {
    try {
      storage.setItem(GUEST_JOURNEY_KEY, JSON.stringify(state));
    } catch {}
  }
  function touch(signal, action) {
    state.at = iso();
    state.signal = signal;
    if (action) state.action = action;
    state.dirty = true;
    const day = parisDay(now());
    if (!state.days.includes(day)) state.days = [...state.days, day].slice(-DAYS);
  }
  const itemOf = (id) => state.items.find((item) => item.id === id);
  const current = () => {
    const item = state.current && itemOf(state.current);
    return item?.outcome === 'open' ? item : null;
  };
  function mark(item, signal, action) {
    item.at = iso();
    item.signal = signal;
    if (action) item.action = action;
    if (screen) item.screen = screen;
    item.dirty = true;
  }
  function measure(item, a) {
    if (a?.attemptId !== item.id) return;
    item.seconds = Math.max(item.seconds, seconds(Number(a.activeDuration)));
    item.hints = count(a.helpUses?.hint);
    item.verifies = count(a.helpUses?.verify);
    item.guided = count(a.helpUses?.guided);
    item.resets = count(a.resetCount);
    item.mistake = !!a.mistakeCommitted;
  }
  function trim() {
    while (state.items.length > ATTEMPTS) {
      const settled = state.items.findIndex((item) => !item.dirty && item.id !== state.current);
      state.items.splice(settled < 0 ? 0 : settled, 1);
    }
  }
  function end(item, outcome, action) {
    item.outcome = outcome;
    item.errorOpen = false;
    mark(item, 'end', action);
    if (state.current === item.id) state.current = null;
  }

  // Every change of the live attempt, gestures included: memory only, unless it starts or ends.
  function observe(a) {
    try {
      if (!ready()) return;
      const previous = current();
      if (!a?.attemptId || !a.startedAt || !ID.test(a.attemptId)) {
        // Another grid is on the table: the open attempt is no longer being played.
        if (previous && previous.id !== a?.attemptId && previous.signal !== 'switch') {
          mark(previous, 'switch');
          state.current = null;
          persist();
        }
        return;
      }
      let item = itemOf(a.attemptId);
      const over = a.state === 'COMPLETED' || a.state === 'ABANDONED';
      if (item ? item.outcome !== 'open' : over) return;
      let changed = false,
        action = null;
      if (!item) {
        const quest = String(questOf(a) ?? '');
        if (!ID.test(quest)) return;
        item = {
          id: a.attemptId,
          rev: 0,
          quest,
          kind: a.mode === 'challenge' ? 'challenge' : a.mode === 'replay' ? 'replay' : 'new',
          startedAt: new Date(a.startedAt).toISOString(),
          outcome: 'open',
          seconds: 0,
          hints: 0,
          verifies: 0,
          guided: 0,
          resets: 0,
          mistake: false,
          backgrounds: 0,
          resumes: 0,
          screen: screen ?? 'play',
          error: null,
          errorOpen: false,
        };
        state.items.push(item);
        state.firstAt ??= iso();
        mark(item, 'start', 'start');
        action = 'start';
        changed = true;
      } else if (!live.has(item.id) || item.signal === 'switch') {
        item.resumes = count(item.resumes + 1);
        mark(item, 'resume');
        changed = true;
      }
      live.add(item.id);
      if (screen === 'victory' || screen === 'invitation') state.screen = screen = 'play';
      if (previous && previous !== item) mark(previous, 'switch');
      state.current = item.id;
      if (!action) {
        if (count(a.helpUses?.hint) > item.hints) action = 'hint';
        else if (count(a.helpUses?.verify) > item.verifies) action = 'verify';
        else if (count(a.helpUses?.guided) > item.guided) action = 'guided';
        else if (count(a.resetCount) > item.resets) action = 'reset';
        else if (a.mistakeCommitted && !item.mistake) action = 'mistake';
        else if (a.state === 'PAUSED') action = changed || hidden ? null : 'pause';
        else if (!changed && a.state === 'RUNNING') action = 'board';
      }
      measure(item, a);
      if (over) {
        const won = a.state === 'COMPLETED';
        end(item, won ? 'won' : 'abandoned', won ? 'win' : 'abandon');
        touch('end', won ? 'win' : 'abandon');
        if (won) state.screen = screen = 'victory';
        changed = true;
        schedule();
      } else {
        // The player acted after an error: the game was still playable.
        if (action && action !== 'pause') item.errorOpen = false;
        if (action) {
          item.action = action;
          item.at = iso();
          item.dirty = true;
        }
        touch(changed ? item.signal : 'action', action);
      }
      if (changed) {
        trim();
        persist();
      }
    } catch {}
  }
  // An attempt whose place was taken by another one (#1251 closure of the attempt engine).
  function closed(a, outcome) {
    try {
      if (outcome !== 'replaced' || !ready()) return;
      const item = itemOf(a?.attemptId);
      if (item?.outcome !== 'open') return;
      measure(item, a);
      end(item, 'replaced');
      persist();
    } catch {}
  }
  function view(name) {
    try {
      if (!JOURNEY_SCREENS.includes(name) || name === screen || !ready()) return;
      state.screen = screen = name;
      touch('action');
    } catch {}
  }
  function act(name) {
    try {
      if (!JOURNEY_ACTIONS.includes(name) || !ready()) return;
      if (name === 'invite_shown') state.screen = screen = 'invitation';
      touch('action', name);
      persist();
    } catch {}
  }
  function error(kind) {
    try {
      if (!JOURNEY_ERRORS.includes(kind) || errors >= ERRORS || !ready()) return;
      errors++;
      state.error = kind;
      state.errorAt = iso();
      state.dirty = true;
      const item = current();
      if (item) {
        item.error = kind;
        item.dirty = true;
        if (BLOCKING.has(kind)) {
          item.errorOpen = true;
          mark(item, 'error');
          touch('error');
        }
      }
      persist();
    } catch {}
  }
  function background() {
    try {
      if (hidden || !ready()) return;
      hidden = true;
      const item = current();
      if (item) {
        measure(item, safe(attempt, null));
        item.backgrounds = count(item.backgrounds + 1);
        mark(item, 'background');
      }
      touch('background');
      persist();
      void flush();
    } catch {}
  }
  function foreground() {
    try {
      if (!hidden) return;
      hidden = false;
      if (!ready()) return;
      const item = current();
      if (item) {
        item.resumes = count(item.resumes + 1);
        mark(item, 'resume');
      }
      touch('resume');
      persist();
    } catch {}
  }
  function schedule() {
    if (timer) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      void flush();
    }, delayMs);
  }
  function forget() {
    if (timer) clearTimer(timer);
    timer = null;
    state = null;
    live.clear();
    try {
      if (storage.getItem(GUEST_JOURNEY_KEY) !== null) storage.removeItem(GUEST_JOURNEY_KEY);
    } catch {}
  }
  // A new revision for everything that changed, kept before it is sent: the same call can
  // then be repeated without counting twice.
  function seal() {
    if (state.dirty) {
      state.rev++;
      state.dirty = false;
    }
    for (const item of state.items)
      if (item.dirty) {
        item.rev++;
        item.dirty = false;
        item.unsent = true;
      }
    persist();
  }
  function payload() {
    const waiting = safe(queue, {}),
      release = String(safe(version, '') || '');
    const common = { platform: safe(platform, 'web'), version: VERSION.test(release) ? release : null };
    return {
      p_journey: {
        rev: state.rev,
        entry: state.entry,
        shown_at: state.shownAt,
        first_action_at: state.firstAt,
        screen: state.screen,
        action: state.action,
        signal: state.signal,
        last_at: state.at,
        pending: count(waiting.pending),
        failures: count(waiting.failures),
        error: state.error,
        error_at: state.errorAt,
        days: state.days,
        ...common,
      },
      p_attempts: state.items
        .filter((item) => item.unsent)
        .slice(0, BATCH)
        .map((item) => ({
          id: item.id,
          rev: item.rev,
          quest: item.quest,
          kind: item.kind,
          started_at: item.startedAt,
          outcome: item.outcome,
          signal: item.signal,
          last_at: item.at,
          seconds: item.seconds,
          hints: item.hints,
          verifies: item.verifies,
          guided: item.guided,
          resets: item.resets,
          mistake: item.mistake,
          backgrounds: item.backgrounds,
          resumes: item.resumes,
          screen: item.screen,
          action: item.action,
          error: item.error,
          error_open: item.errorOpen,
          ...common,
        })),
      p_sent_at: iso(),
    };
  }
  async function send() {
    if (refused || calls >= CALLS || !ready()) return false;
    const guest = await session();
    if (!guest?.owner || !guest.client || !ready()) return false;
    // Another guest identity on this device: what the previous one did is not sent with it.
    if (state.owner && state.owner !== guest.owner) {
      forget();
      if (!ready()) return false;
    }
    state.owner = guest.owner;
    seal();
    const body = payload(),
      kept = state;
    calls++;
    const { error: failure } = await guest.client.rpc('lumen_guest_journey_sync', body);
    if (failure?.code === 'PGRST202') refused = true;
    if (failure && failure.code !== '22023') return false;
    if (state !== kept) return false;
    for (const sent of body.p_attempts) {
      const item = itemOf(sent.id);
      if (item?.rev === sent.rev) item.unsent = false;
    }
    state.items = state.items.filter((item) => item.outcome === 'open' || item.unsent || item.dirty);
    persist();
    return true;
  }
  function flush() {
    return (sending ??= send()
      .catch(() => false)
      .finally(() => {
        sending = null;
      }));
  }
  return {
    observe,
    closed,
    view,
    act,
    error,
    background,
    foreground,
    flush,
    forget,
    snapshot: () => (state ? JSON.parse(JSON.stringify(state)) : null),
  };
}
