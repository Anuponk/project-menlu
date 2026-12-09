// #1268: the staged grids of chapters III to X. Turns the audited candidates
// (scripts/generated/expansion/chapter-NN/position-NN.json) into one catalogue file
// per chapter, under the final quest identities. Nothing is published: the files say
// `staging-only` and the game does not import them.
//   node scripts/build-expansion-grids.mjs --chapter 3          writes the file
//   node scripts/build-expansion-grids.mjs --chapter 3 --check  fails if it is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  expansionConstellationId,
  expansionPackId,
} from './build-expansion-catalogue.mjs';
import { EXPANSION, EXPANSION_ROOT, readPosition } from './expansion-grids.mjs';

export const EXPANSION_GRIDS_SCHEMA = 'lumen-expansion-grids-v1';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const STAGED_GRIDS_ROOT = path.join(HERE, '..', 'content', 'generated', 'expansion');
const pad = (value) => String(value).padStart(2, '0');
export const stagedGridsFile = (chapter, root = STAGED_GRIDS_ROOT) =>
  path.join(root, `chapter-${pad(chapter)}-grids.json`);

export function buildExpansionGrids(chapter, root = EXPANSION_ROOT) {
  const quests = [];
  let head = null;
  for (let position = 1; position <= EXPANSION.positions; position++) {
    const data = readPosition(chapter, position, root);
    if (!data || data.shortfall.length || data.quests.length !== 100)
      throw Error(`Chapter ${chapter}, position ${position} is not complete`);
    head ??= { schema: data.schema, builder: data.builder, seed: data.seed };
    for (const quest of data.quests) {
      const constellationId = expansionConstellationId(chapter, position, quest.constellation);
      if (quest.id !== `${constellationId}-q${pad(quest.quest)}`)
        throw Error(`Unexpected quest identity ${quest.id}`);
      quests.push({
        id: quest.id,
        packId: expansionPackId(chapter, position),
        constellationId,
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
      });
    }
  }
  return {
    schema: EXPANSION_GRIDS_SCHEMA,
    status: 'staging-only',
    note: 'Built by scripts/build-expansion-grids.mjs from the audited candidates. Not published, not imported by the game. Quest ids are final.',
    chapter,
    source: head,
    questCount: quests.length,
    quests,
  };
}

// One quest per line: a readable diff if a grid is ever replaced.
export function serializeExpansionGrids(file) {
  const { quests, ...head } = file;
  return (
    JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "quests": [\n') +
    quests.map((quest) => '  ' + JSON.stringify(quest)).join(',\n') +
    '\n ]\n}\n'
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2),
    option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback),
    [first, last = first] = String(option('--chapter', option('--chapters', '3')))
      .split('-')
      .map(Number);
  let stale = 0;
  for (const chapter of EXPANSION.chapters.filter((c) => c >= first && c <= last)) {
    const text = serializeExpansionGrids(buildExpansionGrids(chapter)),
      target = stagedGridsFile(chapter);
    if (args.includes('--check')) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) {
        console.error(`${path.basename(target)} is out of date`);
        stale++;
      }
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text);
      console.log(`${path.basename(target)}: ${text.length} bytes`);
    }
  }
  if (stale) process.exit(1);
}
