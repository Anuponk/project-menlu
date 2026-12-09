// #1266: the staged catalogue of chapters III to X, built from the design masters
// (docs/design/lumen-expansion). Three kinds of file per chapter, under
// content/catalogue/expansion/: the identities the game model needs, the texts of
// the constellation cards, and the drawings with their ten reveal steps. Nothing is
// published: the files say `staging-only` and the game does not import them.
//   node scripts/build-expansion-catalogue.mjs          writes the files
//   node scripts/build-expansion-catalogue.mjs --check  fails if a file is out of date
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DESIGN_ROOT = path.join(HERE, '..', 'docs', 'design', 'lumen-expansion');
export const CATALOGUE_ROOT = path.join(HERE, '..', 'content', 'catalogue', 'expansion');
export const EXPANSION_CATALOGUE_SCHEMA = 'lumen-expansion-catalogue-v1';
export const EXPANSION_CARDS_SCHEMA = 'lumen-expansion-cards-v1';
export const EXPANSION_FIGURES_SCHEMA = 'lumen-expansion-figures-v1';
export const EXPANSION_CELEBRATIONS_SCHEMA = 'lumen-expansion-celebrations-v1';
export const EXPANSION_CHAPTERS = Object.freeze([3, 4, 5, 6, 7, 8, 9, 10]);

const pad = (value) => String(value).padStart(2, '0');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Final identities. A position is the place of an adventure in play order, which is
// not the order the design masters were written in (`adventureOrder`).
export const expansionChapterId = (chapter) => `chapter-${pad(chapter)}`;
export const expansionSkyId = (chapter) => `expansion-sky-${pad(chapter)}`;
export const expansionPackId = (chapter, position) =>
  `expansion-c${pad(chapter)}-p${pad(position)}`;
export const expansionConstellationId = (chapter, position, constellation) =>
  `${expansionPackId(chapter, position)}-k${pad(constellation)}`;

const sentence = (text) => String(text).trim();

function compactFigure(figure, id) {
  const index = new Map(figure.stars.map((star, i) => [star.id, i])),
    at = (name) => {
      if (!index.has(name)) throw Error(`${id}: unknown star ${name}`);
      return index.get(name);
    },
    unit = (value) => {
      if (!(value >= 0 && value <= 1)) throw Error(`${id}: coordinate out of the frame`);
      return Math.round(value * 1000);
    },
    step = (value) => {
      if (!(Number.isInteger(value) && value >= 1 && value <= 10)) throw Error(`${id}: step`);
      return value;
    };
  const segments = figure.segments.map((segment) => [
    at(segment.from),
    at(segment.to),
    step(segment.reveal),
  ]);
  // A line never appears before both of its stars.
  for (const [from, to, reveal] of segments)
    if (reveal < Math.max(figure.stars[from].reveal, figure.stars[to].reveal))
      throw Error(`${id}: a line is revealed before its stars`);
  for (let reveal = 1; reveal <= 10; reveal++)
    if (
      !figure.stars.some((star) => star.reveal === reveal) &&
      !segments.some((segment) => segment[2] === reveal)
    )
      throw Error(`${id}: step ${reveal} reveals nothing`);
  return {
    principal: at(figure.principal),
    // x, y in thousandths of the frame (origin top left), size in hundredths, step.
    stars: figure.stars.flatMap((star) => [
      unit(star.x),
      unit(star.y),
      Math.round(star.size * 100),
      step(star.reveal),
    ]),
    // from, to (indexes of stars), step.
    segments: segments.flat(),
  };
}

