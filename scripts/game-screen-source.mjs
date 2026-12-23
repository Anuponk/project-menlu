// Source text of the play screen for the tests that read it (#1442, plan of #1449).
// game-screen.js first, then every module extracted from it, in order. A test that cuts the
// text between two `function name(` anchors keeps matching wherever the function lives.
// Add a module here in the PR that extracts it.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const GAME_SCREEN_FILES=Object.freeze(['src/ui/game-screen.js']);
export function gameScreenSource(files=GAME_SCREEN_FILES){
 return files.map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');
}
