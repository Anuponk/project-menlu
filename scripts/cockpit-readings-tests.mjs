// #1217 · Unattended cockpit reading: the receiver accepts only the proven identity of
// one workflow of this repository on main, and only the job duration of a closed UTC
// day; the sender reads yesterday and never sends a partial reading.
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  actionsJobsReading,
  backupReading,
  cockpitReadingsHandler,
  mainBuildReading,
  verifyGithubOidc,
} from '../supabase/functions/_shared/lumen-cockpit-readings.js';
import {
  ARCHIVE_STEP,
  AUDIENCE,
  BACKUP_WORKFLOW,
  RESTORE_STEP,
  backupBody,
  RECEIVER,
  closedDay,
  mainBuildBody,
  readingBody,
  sendBackups,
  sendMainBuild,
  sendReading,
} from './cockpit-readings-send.mjs';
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

// --- Build proof of main (#1217, automatic) ---------------------------------------
// Reading: a full SHA, the gating run, and counts that agree with the status.
const head = 'c'.repeat(40);
const build = { kind: 'main_build', sha: head, run_id: 50450871287, status: 'success', checks: 3, failed: 0 };
assert.deepEqual(mainBuildReading(build), { sha: head, run_id: 50450871287, status: 'success', checks: 3, failed: 0 });
assert.ok(mainBuildReading({ ...build, status: 'failure', failed: 1 }));
for (const change of [
  { sha: head.slice(0, 7) },
  { sha: head.toUpperCase() },
  { run_id: 0 },
  { run_id: '12' },
  { run_id: 2 ** 60 },
  { status: 'cancelled' },
  { status: 'success', failed: 1 },
  { status: 'failure', failed: 0 },
  { checks: 0 },
  { checks: 51 },
  { failed: 4 },
  { failed: -1 },
  { kind: 'actions_jobs' },
])
  assert.equal(mainBuildReading({ ...build, ...change }), null, JSON.stringify(change));
assert.equal(mainBuildReading(null), null);

// Receiver: the build proof needs the same proven identity. The run started by the end
// of a publication may bring the build proof, never the job duration.
const builds = [];
let keepBuild = true;
const both = cockpitReadingsHandler({
  configured: true,
  audience: AUDIENCE,
  expected,
  now: () => now,
  keys: async () => jwks,
  store: async (reading) => {
    stored.push(reading);
  },
  storeBuild: async (reading) => {
    builds.push(reading);
    return keepBuild;
  },
});
const post = (token, body) =>
  both(
    new Request('https://cockpit.example/', {
      method: 'POST',
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      body: JSON.stringify(body),
    }),
  );
const afterPublication = sign({ ...claims, event_name: 'workflow_run' });
stored.length = 0;
assert.equal((await post(null, build)).status, 401);
assert.equal((await post(sign({ ...claims, ref: 'refs/heads/feature' }), build)).status, 401);
assert.equal((await post(sign({ ...claims, event_name: 'pull_request' }), build)).status, 401);
assert.equal((await post(sign({ ...claims, event_name: 'push' }), build)).status, 401);
assert.equal((await post(afterPublication, { ...build, sha: 'abc1234' })).status, 400);
assert.equal((await post(afterPublication, good)).status, 401, 'no job duration from the publication run');
assert.deepEqual([builds, stored], [[], []], 'nothing stored so far');
for (const token of [afterPublication, sign(claims), sign({ ...claims, event_name: 'workflow_dispatch' })]) {
  const answer = await post(token, build);
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { status: 'stored', sha: head });
}
assert.equal(builds.length, 3);
assert.deepEqual(builds[0], { sha: head, run_id: 50450871287, status: 'success', checks: 3, failed: 0 });
keepBuild = false;
assert.deepEqual(await (await post(afterPublication, build)).json(), { status: 'superseded', sha: head });
assert.equal((await post(sign(claims), good)).status, 200, 'the daily reading still goes through');
assert.equal(stored.length, 1);
// The former receiver (no build store) refuses the proof instead of losing it silently.
assert.equal((await call(sign(claims), build)).status, 401);
const brokenBuild = cockpitReadingsHandler({
  configured: true,
  audience: AUDIENCE,
  expected,
  now: () => now,
  keys: async () => jwks,
  store: async () => {},
  storeBuild: async () => {
    throw Error('rpc');
  },
});
assert.equal(
  (await brokenBuild(new Request('https://cockpit.example/', { method: 'POST', headers: { Authorization: 'Bearer ' + afterPublication }, body: JSON.stringify(build) }))).status,
  503,
);

