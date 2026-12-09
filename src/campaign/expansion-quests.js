// Quests of chapters III to X (#1266). Their identities are regular (eight chapters of
// ten adventures of ten constellations of ten quests), so nothing lists them one by
// one; their grids travel in a compact line each and are decoded only when read.
// Pure: no player, no access, no reward.
export const EXPANSION_PLAY_SCHEMA = 'lumen-expansion-play-v1';
export const EXPANSION_SHAPE = Object.freeze({
  chapters: Object.freeze([3, 4, 5, 6, 7, 8, 9, 10]),
  adventures: 10,
  constellations: 10,
  quests: 10,
  size: 8,
});
const QUESTS_PER_CHAPTER =
  EXPANSION_SHAPE.adventures * EXPANSION_SHAPE.constellations * EXPANSION_SHAPE.quests;
const FAMILIES = Object.freeze({
  c: 'classic',
  h: 'hybrid',
  s: 'serpentine',
  m: 'mosaic',
  b: 'balanced',
});
const RULES = Object.freeze({ g: 'group', l: 'locked', s: 'single' });
const letterOf = (table, value, what) => {
  const found = Object.keys(table).find((letter) => table[letter] === value);
  if (!found) throw Error('Expansion quest: unknown ' + what + ' ' + value);
  return found;
};
const two = (number) => String(number).padStart(2, '0');

export const expansionPackId = (chapter, adventure) =>
  'expansion-c' + two(chapter) + '-p' + two(adventure);
export const expansionConstellationId = (chapter, adventure, constellation) =>
  expansionPackId(chapter, adventure) + '-k' + two(constellation);
export const expansionQuestId = (chapter, adventure, constellation, quest) =>
  expansionConstellationId(chapter, adventure, constellation) + '-q' + two(quest);

// The quests of the given chapters in play order: { id, packId, constellationId }.
export function expansionQuestIdentities(chapters = EXPANSION_SHAPE.chapters) {
  const list = [];
  let before = 0;
  for (const chapter of chapters) {
    if (!EXPANSION_SHAPE.chapters.includes(chapter) || chapter <= before)
      throw Error('Expansion chapters must be known and in order');
    before = chapter;
    for (let adventure = 1; adventure <= EXPANSION_SHAPE.adventures; adventure++)
      for (let k = 1; k <= EXPANSION_SHAPE.constellations; k++)
        for (let quest = 1; quest <= EXPANSION_SHAPE.quests; quest++)
          list.push({
            id: expansionQuestId(chapter, adventure, k, quest),
            packId: expansionPackId(chapter, adventure),
            constellationId: expansionConstellationId(chapter, adventure, k),
          });
  }
  return list;
}

// Where a quest stands: { chapter, index } with index from 0 in its chapter, or null.
export function expansionQuestPlace(id) {
  const match = /^expansion-c(\d\d)-p(\d\d)-k(\d\d)-q(\d\d)$/.exec(String(id));
  if (!match) return null;
  const [chapter, adventure, k, quest] = match.slice(1).map(Number);
  if (
    !EXPANSION_SHAPE.chapters.includes(chapter) ||
    adventure < 1 ||
    adventure > EXPANSION_SHAPE.adventures ||
    k < 1 ||
    k > EXPANSION_SHAPE.constellations ||
    quest < 1 ||
    quest > EXPANSION_SHAPE.quests
  )
    return null;
  return {
    chapter,
    index:
      ((adventure - 1) * EXPANSION_SHAPE.constellations + (k - 1)) * EXPANSION_SHAPE.quests +
      (quest - 1),
  };
}

