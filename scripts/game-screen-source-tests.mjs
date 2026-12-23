// #1442: tests read the play screen through one helper, so a function can move to a module.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gameScreenSource,GAME_SCREEN_FILES} from './game-screen-source.mjs';

assert.equal(GAME_SCREEN_FILES[0],'src/ui/game-screen.js','the shell comes first');
for(const file of GAME_SCREEN_FILES)assert.ok(fs.existsSync(file),file);
const source=gameScreenSource();
assert.ok(source.includes('function startGameScreen')||source.includes('startGameScreen'),'play screen source');
assert.equal(source.length,GAME_SCREEN_FILES.reduce((n,f)=>n+fs.readFileSync(f,'utf8').length,0)+GAME_SCREEN_FILES.length-1);
// No suite reads game-screen.js directly any more (one baseline reader excepted).
const direct=/readFileSync\([^;\n]{0,80}game-screen\.js|\bread\(\s*['"](?:\.\.\/)?src\/ui\/game-screen\.js/;
const allowed=new Set(['game-screen-source.mjs','game-screen-source-tests.mjs','guest-account-hydration-tests.mjs']);
for(const file of fs.readdirSync('scripts').filter(f=>f.endsWith('.mjs')&&!allowed.has(f)))
 assert.doesNotMatch(fs.readFileSync('scripts/'+file,'utf8'),direct,file+' must use gameScreenSource()');
console.log('game screen source: ok');
