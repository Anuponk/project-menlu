// The existing summary RPC returns the official personal place and at most three podium rows.
// #1315: the same read gives the place on one constellation (`kind: 'constellation'`).
export function createAdventurePosition({ rpc, owner, enabled, now = Date.now, kind = 'adventure' }) {
  const entries = new Map();
  function load(adventure) {
    const user = owner();
    if (!enabled() || !user || !adventure) return Promise.resolve(null);
    const key = user + ':' + adventure;
    const cached = entries.get(key);
    if (cached && (cached.pending || now() < cached.expires)) return cached.promise;
    const entry = { pending: true, expires: 0 };
    entry.promise = Promise.resolve()
      .then(() =>
        rpc('lumen_group_ranking', {
          p_kind: kind,
          p_id: adventure,
          p_offset: 0,
          p_limit: 0,
        }),
      )
      .then((result) => {
        const place =
          !result.error && result.data?.scoringVersion === 2 ? result.data.personal?.place : null;
        return Number.isSafeInteger(place) && place > 0 ? place : null;
      })
      .catch(() => null)
      .then((place) => {
        entry.pending = false;
        entry.expires = now() + 60000;
        return owner() === user && enabled() ? place : null;
      });
    entries.set(key, entry);
    return entry.promise.then((place) => (owner() === user && enabled() ? place : null));
  }
  return { load };
}