// One audited grid as one line: 64 region digits, 8 solution digits, the family and the
// hardest rule as a letter each, then the measured score, the proof steps and the three
// rule counts. Everything else of an audited grid is the same for all of them.
export function encodeExpansionQuest(quest) {
  const size = EXPANSION_SHAPE.size;
  const { reg, sol, audit, logical } = quest ?? {};
  if (
    quest?.size !== size ||
    reg?.length !== size ||
    reg.some((row) => row?.length !== size) ||
    sol?.length !== size ||
    [...reg.flat(), ...sol].some((value) => !Number.isInteger(value) || value < 0 || value >= size)
  )
    throw Error('Expansion quest: not an 8 × 8 grid: ' + quest?.id);
  if (audit?.ok !== true || audit.solutions !== 1)
    throw Error('Expansion quest: not audited: ' + quest.id);
  if (logical?.version !== 'lumen-logic-v1' || logical.solved !== true)
    throw Error('Expansion quest: not solved by logic: ' + quest.id);
  const numbers = [
    logical.score,
    audit.proofSteps,
    audit.rules?.locked,
    audit.rules?.group,
    audit.rules?.single,
  ];
  if (
    numbers.some((value) => !Number.isFinite(value) || value < 0) ||
    numbers.slice(1).some((value) => !Number.isInteger(value)) ||
    Object.keys(audit.rules).length !== 3
  )
    throw Error('Expansion quest: unexpected audit: ' + quest.id);
  return (
    reg.flat().join('') +
    sol.join('') +
    letterOf(FAMILIES, quest.family, 'family') +
    letterOf(RULES, audit.hardestRule, 'rule') +
    ';' +
    numbers.join(';')
  );
}

const LINE = /^([0-7]{64})([0-7]{8})([a-z])([a-z]);(\d+(?:\.\d+)?);(\d+);(\d+);(\d+);(\d+)$/;
export function decodeExpansionQuest(line) {
  const match = LINE.exec(String(line));
  if (!match || !FAMILIES[match[3]] || !RULES[match[4]])
    throw Error('Expansion quest: damaged grid line');
  const size = EXPANSION_SHAPE.size;
  const cells = [...match[1]].map(Number);
  return {
    size,
    reg: Array.from({ length: size }, (_, row) => cells.slice(row * size, (row + 1) * size)),
    sol: [...match[2]].map(Number),
    family: FAMILIES[match[3]],
    logical: { version: 'lumen-logic-v1', solved: true, score: Number(match[5]) },
    audit: {
      ok: true,
      solutions: 1,
      proofSteps: Number(match[6]),
      rules: { locked: Number(match[7]), group: Number(match[8]), single: Number(match[9]) },
      hardestRule: RULES[match[4]],
    },
  };
}

// The play file: { schema, chapters: [{ chapter, quests }] } where `quests` is the
// thousand lines of a chapter joined by a line feed. No chapter: nothing is published.
export function buildExpansionPlay(chapters) {
  return {
    schema: EXPANSION_PLAY_SCHEMA,
    chapters: chapters.map(({ chapter, quests }) => {
      const expected = expansionQuestIdentities([chapter]);
      if (
        quests.length !== expected.length ||
        quests.some((quest, index) => quest.id !== expected[index].id)
      )
        throw Error('Expansion play: chapter ' + chapter + ' is not complete and in order');
      return { chapter, quests: quests.map(encodeExpansionQuest).join('\n') };
    }),
  };
}

// Reads a play file: `chapters` (published, in order) and `grid(id)`, which decodes one
// grid at its first reading and keeps it. Throws on a file that is not whole.
export function expansionPlayIndex(file) {
  if (file?.schema !== EXPANSION_PLAY_SCHEMA || !Array.isArray(file.chapters))
    throw Error('Not an expansion play file');
  const chapters = file.chapters.map((entry) => entry.chapter);
  expansionQuestIdentities(chapters);
  const lines = new Map();
  for (const entry of file.chapters) {
    if (typeof entry.quests !== 'string') throw Error('Expansion play: damaged chapter');
    let split = null;
    lines.set(entry.chapter, () => {
      if (!split) {
        split = entry.quests.split('\n');
        if (split.length !== QUESTS_PER_CHAPTER)
          throw Error('Expansion play: chapter ' + entry.chapter + ' is not whole');
      }
      return split;
    });
  }
  const decoded = new Map();
  return Object.freeze({
    chapters: Object.freeze(chapters),
    questCount: chapters.length * QUESTS_PER_CHAPTER,
    grid(id) {
      if (decoded.has(id)) return decoded.get(id);
      const place = expansionQuestPlace(id);
      const read = place && lines.get(place.chapter);
      if (!read) return null;
      const grid = Object.freeze(decodeExpansionQuest(read()[place.index]));
      decoded.set(id, grid);
      return grid;
    },
  });
}
