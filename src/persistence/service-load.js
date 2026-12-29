// @ts-check
// #1461, #1463: one view of the game service for the whole page, and a bound on what may wait.
// Saves, victories, results, purchases and the account always leave at once: they are only
// observed. Secondary reads (rankings, boards, friends, statistics) share a few places, wait
// their turn when the service is slow, and are answered « busy » here while it is down. Their
// screens already show an unavailable read. Contract: docs/SERVICE_LOAD_1463.md.
//
//   normal → slow (long answers)            → normal
//   normal | slow → down (three refusals)   → recovering (one read at a time) → normal
import { PAUSED_CALLS } from './module-pauses.js';

export const BUSY_CODE = 'LUMEN_SERVICE_BUSY';
export const PLACES = Object.freeze({ normal: 4, slow: 1, recovering: 1, down: 0 });
export const REFUSALS = 3;
export const REST_MS = 5000;
export const REST_MAX_MS = 45000;
export const SLOW_MS = 3000;
export const WAIT_MS = 10000;
const QUEUE = 24;

// Entries that start something for the player are not background reads.
const STARTS = new Set([
  'lumen_daily_today',
  'lumen_daily_begin',
  'lumen_daily_catchup',
  'lumen_daily_catchup_begin',
  'lumen_create_qualifying_challenge',
  'lumen_create_quest_challenge',
  'lumen_create_quest_challenge_v2',
  'lumen_create_social_challenge',
  'lumen_challenge_send_to_friend',
  'lumen_friend_request',
  'lumen_circle_create',
  'lumen_circle_invite_friend',
  'lumen_circle_link_create',
  'lumen_circle_link_join',
]);
export const SECONDARY_CALLS = Object.freeze([
  ...[...PAUSED_CALLS.rankings, ...PAUSED_CALLS.daily, ...PAUSED_CALLS.social].filter((name) => !STARTS.has(name)),
  'lumen_adventure_podium_v1',
  'lumen_my_revised_quest_stats',
  'lumen_my_seven_days',
  'lumen_premium_stats',
  'lumen_my_feedback',
]);
export const ESSENTIAL_CALLS = Object.freeze([
  'lumen_get_profile',
  'lumen_profile_digest',
  'lumen_profile_delta',
  'lumen_cas_profile',
  'lumen_cas_profile_digest',
  'lumen_cas_profile_patch',
  'lumen_commit_quest_command',
  'lumen_commit_legacy_command',
  'lumen_commit_canonical_command',
  'lumen_commit_wallet_command',
  'lumen_reconcile_acquisitions',
  'lumen_ranking_begin',
  'lumen_ranking_finish',
  'lumen_daily_finish',
]);
const READS = new Set(['lumen_get_profile', 'lumen_profile_digest', 'lumen_profile_delta']);
const secondary = new Set(SECONDARY_CALLS);
const essential = new Set(ESSENTIAL_CALLS);

// The service cannot serve now. A business refusal (rights, conflict, validation) is an answer.
/** @param {import('../../types/lumen.d.ts').RpcAnswer} [answer] */
export function serviceRefused({ error, status } = {}) {
  if (!error) return false;
  const code = String(error.code || '');
  return (
    /^(?:57014|57P0[1-3]|53\d{3}|08[0-9A-Z]{3}|PGRST00[0-3])$/.test(code) ||
    (Number.isInteger(status) && (status === 0 || status === 429 || status >= 500)) ||
    /failed to fetch|networkerror|load failed/i.test(String(error.message || ''))
  );
}