export function buildExpansionChapter(chapter, root = DESIGN_ROOT) {
  const master = readJson(path.join(root, 'catalog', 'chapters.json')).find(
    (entry) => entry.number === chapter,
  );
  if (!master || master.adventureOrder.length !== 10 || new Set(master.adventureOrder).size !== 10)
    throw Error(`Chapter ${chapter}: ten adventures in play order are required`);
  const adventures = [],
    cards = [],
    figures = [];
  master.adventureOrder.forEach((code, i) => {
    const position = i + 1,
      folder = path.join(root, 'chapters', `chapter-${pad(chapter)}`, `adventure-${code.slice(1)}`),
      adventure = readJson(path.join(folder, 'adventure.json'));
    if (adventure.playOrder !== position || adventure.constellations.length !== 10)
      throw Error(`${adventure.id}: play order or size differs from the chapter master`);
    const packId = expansionPackId(chapter, position);
    const members = adventure.constellations.map((designId, k) => {
      const card = readJson(path.join(folder, 'constellations', `${designId}.json`)),
        id = expansionConstellationId(chapter, position, k + 1);
      if (card.id !== designId || card.order !== k + 1) throw Error(`${designId}: order`);
      for (const kind of ['trivia', 'anecdote'])
        if (card[`${kind}Type`] === 'fact' && !card.sources.length)
          throw Error(`${designId}: a fact without a source`);
      cards.push({
        id,
        name: sentence(card.name),
        latin: sentence(card.latin),
        star: sentence(card.star),
        region: sentence(card.region),
        summary: sentence(card.summary),
        legend: sentence(card.legend),
        trivia: sentence(card.trivia),
        triviaType: card.triviaType,
        anecdote: sentence(card.anecdote),
        anecdoteType: card.anecdoteType,
        alt: sentence(card.alt),
        sources: card.sources,
      });
      figures.push({ id, ...compactFigure(card.figure, designId) });
      return { id, designId, name: sentence(card.name) };
    });
    adventures.push({
      id: packId,
      designId: adventure.id,
      skyId: expansionSkyId(chapter),
      kind: 'addon',
      // Like Chapter II: part of LUMEN Premium, no product and no price of its own.
      access: 'premium',
      position,
      displayName: sentence(adventure.title),
      shortDescription: sentence(adventure.identity),
      colors: adventure.colors,
      questsPerConstellation: 10,
      constellations: members,
    });
  });
  const head = { status: 'staging-only', chapter };
  return {
    catalogue: {
      schema: EXPANSION_CATALOGUE_SCHEMA,
      ...head,
      note: 'Built by scripts/build-expansion-catalogue.mjs from docs/design/lumen-expansion. Do not edit: change the design masters. Not published, not imported by the game.',
      id: expansionChapterId(chapter),
      number: chapter,
      title: sentence(master.title),
      eyebrow: sentence(master.eyebrow),
      intro: sentence(master.intro),
      opening: sentence(master.opening),
      finale: sentence(master.finale),
      next: sentence(master.next),
      colors: master.colors,
      sky: { id: expansionSkyId(chapter), kind: 'imaginary', label: sentence(master.title) },
      adventures,
    },
    cards: { schema: EXPANSION_CARDS_SCHEMA, ...head, language: 'fr', cards },
    figures: { schema: EXPANSION_FIGURES_SCHEMA, ...head, figures },
  };
}

// Presentation data only: which scene ends a chapter, which fresco and sentence end
// an adventure, which gesture ends a constellation. Gestures and frescoes rotate so
// that two neighbours never share one.
export function buildExpansionCelebrations(chapter, catalogue, root = DESIGN_ROOT) {
  const master = readJson(path.join(root, 'catalog', 'celebrations.json')),
    entry = master.chapters.find((item) => item.number === chapter),
    gestures = master.constellationGestures.map((item) => item.id),
    frescoes = master.adventureFrescoes.map((item) => item.id);
  if (!entry || entry.adventures.length !== catalogue.adventures.length)
    throw Error(`Chapter ${chapter}: one closing sentence per adventure is required`);
  return {
    schema: EXPANSION_CELEBRATIONS_SCHEMA,
    status: 'staging-only',
    chapter,
    language: 'fr',
    chapterEnd: {
      scene: entry.scene,
      sound: entry.sound,
      title: catalogue.title,
      // Stage directions for the engine and the reviewer, never shown to a player.
      direction: sentence(entry.sceneLabel),
      storyboard: catalogue.finale,
      closing: sentence(entry.closing),
      next: catalogue.next,
      ...(entry.grandFinale ? { grandFinale: entry.grandFinale } : {}),
    },
    adventures: catalogue.adventures.map((adventure, i) => ({
      id: adventure.id,
      fresco: frescoes[(i + chapter) % frescoes.length],
      line: sentence(entry.adventures[i]),
    })),
    constellations: catalogue.adventures.flatMap((adventure, i) =>
      adventure.constellations.map((constellation, k) => ({
        id: constellation.id,
        gesture: gestures[(k + 2 * i + chapter) % gestures.length],
      })),
    ),
  };
}

