import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { planLogQuery, readJournal, recordJournal, LOG_QUERY_LIMITS } from './log-query-guard.mjs';

// #1158 · Fictitious requests only: nothing here reaches Supabase or reads a log.
const now = Date.parse('2026-12-01T12:00:00Z');
const MIN = 60000;
const count = "select count() from logs where source = 'edge_logs' and event_message like '%lumen_fixture_rpc%'";
const detail = "select timestamp, event_message from logs where source = 'edge_logs' and event_message like '%lumen_fixture_rpc%' limit 50";
const base = { source: 'edge_logs', service: 'lumen_fixture_rpc', sql: count };
const plan = (request, journal = [], at = now) => planLogQuery({ ...base, ...request }, { now: at, journal });
const code = (request, journal, at) => plan(request, journal, at).code;

assert.deepEqual(
  [LOG_QUERY_LIMITS.defaultMinutes, LOG_QUERY_LIMITS.maxMinutes, LOG_QUERY_LIMITS.exceptionMaxMinutes],
  [15, 120, 720],
  'short default, 2 h ceiling, bounded exception',
);

// Default: the last 15 minutes, explicit on both sides.
const short = plan({});
assert.equal(short.ok, true);
assert.equal(short.minutes, 15);
assert.deepEqual(short.slices, [{ iso_timestamp_start: '2026-12-01T11:45:00.000Z', iso_timestamp_end: '2026-12-01T12:00:00.000Z' }]);
assert.equal(short.remainingMinutes, 225);

// Time, source and service are all required.
assert.equal(code({ source: undefined }), 'source_required');
assert.equal(code({ source: 'Edge Logs; drop' }), 'source_required');
assert.equal(code({ service: ' ' }), 'service_required');
assert.equal(code({ start: '2026-12-01T10:00:00Z' }), 'end_required', 'an open-ended window is refused');
assert.equal(code({ start: 'yesterday', end: '2026-12-01T11:00:00Z' }), 'window_required');
assert.equal(code({ start: '2026-12-01T11:00:00Z', end: '2026-12-01T10:00:00Z' }), 'window_invalid');
assert.equal(code({ start: '2026-12-01T11:50:00Z', end: '2026-12-01T12:30:00Z' }), 'window_future');
assert.equal(code({ minutes: 0 }), 'window_required');
assert.equal(plan({ start: '2026-12-01T09:00:00Z', minutes: 30 }).slices[0].iso_timestamp_end, '2026-12-01T09:30:00.000Z');

// Too wide: 2 h is the ordinary ceiling; beyond, a real reason, slices of 2 h, 12 h at most.
assert.equal(plan({ minutes: 120 }).ok, true);
assert.equal(code({ minutes: 121 }), 'window_too_wide');
assert.equal(code({ minutes: 24 * 60 }), 'window_too_wide', 'the 24 h default of the log tools is refused');
assert.equal(code({ minutes: 300, exception: 'because' }), 'window_too_wide', 'a reason too short is no reason');
const wide = plan({ minutes: 300, exception: 'Incident #000: purchase acknowledgements missing since the morning' });
assert.equal(wide.ok, true);
assert.equal(wide.slices.length, 3);
assert.ok(wide.slices.every((s) => Date.parse(s.iso_timestamp_end) - Date.parse(s.iso_timestamp_start) <= 120 * MIN));
assert.equal(wide.slices.at(-1).iso_timestamp_end, '2026-12-01T12:00:00.000Z');
assert.equal(code({ minutes: 721, exception: 'Incident #000: purchase acknowledgements missing since the morning' }), 'exception_too_wide');

// The query itself: a LIMIT alone bounds nothing.
assert.equal(code({ sql: '' }), 'sql_required');
assert.equal(code({ sql: 'select count() from edge_logs' }), 'sql_table');
assert.equal(code({ sql: "select * from logs where source = 'edge_logs' and event_message like '%lumen_fixture_rpc%' limit 10" }), 'sql_star');
assert.equal(code({ sql: "select count() from logs where event_message like '%lumen_fixture_rpc%' limit 100" }), 'sql_source');
assert.equal(code({ sql: "select count() from logs where source = 'postgres_logs' and event_message like '%lumen_fixture_rpc%'" }), 'sql_source');
assert.equal(code({ sql: "select count() from logs where source = 'edge_logs' limit 5" }), 'sql_service', 'a whole source is refused');

