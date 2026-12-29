// #1217 · Unattended cockpit reading, run by .github/workflows/cockpit-readings.yml.
// Reads the job duration of yesterday (closed UTC day) from the official GitHub REST
// API with the token of the run, then sends it to the cockpit. No secret is stored
// anywhere: the workflow proves who it is with the OIDC token GitHub signs for this
// run, which the receiving function verifies against GitHub's public keys.
// Billed minutes of the account are NOT read here: their API needs a personal token.
// `--backup` (#1459) sends the result of the last runs of the weekly backup workflow:
// was the encrypted archive recorded, was it restored and checked. Once a day.
// `--main-build` sends the other reading: the result of the checks GitHub ran on one
// commit of main (push event). It runs once a day and at the end of each publication.
import { pathToFileURL } from 'node:url';
import { daysBetween, readActionsUsage } from './actions-usage-reading.mjs';

export const AUDIENCE = 'lumen-cockpit-readings';
export const RECEIVER =
  'https://tjdjlavmusmncuszhsuw.supabase.co/functions/v1/lumen-cockpit-readings';

export const closedDay = (now = Date.now()) => new Date(now - 864e5).toISOString().slice(0, 10);

// The body the receiver accepts: one closed UTC day, nothing else.
export function readingBody(reading, day) {
  if (reading?.window?.from !== day || reading.window.until !== day) throw Error('wrong window');
  return {
    kind: 'actions_jobs',
    day,
    minutes: reading.jobMinutes,
    runs: reading.runs,
    jobs: reading.jobs,
  };
}

function workflowIdentity(env) {
  const repository = env.GITHUB_REPOSITORY;
  const requestUrl = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!repository || !env.GH_TOKEN || !requestUrl || !requestToken)
    throw Error('not running in a workflow allowed to prove its identity');
  return { repository, requestUrl, requestToken };
}

