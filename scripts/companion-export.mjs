// #1545: one line per published grid for its 30 virtual companions, in CSV.
//
//   psql … -Atc "select json_agg(e) from lumen_commands.companion_export() e" > export.json
//   node scripts/companion-export.mjs export.json companions.csv
//
// The figures come from the delivered SQL (companion_export); this file only adds the
// names of the catalogue and refuses a missing grid. Aggregates only, no player.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { CONTENT_CONSTELLATIONS, CONTENT_PACKS } from '../src/campaign/content.js';
import { CHAPTERS } from '../src/campaign/chapters.js';

const HEAD = [
  'grille', 'chapitre', 'aventure', 'constellation', 'quete', 'revision', 'compagnons',
  'minimum_s', 'mediane_s', 'maximum_s', 'source', 'reference_s', 'theorie_s',
  'joueurs_retenus', 'mediane_joueurs_s',
];
const cell = (value) => {
  const text = String(value ?? '');
  return /[;"\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
};

export function companionCsv(rows, quests = canonicalQuestList()) {
  const byId = new Map(rows.map((row) => [row.quest_id, row]));
  const packs = new Map(CONTENT_PACKS.map((pack) => [pack.id, pack]));
  const constellations = new Map(CONTENT_CONSTELLATIONS.map((c) => [c.id, c.label]));
  const chapters = new Map(CHAPTERS.map((chapter) => [chapter.skyId, chapter.number]));
  const lines = quests.map((quest) => {
    const row = byId.get(quest.id), pack = packs.get(quest.packId);
    if (!row || row.companions !== 30 || !(row.min_seconds > 0) || row.min_seconds > row.max_seconds)
      throw Error('grille sans ses 30 compagnons : ' + quest.id);
    return [
      quest.id, chapters.get(pack?.skyId), pack?.displayName, constellations.get(quest.constellationId),
      quest.position, row.grid_revision, row.companions, row.min_seconds, Number(row.median_seconds),
      row.max_seconds, row.source === 'players' ? 'joueurs' : 'théorie', Number(row.reference_seconds),
      row.theory_seconds, row.players ?? 'moins de 10', row.median_players === null ? '' : Number(row.median_players),
    ].map(cell).join(';');
  });
  return '\uFEFF' + [HEAD.join(';'), ...lines].join('\r\n') + '\r\n';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , input, output] = process.argv;
  if (!input || !output) throw Error('usage: companion-export.mjs <export.json> <sortie.csv>');
  const csv = companionCsv(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, csv);
  console.log(csv.split('\r\n').length - 2 + ' grilles exportées');
}
