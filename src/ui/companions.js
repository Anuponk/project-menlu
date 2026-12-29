// #1545: the 30 virtual companions, time marks beside a ranking. They come from their own
// read (`lumen_companions`), never from the ranking: no rank, no podium, no headcount.
// A read that fails, or a server that does not know them yet, leaves the ranking alone.
export function companionScope(args) {
  return args?.p_scope === 'general' && ['quest', 'daily'].includes(args?.p_kind);
}

export async function readCompanions(rpc, args) {
  if (!companionScope(args)) return [];
  try {
    const { data, error } = await rpc('lumen_companions', {
      p_kind: args.p_kind,
      p_id: args.p_id ?? null,
      p_grid_revision: args.p_grid_revision ?? null,
      p_day: args.p_day ?? null,
    });
    return error ? [] : companionList(data);
  } catch {
    return [];
  }
}

export function companionList(data) {
  if (data?.version !== 1 || !Array.isArray(data.companions)) return [];
  const seen = new Set();
  const list = data.companions.filter(
    (c) =>
      Number.isSafeInteger(c?.score) &&
      c.score > 0 &&
      typeof c.nickname === 'string' &&
      Number.isSafeInteger(c.id) &&
      !seen.has(c.id) &&
      seen.add(c.id),
  );
  return list
    .map((c) => ({ id: c.id, nickname: c.nickname, score: c.score, companion: true }))
    .sort((a, b) => a.score - b.score || a.id - b.id);
}

// One page of the list: its human rows after the podium, with the companions whose time
// falls inside this page. A companion is after a human with the same time, and always
// after the third human. `after`: last human score of the previous page (null: first
// page). Over all the pages, each companion is shown exactly once.
export function mergeCompanions(rows, companions, { after = null, more = false } = {}) {
  const listed = rows.filter((row) => row.position > 3);
  // A first page that holds the podium alone: the next page starts the list.
  if (!listed.length && more) return listed;
  const last = listed.at(-1)?.score ?? Infinity;
  const pending = companions.filter(
    (c) => (after === null || c.score >= after) && (!more || c.score < last),
  );
  const merged = [];
  for (const row of listed) {
    while (pending.length && pending[0].score < row.score) merged.push(pending.shift());
    merged.push(row);
  }
  return merged.concat(pending);
}