// Sender: the runs GitHub started for the push of that commit, all finished.
const run = (id, path, conclusion = 'success', status = 'completed') => ({
  id,
  path: '.github/workflows/' + path,
  head_sha: head,
  event: 'push',
  status,
  conclusion,
});
const three = [run(30, 'docs-consistency.yml'), run(20, 'canonical-ledger.yml'), run(10, 'cloud-reconciliation-matrix.yml')];
assert.deepEqual(mainBuildBody(head, three), { ...build, run_id: 20 });
assert.deepEqual(mainBuildBody(head, [three[0], three[2]]), { ...build, run_id: 10, checks: 2 }, 'no gate: the first run');
assert.deepEqual(
  mainBuildBody(head, [three[0], run(20, 'canonical-ledger.yml', 'failure'), three[2]]),
  { ...build, run_id: 20, status: 'failure', failed: 1 },
);
for (const conclusion of ['cancelled', 'timed_out', 'startup_failure', 'action_required'])
  assert.equal(mainBuildBody(head, [three[0], run(20, 'canonical-ledger.yml', conclusion)]).status, 'failure', conclusion);
assert.equal(mainBuildBody(head, [...three, run(40, 'x.yml', null, 'in_progress')]), null, 'still running: no result');
assert.equal(mainBuildBody(head, [...three, run(40, 'x.yml', null, 'queued')]), null);
assert.equal(mainBuildBody(head, []), null, 'no check ran: no result');
assert.equal(mainBuildBody(head, [run(40, 'x.yml', 'skipped')]), null, 'a skipped run is not a check');
assert.deepEqual(mainBuildBody(head, [...three, run(40, 'x.yml', 'skipped')]), { ...build, run_id: 20 });
// Runs of another commit or of a pull request never count.
assert.equal(mainBuildBody(head, [{ ...three[1], head_sha: 'd'.repeat(40) }, { ...three[0], event: 'pull_request' }]), null);
assert.throws(() => mainBuildBody('abc1234', three), /invalid commit/);

