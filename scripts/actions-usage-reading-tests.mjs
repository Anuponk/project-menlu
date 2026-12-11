// #1217 · GitHub Actions reading: job duration and billed minutes stay separate,
// and an unreadable run fails the reading instead of counting for zero.
import assert from 'node:assert/strict';
import { daysBetween, jobMilliseconds, summarizeActionsUsage } from './actions-usage-reading.mjs';

assert.deepEqual(daysBetween('2026-11-30', '2026-12-02'), [
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
]);
assert.throws(() => daysBetween('2026-12-02', '2026-12-01'), /invalid window/);
assert.throws(() => daysBetween('12/02/2026', '2026-12-03'), /invalid window/);
assert.throws(() => daysBetween('2026-01-01', '2026-12-01'), /93 days/);

const job = (started_at, completed_at, conclusion = 'success') => ({
  started_at,
  completed_at,
  conclusion,
});
assert.deepEqual(
  jobMilliseconds([
    job('2026-12-10T10:00:00Z', '2026-12-10T10:12:03Z'),
    job('2026-12-10T10:00:00Z', '2026-12-10T10:00:00Z', 'skipped'),
    job('2026-12-10T10:00:00Z', null, null),
    job('2026-12-10T10:05:00Z', '2026-12-10T10:04:00Z'),
  ]),
  { total: 723000, counted: 1 },
);

// Shape observed on the public repository: a real duration, nothing billed.
const context = {
  repository: 'Anuponk/project-menlu',
  from: '2026-12-10',
  until: '2026-12-10',
  readAt: '2026-12-11T13:00:00.000Z',
};
const publicRun = {
  id: 1,
  jobs: [job('2026-12-10T10:00:00Z', '2026-12-10T10:12:03Z')],
  timing: { billable: { UBUNTU: { total_ms: 0, jobs: 1 } }, run_duration_ms: 723000 },
};
const reading = summarizeActionsUsage([publicRun], context);
assert.equal(reading.jobMinutes, 12.05);
assert.equal(reading.billedMinutes, 0);
assert.deepEqual(reading.billedMinutesByRunner, { UBUNTU: 0 });
assert.equal(reading.scope, 'repository');
assert.deepEqual(reading.window, { from: '2026-12-10', until: '2026-12-10', timezone: 'UTC' });
assert.match(reading.source, /API GitHub/);

// A billed runner is added per runner type and never folded into the duration.
const billedRun = {
  id: 2,
  jobs: [job('2026-12-10T11:00:00Z', '2026-12-10T11:01:30Z')],
  timing: { billable: { MACOS: { total_ms: 120000 }, UBUNTU: { total_ms: 60000 } } },
};
const mixed = summarizeActionsUsage([publicRun, billedRun], context);
assert.deepEqual([mixed.runs, mixed.jobs, mixed.jobMinutes, mixed.billedMinutes], [2, 2, 13.55, 3]);
assert.deepEqual(mixed.billedMinutesByRunner, { UBUNTU: 1, MACOS: 2 });

// No run in the window is a real, sourced zero; an unreadable run is not.
assert.deepEqual(
  [summarizeActionsUsage([], context).jobMinutes, summarizeActionsUsage([], context).runs],
  [0, 0],
);
assert.throws(() => summarizeActionsUsage([{ id: 3, jobs: [] }], context), /not read completely/);
assert.throws(
  () => summarizeActionsUsage([{ id: 4, jobs: [], timing: { billable: { UBUNTU: {} } } }], context),
  /no billable figure/,
);
console.log('actions-usage-reading-tests passed');
