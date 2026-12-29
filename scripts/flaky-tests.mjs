// #1476: which CI failures change their mind at the same commit? Read-only, through `gh api`.
//   variable   : the suite failed, then passed, on the same commit: an unstable test.
//   durable    : it failed at every attempt of that commit: treat it as a real regression.
//   unanswered : it failed once and was never run again on that commit: nothing is proven.
//   runner     : the job stopped without any suite failing (time limit, machine, network).
// It never reruns anything and never turns a failure green: an unstable test stays a defect,
// with its ticket, until its cause is fixed.
// Usage: node scripts/flaky-tests.mjs [--runs 100] [--repo owner/name]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFailures } from './agent-test.mjs';

// records: {sha, attempt, job, outcome, suite?, passed: [suites], message?, date}
export function classify(records) {
  const byCommit = Map.groupBy(records, (r) => r.sha), suites = new Map(), runner = [];
  for (const [sha, list] of byCommit) {
    const passed = new Set(list.flatMap((r) => r.passed ?? []));
    // A green job ran all its suites, even when its log is no longer readable.
    const green = new Set(list.filter((r) => r.outcome === 'success').map((r) => r.job));
    for (const r of list) {
      if (r.outcome === 'success') continue;
      if (!r.suite) { runner.push({ sha, job: r.job, date: r.date, message: r.message }); continue; }
      const later = passed.has(r.suite) || green.has(r.job);
      const again = list.filter((x) => x.suite === r.suite).length > 1;
      const entry = suites.get(r.suite) ?? suites.set(r.suite, { suite: r.suite, variable: 0, durable: 0, unanswered: 0, commits: new Set(), messages: new Map(), last: '' }).get(r.suite);
      entry[later ? 'variable' : again ? 'durable' : 'unanswered']++;
      entry.commits.add(sha);
      if (later && r.message) entry.messages.set(r.message, (entry.messages.get(r.message) ?? 0) + 1);
      if (r.date > entry.last) entry.last = r.date;
    }
  }
  return { suites: [...suites.values()].map((e) => ({ ...e, commits: [...e.commits], messages: [...e.messages].sort((a, b) => b[1] - a[1]) }))
    .sort((a, b) => b.variable - a.variable || b.durable - a.durable || a.suite.localeCompare(b.suite)), runner };
}
export function readLog(log) {
  const text = log.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/gm, '');
  const suite = /QUALITY GATE FAILED: (\S+) failed/.exec(text)?.[1] ?? null;
  const passed = [...text.matchAll(/^✓ (\S+) [\d.]+s$/gm)].map((m) => m[1]);
  const failure = suite ? parseFailures(text).find((f) => f.message && !/QUALITY GATE/.test(f.title)) : null;
  return { suite, passed, message: failure?.message ?? (suite ? null : /exceeded the maximum execution time/.test(text) ? 'délai du job dépassé' : 'job arrêté sans échec de test') };
}
export function report({ suites, runner }, { runs, tickets = {} } = {}) {
  const unstable = suites.filter((s) => s.variable);
  const lines = [`${runs} passages lus. ${unstable.length} suite(s) instable(s), ${runner.length} arrêt(s) sans échec de test.`, '',
    '| Suite | Variable | Durable | Sans réponse | Dernière fois | Ticket |', '|---|---|---|---|---|---|'];
  for (const s of suites) if (s.variable || s.durable) lines.push(`| ${s.suite} | ${s.variable} | ${s.durable} | ${s.unanswered} | ${s.last} | ${tickets[s.suite] ? '#' + tickets[s.suite] : s.variable ? 'à créer' : '—'} |`);
  for (const s of unstable) {
    lines.push('', `**${s.suite}** · reproduire : \`node scripts/quality-gate.mjs\` ou la suite seule, \`node scripts/${s.suite}\``, ...s.messages.slice(0, 3).map(([m, n]) => `- ${n} × ${m}`));
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name, value) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : value);
  const repo = option('--repo', 'Anuponk/project-menlu'), wanted = Math.min(1000, Number(option('--runs', 100)));
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !(wanted > 0)) throw Error('Usage: node scripts/flaky-tests.mjs [--runs 100] [--repo owner/name]');
  const gh = (route) => { const r = spawnSync('gh', ['api', route], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); return r.status ? null : r.stdout; };
  const runs = [];
  for (let page = 1; runs.length < wanted; page++) {
    const found = JSON.parse(gh(`repos/${repo}/actions/workflows/quality.yml/runs?per_page=100&page=${page}`) ?? '{}').workflow_runs ?? [];
    if (!found.length) break;
    runs.push(...found);
  }
  const records = [];
  for (const run of runs.slice(0, wanted)) {
    if (run.conclusion !== 'failure' && run.run_attempt === 1) continue;
    for (let attempt = 1; attempt <= run.run_attempt; attempt++)
      for (const job of JSON.parse(gh(`repos/${repo}/actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=50`) ?? '{}').jobs ?? []) {
        if (!/^(node|browser)/.test(job.name) || job.conclusion === 'skipped' || job.run_attempt !== attempt) continue;
        const record = { sha: run.head_sha.slice(0, 8), attempt, job: job.name, outcome: job.conclusion, date: (job.completed_at ?? run.created_at).slice(0, 10) };
        if (job.conclusion !== 'success') {
          const log = gh(`repos/${repo}/actions/jobs/${job.id}/logs`);
          Object.assign(record, log ? readLog(log) : { message: 'journal indisponible' });
          // Cancelled because another push arrived: says nothing.
          if (job.conclusion === 'cancelled' && !record.suite && record.message !== 'délai du job dépassé') continue;
        }
        records.push(record);
      }
  }
  const tickets = JSON.parse(readFileSync(new URL('./flaky-tickets.json', import.meta.url), 'utf8'));
  console.log(report(classify(records), { runs: Math.min(wanted, runs.length), tickets }));
}
