// #1217 · Unattended cockpit reading: the receiver accepts only the proven identity of
// one workflow of this repository on main, and only the job duration of a closed UTC
// day; the sender reads yesterday and never sends a partial reading.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  actionsJobsReading,
  cockpitReadingsHandler,
  verifyGithubOidc,
} from '../supabase/functions/_shared/lumen-cockpit-readings.js';
import { AUDIENCE, RECEIVER, closedDay, readingBody, sendReading } from './cockpit-readings-send.mjs';
import { readActionsUsage } from './actions-usage-reading.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const b64 = (value) => Buffer.from(value).toString('base64url');
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }] };
const sign = (claims, { kid = 'k1', alg = 'RS256', key = privateKey } = {}) => {
  const head = b64(JSON.stringify({ alg, kid, typ: 'JWT' })) + '.' + b64(JSON.stringify(claims));
  return head + '.' + createSign('RSA-SHA256').update(head).sign(key).toString('base64url');
};

const now = Date.parse('2026-12-12T00:45:00Z');
const WORKFLOW = 'Anuponk/project-menlu/.github/workflows/cockpit-readings.yml@refs/heads/main';
const expected = {
  repository_id: '1401296378',
  repository_owner_id: '17879760',
  repository: 'Anuponk/project-menlu',
  ref: 'refs/heads/main',
  workflow_ref: WORKFLOW,
  job_workflow_ref: WORKFLOW,
  runner_environment: 'github-hosted',
};
const claims = {
  iss: 'https://token.actions.githubusercontent.com',
  aud: AUDIENCE,
  iat: now / 1000 - 5,
  nbf: now / 1000 - 5,
  exp: now / 1000 + 300,
  event_name: 'schedule',
  ...expected,
};
const options = { jwks, audience: AUDIENCE, expected, events: ['schedule', 'workflow_dispatch'], now };

// Identity: the signed token of that workflow, on main, and nothing else.
assert.equal((await verifyGithubOidc(sign(claims), options)).repository_id, '1401296378');
assert.ok(await verifyGithubOidc(sign({ ...claims, event_name: 'workflow_dispatch' }), options));
const refused = {
  'another repository': { repository: 'someone/fork', repository_id: '1' },
  'a renamed lookalike with another id': { repository_id: '999' },
  'another owner': { repository_owner_id: '1' },
  'a pull-request branch': { ref: 'refs/pull/12/merge' },
  'another branch': { ref: 'refs/heads/feature' },
  'another workflow file': { workflow_ref: WORKFLOW.replace('cockpit-readings', 'quality') },
  'a reusable workflow from elsewhere': { job_workflow_ref: 'someone/x/.github/workflows/y.yml@refs/heads/main' },
  'a self-hosted runner': { runner_environment: 'self-hosted' },
  'a pull-request event': { event_name: 'pull_request' },
  'another audience': { aud: 'https://github.com/Anuponk' },
  'another issuer': { iss: 'https://example.org' },
  'an expired token': { exp: now / 1000 - 1 },
  'a token from the future': { iat: now / 1000 + 600 },
};
for (const [label, change] of Object.entries(refused))
  assert.equal(await verifyGithubOidc(sign({ ...claims, ...change }), options), null, label);
assert.equal(await verifyGithubOidc(sign(claims, { key: other.privateKey }), options), null, 'forged signature');
assert.equal(await verifyGithubOidc(sign(claims, { kid: 'unknown' }), options), null, 'unknown key');
const [h, p, s] = sign(claims).split('.');
const tampered = b64(JSON.stringify({ ...claims, ref: 'refs/heads/main', repository: 'someone/fork' }));
assert.equal(await verifyGithubOidc([h, tampered, s].join('.'), options), null, 'tampered claims');
assert.equal(
  await verifyGithubOidc([b64(JSON.stringify({ alg: 'none', kid: 'k1' })), p, ''].join('.'), options),
  null,
  'unsigned token',
);
for (const junk of [null, '', 'a.b', 'a.b.c', 'x'.repeat(9000)])
  assert.equal(await verifyGithubOidc(junk, options), null);

