// #1217 · Unattended cockpit reading, run by .github/workflows/cockpit-readings.yml.
// Reads the job duration of yesterday (closed UTC day) from the official GitHub REST
// API with the token of the run, then sends it to the cockpit. No secret is stored
// anywhere: the workflow proves who it is with the OIDC token GitHub signs for this
// run, which the receiving function verifies against GitHub's public keys.
// Billed minutes of the account are NOT read here: their API needs a personal token.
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

export async function sendReading({ env, now = Date.now(), fetch: load = fetch, read = readActionsUsage }) {
  const repository = env.GITHUB_REPOSITORY;
  const requestUrl = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!repository || !env.GH_TOKEN || !requestUrl || !requestToken)
    throw Error('not running in a workflow allowed to prove its identity');
  const day = closedDay(now);
  const reading = await read({ repository, days: daysBetween(day, day), token: env.GH_TOKEN });
  const body = readingBody(reading, day);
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  sendReading({ env: process.env })
    .then((body) =>
      console.log(
        `Sent ${body.day}: ${body.runs} runs, ${body.jobs} jobs, ${body.minutes} minutes of jobs.`,
      ),
    )
    .catch((error) => {
      console.error('Reading not sent: ' + error.message);
      process.exitCode = 1;
    });