const github = (lists) => {
  const seen = [];
  let turn = 0;
  const load = async (url, init = {}) => {
    seen.push({ url, init });
    if (url.startsWith('https://runtime.example/'))
      return { ok: true, status: 200, json: async () => ({ value: 'signed.identity.token' }) };
    if (url === 'https://api.github.com/repos/Anuponk/project-menlu/branches/main')
      return { ok: true, status: 200, json: async () => ({ commit: { sha: head } }) };
    if (url === `https://api.github.com/repos/Anuponk/project-menlu/actions/runs?head_sha=${head}&branch=main&event=push&per_page=100`) {
      const list = lists[Math.min(turn++, lists.length - 1)];
      return { ok: list !== 'down', status: list === 'down' ? 500 : 200, json: async () => ({ total_count: list.length, workflow_runs: list }) };
    }
    return { ok: url === RECEIVER, status: url === RECEIVER ? 200 : 404, json: async () => ({}) };
  };
  return { seen, load };
};
const pauses = [];
const sleep = async (ms) => void pauses.push(ms);
let hub = github([three]);
assert.deepEqual(await sendMainBuild({ env, fetch: hub.load, sleep }), { ...build, run_id: 20 });
const delivery = hub.seen.at(-1);
assert.equal(delivery.url, RECEIVER);
assert.equal(delivery.init.headers.Authorization, 'Bearer signed.identity.token');
assert.deepEqual(JSON.parse(delivery.init.body), { ...build, run_id: 20 });
assert.ok(!delivery.init.body.includes('run-token'), 'the token of the run is never sent to the cockpit');
assert.equal(hub.seen[0].init.headers.Authorization, 'Bearer run-token');
// Checks still running: it waits, then sends the finished result.
hub = github([[...three, run(40, 'x.yml', null, 'in_progress')], three]);
assert.deepEqual(await sendMainBuild({ env, fetch: hub.load, sleep }), { ...build, run_id: 20 });
assert.deepEqual(pauses, [20000]);
// Never finished within the wait: nothing is sent, the previous proof stays.
pauses.length = 0;
hub = github([[run(40, 'x.yml', null, 'in_progress')]]);
assert.equal(await sendMainBuild({ env, fetch: hub.load, sleep, waitMs: 60000 }), null);
assert.deepEqual(pauses, [20000, 20000, 20000]);
assert.ok(!hub.seen.some((entry) => entry.url === RECEIVER), 'an unfinished build is never sent');
// An unreadable API fails the reading: nothing is sent.
hub = github(['down']);
await assert.rejects(sendMainBuild({ env, fetch: hub.load, sleep }), /GitHub API 500/);
assert.ok(!hub.seen.some((entry) => entry.url === RECEIVER));
await assert.rejects(sendMainBuild({ env: { ...env, GH_TOKEN: '' }, fetch: hub.load, sleep }), /prove its identity/);