// Reading: one closed UTC day, a week old at most, plain bounded numbers.
const good = { kind: 'actions_jobs', day: '2026-12-11', minutes: 788.784, runs: 145, jobs: 316 };
assert.deepEqual(actionsJobsReading(good, now), { day: '2026-12-11', minutes: 788.78, runs: 145, jobs: 316 });
assert.ok(actionsJobsReading({ ...good, day: '2026-12-05', minutes: 0, runs: 0, jobs: 0 }, now));
for (const change of [
  { day: '2026-12-12' },
  { day: '2026-12-04' },
  { day: '2026-02-30' },
  { day: '11/12/2026' },
  { kind: 'actions' },
  { minutes: -1 },
  { minutes: '12' },
  { minutes: Infinity },
  { runs: 1.5 },
  { jobs: -1 },
])
  assert.equal(actionsJobsReading({ ...good, ...change }, now), null, JSON.stringify(change));
assert.equal(actionsJobsReading(null, now), null);

// Receiver: nothing is stored without the proven identity; failures are never a success.
const stored = [];
let keysDown = false;
const handler = cockpitReadingsHandler({
  configured: true,
  audience: AUDIENCE,
  expected,
  now: () => now,
  keys: async () => {
    if (keysDown) throw Error('down');
    return jwks;
  },
  store: async (reading) => {
    stored.push(reading);
  },
});
const call = (token, body = good, method = 'POST') =>
  handler(
    new Request('https://cockpit.example/', {
      method,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    }),
  );
assert.equal((await call(sign(claims), good, 'GET')).status, 405);
assert.equal((await call(null)).status, 401);
assert.equal((await call('not-a-token')).status, 401);
assert.equal((await call(sign({ ...claims, ref: 'refs/heads/feature' }))).status, 401);
assert.equal((await call(sign(claims), { ...good, day: '2026-12-12' })).status, 400);
assert.equal((await call(sign(claims), '{')).status, 400);
assert.equal((await call(sign(claims), 'x'.repeat(3000))).status, 400);
assert.deepEqual(stored, [], 'nothing stored so far');
const accepted = await call(sign(claims));
assert.equal(accepted.status, 200);
assert.deepEqual(await accepted.json(), { status: 'stored', day: '2026-12-11' });
assert.deepEqual(stored, [{ day: '2026-12-11', minutes: 788.78, runs: 145, jobs: 316 }]);
keysDown = true;
assert.equal((await call(sign(claims))).status, 503, 'keys unreachable: unavailable, never accepted');
keysDown = false;
const failing = cockpitReadingsHandler({
  configured: true,
  audience: AUDIENCE,
  expected,
  now: () => now,
  keys: async () => jwks,
  store: async () => {
    throw Error('rpc');
  },
});
assert.equal(
  (await failing(new Request('https://cockpit.example/', { method: 'POST', headers: { Authorization: 'Bearer ' + sign(claims) }, body: JSON.stringify(good) }))).status,
  503,
);
const off = cockpitReadingsHandler({ configured: false });
assert.equal((await off(new Request('https://cockpit.example/', { method: 'POST' }))).status, 503);

