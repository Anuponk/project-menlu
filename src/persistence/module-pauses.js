// #1458: emergency pauses decided in the cockpit, one per module. The game never waits for
// them: the last known answer applies at once, a missing or unreadable one pauses nothing new.
// A paused module makes no new entry. What is already started, owned or pending keeps its
// calls: results and victories, purchase confirmation and restoration, leaving or removing.
// Contract: docs/MODULE_PAUSES_1458.md.
export const PAUSABLE_MODULES = ['rankings', 'daily', 'notifications', 'purchases', 'social', 'animations'];
export const PAUSES_KEY = 'lumenModulePausesV1';
export const PAUSES_READ_MS = 15 * 60e3;
// A server that does not have the function yet is asked again only after this delay.
export const PAUSES_ABSENT_MS = 6 * 3600e3;
// Without any answer for a day, an old pause stops applying: the server may have resumed.
export const PAUSES_KEEP_MS = 24 * 3600e3;
export const PAUSED_CODE = 'LUMEN_MODULE_PAUSED';

export const PAUSED_CALLS = {
  rankings: ['lumen_ranking_board', 'lumen_group_ranking', 'lumen_group_ranking_friends', 'lumen_competition_ranking', 'lumen_my_quest_places'],
  daily: [
    'lumen_daily_today',
    'lumen_daily_begin',
    'lumen_daily_catchup',
    'lumen_daily_catchup_begin',
    'lumen_daily_board',
    'lumen_daily_week',
    'lumen_daily_week_board',
    'lumen_daily_archive',
    'lumen_daily_recap',
    'lumen_daily_recap_peek',
  ],
  purchases: ['lumen_prepare_play_purchase'],
  social: [
    'lumen_create_qualifying_challenge',
    'lumen_create_quest_challenge',
    'lumen_create_quest_challenge_v2',
    'lumen_create_social_challenge',
    'lumen_challenge_inbox',
    'lumen_challenge_send_to_friend',
    'lumen_friend_find',
    'lumen_friend_list',
    'lumen_friend_request',
    'lumen_friend_search',
    'lumen_circle_board',
    'lumen_circle_create',
    'lumen_circle_detail',
    'lumen_circle_invite_friend',
    'lumen_circle_link_create',
    'lumen_circle_link_join',
    'lumen_circle_link_preview',
    'lumen_circle_list',
  ],
};
const moduleOf = new Map(Object.entries(PAUSED_CALLS).flatMap(([module, calls]) => calls.map((name) => [name, module])));

const known = (list) => PAUSABLE_MODULES.filter((module) => Array.isArray(list) && list.includes(module));

export function createModulePauses({ storage, now = () => Date.now(), onChange = () => {} } = {}) {
  let paused = [],
    heardAt = 0,
    askedAt = 0,
    flight = null;
  try {
    const kept = JSON.parse(storage?.getItem(PAUSES_KEY) || 'null');
    if (Number.isFinite(kept?.at) && kept.at <= now() && now() - kept.at < PAUSES_KEEP_MS) {
      paused = known(kept.paused);
      heardAt = kept.at;
      if (kept.absent === true && now() - kept.at < PAUSES_ABSENT_MS) askedAt = kept.at + PAUSES_ABSENT_MS - PAUSES_READ_MS;
    }
  } catch {
    /* An unreadable memory pauses nothing. */
  }
  function apply(next) {
    const changed = PAUSABLE_MODULES.filter((module) => paused.includes(module) !== next.includes(module));
    paused = next;
    if (changed.length) onChange(changed);
  }
  // Pauses older than a day end here, even if the page stayed open without network.
  const isPaused = (module) => paused.includes(module) && now() - heardAt < PAUSES_KEEP_MS;
  return {
    isPaused,
    list: () => PAUSABLE_MODULES.filter(isPaused),
    // One small public read, at most every fifteen minutes, whatever its answer.
    refresh(read) {
      if (flight) return flight;
      if (askedAt && now() - askedAt < PAUSES_READ_MS) return Promise.resolve(false);
      askedAt = now();
      flight = Promise.resolve()
        .then(read)
        .then(({ data, error } = {}) => {
          if (error?.code === 'PGRST202') {
            askedAt = now() + PAUSES_ABSENT_MS - PAUSES_READ_MS;
            try {
              storage?.setItem(PAUSES_KEY, JSON.stringify({ at: now(), paused: [], absent: true }));
            } catch {
              /* Asked again at the next opening. */
            }
            return false;
          }
          if (error || !Array.isArray(data)) return false;
          heardAt = now();
          const next = known(data);
          try {
            if (next.length) storage?.setItem(PAUSES_KEY, JSON.stringify({ at: heardAt, paused: next }));
            else storage?.removeItem(PAUSES_KEY);
          } catch {
            /* A full store only loses the memory of the pause. */
          }
          apply(next);
          return true;
        })
        .catch(() => false)
        .finally(() => {
          flight = null;
        });
      return flight;
    },
  };
}

// Every screen already handles a call that fails: a paused module is answered here, without
// network. The daily answers « closed », the state its entries already know how to show.
export function guardPausedCalls(client, pauses) {
  if (!client || typeof client.rpc !== 'function') return client;
  const call = client.rpc.bind(client);
  client.rpc = (name, ...rest) => {
    const module = moduleOf.get(name);
    if (!module || !pauses.isPaused(module)) return call(name, ...rest);
    return Promise.resolve(
      name === 'lumen_daily_today'
        ? { data: { enabled: false }, error: null }
        : { data: null, error: { code: PAUSED_CODE, message: 'module paused: ' + module } },
    );
  };
  return client;
}

// Animations at rest: the same state as the system's reduced motion, which every animation of
// the game already respects. The style sheet cannot be told, so its animations end at once.
export function applyStillness(win, still) {
  const root = win?.document?.documentElement;
  if (!root) return;
  root.toggleAttribute('data-lumen-still', still);
  const native = win.matchMedia?.lumenNative ?? win.matchMedia;
  if (!native) return;
  if (!still) {
    if (win.matchMedia.lumenNative) win.matchMedia = native;
    return;
  }
  if (win.matchMedia.lumenNative) return;
  const quiet = (query) => {
    const list = native.call(win, query);
    return /^\(prefers-reduced-motion:\s*reduce\)$/.test(String(query).trim())
      ? { matches: true, media: list.media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
      : list;
  };
  quiet.lumenNative = native;
  win.matchMedia = quiet;
}
