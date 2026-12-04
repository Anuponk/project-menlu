import assert from 'node:assert/strict';
import fs from 'node:fs';
import { replay } from './generate-diverse-grids.mjs';

const file = new URL('./generated/real-sky/targeted-diversity-lot-1.json', import.meta.url);
const { quests } = JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(quests.length, 16);

// Independent of the generator's uniqueness test and the game hints: enumerate
// all placements satisfying each row, column, territory and touching rule.
function solutions({ reg, size }) {
  const found = [];
  function visit(row, columns, territories, path) {
    if (row === size) {
      found.push(path);
      return;
    }
    for (let col = 0; col < size; col++) {
      const area = 1 << reg[row][col];
      const column = 1 << col;
      if (columns & column || territories & area) continue;
      if (row && Math.abs(path[row - 1] - col) <= 1) continue;
      visit(row + 1, columns | column, territories | area, [...path, col]);
    }
  }
  visit(0, 0, 0, []);
  return found;
}

for (const quest of quests) {
  assert.deepEqual(solutions(quest), [quest.sol], quest.id + ': unique solution');
  const proof = replay(quest);
  assert(proof, quest.id + ': no guess required');
  assert.equal(proof.trace.filter((s) => s.kind === 'place').length, quest.size);
  assert(proof.trace.every((s) =>
    s.kind === 'place' ? s.rule === 'single' : ['locked', 'group', 'diamond', 'manual'].includes(s.rule),
  ), quest.id + ': only existing human deduction rules');
  console.log(quest.ordinal, '1 solution', proof.proofSteps, 'proof steps');
}
