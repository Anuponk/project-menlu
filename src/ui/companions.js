// #1545: the virtual companions, simulated times beside a ranking. They come from their own
// read (`lumen_companions`), never from the ranking: no official rank, reward or headcount.
// #1580: on screen they complete the comparison, sorted by time like every row.
// A read that fails, or a server that does not know them yet, leaves the ranking alone.
export function companionScope(args) {
  return args?.p_scope === 'general' && ['quest', 'daily'].includes(args?.p_kind);
}

// A list is completed up to ten lines (`companion_control.fill_to`, 15 at most): with fifteen
// players no simulated time can exist, so the victory podium asks for none (#995).
export function mayHaveCompanions(board) {
  return !((board?.realParticipants ?? board?.participants) >= 15);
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

// #1580: one page of the comparison, players and simulated times in one order: the time,
// with the usual shared place for equal times. Nobody has a reserved place. `players`: the
// players of this page; `previous`: the last player of the page before (null: first page);
// `more`: another page follows. Over all the pages, each companion is shown exactly once.
// `line` is the place in the comparison; the official `place` of a player never changes.
export function comparisonRows(players, companions, { previous = null, more = false } = {}) {
  if (!companions.length) return [...players];
  const last = players.at(-1);
  const faster = (score) => companions.filter((c) => c.score < score).length;
  const playersBefore = (score) => {
    const tied = [previous, ...players].find((row) => row?.score === score);
    if (tied) return tied.place - 1;
    const next = players.find((row) => row.score > score);
    return next ? next.position - 1 : ((last ?? previous)?.position ?? 0);
  };
  const pending = companions.filter(
    (c) => (!previous || c.score >= previous.score) && (!more || c.score < last?.score),
  );
  const merged = [];
  for (const row of players) {
    while (pending.length && pending[0].score < row.score) merged.push(pending.shift());
    merged.push(row);
  }
  return merged.concat(pending).map((row) => ({
    ...row,
    line: (row.companion ? playersBefore(row.score) + 1 : row.place) + faster(row.score),
  }));
}

// #1580: the podium is the head of that same order; the list continues after it.
export function comparisonPodium(rows) {
  return {
    top: rows.slice(0, 3).map((row, i) => ({ ...row, position: i + 1 })),
    rest: rows.slice(3),
  };
}

// Simulated times listed before this player: the comparison place is not the official one.
export function companionsAhead(row, companions) {
  return Number.isFinite(row?.score) && companions.some((c) => c.score < row.score);
}
