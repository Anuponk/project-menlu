// #1175: publication of Chapter II in the catalogue history. Appends revision 5 to
// content/catalogue/access-origins.json: the 880 quests of revision 4, untouched and
// in the same order, followed by the 1,000 quests of the Imaginary Sky (ordinals 881
// to 1880). Run once; running it again changes nothing. Earlier revisions are never
// rewritten.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const HISTORY = new URL('../content/catalogue/access-origins.json', import.meta.url);
const GRIDS = new URL('../content/generated/chapter-ii-grids.json', import.meta.url);
const REVISION = 5;
const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const history = JSON.parse(fs.readFileSync(HISTORY, 'utf8'));
const grids = JSON.parse(fs.readFileSync(GRIDS, 'utf8'));
if (history.current === REVISION) {
  console.log('Revision ' + REVISION + ' is already published');
} else {
  if (history.current !== REVISION - 1 || history.catalogues.at(-1).revision !== REVISION - 1)
    throw Error('Expected revision ' + (REVISION - 1) + ' as the current catalogue');
  const before = history.catalogues.at(-1).quests;
  const added = grids.quests.map((quest, index) => ({
    id: quest.id,
    ordinal: before.length + index + 1,
    legacyIndex: null,
    packId: quest.packId,
    constellationId: quest.constellationId,
    gridHash: sha({ reg: quest.reg, sol: quest.sol }),
  }));
  const quests = [...before, ...added];
  if (new Set(quests.map((quest) => quest.id)).size !== quests.length) throw Error('Duplicate id');
  history.catalogues.push({ revision: REVISION, quests, digest: sha(quests) });
  history.current = REVISION;
  fs.writeFileSync(HISTORY, JSON.stringify(history, null, 1) + '\n');
  console.log('Published revision ' + REVISION + ': ' + quests.length + ' quests');
}
