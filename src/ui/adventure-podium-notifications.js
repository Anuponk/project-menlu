import { withinTime } from './daily-push.js';

const OFF_CACHE = 5 * 60_000;

// Account preference, not the operating system's push permission. No new polling.
export function createAdventurePodiumClient({ rpc, owner, win, now = Date.now }) {
  let slot;
  function account() {
    const id = owner();
    if (slot?.id !== id) slot = id ? { id, version: 0, cached: null, offUntil: 0 } : null;
    return slot;
  }
  async function request(preference, fresh) {
    const active = account();
    if (!active) return null;
    if (preference === undefined && active.writing) await active.writing.catch(() => {});
    if (account() !== active) return null;
    if (preference === undefined && !fresh && active.offUntil > now()) return active.cached;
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
        active.offUntil = now() + OFF_CACHE;
        return active.cached;
      }
      throw new Error('podium_notifications_unavailable');
    }
    const events = data.enabled && Array.isArray(data.events) ? data.events.slice(0, 20) : [];
    active.cached = { enabled: data.enabled, events };
    active.offUntil = data.enabled ? 0 : now() + OFF_CACHE;
    return active.cached;
  }
  return {
    read: (fresh = false) => request(undefined, fresh),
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