// Sender: yesterday in UTC, read with the token of the run, proven with its identity.
assert.equal(closedDay(now), '2026-12-11');
const reading = { window: { from: '2026-12-11', until: '2026-12-11' }, jobMinutes: 788.78, runs: 145, jobs: 316, billedMinutes: 0 };
assert.deepEqual(readingBody(reading, '2026-12-11'), { ...good, minutes: 788.78 });
assert.throws(() => readingBody({ ...reading, window: { from: '2026-12-10', until: '2026-12-11' } }, '2026-12-11'), /wrong window/);
const env = {
  GITHUB_REPOSITORY: 'Anuponk/project-menlu',
  GH_TOKEN: 'run-token',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://runtime.example/id?api-version=2',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runtime-token',
};
const calls = [];
const transport = (status = 200) => async (url, init = {}) => {
  calls.push({ url, init });
  if (url.startsWith('https://runtime.example/'))
    return { ok: true, status: 200, json: async () => ({ value: 'signed.identity.token' }) };
  return { ok: status === 200, status, json: async () => ({}) };
};
const readStub = async (args) => {
  assert.deepEqual(args, { repository: 'Anuponk/project-menlu', days: ['2026-12-11'], token: 'run-token' });
  return reading;
};
const sent = await sendReading({ env, now, fetch: transport(), read: readStub });
assert.deepEqual(sent, { kind: 'actions_jobs', day: '2026-12-11', minutes: 788.78, runs: 145, jobs: 316 });
assert.equal(calls[0].url, 'https://runtime.example/id?api-version=2&audience=' + AUDIENCE);
assert.equal(calls[0].init.headers.Authorization, 'Bearer runtime-token');
assert.equal(calls[1].url, RECEIVER);
assert.equal(calls[1].init.headers.Authorization, 'Bearer signed.identity.token');
assert.deepEqual(JSON.parse(calls[1].init.body), sent);
assert.ok(!calls[1].init.body.includes('run-token'), 'the token of the run is never sent to the cockpit');
await assert.rejects(sendReading({ env, now, fetch: transport(503), read: readStub }), /cockpit answered 503/);
await assert.rejects(sendReading({ env: { ...env, ACTIONS_ID_TOKEN_REQUEST_URL: '' }, now, fetch: transport(), read: readStub }), /prove its identity/);
// An unreadable run fails the reading: nothing is sent.
calls.length = 0;
await assert.rejects(
  sendReading({ env, now, fetch: transport(), read: async () => { throw Error('GitHub API 500 on /repos'); } }),
  /GitHub API 500/,
);
assert.deepEqual(calls, []);

// The reusable reader: runs of the day, their jobs and timing, with the given token.
const pages = {
  '/repos/o/r/actions/runs?created=2026-12-11T00:00:00Z..2026-12-11T23:59:59Z&per_page=100&page=1': { total_count: 1, workflow_runs: [{ id: 7 }] },
  '/repos/o/r/actions/runs/7/jobs?filter=all&per_page=100&page=1': { jobs: [{ started_at: '2026-12-11T10:00:00Z', completed_at: '2026-12-11T10:03:00Z', conclusion: 'success' }] },
  '/repos/o/r/actions/runs/7/timing': { billable: {} },
};
const usage = await readActionsUsage({
  repository: 'o/r',
  days: ['2026-12-11'],
  token: 'run-token',
  fetch: async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bearer run-token');
    const body = pages[url.replace('https://api.github.com', '')];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  },
});
assert.equal(usage.runs, 1);
assert.equal(usage.jobMinutes, 3);
assert.equal(usage.billedMinutes, 0);

// Wiring: no repository secret, the identity permission, main only; the receiver pins
// the numeric ids and the workflow file the sender lives in.
const workflow = read('../.github/workflows/cockpit-readings.yml');
assert.ok(!/secrets\./.test(workflow), 'no repository secret');
assert.match(workflow, /id-token: write/);
assert.match(workflow, /if: github\.ref == 'refs\/heads\/main'/);
assert.match(workflow, /GH_TOKEN: \$\{\{ github\.token \}\}/);
const receiver = read('../supabase/functions/lumen-cockpit-readings/index.ts');
assert.match(receiver, /repository_id:'1401296378',repository_owner_id:'17879760'/);
assert.ok(receiver.includes("'" + WORKFLOW + "'"));
assert.ok(receiver.includes("audience:'" + AUDIENCE + "'"));
assert.ok(!/Deno\.env\.get\('(?!SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY)/.test(receiver), 'no other secret is read');
const migration = read('../supabase/migrations/20261212160000_cockpit_capacity_sources_2_1217.sql').replace(/--.*$/gm, '');
assert.ok(!/create\s+table|alter\s+table/.test(migration), 'functions only');
assert.match(migration, /grant execute on function public\.lumen_cockpit_store_actions_jobs_v1\(date,numeric,integer,integer\) to service_role;/);

console.log('cockpit-readings-tests passed');