// Aggregate first, then the detail on a slice the aggregate covered.
assert.equal(code({ sql: detail }), 'aggregate_first');
const afterCount = [short.entry];
const narrowed = plan({ sql: detail, start: '2026-12-01T11:50:00Z', end: '2026-12-01T11:55:00Z' }, afterCount, now + MIN);
assert.equal(narrowed.ok, true);
assert.equal(narrowed.aggregate, false);
assert.equal(code({ sql: detail, minutes: 60 }, afterCount, now + MIN), 'aggregate_first', 'the detail never outgrows its aggregate');
assert.equal(code({ sql: detail, service: 'lumen_other_rpc' }, afterCount, now + MIN), 'sql_service');
assert.equal(code({ sql: detail, start: '2026-12-01T11:50:00Z', end: '2026-12-01T11:55:00Z' }, afterCount, now + 61 * MIN), 'aggregate_first', 'a stale aggregate is not a licence');

// Repeats are stopped, and the cumulated window is budgeted.
assert.equal(code({ start: '2026-12-01T11:45:00Z', end: '2026-12-01T12:00:00Z' }, afterCount, now + 5 * MIN), 'repeated');
assert.equal(plan({ start: '2026-12-01T11:45:00Z', end: '2026-12-01T12:00:00Z' }, afterCount, now + 16 * MIN).ok, true, 'after the delay, a new answer may be read');
let journal = [];
for (let i = 0; i < 2; i++) {
  const step = plan({ minutes: 120, end: new Date(now - i * 120 * MIN).toISOString() }, journal);
  assert.equal(step.ok, true);
  journal = [...journal, step.entry];
}
assert.equal(code({ minutes: 10, end: '2026-12-01T07:00:00Z' }, journal), 'budget_exhausted', '4 h consulted in 24 h is the ordinary budget');
assert.equal(plan({ minutes: 10, end: '2026-12-01T07:00:00Z' }, journal, now + 25 * 60 * MIN).ok, true, 'the budget is a rolling day');
assert.equal(code({ minutes: 600, end: '2026-12-01T07:00:00Z', exception: 'Incident #000: purchase acknowledgements missing since the morning' }, journal), 'budget_exhausted');

// Journal file: windows and hashes only, bounded, tolerant of a broken file.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-log-guard-'));
try {
  const file = path.join(dir, 'journal.json');
  assert.deepEqual(readJournal(file), []);
  fs.writeFileSync(file, '{broken');
  assert.deepEqual(readJournal(file), []);
  recordJournal(file, [], short.entry, { now });
  const stored = readJournal(file);
  assert.equal(stored.length, 1);
  assert.deepEqual(Object.keys(stored[0]).sort(), ['aggregate', 'at', 'end', 'hash', 'service', 'source', 'start']);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('select'), 'no query text and no log line is kept');
  // Command line: refused requests exit 2 and write nothing; an accepted one is journaled.
  const run = (...args) => spawnSync(process.execPath, ['scripts/log-query-guard.mjs', '--journal', path.join(dir, 'cli.json'), ...args], { encoding: 'utf8' });
  const refused = run('--source', 'edge_logs', '--service', 'lumen_fixture_rpc', '--sql', count, '--minutes', '1440');
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /REFUSED \(window_too_wide\)/);
  assert.equal(fs.existsSync(path.join(dir, 'cli.json')), false);
  const accepted = run('--source', 'edge_logs', '--service', 'lumen_fixture_rpc', '--sql', count);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(JSON.parse(accepted.stdout).slices.length, 1);
  assert.equal(run('--source', 'edge_logs', '--service', 'lumen_fixture_rpc', '--sql', count).status, 0, 'a new window (now has moved) is a new query');
  assert.equal(readJournal(path.join(dir, 'cli.json')).length, 2);
  assert.equal(run('--limit', '10').status, 1, 'unknown options are not ignored');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('log-query-guard-tests passed');
