// Read-only checks through the same Auth/PostgREST endpoints as the browser.
// Supply existing test sessions securely in the environment; never mint identities
// or print tokens, account identifiers, nicknames, scores or response bodies.
import { pathToFileURL } from 'node:url';
import { LUMEN_SUPABASE_URL, LUMEN_SUPABASE_KEY } from '../src/persistence/config.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { competitionPage } from '../src/ui/competition-ranking.js';
const blocked = (reason) => {
  throw Error(reason);
};
export async function verifyCompetitionAccess({
  betaToken,
  ordinaryToken,
  fetcher = fetch,
  preflight = false,
} = {}) {
  if (!betaToken || !ordinaryToken) blocked('authorized_sessions_missing');
  const request = async (path, token, args) => {
    let response, data;
    try {
      response = await fetcher(LUMEN_SUPABASE_URL + path, {
        method: args === undefined ? 'GET' : 'POST',
        headers: {
          apikey: LUMEN_SUPABASE_KEY,
          Authorization: 'Bearer ' + (token ?? LUMEN_SUPABASE_KEY),
          'Content-Type': 'application/json',
        },
        ...(args === undefined ? {} : { body: JSON.stringify(args) }),
        signal: AbortSignal.timeout(15000),
      });
      data = await response.json();
    } catch {
      blocked('transport_unavailable');
    }
    return { status: response.status, ok: response.ok, data };
  };
  const rpc = (name, args, token) => request('/rest/v1/rpc/' + name, token, args);
  const beta = await request('/auth/v1/user', betaToken),
    ordinary = await request('/auth/v1/user', ordinaryToken);
  if (
    !beta.ok ||
    !ordinary.ok ||
    typeof beta.data.id !== 'string' ||
    typeof ordinary.data.id !== 'string' ||
    beta.data.id === ordinary.data.id ||
    beta.data.is_anonymous !== false ||
    ordinary.data.is_anonymous !== false
  )
    blocked('distinct_existing_user_sessions_required');
  const eligible = await rpc('lumen_ux_v2_access', {}, betaToken),
    ineligible = await rpc('lumen_ux_v2_access', {}, ordinaryToken),
    anonymous = await rpc('lumen_ux_v2_access', {}, null);
  if (
    !eligible.ok ||
    eligible.data !== true ||
    !ineligible.ok ||
    ineligible.data !== false ||
    ![401, 403].includes(anonymous.status)
  )
    blocked('existing_beta_authority_not_verified');
  const report = {
    phase: preflight ? 'preflight' : 'postgrest',
    existingBetaAuthority: true,
    ordinaryAuthorityDenied: true,
    anonymousAuthorityDenied: true,
    playerDataRedacted: true,
  };
  if (preflight) return report;
  const quest = canonicalQuestList()[0],
    argsFor = (kind) => ({
      p_kind: kind,
      p_id: kind === 'quest' ? quest.id : kind === 'adventure' ? quest.packId : null,
      p_grid_revision: kind === 'quest' ? (quest.gridRevision ?? 0) : 0,
      p_offset: 0,
      p_limit: 13,
      p_scope: 'general',
    });
  for (const kind of ['adventure', 'quest', 'daily', 'week']) {
    const ordinaryResponse = await rpc('lumen_competition_ranking', argsFor(kind), ordinaryToken),
      anonResponse = await rpc('lumen_competition_ranking', argsFor(kind), null);
    if (
      ordinaryResponse.status !== 403 ||
      ordinaryResponse.data?.code !== '42501' ||
      ordinaryResponse.data?.message !== 'ux_v2_access_required'
    )
      blocked('ordinary_rpc_boundary_failed');
    if (![401, 403].includes(anonResponse.status) || anonResponse.data?.code !== '42501')
      blocked('anonymous_rpc_boundary_failed');
  }
  for (const kind of ['adventure', 'quest']) {
    const args = argsFor(kind),
      first = await rpc('lumen_competition_ranking', args, betaToken);
    if (!first.ok) blocked('beta_rpc_access_failed');
    const check = (data, offset, limit) => {
      try {
        competitionPage(data, offset, limit);
      } catch {
        blocked('paged_contract_failed');
      }
      if (
        [...data.top, ...data.rows, ...(data.personal ? [data.personal] : [])].some(
          (row) =>
            row.virtual !== false ||
            ['user_id', 'email', 'key'].some((key) => Object.hasOwn(row, key)),
        )
      )
        blocked('public_projection_failed');
    };
    check(first.data, 0, 13);
    if (first.data.more) {
      const next = await rpc(
        'lumen_competition_ranking',
        { ...args, p_offset: 13, p_limit: 10 },
        betaToken,
      );
      if (!next.ok) blocked('next_page_unavailable');
      check(next.data, 13, 10);
      const offset = Math.max(0, first.data.participants - 10),
        last = await rpc(
          'lumen_competition_ranking',
          { ...args, p_offset: offset, p_limit: 10 },
          betaToken,
        );
      if (!last.ok || last.data.more) blocked('last_page_unavailable');
      check(last.data, offset, 10);
    }
  }
  return {
    ...report,
    betaQuestAndAdventureAccess: true,
    allKindsOrdinaryDenied: true,
    allKindsAnonymousDenied: true,
    pagedProjectionVerified: true,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--preflight')) {
    console.log(JSON.stringify({ status: 'blocked', reason: 'invalid_arguments' }));
    process.exitCode = 2;
  } else
    try {
      console.log(
        JSON.stringify({
          status: 'passed',
          ...(await verifyCompetitionAccess({
            betaToken: process.env.LUMEN_BETA_TEST_ACCESS_TOKEN,
            ordinaryToken: process.env.LUMEN_ORDINARY_TEST_ACCESS_TOKEN,
            preflight: args.includes('--preflight'),
          })),
        }),
      );
    } catch (error) {
      const safe = new Set([
        'authorized_sessions_missing',
        'transport_unavailable',
        'distinct_existing_user_sessions_required',
        'existing_beta_authority_not_verified',
        'ordinary_rpc_boundary_failed',
        'anonymous_rpc_boundary_failed',
        'beta_rpc_access_failed',
        'paged_contract_failed',
        'public_projection_failed',
        'next_page_unavailable',
        'last_page_unavailable',
      ]);
      console.log(
        JSON.stringify({
          status: 'blocked',
          reason: safe.has(error.message) ? error.message : 'verification_failed',
        }),
      );
      process.exitCode = 2;
    }
}