/** @param {{now?: () => number, random?: () => number, online?: () => boolean, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout, onState?: (state: string) => void}} [options] */
export function createServiceLoad({
  now = () => Date.now(),
  random = Math.random,
  online = () => globalThis.navigator?.onLine !== false,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  onState = () => {},
} = {}) {
  let state = 'normal',
    refusals = 0,
    answers = 0,
    rests = 0,
    until = 0,
    active = 0,
    writes = 0;
  const waiting = [],
    delays = [],
    flights = new Map();

  function become(next) {
    if (state === next) return;
    state = next;
    answers = 0;
    if (next === 'normal') rests = 0;
    onState(next);
    if (next === 'down') for (const entry of waiting.splice(0)) entry.give(busy());
  }
  const busy = () => ({ data: null, error: { code: BUSY_CODE, message: 'service busy' }, status: 503 });
  const median = () => [...delays].sort((a, b) => a - b)[Math.floor(delays.length / 2)];

  function refused() {
    refusals++;
    if (state === 'down' || (state !== 'recovering' && refusals < REFUSALS)) return;
    const rest = Math.min(REST_MAX_MS, REST_MS * 2 ** Math.min(rests++, 8));
    until = now() + Math.round(rest * (0.5 + 0.5 * random()));
    delays.length = 0;
    become('down');
  }
  function answered(ms) {
    refusals = 0;
    answers++;
    delays.push(ms);
    if (delays.length > 5) delays.shift();
    if (state === 'down') become('recovering');
    else if (state === 'recovering' && answers >= 3) become('normal');
    else if (state === 'normal' && delays.length === 5 && median() >= SLOW_MS) become('slow');
    else if (state === 'slow' && delays.length === 5 && median() < SLOW_MS / 2) become('normal');
  }
  // While a save is under way it has the service almost for itself.
  const places = () => (writes ? Math.min(1, PLACES[state]) : PLACES[state]);
  async function observe(call) {
    const begin = now();
    try {
      const result = await call();
      if (online()) serviceRefused(result) ? refused() : answered(now() - begin);
      return result;
    } catch (error) {
      if (online()) refused();
      throw error;
    }
  }
  function start(entry) {
    active++;
    entry.give(
      observe(entry.call).finally(() => {
        // The place first, then the next in line.
        active--;
        serve();
      }),
    );
  }
  function serve() {
    while (waiting.length && active < places()) {
      const entry = waiting.shift();
      clearTimer(entry.timer);
      start(entry);
    }
  }
  function queued(call) {
    if (!online()) return call();
    if (state === 'down' && now() >= until) become('recovering');
    if (state === 'down') return Promise.resolve(busy());
    return new Promise((give) => {
      const entry = { call, give };
      if (active < places() && !waiting.length) return start(entry);
      if (waiting.length >= QUEUE) return give(busy());
      entry.timer = setTimer(() => {
        const at = waiting.indexOf(entry);
        if (at >= 0) {
          waiting.splice(at, 1);
          give(busy());
        }
      }, WAIT_MS);
      waiting.push(entry);
    });
  }
  return {
    state: () => state,
    snapshot: () => ({ state, active, waiting: waiting.length }),
    // A save that gets through may reopen places: the queue is looked at again.
    essential(call, { write = true } = {}) {
      if (write) writes++;
      return observe(call).finally(() => {
        if (write) writes--;
        serve();
      });
    },
    // The same read asked twice at the same time leaves once; each caller owns its answer.
    secondary(key, call) {
      const flight = flights.get(key);
      if (flight) return flight.then((result) => structuredClone(result));
      const promise = Promise.resolve(queued(call)).finally(() => flights.delete(key));
      flights.set(key, promise);
      return promise;
    },
  };
}

// `owner` names the session of the moment: an answer is never shared between two accounts.
export function governServiceCalls(client, load, { owner = () => '' } = {}) {
  if (!client || typeof client.rpc !== 'function') return client;
  const call = client.rpc.bind(client);
  client.rpc = (name, ...rest) => {
    if (essential.has(name)) return load.essential(() => call(name, ...rest), { write: !READS.has(name) });
    if (secondary.has(name)) return load.secondary(JSON.stringify([owner(), name, rest]), () => call(name, ...rest));
    return call(name, ...rest);
  };
  return client;
}
