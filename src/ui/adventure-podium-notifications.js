import { withinTime } from './daily-push.js';

// On by default for every account: passive bell refreshes share one read per 5 minutes.
const PASSIVE_CACHE = 5 * 60_000;

// Account preference, not the operating system's push permission. No new polling.
export function createAdventurePodiumClient({ rpc, owner, win, now = Date.now }) {
  let slot;
  function account() {
    const id = owner();
    if (slot?.id !== id) slot = id ? { id, version: 0, cached: null, freshUntil: 0 } : null;
    return slot;
  }
  async function request(preference, fresh) {
    const active = account();
    if (!active) return null;
    if (preference === undefined && active.writing) await active.writing.catch(() => {});
    if (account() !== active) return null;
    if (preference === undefined && !fresh && active.freshUntil > now()) return active.cached;
    const version = ++active.version;
    const { data, error } = await withinTime(
      win,
      rpc('lumen_adventure_podium_v1', {
        p_expected_user_id: active.id,
        ...(preference === undefined ? {} : { p_enabled: preference }),
      }),
      4000,
      'podium_notifications_timeout',
    );
    if (account() !== active || version !== active.version) return null;
    if (error || typeof data?.enabled !== 'boolean') {
      if (preference === undefined && !fresh) {
        active.freshUntil = now() + PASSIVE_CACHE;
        return active.cached;
      }
      throw new Error('podium_notifications_unavailable');
    }
    const events = data.enabled && Array.isArray(data.events) ? data.events.slice(0, 20) : [];
    active.cached = { enabled: data.enabled, events };
    active.freshUntil = now() + PASSIVE_CACHE;
    return active.cached;
  }
  return {
    read: (fresh = false) => request(undefined, fresh),
    // The bell itself: opening it reads again; a failed read keeps the last known list.
    async events(fresh = false) {
      const result = await request(undefined, fresh).catch(() => account()?.cached);
      return result?.events ?? [];
    },
    set(enabled) {
      const active = account();
      if (!active) return Promise.resolve(null);
      const pending = request(enabled, true);
      active.writing = pending;
      return pending.finally(() => {
        if (active.writing === pending) active.writing = null;
      });
    },
  };
}