// Proves the identity of the run, then posts one reading. The token of the run is
// never part of what is sent to the cockpit.
async function post(body, { requestUrl, requestToken }, load) {
  const identity = await load(requestUrl + '&audience=' + encodeURIComponent(AUDIENCE), {
    headers: { Authorization: 'Bearer ' + requestToken },
  });
  if (!identity.ok) throw Error('identity token ' + identity.status);
  const proof = (await identity.json()).value;
  if (typeof proof !== 'string' || !proof) throw Error('identity token missing');
  const response = await load(RECEIVER, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + proof, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error('cockpit answered ' + response.status);
  return body;
}

export async function sendReading({ env, now = Date.now(), fetch: load = fetch, read = readActionsUsage }) {
  const identity = workflowIdentity(env);
  const day = closedDay(now);
  const reading = await read({
    repository: identity.repository,
    days: daysBetween(day, day),
    token: env.GH_TOKEN,
  });
  return post(readingBody(reading, day), identity, load);
}

const SHA = /^[0-9a-f]{40}$/;
const GATE = '.github/workflows/canonical-ledger.yml';

// The build of one commit of main: the runs GitHub started for its push. `null` while
// one of them is still running, or when none ran: an unfinished build is not a result.
// A skipped run is not a check; anything finished that is not a success is a failure.
export function mainBuildBody(sha, runs) {
  if (!SHA.test(sha ?? '')) throw Error('invalid commit');
  const mine = (runs ?? []).filter((run) => run.head_sha === sha && run.event === 'push');
  if (mine.some((run) => run.status !== 'completed')) return null;
  const checks = mine.filter((run) => run.conclusion !== 'skipped');
  if (!checks.length) return null;
  const failed = checks.filter((run) => run.conclusion !== 'success' && run.conclusion !== 'neutral');
  // The run that gates the publication when it ran, else the first one.
  const gate = checks.find((run) => run.path === GATE) ?? checks.toSorted((a, b) => a.id - b.id)[0];
  return {
    kind: 'main_build',
    sha,
    run_id: gate.id,
    status: failed.length ? 'failure' : 'success',
    checks: checks.length,
    failed: failed.length,
  };
}

// Reads the head of main when the run starts (after a publication, the commit that was
// just published, or a more recent one whose publication is on its way); waits a bounded
// time for its checks; sends nothing while they run: the previous proof stays.
export async function sendMainBuild({
  env,
  fetch: load = fetch,
  waitMs = 240000,
  everyMs = 20000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const identity = workflowIdentity(env);
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'cockpit-readings',
    Authorization: 'Bearer ' + env.GH_TOKEN,
  };
  const get = async (path) => {
    const response = await load('https://api.github.com' + path, { headers });
    if (!response.ok) throw Error('GitHub API ' + response.status + ' on ' + path.split('?')[0]);
    return response.json();
  };
  const sha = (await get(`/repos/${identity.repository}/branches/main`)).commit?.sha;
  if (!SHA.test(sha ?? '')) throw Error('invalid commit');
  for (let waited = 0; ; waited += everyMs) {
    const list = await get(
      `/repos/${identity.repository}/actions/runs?head_sha=${sha}&branch=main&event=push&per_page=100`,
    );
    if (list.total_count > 100) throw Error('more than 100 runs for one commit');
    const body = mainBuildBody(sha, list.workflow_runs);
    if (body) return post(body, identity, load);
    if (waited >= waitMs) return null;
    await sleep(everyMs);
  }
}

// #1459: the weekly backup. The names of the two steps that prove something; renaming
// them in lumen-backup.yml must be done here too (cockpit-readings-tests checks it).
export const BACKUP_WORKFLOW = 'lumen-backup.yml';
export const ARCHIVE_STEP = 'Record the encrypted archive';
export const RESTORE_STEP = 'Restore check in disposable PostgreSQL 17';

// One finished run and its jobs. `null` when the run is not finished or has no usable
// date. A step that did not run, was skipped or failed proves nothing: false.
export function backupBody(run, jobs) {
  if (run?.status !== 'completed' || !Number.isSafeInteger(run.id)) return null;
  const at = Date.parse(run.updated_at ?? '');
  if (!Number.isFinite(at)) return null;
  const steps = (jobs ?? []).flatMap((job) => job.steps ?? []);
  const passed = (name) => steps.some((step) => step.name === name && step.conclusion === 'success');
  const archive = passed(ARCHIVE_STEP);
  return {
    kind: 'backup',
    run_id: run.id,
    finished_at: new Date(at).toISOString().slice(0, 19) + 'Z',
    archive,
    restore: archive && passed(RESTORE_STEP),
  };
}

// Sends the last finished runs, oldest first, so a missed day is caught up. Runs older
// than what the cockpit keeps are left out.
export async function sendBackups({ env, now = Date.now(), fetch: load = fetch, last = 3 }) {
  const identity = workflowIdentity(env);
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'cockpit-readings',
    Authorization: 'Bearer ' + env.GH_TOKEN,
  };
  const get = async (path) => {
    const response = await load('https://api.github.com' + path, { headers });
    if (!response.ok) throw Error('GitHub API ' + response.status + ' on ' + path.split('?')[0]);
    return response.json();
  };
  const list = await get(
    `/repos/${identity.repository}/actions/workflows/${BACKUP_WORKFLOW}/runs?branch=main&status=completed&per_page=${last}`,
  );
  const sent = [];
  for (const run of (list.workflow_runs ?? []).slice(0, last).toSorted((a, b) => a.id - b.id)) {
    const jobs = await get(`/repos/${identity.repository}/actions/runs/${run.id}/jobs?per_page=100`);
    const body = backupBody(run, jobs.jobs);
    if (!body || Date.parse(body.finished_at) < now - 100 * 864e5) continue;
    sent.push(await post(body, identity, load));
  }
  return sent;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  (process.argv.includes('--backup')
    ? sendBackups({ env: process.env }).then((sent) =>
        console.log(
          sent.length
            ? sent
                .map((b) => `Sent backup run ${b.run_id} (${b.finished_at}): archive ${b.archive}, restore ${b.restore}.`)
                .join('\n')
            : 'No finished backup run to send.',
        ),
      )
    : process.argv.includes('--main-build')
    ? sendMainBuild({ env: process.env }).then((body) =>
        console.log(
          body
            ? `Sent the build of ${body.sha}: ${body.status}, ${body.checks} checks, ${body.failed} failed (run ${body.run_id}).`
            : 'The checks of this commit are still running or did not run: nothing sent, the previous proof stays.',
        ),
      )
    : sendReading({ env: process.env }).then((body) =>
        console.log(
          `Sent ${body.day}: ${body.runs} runs, ${body.jobs} jobs, ${body.minutes} minutes of jobs.`,
        ),
      )
  ).catch((error) => {
    console.error('Reading not sent: ' + error.message);
    process.exitCode = 1;
  });
