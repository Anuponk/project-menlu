// #1470: the critical modules agree with types/lumen.d.ts, and the checker really sees a
// missing required field and an incompatible type. Nothing is generated nor published.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const config = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, root);
const problems = (files) => ts.getPreEmitDiagnostics(ts.createProgram(files, config.options))
  .map((d) => `${d.file ? path.relative(root, d.file.fileName) + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1) : ''} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);

const pilots = config.fileNames.filter((f) => f.endsWith('.js'));
for (const f of pilots) assert.match(readFileSync(f, 'utf8'), /^\/\/ @ts-check\n/, f + ' is checked');
assert.deepEqual(problems(config.fileNames), [], 'the game agrees with its types');

const directory = mkdtempSync(path.join(root, 'types', '.examples-'));
try {
  const check = (name, body) => {
    const file = path.join(directory, name + '.js');
    writeFileSync(file, `// @ts-check
import { commitQuestCommand } from '../../src/persistence/quest-command.js';
import { rankedTime } from '../../src/campaign/ranking.js';
/** @typedef {import('../lumen').QuestFacts} QuestFacts */
/** @typedef {import('../lumen').Profile} Profile */
/** @typedef {import('../lumen').CommerceState} CommerceState */
/** @typedef {import('../lumen').Quest} Quest */
export { commitQuestCommand, rankedTime };
${body}`);
    return problems([file]).join('\n');
  };
  const facts = "assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: false, qualifiedDay: '2026-12-29', qualifiedAt: '2026-12-29T10:00:00Z'";
  assert.equal(check('correct', `/** @type {QuestFacts} */ export const f = { seconds: 40, ${facts} }; export const t = rankedTime(f.seconds, { hint: 1 }).score;`), '');
  assert.match(check('missing-facts', `/** @type {QuestFacts} */ export const f = { ${facts} };`), /'seconds' is missing/);
  assert.match(check('wrong-type', `/** @type {QuestFacts} */ export const f = { seconds: '40', ${facts} };`), /'string' is not assignable to type 'number'/);
  assert.match(check('missing-profile', `/** @type {Profile} */ export const p = { solved: {}, badges: {}, stars: {}, performances: {}, xp: 0 };`), /'shards' is missing/);
  assert.match(check('premium', `/** @type {CommerceState} */ export const c = { owner: null, config: {}, premium: 'yes', premiumSource: null, preview: false, ready: true };`), /not assignable to type 'boolean'/);
  assert.match(check('score', "export const t = rankedTime('40');"), /not assignable to parameter of type 'number'/);
  assert.match(check('grid', "/** @type {Quest} */ export const q = { id: 'q', ordinal: 1, legacyIndex: null, packId: 'p', constellationId: 'c', position: 1, size: 5, sol: [1] };"), /'reg' is missing/);
  assert.match(check('client', "export const r = commitQuestCommand({}, null, {}, 'op');"), /'rpc' is missing/);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
console.log(`types: ${pilots.length} critical modules agree; missing field and wrong type are reported on facts, profile, rights, score, grid and client`);
