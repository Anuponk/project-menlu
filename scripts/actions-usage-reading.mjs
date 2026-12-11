// #1217 · Sourced GitHub Actions reading for the cockpit, from the official REST API.
// Read-only: lists the workflow runs created in a window of UTC days, then reads
// each run's jobs (duration) and timing (minutes billed against the quota).
// The two figures are never merged: on a public repository standard runners are
// not billed, so the job duration is not a consumption of the account quota.
// A run that cannot be read fails the whole reading: a gap is never a zero.
//
// Usage: node scripts/actions-usage-reading.mjs --from 2026-12-10 --until 2026-12-10
//        [--repo Anuponk/project-menlu] [--max-runs 1500]
// Token: GH_TOKEN or GITHUB_TOKEN, else the token of the local `gh` session.
// The token is only sent to api.github.com and is never printed.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com';
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function daysBetween(from, until) {
  if (!DAY.test(from) || !DAY.test(until) || from > until) throw Error('invalid window');
  const days = [];
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(until + 'T00:00:00Z'); t += 864e5)
    days.push(new Date(t).toISOString().slice(0, 10));
  if (days.length > 93) throw Error('window longer than 93 days');
  return days;
}

// Duration of the jobs that actually ran; a skipped or still running job has none.
export function jobMilliseconds(jobs) {
  let total = 0,
    counted = 0;
  for (const job of jobs ?? []) {
    const start = Date.parse(job.started_at),
      end = Date.parse(job.completed_at);
    if (job.conclusion === 'skipped' || !Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (end < start) continue;
    total += end - start;
    counted++;
  }
  return { total, counted };
}

// One entry per run: { id, jobs: [...], timing: { billable: { OS: { total_ms } } } }.
export function summarizeActionsUsage(runs, { repository, from, until, readAt }) {
  const billable = {};
  let jobMs = 0,
    jobs = 0,
    billableMs = 0;
  for (const run of runs) {
    if (!Array.isArray(run.jobs) || !run.timing || typeof run.timing.billable !== 'object')
      throw Error('run ' + run.id + ' was not read completely');
    const measured = jobMilliseconds(run.jobs);
    jobMs += measured.total;
    jobs += measured.counted;
    for (const [runner, entry] of Object.entries(run.timing.billable)) {
      const ms = Number(entry?.total_ms);
      if (!Number.isFinite(ms) || ms < 0) throw Error('run ' + run.id + ' has no billable figure');
      billable[runner] = (billable[runner] ?? 0) + ms;
      billableMs += ms;
    }
  }
  const minutes = (ms) => Math.round((ms / 60000) * 100) / 100;
  return {
    source: 'API GitHub REST · actions/runs, jobs et timing',
    repository,
    scope: 'repository',
    window: { from, until, timezone: 'UTC' },
    readAt,
    runs: runs.length,
    jobs,
    jobMinutes: minutes(jobMs),
    billedMinutes: minutes(billableMs),
    billedMinutesByRunner: Object.fromEntries(
      Object.entries(billable).map(([runner, ms]) => [runner, minutes(ms)]),
    ),
  };
}

function token() {
  const fromEnv = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (fromEnv) return fromEnv;
  return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
}

async function main() {
  const args = Object.fromEntries(
    process.argv
      .slice(2)
      .map((value, i, all) => (value.startsWith('--') ? [value.slice(2), all[i + 1]] : null))
      .filter(Boolean),
  );
  const repository = args.repo ?? 'Anuponk/project-menlu';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw Error('invalid repository');
  const days = daysBetween(args.from, args.until ?? args.from);
  const maxRuns = Number(args['max-runs'] ?? 1500);
  const reading = await readActionsUsage({ repository, days, maxRuns, token: token() });
  console.log(JSON.stringify(reading, null, 2));
}

// Reads every run created on the given UTC days. `fetch` is injectable for the tests;
// the unattended cockpit reading (scripts/cockpit-readings-send.mjs) reuses this.
export async function readActionsUsage({
  repository,
  days,
  maxRuns = 1500,
  token: bearer,
  fetch: load = fetch,
}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'actions-usage-reading',
    Authorization: 'Bearer ' + bearer,
  };
  const get = async (path) => {
    const response = await load(API + path, { headers });
    if (!response.ok) throw Error('GitHub API ' + response.status + ' on ' + path.split('?')[0]);
    return response.json();
  };
  const ids = [];
  for (const day of days) {
    for (let page = 1; ; page++) {
      const list = await get(
        `/repos/${repository}/actions/runs?created=${day}T00:00:00Z..${day}T23:59:59Z&per_page=100&page=${page}`,
      );
      if (list.total_count > 1000) throw Error('more than 1000 runs on ' + day);
      ids.push(...list.workflow_runs.map((run) => run.id));
      if (list.workflow_runs.length < 100) break;
    }
    if (ids.length > maxRuns) throw Error('more than ' + maxRuns + ' runs: narrow the window');
  }
  const runs = [];
  const queue = [...ids];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let id = queue.shift(); id != null; id = queue.shift()) {
        const jobs = [];
        for (let page = 1; ; page++) {
          const list = await get(
            `/repos/${repository}/actions/runs/${id}/jobs?filter=all&per_page=100&page=${page}`,
          );
          jobs.push(...list.jobs);
          if (list.jobs.length < 100) break;
        }
        runs.push({
          id,
          jobs,
          timing: await get(`/repos/${repository}/actions/runs/${id}/timing`),
        });
      }
    }),
  );
  return summarizeActionsUsage(runs, {
    repository,
    from: days[0],
    until: days.at(-1),
    readAt: new Date().toISOString(),
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((error) => {
    console.error('Reading unavailable: ' + error.message);
    process.exitCode = 1;
  });
