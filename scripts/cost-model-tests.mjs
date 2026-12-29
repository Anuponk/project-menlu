// #1529: the model stays recalculable and honest about its limits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ASSUMPTIONS, OFFERS, estimate, firstLimit } from './cost-model.mjs';

for (const [name, a] of Object.entries(ASSUMPTIONS)) {
  assert(a.v.length === 3 && a.v[0] <= a.v[1] && a.v[1] <= a.v[2], name + ': low, middle, high');
  assert(/^(mesuré|déduit|supposé)/.test(a.known), name + ' says where it comes from');
}
for (const level of [0, 1, 2]) {
  const [small, large] = [estimate(1000, level), estimate(10000, level)];
  for (const key of Object.keys(OFFERS)) assert(large.use[key] >= small.use[key], key + ' grows with players');
  assert(large.dollars >= small.dollars);
}
assert.equal(estimate(10, 0).dollars, 0, 'within the free offer, nothing is paid');
assert(estimate(60000, 0).over.includes('mau'), 'the 50 000 sign-ins of the free offer');
const middle = firstLimit(1);
assert.equal(middle.limit, 'database', 'the database fills before anything else');
assert(firstLimit(1, { set: { winRowsKb: 0.6 } }).mau > middle.mau * 2, 'lighter receipts push the first limit back');
const doc = fs.readFileSync('docs/COST_MODEL_1529.md', 'utf8');
for (const a of Object.values(ASSUMPTIONS)) assert(doc.includes(a.text), 'documented: ' + a.text);
console.log('cost-model-tests: ranges, limits, first threshold and documentation OK');
