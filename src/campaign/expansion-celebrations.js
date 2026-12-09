// Celebrations of chapters III to X (#1265), read from the staged catalogue
// (content/catalogue/expansion/chapter-NN-celebrations.fr.json). Pure: it names what
// is played at the end of a constellation, of an adventure and of the chapter; it
// grants nothing and knows no player. The views play these names; a name they do not
// know falls back to the celebration of chapters I and II.
export const EXPANSION_CELEBRATIONS_SCHEMA = 'lumen-expansion-celebrations-v1';

// How a finished constellation ends: « trace » is the reveal of chapters I and II.
export const CELEBRATION_GESTURES = Object.freeze([
  'trace',
  'pulse',
  'cascade',
  'bloom',
  'echo',
  'orbit',
]);
// How the constellations of a finished adventure come together.
export const CELEBRATION_FRESCOES = Object.freeze(['ring', 'procession', 'spiral', 'stair', 'weave']);
// The scene and the voice of each chapter end (src/ui/chapter-scenes.js, src/ui/sound.js).
export const CELEBRATION_SCENES = Object.freeze({
  parade: 'kazoo',
  portee: 'strings',
  galerie: 'bronze',
  generique: 'projector',
  planisphere: 'wind',
  frise: 'clock',
  mobile: 'musicbox',
  aube: 'choir',
});

const text = (value) => typeof value === 'string' && value.trim().length > 0;

// The celebrations of one chapter, checked once. Throws on a damaged file: a chapter is
// never published with a celebration that cannot be played.
export function expansionCelebrationIndex(file) {
  if (file?.schema !== EXPANSION_CELEBRATIONS_SCHEMA)
    throw Error('Not an expansion celebrations file');
  const chapter = Number(file.chapter);
  if (!Number.isInteger(chapter) || chapter < 3 || chapter > 10)
    throw Error('Celebrations: chapter out of range');
  const prefix = 'expansion-c' + String(chapter).padStart(2, '0') + '-';
  const end = file.chapterEnd;
  if (!end || CELEBRATION_SCENES[end.scene] !== end.sound)
    throw Error('Celebrations: unknown scene or sound in chapter ' + chapter);
  for (const key of ['title', 'closing', 'next'])
    if (!text(end[key])) throw Error('Celebrations: chapter ' + chapter + ' has no ' + key);
  const finale = end.grandFinale ?? null;
  if (finale && !(text(finale.title) && text(finale.copy)))
    throw Error('Celebrations: incomplete grand final');
  const adventures = new Map();
  for (const entry of file.adventures ?? []) {
    if (!String(entry?.id).startsWith(prefix) || adventures.has(entry.id))
      throw Error('Celebrations: unexpected adventure ' + entry?.id);
    if (!CELEBRATION_FRESCOES.includes(entry.fresco) || !text(entry.line))
      throw Error('Celebrations: incomplete adventure ' + entry.id);
    adventures.set(entry.id, Object.freeze({ fresco: entry.fresco, line: entry.line }));
  }
  const constellations = new Map();
  for (const entry of file.constellations ?? []) {
    if (!adventures.has(String(entry?.id).slice(0, -4)) || constellations.has(entry.id))
      throw Error('Celebrations: unexpected constellation ' + entry?.id);
    if (!CELEBRATION_GESTURES.includes(entry.gesture))
      throw Error('Celebrations: unknown gesture for ' + entry.id);
    constellations.set(entry.id, Object.freeze({ gesture: entry.gesture }));
  }
  return Object.freeze({
    chapter,
    language: file.language ?? null,
    // What the chapter celebration needs: createChapterCelebration({ theme }).
    theme: Object.freeze({ scene: end.scene, sound: end.sound, finale: !!finale }),
    chapterEnd: Object.freeze({
      title: end.title,
      closing: end.closing,
      next: end.next,
      finale: finale ? Object.freeze({ title: finale.title, copy: finale.copy }) : null,
    }),
    adventure: (id) => adventures.get(id) ?? null,
    constellation: (id) => constellations.get(id) ?? null,
    adventures: adventures.size,
    constellations: constellations.size,
  });
}
