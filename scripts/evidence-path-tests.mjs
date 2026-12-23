// #1434: running a suite never rewrites a tracked file.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {evidenceDir,evidencePath} from './evidence-path.mjs';

assert.equal(evidenceDir({}),path.join(os.tmpdir(),'lumen-validation'),'private temp directory by default');
assert.equal(evidenceDir({LUMEN_VALIDATION_DIR:'/tmp/x-1434'}),'/tmp/x-1434','CI and the gate choose the directory');
assert.ok(evidenceDir({LUMEN_WRITE_EVIDENCE:'1',LUMEN_VALIDATION_DIR:'/tmp/x'}).endsWith(path.join('docs','validation')),'documented copies only on purpose');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ev-'));
assert.equal(evidencePath('a.png',{LUMEN_VALIDATION_DIR:dir}),path.join(dir,'a.png'));
assert.throws(()=>evidencePath('../a.png',{LUMEN_VALIDATION_DIR:dir}),/file name/);
// No suite writes a screenshot or a gate report straight into docs/validation.
for(const file of fs.readdirSync('scripts').filter(f=>f.endsWith('.mjs')&&f!=='evidence-path-tests.mjs')){
 const src=fs.readFileSync(path.join('scripts',file),'utf8');
 assert.doesNotMatch(src,/writeFileSync\([^;\n]*docs\/validation\/[^;\n]*\.png/,file+' writes a tracked screenshot');
}
assert.doesNotMatch(fs.readFileSync('scripts/quality-gate.mjs','utf8'),/"docs","validation"/,'the gate has no tracked default');
assert.match(fs.readFileSync('.gitignore','utf8'),/^docs\/validation\/ci-\*\.json$/m);
console.log('evidence path: ok');
