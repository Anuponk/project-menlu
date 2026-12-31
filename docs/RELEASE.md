# Git, Vercel and release workflow

## Branches

Analytics #708 B1 adds a scoped `admin/.htaccess` rewrite to serve the same
application shell at `/admin/analytics` (with optional trailing slash). Since
#1566 that shell only replaces the address with Cockpit Central (`/admin/`, same
`section`) and the game does not start there; the publisher check is unchanged. The
o2switch publisher stages only that file under `admin`, preserves the root
hosting configuration and compares the route's HTTP response with the stamped
root HTML before success; failure uses the existing whole-release rollback.
Direct-route checks depend on Apache rewrite support and remain an explicit
acceptance item for the eventual authorized deployment. The B1 PR does not
authorize deployment or imply the route is live. Other static hosts need the
same narrow rewrite; no catch-all fallback is supplied by this change.
As observed on 2026-10-03, `main` and `dev` had diverged. Do not assume a dev->main merge means the branches are functionally synchronized. Compare refs/commits before merging.

Prefer batching coherent work instead of pushing every micro-edit, especially when hosting/deployment quotas are constrained.

## Intended workflow

PR #526: on 25 October 2026 the owner explicitly authorized merging the technical
preparation, superseding the earlier draft-only decision. The normal main
publication may therefore expose the pages with their visible candidate status.
This is not legal validation or authorization for SQL migrations, production
purges/erasure, shared Auth changes, children or Google Play. Follow the
[remaining-work checklist](PRIVACY_RELEASE_CHECKLIST.md) for those separate gates.

