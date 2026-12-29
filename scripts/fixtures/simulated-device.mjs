// One fictitious device: the game's real commands and durable queues over a network that fails
// (#1465). Shared by outage-matrix-tests and long-play-simulation (#1527).
import { randomUUID } from 'node:crypto';

export function generator(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)] };
}
export const FAULTS = ['refused', 'lost', 'late', 'expired', 'saturated'];
// serve(user, world, name, args) answers as the server; `world.clock` is the time of day.
export function deviceFactory({ serve, quests, seen }) {
  return function createDevice(user, world, random, code) {
    const data = new Map();
    const storage = { full: false, get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null,
      setItem(k, v) { if (this.full) throw Object.assign(Error('full'), { name: 'QuotaExceededError' }); data.set(k, String(v)); }, removeItem: (k) => void data.delete(k) };
    const absent = async () => { throw Error('IndexedDB unavailable'); };
    // Only one durable store here (localStorage), the harder case; the game reads both.
    const fallback = { entries: async () => [], get: absent, put: absent, remove: absent };
    const device = { storage, code, base: null, sequence: 0, attempt: randomUUID(), timing: false };
    const queue = (namespace) => device.code.createDurableCanonicalVictoryOutbox(storage, { fallback, namespace, now: () => new Date(world.clock).toISOString() });
    device.client = { rpc: async (name, args) => {
      const fault = world.outage && random.chance(world.outage) ? random.pick(FAULTS) : null;
      if (!fault) return serve(user, world, name, args);
      seen[fault]++;
      if (fault === 'expired') return { data: null, error: { code: 'PGRST303', message: 'JWT expired' }, status: 401 };
      if (fault === 'saturated') return { data: null, error: { code: '57014', message: 'statement timeout' }, status: 504 };
      if (fault === 'lost') await serve(user, world, name, args);
      if (fault === 'late') world.late.push(() => serve(user, world, name, args));
      throw new TypeError('Failed to fetch');
    } };
    // A page load: nothing survives but the storage.
    device.start = () => {
      device.victories = queue('Canonical');
      device.wallet = queue('Wallet');
      device.ranking = device.code.createRankingClient({ storage, now: () => world.clock, getContext: () => ({ owner: user, client: device.client }) });
    };
    // What hydration and the reconnection do: session renewed, receipts first, then commands.
    device.wake = async () => {
      await device.victories.resume(user, { kind: 'auth' });
      const { replayCanonicalVictoryOutbox, commitCanonicalVictoryViaLedger, loadCommittedCanonicalAttempt, commitWalletCommand } = device.code;
      await replayCanonicalVictoryOutbox(device.victories, user,
        (questId, reward, options) => commitCanonicalVictoryViaLedger(device.client, questId, reward, { ...options, base: device.base }),
        { recoverCommitted: async (entry) => {
          const quest = quests.find((q) => q.id === entry.questId);
          const committed = await loadCommittedCanonicalAttempt(device.client, quest, entry.operationId, { userId: user });
          if (!committed) return null;
          await device.victories.archiveRecreatedCapture(user, entry, committed);
          return committed;
        } });
      for (const entry of await device.wallet.pending(user))
        try {
          await commitWalletCommand(device.client, user, entry.operationId, entry.reward.request);
          await device.wallet.acknowledge(user, 'wallet', entry.reward, entry.operationId);
        } catch {}
      // Last, as in the game: a score needs the receipt of its victory.
      try { await device.ranking.flush(); } catch {}
    };
    device.start();
    return device;
  };
}