// English and Spanish names, from catalog/i18n/chapter-NN.json (play order). French
// stays in the catalogue file itself.
export const EXPANSION_NAMES_SCHEMA = 'lumen-expansion-names-v1';
export function buildExpansionNames(chapter, catalogue, root = DESIGN_ROOT) {
  const master = readJson(path.join(root, 'catalog', 'i18n', `chapter-${pad(chapter)}.json`));
  if (master.chapter !== chapter) throw Error(`i18n/chapter-${pad(chapter)}.json: chapter`);
  const languages = {};
  for (const language of ['en', 'es']) {
    const entry = master[language];
    if (
      !entry?.title ||
      entry.adventures?.length !== 10 ||
      entry.names?.length !== 10 ||
      entry.names.some((row) => row.length !== 10)
    )
      throw Error(`i18n/chapter-${pad(chapter)}.json: ${language} is incomplete`);
    languages[language] = {
      title: sentence(entry.title),
      adventures: Object.fromEntries(
        catalogue.adventures.map((adventure, i) => [adventure.id, sentence(entry.adventures[i])]),
      ),
      constellations: Object.fromEntries(
        catalogue.adventures.flatMap((adventure, i) =>
          adventure.constellations.map((c, k) => [c.id, sentence(entry.names[i][k])]),
        ),
      ),
    };
  }
  return { schema: EXPANSION_NAMES_SCHEMA, status: 'staging-only', chapter, ...languages };
}

// English and Spanish cards, from catalog/i18n/cards/cNN-pNN.json (one file per
// adventure in play order, ten cards per language). A translation carries the text
// only: the identity, the Latin name, what is fact or fiction and the sources come
// from the French card, the name from the translated names. Returns null while the
// chapter is not translated whole in that language: a chapter is never half translated.
export const EXPANSION_CARD_TRANSLATIONS = Object.freeze(['en', 'es']);
const TRANSLATED_FIELDS = ['star', 'region', 'summary', 'legend', 'trivia', 'anecdote'];
export function buildExpansionCardTranslation(chapter, language, cards, names, root = DESIGN_ROOT) {
  const translated = [];
  for (let position = 1; position <= 10; position++) {
    const file = path.join(
      root,
      'catalog',
      'i18n',
      'cards',
      `c${pad(chapter)}-p${pad(position)}.json`,
    );
    if (!fs.existsSync(file)) return null;
    const source = readJson(file);
    if (source.chapter !== chapter || source.position !== position)
      throw Error(`i18n/cards/c${pad(chapter)}-p${pad(position)}.json: chapter or position`);
    const list = source[language];
    if (!list) return null;
    if (!Array.isArray(list) || list.length !== 10)
      throw Error(
        `i18n/cards/c${pad(chapter)}-p${pad(position)}.json: ${language} needs ten cards`,
      );
    list.forEach((entry, k) => {
      const id = expansionConstellationId(chapter, position, k + 1),
        french = cards.cards.find((card) => card.id === id);
      const keys = Object.keys(entry);
      if (
        keys.length !== TRANSLATED_FIELDS.length ||
        TRANSLATED_FIELDS.some((field) => !keys.includes(field))
      )
        throw Error(`${id} (${language}): a translated card holds ${TRANSLATED_FIELDS.join(', ')}`);
      const text = Object.fromEntries(
        TRANSLATED_FIELDS.map((field) => [field, sentence(entry[field])]),
      );
      if (TRANSLATED_FIELDS.some((field) => !text[field]))
        throw Error(`${id} (${language}): an empty text`);
      translated.push({
        id,
        name: names[language].constellations[id],
        latin: french.latin,
        star: text.star,
        region: text.region,
        summary: text.summary,
        legend: text.legend,
        trivia: text.trivia,
        triviaType: french.triviaType,
        anecdote: text.anecdote,
        anecdoteType: french.anecdoteType,
        sources: french.sources,
      });
    });
  }
  return {
    schema: EXPANSION_CARDS_SCHEMA,
    status: 'staging-only',
    chapter,
    language,
    cards: translated,
  };
}

