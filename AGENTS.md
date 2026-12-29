# LUMEN — agents (Claude and Codex)

Single entry point for Codex and Claude (`CLAUDE.md` imports this file). It holds the rules that apply to every task; the domain files below hold the rest, moved there word for word (#1450). Nothing here is optional.

## Start every task

1. **Fresh clone** of `https://github.com/Anuponk/project-menlu` into a new empty directory, never the user's checkout; branch from the fresh `main` and record its SHA. If cloning fails, stop and report. Details: [delivery](docs/agents/delivery.md#fresh-clone-before-any-work--mandatory).
2. **Context**: `npm run -s agent:relay -- read <issue>` when resuming, then `npm run -s agent:context -- <issue>`. The sheet separates proofs from hypotheses; confirm hypotheses with `grep -n` before relying on them.
3. **Classify** light, standard or critical (the sheet proposes one; when unsure, the higher class). The class sets model, effort and reading scope: [ROUTING](docs/agents/ROUTING.md). Classification never removes a mandatory test or contract.
4. **Load the domain files** the task touches (table below), and the relevant rows of [feature-map](docs/architecture/feature-map.md), [dependency-map](docs/architecture/dependency-map.md) and [test-map](docs/architecture/test-map.md), not the whole maps.
5. **Read little**: `grep -n` then about ±25 lines; never a file over 300 lines in full; `src/ui/game-screen.js` is grep-only; widen a search once instead of repeating variants; no sub-agent for a task that fits in a few tool calls ([#1394](docs/AGENT_TOKENS_1394.md)).
6. **Iterate** with the suites listed by `npm run -s agent:suites` (after an edit, the ones tied to the changed lines, [#1523](docs/AGENT_TOKENS_1394.md)), then `npm run -s agent:test` (compact summary of the affected suites, raw exit code). Summarise CI failures with `npm run -s agent:test -- --ci <pr>`. Before a pause, leave `npm run -s agent:relay -- write <issue> --notes notes.md --post`.

| The task touches | Load |
|---|---|
| screen, text, translation, gesture, game rule, content, catalogue | [ui](docs/agents/ui.md) |
| auth, save, sync, progression, Supabase calls | [cloud](docs/agents/cloud.md) |
| migration, SQL function, RLS, scheduled job, production read | [database](docs/agents/database.md) + [cloud](docs/agents/cloud.md) |
| shop, Premium, Stripe, Google Play, currency, entitlements | [commerce](docs/agents/commerce.md) + [cloud](docs/agents/cloud.md) |
| a bug or an incident, before fixing | [diagnosis](docs/agents/diagnosis.md) |
| any PR, CI, ticket status | [delivery](docs/agents/delivery.md) |
| several of these, or unsure | every file that might apply; unsure about data → [cloud](docs/agents/cloud.md) |

## Always

- **Cloud persistence — blocking invariant:** before auth, persistence, progression or commerce edits, read the [cloud contract](docs/DATA_AND_ARCHITECTURE.md#cloud-persistence-contract) and the [cloud regression matrix](docs/TESTING.md#cloud-persistence-regression-matrix). Never overwrite newer cloud progress with stale local state. Offline data remains pending until acknowledged; server transactions and entitlements remain authoritative.
- Preserve player data, stable IDs, rewards and active attempts. Catalogue metadata owns counts, order, boundaries and completion; never hardcode gameplay totals.
- **Astronomical source of truth — mandatory for all new content:** Never invent or hand-draw star coordinates. Generated content must meet the [GRID_CATALOG](docs/GRID_CATALOG.md) and [astronomical generation](docs/GENERIC_ASTRONOMY_RENDERER.md) contracts.
- Bug fix: a business-behaviour regression test that fails first, then the fix, then the pass. Never weaken a test or a gate to get a pass. After two similar failed attempts, stop and reassess.
- The pull-request CI is the full gate and must be green on the exact SHA before merge. Fill the PR template's cloud-impact section, including **Onboarding impact**, and update the owning documentation in the same PR.
- Web publication: a merge to `main` publishes the site at once, unless the owner has activated the daily window (`LUMEN_DAILY_RELEASE=1`, [#1498](docs/DAILY_RELEASE_1498.md)): then it goes online at the next 05:05 window. Approving the merge approves that publication, nothing else. Publishing outside the window (`Deploy Lumen to o2switch`, reason required) needs the owner's explicit approval each time.
- Production: applying a migration, writing to the production database or deploying needs the owner's explicit approval each time. Logs only through `node scripts/log-query-guard.mjs` (bounded window, aggregate first). Lumen is Free-first on Supabase: minimise calls, egress, storage and logs.
- No secret, credential, player save or personal data in any output, issue, PR, relay note or summary.
- Issues: To do → In progress → To be tested → Done, On hold with a reason. **Never close an issue on merge**; report development, CI, merge, deployment SHA and functional testing as separate facts.
- CI is the scarce resource (#1039): test locally before the first push, push a branch as few times as possible, keep one open PR at a time ([delivery](docs/agents/delivery.md#validate-and-deliver)).
- Group compatible, related tickets into as few PRs as practical, tested locally as a batch, each ticket with its own acceptance checklist; split only for dependencies, risk or independent rollback ([delivery](docs/agents/delivery.md#execution-efficiency-and-bounded-scope)).
- A request to implement or fix authorises the PR and its merge once every required check passes, unless the user asks for review first, a draft or no merge.
- Remove the temporary clone after the merge or hand-off, once nothing unpushed remains.
