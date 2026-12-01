// #1158 · Bounded log consultation (docs/OBSERVABILITY_946.md, « Consultation bornée
// des logs »). Checks a planned Supabase log query BEFORE it is run by hand (Logs
// Explorer) or by an agent (MCP `query_logs`), and prints the bounded parameters to
// use. It never reaches the network and never reads a log: Log Query is billed on
// the data scanned in the time window, so the window is what must be bounded. A
// LIMIT only trims the answer.
//
//   node scripts/log-query-guard.mjs --source edge_logs --service lumen_claim_play_acknowledgements \
//     --sql "select count() from logs where source = 'edge_logs' and ..." [--minutes 15]
//   node scripts/log-query-guard.mjs --start 2026-12-01T10:00:00Z --end 2026-12-01T10:30:00Z ...
//   beyond 2 h: --exception "<reason, 20 characters or more>" (sliced, 12 h at most)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const LOG_QUERY_LIMITS = Object.freeze({
  defaultMinutes: 15, // window when none is given
  maxMinutes: 120, // ordinary ceiling of one window
  exceptionMaxMinutes: 720, // ceiling of a motivated exception, sliced
  dailyMinutes: 240, // cumulated window per rolling 24 h
  exceptionDailyMinutes: 720,
  repeatMinutes: 15, // the same query is not run again before
  aggregateMemoryMinutes: 60, // a detail query follows an aggregate this recent
  futureSkewMinutes: 1,
  journalEntries: 200,
});
const MINUTE = 60000;
const refuse = (code, message) => ({ ok: false, code, message });
const sqlText = (sql) => String(sql ?? '').replace(/\s+/g, ' ').trim();
const literal = (value) => "'" + String(value).replace(/'/g, "''") + "'";
const isAggregate = (sql) => /\b(count|sum|avg|min|max|uniq\w*|quantile\w*)\s*\(/i.test(sql) || /\bgroup\s+by\b/i.test(sql);

// Pure decision: request + clock + what was already run → refusal or bounded plan.
export function planLogQuery(request = {}, { now = Date.now(), journal = [], limits = LOG_QUERY_LIMITS } = {}) {
  const { source, service, exception } = request;
  const sql = sqlText(request.sql);
  if (typeof source !== 'string' || !/^[a-z][a-z0-9_]{2,40}$/.test(source))
    return refuse('source_required', 'Name one log source (for example edge_logs, postgres_logs, function_edge_logs).');
  if (typeof service !== 'string' || service.trim().length < 3)
    return refuse('service_required', 'Name the service looked at (function, RPC, job or path): a query over a whole source is refused.');
  const span = request.minutes === undefined ? null : Number(request.minutes);
  if (span !== null && !(span > 0)) return refuse('window_required', 'The number of minutes must be positive.');
  let start, end;
  if (request.start !== undefined) {
    start = Date.parse(request.start);
    if (request.end === undefined && span === null)
      return refuse('end_required', 'A start needs an explicit end (or --minutes): an open window runs to now and grows with every retry.');
    end = request.end === undefined ? start + span * MINUTE : Date.parse(request.end);
  } else {
    // No start: the short default (15 min) before the given end, or before now.
    end = request.end === undefined ? now : Date.parse(request.end);
    start = end - (span ?? limits.defaultMinutes) * MINUTE;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return refuse('window_required', 'Give a start and an end (ISO 8601) or a number of minutes.');
  if (end <= start) return refuse('window_invalid', 'The end must be after the start.');
  if (end > now + limits.futureSkewMinutes * MINUTE) return refuse('window_future', 'The window ends in the future.');
  const minutes = (end - start) / MINUTE;
  const motivated = typeof exception === 'string' && exception.trim().length >= 20;
  if (minutes > limits.maxMinutes && !motivated)
    return refuse('window_too_wide', `Window of ${Math.round(minutes)} min: ${limits.maxMinutes} min at most without --exception "<reason>".`);
  if (minutes > limits.exceptionMaxMinutes)
    return refuse('exception_too_wide', `Even motivated, a consultation covers ${limits.exceptionMaxMinutes} min at most; narrow the question or ask the provider.`);
  if (!sql) return refuse('sql_required', 'Give the query to check (--sql).');
  if (!/\bfrom\s+logs\b/i.test(sql)) return refuse('sql_table', 'The query must read the `logs` stream.');
  if (/\bselect\s+(distinct\s+)?\*/i.test(sql) || /,\s*\*/.test(sql)) return refuse('sql_star', 'Project the fields needed, never `*`.');
  if (!new RegExp("\\bsource\\s*=\\s*" + literal(source).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(sql))
    return refuse('sql_source', `The query must filter source = ${literal(source)}: a LIMIT alone bounds nothing.`);
  if (!sql.toLowerCase().includes(service.trim().toLowerCase()))
    return refuse('sql_service', 'The query must filter on the named service.');
  const fresh = journal.filter((e) => now - e.at < 24 * 60 * MINUTE && e.at <= now);
  const hash = createHash('sha256').update(JSON.stringify([source, service.trim(), sql, start, end])).digest('hex').slice(0, 16);
  if (fresh.some((e) => e.hash === hash && now - e.at < limits.repeatMinutes * MINUTE))
    return refuse('repeated', `Same query on the same window less than ${limits.repeatMinutes} min ago: read the previous answer instead of scanning again.`);
  const aggregate = isAggregate(sql);
  if (
    !aggregate &&
    !fresh.some(
      (e) => e.aggregate && e.source === source && e.service === service.trim() && e.start <= start && e.end >= end && now - e.at < limits.aggregateMemoryMinutes * MINUTE,
    )
  )
    return refuse('aggregate_first', 'Start with an aggregate (count, group by) on this source, service and window; open the detail only on the slice it points to.');
  const spent = fresh.reduce((sum, e) => sum + (e.end - e.start) / MINUTE, 0);
  const budget = motivated ? limits.exceptionDailyMinutes : limits.dailyMinutes;
  if (spent + minutes > budget)
    return refuse('budget_exhausted', `${Math.round(spent)} min already consulted in 24 h; this query would exceed the budget of ${budget} min.`);
  const slices = [];
  for (let at = start; at < end; at += limits.maxMinutes * MINUTE)
    slices.push({ iso_timestamp_start: new Date(at).toISOString(), iso_timestamp_end: new Date(Math.min(end, at + limits.maxMinutes * MINUTE)).toISOString() });
  return {
    ok: true,
    source,
    service: service.trim(),
    minutes,
    aggregate,
    exception: motivated ? exception.trim() : null,
    slices,
    sql,
    remainingMinutes: budget - spent - minutes,
    entry: { at: now, hash, source, service: service.trim(), start, end, aggregate },
  };
}

export function readJournal(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(value) ? value.filter((e) => e && Number.isFinite(e.at) && Number.isFinite(e.start) && Number.isFinite(e.end)) : [];
  } catch {
    return [];
  }
}
export function recordJournal(file, journal, entry, { now = Date.now(), limits = LOG_QUERY_LIMITS } = {}) {
  const kept = [...journal.filter((e) => now - e.at < 24 * 60 * MINUTE), entry].slice(-limits.journalEntries);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(kept));
  return kept;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const match = /^--(source|service|sql|start|end|minutes|exception|journal)$/.exec(argv[i]);
    if (!match || argv[i + 1] === undefined) throw Error('Usage: log-query-guard.mjs --source S --service X --sql "…" [--minutes N | --start ISO --end ISO] [--exception "reason"] [--journal file]');
    out[match[1]] = argv[++i];
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs(process.argv.slice(2));
  // The journal holds windows and hashes only (no log line), outside the repository.
  const file = args.journal || path.join(os.tmpdir(), 'lumen-log-query-journal.json');
  const journal = readJournal(file);
  const plan = planLogQuery(args, { journal });
  if (!plan.ok) {
    console.error('REFUSED (' + plan.code + '): ' + plan.message);
    process.exit(2);
  }
  recordJournal(file, journal, plan.entry);
  const { entry, ...shown } = plan;
  console.log(JSON.stringify(shown, null, 2));
}
