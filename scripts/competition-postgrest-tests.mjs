import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyCompetitionAccess } from './competition-postgrest-smoke.mjs';
function transport({ admitOrdinary = false, sameIdentity = false } = {}) {
  const calls = [],
    tokens = { beta: 'fixture-beta-secret', ordinary: 'fixture-ordinary-secret' };
  const fetcher = async (url, options) => {
    const token = options.headers.Authorization.slice(7),
      beta = token === tokens.beta,
      ordinary = token === tokens.ordinary;
    const args = options.body ? JSON.parse(options.body) : null;
    calls.push({ path: new URL(url).pathname, args });
    const reply = (status, data) => ({ status, ok: status < 300, json: async () => data });
    if (url.endsWith('/auth/v1/user'))
      return reply(200, {
        id: beta || sameIdentity ? 'synthetic-beta' : 'synthetic-ordinary',
        is_anonymous: false,
        email: 'private@example.invalid',
      });
    if (url.endsWith('/lumen_ux_v2_access'))
      return beta ? reply(200, true) : ordinary ? reply(200, false) : reply(401, { code: '42501' });
    if (!beta)
      return ordinary && admitOrdinary
        ? reply(200, { private: 'never print' })
        : reply(ordinary ? 403 : 401, {
            code: '42501',
            message: ordinary ? 'ux_v2_access_required' : 'permission denied',
          });
    const all = Array.from({ length: 27 }, (_, i) => ({
      position: i + 1,
      place: i + 1,
      nickname: 'private fixture ' + i,
      score: 100 + i,
      virtual: false,
    }));
    return reply(200, {
      scoringVersion: 2,
      participants: all.length,
      top: all.slice(0, 3),
      rows: all.slice(args.p_offset, args.p_offset + args.p_limit),
      more: args.p_offset + args.p_limit < all.length,
    });
  };
  return { calls, fetcher, betaToken: tokens.beta, ordinaryToken: tokens.ordinary };
}
test('missing existing identities blocks before any network request', async () => {
  let requests = 0;
  await assert.rejects(
    verifyCompetitionAccess({
      fetcher: async () => {
        requests++;
      },
    }),
    /authorized_sessions_missing/,
  );
  assert.equal(requests, 0);
});
test('HTTP verifier (fixture): session authority is checked before reading rankings', async () => {
  const t = transport(),
    report = await verifyCompetitionAccess({ ...t, preflight: true });
  assert.equal(report.existingBetaAuthority, true);
  assert(!t.calls.some((c) => c.path.endsWith('/lumen_competition_ranking')));
  await assert.rejects(
    verifyCompetitionAccess({ ...transport({ sameIdentity: true }), preflight: true }),
    /distinct_existing_user_sessions_required/,
  );
});
test('HTTP verifier (fixture): denied kinds, exact revision, multiple pages and redacted output', async () => {
  const t = transport(),
    report = await verifyCompetitionAccess(t);
  assert.equal(report.pagedProjectionVerified, true);
  const text = JSON.stringify(report);
  for (const secret of [
    'fixture-beta-secret',
    'fixture-ordinary-secret',
    'private',
    'synthetic-beta',
    'private@example.invalid',
  ])
    assert(!text.includes(secret));
  const calls = t.calls.filter((c) => c.path.endsWith('/lumen_competition_ranking'));
  assert.deepEqual([...new Set(calls.map((c) => c.args.p_kind))].sort(), [
    'adventure',
    'daily',
    'quest',
    'week',
  ]);
  assert(calls.some((c) => c.args.p_offset > 13));
});
test('an ordinary account admitted by the new RPC is a failure, even if the old authority says false', async () => {
  await assert.rejects(
    verifyCompetitionAccess(transport({ admitOrdinary: true })),
    /ordinary_rpc_boundary_failed/,
  );
});
