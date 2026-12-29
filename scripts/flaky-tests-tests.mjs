// #1476: an unstable test, a real regression and a stopped machine are told apart. No network.
import assert from 'node:assert/strict';
import test from 'node:test';
import { classify, readLog, report } from './flaky-tests.mjs';

const stamp = (text) => text.split('\n').map((l) => '2026-12-29T02:00:00.1234567Z ' + l).join('\n');
// The #1428 case: a French caption during the Spanish pass, on one screen size only.
const failed = stamp(`✓ late-game-browser-tests.mjs 35.9s
AssertionError [ERR_ASSERTION]: chapter es 412x915: one legend for every line and card
    at file:///home/runner/work/scripts/v2-sky-browser-tests.mjs:10:3
QUALITY GATE FAILED: v2-sky-browser-tests.mjs failed with exit code 1`);
const run = (sha, attempt, log, extra = {}) => ({ sha, attempt, job: 'browser (1)', outcome: 'failure', date: '2026-12-29', ...readLog(log), ...extra });
const green = (sha, attempt) => ({ sha, attempt, job: 'browser (1)', outcome: 'success', date: '2026-12-29' });

test('the log gives the suite, the language, the screen and what had passed', () => {
  const r = readLog(failed);
  assert.equal(r.suite, 'v2-sky-browser-tests.mjs');
  assert.deepEqual(r.passed, ['late-game-browser-tests.mjs']);
  assert.match(r.message, /chapter es 412x915/);
});
test('the same commit that fails then passes is unstable; two failures are a regression', () => {
  const { suites } = classify([run('a', 1, failed), green('a', 2), run('b', 1, failed), run('b', 2, failed), run('c', 1, failed)]);
  assert.deepEqual([suites[0].variable, suites[0].durable, suites[0].unanswered], [1, 2, 1]);
});
test('success on another commit or in another group proves nothing', () => {
  const { suites } = classify([run('a', 1, failed), green('b', 1), { ...green('a', 2), job: 'browser (2)' }]);
  assert.equal(suites[0].variable, 0);
});
test('a job past its limit or a lost machine is not a failing test', () => {
  const { suites, runner } = classify([run('a', 1, stamp('##[error]The job has exceeded the maximum execution time of 20m0s')), run('b', 1, stamp('Terminate orphan process'))]);
  assert.equal(suites.length, 0);
  assert.deepEqual(runner.map((r) => r.message), ['délai du job dépassé', 'job arrêté sans échec de test']);
});
test('the report gives the frequency, the command and the ticket, or asks for one', () => {
  const result = classify([run('a', 1, failed), green('a', 2)]);
  const text = report(result, { runs: 2, tickets: { 'v2-sky-browser-tests.mjs': 1428 } });
  assert.match(text, /\| v2-sky-browser-tests\.mjs \| 1 \| 0 \| 0 \| 2026-12-29 \| #1428 \|/);
  assert.match(text, /node scripts\/v2-sky-browser-tests\.mjs/);
  assert.match(report(result, { runs: 2 }), /à créer/);
});
