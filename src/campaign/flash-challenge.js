// #1584 · How long a Flash challenge (« Défi Éclair ») really lasts. The owner's rule of
// 01/01/2027: half of the grid's reference time, rounded to 5 s, never under 60 s nor over 120 s.
//
// `rewards.bonus.seconds` stays what the server stores (lumen_commands.quest_rules): it grew
// with the quest number, up to 4,165 s. It is an outer bound, never shown any more: the play
// limit is never above it, so a bonus announced as won is always granted. The screen, the
// clock and the captured fact `challengeFailed`, which the server already obeys, share this limit.
export const FLASH_RULE = 1;
const STEP = 5;
const SHORTEST = 60;
const LONGEST = 120;

// The designed target of a grid: scripts/ranking-reference-fixtures.mjs writes the same one.
export function referenceSeconds(quest) {
  const score = quest.logical?.score ?? quest.difficulty?.score ?? 40;
  return Math.max(30, Math.min(3600, Math.round(20 + quest.size * 5 + score * 0.5)));
}

export function flashSeconds(quest, contractSeconds) {
  const half = Math.round(referenceSeconds(quest) / 2 / STEP) * STEP;
  return Math.min(contractSeconds, Math.max(SHORTEST, Math.min(LONGEST, half)));
}

// The bonus as played. An attempt begun before this rule has no `flashRule`: it keeps the
// time it was promised, also after a restart.
export function playedBonus(quest, bonus, attempt = null) {
  if (bonus?.type !== 1 || (attempt && attempt.flashRule !== FLASH_RULE)) return bonus;
  return { ...bonus, seconds: flashSeconds(quest, bonus.seconds) };
}
