// Grouped opening of chapters III to X (#1266). Builds the three files the game reads:
//   content/catalogue/expansion-publication.json  the chapters, adventures, names, celebrations
//   content/generated/expansion-play.json         the grids, one compact line each
//   content/catalogue/access-origins.json         a new catalogue revision that extends the
//                                                 current one with the whole chapters
// from the staged catalogue (content/catalogue/expansion/) and the staged, audited grids
// (content/generated/expansion/). Nothing is published by building: only `--write` with
// `--open` changes the repository, and only for the eight chapters together.
//
//   node scripts/publish-expansion.mjs --check            the switch is closed and coherent
//   node scripts/publish-expansion.mjs --preview 3,4 --out DIR   files for a test, elsewhere
//   node scripts/publish-expansion.mjs --write --open     the opening itself (all 8 chapters)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildExpansionPublication, expansionContent } from '../src/campaign/expansion-content.js';
import {
  EXPANSION_SHAPE,
  buildExpansionPlay,
  expansionPlayIndex,
  expansionQuestIdentities,
} from '../src/campaign/expansion-quests.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EXPANSION_FILES = Object.freeze({
  publication: 'content/catalogue/expansion-publication.json',
  play: 'content/generated/expansion-play.json',
  history: 'content/catalogue/access-origins.json',
});
const read = (file, root = ROOT) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const two = (number) => String(number).padStart(2, '0');
const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const NOTES = Object.freeze({
  publication:
    'Publication switch of chapters III to X (#1266). With no chapter here, none of them exists for any player. Filled by the grouped opening only, never by hand.',
  play: 'Grids of the published chapters III to X (#1266), one compact line each. Empty until the grouped opening.',
});

// The quests of a revision, whether it lists them or extends an earlier one.
export function revisionQuests(history, revision) {
  const entry = history.catalogues.find((item) => item.revision === revision);
  if (!entry) throw Error('Unknown catalogue revision ' + revision);
  if (Array.isArray(entry.quests)) return entry.quests;
  const base = revisionQuests(history, entry.extends);
  return [
    ...base,
    ...expansionQuestIdentities(entry.expansion.chapters).map((quest, index) => ({
      id: quest.id,
      ordinal: base.length + index + 1,
      legacyIndex: null,
      packId: quest.packId,
      constellationId: quest.constellationId,
    })),
  ];
}

// The staged grids of a chapter, or an error that says what is missing.
export function stagedChapterGrids(chapter, root = ROOT) {
  const file = 'content/generated/expansion/chapter-' + two(chapter) + '-grids.json';
  if (!fs.existsSync(path.join(root, file)))
    throw Error('Chapter ' + chapter + ' has no staged grids (' + file + ')');
  const data = read(file, root);
  if (data.schema !== 'lumen-expansion-grids-v1' || data.chapter !== chapter)
    throw Error(file + ' is not the staged grids of chapter ' + chapter);
  return data.quests;
}

// The three files for the given chapters, as objects. `history` is the catalogue
// history to extend; it is returned unchanged when `chapters` is empty.
export function expansionPublicationFiles({
  chapters,
  root = ROOT,
  history = read(EXPANSION_FILES.history, root),
}) {
  const staged = (chapter, part) =>
    read(
      'content/catalogue/expansion/chapter-' + two(chapter) + (part ? '-' + part : '') + '.json',
      root,
    );
  const closed = history.catalogues.at(-1).expansion
    ? history.catalogues.at(-1).extends
    : history.current;
  const base = {
    ...history,
    current: closed,
    catalogues: history.catalogues.filter((entry) => entry.revision <= closed),
  };
  if (!chapters.length)
    return {
      publication: {
        schema: 'lumen-expansion-publication-v1',
        note: NOTES.publication,
        revision: null,
        chapters: [],
      },
      play: { schema: 'lumen-expansion-play-v1', note: NOTES.play, chapters: [] },
      history: base,
    };
  if (chapters.some((chapter, at) => chapter !== EXPANSION_SHAPE.chapters[at]))
    throw Error('Chapters must follow each other from III');
  const revision = closed + 1;
  const publication = {
    note: NOTES.publication,
    ...buildExpansionPublication({
      revision,
      chapters: chapters.map((chapter) => ({
        catalogue: staged(chapter),
        names: staged(chapter, 'names'),
        celebrations: staged(chapter, 'celebrations.fr'),
      })),
    }),
  };
  const play = {
    note: NOTES.play,
    ...buildExpansionPlay(
      chapters.map((chapter) => ({ chapter, quests: stagedChapterGrids(chapter, root) })),
    ),
  };
  // Both must read back whole before anything is written.
  const content = expansionContent(publication);
  const grids = expansionPlayIndex(play);
  if (String(content.numbers) !== String(chapters) || String(grids.chapters) !== String(chapters))
    throw Error('Publication and grids do not name the same chapters');
  const entry = { revision, extends: closed, expansion: { chapters: [...chapters] } };
  const extended = { ...base, current: revision, catalogues: [...base.catalogues, entry] };
  entry.digest = sha(revisionQuests(extended, revision));
  return { publication, play, history: extended };
}

const serialize = (value) => JSON.stringify(value, null, 1) + '\n';

export function writeExpansionPublicationFiles(files, out) {
  for (const key of Object.keys(EXPANSION_FILES)) {
    const target = path.join(out, EXPANSION_FILES[key]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, serialize(files[key]));
  }
}

// What the repository says today: closed (nothing published) or open with chapters.
export function expansionPublicationState(root = ROOT) {
  const publication = read(EXPANSION_FILES.publication, root),
    play = read(EXPANSION_FILES.play, root),
    history = read(EXPANSION_FILES.history, root);
  const current = history.catalogues.find((entry) => entry.revision === history.current);
  const inHistory = current?.expansion?.chapters ?? [];
  const inPublication = expansionContent(publication).numbers;
  const inPlay = expansionPlayIndex(play).chapters;
  if (String(inHistory) !== String(inPublication) || String(inPlay) !== String(inPublication))
    throw Error(
      'Incoherent publication: history [' +
        inHistory +
        '], publication [' +
        inPublication +
        '], grids [' +
        inPlay +
        ']',
    );
  return {
    open: inPublication.length > 0,
    chapters: [...inPublication],
    revision: history.current,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  if (args.includes('--check')) {
    const state = expansionPublicationState();
    console.log(
      state.open
        ? 'Chapters ' +
            state.chapters.join(', ') +
            ' are published (revision ' +
            state.revision +
            ')'
        : 'Chapters III to X are not published (revision ' + state.revision + ')',
    );
  } else if (args.includes('--preview')) {
    const chapters = value('--preview').split(',').map(Number);
    const out = value('--out');
    if (!out || path.resolve(out) === ROOT)
      throw Error('--preview writes elsewhere: give --out DIR');
    writeExpansionPublicationFiles(expansionPublicationFiles({ chapters }), out);
    console.log('Preview of chapters ' + chapters.join(', ') + ' written under ' + out);
  } else if (args.includes('--write') && args.includes('--open')) {
    // The opening is for the eight chapters together, never for some of them.
    const files = expansionPublicationFiles({ chapters: [...EXPANSION_SHAPE.chapters] });
    writeExpansionPublicationFiles(files, ROOT);
    console.log('Chapters III to X published as revision ' + files.history.current);
  } else {
    console.error('Usage: --check | --preview 3,4 --out DIR | --write --open');
    process.exit(2);
  }
}
