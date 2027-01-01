// #1545: the virtual companions, simulated times beside a ranking. They come from their own
// read (`lumen_companions`), never from the ranking: no official rank, podium or headcount.
// #1580: on screen they complete the comparison list, and its podium when players are missing.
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

// #1580: the podium of the comparison. The players first, as the server ranks them; the
// fastest companions take the places left empty. `rest`: the companions still to be listed.
export function comparisonPodium(top, companions) {
  const free = Math.max(0, 3 - top.length);
  const added = companions.slice(0, free).map((row, i) => ({
    ...row,
    position: top.length + i + 1,
    place: top.length + i + 1,
  }));
  return { top: [...top, ...added], rest: companions.slice(added.length) };
}

// #1580: the line number of each row in the comparison list. A player keeps its official
// place in the data; `line` only counts the simulated times listed before it.
export function comparisonLines(rows, companions, players) {
  const before = (score) => companions.filter((c) => c.score < score).length;
  const order = new Map(companions.map((c, i) => [c.id, i]));
  let ahead = Math.min(3, players);
  const first = rows.find((row) => !row.companion);
  if (first) ahead = first.position - 1;
  return rows.map((row) => {
    if (!row.companion) {
      ahead = row.position;
      return { ...row, line: row.place + before(row.score) };
    }
    return { ...row, line: ahead + order.get(row.id) + 1 };
  });
}