/** One entry per line: a readable diff when one card or one drawing changes. */
export function serializeList(file, key) {
  const { [key]: list, ...head } = file;
  return (
    JSON.stringify(head, null, 1).replace(/\n}$/, `,\n "${key}": [\n`) +
    list.map((entry) => '  ' + JSON.stringify(entry)).join(',\n') +
    '\n ]\n}\n'
  );
}

export function expansionCatalogueFiles(root = DESIGN_ROOT) {
  const files = new Map();
  // Chapters whose cards exist in each language (French: all of them).
  const languages = { fr: [...EXPANSION_CHAPTERS] };
  for (const language of EXPANSION_CARD_TRANSLATIONS) languages[language] = [];
  for (const chapter of EXPANSION_CHAPTERS) {
    const built = buildExpansionChapter(chapter, root),
      name = `chapter-${pad(chapter)}`,
      names = buildExpansionNames(chapter, built.catalogue, root);
    files.set(`${name}.json`, JSON.stringify(built.catalogue, null, 1) + '\n');
    files.set(`${name}-cards.fr.json`, serializeList(built.cards, 'cards'));
    for (const language of EXPANSION_CARD_TRANSLATIONS) {
      const translated = buildExpansionCardTranslation(chapter, language, built.cards, names, root);
      if (!translated) continue;
      files.set(`${name}-cards.${language}.json`, serializeList(translated, 'cards'));
      languages[language].push(chapter);
    }
    files.set(`${name}-figures.json`, serializeList(built.figures, 'figures'));
    files.set(`${name}-names.json`, JSON.stringify(names, null, 1) + '\n');
    files.set(
      `${name}-celebrations.fr.json`,
      JSON.stringify(buildExpansionCelebrations(chapter, built.catalogue, root), null, 1) + '\n',
    );
  }
  // Read by the game (src/campaign/expansion-card-store.js): the chapters that can be
  // read in each language. Listed in the manifest like every other staged file.
  files.set(
    'cards-languages.json',
    JSON.stringify({ schema: 'lumen-expansion-card-languages-v1', languages }) + '\n',
  );
  const manifest = {
    schema: 'lumen-expansion-manifest-v1',
    status: 'staging-only',
    files: [...files].map(([name, text]) => ({
      name,
      bytes: Buffer.byteLength(text),
      sha256: crypto.createHash('sha256').update(text).digest('hex'),
    })),
  };
  files.set('manifest.json', JSON.stringify(manifest, null, 1) + '\n');
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = expansionCatalogueFiles(),
    check = process.argv.includes('--check');
  let stale = 0;
  if (!check) fs.mkdirSync(CATALOGUE_ROOT, { recursive: true });
  for (const [name, text] of files) {
    const target = path.join(CATALOGUE_ROOT, name);
    if (check) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) {
        console.error(`content/catalogue/expansion/${name} is out of date`);
        stale++;
      }
    } else fs.writeFileSync(target, text);
  }
  if (stale) process.exit(1);
  console.log(`${files.size} expansion catalogue files ${check ? 'up to date' : 'written'}`);
}