Daily window (#1498, [contract](DAILY_RELEASE_1498.md)): once the owner has activated it
(`LUMEN_DAILY_RELEASE=1`), a merge no longer publishes; the server publishes the head of `main` at
most once a day from 05:05 Europe/Paris. Until then, the paragraph below applies unchanged.

For o2switch, `Deploy Lumen to o2switch` publishes the exact successful `main`
revision after all three release gates pass, when `O2SWITCH_DEPLOY_ENABLED=true`. The main ledger SQL workflow triggers
publication after successful completion, so the deployment runner usually does
not wait for the slow SQL suite. The verifier still requires both exact-main
gates and the required `quality`, `ledger-sql` and `reconciliation` checks on the
specific reviewed PR workflow attempts. A ready landing-only PR confirms the
existing #744 exemption through its base classifier. A deferred draft provides
no publication evidence.
The verifier uses the stable GitHub repository ID for API lookups and matches it
against the PR base, PR head and workflow runs. A rename keeps the same identity.
GitHub can retain a PR's historical opening-base SHA after main advances. If the
actual squash/merge parent differs, the verifier requires the merged tree to be
identical to the reviewed PR head tree, the actual main parent to descend from
the recorded base, and that parent to already be included in the tested head.
A regular merge still requires the exact PR head as its second parent. Missing
tree data, divergent ancestry, a changed merge resolution or failed/missing PR
jobs refuse publication. This never replaces the exact-main gates or the
required PR workflow/job evidence.
A missing or different ID cannot satisfy a release gate.
The server independently checks the gates and the published HTTP SHA, using
the existing backup/restore and shared publish lock. An authenticated HTTPS
receiver at `/lumen-release/` (HMAC-SHA256, five-minute expiry) avoids incoming
SSH firewall rules and direct public requests to a `.php` path.
The private receiver and GitHub secret require one-time setup documented in
`O2SWITCH_SIMPLE_CRON.md`. A real GitHub deployment verified main SHA
`72f96a360e46e9255fa4a8cc5d039b1408a5a0e8` on 2026-10-23
([run](https://github.com/Anuponk/lumen/actions/runs/39908907546)), but TigerProtect
still intermittently rejects runners (503) and browser assets (429).
A refusal by the hosting filter (exit 75: a TigerProtect 429/503 page, or any
HTTP 403 or 453, which the receiver never sends) is retried from up to two fresh runner
jobs; the workflow fails unless one attempt publishes and verifies the SHA.
See the hosting-filter diagnosis in that runbook; deployment success alone
does not establish browser availability. The ten-minute cron holds the daily window (#1498); it is no longer a fallback.
1. Work on a non-production branch.
2. Run tests + strict grid audit.
3. Push and record GitHub commit SHA.
4. Review the PR and validate locally; feature branches do not deploy to Vercel.
5. Merge the reviewed/tested commit to `main`.
6. Verify the **merge commit's Production deployment**, not merely that some deployment succeeded.
7. Report status as success, failure with reason, or pending.

## Version discipline
There are multiple notions of version: Git commit SHA, branch head, UI/application version string and deployed Vercel commit. Always identify which one is being discussed. The deployed commit SHA is authoritative for answering “what code is in production?”

While Lumen is visible and online, the client checks the public
`/build-info.json` at startup, on foreground return and reconnection, and
every five minutes. A different deployed version or commit triggers one
reload when the player is outside a running or paused attempt, an active
dialog, or an authentication or victory flow. The metadata check also detects
releases that ship the same service worker. Existing documents gain this
behavior after they load a version containing it.

A start served from the pinned release (#1187) runs the previous commit until
this same check sees the new one, then reloads once under the rule above; the
worker drops the pin as soon as it reads a different published commit.
Since #1577, the metadata response itself waits for obsolete-pin invalidation
before the page can reload. Metadata is never cached. A failed metadata request
retains the offline shell. If the host still serves the old shell after a reload,
the same target is retried at most once per five minutes in that tab
(ephemeral session storage, public build label only); a different published
target is not blocked. No player storage, command or Auth data is changed.

## Vercel
The repository is connected to Vercel and deploys **only `main`**, as confirmed by the owner on 2026-10-04. Feature branches and pull requests do not produce Vercel previews; an ignored deployment on those branches is expected. Validate development changes locally and in GitHub CI. Deployment follows merging the reviewed change to `main`, then verify the deployment for that exact merge commit.

A GitHub push being accepted does **not** prove Vercel Production is running that commit.

PWA freshness: a current HTML build label alone does not prove its imported
modules are current. The v9 service-worker/browser cache mismatch is reproduced
by `service-worker-update-browser-tests.mjs`; v10 bypasses HTTP/resource caching
for managed public assets while retaining explicit offline copies. A changed
worker upgrades already controlled clients through the existing reload hook.
Release verification still requires the exact server SHA, applicable browser
upgrade test and affected-device confirmation. Do not clear player storage as
an update procedure. Interrupted network loads are not an atomic module-graph
deployment guarantee; keep diagnostics and pending saves until verified recovery.

## Cloud persistence release blocker (#248)
For every PR, complete the cloud-impact section of the PR template even if not applicable (with reason). For any player-data, authentication or shop change, inspect the persistence matrix in [TESTING.md](TESTING.md#cloud-persistence-regression-matrix) and run all relevant automation plus isolated multi-device/manual verification. Do not deploy purchases before server-ledger, entitlements and recovery are implemented. Branch protection should require cloud regression CI checks before merging; a template/checklist alone does not enforce that requirement.

Repository setting verified on 22 October 2026: `main` requires GitHub Actions
checks `quality`, `cloud-contract`, `reconciliation`, `ledger-sql` and
`docs-consistency`, with an up-to-date base and enforcement for administrators.
Force pushes and deletion are disabled. This is live GitHub configuration,
separate from workflow source; recheck it before relying on merge protection.
Deployment remains a separately authorized action for the P0 persistence lot.

## Release checklist
- expected branch/ref confirmed;
- complete tests pass;
- strict grid audit passes;
- mobile smoke test for board/input changes;
- persistence migration considered;
- docs synchronized;
- GitHub commit SHA captured;
- Vercel deployment for that exact SHA checked;
- production smoke check after main merge.

## GitHub CI orchestration
The `Cloud persistence contract` workflow runs on pull requests and PR description edits to validate the cloud-policy declaration and isolated regression. On `main`, the `Lumen quality gate` runs these same two checks as part of its existing push/manual/scheduled verification, without launching a second cloud workflow. Scheduled quality runs still skip full tests for a SHA previously validated on `main`. o2switch continues to require a successful quality workflow for the exact deployed SHA.

## Cockpit Central (#1213)

`/admin/` serves `src/admin/index.html` through the scoped Apache rewrite. The publisher stages that shell with the existing source archive and compares the HTTP response before accepting the release. Apply the additive cockpit migrations (including `20261206150000_cockpit_capacity_versions_1217.sql` and `20261212130000_cockpit_capacity_sources_1217.sql`, #1217) before publishing the frontend. Assign `premium_grants_write` to the verified operator during commissioning. See [Cockpit Central](COCKPIT_CENTRAL_1213.md).
