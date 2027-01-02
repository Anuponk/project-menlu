// #1589: the code of a personal invitation link (/go/?s=invite&i=<code>). The link page keeps
// it on a device that has never played; the game, on the same site, gives it once to the server
// with the player's own identity. No contact, no fingerprint; nothing is kept when the player
// refused the audience measurement. Contract: docs/CELESTIAL_VOYAGER_1585.md.
export const INVITE_KEY = 'lumenVoyagerInviteV1';
export const INVITE_KEEP_MS = 7 * 24 * 3600e3;
const CODE = /^[a-z0-9]{12}$/;

export const inviteUrl = (page, code) => {
  const url = new URL(page);
  url.searchParams.set('i', code);
  return url.href;
};
export function createInviteReceiver({ storage, optedOut, now = () => Date.now() }) {
  const read = () => {
    try {
      const kept = JSON.parse(storage?.getItem(INVITE_KEY) || 'null');
      return CODE.test(kept?.code) && now() - kept.at < INVITE_KEEP_MS && now() >= kept.at ? kept : null;
    } catch {
      return null;
    }
  };
  const forget = () => {
    try {
      storage?.removeItem(INVITE_KEY);
    } catch {
      /* Refused storage: there was nothing to forget. */
    }
  };
  let flight = null;
  return {
    forget,
    pending: () => !!read(),
    capture(href, { newPlayer }) {
      const code = new URL(href).searchParams.get('i');
      if (!newPlayer || !CODE.test(code) || optedOut() || read()) return;
      try {
        storage?.setItem(INVITE_KEY, JSON.stringify({ code, at: now() }));
      } catch {
        /* An invitation never blocks the game. */
      }
    },
    send(client) {
      const kept = read();
      if (!kept || !client || flight) return flight ?? Promise.resolve(false);
      if (optedOut()) {
        forget();
        return Promise.resolve(false);
      }
      flight = Promise.resolve(client.rpc('lumen_voyager_referral', { p_code: kept.code }))
        .then(({ error } = {}) => {
          if (error && error.code !== 'PGRST202') return false;
          forget();
          return !error;
        })
        .catch(() => false)
        .finally(() => {
          flight = null;
        });
      return flight;
    },
  };
}
