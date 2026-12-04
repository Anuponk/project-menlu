// #1175 · Jalon 3: the staged grids of Chapter II. Turns the committed candidates of
// the chapter-scale run (scripts/generated/chapter-ii/dry-run-1000.json) into the
// staged catalogue file, with the final quest identities. Nothing is published: the
// file is read by the staging adapter and by tests only.
//   node scripts/build-chapter-ii-grids.mjs          writes the file
//   node scripts/build-chapter-ii-grids.mjs --check  fails if the file is out of date
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CHAPTER_II_GRIDS_SCHEMA = 'lumen-chapter-ii-grids-v1';
const SOURCE = new URL('./generated/chapter-ii/dry-run-1000.json', import.meta.url);
const TARGET = new URL('../content/generated/chapter-ii-grids.json', import.meta.url);
const pad = (value, width) => String(value).padStart(width, '0');

export const chapterIIQuestId = (adventure, constellation, quest) =>
  'pack-imaginary-adventure-' + adventure + '-q' + pad((constellation - 1) * 10 + quest, 3);

export function buildChapterIIGrids(candidates) {
  const quests = candidates.adventures.flatMap((adventure) =>
    adventure.quests.map((quest) => ({
      id: chapterIIQuestId(quest.adventure, quest.constellation, quest.quest),
      packId: 'imaginary-adventure-' + quest.adventure,
      constellationId: 'imaginary-a' + quest.adventure + '-c' + pad(quest.constellation, 2),
      size: quest.size,
      reg: quest.reg,
      sol: quest.sol,
      family: quest.family,
      logical: {
        version: quest.logical.version,
        solved: quest.logical.solved,
        score: quest.logical.score,
      },
      audit: quest.audit,
    })),
  );
  return {
    schema: CHAPTER_II_GRIDS_SCHEMA,
    status: 'staged-only',
    note: 'Chapter II is not published. Grids integrated on the owner’s request of 4 December 2026 (issue 1175, Jalon 3) from the chapter-scale candidates; quest ids are final.',
    source: { schema: candidates.schema, builder: candidates.builder, seed: candidates.seed },
    questCount: quests.length,
    quests,
  };
}

// One quest per line: a readable diff if a grid is ever replaced.
export function serializeChapterIIGrids(file) {
  const { quests, ...head } = file;
  const lines = quests.map((quest) => '    ' + JSON.stringify(quest));
  return (
    JSON.stringify(head, null, 2).replace(/\n}$/, ',\n  "quests": [\n') +
    lines.join(',\n') +
    '\n  ]\n}\n'
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = serializeChapterIIGrids(
    buildChapterIIGrids(JSON.parse(fs.readFileSync(SOURCE, 'utf8'))),
  );
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(TARGET, 'utf8') !== text) {
      console.error('content/generated/chapter-ii-grids.json is out of date');
      process.exit(1);
    }
  } else fs.writeFileSync(TARGET, text);
}