// Wiring: no repository secret, the identity permission, main only; the receiver pins
// the numeric ids and the workflow file the sender lives in.
const workflow = read('../.github/workflows/cockpit-readings.yml');
assert.ok(!/secrets\./.test(workflow), 'no repository secret');
assert.match(workflow, /id-token: write/);
assert.match(workflow, /if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'workflow_run'/);
assert.match(workflow, /workflow_run:\n    workflows: \['Deploy Lumen to o2switch'\]\n    branches: \[main\]\n    types: \[completed\]/);
assert.match(workflow, /main-build-proof:\n    if: github\.ref == 'refs\/heads\/main'\n/);
assert.match(workflow, /run: node scripts\/cockpit-readings-send\.mjs --main-build/);
assert.equal(read('../.github/workflows/deploy-o2switch.yml').match(/^name: (.*)$/m)[1], 'Deploy Lumen to o2switch');
assert.ok(!/pull_request/.test(workflow), 'never started by a pull request');
assert.match(workflow, /GH_TOKEN: \$\{\{ github\.token \}\}/);
const receiver = read('../supabase/functions/lumen-cockpit-readings/index.ts');
assert.match(receiver, /repository_id:'1401296378',repository_owner_id:'17879760'/);
assert.ok(receiver.includes("'" + WORKFLOW + "'"));
assert.ok(receiver.includes("audience:'" + AUDIENCE + "'"));
assert.ok(!/Deno\.env\.get\('(?!SUPABASE_URL|SUPABASE_SERVICE_ROLE_KEY)/.test(receiver), 'no other secret is read');
const migration = read('../supabase/migrations/20261212160000_cockpit_capacity_sources_2_1217.sql').replace(/--.*$/gm, '');
assert.ok(!/create\s+table|alter\s+table/.test(migration), 'functions only');
assert.match(migration, /grant execute on function public\.lumen_cockpit_store_actions_jobs_v1\(date,numeric,integer,integer\) to service_role;/);

const proofMigration = read('../supabase/migrations/20261219100000_cockpit_release_proof_automatic_1217.sql').replace(/--.*$/gm, '');
assert.ok(!/create\s+table|alter\s+table|drop\s/.test(proofMigration), 'functions only');
assert.match(proofMigration, /grant execute on function public\.lumen_cockpit_store_main_build_v1\(text,bigint,text,integer,integer\) to service_role;/);
assert.ok(receiver.includes("rpc('lumen_cockpit_store_main_build_v1'"));

// #1459 · The weekly backup: was the archive recorded, was it restored and checked.
{
  const backup = { kind: 'backup', run_id: 900, finished_at: '2026-12-06T02:31:07Z', archive: true, restore: true };
  assert.deepEqual(backupReading(backup, now), { run_id: 900, finished_at: backup.finished_at, archive: true, restore: true });
  for (const [why, bad] of Object.entries({
    'restore without archive': { archive: false },
    'future': { finished_at: '2026-12-12T02:00:00Z' },
    'too old': { finished_at: '2026-08-01T02:00:00Z' },
    'not an instant': { finished_at: '2026-12-06' },
    'with an offset': { finished_at: '2026-12-06T02:31:07+01:00' },
    'no run': { run_id: 0 },
    'text for a result': { restore: 'true' },
    'another kind': { kind: 'main_build' },
  }))
    assert.equal(backupReading({ ...backup, ...bad }, now), null, why);

  const kept = [];
  let changed = true;
  const receive = cockpitReadingsHandler({
    configured: true, audience: AUDIENCE, expected, now: () => now, keys: async () => jwks,
    store: async () => {}, storeBuild: async () => true,
    storeBackup: async (reading) => (kept.push(reading), changed),
  });
  const send = (handler, token, body) =>
    handler(new Request('https://cockpit.example/', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }));
  let answer = await send(receive, sign(claims), backup);
  assert.deepEqual([answer.status, await answer.json()], [200, { status: 'stored', run_id: 900 }]);
  changed = false;
  assert.equal((await (await send(receive, sign(claims), backup)).json()).status, 'unchanged');
  assert.equal(kept.length, 2);
  assert.equal((await send(receive, sign(claims), { ...backup, archive: false })).status, 400);
  // The run started by a publication brings the build proof only, never a backup result.
  assert.equal((await send(receive, sign({ ...claims, event_name: 'workflow_run' }), backup)).status, 401);
  assert.equal((await send(receive, sign({ ...claims, ref: 'refs/heads/feature' }), backup)).status, 401);
  assert.equal(kept.length, 2);
  // A receiver deployed without the store refuses; a failing store is not an acknowledgement.
  const without = cockpitReadingsHandler({ configured: true, audience: AUDIENCE, expected, now: () => now, keys: async () => jwks, store: async () => {} });
  assert.equal((await send(without, sign(claims), backup)).status, 401);
  const broken = cockpitReadingsHandler({
    configured: true, audience: AUDIENCE, expected, now: () => now, keys: async () => jwks, store: async () => {},
    storeBackup: async () => { throw Error('rpc'); },
  });
  assert.equal((await send(broken, sign(claims), backup)).status, 503);

  // Sender: only a step that succeeded proves something.
  const weekly = (id, updated_at, status = 'completed') => ({ id, status, updated_at });
  const steps = (archive, restore) => [{ steps: [
    { name: 'Encrypt before any storage', conclusion: 'success' },
    { name: ARCHIVE_STEP, conclusion: archive },
    { name: RESTORE_STEP, conclusion: restore },
  ] }];
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), steps('success', 'success')), backup);
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), steps('success', 'failure')), { ...backup, restore: false });
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), steps('success', 'skipped')), { ...backup, restore: false });
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), steps('failure', 'skipped')), { ...backup, archive: false, restore: false });
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), steps('skipped', 'success')), { ...backup, archive: false, restore: false }, 'no archive: nothing was restored');
  assert.deepEqual(backupBody(weekly(900, '2026-12-06T02:31:07Z'), []), { ...backup, archive: false, restore: false }, 'no job: nothing proved');
  assert.equal(backupBody(weekly(900, '2026-12-06T02:31:07Z', 'in_progress'), steps('success', 'success')), null);
  assert.equal(backupBody(weekly(900, 'soon'), steps('success', 'success')), null);

  const posted = [];
  const asked = [];
  const runs = [weekly(902, '2026-12-11T02:30:00Z'), weekly(901, '2026-12-06T02:31:07Z'), weekly(800, '2026-08-02T02:30:00Z')];
  const load = async (url, init = {}) => {
    asked.push(url);
    if (url.startsWith('https://runtime.example/')) return { ok: true, status: 200, json: async () => ({ value: 'signed.identity.token' }) };
    if (url === RECEIVER) {
      assert.ok(!init.headers.Authorization.includes('run-token'), 'the token of the run never leaves for the cockpit');
      posted.push(JSON.parse(init.body));
      return { ok: true, status: 200 };
    }
    assert.equal(init.headers.Authorization, 'Bearer run-token');
    if (url.includes('/actions/workflows/' + BACKUP_WORKFLOW + '/runs?')) return { ok: true, status: 200, json: async () => ({ workflow_runs: runs }) };
    const id = Number(/runs\/(\d+)\/jobs/.exec(url)?.[1]);
    return { ok: true, status: 200, json: async () => ({ jobs: steps('success', id === 902 ? 'failure' : 'success') }) };
  };
  const workflowEnv = {
    GITHUB_REPOSITORY: 'Anuponk/project-menlu', GH_TOKEN: 'run-token',
    ACTIONS_ID_TOKEN_REQUEST_URL: 'https://runtime.example/token?v=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runtime',
  };
  const sent = await sendBackups({ env: workflowEnv, now, fetch: load });
  assert.deepEqual(posted.map((b) => [b.run_id, b.archive, b.restore]), [[901, true, true], [902, true, false]], 'oldest first, the too old one left out');
  assert.equal(sent.length, 2);
  for (const body of posted) assert.ok(backupReading(body, now), 'what is sent is what the receiver accepts');
  assert.match(asked.find((url) => url.includes(BACKUP_WORKFLOW)), /branch=main&status=completed&per_page=3$/);
  await assert.rejects(sendBackups({ env: { ...workflowEnv, GH_TOKEN: '' }, now, fetch: load }), /prove its identity/);
  await assert.rejects(
    sendBackups({ env: workflowEnv, now, fetch: async (url, init) => (url.includes('api.github.com') ? { ok: false, status: 500 } : load(url, init)) }),
    /GitHub API 500/,
  );

  // Wiring: the two step names read here are the ones of the backup workflow, which
  // this ticket does not change; the daily job only, never the publication run.
  const backupWorkflow = read('../.github/workflows/' + BACKUP_WORKFLOW);
  for (const name of [ARCHIVE_STEP, RESTORE_STEP]) assert.ok(backupWorkflow.includes('- name: ' + name + '\n'), name);
  assert.ok(backupWorkflow.indexOf(ARCHIVE_STEP) < backupWorkflow.indexOf(RESTORE_STEP));
  assert.match(workflow, /backup-checks:\n    if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'workflow_run'\n/);
  assert.match(workflow, /run: node scripts\/cockpit-readings-send\.mjs --backup\n/);
  assert.ok(receiver.includes("rpc('lumen_cockpit_store_backup_check_v1'"));
  const backupMigration = read('../supabase/migrations/20261229170000_backup_checks_1459.sql').replace(/--.*$/gm, '');
  assert.match(backupMigration, /grant execute on function public\.lumen_cockpit_store_backup_check_v1\(bigint,timestamptz,boolean,boolean\) to service_role;/);
  assert.match(backupMigration, /revoke all on lumen_cockpit\.backup_checks from public,anon,authenticated,service_role;/);
  assert.ok(!/drop\s|truncate|alter\s+table(?!\s+lumen_cockpit\.backup_checks enable row level security)/.test(backupMigration), 'additive');
}

console.log('cockpit-readings-tests passed');
