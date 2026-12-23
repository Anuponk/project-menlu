// LUMEN V2 · Classements (#1081 PR 4). The rankings screen itself lives in
// v2-competition.js; only the adventure-arrow helper remains here (#1432).

// Pure: neighbouring accessible adventure for the ranking arrows (unit tested).
export function rankingAdventure(packs, currentId, delta) {
  const open = (packs ?? []).filter((pack) => pack.accessible);
  const index = open.findIndex((pack) => pack.id === currentId);
  if (index < 0) return open[0] ?? null;
  return open[index + delta] ?? null;
}

