// #1217 · Unattended cockpit reading, run by .github/workflows/cockpit-readings.yml.
// Reads the job duration of yesterday (closed UTC day) from the official GitHub REST
// API with the token of the run, then sends it to the cockpit. No secret is stored
// anywhere: the workflow proves who it is with the OIDC token GitHub signs for this
// run, which the receiving function verifies against GitHub's public keys.
// Billed minutes of the account are NOT read here: their API needs a personal token.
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  (process.argv.includes('--main-build')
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
