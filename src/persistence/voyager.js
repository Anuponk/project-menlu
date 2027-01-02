// #1585 « Voyageur céleste »: am I eligible, and my last known voyage. The server decides
// (mode off, pilot or all); this module only asks it rarely and remembers the answer.
// Nothing is shown before a positive answer, and a positive answer dies after a day without
// news, so a device left offline does not keep a closed pilot open.
// Contract: docs/CELESTIAL_VOYAGER_1585.md.
import { voyagerModel } from '../campaign/voyager-catalogue.js';

export const VOYAGER_KEY = 'lumenVoyagerV1';
export const VOYAGER_KEEP_MS = 24 * 3600e3;
// « Not for you » is asked again after six hours, or ten minutes when Mon espace opens.
export const VOYAGER_CLOSED_MS = 6 * 3600e3;
export const VOYAGER_OPENED_MS = 10 * 60e3;
export const VOYAGER_OPEN_MS = 5 * 60e3;
export const VOYAGER_LOOKS_MS = 10 * 60e3;
export const VOYAGER_LOOKS_MAX = 60;

const nameKey = (name) => String(name ?? '').trim().toLowerCase();

export function createVoyager({ storage, owner, rpc, now = () => Date.now(), onChange = () => {} }) {
  let known = null,
    flight = null,
    invite = null;
  const looks = new Map();
  try {
    const kept = JSON.parse(storage?.getItem(VOYAGER_KEY) || 'null');
    if (typeof kept?.owner === 'string' && Number.isFinite(kept.at) && kept.at <= now()) known = kept;
  } catch {
    /* An unreadable memory opens nothing. */
  }
  const mine = () => (known && known.owner === owner() ? known : null);
  const open = () => {
    const entry = mine();
    return !!entry?.data && now() - entry.at < VOYAGER_KEEP_MS;
  };
  function keep(data, fresh = data) {
    known = { owner: owner(), at: now(), data };
    if (!data) looks.clear();
    try {
      // « fresh » is announced once: it is never read back from the memory.
      storage?.setItem(VOYAGER_KEY, JSON.stringify(data ? { ...known, data: { ...data, fresh: [], equipped: {} } } : known));
    } catch {
      /* A full storage only costs one more read at the next opening. */
    }
    onChange(fresh);
  }
  async function call(name, args) {
    const asked = owner();
    const { data, error } = (await rpc(name, args)) ?? {};
    if (owner() !== asked) throw Error('voyager_owner_changed');
    if (error) {
      // Closed meanwhile, or a server without the function: the screens leave at once.
      if (error.code === 'PGRST202' || (error.code === '42501' && /voyager_unavailable/.test(error.message ?? ''))) keep(null);
      throw Error(error.message || 'voyager_failed');
    }
    return data;
  }
  return {
    active: open,
    model: () => (open() ? voyagerModel(mine().data) : null),
    readAt: () => mine()?.at ?? null,
    refresh({ won = false, opened = false } = {}) {
      const id = owner();
      if (!id) return Promise.resolve(false);
      const entry = mine();
      const wait = entry?.data ? (won ? 0 : VOYAGER_OPEN_MS) : opened ? VOYAGER_OPENED_MS : VOYAGER_CLOSED_MS;
      if (entry && now() - entry.at < wait) return Promise.resolve(false);
      // A win during a read waits for it, then asks again: its level is never skipped.
      if (flight) return won && entry?.data ? flight.then(() => this.refresh({ won })) : flight;
      flight = call('lumen_voyager', { p_expected_user_id: id })
        .then((data) => {
          keep(voyagerModel(data) ? data : null);
          return true;
        })
        .catch(() => false)
        .finally(() => {
          flight = null;
        });
      return flight;
    },
    async equip(look) {
      const id = owner();
      const saved = await call('lumen_voyager_equip', {
        p_expected_user_id: id, p_guardian: look.guardian, p_frame: look.frame, p_halo: look.halo, p_title: look.title ?? null,
      });
      const entry = mine();
      if (entry?.data) keep({ ...entry.data, look: saved, fresh: [], equipped: {} });
      return saved;
    },
    // #1598: one page of the career ranking. Never kept on the device, never computed here.
    // `month` (« 2026-12-01 »): a past month; a server that does not know it never offers one.
    career: (scope, offset, limit, month = null) =>
      call('lumen_voyager_career', { p_expected_user_id: owner(), p_scope: scope, p_offset: offset, p_limit: limit, ...(month ? { p_month: month } : {}) }),
    // One stable code per account: asked at the first share of a visit, then remembered.
    async inviteCode() {
      const id = owner();
      // No code leaves the pilot: the ordinary invitation is used instead (#1590).
      if (!open() || mine().data.invites !== true) return null;
      if (invite?.owner !== id) invite = { owner: id, code: await call('lumen_voyager_invite', { p_expected_user_id: id }) };
      return invite.code;
    },
    // Appearance of names already on screen: one grouped read, kept ten minutes, a name
    // without an appearance included.
    async looks(names) {
      if (!open()) return new Map();
      const wanted = [...new Set(names.map(nameKey).filter(Boolean))];
      const missing = wanted.filter((name) => !(now() - looks.get(name)?.at < VOYAGER_LOOKS_MS)).slice(0, VOYAGER_LOOKS_MAX);
      if (missing.length) {
        const at = now();
        // Marked before the answer: a failure or a second screen does not ask again in a loop.
        for (const name of missing) looks.set(name, { at, look: looks.get(name)?.look ?? null });
        try {
          for (const row of (await call('lumen_voyager_looks', { p_nicknames: missing })) ?? []) looks.set(nameKey(row.nickname), { at, look: row });
        } catch {
          /* The ranking stays as it is without appearances. */
        }
      }
      return new Map(wanted.map((name) => [name, looks.get(name)?.look ?? null]));
    },
    knownLook: (name) => (open() ? (looks.get(nameKey(name))?.look ?? null) : null),
  };
}
