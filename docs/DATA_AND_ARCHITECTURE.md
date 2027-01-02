# Data and architecture

Analytics #708 correction (`d4d914b` baseline): the existing admin cockpit now
also reads receipt-derived service activity, without optional collection.
Private readers, access guards, UTC receipt semantics, qualified identity and
duration rules, freshness, rollback and limits are specified in
[PRODUCT_ANALYTICS](PRODUCT_ANALYTICS.md#reliable-service-activity-and-missing-coverage--708-correction).
The repeatable migration adds functions and receipt-time indexes only; no player
row, save, reward, receipt, entitlement, wallet or consent preference is changed.
Cloud merge/restore and the existing regression matrix need no rule changes.

Analytics #708 Lot C: `lumen_admin_engagement(p_days)`
(`20261121160000_admin_engagement_708.sql`) is a read-only, `analytics_cockpit`-only
aggregate reader. It reads `analytics_events`, the #18/#35 challenge tables and the
#882 `daily_runs`, and returns counts only (no identifier, nickname or URL). It
writes nothing and needs no cloud merge, restore or consent change. Contract:
[PRODUCT_ANALYTICS](PRODUCT_ANALYTICS.md#mesure-dacquisition-708).
Lot D adds `lumen_admin_version_health(p_days)` (`20261121170000_admin_version_health_708.sql`),
the same kind of read-only admin aggregate over `lumen_sync_health` and `outbox_health`, per app version.
#962: the client sends `outbox_health` the build as `X.Y.Z+N sha` (`outboxHealthVersion`), the only
format `record_outbox_health` accepts; the visible label "Version … · sha" was stored as `unknown`.
#962 storage health (`20261123020000_outbox_storage_health_962.sql`): each outbox observation also
carries the local storage size rounded up to 256 KB, its share of the ~10 MB origin limit
rounded to 5 %, and `quota`/`storage` for the last local write failure (runtime error name or
`local_preservation_failed`). A 14-argument overload keeps the 11-argument call for older
clients; `outbox_health_summary` adds `storage_pressure_players` (≥ 80 %, ≥ 6 MB or an error
within 7 days) and storage fields on alerts. No key, content, message or stack; same
legitimate-interest tier, retention and erasure as `outbox_health` (privacy policy updated).

#1392 storage detail (`20261222130000_storage_detail_1392.sql`): the observation also carries
`p_storage_detail`, stored in `outbox_health.storage_detail`: `c` gives the size of each local
category (progress, backups, pending, logs, auth, settings, other) in KB rounded up to 64, and `f`
gives `[count, KB]` for each recovery-copy family of the fixed `BACKUP_FAMILIES` list, plus
`Checkpoint` and `Other`. `lumen_commands.valid_storage_detail` (also a CHECK) refuses any other key,
a family name containing a digit (so no identifier passes), more than 24 families or more than 2 KB.
The new overload requires the detail and gives the native version a default. The 14- and
15-argument overloads stay for installed clients and keep the last detail. A server without the
overload answers `PGRST202` and the client retries without the detail. `lumen_admin_player_health`
returns `storage_kb` and `storage_detail` for each device, and the cockpit's storage reason names the
two largest categories (« Stockage local presque plein (85 %) · copies de sauvegarde 7,1 Mo,
progression 1 Mo »). Same tier, retention and erasure as `outbox_health`; no key, value or owner.

## Current architecture

Lumen is a static PWA using native ES modules, with no application build step.
`index.html` owns markup; `src/main.js` starts `ui/game-screen.js`. The controller
composes one live board, attempt and progression model; injected getters observe
current state rather than copied snapshots. Browser dependencies are pinned
under `src/vendor/`. Development-only npm tools never enter the browser graph.

| Responsibility | Current owner / first route |
|---|---|
| Rules, proofs, active attempt | `src/game/engine.js`, `attempt-engine.js` |
| Catalogue, stable quest identity, access and rewards | `src/campaign/`; [feature map](architecture/feature-map.md) |
| Local staging, ownership, receipts and cloud restoration | `src/persistence/`; [blocking contract](#cloud-persistence-contract) |
| Board, sky, onboarding and result composition | `src/ui/game-screen.js` and injected UI modules |
| Worker updates and public asset-cache refresh | `src/ui/app-updates.js`; no access to player storage |
| Offline public shell and asset graph | `sw.js`; [release verification](RELEASE.md) |
| Telemetry and test entry points | `src/analytics/`, `src/testing/` |

Use the [feature map](architecture/feature-map.md) to locate a symptom, relevant
[dependency rows](architecture/dependency-map.md) to follow its producer/consumer,
then the [test map](architecture/test-map.md). Current executable validation is
documented in [TESTING](TESTING.md#current-validation-entry-points). Counts come
from current suite reports, not old snapshots. Fixtures/CI do not establish live
Auth, email delivery or physical-device acceptance.

Stages #21–#26 and #38 results below are historical October 2026 records. Their
counts and then-unchanged behavior apply to those snapshots; current owning
contracts/modules take precedence. Prepared migrations and activation are separate facts.

## Onboarding grid revision 1 (#650, #692)

Legacy quests 3–6 are played through `levelIndex`; `choose()` reads their revised
board from the canonical quest when it carries a grid revision. Revision 1 is the
soft revision: no `gv` operation marker, no stored `gridRevision`, and every
server guard (`grid_revision>1`) ignores it, so legacy victories, acquisitions and
saves keep their revision-0 identity. Active local attempts on the former board are
archived by the existing grid-revision restore check. Ranking runs and boards use
revision 1; a pending ranking run captured on a replaced board is moved to
`lumenRankingObsoleteV1:` instead of blocking later entries. The data-only migration
`20261114090000_onboarding_grid_revision_650.sql` sets `quest_rules.grid_revision=1`
for these four quests and must be applied right after the matching client deploys.

#692 replaces the quest 4–6 boards again **under the same revision 1** (owner
decision: only owner test runs existed; their revision-1 ranking scores are removed
by an operator script, never by a migration) and moves quest 7
(`planned-real-01-q07`, a non-legacy canonical quest) to soft revision 1. Quest 7
is played from `canonicalActiveQuest`; its new challenge links carry
`grid_revision: 1`, while older links without a revision keep the original board.
`20261114180000_quest7_grid_revision_692.sql` only moves quest 7 to revision 1,
again right after the matching client deploys.

## Mixed grid revision 2

The source-owned revision-2 manifest changes 200 boards in Adventures 5–9 and
preserves 280 targeted boards plus all Adventures 1–4. `quest_rules.grid_revision`
is private reference metadata, independent of reward JSON and player reset epochs.
The prepared migration seeds only the previous revision-1 registry; it neither
activates revision 2 nor changes any player's snapshot. `mixed-grid-revision-fixtures`
generates the explicit reviewed activation input from both immutable manifests.
Activate reference metadata only with the matching client available.

Revision-2 attempts carry `gv2.` in the existing operation identity, after an
optional `qr<reset epoch>.` prefix. The server validates the active version under
the snapshot lock before looking up a receipt. It stores `gridRevision` in new
records, refuses old badge-only writers and skips old acquisition recovery for
changed boards. Unchanged revision-0/1 commands retain their existing protocol.
Snapshot guards require the matching private authority and current grid marker.

The private three-argument `reset_replaced_quests` overload accepts only a scope
whose active reference version matches the requested epoch. It archives both the
current entry and prior reset histories, preserves spendable balances/receipts
and acquired access, and skips a repeated epoch instead of erasing new replays.
Only changed boards belong in a reset scope. `quest-reset-scope --revision 2`
derives it from hashes; `--revision 1` remains available for historical audit.
Grid and player epochs are both checked when archiving obsolete local intents,
including an older client that understands reset epochs but still plays a v1 board.
All original local bytes remain archived before replacement or retirement.
An unacknowledged historical intention outside an explicitly reset account remains
pending byte-for-byte. Its review hold blocks that board version, allowing a new
version's independent win to recover. Same-board, Auth, Legacy and Wallet holds
retain their existing ordering; a grid label can never split monetary commands.

Historical social links resolve their exact revision-0/1 geometry; current
creation requires the active registry version. Stored-link start/finish checks
remain tied to that link's revision, not the latest campaign board. Personal
campaign resets never reset a social attempt. Account export/erasure includes
all reset histories through the existing user-owned authority inventory.

## Explicit player quest reset

An operator may revoke progression on explicitly selected replacement grids.
`quest_run_authority.reset_info` privately archives each original entry and owns
the reset epoch, timestamp and cleared projection. No public reset RPC exists.
`reset_replaced_quests` locks the player snapshot, validates the supplied stable
IDs, preserves started Adventure access and advances the command cursor. It is
idempotent: running the same reset again cannot erase later replays. Purchases,
balances, cumulative XP, daily history and economic reward receipts remain intact.

Only a verified server profile may supersede a lower local quest reset epoch.
Hydration archives the exact local profile, retires obsolete same-owner canonical
intents into verified local/IndexedDB archives, then reloads. The reset cache
installer uses the existing durable recovery snapshot fallback when Web Storage
cannot fit its original copy. It awaits archival and rechecks account, session
and exact current bytes before installation. If the larger updated cache also
hits quota, one bounded archival of eligible older backups may free space;
failed/unverified archives never authorize replacement. Archive, quota or
session failures hold recovery. Active attempts also carry the epoch and archive
obsolete boards before replacement. New operation IDs start with `qr<epoch>.`;
the server rejects earlier identities and facts predating the reset, including
old receipt retries and the badge-only API. Full-profile writers cannot change
the protected projection; positive-acquisition recovery skips reset quests.

The schema migration changes no player data. Generate the explicit reset scope
with `node scripts/quest-reset-scope.mjs`, review it against the replacement
manifest, and invoke the private operator function only for separately authorized
accounts after the compatible client is available. Account IDs and original
player data must never enter public source, issues, PRs or validation logs.
Rollback must retain the epoch/guards; reinstalling an old save would undo the
requested reset. Existing privacy export/erasure includes this already inventoried
user-owned authority table and its private originals.

## Cockpit Central player window (#1213)

`20261204210000_cockpit_players_window_1213.sql` replaces `lumen_cockpit.players` and its `public.lumen_admin_cockpit_players` wrapper with a signature that adds `p_active` and `p_live`, both `false` by default. It is read-only and still requires `analytics_cockpit`.

- **`p_live`:** the window ends now and covers as many 24-hour days as the closed period asked. Without it, the window keeps whole Europe/Paris days.
- **`p_active`:** the list keeps accounts that began a campaign attempt or started a daily challenge in the window.
- **`real_player`:** an account that holds an internal capability stays hidden from the player list unless it also holds this capability in `lumen.internal_capabilities`. The capability grants nothing else. Since `20270102130000_cockpit_real_players_1600.sql` (applied on 02/01/2027), every cockpit reading uses the same rule through `lumen_commands.internal_accounts()`; the migration marks nobody.
- **CI check:** `scripts/fixtures/cockpit-players-window.sql` is replayed by the canonical-ledger Joueurs 360° step (#1209).

`20261206180000_cockpit_players_360_1209.sql` (#1209) replaces only `lumen_cockpit.players`, same signature. Each listed row adds `days` (J−6…J0 minutes), `daily`, `commerce` and `android`; the detail adds quests, screens and quota attempts; the answer adds `sources` (first Paris day of each journal, so absence of measure stays null). Read-only, no table or collection; rollback = reapply `20261204210000`. Fixture: `scripts/fixtures/cockpit-players-360.sql`, replayed by the canonical-ledger job after the #1213 chain and `cockpit-players-window.sql`. Contract: [ANALYTICS_1209](ANALYTICS_1209.md).

`20261221120000_cockpit_players_guests_1378.sql` (#1378) replaces `lumen_cockpit.players` again, with the same signature.
- **Merged guests:** an account's row and detail also read the journals of every guest merged into it (`lumen_commands.guest_merges.account`): attempts and receipts, daily runs, shop events, screens, quota and progress. « Actifs sur la période » credits the account. A merge moves the guest's progress but not its attempts, so before this change an account created from a guest showed no activity.
- **Temporary accounts:** unmerged anonymous Auth users with a Lumen footprint (a profile or an attempt) get a row with `temporary: true`, no e-mail and `premium.active = false`. They are never in `lumen.users`. The Auth project is shared, hence the footprint condition.
- **`p_plan` values:** two new ones, `everyone` (the Joueurs directory: accounts and temporary accounts) and `temporary` (temporary accounts only). `all`, `free`, `premium` and `grant` still return registered accounts only (Premium view). A detail read (`p_target`) opens a temporary account whatever the plan.
- Read only: no table, column or collection. Rollback = reapply `20261206180000`.
- Fixture: `scripts/fixtures/cockpit-players-guests-1378.sql`, replayed after the #1252 explorer step so that the explorer counts stay unchanged.

## Cockpit capacity readings and release proofs (#1217)

`20261206150000_cockpit_capacity_versions_1217.sql` is additive and administration-only. It requires the #1213 migration.

- **`lumen_cockpit.capacity`:** accepts `actions` (GitHub Actions minutes, scope `account`, unit `minutes`), an explicit `unavailable` source without values, an optional cycle `cost` with `currency` (`EUR`/`USD`, cycle dates required) and a short `note`.
- **`lumen_cockpit.capacity_history`:** the twelve latest readings per quota, for the trend only. No identity.
- **`lumen_cockpit.release_proofs`:** operator readings of the GitHub build on `main` (full 40-character SHA, run id, conclusion) and of each Google Play track (version, versionCode, state). No identity.
- **RPCs:** `lumen_admin_cockpit_store_capacity_reading`, `lumen_admin_cockpit_releases` (proofs plus a bounded aggregate of #1192 `native_days`, external accounts, seven days, 20 versions at most) and `lumen_admin_cockpit_store_release`. All require `analytics_cockpit`. The #1213 `store_capacity` signature delegates to the new writer.
- **Privacy:** both new tables are declared `retain-rule` in `lumen_privacy.policy()`.
- **CI check:** the canonical-ledger job replays the migration twice and runs `scripts/fixtures/cockpit-capacity-versions.sql`.

`20261212130000_cockpit_capacity_sources_1217.sql` (#1217, sourced readings) is additive, administration-only and requires the migration above.

- **Origin and source:** `capacity` and `capacity_history` gain `origin` (`manual` or `automatic`) and `source` (120 characters at most). `lumen_cockpit.write_capacity` is the single writer; it is closed to every client role.
- **Automatic database reading:** `lumen_cockpit.collect_database_capacity()` stores the sum of `pg_database_size` over the cluster, in MB, against the Free ceiling of 500 MB per project documented by Supabase. Scope `project`, shared by Lumen and SoldeZen. It runs from pg_cron (`lumen-cockpit-capacity-database`, every six hours) and on demand through `lumen_admin_cockpit_refresh_capacity`. A failed read is stored as an unavailable source, never as zero. No secret, no provider API, no outbound call.
- **Manual readings:** `lumen_admin_cockpit_store_capacity_v2` adds `p_source`. The two earlier entry points keep their signatures and delegate to it with no source.
- **GitHub Actions:** `actions` stays the minutes billed against the account quota. `actions_jobs` is the job duration of the repository (scope `repository`): a window, no ceiling, no cost, hence no ratio and no threshold.
- **Trend:** `capacity_read` returns the scope and the cycle of the previous reading; the view only compares two readings of the same unit, scope and cycle.
- **Rollback:** `select cron.unschedule('lumen-cockpit-capacity-database');`. Readings and columns can stay.
- **CI check:** the canonical-ledger job replays the chain in its own database, the migration twice, then `scripts/fixtures/cockpit-capacity-sources-1217.sql`.

`20261212160000_cockpit_capacity_sources_2_1217.sql` (#1217, two more automatic readings) is functions only — no table, no column — administration-only and requires the migration above.

- **Automatic storage reading:** `lumen_cockpit.collect_storage_capacity()` stores the sum of the object sizes of `storage.objects`, in MB, the SQL figure Supabase documents for that quota. Scope `project`; the Free ceiling of 1 GB is counted for the organization, which the note of the reading says. A manual reading less than 24 hours old (the whole organization, more complete) is not replaced. A failed read is an unavailable source, never a zero.
- **One job:** `lumen_cockpit.collect_automatic_capacity()` runs both collectors; the pg_cron job `lumen-cockpit-capacity-database` and the cockpit button call it.
- **Workflow reading:** `public.lumen_cockpit_store_actions_jobs_v1(date,numeric,integer,integer)`, service role only, stores the job duration of one closed UTC day (yesterday at the latest, a week at most) as the `actions_jobs` line: origin `automatic`, scope `repository`, no ceiling. Its only caller is the Edge function `lumen-cockpit-readings`, which verifies the GitHub OIDC identity of the workflow `cockpit-readings.yml` (signature against GitHub's public keys, numeric repository and owner ids, `main`, that workflow file, a GitHub-hosted runner). No secret is shared with GitHub; no player data is read or written.
- **Build proof of main (#1217):** `public.lumen_cockpit_store_main_build_v1(text,bigint,text,integer,integer)`, service role only, stores the result of the checks GitHub ran on one commit of main (full SHA, gating run, status, checks run and failed) as the `github_build` release proof. Reached only through the Edge function `lumen-cockpit-readings`, with the same proven workflow identity (`schedule`, `workflow_dispatch`, or the `workflow_run` that follows a publication). Functions only, no table change (`20261219100000_cockpit_release_proof_automatic_1217.sql`): an automatic proof is recognised by the reserved start of its remark, which the operator's entry refuses; `lumen_cockpit.releases_read` returns the `origin` of every proof. An automatic reading never replaces a more recent automatic one (greater run id).
- **Backup checks (#1459, `20261229170000_backup_checks_1459.sql`, applied on 30/12/2026):** `public.lumen_cockpit_store_backup_check_v1(bigint,timestamptz,boolean,boolean)`, service role only, stores one finished run of the weekly backup workflow in `lumen_cockpit.backup_checks` (run id, end date, archive recorded, restore verified; RLS on, no grant, no player data, rows older than 120 days removed). Reached only through `lumen-cockpit-readings` with the daily workflow identity (`schedule` or `workflow_dispatch`, never the run that follows a publication). `public.lumen_admin_backup_checks()` (cockpit capability) returns the last archive date, the last verified restore date and the last run; `runs` = 0 means no reading, not no backup.
- **Rollback:** `select cron.schedule('lumen-cockpit-capacity-database','7 */6 * * *','select lumen_cockpit.collect_database_capacity();');` and disable the workflow. Readings can stay.
- **CI check:** the canonical-ledger job replays the chain in its own database, the migration twice, then `scripts/fixtures/cockpit-capacity-sources-2-1217.sql`.

`20261206190000_cockpit_explorer_1216.sql` (#1216) replaces only `lumen_cockpit.explore`, same signature. Campaign metrics accept the axes `plan` (right held when the attempt began, `premium_since`), `platform` and `version` (`native_days` of the attempt day; absence is `unknown`). The answer adds `coverage`, the known-dimension share of the current period (distinct accounts for unique players; null for date, heat and player axes). Read-only; rollback = reapply the function from `20261204200000`. Fixture: `scripts/fixtures/cockpit-explorer-1216.sql`, replayed by the canonical-ledger job in the #1209 database.

`20261206210000_cockpit_explorer_suite_1252.sql` (#1252) is administration-only and requires the #1213 and #1216 migrations.

- **`lumen_cockpit.explore`:** gains `p_filters` (an object of up to three dimension = value pairs, AND, never date, player, the axis or the series) and `p_series` (a second dimension, top eight series by current period). The public entry keeps its named parameters, so #1216 calls stay valid. The answer adds `filters`, `series` (key and independent total) and `seriesCount`. New indicators read existing journals only, internal accounts excluded: `screens` and `screen_visitors` (`screen_views`, #1078), `reminders` and `reminded` (`push_daily_dispatches`, `daily_runs`, #1036). `lumen_cockpit.explorer_axes` holds the compatibility matrix.
- **`lumen_cockpit.favorites`:** one row per saved analysis, owner administrator, name and validated configuration (`lumen_cockpit.favorite_config` refuses any other key and account-shaped values), twelve per owner, unique per configuration. RLS on, no client grant. Read and written only through `lumen_admin_cockpit_favorites`.
- **Privacy:** `favorites` is declared `delete` on `owner_id` in `lumen_privacy.policy()` and cascades from `auth.users`.
- **Rollback:** reapply `lumen_cockpit.explore` from `20261206190000`, the public entry from `20261204200000`, then drop the favourites table and functions.
- **CI check:** the canonical-ledger job replays the migration twice and runs `scripts/fixtures/cockpit-explorer-1252.sql` in the #1209 database.

## Admin cockpit indexes (#962)

On 22 November 2026, `lumen_admin_cockpit`, `lumen_admin_quest_metrics` and `lumen_admin_recent_players` took 9.7 s, 7.9 s and 7.3 s when measured one at a time in production. Together they exceeded the 8 s `authenticated` statement timeout, which returned HTTP 500 and SQLSTATE 57014.

- **Cause:** all three read `lumen_commands.cockpit_events`. Because of its `SET search_path`, that function cannot be inlined, so it runs a generic plan. The plan scans the 163,742 analytics events sequentially and decodes `properties` on each one, only to keep 5,287 human, non-QA rows. It also reads every account-linked row in full to find anonymous owners.
- **Fix:** `20261123010000_admin_cockpit_indexes_962.sql` adds two indexes that match those exact predicates: `analytics_events_human_occurred_idx`, partial on human, non-QA events, and `analytics_events_user_anonymous_idx`, covering owners. It also makes the `owners` CTE of `cockpit_events` `MATERIALIZED`. Results, permissions and timeouts are unchanged.
- **Production lesson:** the indexes alone made the RPCs slower (9.0 to 9.5 s). The planner underestimates the human rows and re-aggregated the inlined `owners` once per event (5,287 loops, 3.7 M heap fetches). Computed once, the full history needs 26,809 buffers instead of 2.2 M.
- **CI check:** `scripts/fixtures/admin-cockpit-indexes-962.sql` checks the predicates, that the planner can use both indexes, and that `cockpit_events` returns the same attribution.

## Prepared technical retention (#316)

`20261022192259_lumen_technical_retention.sql` adds operator-only bounded
retention of an explicit non-gameplay event allowlist (90 days), feedback closed
for 180 days without a hold, and subscriptions disabled for 90 days. Server
transition timestamps reject backdating; unknown historical transitions start
at migration. New metadata lives on existing rows, is covered by rights export
and erasure, and never enters game snapshots or reward restoration. Preserve
functional historical analytics, accounts, receipts, recovery and unresolved
incidents. No production migration, cron or cleanup is enabled. Procedure and
rollback limits: [runbook](TECHNICAL_RETENTION_RUNBOOK.md).

## Beta reports v2 — #960

`20261122240000_beta_feedback_v2_960.sql` is additive. It only touches `lumen.feedback` (no gameplay table), and v1 (`lumen_send_feedback`, `lumen_admin_feedback`) stays as it was.

- **Kinds:** `feedback_kind_check` keeps every existing kind and adds `question` and `idea`.
- **New columns:**
  - `context jsonb` holds an allowlisted technical context: version, platform, browser family, screen, locale, quest, adventure, surface, error code and a per-tab session id. It never holds tokens, emails, the board or the raw user agent.
  - `client_ref` is the draft reference. It is unique per reporter, so a retry or a concurrent send returns the same receipt.
- **`lumen_send_feedback_v2`** (anon and authenticated) validates the kind (`bug`, `question`, `idea`), the message and the reference. It limits each device or account to 10 reports per hour and returns `{id, status, duplicate}`.
- **`lumen_send_feedback_v3`** (#960 follow-up, #1010; migration `20261123080000_feedback_journal_960.sql`) keeps the v2 contract and stores the device's sync journal in `lumen.feedback.journal`: `lumen_commands.sanitize_feedback_journal` keeps at most 60 entries of event names, timestamps, codes and counters (scalar values matching `[A-Za-z0-9_:.+ -]{0,64}`, one nested level for outbox summaries), drops everything else and refuses more than 64 KiB. A duplicate reference never rewrites it. Administrators read it on demand with `lumen_admin_feedback_journal` (`analytics_cockpit`). The client (`src/persistence/feedback-journal.js`) attaches it to every report, shown under « Informations techniques jointes », and, for players who share technical diagnostics, sends one automatic `[auto] <code>` report when the game is visibly stuck (hydration failure, repeated pending victories, repeated failed or conflicting saves), at most once per device every 6 hours (`lumenAutoIncidentV1`). No profile, save, message, email or token is part of the journal.
- **Administrators** read reports with `lumen_admin_feedback_v2` and set `new` → `reviewed` → `fixed` → `closed` with `lumen_admin_feedback_set_status`. Both require `analytics_cockpit`.
  - Closing starts the existing 180-day technical retention.
- **Erasure and rights export** cover the new columns, because reports stay owned by `user_id` / `anonymous_id`.
- **Client:** `src/ui/beta-feedback.js`.
- **`lumen_send_feedback_v4`** (chantier E, migration `20261126200000_assistance_loop_chantier_e.sql`) keeps the v3 contract; for bugs only it also stores the bounded snapshot of the moment and references (never copies) to the full support capture. The same row holds the player/admin exchange (`thread`), `answered_at` and `player_read_at`; status gains `answered`. Player reads: `lumen_my_feedback`, `lumen_feedback_reply`; administrators: `lumen_admin_feedback_inbox`, `lumen_admin_feedback_detail`, `lumen_admin_feedback_reply`. See [assistance chantier E](ASSISTANCE_CHANTIER_E.md).
- **Start failure report (#1376):** the « LUMEN n'a pas pu démarrer » card (and the slow-start card) of `src/ui/account-switch-boot.js` offers « Signaler le problème ». The in-game report button is part of what failed to load, so this plain script calls `lumen_send_feedback_v4` itself over REST, with the public key also in `src/persistence/config.js` (the browser test checks they match). It sends a `bug` with the basic context only: `surface: 'boot'` and `error_code` `boot_failed`, `boot_host_refused` or `boot_slow`. The message holds the player's optional text (500 characters at most) and the card's technical detail. It never sends a journal, a snapshot, the session token, the account, a nickname or the page address. Its `boot-…` reference is reused on retry (no duplicate) and added to `lumenFeedbackRefsV1`, so « Mes signalements » shows the answer. No new table or migration.
- **Administrator alert (#1383):** migration `20261222090000_feedback_admin_mail_1383.sql` adds an `after insert` trigger on `lumen.feedback` (`lumen_ops.queue_feedback_mail`, callable by no API role) that queues one ownerless `feedback` row in `lumen_commands.activity_mail` per new report, whatever the RPC version. Its payload holds only `category`, `received_at` and `reference` (the report id); it is no copy of the report, so erasing or exporting a player's data is unchanged. A queue failure never blocks the report. The o2switch worker mails the category, the Paris time and the reference with a link to the support inbox. **#1412** (owner decision of 22/12/2026, migration `20261222220000_feedback_mail_details_1412.sql`): the payload also carries `origin` (`manual`, `auto` for the game's diagnostic, `boot` for the start-up card), `account`, the profile `nickname` (accounts only), a one-line `excerpt` of 200 characters, `quest_ordinal`/`quest_id`/`adventure` and `app_version`, each validated or dropped; never the email, account id, anonymous id, session or diagnostic. These details stay in the queue at most 14 days (#950 retention) and an `after delete` trigger on `lumen.feedback` (`lumen_ops.forget_feedback_mail`) removes them as soon as the report is erased. See [supervision](OBSERVABILITY_946.md#alerte-de-signalement-joueur-1383).
  - The draft is kept in `lumenFeedbackDraftV1`, and the per-tab session id in `sessionStorage`.
  - Reporting never touches the board: the modal pauses the attempt like any menu.

## Prepared operator access and portability (#316)

`20261022184145_lumen_account_rights_export.sql` adds only a private SECURITY
INVOKER export, never a public RPC. It reuses the erasure ownership policy and
ambiguity guards, requires a stable read-only owner transaction, caps rows and
source JSON bytes, excludes Auth/other applications and strips push keys.
No writes, restore path, new persistence or gameplay effects. Manual review and
secure delivery are mandatory; see [procedure](ACCOUNT_RIGHTS_RUNBOOK.md).
Production migration remains unauthorized; PR stays draft. Proposed retention
criteria are [separate from implemented behavior](PRIVACY_RETENTION_PROPOSAL.md).
## Weekly ranking from the first finished challenge — #1324

Migration `20261213090000_daily_week_count_rank_1324.sql` (#1324) replaces functions
only: no table, no column, no player data touched, so the erasure and export
policies need no new entry. `lumen_commands.daily_week_count_start()` is an immutable
constant installed once: the Monday after the migration is first applied, kept when
the migration is replayed. From that week on, `daily_week_chrono_totals` keeps every
player with at least one official finished challenge, and the provisional page, the
friends scope, the Monday freeze (`daily_week_chrono_finalize`) and the closure board
rank by the number of official finished challenges (descending), then by the sum of
official times (ascending, penalties included); the same count and time share a
rank. The count is derived from `daily_runs` at read time
(`daily_week_completed`). Earlier weeks, the week in progress when the migration is
applied and every frozen ranking keep the rule they were played under; nothing
already published is recomputed. Read contract, additive: `lumen_daily_week` returns
`ranking_rule` (`count` or `all`, absent for a points week); the `week` page of
`lumen_competition_ranking` returns `rule`, `required` and per row `completed` and
`required`; the closure board returns `rule` and `completed`. A client that ignores
these fields shows the cumulated time alone in the server order; the shipped client
without the migration keeps the previous rule and display.
`20261213120000_daily_week_count_from_dec7_1324.sql` (owner decision of the same day,
before the closure of the week in progress) moves the installed start to Monday
7 December 2026, unless a week from that Monday on is already frozen under the
former rule, in which case the installed date is kept. It also redefines
`daily_week_counted` identically, so that prepared plans that folded the former
immutable date are rebuilt. No table, no row and no frozen rank is touched.
Product contract:
[DAILY_CHALLENGE.md](DAILY_CHALLENGE.md#classé-dès-le-premier-défi--1324).

## Défis weekly chrono and Premium catch-up — #1101

Migration `20261130120000_daily_week_chrono_catchup_1101.sql` (#1101, additive) adds `daily_runs.catchup` (default false) and `daily_recap_seen.closure_monday`, plus private tables `daily_week_chrono_finalized` (rule) and `daily_week_chrono_standings` / `daily_week_chrono_friends` (player-owned, erased with the account, same guards as #1015). The weekly chrono ranking is derived from completed official runs; the historical points tables are left untouched. A Premium catch-up writes the same unique `(user_id, day)` official row, only through `lumen_daily_catchup_begin`. Nothing changes in progression, wallet, rewards or entitlements. Rules: `docs/DAILY_CHALLENGE.md` « Semaine au chrono et rattrapage ».

## Paused Série de lumière — #752

Migration `20261116090000_pause_daily_light_streak_752.sql` (idempotent; production application by the owner) adds the private table `lumen_commands.feature_flags` (no player access) with `daily_light_streak=false`, and redefines `lumen_commands.claim_quest_daily` — the single server route used by `lumen_claim_daily`, the wallet command, `commit_quest` and the legacy victory command. While the flag is off it still records the day in `lumen.daily_progress` but never credits `lumen.engagement_state`. Rule details: [PROGRESSION](PROGRESSION.md#série-de-lumière-en-pause-752). The flag table holds no player data and is classified `retain-rule` in `lumen_privacy.policy()` by the fix `20261116195500_feature_flags_privacy_752.sql`; without it, `review_erasure` refused every account erasure. Fixture: `scripts/fixtures/daily-streak-pause.sql`.

## Stripe Checkout, web/PWA, TEST mode — #730

Full runbook and owner steps: [STRIPE_730](STRIPE_730.md).
- **Edge Function `lumen-stripe-checkout`** (player session): `checkout` reserves through `lumen_stripe_checkout_begin` (test capability `stripe_test_checkout`, active product, catalogue price/currency, ownership, sky-after-single rule, one checkout in flight per account, 10 per hour), creates a `mode=payment` Checkout Session with that price (idempotency key = reservation) and returns its URL; `status` and `restore` re-read the player's own sessions from Stripe and record them.
- **Edge Function `lumen-stripe-webhook`** (deployed with `--no-verify-jwt`): verifies `Stripe-Signature` on the raw body (5-minute tolerance), refuses live events, then re-reads the Checkout Session (expanded payment intent and charge, disputes) instead of trusting the event. 5xx on Stripe/database failures so Stripe retries.
- **Migration** `20261117120000_stripe_checkout_test_730.sql`: private `lumen_commands.stripe_checkout_sessions` (`livemode` constrained to false; erased with the account, `delete` by `user_id` in `lumen_privacy.policy()`), `lumen_stripe_*` service-role functions, and `stripe_record_session`, whose monotonic rank (pending < failed/expired < paid < open dispute < closed dispute < refunded) makes duplicates and reordering harmless before calling `record_purchase('stripe', <cs_test_…>, …)` (#728). TEST payments (`cs_test_%`) are never archived as accounting records (#732 trigger) and `lumen_commands.stripe_test_reset(uuid)` removes them.
- **Secrets:** `STRIPE_SECRET_KEY` (`sk_`/`rk_`, test or live: the key decides the mode), `STRIPE_WEBHOOK_SECRET` (destination of the same mode; surrounding spaces ignored).
- **Real-sales switch** (migration `20261117180000_stripe_live_switch_730.sql`): `lumen_commands.feature_flags` `stripe_live`, off by default. Live checkouts are reserved only when it is on; test checkouts stay reserved to `stripe_test_checkout` accounts. `stripe_checkout_sessions.livemode` must match the session id prefix and is part of the identity checked by `stripe_record_session`. `public.lumen_payment_channel()` (authenticated) returns `live`, `test` or `off` for the client. #1240 (`20261210100000_visitor_payment_channel_1240.sql`, additive): a visitor (anon) may read it too and gets `live` or `off` from the switch alone; the entry point now runs as its owner (security definer, one word, no table) so anon needs no access to `lumen_commands`. Checkout stays service-role only and still requires an account. Each checkout creates a Stripe invoice whose footer carries the waiver and the VAT exemption (CGV §6).
- **Client** (`persistence/stripe-checkout.js`): offered only on the web/PWA (never with a resolved Play Billing service, `LUMEN_NATIVE_APP` or an `android-app://` launch; the mere presence of `getDigitalGoodsService` is not a signal, Chrome Android exposes it outside the Play app) and only to accounts holding the test capability. #1240: when web sales are live, a visitor sees the real offer; the purchase button asks for an account first (`stripeAccountRequired`, « Un compte est nécessaire pour acheter… ») and the offer reopens once the account is verified (`sessionStorage` `lumenResumePremiumOfferV1`, consumed once). No payment is ever started without a session. The return URL is consumed once; success is shown only after the server reports `paid` and entitlements are reloaded, followed by the thank-you dialog (`ui/purchase-thanks.js`). The `restore` mode re-reads only unsettled sessions (open, superseded, pending); settled ones follow the webhook.

## Google Play purchases — #729

- **Edge Function `lumen-play-purchase`:**
  - `verify` authenticates the Lumen account and checks `purchases.products.get`. A new real purchase must also match the `PROCESSED` Google order, token, single SKU, exact line total and currency. The owner must match the existing receipt, Google’s obfuscated account identifier (SHA-256 of `lumen-play:` followed by the Auth UUID), or the operator’s privately reconciled legacy order. License-test purchases require a Google account identifier or an existing receipt, and carry no real settlement. Pending purchases record nothing. The server records idempotently using SHA-256 of the token, then acknowledges with Google. Failed acknowledgement remains retryable.
  - `voided` mode (`x-lumen-cron` secret): replays `voidedpurchases` as refunds with the original identity from `lumen_purchase_by_ref`. A restore can also expire a recorded right when Google reports cancellation or a matching order reports a full refund. Started Adventure access and original progress follow the existing rules.
  - `POST /rtdn` verifies the Google OIDC signature and the configured subscription before processing one-time events. It rereads the Developer API and uses the same purchase and refund paths. A new paid token uses the binding that the Auth-scoped `lumen_prepare_play_purchase` registered before checkout. Only the service can resolve an identifier back to an account. Account erasure deletes the binding. A transient failure or a refund arriving before its receipt is deferred for redelivery. Pub/Sub receives 204 once processing is complete or the purchase acknowledgement job is durable. See the [Android setup](../android/PLAY.md#notifications-google-play-rtdn).
  - The settled amount and currency are archived with the receipt. The legacy credit is kept for receipt compatibility. After migration `20261119092419_distinct_adventures_728.sql`, the server counts five distinct confirmed unit purchases, across Stripe and Play, for the main-sky unlock. An active full-sky receipt grants it directly. Refunds recalculate the count without changing progression, mastery or manual entitlements.
  - `readiness` mode (`x-lumen-cron` secret, #833): read-only pre-activation probe. It mints a Google token, calls `purchases.products.get` and `orders.get` with synthetic identifiers (400/404 = reachable, 401/403 = missing permission), lists one voided purchase, reads the ledger RPC and reports whether RTDN is configured. It records, acknowledges and returns no purchase data, token or secret. Licence-test purchases skip `orders.get`, so this probe is the only check of that permission before a real sale.
  - Client gate (#833): the Play checkout opens when `PLAY_CHECKOUT_AVAILABLE` is true, or for an account holding the server capability `play_test_checkout` (`lumen.internal_capabilities`, read through `lumen_get_internal_capabilities`). This lets a licence tester run the end-to-end acceptance while public sales stay closed. It grants nothing; every token follows the same verification. Signed-in Play apps also recheck purchases on return to the foreground (throttled to once a minute), in addition to hydration, `online` and after a purchase.
  - Migration `20261119092413_play_acknowledgement_833.sql` records the verified purchase, purchase entitlement and acknowledgement task atomically. The service-only worker leases due tasks, confirms the state with Google, and retries with a capped delay. The private queue retains its temporary token only until acknowledgement, cancellation, erasure or expiry. See the [operations and test checklist](../android/PLAY.md#récupération-et-déploiement-google-play-823).
  - Free-first (#995): the pg_cron job `lumen-play-acknowledge` runs every 2 minutes. Its command calls the worker only when `lumen_commands.play_acknowledgement_due()` finds a token whose lease has expired or that is older than 4 days (claim or prune work), per `20261123060000_play_ack_cron_guard_995.sql`. The inline acknowledgement at purchase time is unchanged. `20261123061000_cron_run_details_retention_995.sql` keeps 7 days of `cron.job_run_details`, plus the latest run of every job. See [Free-first observability](OBSERVABILITY_946.md#sobriété-supabase-free-first-995).
  - Whole-sky upgrades (#865): Play SKUs `real_sky_upgrade_1..4` ↔ ledger `real-sky-upgrade-1..4` (`kind='sky_upgrade'`, tier = confirmed unit purchases). `verify` calls the service-only `lumen_sky_upgrade_eligible` before recording a new upgrade token; an outdated tier answers 409 `offer_not_eligible` without recording or acknowledging. Upgrades never feed the historical € credit. The Android wrapper (`PaymentActivity`) accepts the same SKU list. See [SHOP_865](SHOP_865.md).
  - Already-owned items (#864): Google Play owns a non-consumable per **Google account**, not per Lumen account. Before opening the Play sheet, and again after a sheet that failed or was cancelled, the client reads `listPurchases()` for that SKU (`findOwnedPlayPurchase`). A held token is sent to `verify` for the signed-in Lumen account only; no sheet opens. `paid` rereads entitlements; `owned_elsewhere` asks the player to sign in to the original Lumen account; `account_unverified` (purchase without account binding, e.g. before 19/11/2026 10:41 UTC) points to support; `not_paid` explains a cancellation. A token already **refunded** in the ledger answers `not_paid` for every account, even when another account held it (#878), never `owned_elsewhere`. A manual restore that finds several such purchases shows one sentence per state, naming the items, with the open offer's adventure first (`playOwnershipSummary`, #878). Nothing is ever transferred between Lumen accounts.
- **Secrets** (Edge Function secrets only): `LUMEN_PLAY_SERVICE_ACCOUNT`, `LUMEN_PLAY_PACKAGE`, `LUMEN_PLAY_CRON_SECRET`, optional `LUMEN_PLAY_RECOVERY_ORDERS`. The recovery map contains independently verified order-to-Auth-UUID associations. It cannot grant an entitlement without the server verifying the Google purchase. See [Android release and recovery](../android/PLAY.md#récupération-et-déploiement-google-play-823).
- **Migration** `20261115220000_play_purchase_gateway_729.sql`: `public.lumen_store_price`, `lumen_record_purchase` and `lumen_purchase_by_ref`, executable by `service_role` only. Migration `20261118212000_play_regional_receipts_729.sql` adds the Play-only gateway and nullable settled amount and currency on the private ledger and accounting archive. Apply the migration before deploying the Edge Function. Old rows keep their original values.
- Notices (#863/#885): Digital Goods inventory alone cannot establish a purchase for the signed-in Lumen account. Automatic checks display a game notice only when verification confirms payment for that account and the entitlement read-back cannot verify access. Empty inventory, stale or revoked items, unbound or foreign purchases, pending provider replies and temporary failures stay quiet in the background. Distinct failure states are recorded locally as `play_restore_check` when the result changes, without account IDs, SKUs or tokens. A temporary verifier failure does not clear an existing notice for a confirmed payment. Automatic Play notices can neither replace nor clear a separate checkout notice. The explicit shop restore reports empty inventory, confirmed access, or the relevant actionable result in FR/EN. A clean success clears itself after about 3 s.
- **Client** (`persistence/play-billing.js`): after verified hydration, on reconnect or via the secondary « Restaurer mes achats » action in the Play offer footer (#863), Digital Goods lists existing purchases without opening payment. Unresolved payments or entitlement reads retry with bounded delays scoped to that account and client. Paid or revoked receipts trigger a read of server entitlements and a refresh of Mon ciel. Digital Goods enumerates Play purchases independently of the signed-in Lumen account. The server verifies ownership against the Auth UUID. An unverified or foreign receipt alone produces no automatic notice, and a manual check explains that no purchase could be associated with the current account. Stripe retains its automatic web restore.
- Unreachable delegation (#962): when Chrome cannot reach the app's `BillingDelegationService` (`OperationError: clientAppUnavailable`, seen after a Play reinstall), prices and the binding probe report `client_app_unavailable`; checkout stays blocked and the offer asks the player to fully close Lumen and Chrome, then reopen Lumen.
- **Play checkout release switch (#833):** checkout requires the release switch, the exact capability response from the installed Android wrapper, a validated price for the product, positive Payment Request readiness and a current account binding registered before opening the sheet. Price, binding probe and Payment Request diagnostics run during the pause, independently of purchase restoration. The vendored Billing adapter forwards the binding for supported single purchases. Follow the [server and installed-wrapper acceptance checklist](../android/PLAY.md#recette-du-wrapper-101-2-et-réactivation-833-pr-837) for rollout and functional acceptance.

## Purchases, store seed and mastery unlocks — #728

For #819, apply `20261119093249_main_sky_purchase_progress_819.sql` after
`20261119092419_distinct_adventures_728.sql`. The signed-in RPC checks the
expected owner against Auth and returns only the verified purchase count,
the remaining count and the full-sky status. The client uses it for display
and keeps entitlement checks authoritative for access. Deploy the CGV and
store copy after the new ledger rule is active and the terms are reviewed.

Adventure entry (#783) separates server ownership from within-Adventure quest
progression (see [PROGRESSION](PROGRESSION.md#purchases-and-mastery-unlocks-728)).
`cloud.js::loadEntitlements` keeps a transient `idle/loading/ready/error` state,
isolates responses by account, client and request generation, and retains only
same-account rights already confirmed in this client when a refresh fails. An
initial cache or another account cannot grant rights; a successful empty response
can revoke them. This state is never serialized to Supabase or IndexedDB. The
runtime index bound includes later owned Adventures; each quest still checks the
shared access policy. No migration, entitlement writer or reward command changes.

Migration `20261115200000_purchases_mastery_store_728.sql` (idempotent; production application requires explicit owner authorization) adds:
- **Store seed** (`adventure_packs`, `quest_packs`, `store_products`, `store_settings`): a server copy of the catalogue, generated by `scripts/adventure-store-seed.mjs`. `--check` (CI and `mastery-unlock-tests.mjs`) fails when the latest seed drifts from `CONTENT_PACKS`, `canonicalQuestList` or `PERFORMANCE_BADGES`; a catalogue change needs a new migration re-running `--write-seed`.
- **Purchase ledger** (`purchases` unique by provider and provider reference; `purchase_events` for status history). It is written only by `lumen_commands.record_purchase`, executable by `service_role` alone: the future Play/Stripe verifiers (#729/#730). It is idempotent, rejects identity changes, and allows paid ↔ refunded/disputed transitions. Players cannot read or write it.
- **Entitlement convergence:** `purchase` rows follow the ledger. `admin` and `mastery` rows are never expired by it. Advisory locks: 728 per player, 724 per player and Adventure, shared with #724.
- **Privacy:** `purchases` and `purchase_events` are `delete` by `user_id` in `lumen_privacy.policy()`; the seed tables are `retain-rule`. On erasure, a `BEFORE DELETE` trigger on `purchases` keeps a minimal accounting record in `lumen_commands.purchase_accounting_records` (#732, migration `20261116200000_purchase_accounting_records_732.sql`): provider, provider reference, product, amount, currency, final status and dates, **no account identity**, retained until 1 January of the 11th year after the purchase (Paris calendar), classified `retain-rule`. `purge_expired_purchase_accounting()` removes expired records; its daily schedule is an owner step.
- **Mastery completion fix** (`20261115210000_mastery_completion_fix_728.sql`): `adventure_mastery` counts a canonical quest as completed when its `quest_run_authority` projection is `solved` or records a won run (`runPerformance`). 49 production projections have no `solved` key. The function remains read-only; the badge requirement is unchanged.

## Admin Adventure grants — #724

`lumen.entitlements` now has one reviewed writer besides manual operator SQL: `lumen_commands.admin_adventure_access` (security definer, `public.lumen_admin_adventure_access` wrapper, `analytics_cockpit` capability, advisory lock per player and Adventure). Grant upserts an active row (`source='admin'`); revoke sets `expires_at`; neither touches profiles, receipts or wallets, and the client never writes entitlements. `lumen_commands.adventure_access_audit` (player, administrator, Adventure, action, reason, time) is private (RLS, no client grants), is registered in `lumen_privacy.policy()` as `delete` by `user_id` so Lumen erasure removes it, and appears in rights exports, which already require third-party review (the administrator id). Migration: `supabase/migrations/20261115180000_admin_adventure_access_724.sql`, idempotent; production application requires explicit owner authorization.

## Temporary private assistance — #574

[Audit, data contract, budgets and rollout](SUPPORT_574.md). A separate explicit
24-hour consent permits filtered owned profile/checkpoint copies through
`lumen_support`. Private support metadata/content tables stay separate from
ordinary telemetry. Existing capability/cron are reused; all operations check
Auth/ownership, admin reads are audited, revocation deletes content atomically.

Manual support sending (#776) adds an in-memory filtered preview and an explicit
confirmation before the existing capture RPC. A reconnect or incident cannot
approve that preview. Analytics reuses the same private dossier/hash reader to
look up an exact retained reference after the live capability check, including
an older dossier rather than the latest one for its owner. The prepared
`20261117051322_support_reference_lookup_776.sql` migration changes resolution
only, preserving ownership, locks, audit, revocation and retention; it requires
separate production authorization. No game writer, save format or ChatGPT
retrieval channel is added. See SUPPORT_574 for the transport and acceptance limits.
#962: Mon espace adds « Transmettre mon diagnostic » (`ui/support-quick-send.js`): the Lumen
dialog asks explicit consent, then the same session activates the dossier and sends one
manual capture; the reference appears only after the server receipt.
#959 (24/11): a single help entry. The button left Mon espace; « Signaler un problème »
offers « Joindre une copie complète de mon compte » to signed-in, non-QA players (ticked
by default when sync needs attention). Ticking shows the same consent text
(`support.quickCopy`) and is the explicit consent; the copy is sent through the same
session only after the report is confirmed, its status shown on the receipt screen.
No game writer, save mutation or reconciliation change; originals remain local.
The migration/control are prepared and disabled pending explicit production
authorization. A volatile one-hour queue deliberately does not survive page
closure. Do not upload the raw multicomponent manual recovery export.

Private recipe/control follow-up (24 October 2026): the shared-project
`lumen_recette` is private, role-isolated and uses synthetic SQL claims only.
No player copy or shared Auth mutation is permitted. Release approvals, cohort
events and the closed-by-default activation control are administrative authority;
clients cannot enroll themselves. Explicit guest capability 0 preserves the old
initializer before mutation; unknown versions refuse. The new claim endpoint also
requires activation, retaining exact issued-receipt retry. See
[recipe and activation procedure](CLOUD_RECOVERY_391.md#private-schema-recipe-and-activation-control-24-october-2026)
for installation order, actual SQL evidence and outstanding physical gates.

## Optional incident details — #534

[Audit and architecture](OBSERVABILITY_534.md). Preserve #398's live health,
outbox state, fifteen-minute alert and capability; add a private companion
detail stream, not another backlog/repair engine. `diagnostic-reporter.js` maps
fixed cloud/outbox/runtime codes and #533 blocked/Undo/released transitions.
#962: runtime exceptions and rejections carry `kind` `quota`/`storage`/`network` from the
standard error name (or exact browser network messages) only; messages, stacks and
URLs never leave the device. Before this, a full device storage stayed `unknown`.
`lumen_record_diagnostics` derives Auth identity and checks the expected account;
the same `lumen_admin_sync_health` response adds a bounded diagnostic sample,
without profile/account joins. Public RPC wrappers are invokers; privileged
writers live in the existing private schema, verify Auth and fix search_path.
RLS and revoked direct grants deny raw access. The old health INSERT/sequence
bypass closes and its compatible RPC normalises legacy text and applies quotas.

Optional details default off. Separate `diagnostic_preferences` records purpose
`534-v1`, choice and timestamp; no player profile field changes. Withdrawal
stops capture/clears the local queue, deletes own optional server details, and
persists a pending withdrawal for reconnect on failure. Consent-row locks prevent
post-withdrawal insertions. A fresh opt-in cannot replay earlier events. Auth
deletion cascades to the new preference/details, tested only in disposable SQL.
The existing #398 operational data is distinct. Pseudonyms remain personal data;
#316 publisher/legal/rights work is not declared complete.

Closed context: stable codes/severity, stage/category, timestamps, random session/
episode UUIDs, sequence/retry, normalised version, platform/browser families and
blocked/ready state. No message, stack, URL, user agent string, email, board,
balance, receipt, whole profile/save or arbitrary JSON. UUID delivery is immutable
and idempotent; signature grouping uses only these technical fields.

Queue: 30 events / 16 KiB, TTL 24 h, ten events / 8 KiB per batch, one request in
flight and five attempts with bounded exponential backoff/timeout. Capture never
awaits transport; storage denial/quota/corruption falls back to memory. Only
diagnostics can be dropped, never business intentions. Offline reload/reconnect
and obsolete account/client responses are guarded. Budgets: ten requests/minute,
120/day/account, 200 new events/day/account; global 5,000 details/day and separate
20,000 legacy health/day. A coalesced hydration-ready after a failure can bypass
the health cap so quotas cannot leave a recovered account falsely stalled; another
exception requires another accepted failure. SQL locks telemetry, never profiles.
Preference read/withdrawal remains available when ingestion quota is full.

The existing daily operator-only prune adds seven-day details, two UTC-day
budget buckets and resolved legacy health older than 30 days only if a later
hydration-ready anchor exists. Deletes cap at 20,000 rows/table/run. Never erase
unresolved health, outboxes or receipts. Physical deletion normally lags expiry
by at most the daily schedule; job failures/backlogs can extend that lag. The
cockpit shows only seven days and labels the sample opt-in/incomplete.

## Storage inventory and recovery retention

`storage-maintenance.js` measures localStorage by fixed categories and estimates
UTF-16 key/value bytes. The browser's `storage.estimate()` budget is separate
from localStorage's limit and never proves free device space. Where supported,
IndexedDB inventory reads only existing recovery/checkpoint/outbox databases;
measurement creates no database, changes no save and reveals no keys or values.

The account diagnostic offers explicit local-space maintenance. Retain two
recent immutable copies per recognized backup family (per owner for V2 unsynced
checkpoints), and archive up to 50 older copies per invocation in the existing
`lumenCloudRecoveryV1` snapshots store. Each `localStorage:<original key>` entry
preserves the exact original string. A different pre-existing archive aborts;
write/read-back and transaction completion precede local removal. Recheck the
captured session, owner, live profile bytes and source bytes after the await.
Failure or a changed session/source leaves the unverified source in place.

This is relocation, not age-based destruction of evidence. IndexedDB originals
remain exportable and do not expire. Live profiles, attempts, Auth, guest-before-
account originals, unknown keys, V1 backups and pending commands are excluded
(V2 `latest` pointers too, until #1392 below). No cloud acknowledgement, wallet authority or readiness
is inferred. Existing outbox acknowledgement and 40-entry diagnostic rotation
remain unchanged. UI-triggered export also includes guest and canonical metadata
originals that were previously omitted from its local prefix selection.

**Silent launch maintenance (#723).** Fifteen seconds after launch (outside QA,
once the session has settled), the game runs the same archival for the
`AccountSwitch` and `AccountSwitchAttempt` families only, without any player
action or message. A changed session interrupts it; it retries at most twice.
**All families above 1 MiB (#962).** Twenty seconds after launch, when the local
recovery copies exceed 1 MiB, `maintainRecoveryBackups` runs the same archival for
**every** family, in up to eight 50-copy batches, stopping on any interruption or
unverified archive. Production, 22 November 2026: one account held 172 copies
(8.4 MB of the ~10 MB origin limit), saves failed with `LOCAL_WRITE_FAILED` and only
the manual « Libérer l’espace » button could recover. The run is logged locally as
`local_backups_maintained`; pending outboxes and the current profile are never touched.
In every family, retention now keeps the two most recent **distinct** copies:
an identical copy (same content, another timestamp) is archived once under the
`localStorage:<key>` of its most recent twin, with the same read-back rule, so
every removed copy remains readable in IndexedDB exactly as it was.
**Budget of kept copies (#1392).** Two copies of each of eleven `lumenBefore…` families
are still up to 22 full profiles. On 21 December 2026, six active devices held 8.6 to
9.5 MB, one of them 7.1 MiB of copies out of 8.2, although the maintenance had already
archived 8.1 MiB. Beyond the two-per-family rule, the `lumenBefore…` copies left in
localStorage must now fit `BACKUP_BUDGET_BYTES` (2 MiB): the oldest move to the archive
first, with the same read-back rule. Copies younger than `RECENT_BACKUP_MS` (10 minutes,
because an operation may still be using them) are never archived for the budget, and
neither are the owner checkpoints `lumenUnsyncedCloudBackupV2` (read by the support capture).
Guest, wallet, quarantine and capture copies are never touched, and the
account-switch maintenance keeps its two-per-family scope. The collision form
`_<time>_<n>` and the `CloudApprovedRecoveryLocal/Remote` copies are now recognised families.
**Owner checkpoints in the budget (#1392, 22/12).** The next day, the fullest updated
device was still at 95 %: 7.9 MiB of copies, of which three owner checkpoints weighed
4.6 MB and a `lumenUnsyncedCloudBackupV2:<owner>:latest` pointer 1.6 MB. That pointer
was a full duplicate of the newest checkpoint, used only to skip an identical new one.
`preserveUnsyncedCloudProgress` now compares with the newest checkpoint and no longer
writes it; the full maintenance archives the remaining pointers (same read-back rule).
Only the newest checkpoint of the signed-in owner stays outside the budget, so the
support capture always finds one; older checkpoints and those of other owners count
like any copy and stay exportable from the archive.

## Session refused after a lost reply — #1593

On 1 January 2027 one session kept 11 wins on the device for 45 minutes. A lost reply had hidden a
write the server applied; the baseline was stale, every later save was refused, and a win waited for
that save before being sent. Only a reload recovered. Four rules now apply, in the same session:

- **Own write recognised.** `unconfirmed-writes.js` keeps, in memory and for one account, the last four
  profiles sent without a confirmed outcome. After a CAS refusal the verified stored profile is read; if it is
  exactly one of them, it becomes the baseline and the save is sent once more through the same CAS. Any other
  stored profile stays a conflict and is never overwritten. A confirmed save forgets the list.
- **A win is not held by a refused save.** With `cloudProfileFailure.reason==='conflict'` the quest command is
  sent anyway: it is idempotent and reads the server's own profile. Its verified answer becomes the live
  profile, as for any win; what the refused save carried stays in the local checkpoint. Other failures still wait.
- **The queue leaves between two quests.** On a confirmed result screen with nothing unsaved
  (`nothingUnsaved`), waiting wins are replayed without a reload and the verified profile is installed, unless a
  newer one arrived. Never during play.
- **Checkpoints are archived during the session.** A failed save schedules the verified archiving of
  #1392 (`maintainBackupsSoon`), at most once a minute.

Tests: `scripts/sync-conflict-1593-tests.mjs`. No migration, no new stored field.

## Hydration refusal boundaries — #536

Hydration retains a known wallet refusal (`mutable_balance`, invalid/stale wallet
revision or invalid balance) when achievement-only recovery makes no change.
A simultaneous canonical reward refusal is reported separately; neither reason
authorizes a new merge or marks the profile ready. The wallet's IndexedDB
checkpoint proves only durable staging, not a confirmed debit or storage loss.
`reconciliationFailureDiagnostic` classifies fixed reason codes by domain;
`hydrationFailureDiagnostic` identifies the wallet receipt, profile read-back,
cache restore, acknowledgement, achievement backup/install and mirror boundary.
Only fixed stages, known error categories and allowlisted field names are used;
no revision numbers, amounts, profiles, operation/account identities or provider
messages are added to telemetry. Full snapshots and all pending intents retain
their existing preservation and acknowledgement rules.

The final asynchronous legacy-mirror verification must check the captured account
and client again before emitting readiness/failure or updating presentation.
An account/client change aborts that obsolete continuation without touching the
new session. This guard closes a reproduced race; it is not proof that Rachel's
reported acquisition conflict was caused by session switching.
See [evidence and remaining limits](validation/2026-10-23-hydration-536.md).

## Session achievement recovery — #530

Local quota follow-up (#536/#537, 23 October 2026): hydration uses
`reconcileCloudAchievementsDurably`, sharing the synchronous recovery planner
and its existing monotonic achievement rules. If the original's backup cannot
fit in localStorage, the existing `lumenCloudRecoveryV1` IndexedDB snapshot
store must commit and read back that original before the updated cache is
installed. No backup is removed. A changed account/client or local profile
during the await cancels installation. Both storage pools being full, an
unverified backup, or a cache that cannot fit retains the hold and originals.
Recovery exports now include this store as `cloudRecoveryIndexedDB` alongside
the existing unsynced checkpoints. This does not reconcile an unproven wallet,
mark partial hydration ready, grant a reward or authorize a locked replay.

The [reproduced case and release limits](validation/2026-10-22-achievement-recovery-530.md)
cover a server badge replay being rejected as an immutable canonical reward.
Coverage and partial local recovery now accept only recognized badge additions
when every non-badge field is identical. Stars, initial performance, unknown
fields and badge removal still hold; no reward or balance is recomputed.
Partial recovery retains local currency/cursors and cannot authorize hydration.
Session identity/client is rechecked after daily reads/CAS and each reconciliation
await, before applying the result to local data or readiness of another account.
Only a verified coherent installation clears the previous failure. Specific
storage/reward diagnostics use fixed fields, catalogue-validated local quest IDs
and the existing server health event without profile values or new SQL.

## Quest parity audit — #522, 2026-10-22

The [dedicated chantier audit](validation/2026-10-22-quest-parity-audit.md)
records the `650a39b` inventory, remaining numeric/stable-ID behavioral
differences, synthetic reproductions for #516/#515, the #521 rendering review,
and the implementation lots approved before corrective edits. The original
audit is not a replacement product contract or a completed persistence migration.
The branch incorporates the persistence work merged in PR #523; preserve its
wallet, receipt, pending-navigation and account guards in subsequent lots.

The first implementation lot replaces the ten-by-ten `planSlots` reconstruction
with `buildQuestDefinitions` (`src/campaign/quest-definition.js`), reading the
current published revision of `content/catalogue/access-origins.json` through
`publishedCatalogueQuests`. That content owns IDs, numeric compatibility keys,
current order and membership. The builder validates unique references,
contiguous order and membership, deriving local positions without size limits
or constellation-specific remapping. Grid adapters/overrides still resolve by
stable ID. Old keys, grid hashes, origin revisions, rewards, command protocols
and active attempts are preserved; there is no player-data migration.

Future publication appends a compatible catalogue revision and audited assets,
as already required by the compatibility contract. `quest-definition-tests.mjs`
covers variable sizes, N→N+k and recovery of a formerly complete synthetic save.
Guest/cloud, qualification, reward/daily and social differences remain separate
contract-convergence work coordinated with #523.

`quest-view.js` provides an ephemeral common read projection over numeric and
stable saved records. The active board label and attempt telemetry read its
published quest/membership, never the dormant numeric frontier. It preserves
legacy badge-version compatibility and does not add a store or mutate a save.
Stable identity telemetry and nullable historical counters are documented in
PRODUCT_ANALYTICS. `puzzle_start` now follows attempt creation/restoration.

Mon ciel's periodic badge refresh also resolves each card's `data-quest-id`
through this projection, reading the current progress object on each tick.
It must never associate a canonical card with an old numeric range by DOM
offset: inserted or reordered cards otherwise display another quest's badges.
Unknown cards and unsolved quests are ignored; badge eligibility and the two
existing saved-record formats remain unchanged.

## Account modes (2026-10-18)

Lumen has two public modes: local guest discovery without an Auth account, and an authenticated account using Google or email with a password. Email OTP/magic-link login is retired in the Lumen UI and its dedicated mail endpoint. Existing accounts retain their identity, progress and entitlements; use Google or **Créer ou réinitialiser mon mot de passe** to establish a password on the same email address. Recovery/confirmation emails remain supported. Do not disable email Auth globally: the Supabase project is shared with SoldeZen.

While the SDK restores its startup session, the mobile account menu shows a neutral pending state and disables the sign-in action. Only a resolved unauthenticated session may offer sign-in; pending rendering must preserve password-recovery state. SDK session persistence and refresh defaults remain unchanged. Subscribe to Auth events before startup session/confirmation I/O. A late startup read cannot replace a newer login/sign-out event; deferred restoration must check the account identity. An expired confirmation must never sign out an existing session. Explicit logout uses the local session scope, preserving sessions on other devices. Recovery opens the parent profile editor and waits for password creation before cloud hydration/reload. Cloud restore failures remain authenticated and visible as synchronization failures; keep divergent saves protected and provide a safe reload/retry. Refresh an open sky after successful hydration so quest availability reflects the verified account.

No player-data schema or reward reconciliation policy changes with these account modes. Live device validation remains necessary when diagnosing storage loss between login and reload; passing simulated sessions alone does not prove that an affected PWA retains its session.

### Persistent browser sessions (2026-10-19)

The browser client explicitly enables `persistSession` and `autoRefreshToken`
and passes its existing `localStorage` to the SDK. The default SDK writable-store
probe can otherwise select memory when writes fail even though an earlier saved
session remains readable. This was reproduced with SDK 2.118.0 in a real browser:
normal storage restores the synthetic session; a quota refusal before SDK loading
hides it with default storage; explicit storage restores it without any network
call or modification of the saved session. Token values are not logged.

The SDK retains its original storage key and owns refresh, rotation, expiration,
revocation and explicit local-scope logout. There is no independent credential
copy, migration, artificial user identity or extended JWT lifetime. A full store
may still prevent saving a new/refreshed session; this read-path fix is not a
durable-write fallback. Browser storage deletion, privacy policies and revoked
sessions cannot be bypassed. Keep existing cloud/session/account-switch guards.

The [Supabase session contract](https://supabase.com/docs/guides/auth/sessions)
supports long-lived renewable sessions; shared project Auth settings are not
changed. An affected player's device, storage context and fresh diagnostic must
still confirm which cause applies. Server session presence alone does not prove
the session is usable on that particular browser/PWA.

## Guest registration preservation (#528)

First profile of an advanced guest (`20261227100000_guest_first_profile_quest_runs.sql`):
`lumen_initialize_profile` and `lumen_initialize_profile_from_handoff` adopt the guest's
solved canonical quests (interpreted fields only, stars bounded by the quest rules) and
register their `quest_run_authority` in the same transaction. No receipt, reward or ranking
is created. An existing profile always wins and is returned unchanged. Unknown quests, reset
quests and other grid revisions are still refused by `protect_quest_runs`.

`20261227110000_reconcile_current_grid_acquisitions.sql` completes it. A quest the server cannot
recognise (unknown, another grid revision) no longer refuses the whole first profile: it alone is
set aside and the full guest copy is archived in `acquisition_recovery_sources`. When a guest joins
an existing account, `reconcile_acquisitions` now also adopts wins on the current revision of a
revised grid and historical quests whose grid was revised; other revisions and quests reset on
that account stay excluded. A client merge refused for canonical victories goes on to that
recovery instead of blocking the account.

Email signup from another browser (#876): the confirmation link often opens in the
mail app's browser, which holds no guest progress, so the account used to start
empty. The signup request now carries the guest's progress (`guestSignupSeed`: a
real, unowned guest with something earned, at most 2 MiB, no account authority).
`lumen-auth-mail` hands it to the account it has just prepared
(`lumen_guest_handoff_bind`, service role, unconfirmed email only, the newest
signup wins) and keeps it in `lumen_commands.guest_signup_handoffs`. At the first
hydration of that account, when no profile exists and this browser holds no earned
guest progress, `initializeCloudProfileFromHandoff` asks the server to make the
first profile from it (`lumen_initialize_profile_from_handoff`, once, never for an
anonymous session). In the guest's own browser the local progress is used as
before and the handoff is then cleared. A handoff is deleted when used, when a
profile already exists, after 30 days, or with the Auth user. Any failure falls
back to the previous path; the guest browser keeps its progress. The table is in
the erasure policy (`20261210110000_guest_handoff_privacy_876.sql`: erased and
exported with its account, erasure guard installed); this migration must follow
`20261210090000`, otherwise `review_erasure` finds an uncovered Lumen table and
stops every erasure and export.

Guests in the campaign rankings (#1294, lot 1, server only, switch `guest_rankings`
in `lumen_commands.feature_flags`, closed). A guest is an anonymous Supabase Auth
session (`auth.jwt()->>'is_anonymous'`). Whatever the switch, such a session cannot
choose a nickname (`set_nickname`) nor play the official daily challenge
(`daily_caller`); with the switch closed it neither joins nor reads any ranking
(`ranking_auto`, `ranking_membership`, `competition_ranking`, `group_ranking`,
`group_ranking_friends`, `ranking_board`). With the switch open, its first ranked run
gives it a pseudonym chosen by the server (`guest_pseudonym`: one of ten words and
four digits, derived from its id, unique in `lumen.profiles`); that shape is refused to
every account by the nickname guard, so no one can pass for a guest. It is ranked with
the same qualification as an account and reads the quest and adventure rankings, never
the daily ones. Carrying over: the guest session asks `lumen_guest_merge_ticket` (a
64-hex ticket, only its SHA-256 kept, five at most, 30 days); the account it signs in
to presents it to `lumen_guest_merge`, which keeps the better of the two scores per
quest in `ranking_scores` (points and totals follow through its triggers), lists the
account under its own nickname, removes the guest from the rankings for good, releases
its pseudonym and writes a receipt (`guest_merges`) that makes a replay harmless and
refuses any other account. An account that withdrew from the rankings receives nothing.
Both tables are in the erasure policy (`20261211090000_guest_rankings_1294.sql`).

Starting the Défi du jour or a catch-up goes through `ranking_ensure_member`
(`20261217090000_daily_begin_fast.sql`): a member already enrolled under the same
nickname is not rewritten, because any write of `participating` re-imports the whole
campaign history and recomputes the player's points (1.9 s on average). A ranked campaign
start uses the same path (`20261222160000_ranking_begin_fast.sql`): `lumen_ranking_begin`
is also resent before every `lumen_ranking_finish`. Every other case still calls
`ranking_auto`. The history import therefore runs on enrolment, return or nickname change,
no longer at each start; points keep following the score, badge and solved-quest triggers.

Guests in the rankings, client (#1294, lot 2, `src/persistence/guest-ranking.js`).
The guest session is a second Supabase client with its own storage key
(`lumenGuestAuthV1`, `detectSessionInUrl: false`), so it never touches the account
session nor consumes a sign-in link. Nothing happens while `lumen_guest_rankings_open`
answers false (asked at most once a minute). With the switch open, a guest's ranked
attempt on the discovery quests opens it: anonymous sign-in, an empty shadow profile
(never the local progress, which stays on the device and reaches an account through
the #876 handoff) and a merge ticket (`lumenGuestMergeV1`, renewed after 7 days). #1386: before any network wait, each ranked win freezes its
command, timing and ranking counters in `lumenGuestVictoriesV1`. Reopening, reconnecting
or the 30 s wake resumes the same operation. After a failed command the delay doubles
from 30 s up to 30 min. Review holds the capture. Only a verified receipt and profile
read-back release the ranking. Old orphan captures receiving pending stop after six
spaced checks instead of two finish calls per minute indefinitely. No reconstruction
from analytics. The rankings screens read through whichever session ranks the player.
When an account signs in on the browser, it presents the ticket; a settled answer
signs the guest out locally and removes its session, ticket, queued wins and ranking
captures (a guest win not yet confirmed by the server is not carried over).
Official time of a guest (#1294, owner's test of 19/12/2026): an account learns that the
server keeps official times when it signs in (`lumen_official_time_version`); a guest
never asked, so its ranked wins were sent and stored without `timing`. The ranking was
right (the rank shown was real) but the reopened quest said « Pas encore de temps
officiel »: in production none of the 28 guest receipts carried a timing. An open guest
session is now that proof (the switch only exists on a server that already keeps official
times): the win is applied on the device and committed with its timing. When the session
opens only after the win was shown, the receipt still carries the timing and the
device's record receives the same official time. Guest wins made before this fix keep
no official time, on the device or in the guest's profile; their ranking scores are intact.
Reopened quest of a guest (#1294, same test): the list of the quest reopened from « Mon
ciel » was gated on an account (`lumenUser`) while the list itself already read through
the guest session, so a guest saw neither the list nor the rank tile. The review now asks
whichever session ranks the player (`rankingContext()`), like the result screen; the
guest's row shows under its temporary nickname, outside the podium too, in the same visit
and after a reload (the guest session is read again once the account check ends).
Places of a guest in « Mon ciel » (#1294, owner's request of 19/12): the place beside each
quest row (`lumen_my_quest_places` / `lumen_my_revised_quest_stats`) and the places of the
constellation and the Adventure (`lumen_group_ranking`, summary read) were read through the
account client only. They now go through `rankingContext()` too; these functions answer for
the current Auth session (`auth.uid()`), so a guest reads its own places, never another's.

Guest ticket across browsers (#1294, lot 3, `20261212090000_guest_signup_merge_1294.sql`).
An email signup made from a guest's browser also carries the guest's ticket
(`guestTicket`). `lumen-auth-mail` hands it, like the #876 progress seed, to the
account it has just prepared (`lumen_guest_signup_ticket_bind`, service role only:
unconfirmed account, live ticket, only its SHA-256 kept in `guest_signup_tickets`,
the newest per account, forgotten after 30 days). When that account creates its first
profile, in whichever browser confirmed, it calls `lumen_guest_merge_signup`, which
consumes the row and runs the lot 1 merge (`guest_merge_digest`, shared with
`guest_merge`, same answers). The guest browser's own claim and this one meet on the
same receipt, so either order gives one merge.

Guest merged elsewhere (owner's report of 20/12/2026). When the confirmation opens in
another browser, the guest's own browser still holds the merged anonymous session,
which the merge withdrew from the rankings for good (« Participation désactivée »,
no competitive time). Before a ranked attempt, `createGuestRanking().ensure()` asks
`lumen_guest_identity` once per restored session: `merged: true` forgets that session
(as after a claim) and a new guest, with its own pseudonym and ticket, plays on. A
guest that withdrew without a merge keeps its choice, and a failed check never blocks
the attempt (asked again next time). `guest-ranking-tests.mjs` covers the three cases.

Merge after the first check (#1371, owner's test of 30/12/2026). That check ran once per
page, before the merge: the guest signed up by email from the quest 6 invitation, the
confirmation opened in another browser merged it there about a minute later, and quests
7 and 8 still started under the merged guest (production, read-only: the run began after
the merge, the receipt was recorded, the run holds no ranking result, the account no
score for them). Now `signupTicket()` marks the ticket (`signupAt`, kept when the ticket
is renewed and across reloads, for the 30 days the server can bind it), and a ranked
start (`ensure({ranked:true})`, never the victory path) asks `lumen_guest_identity` again
at most once a minute while the mark stands; a guest whose ticket never left is still
asked once per page. Result side: a guest's « withdrawn » board asks once
(`mergedElsewhere`, through `createRankingView`) whether it is a merge; the result then
says the guest's results joined an account and offers the sign-in
(`ranking.mergedElsewhere`) instead of « Participation désactivée », and the next ranked
start plays under a new guest without asking again. A run begun under the merged guest
keeps no ranked time (nothing is re-sent or invented); a withdrawal by choice and an
unreachable answer keep the existing line. Client only, no migration.

Step-by-step activation (#1467), migration `20261229110000_progressive_activation_1467.sql`, additive,
applied on 2026-12-29 and used by no function yet: [PROGRESSIVE_ACTIVATION_1467](PROGRESSIVE_ACTIVATION_1467.md).

Types of the critical data (#1470). `types/lumen.d.ts` describes the profile, the facts of a run,
the receipts, the Supabase answers, the commercial state and the grids; `npm run types:check` compares
ten modules with it. A changed field is changed there too: [CODE_HEALTH_1456](CODE_HEALTH_1456.md).

Progress consistency audit (#1464). `scripts/progress-consistency-audit.sql` is a read-only,
bounded, counts-only comparison of victories, saved progress, rights and rankings:
[PROGRESS_CONSISTENCY_1464](PROGRESS_CONSISTENCY_1464.md).

Guest-to-account link audit (#1361). `scripts/guest-merge-audit.sql` is a read-only
report (counts only) of the merges: complete, partial, conflicts, confirmed accounts
holding a guest ticket not merged yet, and ranked guests with no link. Only a merge
receipt or a bound signup ticket is a link; a date, a nickname, a score or an IP never
is. A guest with no link keeps its pseudonym and its results until a sign-in in its own
browser presents its ticket (kept until the guest purge below). The browser suite
`guest-ranking-browser.mjs` signs an account in on the guest's browser and expects one
claim with the guest ticket, through the account client, then nothing more.

Merged results shown at the nickname (#1361, `20261221100000_guest_merge_nickname_1361.sql`).
The merge runs at the account's first profile, usually before its nickname exists, so the
scores it receives wait for one. Choosing the nickname (`set_nickname`, patched in place,
marker `1361-merged`) now gives such an account (merge receipt, ranked scores, automatic
membership open, not withdrawn) the membership a ranked victory gives, under the new
nickname: the guest's result shows at the first look, without a new ranked game. A
withdrawal and any existing membership row stay as they are; an account without a merge
receipt is unchanged. No backfill: the read-only audit of 20/12 found no merged account
left waiting.

Guest journey at the account wall (#1360, until #1365; `20261220090000_signup_funnel_1360.sql`,
contract [ANALYTICS_1360](ANALYTICS_1360.md)). The guest's own anonymous session records
the steps of the quest 6 account screen (shown, sign-up or sign-in, Google or e-mail,
request, sanitised result, resend, closed) in `lumen_commands.signup_funnel`, one row per
journey × step × category. The account, the merge and the first ranked run beyond the
wall are read from the server. The cockpit reads aggregates only
(`lumen_admin_signup_funnel_1360`). The rows are erased with the guest identity, kept 13
months at most, and stopped by the audience opt-out.

Voluntary account (#1365 / #1355, `20261221090000_voluntary_signup_1365.sql`). The
account wall after quest 6 is gone: a guest plays on under its local progress, its
victories (canonical quests included, through `lumen_commit_quest_command` on the guest
session) ranked like an account's. Nothing new is stored on a server for it: the guest
already had its anonymous session and shadow profile (#1294), and the signup seed (#876)
already carries the whole local profile, whatever its length. On the device, the
invitation keeps one key, `lumenAccountInviteV1` (`{at, source}`, the last spontaneous
invitation, for the 72 hours between two), and the Défis screen one session key,
`lumenAuthReturnV1` (`{target:'daily', at}`, an hour at most, used once after the
sign-in, removed when the account screen is closed). Measure: two steps are added to the
closed lists of #1360 (`invite_shown`, `invite_continue`, with the origin of the
invitation), and the provenance travels with `cta_signup` / `cta_signin`. The cockpit
reads `lumen_admin_voluntary_signup_1365` (aggregates only, same capability, same
internal-account filter): the guests who won quest 6 before and after the first
invitation, on the same number of days, and the unique active players, a merged guest
counted as its account.

Guest journeys (#1504, `20261226090000_guest_journeys_1504.sql`, contract
[ANALYTICS_1504](ANALYTICS_1504.md)). The device keeps the last known state of a guest's
journey and attempts under one key, `lumenJourneyV1` (measurement only: never read by
the game, never merged into a save, dropped at sign-in and by the audience opt-out), and
sends it through the guest's own session with `lumen_guest_journey_sync`, idempotent by
revision. Tables `lumen_commands.guest_journeys` and `guest_attempts`, erased with the guest
identity. The cockpit reads `lumen_admin_guest_journeys_1504` and
`lumen_admin_guest_journey_1504`. No guest session is ever opened in an automated browser
(#1503).

Health of the last version (#1459, #1460, `20261229100000_release_health_1459.sql`, contract
[OBSERVABILITY_946](OBSERVABILITY_946.md)): bounded aggregates over existing records, no new player
data. `lumen_ops.app_build()` is the one reader of the version label sent by the clients.
Restoration episodes (#1550, `20261229160000_restoration_episodes_1550.sql`, same contract): incident
signature `restoration`, counting players and not events. Read-only on player data, not applied yet.

Emergency pauses (#1458, `20261229090000_module_pauses_1458.sql`, contract
[MODULE_PAUSES_1458](MODULE_PAUSES_1458.md)). The device keeps `lumenModulePausesV1`, the last known
list of paused modules, for a day at most; it is configuration, not player data: never saved to the
cloud, merged or restored. A pause holds no command: outboxes, ranked results, purchases and
entitlements keep their calls.

First arrival (#1507, `20261227090000_acquisition_1507.sql`, contract
[ACQUISITION_1507](ACQUISITION_1507.md)). The device keeps one record, `lumenAcquisitionV1`
(measurement only, noted before anything else writes; dropped by the audience opt-out), sent
once with `lumen_acquisition_first_touch` when a guest or an account of less than 48 hours
exists. Table `lumen_commands.acquisition_sources`, one row per identity, first answer kept;
a trigger on `guest_merges` moves it to a **new** account and never blocks the merge. The
cockpit reads `lumen_admin_acquisition_1507` (aggregates only). `lumenPendingLinkV1` keeps the
challenge or invitation opened before an installation, seven days, read once.

Challenge invitation (#1380). After two moments of pride, the result screen proposes
« Et si tu défiais un ami ? »: the first complete constellation, then the first mastery at
the first attempt on another grid once a constellation is complete. The choice of moment
lives in `src/ui/challenge-invite.js`. « Défier un ami » runs the existing « Défier »
journey (#18, #889): its eligibility, its creation RPC and its share dialog are unchanged.
Nothing is created or sent by itself. No server table, column, RPC or event is added. On the device, one key holds the state:
`lumenChallengeInviteV1` (`{at, moments:{first_constellation|first_mastery:{at, quest}}}`).
It records each moment used and the grid it was shown on, plus the last invitation, which
sets the seven days between two. It is never synchronised and never read by an account.
The invitation waits for the end of the celebration (`lumen:celebration-end`) and the
account invitation of the same victory. It is never shown over another dialog. The name
and share dialogs of « Défier » now sit above a constellation or Adventure celebration;
they used to open underneath it.

Friends window (#1402). « Lumen, c’est plus sympa entre amis ! » invites a player to show
the game to a friend through the existing « Partager Lumen » journey (#779): a generic
share, no challenge, no imposed grid, no account. The native sheet opens only after the tap;
without it, the existing dialog offers « Copier le lien ». French shares the page with a
playable grid (`/jeu-de-logique/`), EN/ES their discovery page (`friendsPageFor`), with
the `player_invite` campaign. The rules live in `src/ui/friends-share.js`: from the second
complete constellation, in a second session or later, on a result screen once its
celebration is over, only when « Défier un ami » has no moment for that victory, never
within seven days of the challenge invitation (`lumenChallengeInviteV1.at`) or of the
Google Play review card (`lumenStoreReviewV1.askedAt`), and neither of them, nor the push
offer, follows it in the same visit. No server table, column, RPC or event is added. On the
device, `lumenFriendsShareV1` (`{v, firstSession, shownAt, shownSession}`) and the visit
marker `lumenFriendsShareSessionV1` (sessionStorage); QA sessions use their `lumenQa`
copies. `shownAt` is written before the window opens: at most one automatic display per
installation. Never synchronised, never read by an account, not player progress.

Guest retention (#1294, lot 3, `20261212100000_guest_purge_1294.sql`). A daily pg_cron
pass (`lumen-guest-purge`, 04:23 UTC, 25 identities at most) erases anonymous Auth
identities inactive for 90 days (latest of creation, sign-in and ranked run) or
claimed by an account more than 30 days ago: Lumen data through
`lumen_privacy.erase_account` (same actor inference as `lumen_self_erase`), then the
Auth user. An identity the erasure review refuses is skipped with a warning and left
for a person. Accounts are never selected. The Supabase project is shared with other
applications, so the pass only considers identities Lumen knows
(`lumen_commands.guest_identity_known`: a cloud profile, a pseudonym, a ranked run or
score, a ticket or a merge receipt); an anonymous identity with nothing in Lumen is
never erased, whatever its age. The pass does nothing while
`guest_rankings` is closed; the 90 days are a proposal to validate before opening.

For an existing account, an unowned browser with no acquired guest facts must
not compare its default three-shard reserve or current catalogue origin against
the account's confirmed wallet and historical origin. `guestNeedsReconciliation`
ignores those defaults and empty daily containers when all acquisition maps/counters are empty;
all other fields still pass conservative coverage. Exact guest originals remain
archived before installation. Actual guest earnings, spending, performances,
authority revisions and unclassified evidence retain the previous safeguards.
New-account initialization still uses the complete guest seed and net balance.

`ensureAttemptStarted` writes a performance-map entry on the first gesture,
before any victory: quest index plus qualification day/timestamp. The shared
`isAttemptStartPerformance` recognizes only that exact validated shape; rewards,
times, badges, attempts and unknown fields are never classified as start-only.
An otherwise unacquired guest may restore an existing account despite these
markers. Keep the full original guest snapshot and a verified active-attempt
backup before installation; never copy the guest timestamps into the account's
cooldown or manufacture a qualified result. A failed attempt backup blocks the
installation and leaves both account and guest data intact.
Genuine guest conflicts emit the existing bounded `hydration_reconciliation`
event at `guest_reconciliation`, including its fixed reason/domain and only
known field names (otherwise `unknown_field`), without profile contents.

`guest-account.js` distinguishes an unowned guest from a signed-out account cache. Before first authenticated I/O, preserve and read back the exact guest snapshot under `lumenGuestBeforeAccount_<accountId>` (additional versions retain subsequent offline play). Initialize a missing cloud profile from the whole validated guest snapshot, including net currency, earned badges and compatibility access; use a fresh seed only for another account’s cache. Existing cloud achievements must cover the guest, or the existing conservative reconciler must succeed before installation. Recheck the latest local bytes immediately before installation: achievements earned during initialization/daily I/O must also be covered, or remain pending with the live attempt preserved. Conflicting receipts/balances stay pending with both originals preserved; never infer money, copy another account, or erase guest achievements. Initial creation remains atomic and read-back verified; no duplicate victory commands are emitted. Failed backup, offline initialization, read-back or account switch cannot install an empty profile.

Profile loading and account switch on one device (#711, #789): `updateAccountSwitchHold` covers the game with « Chargement de ton ciel… » until the current account’s profile is installed. This covers both a different local owner and a missing cache on a fresh device. Once Auth resolves to the stored owner, a valid cache can remain visible while normal synchronization continues. Offline, continuation additionally requires the existing verified offline owner record. Without that cache, the hold displays the offline state. After a failure or a 15-second wait, the hold offers « Réessayer » through the existing retry path and « Diagnostic ». The timeout changes the display while the current hydration may still finish. After an explicit sign-out (`signOutExplicitly`, flag `lumenSignedOutNeutralV1`, cleared at the next sign-in), a neutral « Tu es déconnecté » screen replaces the last account's cache view, which stays stored and is never erased. Expired sessions, offline play and first-time guests are not flagged. A failed hydration now reports to `lumen_record_sync_health` its fine reason (fixed vocabulary, e.g. `storage_quota`, `backup_unverified`) and its stage in `outcome` (fixed stage list, migration `20261115160000_sync_health_stage_outcome.sql`); anything else is stored as `unknown`, never free text. The account switch hold offers « Diagnostic » after a failure, opening the existing local diagnostic above it. While a switch is pending, `lumenAccountSwitchHoldV1` (sessionStorage) keeps the hold up across a reload (« Réessayer »): the external `account-switch-boot.js` at the top of `<body>` shows it from the first paint for a pending switch, stored session or recognized auth return, so the previous account's grid never flashes. The mark is cleared when the account is installed or on explicit sign-out. A guest becoming an account (no previous owner) keeps its existing claim and backup flow behind the loading screen. An outbox inspection interrupted by the session change (`SESSION_CHANGED`) is transient and no longer reported as a local storage failure. Reproduction (synthetic multi-account server, 800 ms per RPC): before the fix, B saw A's progress for about 5 s, and indefinitely if B's load failed; data never crossed accounts and A's pending victory stayed durable and was credited to A only. Before installing the new owner, the previous local profile (`lumenBeforeAccountSwitch_<time>`) and board (`lumenBeforeAccountSwitchAttempt_<time>`) are preserved through `preserveRecoverySnapshot`: an identical verified copy is reused, and when the localStorage quota is full the copy is written and read back in the IndexedDB store `lumenCloudRecoveryV1` instead; if neither can be verified the switch stays held. Older copies are never deleted automatically (player-controlled archiving only). The hold's « Diagnostic » shows the copyable report inside the hold card.

Opening without a way out (#1343): the buttons of the hold are wired by `game-screen.js`. When the shell itself cannot run (a module refused by the hosting filter, an error while it starts, a load that never ends), nothing used to change on « Ton ciel s’éveille… ». `account-switch-boot.js`, a plain script loaded before everything else, now watches the start: `main.js` calls `window.lumenBoot.begin()` once the modules are loaded and `window.lumenBoot.started()` once `startGameScreen` returned. A load error of the module entry point, an error thrown from `/src/` (vendor scripts excluded) before that, or 30 s without a start show the failure card on the hold, for a guest too: « Réessayer » reloads, « Réparer l’application » deletes the `lumen-assets-*` caches then reloads (never `localStorage`, the session, the service worker registration or its push subscription), and the technical detail gives the build, the error and the HTTP status the host answers for `/src/main.js` and `/src/ui/game-screen.js`. The card needs no module, no translation file and no network answer (its three languages are inline); a shell that starts after a slow-start card gets the hold back as it was.

### Signup confirmation and the mail service (#814)

Email/password signup uses the Lumen-only `lumen-auth-mail` function. The
client shows the confirmation panel after HTTP success with an explicit
acceptance response. HTTP 429 keeps the form available with rate-limit
feedback. Network and provider failures use generic copy without the address
or the provider response. The pending submission stays single-flight through
view changes. Acceptance creates no client session and does not authorize
progression writes. The existing server limiter governs mail requests.


## LUMEN V2 shell behind LUMEN Lab (#1081, #1087)

The V2 shell (`ui/v2-shell.js`) is presentation only. It renders under a fresh
`lumen_ux_v2_access()` grant and the account-scoped Lab preference
(`lumenUxVariantV1:<owner>`, local storage, no cloud field). It never writes
progress, rewards, entitlements or attempts; its tabs click the existing V1 entry
points. Capability holders re-read the grant at safe points (boot, Mon espace,
return to the foreground) at most every 5 minutes; other accounts make no request.
A denial, sign-out, account change or offline event renders V1 again. The V2 Mon
ciel overview (`ui/v2-sky.js`) reads the same catalogue model, `celestialScope`
progress and access decisions as V1 and writes nothing. Compétition V2 (#1101 §8, `20261129120420_competition_paged_rankings_v2.sql`)
reads existing adventure totals, exact-revision quest scores, daily runs and final
weekly standings through the additive authenticated `lumen_competition_ranking`
RPC. Since #1115 lot 5 (`20261201120000_competition_account_guard_1115.sql`) it only
requires a signed-in, non-anonymous Auth session: the former `lumen_ux_v2_access()`
authority (`ux_v2_public` switch or private capability) no longer gates rankings, so
turning that switch off cannot cut them for everyone. Browser preference and user
metadata still grant nothing; an anonymous session is denied (`42501`). #1115 lot 6
(`20261201130000_ux_v2_switch_frozen_1115.sql`) then freezes the two legacy RPCs kept
for cached clients: `lumen_ux_v2_public()` always answers true and
`lumen_ux_v2_access()` only checks a signed-in, non-anonymous session; the
`ux_v2_public` / `ux_preview` flags and the `ux_v2_preview` capability are inert
(kept, never read). No cohort or existing V1 RPC is modified. Then at most 50 real
participants per page, accepted friends only where supported,
no player IDs or private profiles, no score/progression/reward writer. Podium,
personal position and full pages share this source, including the existing trophy
entry. Historical general ranks and the caller's friends rank retain their frozen
authority; pagination positions remain distinct. V1 keeps its original sources
and Echoes. The earlier adventure-friends RPC remains bounded to 50 rows for V1.
The V2 constellation detail (#1101,
`20261129100000_quest_personal_places_1101.sql`) reads the caller's own `place`
from `ranking_quest_points` for one constellation: `{questId: place}`, at most 50
entries, never another player, `authenticated` only, once per constellation and
5 minutes; the best time shown beside it is the local official record of the current
grid revision, so both can differ. V2 notifications store the ids set aside in the
existing local key `lumenSocialNotificationsV1:<owner>` (`dismissed`, bounded,
pruned to live events); no server state, and the underlying requests or
challenges are left untouched. #1415: an answer to one of the player's reports becomes a `report-reply`
notification derived from the existing « Mes signalements » summary (`lumen_my_feedback`,
`p_summary`, which now also returns `latest_answer_at`); its id carries that date, nothing
new is stored and no other call is made. The account-button dot is removed. #1416 adds `history` to the same key: a copy (id, kind,
text, date, target) of each notification that left the active list, at most 50 for
30 days, never counted on the bell, removed on explicit sign-out for that account and
by the device erasure (every `lumen*` key). Owner decision: on the device only.
The Jouer V2 home adds two local, per-account and per-day marks next to
`lumenDailyDoneV1`: `lumenDailyStartedV1` and `lumenDailyRankV1` (the general-board
place last shown with the result). They are presentation hints only, never sent,
and the daily screens keep reading the server for the official attempt.


V2 daily play adapts the unchanged attempt engine to local owner/day/mode slots:
`lumenActiveAttemptV1:daily:<owner>:<day>:official|training|archive`. The owner is
captured before play; a read-back verifies isolated writes. Official, training
and Premium historical replay cannot replace the paused campaign's original
`lumenActiveAttemptV1` evidence. The existing erasure prefix covers these slots;
no cloud profile field or save migration is added. `dailyScope=v2` restores the
same isolation after reload without granting a Lab capability. Read-only visits
to a result/week/ranking never hand off or start an attempt. See the
[Compétition daily contract](DAILY_CHALLENGE.md#compétition-v2--1081--1101-8).

## Account language preference (#1021)

The Lumen locale selector keeps guest choices in the existing device key
`lumen.locale`. Once signed in, a selected mode is cached by account ID and
synchronised in Supabase Auth user metadata under `lumen_locale`. The metadata
has a supported mode and a logical timestamp derived from the device clock.
The automatic mode follows each device independently. An older session value
cannot replace a newer local pending choice, and an account transition reads
only the active owner's cache. Existing unsynchronised device choices remain
the local fallback for accounts without a recorded choice.

Reads use the existing Auth session, with no new RPC, poll, table or migration.
Explicit changes use one Auth update per saved choice, with consecutive pending
choices coalesced and failed offline changes retried at a network or Auth event.
The metadata is user-editable and serves only as presentation data. It conveys no
authorization and is separate from progress, profile reconciliation and receipts.
Clock skew can affect conflict ordering if two offline devices edit the same
preference before reconnecting. The selector remains available to restore the
desired choice.

## Cloud persistence contract

V2 is the shipped interface (#1109): it is selected before the first frame (since
#1115 lot 4 without any constant, the Video Studio preview included), for guests and
accounts, online or offline. The client no longer reads `lumen_ux_v2_public()`; the
operator flag `ux_v2_public` still feeds only the server-owned authenticated ranking
gate (`lumen_ux_v2_access`), and anonymous sessions gain no ranking permission. A
return to V1 is an exact-SHA restoration of an earlier build, never a
network or flag consequence. Selection stores nothing in saves or the cloud profile.
The tab-local `lumenV2AttemptViewV1` marker stores only owner/quest/attempt identity
to retain presentation for that same paused run (private Lab path only); it contains
no board, clock, progress, reward or receipt and never authorizes access. A run
created before the update opens unchanged (same attempt, board, clock, pause) in V2. See [activation and rollback](LUMEN_V2_QA.md#mise-en-service-publique-1109).

The dated acquisition flow keeps its guest challenge receipt outside the
cloud profile and adventure progress. The existing authentication hydration
still verifies the destination owner before trying a claim. A branded signup
may resume through a server-side binding to the new confirmed account.
The guest receipt can write only the daily ranking row, after verification
and under its account and date locks. See
[guest Daily Challenge attempts](DAILY_CHALLENGE.md#tentative-invitée-depuis-un-lien-daté).

Adventure ranking #974 uses the owner-approved 20/50/30 scale. Derived quest
points read the existing official time and durable badge authorities, including
reset precedence; no snapshot, receipt, badge, currency or entitlement is rewritten.
The additive score migration rebuilds only private ranking aggregates and keeps
their existing erasure/export rules. [Ranking provenance and rollout](HIGHSCORE_ROLLOUT.md#classement-général-par-aventure-974)
defines legacy/canonical badge sources, unknown history, concurrent updates and
rollback. Restoration and pending command rules remain unchanged.

Chapter ranking #1417 is read on demand, never stored: `lumen_group_ranking` with
`p_kind='chapter'` sums, per player, the adventure totals of the adventures of that
chapter (`lumen_commands.chapter_ranking`, chapter taken from the adventure id by
`lumen_commands.chapter_of_adventure`, mirrored in `scripts/chapter-ranking-tests.mjs`).
Adventure totals are already sums of quest points, so no quest is counted twice; places
and ties follow the adventure ranking. Quest validation writes nothing more. Mon ciel
reads a chapter's place once a minute at most (`createAdventurePosition`, kind
`chapter`) and only for a started, open chapter.

Private push rehearsal (#1034) stores only separate delivery reservations in
`lumen_commands.push_test_dispatches`, with RLS, account erasure and seven-day
retention. The server-only `daily_push_preview` capability gates enrollment and
is revalidated with consent before test/reminder delivery. A test never consumes
the reminder ledger or writes campaign, wallet, purchases or entitlements.
The [push contract](DAILY_PUSH_1032.md) defines the one-time authorization and
owner-only commissioning procedure; global availability remains off by default.

Daily-challenge weekly aggregates and recap watermarks (#1015) live in private
`lumen_commands.daily_week_standings`, `daily_week_friends`, `daily_week_finalized`
and `daily_recap_seen`. They derive from official daily results and grant no
campaign rewards. The erasure policy removes both ownership and membership in
weekly friends rows. Their materialization and once-per-account claim follow
the [daily challenge contract](DAILY_CHALLENGE.md#6-quater-classement-à-points-et-récapitulatifs-1015).

The [critical-alert contract](OBSERVABILITY_946.md#alertes-critiques-947) reads existing sync observations and the payment access projection, and records only operational incident summaries.

The [health cockpit and digest contract](OBSERVABILITY_946.md#cockpit-de-santé-et-bilan-quotidien-949) defines a capability-gated read projection and a daily entry in the existing delivery queue. The reporting reads authoritative account and payment data without mutating profiles, purchases or entitlements.

The [performance monitoring contract](OBSERVABILITY_946.md#détection-des-régressions-948) documents a separate opt-in measurement store, retention, and aggregated administration. It uses no save or purchase write paths.

Monitoring thresholds (#947/#948, migration `20261124130000_monitor_settings_947_948.sql`) live in the single-row table `lumen_ops.monitor_settings` (hydration active window, performance floor, ratio and recent period, CHECK-bounded), readable and partially updatable only through the capability-gated `lumen_admin_monitor_settings()` / `lumen_admin_set_monitor_settings(...)`. It holds no player data and is not part of erasure. Observation keeps reading the same sources; performance is compared by period with a confidence level ([runbook](OBSERVABILITY_946.md#réglages-sans-redéploiement-947948)).

Silent devices (#1516, migration `20261227120000_silent_device_incidents_1516.sql`): `monitor_settings`
gains `outbox_active_hours` (72). `lumen_ops.silent_accounts()` returns counts and dates only of the
accounts whose last known failure is older than its window; `health_snapshot` exposes them as `silent`.
Read-only on player data; no client role can call it.

The [admin activity mail contract](OBSERVABILITY_946.md#notifications-dactivité-950) describes the read-only projection of Auth and commerce events and its separate delivery queue.

### Ranking finish diagnostics (#962)

`lumen_commands.ranking_finish` keeps SQLSTATE `22023` for its existing
invalid-input and evidence gates. Fixed reason messages identify the guard
without exposing arguments, player IDs or scores. A missing victory receipt
still returns `pending`. Only the existing receipt-backed admission path can
publish a score. Timing, assistance, idempotence and revision checks are
unchanged. Use the new reason distribution to investigate client behavior.
### Google Play review navigation (#796)

`lumen_commands.play_review_access_events` is private. A database operator
appends a grant with an expiry or a revocation for an Auth user. The latest
event is authoritative. Each event records the database role and time.
Lumen account erasure removes the event history for that user and prevents a
later grant from resurrecting it. See [Play operations](../android/PLAY.md#accès-à-la-revue-google-play-796).

`lumen_can_use_play_review` compares the expected account with `auth.uid()`
and returns one boolean. The map reads it online, after profile and entitlement
verification, and again on selection. It discards responses from an earlier
account, client or hydration generation. The grant stays in memory and affects
only quest prerequisites in the map. It never participates in a profile
snapshot, entitlement, command receipt or merge.

Locally suspended review attempts retain the existing attempt envelope in
account- and quest-scoped storage. They carry game state only and use the
normal grid and reset-revision checks on resume. Local Lumen erasure removes
those attempts. Navigation-only boards stay in memory until a real attempt
starts. Victory and ranking use the existing paths.

### Historical guest hydration and Wallet authority (#801)

After Wallet activation, the profile CAS retains the verified cloud projection
of `shards`, `walletRevision` and `daily` exactly. The SQL snapshot trigger
checks all three fields, including when the request uses the digest CAS. The
guest merge may still recover compatible achievements with verified read-back.
Missing empty `daily.dates` and `daily.rewards` containers carry no history.
A local date or reward that the cloud cannot cover keeps the original
snapshots pending. Hydration reads daily history without projecting it through
CAS for an active Wallet. The legacy daily write remains available before
activation.

An unresolved Wallet hold leaves the guest snapshot and account-scoped outboxes
intact and shows « Historique à vérifier » in the account loading screen.
The exact Wallet command refusal (SQLSTATE `22023`) has a fixed diagnostic
distinct from stale CAS. Recovery of an owned cache still uses the existing
operation ID, exact receipt and current-profile read-back rules. Account
ownership and readiness require the existing verified installation.

Guest acquisition recovery (#801, diagnostic +665). When the conservative
guest merge is held (`mutable_balance`, `wallet_daily_divergence`,
`wallet_command_required`, CAS conflict, reward conflict), hydration hands the
unchanged guest bytes to the existing `lumen_reconcile_acquisitions` RPC
(`positive-acquisitions-v1`). The server unions badges, stars, completed quests
and records, keeps the XP maximum, and leaves `shards`, `walletRevision`,
`daily`, receipts and command cursors exactly as stored. It archives both
sources by digest. The client sends no balance and no CAS on this path. It
installs only the re-read server profile, then takes ownership. Local balances
and daily dates the server does not adopt stay in `lumenGuestBeforeAccount_*`,
`lumenBeforeCloudReconcileLocal_*` and the server source archive. An ownerless
cache that carries `walletRevision` or `legacyVictoryRevision` belonged to an
account and is never merged into another one; it stays held. A refused or
unavailable recovery keeps every copy, records `acquisition_recovery_pending`
and keeps « Historique à vérifier ». No migration is involved.

### E-mail links and password recovery (#820)

A native Supabase redirect (`#access_token…&type=…` or `#error…`) is read
before the Auth SDK starts; its error parameters are removed from the address.
A branded `lumen_confirm` link is removed before `verifyOtp`. One verdict is
emitted once Auth is known: success only after verification, and the action
follows the real session. A verified sign-up uses the session supplied by
`verifyOtp` to start normal profile hydration unless a newer Auth event has
changed the account (#1037). The neutral hold exposes its usual retry after
15 seconds and records one local `profile_hold_timeout` with session state flags.
A fresh account profile carries the current sky-history version and empty
daily and challenge records. The first load uses the same defaults.
A verified recovery link marks the recovery
pending, which keeps hydration paused until the new password is saved. The
recovery request counts as sent only on the endpoint's `{ok:true}` contract;
429, 5xx, invalid JSON and network failures have their own copy, identical for
known and unknown addresses. Password update errors map to bounded reasons and
never show the provider message. Tokens and addresses never enter diagnostics.

A recovery link opens a dedicated screen (`ui/password-recovery.js`, dialog
`#passwordRecovery`), never the sign-in form or the account menu. While the
link is checked it shows a neutral « Vérification de ton lien… » state (20 s
watchdog, then « Vérification impossible »). The form is bound to the account
whose recovery session opened it: no session, an account change or an expired
session (`session_expired`, 401/403) ends on « Ce lien n’est plus actif » with a
new-link action, and `updateUser` is not called for another account. Mismatched
entries and provider rules (weak/same password, network) keep the form.
Submission is single-flight. « Mot de passe modifié ! » appears only after
`updateUser` succeeded; the page does not reload until the player chooses
« Continuer mon aventure » (reload resumes the hydration held by recovery) or
« Se connecter » when no session remains. The 20/11/2026 field test (three
recovery sessions in three minutes, then a password sign-in) matched the former
immediate `location.reload()` that hid the success.

A native link captured by an already open Lumen window (installed app, PWA link
capturing) changes only the fragment: no navigation happens, so neither the boot
reader nor the SDK sees `#access_token`. A `hashchange` carrying an auth result
reloads the page once, which then follows the normal native-link path.

### Installed app first opening (#832)

iOS can give the home-screen app storage separate from Safari. When an installed
app opens on storage with no progress, owner, session or recovery copy (the
first-visit claim), it first offers « J’ai déjà joué — Retrouver ma progression »
(sign-in) and « Commencer une nouvelle aventure » (confirmed, then the usual
welcome). No anonymous Safari data is imported or promised. An iOS guest sees a
non-blocking warning before installing. Progress ownership and hydration rules
are unchanged.

### Retirement of player currency (#803, #806)

New hint and verification actions record assistance on the existing attempt
and use its official-time score. They create no Wallet reservation, receipt
or RPC. Historical pending requests still replay under their original owner,
operation ID and receipt rules. Stored `shards`, `walletRevision` and `daily`
remain intact, including for guest migration, wallet activation on old saves,
snapshot comparison and command recovery. The #801 guard still compares the
verified projection in full.

Older clients and existing SQL victory writers still update the hidden
compatibility ledger. The current client exposes no balance or currency reward,
and its local victory projection keeps the historical balance. Removing those
server writers or dropping their schema would require a separately validated
cutover preserving old receipts and in-flight clients. This release has no
Supabase migration or activation step.

### Competition (#638/#647)

The follow-up `20261111060216_highscore_victory.sql` returns Top 3, personal position
and the real participant total over the complete deterministic ranking. Canonical
profile names are unique after trim/case folding (3–20 characters); legacy
collisions retain their names until progressive resolution. No UUID is public.
Historical import is dry-run by default, zero penalty and minimum-only for certain
grid identities. Private per-batch backups use the erasure inventory and conditional
rollback. It never writes badges, progression or Wallet state. Automatic publishing
and historical import have separate closed activation gates. See the
[activation and restoration runbook](HIGHSCORE_ROLLOUT.md).
The old API deleted opposition even without a run. Existing Lumen accounts
without active membership are conservatively protected in a one-time frozen
cohort; only an explicit account action can rejoin them. Newly created accounts
remain eligible for automatic participation, including after migration replay.

`persistence/ranking.js` durably stages new version-1 captures separately from
progression, keyed by authenticated owner + exact victory operation ID. The
attempt restores hint/verify/guided counts; old attempts never acquire ranking
eligibility by inference. Capture precedes the victory write. Reconnect resends
the original start/counts, guards owner/client changes and retains unconfirmed
entries. Missing competition APIs never block a victory.

Private `ranking_control` records activation; `ranking_runs` reserves one
eligible start per owner/grid/revision per fifteen minutes under a transaction
advisory lock. Delayed submissions retain their original immutable start.
`ranking_finish` requires the exact canonical/historical victory receipt and
matching quest/start/hint facts. It computes penalties and retains the lower
admitted score. Nonqualifying badge runs cannot enter competition. Historical
minima follow the separately gated, revision-safe import above. Elapsed time and aid counts remain client assertions,
checked for bounds, consistency and wall time; this is not tamper-proof timing.

Ranking queue isolation (#775): a failed capture remains byte-for-byte pending,
but does not prevent independent later captures from reaching their own server
receipts. A partially failed flush still reports failure and includes successful
operation results for the current victory view. Reconnect/timer refreshes never
show an old board while that view's capture remains pending. Version-1 attempts
derive `hintUsed` from their own persisted hint counter, never a previous grid's
UI flag; old unversioned attempts retain their historical fallback. Existing
inconsistent receipts are preserved, not repaired or requalified by the client.

Permanent ranking refusals (#962) apply when `lumen_ranking_finish` returns a #977 reason that describes the stored receipt itself:
- `invalid_counts`, `retry_counts_mismatch`;
- `quest_mismatch`, `facts_missing`, `started_at_mismatch`;
- `hint_flag_mismatch`, `assistance_flag_mismatch`;
- `invalid_official_timing`, `official_counts_mismatch`.

Such a capture is moved to `lumenRankingObsoleteV1:` (kept, never deleted) and is no longer replayed at every sync. The view treats it like `ineligible`.

`seconds_out_of_range`, `run_missing` and network errors stay pending as before. Server validation is unchanged.

Production evidence (22 November 2026): one capture from 15 November, recorded before #777, carried `hintUsed=true` while its official timing counted zero hints. Its account was refused 250 times a day with `hint_flag_mismatch`.

Captures for a non-participating account (#962) are archived when `lumen_ranking_finish` answers `membership_required`, as withdrawal already does. Before this, they stayed pending and were resent at every 30-second queue refresh. On 22 November 2026 one such account replayed 133 captures, about 4.4 finish calls a second, 33,935 calls in 16 hours.

Both terminal answers are also remembered for the page lifetime (#962). On 22 November 2026 a device on the fixed build still resent its refused capture at every refresh although the client logic was verified with the real supabase-js error; the archive write most likely failed on that device (e.g. storage full). The refusal is now sent at most once per page load; the capture stays pending in storage and is never deleted.

`lumen.profiles` owns the canonical unique nickname and durable ranking opposition;
`ranking_members` owns public participation. Automatic participation is server-gated
by the published information boundary, never inferred from reconnect.
Only nickname/place/time/penalty/own-row/virtual flags leave the board RPC; no
account ID/email. Opt-out deletes public scores and membership while retaining profile opposition; minimal private
runs retain cooldown/idempotence until Lumen erasure. The privacy inventory,
rights export and anti-resurrection guards cover all four new tables. No
progression/reward/Wallet writer is added.

`20261110190629_grid_ranking.sql` is prepared, transactional and requires separate
production authorization after the existing privacy engine. Rollback withdraws
ranking API grants and the client; retain records/guards rather than deleting
archives or restoring erased data. A new registered quest works automatically;
virtual targets can be calibrated using `ranking-reference-fixtures.mjs` during
catalogue publication. Existing clients/saves retain their contracts.

Grid revision #640 deliberately preserves earned completion, badges, records,
currency, stars and entitlements under their existing stable quest IDs. It does
not delete local facts and then allow cloud copies to resurrect them. Records
remain historical all-time quest records across this revision, not measured
completion times for the harder grid; they must not calibrate its difficulty.
Replays retain the existing exactly-once reward policy. No profile schema,
access-origin cohort or reward allowlist changes; no production SQL runs.

Only the device-local active attempt gains `gridRevision` (missing means 0).
The runtime quest's explicit replacement revision is 1; other quests remain 0.
Attempt restore requires an exact revision match as well as quest/mode, including
same-size replacements and downgrades. Before replacing a stale local board,
the engine preserves and reads back its original bytes under
`lumenActiveAttemptV1:grid-archive:<attemptId>:<revision>`. An archive collision
or write/quota failure blocks replacement. Canonical account restoration rejects
the obsolete attempt; existing account-switch preservation remains in force.
Fresh device restores cloud achievements normally and starts an empty current
grid. An old offline client's eventual earned facts follow existing cloud merge
rules and cannot inject its active board into a new grid. Pending commands and
their frozen facts/receipts are not rewritten. Rollback restores original grid
sources and rejects a revision-1 active board instead of reinterpreting it.
Worker cache v16 precaches the complete module/JSON graph before activation,
including the replacement manifest; old complete shells remain available until
the new shell is complete. See [grid revision audit](GRID_CATALOG.md#logical-difficulty-and-explicit-grid-revisions-640).

Social challenge rows separately gain server-owned `grid_revision`, default 0
for historical rows/old clients. The additive prepared migration
`20261108061843_logical_grid_challenge_revision.sql` adds a v2 creation RPC that
atomically validates the explicit Adventure 5–8 revision-1 scope and delegates
identity/name/first-play/allowlisting to the existing RPC. Versioned get/list
wrappers expose the revision in addition to already privacy-filtered fields;
old canonical get/list endpoints show revision 0 only. Versioned start/finish
require the exact stored revision before delegating to the established private
one-shot implementations, whose direct API grants are revoked. Old writers
reject revision-1 challenges without consuming an attempt or comparing a result.
Unversioned challenges resolve to original grids; revision-1 challenges
resolve to the replacement. Unknown revisions fail closed. New clients never
fallback to revision-0 creation after an unavailable/ambiguous v2 call. No reward
or campaign write is introduced. Activation order for a later authorized release:
apply and verify this additive migration first, then the complete frontend;
keep both grid revisions for old/offline links and clients. Until separately
authorized, the migration is only exercised against disposable test databases.
The existing preparation-only erasure migration also reviews `grid_revision`
as non-identifying, non-null integer metadata. Unknown social fields and altered
revision types still block erasure. Its current-schema fixture verifies that
anonymization removes the sender but retains the exact puzzle revision. This
compatibility edit does not authorize installing or activating account erasure.
If that private erasure review is already installed, the grid migration invokes
its read-only schema review and fails atomically on incompatibility; it never
silently replaces an independently activated privacy contract.

Support capture budgeting preserves the complete current typed projection and
only adds optional owner-bound checkpoints within the existing server size limit.
The budget uses `jsonb::text` bytes, reserving existing incident/counter metadata;
an oversized current projection fails explicitly. This never deletes originals,
changes a gameplay writer, retires a pending command or relaxes server validation.
See [temporary assistance](SUPPORT_574.md#capture-size-follow-up-6-november-2026).

Pending result recovery: the bounded command scheduler also retries the exact
durable victory displayed on the current result sheet, including canonical
quests whose active board intentionally blocks background outbox replay.
Automatic foreground retry requires the same owner/client/attempt/reset, a
verified clean profile, no active writer, visible online state and no Auth or
password-recovery hold. It inspects the owning outbox and retries only the exact
retryable operation; Auth/review holds are never cleared automatically. The
result stays visible and frozen facts remain the command source. Canonical
foreground refusals retain the same retry policy metadata as historical ones.
Victory failures map to existing optional diagnostic codes/stages/kinds;
no raw provider error, operation ID or profile enters that stream. No SQL,
reward, currency, receipt, entitlement or guest-save schema changes.

### Requested account erasure (prepared, not deployed)

P0 consolidation: the private policy now recognizes current optional diagnostics,
command metadata and support tables. `scope_predicate` owns indirect attribution;
`install_guards` registers the reviewed tables only. Support audit's private
`privacy_owner_id` is derived from server cases, retained through case expiry,
excluded from rights export and deleted by erasure/seven-day audit retention.
Unattributable old audit references fail closed pending review. No gameplay
profile, reward, wallet or reconciliation rule changes. See
[the comparative audit](PRIVACY_P0_CONSOLIDATION.md).

`20261022160212_lumen_account_erasure.sql` is the operator-verified exception
to durable Lumen restoration: requested erasure removes that player's Lumen
data, receipts and recovery copies atomically, preserving shared Auth and other
applications. Private scope review rejects ambiguous actors/schema changes.
Social challenges lose sender identity while other participants survive.
Private pseudonymous fingerprints and INSERT/UPDATE guards prevent old clients
and JWTs from recreating erased data; READ COMMITTED is required. No browser
request automatically executes erasure or clears local stores. Other players'
restoration, rewards and pending intentions keep their existing contracts.
See `ACCOUNT_DELETION_RUNBOOK.md` for access, locking, reenrollment, proposed
barrier retention and provider/backups limits. Separate production authorization
and verified SQL CI are required before applying this migration.
Celestial UX (#575/#519) is a read-only projection. `ui/celestial-progress.js`
captures scope completion and eligible badge counts before a victory, compares
them only after the existing confirmed outcome, and never writes a profile.
`celestial-effects.js` seeds bounded decorative SVG dust by stable identity;
`celestial-celebration.js` reuses the result sheet. Completion events and mastery
pulses exist only in memory, scoped to the current owner and catalogue membership.
No new cloud/local field, RPC, receipt, ledger, entitlement or migration is added.
Hydration/read-back alone never invokes this presentation event producer.
Reused durable intents and already-committed receipts explicitly suppress
milestone/mastery events. A scope crossing requires exactly one missing quest
before the live win; unrelated remote batches cannot manufacture a finale.

An existing-account ownership handoff installs the verified profile into the
single live progress object and refreshes board selection through
`nextCanonicalQuest` / `resumeHydratedCampaignSelection`. The old active attempt
is archived and verified before installation; only then may navigation replace
it. Same-owner Auth refresh/reconnect and new guest-account seeding do not
perform that handoff. No completion, cooldown, balance or reward is synthesized.
Social challenges and locked/missing frontiers remain outside this navigation.

The same selection check also handles a same-owner READY campaign board with no
start timestamp and only empty cells. If it differs from the preserved origin
frontier, its exact storage bytes are archived and verified before replacement.
This repairs an idle inserted catch-up selection without moving a started/paused
attempt or replay. An already correct selection is a no-op. Archive failure emits
the bounded `campaign_resume_deferred` / `attempt_backup` diagnostic and leaves
the board and verified account readiness intact. No player profile is modified.

The cockpit's `playerSyncStatus` presentation qualifies existing queue evidence
by observation freshness, including the oldest device timestamp. Badges and
filters share this model; full original dates/state remain under a disclosure.
Green never derives from a domain receipt/Auth date alone and does not certify
complete-device sync. This is UI-only; no authority or persistent fields change.

The administrative directory enriches its registered-player projection with the
already-loaded, capability-guarded account response by exact user identity.
Nickname/email search and email fallback remain in memory; no email is written
to telemetry/storage and no API/schema or authority changes. Native collapsible
cockpit sections retain their content and mounted open/closed state.

The administrative recent-player directory now limits its view to registered
`authenticated` / `u:` identities. Anonymous hash labels do not establish test
traffic and never authorise deletion. The view filter and timeline reset touch
no player persistence, telemetry storage, aggregate definition or backend RPC.

### Positive acquisition recovery — #391, 25 October 2026

The free game's product policy gives structurally valid positive acquisitions
the benefit of the doubt. Conservative snapshot coverage remains the ordinary
restore guard. On a same-owner hydration refusal, `reconcilePlayerAcquisitions`
uses the additive expected-account `lumen_reconcile_acquisitions` RPC and a
separate server read-back. The current session installs that verified result and
refreshes its one live progress object without a reload or new victory.

Under the existing snapshot row lock, the RPC unions catalogue-recognized solved
identities, existing badge flags and historical achievement maps. It keeps the
best compatible performance summaries, cumulative counters by maximum and latest
cooldown. Time/assistance/error facts come from one saved run. Mastery is kept
only when explicitly present, never synthesized from its components. The server's
immutable canonical first-completion record stays exact; improvements use the
existing mutable `runPerformance`. Legacy and Quest authority projections update
atomically, keeping the ordinary snapshot guards active and cursors unchanged.

Historical acquisition recovery may copy a first performance into an unversioned
`runPerformance` with empty badges. Client coverage accepts that redundant seed
only with an active Legacy authority, no pre-existing local run, exactly the
`seconds`/`assisted`/`bestTime`/`badges` shape, finite nonnegative times and exact
equality with the preserved first performance. First rewards and unknown evidence
remain protected; the seed never proves a new qualifying run or grants a badge.
Existing V3 replay coverage remains unchanged. No profile or server migration is
required, and original device bytes remain archived before installation.

Shards, Wallet revision, daily ledger, receipts and catalogue origin remain
exactly server-owned. Recovery never credits money or replays a reward from
completion. XP and skyScore keep the existing maximum policy, never addition.
Uninterpretable historical properties stay in the original instead of blocking
independent known acquisitions. Corrupt core structure, identity uncertainty or
failed archival/read-back still refuse.

Before emission, both originals are durably archived and verified with existing
recovery storage, including its IndexedDB fallback. Timestamp collisions cannot
replace an older original. The server also retains both JSONB sources in private,
RLS-enabled `lumen_commands.acquisition_recovery_sources`, keyed by owner and
SHA-256 of canonical JSONB. No direct client access or diagnostic profile payload
is added. Existing local recovery exports include the original device bytes;
server copies remain operator-readable evidence. No retention/cleanup job is added.

Two CAS attempts bound each recovery. A stale snapshot causes a fresh account
read; a lost reply is safe to repeat without another reward. Read-back,
owner/client/generation and current local bytes must match before installation.
This merge never acknowledges pending commands. Cache quota after verified
archival/read-back permits in-memory play. Missing migration/transient failure
keeps partial recovery and retry, without claiming convergence.
Transient acquisition failures use the existing retry scheduler with exponential
backoff and at most five autonomous retries per window. Online/Auth renewal wakes
that window; active play, hidden/offline documents and changed identity/client/
generation prevent emission. Structural refusal and missing migration do not loop.
An intervening server-read outage retains the retry window without granting replay
or Wallet proof. Success cancels the hold; repeated failures stay diagnosable.
`hydration_reconciliation` records `positive_acquisitions`; `hydration_ready` and
the scheduled flush report subsequent readiness. This supersedes support-only
treatment of ordinary acquisition differences. It does not authorize ambiguous
monetary reconstruction, production SQL or old-writer retirement.

Cockpit acceptance (#534 lot 3): administrative data is bound to the captured
cockpit owner as well as live capability. Switching between two authorised
accounts clears the previous view immediately. This does not change player
Auth or persistence; receipt dates retain their limited domain-commit meaning.

Cockpit sessions (#534 lot 2): capability-checked, closed administrative reads
group existing analytics and consented diagnostic sessions separately. No
session is inferred from Auth timestamps or a temporal match; no shared-browser
guest event is reassigned to a signed-in account. `ui/cockpit-sessions.js` owns
the bounded view, in-memory expansion and filters. New read-only session RPC
and supporting indexes change neither collection nor player persistence.

Administrative dates (#534 lot 1): `ui/cockpit-dates.js` displays last recorded
analytics activity separately from Auth `last_sign_in_at`. The additive
`lumen_admin_player_observations` RPC reads only latest immutable domain receipt
timestamps and existing outbox observations, behind a live, expiring cockpit
capability and Lumen account scope. These timestamps prove server commits,
not device receipt, current projection installation or full synchronization.
No player-data writer, ACK, receipt format, collection or retention changes.
See `OBSERVABILITY_534.md` for source audit and compatibility.

**Cost bound (#1344, 19 December 2026).** The reconciliation no longer scans the
catalogue (`20261219090000_reconcile_acquisitions_bounded_1344.sql`). It used to visit
every row of `quest_rules` (9,880 in production) and, at each turn, to copy the whole
local and saved `canonicalQuestState` maps and rewrite the profile through `jsonb_set`:
with a profile of about 750 kB the call exceeded the 8 s statement timeout of
`authenticated`, so the account stayed in `reward_conflict` at every start. The function
now visits only the rules the local copy names, reads `solved`, `performances` and
`canonicalQuestState` once, writes each map once, and writes the run authorities in two
statements instead of one per saved quest (a projection already equal to its saved state
is not written again). Answers, errors, snapshot, authorities, archives and rights are
unchanged; the size ceiling in place is kept. Measured locally with 9,880 rules, 1,235
solved canonical quests and the 296 legacy ones: about 9 s then 16 s per call before,
0.5 s and 0.6 s after. No table, column, client contract or stored value changes.

### Historical inventory and guest claims — lot 4

`historical-inventory.js` produces a private, mutation-free manifest. Each source
retains its original string, SHA-256, owner, origin and unknown fields. States are
`identical`, `covered_projection`, `incomplete` and `contradictory`. A covered
projection is **not** a transaction receipt. Exported receipts alone cannot
authorize a baseline: verification still uses the existing expected-account RPC
adapters. Invalid/foreign sources and ambiguous balances remain under review.
The optional `inventoryHistoricalAccount` reads the expected-account profile,
independently reads exact Wallet operation receipts, then re-reads the profile.
Only an immutable request and the existing exact Wallet coverage predicate may
classify a source as `receipt_covered`. A moving projection, foreign owner,
unknown-field mismatch or missing receipt cannot receive that classification.
This API neither installs the result nor acknowledges an outbox entry.
`node scripts/historical-inventory.mjs private-input.json private-output.json`
requires an explicit destination, refuses overwrite and prints only counts.
Input shape: `{userId,sources:[{id,owner,origin,raw}],remoteOwner,remoteRaw}`.
The result contains private save contents and must never enter Git or an issue.

An actual unowned guest's initialization now captures `lumenGuestClaimV1:<digest>`
before I/O. The immutable manifest contains the target owner, random claim ID,
original/seed strings and SHA-256 digests. A preserved source remains bound to
that target even when sign-in was interrupted. Native Web Locks serialize new
claim captures across updated same-origin tabs; without them the verified
localStorage write remains document-scoped, not a cross-tab transaction.
Manifests and the prior guest backups are retained and privately exportable.
The export also retains the local owner, active attempt and fallback outboxes.

The additive `historical_claim_rollout` migration introduces private, RLS-enabled
guest receipts, no new authenticated table grants, expected-account RPCs and
an invoker public facade. A claim atomically creates **only a missing profile**
and its receipt. Existing profiles receive `review_required`, without addition,
maximum or replacement. The seed must equal the original JSON except for the
existing default reserve when `shards` was absent. Unknown fields survive.
Account-authority fields are refused. The original new-account net-balance policy
is preserved as `new-profile-net-balance-v1`; this is an explicit historical
baseline, not a reconstruction or proof of earlier spending. Guest bytes remain
client-originated evidence, not proof of purchase or an anti-cheat attestation.

Retry retains the exact manifest. An independent claim receipt and a current
expected-account projection covering the seed are required, including after a
lost mutation reply. No response failure switches writers. Only an explicit
404/PGRST202 from capability discovery, before any claim emission, uses the
old initialization path; all other discovery failures or versions hold.
Originals are never deleted on success or rollback. Existing-account divergent
guest merges remain under the earlier conservative reconciliation contract;
this release does not claim to resolve their missing transaction history.

### Rollout and retirement evidence — lots 5–7

`rollout-gates.js` and `persistence-release-check.mjs` evaluate an explicit private
evidence file; they do not deploy, migrate players, authorize money, or activate
accounts. CI, client and server attestations must name the same exact Git SHA.
The gate requires isolated real transports, all named failure scenarios, two
distinct Android devices and shadow parity with zero second emissions. Mock
successes are deliberately insufficient. The retirement decision additionally
requires 14 elapsed calendar days of broad-cohort observation for that revision,
zero old writers, migration parity, restorable originals and a server-derived
mirror. Missing/contradictory proofs fail closed. See CLOUD_RECOVERY_391.md.

The migration prepares private `sync_cohorts` administrative rows (shadow/active,
protocol, revision, evidence digest) and an owner-bound read-only contract RPC.
It inserts **no** cohort. Browsers cannot create, activate, downgrade or delete
cohorts; active state survives a client rollback. Auth-user deletion retains its
normal FK cascade. These rows are preparation/attestation only: they do not
switch an application dispatcher or retire any RPC. No unsupported future
protocol may be activated by this schema. Existing command authorities remain.
There is intentionally no retirement stage before server projection parity.
No old snapshot/mirror writer or dormant-client reader is removed in this lot.
Such removal remains blocked until the actual release/restore evidence exists.


### Gameplay and domain readiness — lot 3

`gameplay-sync.js` derives profile, achievement, wallet and reward states from
the current account/client/hydration generation. A completed quest can be replayed
during a wallet-only reconciliation hold after an expected-account server read
confirms its stable catalogue ID in that same generation. The hydration hook
keeps only this ephemeral list of IDs, not another live profile. It is created
only for an existing same-owner cache with a Wallet diagnostic and no failed
achievement recovery. Auth in flight, password recovery, a changed account/client/
generation, missing proof, storage/reward/catalogue conflicts or unknown failures
do not grant this permission. Pack access and an actual local completion remain
independent guards for both stable-only and historical quest identities. Direct
historical replay entry now checks access before clearing the preceding attempt.

This permission enables play, not reconciliation of the ambiguous Wallet.
Free help retains its ordinary rules; paid help remains refused before mutation.
A replay solved during this hold captures locally before any capability network
read; closing offline must not depend on that read. It keeps the same attempt/reset
operation in its existing outbox and shows pending performance, without a new
star animation or confirmed badge. Rewards, daily credits and full-profile
installation still await their existing proof/readiness contracts. An older
server without Legacy commands cannot fall through to local authenticated
rewards during a hold. Retry retains the captured time, assistance, facts and
operation ID; session generation is checked on both victory paths.
Starting another accessible replay retires only the prior pending presentation
and completes its already solved attempt; its outbox entry stays intact. Failed
access/cooldown checks leave that presentation and attempt unchanged. Both map
and direct historical entry use this boundary, so a pending success cannot
suppress the next victory through a leftover global presentation flag. Existing
isolated receipt recovery may confirm commands without replacing divergent local
currency. No scalar maximum, new guest grant or entitlement is introduced.

New command confirmations now pass through `installAndRead` in the owner-bound
IndexedDB confirmed cache before reaching the UI. The re-read must match owner,
installation revision, full profile bytes and current session. A racing cache
writer/refusal reports the existing fixed cache issue; the already verified RPC
profile remains the compatibility fallback and no new command is emitted. Wallet
does this before its existing application/acknowledgement callback. Cold startup,
historical localStorage evidence and conservative hydration are retained for the
later migration lot; no old cache, backup, intention or unknown profile field is
deleted. These reads are not an independent server receipt.

Presentation distinguishes confirmed quests, Wallet review and pending rewards.
An uncertain local balance is not labelled spendable: the meter displays
« Éclats à vérifier ». Initial unverified hydration still guards completed replay
buttons. The new permission expires with the generation rather than persisting
an access flag. Rollback restores the prior stricter replay gate and compatible
adapters while retaining the exact cache/outbox formats from lot 2.


### Persistence coordinator and transactional cache — lot 2

The UI's Canonical, Legacy and Wallet adapters now share
`persistence-coordinator.js`. `submit(domain, owner, quest, evidence, identity)`
captures immutable evidence before asynchronous I/O. Its outbox facades retain
the existing namespaces, V1/V2 readers, paused states, receipts and operation IDs.
`coordinated-command-adapters.js` wraps the existing verified transports; it
does not introduce a second command emitter. Immediate actions, hydration and
reconnect replays use the same per-account queue. Account, client and hydration
generation are captured before waiting; stale work cannot start or acknowledge
through the supplied session guard. An in-flight request retains its queue slot
until settlement, including after a session change or rejected response.

Native Web Locks serialize updated clients across same-origin browsing contexts
using `lumen-command-dispatch:<owner>`. Without Web Locks, serialization is
limited to the current document; SQL locks, exact receipts and operation IDs
remain mandatory across old clients/devices. This is an explicit compatibility
limit, not a cross-device client lock. No lock release creates a new operation ID.

`transactional-command-cache.js` stores `lumenCommandCacheV1:<domain>:<owner>:<op>`
in the existing version-1 `lumen-canonical-outbox/intents` store. One read-write
transaction checks immutable bytes and commits both the original V2 intention
and its pending metadata (owner, domain, operation/quest IDs, creation time).
Acknowledgement retires the indexed intention and its pending row in one
transaction after the existing adapter proves the result. Pending metadata
contains no balance, badges, entitlements or speculative projection. A conflict
or abort leaves the original bytes intact. No database version upgrade, store
rename, key migration or old-intent enumeration change occurs. V1 and legacy
localStorage entries remain readable in place and are not silently migrated.
If IndexedDB is refused, the existing verified localStorage compatibility path
remains available; that path provides durable intent capture, not a paired
IndexedDB cache transaction. Its existing fixed storage issue reports remain.

The confirmed read model is `lumenConfirmedCacheV1:<owner>` in that same store:
one JSON record contains schema version 1, owner, local installation revision
and the entire verified profile, including unknown fields. Compare-and-swap
and a session guard prevent racing installations. The local revision is not a
server wallet cursor. Only results already verified by the existing receipt/
current-profile adapters reach its writer; no merging or numeric maximum occurs.
Cache refusal is reported as `confirmed_cache_unavailable` without retrying a
verified server effect. During this lot it is a mirror: existing verified
localStorage installation remains the UI read source. Switching that source,
domain-specific gameplay holds, guest claims and historical migration belong to
later lots. The guest profile and active attempt still use their original paths.

A coordinator constructed in `shadow` mode can inspect registered domains;
submit, dispatch, acknowledgement, pause, resume and capture archival all refuse
mutation. It is a separate read-only instance, never a second live dispatcher.
Rollback uses the original adapters and preserves both cache prefixes and every
original intention. Older clients ignore these extra keys and can still open
database version 1; pending cache rows are advisory, never replay authority.
Snapshots/CAS and the historical mirror are deliberately not retired in lot 2.

The explicit private recovery download adds `commandIndexedDB`, containing raw
intents and both cache prefixes. It performs read-only enumeration; no upload,
TTL or cleanup is introduced. Incomplete reads refuse the download. A pending
view orphaned by an older client's acknowledgement remains preserved but is
excluded from `pendingState`; actual intentions remain the replay source.


### Persistence foundations — lot 1 (23 October 2026)

Local saves return {ok:true,durable:true} only after exact read-back, otherwise
{ok:false,durable:false,code} with a fixed privacy-safe code. onSave runs only
after verified preservation; onIssue reports refusals independently. Hook failures
cannot turn a committed write into a claimed storage failure. A visible local
status reports failed preservation even for guests; no server receipt is implied.

Unreadable storage never authorizes replacement. Before replacing malformed local
bytes, preserve their exact original under lumenLocalQuarantineV1:<progressKey>:
<hash>:<length>:<collision>, read it back, and recheck the active source. Hashes
only select candidates: different bytes use a different collision slot. Failed
quarantine leaves the active original intact and refuses the save. Unsupported
catalogue origins stay held for review. Quarantine is local recovery evidence,
grants nothing, remains exportable, and is excluded from automatic archival and
deletion. Rollback preserves these keys; older clients do not recover them.

Hydration captures expected account/client and a monotonically increasing local
generation before storage/network work. Account/client replacement and every new
hydration invalidate the old generation. Both resolved and rejected awaits must
verify it before installing data or publishing current-session status. Generation
is ephemeral control state, not a persisted reward or server revision.

Profile compare-and-swap by digest (#697 follow-up, migration
`20261115140000_profile_digest_cas.sql`): with the account guard, the client sends
the SHA-256 of PostgreSQL's jsonb text for its expected profile
(`src/persistence/jsonb-digest.js`) instead of the whole profile, halving the
upload. `lumen_cas_profile_digest` locks the row, compares digests and only then
runs the unchanged `lumen_cas_profile` (same validation, triggers and guards). An
equal digest implies byte-identical jsonb text, which is stricter than the jsonb
equality of the full CAS. Any mismatch (real conflict or serialization difference),
missing endpoint or unexpected answer writes nothing and falls back to the full CAS,
so the outcome is always the full comparison's. A matched digest that the guarded
CAS refuses is a conflict, never a second write.

Since `20261222190000_commit_guards_bounded.sql`, `protect_legacy_authority` reads the
previous and authoritative performances once and projects the new profile once
(`legacy_projection` is idempotent); `protect_canonical_snapshot` passes an entry identical to
its previous version directly; `ranking_legacy_badges_changed` ignores an update leaving
`solved` and `performances` unchanged. Same acceptances, refusals and messages.

Every snapshot write also runs `lumen_commands.protect_quest_runs`. Since
`20261222170000_quest_runs_guard_bounded.sql` it reads `canonicalQuestState` once per
write instead of once per quest: same comparisons, refusals and messages.

Lighter saves (#1410, migration `20261222180000_profile_patch_save_1410.sql`). When the
profile equals the last confirmed version, the client reads `lumen_profile_digest`; only
the server's own identical digest counts as saved, and nothing is written. Otherwise
`lumen_cas_profile_patch` receives the changed entries (`buildProfilePatch`, same steps as
`lumen_commands.profile_delta`, 64 at most), the digest of the expected profile and that of
the wanted one. Under the row lock it rebuilds the profile and runs the unchanged
`lumen_cas_profile` only when both digests are exact. A different server version goes to the
full comparison; an unexpected rebuild, a missing endpoint, a small profile or a broad change
keeps the digest CAS. A refusal or an outage is never followed by another write.
The patch path runs only when the digest of the baseline is already known: the profile
returned by a confirmed save keeps its digest (`confirmedDigests`, a `WeakMap`), computed
on the patch path or when the device is idle after a full write. Otherwise the save keeps
the single-digest write, so it never computes two digests (measured 167 → 82 ms per save
for a 486 KB profile in Node).

Saturated server (#1410): a statement timeout, a missing connection or a 5xx answer
(`isServerOutage`) while the account is being verified is handled like an unreachable backend
(#847). Only an owner already verified on this device continues, on its local profile; wins
stay in the durable outbox and nothing is shown as confirmed. The next automatic start waits
30 s, then twice as long after each outage, up to 5 min. Background ranking sends stop at the
first outage and wait 1 min up to 15 min.

State of the service (#1461, #1463, contract [SERVICE_LOAD_1463](SERVICE_LOAD_1463.md)): secondary
reads share a few places and rest during an outage. Every save, victory, result, purchase and account
call still leaves at once, with its own retries: this bound never holds, reorders or answers them.

Profile read-back by digest (#1000 lot 1, migration
`20261123070000_profile_digest_read_1000.sql`): `lumen_profile_digest` returns only
the SHA-256 of the stored profile text (account guard, read-only). The client's
`confirmVerifiedProfile` returns a copy of a profile it already holds when the
digests match: the device cache at hydration, its own write after a failed save,
initialization and reconciliation read-backs. Any mismatch, malformed answer, error,
missing endpoint, absent profile or missing account guard runs the usual
`lumen_restore_profile` read, so no unverified profile is ever installed. This
replaces most ~43 KB full reads by a ~100-byte answer (Supabase Free egress).
Command read-backs still download the full profile (lot 2).

Profile read-back by delta (#1000 lot 2, migration
`20261124090000_profile_delta_read_1000.sql`): Supabase Free bills outgoing traffic
only, so after a legacy victory command the client uploads its pre-command copy
(`cloudProfileBaseline`) to `lumen_profile_delta` and downloads only the changed
top-level or second-level entries plus the SHA-256 of the stored profile text
(`lumen_commands.profile_delta`, private). `loadVerifiedProfileFromBase` applies the
delta to a copy and installs it only if its `jsonbDigest` equals the server digest;
a wrong digest, malformed delta, error, missing endpoint or missing base runs the
usual full read. The canonical quest command still returns the full profile from
its combined receipt read (`lumen_get_quest_command_verified`).

Light quest commands (#1425, migration `20261223000000_light_commit_1425.sql`): the
v1 commands answered with the whole profile (up to ~860 KB), ignored by the client,
which then downloaded it again to verify the command. `lumen_commit_quest_command` and
`lumen_commit_legacy_command` now have a five-argument overload with `p_base_sha256`
(`lumen_commands.light_commit`, same podium wrapper, guards, receipts and idempotence):
the answer holds `version: 2`, `request`, `outcome`, `recordedAt`, the SHA-256 of the
stored profile and, only when `p_base_sha256` is the digest of the stored profile before
the command, the changed entries (`profile_delta`). `quest-command.js` and
`legacy-command.js` send the digest of `cloudProfileBaseline` (kept from the last
confirmation by `cloneConfirmedProfile`, otherwise computed once), check the receipt as
before and install the rebuilt profile only if its `jsonbDigest` equals the server's
(`profileFromCommandAnswer`). An error, a timeout, a missing or unproved base, a wrong
digest or a malformed answer keeps the receipt read and the verified full read; a server
without the overload (PGRST202/404) keeps the four-argument command. A win of a large
profile thus moves a few KB instead of about 1.7 MB.

Lot 2 (#1425, migration `20261223010000_commit_server_time_1425.sql`) trims the server
work of a validation without changing its answers: `commit_legacy` computes the solved
prefix and its stars in one statement (it ran one query per solved historical quest) and
both commands add a reward map only when it is missing (each addition copied the whole
profile); `ranking_legacy_badges_changed` applies its per-quest condition only to the
historical entries that differ between the old and new projection; and
`legacy_reward_projection` builds the projection once. `protect_quest_runs` is unchanged:
it must still refuse an identical rewrite of an invalid stored state. Locally, a historical
validation on a 272 KB profile went from about 75 ms to about 60 ms.

Cloud profile limits use 2097152 UTF-8 bytes (2 MiB since 4 December 2026,
migration `20261204150000_profile_size_limit_2mib.sql`): the same number in the
client (`MAX_PROFILE_BYTES`), in every profile-writing function and in the CHECK of
`lumen.profile_snapshots.payload`. The 1 MiB step of 15 November had changed the
functions only; in production the table still refused more than 524288 bytes while
the largest real profile had reached 421523. Previously: Cloud profile limits use 1048576 UTF-8 bytes (1 MiB since 15 November 2026,
migration `20261115120000_profile_size_limit_1mib.sql`; previously 524288) with
JSONB structural-space and scientific-number expansion reserve, rather than
JavaScript character count. The client (`MAX_PROFILE_BYTES`) and every
profile-writing server function share this ceiling; validation fails before a
new RPC. Measured then: the largest real profile was 322 KB at 584/880 quests,
about 485 KB projected at 880 before replays, resets and future packs. Support
captures (`validate_support`, `SUPPORT_MAX_BYTES`) have their own cap: 512 KiB until
the publication of Chapter II, 1 MiB since (#1175, migration
`20261204190000_chapter_ii_publication_1175.sql`).

Existing command envelopes retain their domain/version, captured expected owner,
operation identity and immutable request. Durable acceptance, remote commit,
exact independent receipt, current covering projection and local acknowledgement
are distinct states. Neither a local save result nor a generation grants rewards.
No command namespace, receipt, outbox or authority is rewritten by this lot;
one entry point and transactional cache remain the later coordinator work.


### Explicit reviewed device recovery (#536/#537, 23 October 2026)

`approved-device-recovery.js` provides a manual installation boundary for a
historical wallet divergence after individual owner review. It does not alter
automatic reconciliation or grant clients authority over server balances.
The private `approved-device-recovery-v1` file records the explicit choice of
the verified cloud wallet, expected account, exact canonical JSON SHA-256 local
and cloud fingerprints and expiry. It is a reviewed handoff, not a signed
capability or permission to change server data. It contains no token or profile.
An operator must independently review originals and monetary discrepancies;
never automatically generate a file to release an ambiguous wallet hold.

The account diagnostic chooser checks size (4 KiB), captured owner/client and
QA exclusion. Expected-account restore and fingerprints must match. Existing
local acquisition coverage still applies after the explicit monetary choice.
Both originals are preserved in the existing exportable backup store, including
the existing `lumenBeforeCloud` export prefix for local copies and
its IndexedDB quota fallback. Owner, session and exact local bytes are rechecked
after awaits; a second cloud read must equal the first. Only the local progress
cache is installed, verified and followed by reload. No outbox, attempt, reward,
entitlement or acknowledgement is edited. Changed snapshots need another review.

No server schema, persisted profile field or recovery grant is added. Individual
repair approval is distinct from release approval. Server metadata repair and
device installation remain separate evidence; physical confirmation is required.

### Quest convergence candidate (#522, 22 October 2026)

The dedicated convergence branch introduces `quest-rules.js`, `quest-rewards.js`
and `quest-victory.js`. Visible ordinal owns teaching and assistance; all four
badges remain eligible from quest 1. The numeric
compatibility adapter preserves historical reward IDs and allocations.
`quest-victory.js` is a pure fixture/QA projection, never authenticated authority.

Migration `20261023181850_quest_contract_convergence.sql` adds V2
`lumen_commit_quest_command` / `lumen_get_quest_command`. Immutable facts,
operation ID, account and stable quest ID identify a command. For stable-only
quests the transaction locks the profile, computes rewards, records first-win
ledger evidence, updates daily/wallet authority and writes the profile and receipt
atomically. Numeric commands delegate to the existing historical transaction.
There is no bulk player rewrite or retrospective reward grant. Existing first
completion `performance`, stars, unknown fields and acquired badges survive;
mutable replay statistics live in `canonicalQuestState[id].runPerformance`.
Its attempts, best time and last qualified timestamp are server protected.

The client persists facts before I/O, independently reads the exact receipt and
the current verified profile, and checks owner/client/attempt throughout. A
solved flag alone cannot acknowledge a command. Current wallet cursors and
legitimate decreases win over an earlier receipt balance. Ambiguous errors
never select an older writer. V1 pending commands remain recoverable in their
existing namespace; a V1 badge replay cannot rewrite V2 run statistics.
An explicit missing V2 read endpoint permits V1 read recovery only.
Since #697, the independent post-command verification uses one read-only round
trip, `lumen_get_quest_command_verified` (migration
`20261115090000_quest_command_verified_read_697.sql`). It is a separate request
after the command, never the command's own response. It returns the exact
receipt and, only if that receipt exists, the current verified profile, under
the same account guard. All receipt, projection and official-time checks are
unchanged. Only an explicitly missing endpoint (PGRST202/404) selects the two
separate reads; a malformed shape is an integrity failure. V1 and V2 receipts
share `lumen_commands.canonical_receipts`, so a definitive V2 "no receipt"
answer skips the redundant V1 lookup. A fresh canonical victory therefore costs
three sequential round trips instead of five: lookup, command, verification.

A recreated V2 capture may be retired only after archiving its exact bytes and
original receipt, with matching operation/account/quest, unchanged immutable
facts and no improved elapsed time or uncovered badge. Readiness or a solved
flag cannot serve as this proof. Numeric cold resume restores both quest and
campaign/replay mode before the attempt engine's strict identity comparison;
a READY board does not establish preserved campaign access.

The historical outbox uses the same archival recovery for a covered capture of
an already committed operation. It independently reads the original receipt
and current profile, requires the same account, operation, quest, start timestamp,
day and all assistance/qualification flags, a non-improved elapsed time, and
covered attempts/badges. Only a `22023` review pause permits this read-only
inspection; other holds remain. The capture may predate the receipt when its
elapsed time is equal or worse and all other facts are identical. Local capture
chronology is not proof of better performance and must not hold an already
confirmed better result indefinitely. Both timestamps must still be valid.
Exact original bytes and receipt are verified in a private exportable archive
before retiring that pending copy. No command is resent, receipt changed or
reward granted. Archive or session failure retains the pending operation.

Migration `20261023181900_quest_social_identity.sql` adds stable quest identity
to challenges and privacy-filtered create/get/list RPCs. Numeric URLs and
existing participation/terminal protocols retain their identity. No challenge
operation writes campaign progress, daily credit, unlocks or wallet rewards.
Migration `20261023181918_quest_analytics_identity.sql` adds capability-checked,
read-only ordinal metrics/timeline; it does not rewrite events or players.

Migration `20261025191634_cockpit_furthest_quest.sql` (prepared, not applied)
changes only the directory's compatible `current_players` projection to the
highest observed current catalogue ordinal over lifetime quest lifecycle events.
Last qualifying activity still bounds the player set; earlier replays cannot
lower its displayed point. Capability, stable identity and traffic guards,
friction windows and chronological timelines remain intact. This read model
does not repair or mutate profiles, events, rewards, balances or entitlements.
See PRODUCT_ANALYTICS for the distinction between observed reach and completion.

The owner authorised these three migrations on 23 October 2026 after the
disposable PostgreSQL fixtures and concurrency CI passed. They are applied in
production under the versions above; 400 rules, RLS, grants and both identity
constraints were verified before client release. The SQL bodies retain their
tested fingerprints; filenames match the actual provider migration history.
Any subsequent production schema application needs separate owner authorization,
then schema verification before the client is released. Shared authentication settings and
SoldeZen data are outside this change. Roll back the client while retaining the
additive schema and receipts; never delete player projections to roll back.

Post-application advisor review retains the intended boundaries: private tables
have RLS and no player grants/policies; guest social RPCs reuse the existing
privacy-filtered protocol, while admin RPCs enforce a live capability (both
unauthenticated admin calls were rejected in production). These expected
[private RLS](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)
and [definer RPC](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
notices are documented rather than opening direct access. The two new
[unindexed FK notices](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)
point to the immutable catalogue-key parent; rollout neither updates nor deletes
those keys. Existing shared-project advisor findings are outside this release.

Achievement installation quota (#536/#537): after a verified original backup,
an `achievement_install` quota refusal may archive one bounded batch of eligible
old originals through `archiveRecoveryBackups`, then retry installation once.
Each original is committed and read back in the existing exportable IndexedDB
store before its local copy is removed; two recent copies per family, unknown
keys, active progress and pending operations remain untouched. Owner, session
and exact local bytes must still match after archival. Any unverified archive,
remaining quota or conflicting reward keeps the hold. This automatic path is
limited to the installation quota refusal; explicit account maintenance remains
available. It does not confirm wallet balances or full synchronization.

Receipt-based wallet cache recovery uses the same verified snapshot fallback
when backup copies cannot fit in localStorage. Both local and remote originals
must be preserved before installing the exact receipt-covered projection;
session/owner/local-byte guards follow every wait. No command is replayed by
this helper, and the unchanged receipt predicate refuses unrelated acquisitions,
unknown facts and unproven currency differences. Recovery export includes local
wallet originals and both existing IndexedDB stores. No schema or reward changes.

Diagnostic investigation (#534 phase 2) is a read-only projection of the existing
capability-guarded cockpit timeline, owned by `ui/incident-investigation.js`.
It adds no persisted fields, RPC, grant, profile join or save writer. Closed
report export omits session/trace IDs and all arbitrary fields; GitHub receives
only a bounded draft after explicit administrator review. Details remain partial
and independent from #398 live health and business acknowledgements. See
OBSERVABILITY_534 for the bounded first slice and remaining phase-2 work.

Completed-quest presentation (#537) reads confirmed completion separately from
the existing action decision. A replay held for authentication/hydration keeps
its historical label and badges; this UI projection never writes progress,
changes ownership or releases a wallet/reward/storage conflict. Catalogue/pack
and direct-start guards are unchanged. See PROGRESSION and the #537 report.

### Wallet command cutover (#248/#391, 22 October 2026)

Migrations `20261022082153_wallet_command_authority.sql` and
`20261022082203_outbox_health_observations.sql` were applied in production on
22 October after explicit owner authorization. Their SQL is unchanged from the
reviewed candidate; filenames use the versions assigned by Supabase. Release
verification and operational observation remain separate from schema application.

`walletRevision` is a positive safe-integer server cursor, distinct from
`legacyVictoryRevision`. `shards` follows the current verified wallet projection,
including legitimate decreases. `wallet_authority` and immutable
`wallet_receipts` are private, RLS-enabled and not directly client-accessible.
Snapshot/CAS/backup writes cannot change wallet currency, daily projection or
cursor after activation. Trusted historical commands advance the same projection
before their existing snapshot write, under the same row lock. Canonical commands
retain their independent ledger and do not change the wallet balance.

An authenticated, verified hydration establishes the wallet with one zero-delta
`wallet-establish-v1` command. Paid hint/verify identities bind the actual attempt,
reset, action and use sequence; prices follow existing rules. Requests are durably
captured in the existing outbox under `Wallet` before mutation. Local/free/guest
rules and the zero-shard 90-second safety hint remain unchanged. If the wallet
protocol is unavailable, paid authenticated actions hold rather than debit an
unreceipted local scalar. A missing endpoint and an ambiguous failure are distinct.

Every debit/daily effect and its immutable receipt commit or roll back together.
Receipt lookup and current-profile read-back precede acknowledgement. A lost
response reuses exactly the same operation. Per-attempt hint/verify use counters
survive reload/reset through the attempt store, preventing reuse of a paid sequence.
Standalone daily claims share the existing day lock and reward keys; old daily
writers are rejected after activation, not converted into a second credit path.

No `max(local.shards,remote.shards)` recovery remains. An unexplained difference
preserves both originals and holds for review. A newer verified wallet cursor may
carry a lower balance; an equal cursor with another balance is inconsistent.
First-activation recovery requires an exact receipt delta and an otherwise
compatible local copy; unknown local data and conflicting daily evidence hold.
Backup verification must succeed before a receipt-based cache replacement.

`pending-navigation.js` creates only an ephemeral view from validated,
account-scoped durable victory intentions. It can enable the next quest under
the existing catalogue/Adventure rights policy. It never mutates or serializes
currency, badges, purchased rights or the confirmed profile. Presentation labels
the star as pending until server proof, and critical capture failure remains
visible without a modal covering the celebration. Confirmed reward eligibility,
replay and challenge isolation remain unchanged.

Historical victory retry: once an exact victory intention is durably captured,
the end-of-grid retry resumes the account-scoped canonical and historical queues
and requests fresh hydration through the same path as the account menu. It does
not resend a victory against a known blocked profile baseline. The callback
checks account, Supabase client, attempt ID and captured reset counter before
and after asynchronous resumption. An unconfirmed local capture instead keeps
the current board and retries capture. Neither path grants optimistic rewards,
discards intentions or changes profile/RPC schemas. The bounded pending-victory
diagnostic identifies the failed stage without copying player facts. Existing
unmergeable profile conflicts remain held; reloading is not proof of full sync.

PWA asset freshness (2026-10-19): the HTML build label identifies the document,
not proof that every imported native module is from that release. A real-browser
fixture reproduces fresh HTML with an old `cloud-profile.js` even after reload,
under the v9 worker and a fresh HTTP cache entry. The v10 worker bypasses HTTP
cache for same-origin public `/src/`, `/content/` and shell assets and returns
successful asset responses with `Cache-Control: no-store` so the document's
resource cache cannot retain them for the next release. The Cache API keeps an
explicit successful-response copy for network-failure fallback. HTTP refusals
are returned, never cached or disguised as offline success. Cache-write failure
does not block a valid network response. Provider/private requests are excluded.

Release pin (#1187, worker v24): the network-first rule above made every start
re-download the whole module graph (256 files, about 1.27 MB compressed, one
request each) before the first screen. Once a page has loaded a release and its
own `/build-info.json` check agrees, it posts `PIN_RELEASE` with its build
label. The worker pins the cache only when three things agree: the published
commit, the build label of the page and the build label of the cached `/`
document. It completes the cache by walking the module graph from the cached
shell, then re-reads the published commit before writing the pin; a missing
module, a refused response or a deployment landing meanwhile leaves the cache
unpinned. Under a pin, the public shell document is served from the cache and
the document it opens (tracked by client id) reads its modules cache-first, so
one start uses one coherent release and no asset request. Each pinned start
re-reads `/build-info.json` in the background: a different commit drops the pin
at once, the page's existing update check reloads it, and that reload is fully
network-first again. An unreachable check keeps the pin, which is also what
lets a pinned start open offline. Worker installation drops the pin before
refilling the cache. Private documents (authentication returns) are never
served from the cache; they are fetched fresh and may read pinned modules only
when the release check they wait for confirms the pinned commit. Anything
outside these cases (no `build-info.json`, local runs, an unknown client, a
cache miss) keeps the network-first path unchanged. While a pin stands, that
path may add a missing file to the cache but never replaces an existing one,
so a document outside the pin cannot mix another release into it. The pin concerns static
files only: profile hydration, synchronization, entitlements and their waits
(#1000, #1178) are untouched, and no Supabase request is added or removed.
The remaining cost of a pinned start is parsing and running the modules
(6.6 MB of source), which this change does not reduce.

Host refusal (#1374, iPhone report of 20/12/2026): the hosting filter (o2switch
TigerProtect) can refuse a device with 503, 429 or 403 before the site answers,
for instance during the burst of about 300 module requests of an unpinned start.
Such a refusal is not a release. For a public asset, the worker answers it with
the cached copy when there is one. For the public shell document, it answers with
the cached `/`, and the client of that document then reads its modules
cache-first, as under a pin, so the cached start runs one release. An error is
still never cached, an uncached file keeps the refusal visible, a missing file
(404) is never replaced by an old copy, and private documents keep the refusal.
This narrows the October rule above (« HTTP refusals are returned ») to files the
device does not hold. On the failure card, « Réparer » reloads without emptying
the asset caches when the host answers 403, 429 or 5xx for the shell files: the
cached copy is then what can still start the game.

Worker activation retires only old `lumen-assets-*` caches and claims the client;
the existing controller-change reload installs the new modules. It never clears
localStorage, IndexedDB, attempts, receipts or pending operations. This addresses
online update freshness, not atomic versioning of an entire graph under partial
network failure. The P0 extension caches only query-free public `/` and
`/index.html` navigation for offline restart; auth return URLs and private routes
never enter that cache. HTTP refusals remain visible. The reported phone still requires a
fresh diagnostic after publication; cache reproduction is not account recovery.
There is no SQL/Auth or profile reconciliation change in this delivery.

CAS error observability: `compareAndSwapCloudProfile` preserves a bounded
SQLSTATE/PostgREST code or a fixed category for exact known server guard
messages. A false CAS response has a separate conflict code. Raw provider
messages/details/hints are not attached to the thrown error. The existing
hydration recorder can therefore identify authority, permission or RPC refusals
without copying save contents. Codes do not establish that any specific player
hit a particular guard and do not change write acceptance, retries or recovery.
No migration or Auth change is required. After an exact historical authority refusal,
reconciliation also returns the names of protected fields that differ between
the attempted snapshot and the last verified cloud read. The first numeric
performance entry may include its quest index and bounded known key names;
unknown keys become `other`. Cooldown timestamps are excluded as in the server
projection. No values, arbitrary property names or full profiles enter this
diagnostic. These differences are evidence for investigation, not permission to
merge rewards, discard local progress or retry through a different writer.



### Profile field classification and transition audit (2026-10-19)

`CLOUD_PROFILE_FIELDS` in `src/persistence/cloud-profile.js` declares ownership
and reconciliation categories for the 22 currently inventoried top-level fields.
Both reconciliation paths derive their achievement/catalogue classifications
from it; coverage and compatible reconciliation share the tutorial-flag list
and validation. It is a classification contract, not a complete profile schema
validator, transaction ledger or permission to bypass a server guard.

| Fields | Ownership / reconciliation |
|---|---|
| `solved`, `stars`, `noHint`, `performances`, `autonomousWins` | Historical command projection after activation; existing achievement policies and SQL guards |
| `canonicalQuestState` | Canonical ledger; stable-quest reward evidence remains protected |
| `historyBackup`, `badges`, `legacyAdventureAccess` | Historical cache/awards/access compatibility; existing specific merge policies |
| `catalogueOrigin` | Server cohort; explicit contradictory origins hold |
| `legacyVictoryRevision` | Exact verified server cursor; never client-incremented or max-merged |
| `walletRevision` | Exact verified server wallet cursor; permits acknowledged currency decreases, never client-incremented |
| `shards` | Verified wallet projection; unexplained scalar differences preserve both originals and hold |
| `xp`, `skyScore` | Cumulative/derived compatibility policy; never evidence of a reconstructed spending history |
| `daily`, `challenges` | Existing server/command ledgers; contradictory receipts hold |
| `autonomySeen`, `fullBadgeIntroSeen`, `autoCrossUnlockSeen`, `speedBadgeIntroSeen`, `badgesHintSeen`, `dailyHintSeen` (#1084) | Device acknowledgements; valid seen state is monotonic and grants no reward |
| `skyHistoryVersion` | Coupled score-migration marker; equal-only during reconciliation, no generic version maximum |

The audit reproduced two tutorial failures: coverage could accept a cloud copy
missing a locally acknowledged introduction; with local-only achievements, the
local-dominant path could stop on the same compatible flag before reaching the
existing two-way merge. Coverage now refuses the loss and metadata differences
route to compatible reconciliation. Invalid flags still hold. Tutorial timing,
wording, badge eligibility, and server reward projections do not change. Initial
coverage also requires equality for local unknown fields and explicitly stored
score-schema markers, so it cannot bypass the reconciler's refusal by replacing
the local copy first. Cloud-only extra fields may be adopted; a local unknown
value absent/different in cloud is retained for review, not deleted. Old caches
with such data or a conflicting explicit sky schema can therefore remain held;
this is a preservation limit, not automatic migration of those formats.

The transition suite inspects literal JavaScript profile assignments, executes
catalogue-derived guest victories, and scans outer keys of the audited SQL
`v_profile := v_profile || jsonb_build_object(...)` assignment shape. New detected
fields require classification before CI passes. This is not a complete JS/SQL
parser: renamed aliases, arbitrary dynamic writes, nested formats, older
uncollected saves and future SQL expression shapes require explicit review and
fixtures. Existing dedicated nested-performance and real-SQL suites remain required.

Remaining boundaries: global hydration still gates new historical victories;
ambiguous pre-command rewards and conflicting protected projections need audited
recovery; standalone daily/spending cutover remains open. Unknown fields and
unsupported score-schema differences are not made automatically mergeable.
No player save was imported or repaired during this audit, and an affected-phone
confirmation remains necessary after release. No SQL/Auth change is required.


Campaign resume (#470 follow-up): restoring a canonical board uses the existing
`lumenActiveAttemptV1` record and `lumenCloudOwnerId`; no server/profile field or
RPC is added. Before a verified account switch replaces a restored run, its exact
raw local record is stored in `lumenBeforeAccountSwitchAttempt_<time>` and read
back (an identical existing copy is reused; with a full localStorage quota the
verified copy goes to IndexedDB `lumenCloudRecoveryV1`, #711). A collision or
failed verification blocks replacement. These local recovery
copies award nothing and are never uploaded as another account's progress.
Automatic numeric-to-canonical continuation waits for verified hydration and
the existing access decision. Reward intents, receipts and cloud guards remain
unchanged; the follow-up requires no production SQL migration.

Catalogue access (#470): `catalogueOrigin` is a positive published catalogue
revision in the existing profile JSON. New local campaigns carry the current
revision; unversioned nonempty profiles retain the frozen legacy cohort. Empty
profiles are classified as current before their first victory. An explicit
server origin is immutable: migration
`20261018200805_catalogue_origin_access.sql` validates revisions and rejects old
full snapshots deleting/changing it. The trigger inserts no player progress,
entitlements or rewards and performs no backfill. It is a private invoker trigger
with an empty search path and no client execution grant.

Cloud coverage/reconciliation recognizes the field explicitly. The verified
server cohort dominates an unversioned old-client cache; contradictory explicit
cohorts are held for review. No balance maximum or reward reapplication is added.
Local fresh/corrupt-storage fallbacks stamp the current revision, while old
nonempty saves remain unchanged. Canonical direct lookup also applies the shared
progression policy, separately from entitlement checks. Unknown origins require
an updated client; keep all saves and pending intents.

Apply the additive migration only with separate production approval, before
the client release. Rollback retains the guard, origin archive and profile field;
an old client dropping the field is refused, with its pending data preserved.
No Auth configuration or shared SoldeZen namespace is changed.

Historical command cutover (#391, production migration approved/applied on 2026-10-18
`20261018193133_legacy_victory_commands.sql`): immutable per-account
`attemptId-reset-resetCount` facts use `lumen_commit_legacy_command` and
`lumen_get_legacy_command`. A locked server profile, catalogue-derived private
rules and receipt apply completion, XP, sky stars, challenge/autonomy rewards,
performance, existing numeric mirror and existing Paris-calendar daily claim in
one transaction. Duration, assistance, error and frozen qualification remain
client attempt-engine evidence; this is not server puzzle/anti-cheat validation.
No backfill, balance maximum or entitlement change is introduced.

The first successful command activates private `lumen_commands.legacy_authority`
and server-owned `legacyVictoryRevision` for that account. Old backup/CAS writers
must retain its exact legacy reward projection and current revision. Cooldown
metadata is excluded from that projection. Existing cumulative XP cannot decrease;
canonical rewards may still increase it. This is a refusal, never balance merging.
Client hydration classifies `legacyVictoryRevision` as a server-owned cursor.
A verified server revision may replace an absent/older local cursor during
compatible reconciliation; it is retained exactly, never incremented or merged
by maximum. Invalid markers or a newer local revision block without writes.
Both recovery snapshots, CAS and independent read-back remain mandatory, and
server projection guards still refuse conflicting legacy reward changes.
Unknown fields retain their refusal policy. This client fix needs no SQL migration.

Attempt-counter compatibility (migration
`20261020084328_legacy_attempt_counter_metadata.sql`, approved/applied in production on 2026-10-20):
`performances[index].attempts` is a cumulative summary, not an immutable operation
receipt. Existing authenticated CAS/backup may increase this counter only while
all other historical reward/evidence fields and the victory revision remain
exact. Counts must be nonnegative PostgreSQL integers, never decrease from the
locked profile/authority floor, and cannot create/delete a performance record or
smuggle changed badges, times, versions, completions, rewards or XP decreases.
The trigger updates the private projection in the same transaction without
minting a revision, receipt or reward; later commands increment the reconciled
count. No existing profile or receipt is backfilled. CAS still detects concurrent
writes and independent read-back/local recovery copies remain mandatory.
Supabase assigned version `20261020084328`; the source file was renamed without
changing its reviewed SQL. Post-application read-only checks confirm the exact
helpers/trigger permissions, fixed search paths and no authority mismatch.
This corrects the mismatch with the existing client `max(attempts)` summary
policy, not a transaction union or proof of an unrecorded run. Other protected
performance differences still require command/audited recovery. Production
application requires separate approval after real PostgreSQL CI. Rollback may
restore the prior trigger body: the retained full projection already includes
accepted counts. Keep the helpers, receipts and player data; do not replay grants.

Preferences, canonical rewards and existing daily/spending writers
remain mutable. Old-client wins/imports changing that projection are refused:
preserve their pending local data for explicit recovery, never erase or invent
transactions. Any command failure rolls back activation, daily, mirror, rewards
and receipt together. Private tables have RLS and no client table privileges;
public invoker RPCs call private definers with empty search paths and auth checks.

Legacy intents use disjoint `lumenLegacyVictoryOutboxV2:` and
`lumenLegacyVictoryRetryV1:` keys in the existing IndexedDB/localStorage adapter.
#1010: `lumenLegacyAcknowledgedV1` (`src/persistence/legacy-ack-memo.js`, 30 runs
per account) remembers server receipts only. On a cold start, before the cloud
profile is ready, the restored already-won board of an acknowledged run is shown
with its receipt outcome instead of being captured, replayed and reloaded twice.
It never grants, acknowledges an intent or replaces the server receipt.
Canonical clients cannot replay/acknowledge them. Exact same-account receipt and
current completion, requested badges and attempt counter precede acknowledgement.
Duplicates retain the initial outcome and return current state. Startup replays
before installation; background replay avoids active legacy attempts, while a
pending current win retries frozen evidence. #1010: the replay scheduler is also
woken after every settled save while a victory is outstanding, so a pending win
leaves at the first quiet moment instead of only after a reload. Concurrent local edits prevent UI
installation. New victories still require verified hydration and preflush of
unrelated changes; removing that gameplay gate remains a later phase.

Queued historical command recovery may also run after a same-account verified
partial reconciliation, under the existing account/client-bound permission.
The replay shares the canonical in-flight lock, retains running/paused attempt,
current-victory, command-write, Auth, offline and visibility holds, and requires
the exact command receipt and current projection before acknowledgement. It
does not install any profile, modify divergent local bytes/balances, reload, or
report full sync. A clean fully hydrated profile retains normal reload behavior.

Both snapshot reconciliation paths treat the exact structured
`LEGACY_COMMAND_REQUIRED` refusal as `blocked / legacy_command_required` after
preserving both originals. This lets normal hydration establish partial recovery
instead of falling into a generic restore failure. No alternate snapshot write,
automatic reward conversion or suppression of the server guard occurs. Other
errors, failed CAS and failed read-back keep their existing failure behavior.
Pre-command achievements without immutable operations still require audited
recovery: acknowledging a queued command does not resolve those divergent facts.
No new persisted field, RPC, SQL migration or Auth change is required.

Only an explicitly missing read-only capability endpoint permits older-server
compatibility on an unmigrated account without an existing command intent.
Never downgrade after an attempted command or ambiguous response. Production
application requires separate approval; rollback retains RPCs, authority trigger,
receipts and intentions. Older clients can read, but cannot overwrite migrated
reward facts. Standalone daily/spending cutover and audited repair remain open.

Delivery boundaries, durable intent ownership, V1/V2 compatibility and the writer
cutover still required for #391 are documented in [Cloud recovery](CLOUD_RECOVERY_391.md).

Canonical outbox inspection distinguishes an empty readable queue from an incomplete read of its stores. A temporarily inaccessible backend retains a visible pending check and bounded retry; readable independent intentions may still recover. The replay guard is acquired before asynchronous enumeration, and cancelled scheduled work rechecks its generation before starting. Neither an unreadable record nor a missing badge is an acknowledgement.

An exact V2 command recovered by owner, operation, quest and immutable facts uses the badge verdict in the verified server receipt and current profile. A difference in the original local badge prediction does not keep that command pending. The device archives both the local intent and original receipt before retiring the queue entry. A recreated capture with different facts still needs proof that the server result covers it. The startup and reconnect journals record only the recovery stage and classified error code when replay fails.

Canonical retry policy is local metadata, separate from immutable victory evidence. `lumenCanonicalVictoryRetryV1:<user>:v2-<operation>` (or `v1-<encoded quest>` for old intentions) records only `version`, `userId`, `questId`, `operationId`, `intentCreatedAt`, `kind` and a sanitized error `code` in the existing IndexedDB store or localStorage fallback. It grants nothing and is not uploaded to the cloud profile. Unknown/transient failures retain bounded retry; an unconfirmed authentication failure pauses the account queue until a successful authenticated profile read, and an explicit request/permission/validation refusal pauses that quest for review while independent quests continue. A refusal is not proof that the reward is invalid: nothing is discarded. Verified server evidence takes precedence over either a returned error or a thrown/lost response. Classification uses status and structured codes, not provider message text; see [PostgREST error contracts](https://docs.postgrest.org/en/stable/references/errors.html).

Auth events alone cannot release a pause: the captured user/client must still match after the read and password/auth recovery must remain clear. Explicit **Réessayer** clears only that account's retry metadata before rehydrating; original intentions remain until server proof. A malformed retry record holds its quest for review and survives enumeration; explicit retry may reset this policy metadata without changing victory evidence. Failed metadata writes keep a session-only hold and report that it was not persisted. Older saves default to no pause; earlier clients ignore these sidecars, so a rollback can resume their previous retry behavior and must preserve all intentions. No SQL migration, balance, reward, entitlement or guest-save field changes.

Isolated ledger recovery: after verified cloud hydration reaches a same-owner local `partial_reconciliation`, an ephemeral permission bound to the authenticated user and exact client permits queued canonical ledger commands while full-profile readiness remains false. No local profile, in-memory progress, balance, baseline or legacy snapshot is installed or uploaded by this replay; only the verified intention is acknowledged. A full-hydration reload is forbidden in this state, and the global sync failure remains visible. Account/client changes and a new hydration invalidate the permission. Auth/password recovery, hidden/offline state, in-flight profile writes and active canonical play still hold replay; unverified restoration failures do not grant permission. This does not unlock new gameplay or authorize legacy rewards/daily/spending while reconciliation remains blocked.

Canonical command receipts (additive migration `20261018153436_canonical_command_receipts.sql`): V2 operation IDs can reach `lumen_commit_canonical_command` after authenticated `lumen_canonical_command_version` verifies protocol 1. The account is derived only from `auth.uid()`. Private `lumen_commands.canonical_receipts` owns immutable `(user_id,operation_id)`, `request` (protocol version, operation ID, quest ID, badges, performance), `outcome.newlyCompleted`, and `recorded_at`. The row is inserted in the same transaction as the existing canonical ledger/reward; it stores no whole profile, email, token or provider error. The player profile row is locked before receipt lookup and ledger invocation, retaining existing CAS/ledger serialization. A reused ID with different quest/evidence is refused, even if the quest is already solved. Separate operations still share the existing one-first-reward-per-quest constraint; separate badge runs never synthesize mastery.

`lumen_get_canonical_command` independently reads only the current account's receipt. Both command and receipt lookup require `p_expected_user_id`, copied from the captured intention owner and compared to `auth.uid()` before any access or mutation. This is a scope assertion, never an authorization source: all table predicates still use the authenticated ID. It prevents a late SDK token/account switch from sending an old intention under a new account even before the UI receives the auth event. For this protocol, both an exact receipt match and verified profile completion/requested badges are required before acknowledging a local intention, including after a lost response. Receipt outcomes describe the original command; duplicate calls return that outcome with the **current** profile, not an obsolete saved snapshot. No existing profile or V1/V2 intention is backfilled, rewritten or deleted by the migration. Public RPC wrappers use invoker rights; privileged implementations remain in the separate non-exposed `lumen_commands` schema, with fixed empty search paths, explicit auth checks, RLS and no direct client table privileges. Existing `lumen_private` auth-mail permissions remain untouched. See [Supabase function security](https://supabase.com/docs/guides/database/functions#security-definer-vs-invoker).

Deployment compatibility: an explicit `PGRST202` + HTTP 404 from the read-only version probe permits the existing ledger path; unknown responses, timeouts, auth errors or 5xx do not downgrade. Protocol 1 support is cached only in the current SDK client. Once a command is attempted, there is no fallback to another writer. V1 intentions have no invented operation ID and retain the existing ledger path. Old clients continue their existing ledger behavior; immutable command identity applies only to the new protocol. Rollback must retain receipts and their lookup functions; never delete them or reinterpret IDs. Keep the existing ledger during staged cutover. The migration is additive and requires separate reviewed production application; a merged client alone does not activate receipts on an older database. No receipt retention/deletion job is introduced: removing a receipt weakens command identity guarantees. This is a foundation for later legacy/daily/spending commands, not their implementation.

**Protected product invariant (#248):** anything earned or purchased by an authenticated player must be durably retrievable after another-device sign-in, PWA reinstall, local cache loss, reconnect or migration. Never replace a nonempty cloud record with an empty or stale local snapshot.

### Data ownership and invariants

Play price loading (#729/#731): `createPlayPriceLoader` in `persistence/play-billing.js`
owns ephemeral provider availability, validated labels and safe diagnostic reasons.
`game-screen.js::renderAdventureOffer` refreshes the currently mounted offer after
loading/retry; these labels never persist, write purchases or grant entitlements.
The Play context requires provider prices even when its service fails, and stays
excluded from Stripe during retries. Existing server verification and hydration
remain authoritative. See [Play diagnostic and owner checklist](../android/PLAY.md).
| Data | Canonical source | Restore / merge rule |
|---|---|---|
| Quest completion, constellation unlocks, stars and badges | Authenticated cloud player record | Preserve earned achievements; deduplicate by stable quest/attempt identity; merge by documented progression semantics, never blind whole-profile replacement |
| Performance history and active attempts | Cloud after confirmed sync; offline changes pending | Stable identities, explicit conflict and retry policy; preserve existing history |
| Earned/spent Éclats and purchased consumables | Server-side auditable ledger / transactions for paid or spendable balances | Atomic, idempotent grants and spends; never take numeric max, which could undo a valid purchase/spend |
| Purchased skills, cosmetics, Adventure packs | Server-side immutable transaction history and current entitlements | Verify purchase server-side, grant exactly once, recover on every authenticated device; refunds/revocations as auditable state changes |
| Guest progress | Local until safely claimed by authenticated account | Explicit non-destructive account-link/merge; warn about device-local risk before paid purchase |

These are **target contracts**, not a claim that all implementations already exist. Adding paid commerce must not ship before server-side entitlements and tested restoration exist. An offline write is pending until server acknowledgement; do not label it cloud-saved prematurely. Use idempotency keys, stable IDs and authorization/RLS; separate Lumen data and SoldeZen data even when sharing a Supabase project. Test old schema/profile upgrades and delayed/out-of-order updates.

Any added player field MUST have a documented owner, cloud write/read, reconciliation policy, migration/default for old saves, and a regression test. Follow the [cloud persistence regression matrix](TESTING.md#cloud-persistence-regression-matrix) and PR impact checklist. Do not silently suppress or delete tests.

Performance qualification metadata (`performances[quest].lastQualifiedAt` and `lastQualifiedDay`) records cooldown state, not an immutable reward receipt. Reconciliation retains the latest valid timestamp and its associated local calendar day; equal instants use a deterministic day/string tie-breaker. Legacy day-only records retain the latest valid calendar day when neither snapshot has a timestamp. An absent day on the latest timestamp remains null rather than borrowing an older qualification's day. Invalid metadata or contradictory run/reward evidence still blocks reconciliation. Cloud coverage checks must preserve this metadata so a stale restore cannot shorten the 15-minute cooldown. This merge never grants rewards, increments attempts, or changes balances/entitlements. Existing verified recovery backups, compare-and-swap and read-back verification remain required; no schema migration is needed.

Performance summaries are cumulative records, not per-run reward receipts. Known numeric schema versions 2 and 3 reconcile to version 3 without recomputing badge eligibility; earned V2 mastery remains grandfathered, and merging separate badge flags never manufactures mastery. `attempts` and the summary's `stars` retain the largest observed nonnegative safe integer; attempts are only a conservative lower bound because snapshots have no run IDs, and are never summed. Best times and qualification cooldowns keep their existing merge rules. Differences involving unknown schema versions, invalid counters, conflicting run/receipt evidence and other unclassified fields remain blocked. Coverage checks reject restoring an older version or smaller summary counters. No reward, currency, entitlement or completion is granted by this summary merge; both recovery snapshots, CAS and verified read-back remain required.

Canonical snapshot protection (#391): `protect_canonical_snapshot` checks every
update of `lumen.profile_snapshots.payload`, including legacy backup and CAS
RPCs. A completed canonical quest, its first-completion metadata and earned
badges cannot disappear from a replacement snapshot. Missing/null state is
compatible with historical-only profiles; malformed state is refused. Badge
upgrades remain possible, and no numeric maximum is imposed on spendable
balances or revocable entitlements. This guard does not authorize automatic
repair of existing divergent data, protect deletion/account removal, or make
all legacy rewards server-authoritative. Its migration preflight refuses an
existing ledger/snapshot mismatch without rewriting player rows.

Cloud diagnostics (#398): local diagnostic history, local health counters and
the existing authenticated `lumen_record_sync_health` RPC are independent
best-effort channels. Quota, denied storage, corrupt local history or a logging
failure must not suppress the server incident signal or alter player state.
Remote payloads retain only event/reason/outcome/version, with identity derived
from the authenticated server session; no profile or token is transmitted.

## Client
The current topology is described [at the start of this document](#current-architecture).
The extraction records below describe the October 2026 baseline, not current
worker/cache policy, SDK distribution or test totals.

The #21–#26 migration starts from main `dcd9f3c872e623541be698edc212b64589d3b164`. Rules, catalogue, badge semantics, progression, tutorial, UX, storage keys and backend contracts are preserved. Issues #30/#31 are explicitly excluded. The stage descriptions below record the incremental extraction; the navigation map describes the final source layout.

## Astronomical generation contract (non-negotiable)
The canonical source of a constellation's visual geometry is a versioned, legally reusable stellar catalogue and documented atlas line convention, **not** manually sketched SVG points. New Adventures use IAU identities and stable HIP identifiers, extract complete RA/Dec coordinates, then derive geometry with the shared projection function. One reference constellation may back many quests; do not regenerate its sky geometry for each quest. Generation MUST reject missing reference stars/segments, invalid mapping, licensing uncertainty, and unsupported figures rather than silently substitute arbitrary shapes. Keep the legacy constellation data and player-earned star indices unchanged unless a lossless, tested compatibility/migration path is proven. A new cataloguing or rendering feature ships with completeness, visual, licensing/attribution and cloud-persistence tests. This requirement applies to all future automated generation, not only the current 40-constellation migration.

## Evolving catalogue contract

### Adventure addition is data-driven, not code-driven
Adding Adventures/packs, constellations and quests is a routine **catalogue-content update**. No fixed maximum (100/200/300 quests, fixed pack count or fixed constellation count) may be encoded into any consumer. All identifiers, campaign boundaries, page counts, completion states, unlock requirements, purchase entitlement mappings, cloud/local restoration and analytics must derive from a validated content registry. A fixed **page size** is allowed for presentation, but must never impose a fixed catalogue total. Stable identities and ordinal continuity must survive growth; adding content must not renumber previously saved quests or invalidate badges and entitlements. Availability and purchases are access policies, **not** catalogue-size constraints. A data-only addition should not require modifications to game-screen logic, authentication, persistence or UI flow. If an adapter needs editing for each new pack, correct the architecture rather than adding another hard-coded case.

Validation must include synthetic multiple-Adventures growth with unequal constellation sizes, empty/newly locked packs, a previously completed last quest, cloud and local legacy save restore, dynamic UI paging, purchase-right lookup, and a next-quest transition crossing an Adventure boundary. Never use historical fixture counts as production limits.


Catalogue expansion is an expected operation. Features must work with the content described by the loaded catalogue, including future additions, without requiring manual replacement of quest, constellation or star totals. This concerns curated content shipped with the application; it does not introduce runtime random puzzle generation or require a new remote catalogue service.

Use the appropriate source of truth:

| Concept | Owner / calculation |
|---|---|
| Audited puzzle inventory, including unused grids | `catalogue.js`: `CAT` |
| Scheduled quest → grid assignment | `data.js`: `CAMPAIGN_SIZE_SCHEDULE`, `CAMPAIGN6_ORDER` |
| Campaign/pack quest count, stable IDs, access policy | `content.js`: content registry, `baseCampaignQuestCount()`, pack metadata/access functions |
| Quest constellation, its range, current endpoint/completion | `progression.js`: `chapterForGrid()`, `constellationGridRange()`, `campaignQuestCount()`, `isCampaignFinalQuest()`, `isCampaignComplete()` |
| Sky target and exact quest rewards | `data.js`: constellation star counts and derived `SKY_TARGET`; `progression.js`: `skyStarsForGrid()` |

Do not use the number of all catalogue grids as the campaign length, or the campaign length as an entitlement decision. Content helpers belong to their domains; a new feature should use those helpers rather than create another count, state store or magic fallback. Display totals, result cards and analytics must use the same definitions as gameplay.

Preserve existing identities and ordering when appending content. Numeric quest indices remain persisted legacy keys; reordering or removing a quest or changing its grid requires a deliberate migration, not an incidental catalogue edit. Restore old local/cloud saves against the current content boundaries, retain earned badges and history, and resume an existing active attempt. A player who completed the old campaign must reach the first new quest. Completion acknowledgements must be scoped to the relevant content endpoint so an old finale acknowledgement does not suppress a new one.

Before delivering a feature or extension, assess loading/next/replay/reset, final victory, local/cloud restore, guest/authenticated paths, reward allocation and caps, Mon ciel and constellation celebrations, shared results, onboarding milestones, pack access, analytics and backend validation. Change affected consumers and documentation in the same PR. Check cached/reloaded application behavior where applicable; a changed total must not erase a player's progress or farm rewards. Mark surfaces as unchanged only after checking their dependency on the affected content.

Tests must cross-check independent representations: quest counts against contiguous schedule coverage and constellation ranges, unique valid puzzle references, and reward sums against each constellation's displayed stars and the sky target. Simulate appending N+k quests with different constellation sizes/star counts, including a one-quest constellation. Verify an old completed/capped save, the new first quest, the new final boundary, reload and replay without extra rewards. Reject malformed content rather than adjusting assertions to accept it. Keep structural, uniqueness and explainability audits for every actual grid.

Historical fixture sizes and intentional teaching milestones remain explicit product contracts. For example, the protected first-100 schedule and Orion difficulty curve describe historical content, while the current campaign endpoint comes from the registry. Tests must preserve that distinction. Run `node scripts/quality-gate.mjs` after changing content/progression; see [TESTING](TESTING.md) and [GRID_CATALOG](GRID_CATALOG.md). Include a catalogue impact statement and the required onboarding impact statement in the PR.

## Modular refactor: stage #21 (historical implementation)

Native ES modules are served directly by the existing static host; no build tool or framework is required. At stage #21 the two former inline scripts shared one module scope to preserve their initialization order. `src/ui/format.js` contains the existing date/duration formatting functions. The other domains were then extracted in separately validated stages.

The application still owns one live board (`n`, `puz`, `state`) and one canonical `lumenProgress`. Functions that use those values must read current state rather than capture a board that becomes stale on reset/replay. The first startup phase initializes tutorial/auth/identity, then local progress, then board/campaign/handlers; cloud initialization remains last. The feedback button is bound by `setupBetaFeedback`; its former inline handler and `window.openBetaFeedback` bridge were redundant and removed at #26. `window.runHintTests` and `window.lumenDiagnostics` are the browser testing entry points, not additional stores of game state.

The service worker remains network-first for scripts and the HTML navigation remains network-only. Module paths are relative to their importing file; CDN Supabase loading still precedes application execution. `hiCells`, formerly an implicit global, is now explicitly declared in the shared module scope.

### Task navigation

| Change | Source | Validation |
|---|---|---|
| Date/duration presentation | `src/ui/format.js` | Browser suite |
| Rules/proof engine | `src/game/engine.js` | Browser suite + strict catalogue audit + `scripts/engine-equivalence.mjs` |
| Campaign/catalogue | `src/campaign/catalogue.js`, `data.js`, `progression.js` | Browser suite + strict catalogue audit + `scripts/campaign-tests.mjs` |
| Persistence/auth | `src/persistence/{local,cloud,config}.js` | Guest reload + `scripts/persistence-tests.mjs` |
| Board/tutorial/UI | `src/ui/{game-screen,tutorial,sound,styles}.js/css` | Browser suite + touch smoke + `scripts/ui-equivalence.mjs` |
| Analytics/identity/referral | `src/analytics/events.js` | `scripts/analytics-tests.mjs` + browser suite |
| Regression suite/diagnostics | `src/testing/{hint-tests,diagnostics}.js`, `scripts/{browser-tests,cdp-client}.mjs` | All-size browser suite + `scripts/module-structure-tests.mjs` |
| Mon ciel / Adventures / access | `src/campaign/content.js`, `src/ui/sky-navigation.js`, UI controller integration | `scripts/sky-navigation-tests.mjs`, `scripts/sky-navigation-browser-tests.mjs`, full learning/browser gates |
| Shell/module imports/PWA | `index.html`, `src/main.js`, `manifest.webmanifest`, `sw.js` | Module structure + browser PWA asset/registration checks |

`scripts/browser-tests.mjs` runs all 66 original cases plus three UX cases on each of the four board sizes through Chrome DevTools, followed by actual touch cycle/drag/reset and guest reload checks. Use an isolated guest profile, a local static server on port 8000 and Chrome remote debugging on port 9222. Pass a report path as its first argument. Endpoints can be overridden with `LUMEN_TEST_URL` and `LUMEN_CDP_URL`. The runner closes the isolated browser after testing.

`sky-navigation.js` owns only ephemeral browsing selection (Ciel, Adventure, page and overview/detail pane). It reads the content map and current canonical progress through injected getters; it never writes quest progression. The same component serves all viewports, with six cards/page and CSS-owned column layout. The controller retains ownership of quest loading, replay, attempts and celebrations. `content.js` is the only Adventure grouping/access policy. Existing legacy IDs remain stable when its new Adventure membership is assigned.

Browser diagnostics can inject a synthetic map catalogue without editing campaign grids or saves. This tests multiple skies, access changes, dozens of Adventures and hundreds of constellation cards through the real component. Synthetic map coverage does not replace strict audits of every actual playable grid.

## Stage #22: game engine

Historical extraction record — October 2026; current rules belong to GAMEPLAY.

`src/game/engine.js` exposes `createGameEngine(getBoard, getAutoCrossEnabled)`. It reads the current `{n,puz,state}` through the injected accessor and never accesses the DOM. Its API contains enumeration (`solutions`), automatic exclusions, stored-solution verification, Guardian conflict/validity checks, guided action checks and the existing proof engine. Algorithms, traversal order, reasons and hint text are retained. `solutions(board)` accepts an explicit board for the guided hypothetical placement, avoiding any mutation of application state during that calculation.

Victory validation is now called by the renderer through `validateGuardians`; rendering and celebrations remain in the application. The catalogue audit and offline generator import the same engine used in the browser instead of copying its source from HTML. `scripts/engine-equivalence.mjs` compares complete proof objects and guided/error/enumeration outputs against main commit `dcd9f3c872e623541be698edc212b64589d3b164`, across every catalogue grid and automatic-marking modes. An optional first argument supplies that baseline HTML without invoking Git.

## Stage #23: campaign

Historical extraction record — October 2026; current catalogue/progression contracts take precedence.

`src/campaign/catalogue.js` owns `CAT` and `LEVELS`; `data.js` owns quest metadata, fixed schedule, constellation shapes/counts and existing badge display definitions. `progression.js` exports pure campaign calculations and `createCampaign(getProgress, saveProgress, getAttempt)` for calculations that use the current canonical progress/attempt. It retains the existing performance recording and badge rules verbatim in behavior; #30/#31 remain out of scope. UI navigation, quest loading and celebration orchestration belong to the UI controller.

`scripts/campaign-tests.mjs` preserves original catalogue and historical data/reward comparisons against the starting main commit, and protects the first 100 schedule assignments against the immutable pre-wave-2 commit. Current boundaries, constellation rewards and registry coverage derive from content data. It checks four historical progress fixtures, capped-save recovery and hypothetical future extensions. Both the strict audit and generator import catalogue/campaign modules directly; the generator's optional write targets `src/campaign/catalogue.js` instead of HTML.

## Stage #24: persistence

Historical extraction record — October 2026; current persistence follows the cloud contract above.

`src/persistence/local.js` exposes `createLocalPersistence(storage,getProgress)` for existing load/save behavior. `cloud.js` exposes `createCloudPersistence(model,hooks,environment)` for profile, entitlements, auth initialization, progress and daily synchronization. `config.js` contains the same public client URL/key. No backend schema, RPC, auth provider, SDK version or storage format changed.

The model adapter has explicit getters/setters for the existing auth/progress/quest fields, so async operations observe the same live values as before. Hooks retain UI refresh and existing campaign calculations. DOM-dependent profile/auth presentation remains in the cloud module through its injected environment; it is a documented coupling, not an additional source of truth.

`scripts/persistence-tests.mjs` compares outputs, serialized progress, RPC payloads and callback effects against starting main using four local fixtures and five simulated cloud scenarios. It includes denied storage, malformed data, guest mode, empty/existing/sparse cloud progress, reconnect/sign-out and reported network errors. Real guest reload is exercised in Chrome. Live OAuth login and live authenticated cloud writes are not claimed or performed by these tests.

## Stage #25: UI and input

Historical extraction record — October 2026; subsequent UI modules and behavior have evolved.

`src/main.js` starts `startGameScreen()` from `src/ui/game-screen.js`. This controller owns the one live board/attempt state, composes the game/campaign/persistence APIs, binds events and orchestrates rendering/navigation/celebrations. `tutorial.js` owns the existing general-help walkthrough; `sound.js` owns audio and its preference; `styles.css` is the existing CSS moved without rule changes. HTML is now markup plus stylesheet/CDN/module entry points.

The scripted coach, assistance restrictions and all timings remain unchanged. The pointermove callback has a name (`moveDragCross`) so source/performance tests can inspect the actual handler after it leaves HTML. Actual Chrome touch tests also observe board child mutations and reject a full board rebuild during drag. The 66 browser regression cases are retained; only their two HTML-source lookups were updated to inspect the real module handler.

`scripts/ui-equivalence.mjs` compares rendered board DOM, geometry, cell colors/borders and control text/visibility/enabled states with starting main. It covers empty/marked boards for quests 1, 3, 12 and 48 on 390x844, 360x640 and 1440x900 viewports (12 scenarios, both mobile and desktop). To reproduce, serve the starting main HTML temporarily as `.refactor-baseline.html` next to the current page in the isolated browser test setup, then remove that temporary file. Reports are under `docs/validation/refactor-ui-equivalence.json`. Analytics and the suite were subsequently extracted in #26.

## Stage #26: analytics, tests and final boundaries

Historical extraction record — October 2026; use the current gate for suite inventory.

`src/analytics/events.js` exposes `createAnalytics(getClient,environment)`: anonymous/session identity, existing event RPC payloads and referral sanitization. The UI calls it at the original startup/event locations, preserving event order. The client accessor reads the current Supabase client after async initialization. `scripts/analytics-tests.mjs` compares identity storage, event names/payloads, sanitized referrals and failed-network warnings against starting main in eight scenarios, without live writes.

`src/testing/hint-tests.js` owns all 66 original cases; `diagnostics.js` owns browser test orchestration and snapshots. Both receive explicit live state/API adapters from the controller. `window.runHintTests` and `window.lumenDiagnostics` remain the supported browser entry points. No test was removed. The development Chrome runners share `scripts/cdp-client.mjs`. `scripts/module-structure-tests.mjs` checks import targets/cycles, shell boundaries, original CSS and preservation of every case label.

The obsolete inline feedback handler/global bridge was removed after verifying the button already has its original listener. HTML retains the full markup because its IDs, accessibility attributes and DOM ordering are consumed by the unchanged UI. No substantial business logic remains in HTML. There are no compatibility copies of extracted domain algorithms.

Remaining coupling: `game-screen.js` is still a sizable imperative UI controller, owning scripted onboarding, rendering, event binding, reward presentation and PWA prompts. Cloud profile/auth presentation uses injected DOM references. Some historical regression cases inspect source strings rather than exercising every real integration. These are intentional boundaries of this behavior-preserving migration, not claims of complete UI decomposition or live backend validation.

The final browser gate also verifies active/controlling service-worker registration, manifest display/start URL, successful icon/module asset responses and absence of uncaught startup/runtime exceptions. Navigation stays network-only and assets network-first as before; full offline navigation, live OAuth, production analytics and notification delivery are not asserted.

## Subsequent UX changes (#16/#17/#19)

Historical record — October 2026. PR #38 intentionally changed hint vocabulary,
primary success CTA and rules presentation after the behavior-preserving
extractions. `setupRulesHelp()` bound the on-demand rules modal; the scripted
interceptor exempted that modal. The compact result card was scrollable. That
snapshot contained 69 cases (66 original plus three UX regressions), not the
current total. Current rules and checks are owned by GAMEPLAY and TESTING.

## Local/guest mode
Guest play is first-class. Progress is stored in localStorage under `lumenProgressV1`; tutorial, install/push choices, anonymous/session identity and UX preferences also use localStorage keys.

Anonymous users are tracked through an anonymous identifier/session so usage can be measured without requiring authentication.

### Existing persistence contracts (inventory before #24 extraction)

Historical inventory — October 2026. These keys/RPCs document the extraction
baseline, not the complete current projection or writer authority. Consult the
[cloud contract](#cloud-persistence-contract) for current commands and recovery.

The canonical `lumenProgressV1` object retains `solved`, `historyBackup`, `badges`, `noHint`, `performances`, `xp`, `challenges`, `stars`, `shards`, `daily` (dates/rewards), `skyScore` and `skyHistoryVersion`. Keys are zero-based quest indices; cloud `p_puzzle_id` values are one-based. No schema/key migration is part of the refactor.

Other existing keys: `lumenTutorialSeen`, `lumenAnonymousIdV1`, `lumenReferral`, `lumenInstalled`, `lumenInstallLater`, `lumenWelcomeDayV1`, `lumenPushChoice`, `lumenManualCrossTipSeen`, `lumenGuidedErrors`, `lumenSound`, `lumenAutoCross` and the read-only legacy `regaliaAutoCross` fallback. The Supabase SDK retains its own auth storage.

RPC contracts retained: `lumen_get_profile`, `lumen_set_nickname(p_nickname)`, `lumen_get_entitlements`, `lumen_get_progress`, `lumen_save_progress(p_puzzle_id,p_duration_seconds,p_hints_used)`, `lumen_get_daily`, `lumen_save_daily(p_play_date,p_puzzle_id)`. Analytics and feedback RPCs remain separate responsibilities. Authentication retains Google OAuth with the current origin/path redirect, `getSession`, `onAuthStateChange` and `signOut`.

At the #24 extraction baseline, merging prioritized non-empty cloud history,
otherwise local/backup history and prefix import. That historical description
does not authorize current full-profile overwrites: owned receipts, transactional
commands and verified reconciliation now govern restoration under the cloud contract.

## Supabase
The client uses the shared Supabase project **SoldeZen** (`tjdjlavmusmncuszhsuw`).
Lumen is not a separate project in the Supabase project list. Application records live in `lumen`
and dedicated private schemas (including command and privacy machinery); public
RPC wrappers expose bounded, authorized operations. Relevant responsibilities include:
- profile/nickname;
- progress save/load and local-to-cloud migration;
- analytics event tracking;
- daily play;
- entitlements;
- feedback and difficulty rating.

Owner authorization recorded on 17 November 2026: read-only diagnosis may inspect
the Anupon account's ranking attempts and victory receipts across quests to trace
queue dependencies. This standing authorization excludes production writes and
data from the other applications sharing SoldeZen. Keep player identifiers,
tokens and raw save payloads out of public reports.

Google OAuth is supported. When a local player signs in, local solved history must be merged to cloud rather than discarded.

## Analytics
Events include puzzle start/completion, hints, sharing/referral, installation and related engagement events. Referral parameters are sanitized before analytics.

## PWA
Installation follows the initial welcome/learning flow and meaningful engagement,
using current `maybeOfferInstall` guards in `game-screen.js`; installed apps and
deferred offers remain excluded. Push/reminder permission requires explicit user
action. `setupAppUpdates` preserves the welcome on first controller acquisition
and reloads once on controller replacement, with OAuth-return exceptions. Manual
refresh only deletes `lumen-assets-*` caches, never player localStorage/IndexedDB.

Push support should not be considered complete merely because subscription/server code exists: service-worker receipt/display and end-to-end delivery must be verified.

The [daily push foundation](DAILY_PUSH_1032.md) adds account-level consent and
separately enrolled devices, gated off by default and independent from the
legacy transport. It adds no profile, progress, rewards or entitlement writes.

## Security
The public Supabase client key in browser code must be treated as public. Security must rely on RLS/RPC authorization, not secrecy of browser credentials. Never add service-role keys or other server secrets to this repository.


## Anonymous player observability
Anonymous play is a deliberate product mode, not an error state. Analytics should make it possible to distinguish:
- an anonymous installation/player identity;
- sessions/visits for that identity;
- authenticated user identity after sign-in;
- campaign progress such as solved quest count/current constellation;
- key engagement events such as puzzle start/completion, hints, replay, share and install.

Do not equate the number of authenticated Supabase users with the total player population. Guest players may exist only through local progress plus anonymous analytics.

When a guest later authenticates, progression merge must preserve the strongest valid continuous progress. Analytics identity linking should avoid double-counting where practical while keeping authentication data and gameplay analytics responsibilities distinct.

## Data ownership principles

Canonical stable-ID quest replays use `lumen_commit_canonical_victory`, the same
transactional server ledger as first completion. Under the player row lock,
replays merge explicitly earned badges monotonically without changing XP,
stars, first-completion performance, currency or entitlements, and without a
second reward event. Maîtrise must be explicitly earned on one run, never
inferred from accumulated badge flags. The client confirms every requested
badge by reading the cloud profile before acknowledging its durable outbox
entry; an existing solved flag alone does not confirm a replay upgrade (#453).
Campaign truth (catalogue, quest order, constellation mapping and rules) belongs to version-controlled application data/code. Player-specific mutable state belongs to local persistence and/or Supabase.

Derived UI counters should be recomputed from canonical state rather than becoming independent sources of truth. This is especially important for solved-quest totals, constellation progress, stars and unlock state: duplicated counters can drift and previously caused visible inconsistencies.


## Attempt lifecycle

Timed play is owned by `src/game/attempt-engine.js`, not by screen-open time. A canonical attempt has a stable `attemptId` and moves through `READY -> RUNNING <-> PAUSED -> COMPLETED`, or to `ABANDONED`. The engine measures accumulated active duration only.

A newly displayed board starts in READY behind a protective mask. The first intentional board gesture starts the attempt. Backgrounding pauses a running attempt; returning never silently resumes it. Reload restoration also returns a previously running attempt as PAUSED. Board state, accumulated duration, assistance and reset count are persisted with the attempt.

Menus and in-game dialogs (#925: Social, Account, Help, Report, Share, friends/challenges panels, confirmations) use this same pause through `src/ui/menu-pause.js`: a RUNNING attempt is paused when the first opens (opaque mask, inert board) and resumed once when the last closes, after a 150 ms grace period that covers chained menus. An attempt already paused stays paused; backgrounding while a menu is open releases the pending resume. Mon ciel is a navigation destination and keeps its prior behaviour. The badge/ranking cooldown is wall-clock time from the qualifying start and is not affected by any pause.

Reset clears the board while retaining attempt identity, elapsed active time and assistance history. Campaign, replay and challenge share this lifecycle; badge eligibility (#30) and challenge one-shot business rules (#18) remain owned by their respective features rather than duplicated in the engine.

## Social challenge architecture (#18)

Social challenges use the existing static/PWA client plus Supabase RPCs. `src/campaign/social-challenge.js` owns the domain rules and RPC adapter; `game-screen.js` only orchestrates UI/gameplay. The normal board, rule engine and attempt engine are reused: there is no duplicate challenge gameplay implementation.

Backend objects:
- `lumen.social_challenges`: immutable sender snapshot (quest, qualifying-run performance and its `source_first_play` provenance, sender identity/display name);
- `lumen.social_challenge_participations`: one row per challenge + participant identity, with started/completed/abandoned state, performance and sender read/push state;
- `public.lumen_push_subscriptions`: existing PWA subscription store, extended with authenticated/anonymous ownership and a social-notification preference.

Challenge URLs contain only an opaque UUID (`?challenge=<id>`). They contain no nickname, time, badge, email or other PII. The pre-play RPC intentionally withholds the sender's performance until that participant has completed/abandoned; the sender can always inspect their own snapshot.

Authenticated ownership uses `auth.uid()`. Guests use the existing stable anonymous browser ID and must provide a 2–24 character display name before social participation. The unique server key `(challenge_id, participant_key)` makes a normal guest/browser one-shot. Clearing browser storage or changing browser/device can bypass guest identity, so the product must never claim absolute anonymous anti-cheat.

Challenge writes go through SECURITY DEFINER RPCs while both social tables keep RLS enabled and no direct client write contract. The live migration is named `lumen_social_challenges`; its repository companion is `supabase/migrations/20261004_lumen_social_challenges.sql`.

The existing `lumen-push` Edge Function also owns challenge-result delivery. A completed participation triggers a server-verified challenge-result notification to subscriptions owned by the sender. Push payloads reveal only that a result exists, not the result itself, and deep-link to `?myChallenges=<challenge-id>`. Notification tags are challenge-scoped so repeated results for the same shared link collapse instead of flooding the device.

One challenge link may have many independent participants. “Mes défis” is therefore sender-centric and shows participant count, unread results and each terminal result. This data model intentionally leaves sender/recipient account links compatible with the later Social V2 issue without requiring an internal friends/inbox system now.

### RPC routing matrix and recipient invariants (#883, audited 2026-11-20)

The client routes on the challenge's **stored grid revision**, not on whether a
numeric ID exists. Public `lumen_start_social_challenge` /
`lumen_finish_social_challenge` are wrappers (20261108061843) that only refuse
`grid_revision<>0`, then delegate to the private one-shot implementations in
schema `lumen`; a stable revision-0 challenge is therefore valid on them.

| Challenge kind | Snapshot identity | create | get / Mes défis | start / finish |
|---|---|---|---|---|
| Historical number (legacy index, incl. #650/#692 soft revision 1 of quests 3–7) | `questId`=legacy+1 + `gridRevision` played (#887) | `lumen_create_qualifying_challenge` (played revision) | `lumen_get_quest_challenge_v2` / `lumen_list_quest_challenges_v2` | revision 0: `lumen_start/finish_social_challenge`; revision > 0: `lumen_start/finish_quest_challenge_v2` |
| Stable ID, grid revision 0 | `stableQuestId`, `puzzle_id` null | `lumen_create_quest_challenge` (rev 0) | same v2 reads | `lumen_start/finish_social_challenge` |
| Stable ID, grid revision > 0 | `stableQuestId` + `gridRevision` | `lumen_create_quest_challenge_v2` | same v2 reads | `lumen_start/finish_quest_challenge_v2` |

Reads fall back to `lumen_get_quest_challenge` then `lumen_get_social_challenge`
only on `PGRST202` (older server).

#887 (migration `20261122110000_challenge_grid_revision_887.sql`, additive,
idempotent): a challenge is pinned to the board its sender **played**. The
client sends the attempt's `gridRevision` on the numbered path too; the writer
accepts 0 or the quest's registered revision. An older client that still sends
0 on a revised quest is corrected from the sender's own official run on that
quest (`lumen_commands.ranking_runs`, started ≤ 30 min before), the same
evidence rule as the one-time repair `lumen.repair_challenge_grid_revisions_887`
(private). Production audit 2026-11-21 (aggregates only): 5 numbered challenges
on quests 3–7; the one from 2026-10-04 is revision 0 (correct); the 4 from
2026-11-18/20 had a sender run on revision 1 started 0–2 min before and are
repaired to revision 1. Recipients resolve revision 0 with the original board
and revision 1 with the onboarding board (`resolveChallengeQuest`). Results that
were already played on the other board keep every value and get
`social_challenge_participations.board_mismatch=true`; `get_v2` exposes
`participant_board_mismatch`, `list_v2` exposes `participants[].board_mismatch`,
and `duelOutcome` returns `different-board` (both times shown, no winner).
Limit: a guest on a stale client has no server run, so its declared revision 0
is kept. Old clients cannot open repaired links (v1 readers and start/finish
wrappers refuse revision > 0: `challenge_grid_update_required`).

#927 (migration `20261122120000_current_nicknames_927.sql`): **one account =
its current nickname everywhere**. Rankings, the daily board, the challenge
inbox and friends already read `lumen.profiles`; the challenge readers
`lumen_get_social_challenge` (sender and caller names),
`lumen_list_social_challenges` and `lumen_list_quest_challenges_v2`
(participant names) now resolve, at read time, the ready nickname of the
account ID through the private `lumen.public_nickname(user, fallback)`. The
stored snapshot is only a fallback: guests/anonymous players (never matched by
an equal name) and accounts without a ready nickname keep it; erased senders
are already anonymized (« Compte supprimé »), erased participants removed.
Snapshots stay in the database. No time, rank, badge, status, link or owner
changes; no client cache holds names (notifications are rebuilt from current
lists, an « accepted » notice keyed by an old name simply expires).

### Private circles (#929, EPIC #928 V1)

**Switched off since #928 (owner's decision, 11 December 2026).** Circles are not
offered to players any more; #930 (circle challenges) and #931 (seasons, trophies)
are abandoned. Nothing was deleted: the four tables below, their rows and their
erasure rules are as they were. Friends, direct challenges, the daily challenge and
the public rankings do not use these functions and are unchanged.

- **Server** (migration `20261212110000_private_circles_off_928.sql`, additive,
  idempotent): `lumen_commands.feature_flags` `private_circles`, off; a missing row
  reads as off. Every `public.lumen_circle_*` RPC identifies its caller through
  `lumen.circle_caller()`, which refuses with `circles_disabled` before anything is
  read: same answer for a member, an outsider or an account without nickname. The
  switch planned by #929 had never been shipped: until this migration every account
  could call these functions.
- **Client** (`src/ui/circles.js`): `PRIVATE_CIRCLES_ENABLED = false`. « Mes cercles »
  (hidden in the page itself), its invitation counter and every circle screen are
  gone and no circle request is sent. An old `?circle=` link opens one message
  (« Les cercles privés ne sont plus disponibles dans Lumen… »), for accounts and
  guests alike, and is removed from the address. A client that still draws circles
  (old cache) is refused by the server and shows the same message.
- **State observed in production before the switch** (aggregates only, 11/12/2026):
  1 circle, 3 memberships, 1 link, no pending invitation, nothing created or joined
  since 22/11/2026, the day #929 shipped.
- **Going back** (no data to restore): 1. `update lumen_commands.feature_flags set
  enabled=true,updated_at=now() where name='private_circles';` 2. publish a client
  with `PRIVATE_CIRCLES_ENABLED = true`. The CI step of #928 replays the whole #929
  fixture with the switch on.
- **Final removal** is a separate lot, not started: delete `src/ui/circles.js`, its
  markup, styles, copy and suites, then drop the `lumen_circle_*` functions; the four
  tables hold personal data (memberships, invitations) and need an owner's decision
  on retention before any `drop` (destructive migration, explicit authorisation).

Migration `20261122130000_private_circles_929.sql` (additive, idempotent).
Accounts with a ready nickname only (`lumen.social_caller`). Privacy model as
#35: every row has exactly one owner and there is no foreign key between Lumen
tables, so Lumen erasure (`lumen_privacy.policy()`, registered here) removes a
player's rows only; triggers keep circles consistent.

| Table | Owner (erasure) | Notes |
|---|---|---|
| `lumen.circles` | `owner_user_id` | name 2–30 chars, nickname character rule + apostrophes |
| `lumen.circle_members` | `user_id` | role `owner`/`member`, one owner per circle |
| `lumen.circle_invites` | `recipient_user_id` | friend invitations; `declined_at` drives the 24 h cooldown |
| `lumen.circle_links` | `created_by` | only `sha256(token)`; 7-day expiry; revocable |

Triggers: a member leaving (or erased) makes the oldest remaining member owner;
the last member leaving deletes the circle; deleting a circle deletes its
members, invitations and links. Tables have RLS and no direct grant; the
`public.lumen_circle_*` RPCs (`list`, `create`, `rename`, `delete`, `leave`,
`remove_member`, `detail`, `invite_friend`, `respond`, `link_create`,
`link_revoke`, `link_preview`, `link_join`, `board`) are `SECURITY DEFINER`,
granted to `authenticated` only (anon revoked explicitly, since hosted
Supabase grants it by default). Owner-only: rename, delete, invitations, links,
removal. A non-member gets the same `circle_not_found` as for an unknown circle;
an unknown, expired or revoked link the same `circle_link_invalid`. A valid
link preview shows only the circle name, its owner's nickname and its size.
Owner decision (2026-11-21): 20 members per circle, 10 circles per player
(owned or joined), 3 active links per circle, 20 pending friend invitations per
circle, 24 h before re-inviting after a refusal.

Private ranking (`lumen_circle_board`): the official ranked score
(`lumen_commands.ranking_scores`, seconds + penalties) of members for one quest
and grid revision, the public tie rule (`rank() over(order by score)`), no
virtual players, public filters (participating, ready nickname, not opted out of
the ranking); members without a time are only counted. The public board is
unchanged. Out of scope (#930/#931): collective challenges, seasons, points,
notifications, rewards.

Recipient invariants (`challenge-recipient-browser.mjs`,
`fixtures/challenge-rpc-matrix.sql`):
- the challenged grid is played even from a locked Adventure: `choose()` does not
  apply the campaign quest bound while `socialChallenge` is active, and challenge
  attempts never open an Adventure (`hasPackAccess` ignores `mode: challenge`);
- a challenge victory branches before every campaign mutation (no progress,
  reward, badge or entitlement);
- the server stores lowercase `started|completed|abandoned`;
  `challengeAttemptClosed` shows the result of a finished link instead of a new
  attempt, and the server never rewrites a terminal result;
- “Mes défis” labels rows with `challengeQuestLabel` (canonical visible ordinal),
  because `puzzle_id` is a frozen legacy index and is null for stable-only quests;
- `challenge_created` / `challenge_result_viewed` carry `stable_quest_id` and
  `grid_revision` so stable-only challenges stay measurable (#708);
- (#881 Lot 1) a recipient who has not completed the tutorial
  (`tutorialCompletedProof`) sees a rules summary and « Voir les règles » in the
  intro; reading them starts no attempt. During a challenge the rules help hides
  « Rejouer l'apprentissage » / « Revoir l'introduction », and
  `startLearningReplay` / the introduction replay refuse to run: both would
  have replaced the challenged grid by quest 1 and restarted its clock.

#889 / #888 (migration `20261121090000_qualifying_challenges_889_888.sql`,
additive): the `check(source_first_play)` constraint is dropped and the
versioned writer `lumen_create_qualifying_challenge` serves every kind
(historical number, stable revision 0 or registered revision). It refuses
`p_qualifying=false` and stores `p_first_play` as declared; the older writers keep
their first-play contract for older clients. The client falls back to them only
for a first win when the new writer is missing (PGRST202) and refuses a replay
rather than mislabel it. `lumen_get_quest_challenge_v2` / `lumen_list_quest_challenges_v2`
add `source_first_play`; the get also returns the caller's own
`participant_started_at` and `server_now` (never another participant's). The
client derives the resume plan with `challengeResumePlan`; a challenge attempt is
restored only for its own `challengeId` and a cross-device resume seeds
`activeDuration` with the server-measured elapsed time. Qualification itself is
declared by the client as for victory commands (the server echoes
`facts.qualifying`); the server cannot prove a guest's cooldown, exactly as it
could not prove a first play before.

Known limits: durations stay client-declared; a cross-device resume counts the
wall-clock time since the server start, pauses included. Old cached clients without these
fixes still show the previous behaviour until they update.

### Daily challenge (#882, EPIC #881 Lot 3)

Server contracts, data model, rules, anti-cheat limits and rollback are owned by
[DAILY_CHALLENGE.md](DAILY_CHALLENGE.md). Summary: one official ranked attempt per
account and Europe/Paris day (`lumen_commands.daily_runs`, primary key
`(user_id, day)`), pinned grid per day (`daily_puzzles`, seeded from
`content/generated/daily-schedule.json`: 23/11/2026 → 31/12/2036 since #1353, new days
inserted with `on conflict (day) do nothing`, so published days and overrides stay), general and friends rankings computed
from the same rows, ranks frozen in `daily_standings` after close + 6 h, disabled
by the `daily_challenge` feature flag until the gates of #882 are validated.
Client (PR B): a daily run is an isolated challenge run in `game-screen.js`
(`socialChallenge.daily`), started from `/?daily=1`; see DAILY_CHALLENGE.md §6 bis.
Privileges: hosted Supabase grants `EXECUTE` to `anon` on every new `public`
function, so revoking `PUBLIC` is not enough. `20261122100000_daily_anon_revoke_882.sql`
revokes `anon` explicitly; only `lumen_daily_today` stays guest-callable. New
account-only RPCs must revoke `anon` explicitly too.

### Friends and direct challenges (#35, EPIC #881 Lot 2)

Optional, accounts only; a guest still plays any challenge link without an
account. The public identity is the existing unique nickname
(`lumen.profiles.nickname`, `nickname_ready`); RPCs take and return
nicknames only, never an email or a user ID. Migration
`20261121100000_friends_direct_challenges_35.sql` (additive, idempotent):

- `lumen.social_friend_edges`: one directed edge per player
  (`outgoing` / `incoming` / `friends` / `declined`), so each row has one
  owner and Lumen erasure never touches another player's row. A trigger on
  `lumen.profiles` deletion removes the other players' edges towards an erased
  profile; account deletion cascades through `auth.users`.
- `lumen.social_challenge_invites`: owned by the recipient, keyed by an existing
  challenge ID **without** a foreign key or a new column on
  `lumen.social_challenges` (the erasure review only accepts the participation
  FK and a fixed anonymizable column list). The sender is the challenge's own,
  anonymizable `sender_user_id`; it is never copied.
- RPCs (`authenticated` only, SECURITY DEFINER, RLS on, no table grant):
  `lumen_friend_search` (exact case-insensitive nickname, no enumeration),
  `lumen_friend_find` (#972, migration `20261124100000_friend_find_972.sql`:
  partial, case- and accent-insensitive search over ready public nicknames;
  self excluded; ≥ 3 letters/digits, ≤ 20 chars; 8 per page, 3 pages max;
  60 searches per account per rolling hour in `lumen.social_search_budget`,
  one row per account, erased with the account; returns nickname + the
  caller's own relation only; exact > prefix > contains),
  `lumen_friend_request` (idempotent; crossing requests accept; limits: 30
  pending, 10 per day, 30-day wait after a quiet decline), `lumen_friend_respond`,
  `lumen_friend_remove`, `lumen_friend_list`,
  `lumen_challenge_send_to_friend` (own challenge, accepted friend, one invite per
  challenge and friend, 30 per day), `lumen_challenge_inbox` (received with the
  caller's own status, reference hidden; sent with each friend's status and the
  finished time).
- Both tables are registered in `lumen_privacy.policy()` with
  `lumen_erasure_guard` (same pattern as #729/#796). The rights export lists the
  rows, including the friend's technical ID, under its existing
  `thirdPartyReviewRequired` operator review.

A direct challenge is an existing challenge (created by the #889 qualifying-run
writer) delivered to a friend; the one-shot participation, resume (#888),
comparison and campaign isolation are those of the link challenge. The client
module is `src/campaign/social-friends.js`; the screen is « Amis et défis »
(`#friendsModal`), with « Envoyer à un ami » from the challenge share dialog and
from « Mes défis ». Duel presentation (#896, `src/campaign/duel-view.js`) reads the
same contracts: « Mes défis » rows (`source_*`, `participants[].name/status/
duration_seconds/autonomy/mastery/previously_played/completed_at`), the friend
inbox joined to them by `challenge_id` (participant matched by name, else by a
unique identical time), and, for a finished received challenge, the read-only
`lumen_get_quest_challenge_v2` (cached per session). No migration. No push or in-app notification beyond a small counter of
pending requests and received challenges on the entry button. Since #898 the
entry buttons (`#openFriends`, `#openMyChallenges`, `#inviteLumenFriends`) and
their counters live in the Espace social panel (`src/ui/social-hub.js`), keeping
their ids so the #35 code binds them unchanged. In-app notifications
(`src/ui/social-notifications.js`, PR B) are derived from the same reads
(`lumen_friend_list`, `lumen_challenge_inbox`, `lumen_list_quest_challenges_v2`);
no table, RPC or migration is added and nothing is pushed. The only state is
local, per account and device: `localStorage['lumenSocialNotificationsV1:<user id>']`
= `{version, baseline, outgoing[], accepted[], seen[]}` (lower-case nicknames of
pending outgoing requests to notice an acceptance, acceptances kept 30 days
while the friendship exists, ids already read; bounded, ids of vanished items
forgotten). The first observation on a device is a silent baseline (no flood of
old acceptances). Guests store nothing.

### Security-advisor note
Supabase reports the two social tables as `rls_enabled_no_policy` and the anonymous social RPCs as callable SECURITY DEFINER functions. For #18 this is intentional: guests are a product requirement, direct table access is denied by RLS, and the narrow RPCs enforce the ownership/one-attempt contract. These warnings are not a claim that the whole project is security-clean; unrelated existing advisor warnings remain and must be reviewed separately.

## Onboarding local preference (#569 / #576)

ui/onboarding-preferences.js stores presentation-only auto choice and viewed tip
IDs in lumenOnboardingV1:<owner-or-guest> (QA uses the existing qaKey namespace).
The owner is read dynamically at every access; no global lumenAutoCross or
regaliaAutoCross value is imported because its account owner is unknown. Old
saves default to on after manual quest 1. Lesson/challenge constraints only alter
the active UI. Quota/refused storage keeps a scoped in-memory choice for this
session; cache loss/new devices may reset preferences. These are local settings,
never cloud achievements, rewards, entitlements or a second progress store.
The board may initialize before Auth resolves. `refreshOnboardingPreferenceOwner`
reapplies the verified account's controls when readiness and owner change, without
recreating its board or attempt. Same-owner refreshes leave the active choice alone;
temporary teaching/challenge restrictions still take precedence.
The existing cloud autoCrossUnlockSeen marker retains its normal serialization
and recovery: quest 6 sets it only after unchecking, or observing unchecked.
No new profile field, RPC, table, outbox or cloud reconciliation rule is added.

## Current learning controller (#57)

`src/game/learning.js` is a pure, read-only lesson planner over the canonical board. It produces the expected cell actions and context-specific copy, using the audited opening grid and its `learnOrder`. `game-screen.js` enforces the interaction gate and presents the coach. It does not keep a second teaching board or persist a parallel lesson cursor; refresh resumes by deriving the step from the restored attempt board. Later placements spotlight the territory instead of the solution cell. Quest 2 is free play with optional drag advice. Explicit learning replay can still derive the historical gesture lesson from the same board using `dragLearningStep`. The transient pointer gesture freezes its permitted cells until release so completing the row mid-drag cannot mark unrelated cells. The older stage #25 descriptions above record the historical extraction, not the current learning behavior.

Since #1317 there is no reading step before the first Guardian: `tutorialQuestActive` (the scripted quest, unless skipped with `lumenSkipFirstGridTutorial`; explicit replays included) drives the coach and hides the mastery line. The badge explanation of the first victory is remembered on the device only, as the tip `badges` of `lumenOnboardingV1`.

Validation: `scripts/learning-tests.mjs` proves the five forced deductions and requested exclusions; `scripts/learning-browser-tests.mjs` exercises real touch/mouse actions, ignored taps, reload, drag, complete quest 1, free quest 2, direct ordinary continuation and optional Mon ciel navigation on 320x568, 360x640, 390x844, 768x1024 and 1440x900 viewports. Both are part of the CI gate.
### Server incident age and alert scope (#398)

`20261017181513_sync_health_incident_tracking.sql` versions the existing bounded
telemetry table and RPCs. A failure is either `hydration_failed` or
`hydration_reconciliation` with outcome `blocked`. Its age starts with the first
failure after the last `hydration_ready`, using `(recorded_at,id)` to break ties.
Repeated failures must not reset this age; a reconciliation result alone is not
proof that hydration finished. The admin cockpit's existing `stalled_players`
alert includes every unresolved incident at least fifteen minutes old, even if
it started outside the selected report window. Reason/version and affected
player aggregates include blocked reconciliations within that window.

Raw telemetry remains insert-only for authenticated players, with RLS ownership
derived from JWT. Only `analytics_cockpit` capability holders can read the
aggregate RPC. `oldest_unresolved_at` is an aggregate timestamp, not an identity.
No profile snapshots are sent. This correction does not add email/push alerts,
outbox backlog telemetry, retention jobs or session/platform correlation; those
remain acceptance work under #398.


### Canonical start-state isolation and recovery

A new canonical quest uses its stable ID for its board, attempt and victory.
Starting it does not stamp a numeric `performances[levelIndex]` entry; the dormant
legacy index is not a second active quest. Legacy qualification stamping retains
its existing behavior. Canonical presentation suppresses the legacy bonus/finale
banner instead of promising a reward from an unrelated constellation.

`archiveCanonicalStartMetadata` repairs only the recognized old producer's
cooldown-only record on a dormant numeric slot absent from a verified cloud
profile, while a valid started RUNNING/PAUSED canonical attempt belongs to the
same verified account. The record must contain exactly its matching questIndex
and valid qualification timestamps, with no counters, badges, time, unknown
fields or other evidence. Existing completion/reward fields elsewhere in the
profile remain unchanged, including an already-completed legacy boundary. Both full originals are preserved and read back via
the existing recovery snapshot stores before changing local bytes. Account or
concurrent local changes abort; storage failure preserves the hold. The active
board/attempt, durable victory intentions and all earned profile fields remain
untouched. A successful archive reloads once to install coherent memory; the
recognized record no longer exists on the next pass. This is not generic
reconciliation or deletion of uncertain achievements, and never writes cloud.

The reset epoch comes from the verified profile, but its stored grid version
can lag behind the current catalogue until the first new-grid victory is
confirmed. Reset retirement leaves a current-catalogue win in the queue when
its reset epoch matches the verified profile. This does not retire previous-grid
intents or relax server validation.

The 26 replacement boards from #1226 and #1229 preserve quest acquisitions.
Records show the best official time across the two registered versions, and the
quest leaderboard uses one best scored result per eligible player across those
versions. Mon ciel and the victory/review board read the same ranking. Existing
score rows retain their exact provenance and membership rules still apply. The
existing best-contribution projection for adventure points and badge ledgers
is not replaced. Other revisions, explicit player resets and daily/social
challenge rules are outside this compatibility policy.

Canonical victory capture is serialized for the exact account/client, stable
quest, attempt and reset while its asynchronous write/read-back is in flight.
Different contexts remain independent; an old completion cannot clear a newer
capture. Retries reuse frozen persisted evidence and become available after the
current capture exits. A local diagnostic records a fixed capture stage/category
without provider text or progress values. Server acknowledgement/read-back still
precedes success and reward presentation. No SQL/Auth change is required.

Canonical solved-board startup (follow-up to `63939b8`): rendering a restored
canonical board before startup Auth resolves must leave the board and attempt
untouched, with a neutral account-restoration message rather than a storage
failure. After verified full hydration, schedule the ordinary live-board
validator for the same owner, cloud client, quest, attempt and reset count.
Account/client/attempt changes, incomplete hydration and password recovery cancel
that wake-up. Only the existing durable outbox and server acknowledgement can
complete the attempt or award rewards. No SQL or Auth configuration change.

Committed canonical attempt recovery (`a007a70` follow-up): a restored solved
board can survive removal of its acknowledged local intent. Capture durably
before network I/O as usual, then read the exact owner/operation/quest receipt
and current verified projection before sending a command. A known receipt
restores its original reward evidence and reports an already saved victory,
never a new grant. Missing receipts retain normal command handling; unreadable,
mismatched or incomplete proof never becomes a solved-only acknowledgement.

A regenerated local V2 capture may have a later elapsed time under that same
operation ID. It is NOT acknowledged as matching changed evidence. The narrow
`archiveRecreatedCapture` path verifies the receipt and saved badges, a known
reward/entry shape, equal or worse timing/assistance, no additional earned badge,
and (unless evidence is exactly equal) creation after the receipt. It read-backs
an immutable archive containing the full local entry and accepted receipt before
retiring the unchanged active entry and retry sidecar. Unknown fields, better
times, uncovered badges, wrong owner/run, conflicting/incomplete store scans,
archive failure and changed session/record retain the pending entry. Archives
use `lumenCanonicalRecreatedCaptureArchiveV1:` in IndexedDB or localStorage,
scoped by owner, operation and capture creation time, outside active outbox scans.
No original receipt, server projection, reward, grant or local evidence is
rewritten; no SQL/Auth migration or production player write is needed.

Queued receipt recovery (`6b765bd` follow-up) also runs during verified startup
and existing outbox reconnect replay, independently of the currently displayed
quest. A canonical V2 record held for `review`/`22023` may undergo the same
read-only exact-receipt/current-projection check and narrow verified archival;
it does not resume a changed-evidence write. Other review/auth holds stay held.
Missing receipts, uncovered evidence, unreadable storage and session changes
retain the entry; unchanged-evidence ordinary replay still uses its normal path.
Already archived recovery is never acknowledged again as matching changed
evidence. Recovery cannot mutate the running board, current attempt or reset.


## Privacy #316: isolated SQL regression (2026-11-01)

The operator-only `lumen_privacy` erasure migration is **not deployed** by this PR.
`support_access.actor` is compared as text to the verified UUID scope to avoid
PostgreSQL type mismatches. The private tombstone barrier and existing Lumen-only
scope remain unchanged. The `Privacy SQL integration` GitHub Actions workflow
runs a disposable PostgreSQL 17 service; it does not connect to production or
create a billable Supabase project. A green scope test does not establish that
full account erasure, anti-resurrection, or SoldeZen isolation is validated.

## Account erasure self-service (#316, pending release)

Historical proposal, superseded by the privileged boundary below (never deploy this client-callable design): the browser account menu invokes `lumen-self-erasure` with the current user JWT and explicit confirmation. The Edge Function verifies the user and calls `public.lumen_self_erase` as that user. The database derives the target from `auth.uid()` and invokes the existing transactional Lumen-only erasure policy. The shared Supabase Auth identity and SoldeZen tables are not deleted. This implementation is **not production ready** until verified guest actors and local persisted state are handled and a QA end-to-end deletion succeeds. The migration and function must be deployed together only after security review; rollback is to disable the Edge Function and revoke the RPC execute privilege, not to restore deleted player data. Cloud restore is intentionally blocked for erased identifiers by the existing erasure guards.


### #316 — Privileged erasure boundary (PR #611)

The Edge reports success only for the SQL acknowledgement `status=erased`,
`barrier=active` and `authDeleted=false`. An empty, incomplete or inconsistent
response remains an explicit failure, even when transport succeeded. The target
always comes from verified Auth; a client-supplied target is ignored.
The browser submits an explicit `SUPPRIMER` confirmation to the Lumen Edge Function. The function verifies the bearer token with Supabase Auth, then uses server-only service credentials to call `public.lumen_self_erase(uuid,text)`. The SQL entrypoint rejects non-service roles and uses the existing transactional `lumen_privacy.erase_account` policy, actor collision checks, and anti-resurrection tombstones. It never deletes shared `auth.users` or SoldeZen data. The previous client-callable JWT-clearing procedure must not be deployed. Deployment requires an isolated authenticated QA erasure and rollback verification; static CI alone is insufficient.

### #316 — Full account deletion (owner decision 2026-11-14)

After the acknowledged Lumen erasure, the Edge deletes the sign-in account through the Auth admin API only when `public.lumen_account_deletable(uuid)` (service role) returns `true`: the Lumen barrier exists and `lumen_privacy.account_used_elsewhere` finds no row in any non-Lumen table referencing `auth.users` (or owner-like uuid column). The scan fails closed. Shared SoldeZen/nounou accounts keep their sign-in identity; `public.lumen_account_erased()` lets the client show an explanation instead of an unsatisfiable nickname gate. The response adds `accountDeleted`; existing acknowledgement fields are unchanged.

### Offline catalogue and pending wins (#597)
The offline service worker caches the published static module graph and catalogue data, marking a cache ready only after successful completion. Cloud profiles and reward receipts remain authoritative. A verified account may retain a bounded, device-local owner-specific offline continuation marker; this is not cryptographic authentication and must not authorize cloud writes or another account. Canonical and legacy victory intents are stored in durable owner-bound command outboxes; pending navigation projects completion without modifying rewards or cloud state. On reconnect, command replay and cloud reconciliation must remain idempotent. Android cold-start and multi-quest acceptance remain release blockers.

Offline startup (#597, 4 November): restored solved boards are revalidated after
the same account's local Auth restoration when the bounded verified-offline
continuation marker is present, even while cloud readiness remains false.
This schedules the existing real victory validator and durable enqueue; it never
installs a cloud profile or acknowledges a reward. Switched accounts, changed
attempts/quests, unverified sessions and password recovery remain held.
Historical cloud performance recovery is deferred while navigator reports offline.

Offline paid-aid decision (owner, 4 November 2026): a verified device may use
paid Hint/Verify against its last confirmed cloud balance, less all durable
pending wallet reservations. The existing Wallet outbox stores the unchanged
server request before an aid is provided; Web Locks serialize device tabs.
No profile balance, reward or receipt is invented. The verified-owner marker
also retains that confirmed balance; older markers without a balance permit
play but require fresh online hydration before paid offline aids. Reconnect
replays through the existing coordinator and exact receipt/cache recovery.
An insufficient-balance refusal is retained for review, never erased and never
used to revoke earned progression. Offline spending across two disconnected
devices can conflict; the owner explicitly accepted retained reconciliation.
Server tariffs, eligibility and badge assistance rules remain unchanged.
## Métadonnée de record sans assistance (#600)

`performances[index].bestUnassistedTime` et
`canonicalQuestState[id].runPerformance.bestUnassistedTime` prolongent les
résumés existants ; aucun nouveau champ de profil racine ni magasin parallèle.
Les commandes Legacy/Quest calculent le minimum à partir des faits d’une
nouvelle victoire. Le reçu reste idempotent. La récupération des acquis conserve
le minimum valide sans transformer les badges cumulés en preuve historique.

La migration `20261104155248_personal_records.sql` modifie uniquement les
fonctions, avec contrôle du corps attendu ; elle ne réécrit aucune sauvegarde,
récompense, monnaie ou historique. Son déploiement serveur reste une étape
distincte, non exécutée par les tests ni par la fusion du client. Sans cette
migration, un ancien serveur continue de confirmer ses temps absolus, mais ne
confirme pas de nouveau record sans aide : le client ne le fabrique pas.
Avant activation, conserver les définitions des fonctions pour un rollback ;
un retour aux fonctions précédentes doit conserver le JSON et les reçus acquis.
## Publication append-only de l’aventure 5

Le candidat #599 conserve les révisions 1/2 et leurs digests. La révision 3
contient leur préfixe de 400 quêtes inchangé et les 100 ajouts de l’aventure 5.
Les snapshots explicites d’origine 1/2 restent lisibles et immuables ; seul un
nouveau profil sans origine est classé dans la révision courante. Aucun profil
existant n’est parcouru ni réécrit par la migration.

L’activation des 100 règles serveur et du garde d’origine doit être coordonnée
avec le client compatible. Un ancien client qui ne connaît pas l’origine 3 doit
être mis à jour ; il ne faut jamais « réparer » son profil en réécrivant cette
origine ou en supprimant ses sauvegardes. Pour revenir d’une publication,
conserver les lecteurs d’origine 3, les IDs, reçus et acquis ; ne pas redéployer
un ancien catalogue de 400 quêtes au-dessus de nouveaux acquis. Sauvegarder les
définitions des fonctions avant toute activation autorisée.

L’accès au pack et les prérequis réutilisent le contrat normal. Les grilles
verrouillées sont précachées sans conférer d’accès. Toutes les victoires et
replays passent par les commandes canoniques existantes ; aucune seconde outbox
ni règle économique ajoutée.

### Confirmation cliente de suppression (#316)

Le client conserve le compte, le client Auth et la génération de session de la
demande. Il refuse un jeton d'un autre compte et toute réponse devenue obsolète.
Un HTTP 200 seul n'autorise aucun nettoyage : la réponse JSON doit confirmer
`status=erased`, `scope=lumen`, `details=erased`. L'échec de déconnexion ou un
changement de propriétaire local conserve les données de cet appareil et affiche
un état incomplet, sans revendiquer une suppression locale réussie. Les contrôles
serveur et la recette authentifiée isolée restent obligatoires avant activation.

## Catalogue complet UAI — révision 4

Le [catalogue 88/880](CATALOGUE_88.md) ajoute les aventures 6–9 à la révision 3,
sans modifier les définitions complètes des 500 quêtes précédentes ni aucune
révision archivée. Le défaut des profils vides passe à 4 dans la migration
additive `20261106115913_complete_iau_catalogue.sql`. Les cohortes existantes
restent immuables ; aucune ligne de joueur n’est parcourue ou réécrite.
Les 380 nouvelles règles et IDs serveur précèdent le déploiement du client
compatible, après autorisation de l’activation de production. Les lecteurs
d’origine 4, règles et reçus gagnés doivent survivre à tout rollback.
Les droits d’aventure, le wallet et les preuves de victoire restent détenus
par leurs autorités existantes ; les célébrations ne sauvegardent aucun gain.

Une copie d’assistance d’un compte avancé peut dépasser les 6000 faits par
bloc. Le client utilise alors plusieurs blocs `source: local` du protocole
existant : tous les faits courants sont conservés dans l’ordre, et les trois
compteurs de file gardent leur réserve dans le premier bloc. Le plafond de
trois blocs reste inchangé ; celui de taille est de 1048576 octets JSONB depuis la
publication du chapitre II (#1175 ; 524288 auparavant), un profil ayant terminé les
1 880 quêtes projetant environ 16 000 faits, soit 812 Ko. Les checkpoints facultatifs
s’ajoutent seulement s’ils tiennent ; les originaux restent sur l’appareil.
Un échec de taille ne tronque ni sauvegarde ni opération en attente.


## Réservations d’aides et réseau inaccessible (#629)

Le signal `navigator.onLine` ne prouve pas que le serveur est joignable. Après une erreur temporaire classée UNKNOWN, 408, 429 ou 5xx, une aide peut utiliser la réservation hors ligne existante : propriétaire vérifié sur cet appareil, preuve de solde valide, verrou inter-onglets, inventaire durable complet et identité exacte tentative/reset/type/séquence. Les refus Auth, métier ou de schéma ne permettent pas ce repli. Une file Wallet suspendue pour Auth ou revue refuse toute nouvelle réservation. Même si la restauration cloud échoue, les réservations locales du compte sont déduites du compteur.

Le solde confirmé reste distinct du disponible. La restauration authentifiée rejoue les commandes et vérifie leurs reçus avant de retirer la file. Aucun champ persistant, migration SQL ou droit ajouté ; les garanties multi-appareils et transfert invité restent inchangées.

## Temps officiel et compatibilité des reçus (#638, #652)

Le compteur actif reste une durée réelle en millisecondes. Le chrono officiel est
dérivé de cette durée et des compteurs cumulatifs hint/verify/guided (15/5/5 s).
La restauration ne crédite jamais une pénalité : elle recalcule la même somme.
Les resets de campagne remettent les compteurs à zéro ; un défi social reste
une tentative unique. Rapidité, bonus temporels, indice offert après 90 s et
cooldowns conservent leurs chronomètres métier réels.

Une nouvelle victoire peut ajouter aux huit faits existants un objet facultatif
timing {version:1, gridRevision, helpUses:{hint,verify,guided}}. Il est figé dans
les outboxes et le reçu original, sans réécriture lors d’une reprise. Le serveur
recalcule les pénalités, valide types, compteurs, assistance et révision, puis
conserve officialTimes[revision] dans les résumés Legacy et Quest existants.
Les minima bestTime/time/bestUnassistedTime restent techniques. Aucun nouveau
magasin de progression ni nouvelle autorité monétaire. La vérification de
lecture doit couvrir le record officiel avant confirmation du client.

La capability lumen_official_time_version annonce le support serveur. Avant sa
confirmation, aucun support n’est inventé. Une confirmation positive est mise
en cache pour cette URL publique de backend, afin qu’une PWA entièrement fermée
puisse reprendre hors ligne et figer les mêmes preuves. Une absence explicite
du RPC invalide ce cache ; les intentions déjà figées ne sont jamais réécrites.
Sans confirmation, les anciens faits à huit champs restent utilisables ; la victoire
et le chrono affichent leur somme locale, sans fabriquer de record confirmé.
Un record historique n’est affiché que depuis la projection officielle serveur.
Les endpoints privés de lecture ne dépendent pas de l’inscription publique.

La conversion paresseuse, dans la transaction suivante, applique la convention
historique zéro pénalité aux seuls anciens minima de révision 0. Un score déjà
compétitif est utilisé une fois, sans lui ajouter une deuxième pénalité. Si son
temps brut est le minimum historique et sa pénalité positive, ce brut n’est pas
un record sans aide ; le serveur utilise le score et un éventuel minimum sans
aide prouvé. Les minima de révision ambiguë ne sont jamais transférés. Le reçu
nouveau contient le précédent record comparable ; une égalité ne peut donc
être annoncée comme un premier record. La récupération fusionne les minima
officiels indépendamment pour chaque révision, sans toucher aux acquisitions.

Les défis sociaux existants ont un protocole non versionné de durée réelle,
sans compteurs d’aides dans la référence. Ils conservent ce protocole : comparer
un score officiel nouveau à une référence réelle ancienne serait incompatible.
Leur chrono reste celui du défi. Une évolution de ce protocole nécessite sa
propre migration versionnée des deux participants.

La présentation de victoire ne valide aucune acquisition. La progression et
les badges sont confirmés avant la célébration ; fermer avant « Voir le
classement » ne change ni leur persistance ni les intentions en attente.
Voir [le plan de migration](OFFICIAL_TIME_ROLLOUT.md).


### Diagnostic des archives de reçus canoniques (incident #700)

Les échecs de validation d'une capture recréée et de son reçu cloud restent bloquants : aucune archive n'est acquittée sans preuve vérifiée. Pour faciliter le diagnostic sans exposer les données de joueur, les erreurs d'archivage disposent de codes stables : `CAPTURE_V2_PROOF_UNCONFIRMED`, `CAPTURE_V2_PERFORMANCE_MISMATCH`, `CAPTURE_RECEIPT_PROOF_UNCONFIRMED`, `CAPTURE_RECEIPT_ORDER_CONFLICT`, `CAPTURE_STORAGE_UNCONFIRMED`, `CAPTURE_ARCHIVE_CONFLICT` et `CAPTURE_ARCHIVE_WRITE_FAILED`. Ces codes ne changent ni la politique de retry ni la validation du reçu, et ne doivent pas être interprétés comme une autorisation de supprimer une intention locale. Les conflits de version cloud (`CLOUD_CAS_CONFLICT`) sont investigués séparément.

Cause confirmée de l'incident : depuis le chrono officiel (#653), les faits V2 contiennent `timing`. L'archivage canonique accepte désormais ce champ uniquement s'il est identique à celui du reçu serveur, comme le chemin legacy ; une capture dont `timing` diffère, manque ou est ajouté reste bloquée. Les codes `CAPTURE_*` sont transmis tels quels aux diagnostics (`errorCode`) et restent de type `retry` : ils ne mettent jamais une intention en pause.

### Erreurs de transport et victoires lentes (#697, #698)

Une écriture CAS du profil qui échoue sans code fournisseur avec un message de transport (`Failed to fetch`, `Load failed`, abandon/délai) est étiquetée `CLOUD_NETWORK` au lieu de `CLOUD_WRITE_REFUSED`. Le traitement ne change pas : la progression non synchronisée est préservée et la lecture de vérification existante s'applique. Côté victoire, le chrono affiché et les secondes capturées sont figés à la détection locale ; si la commande d'une victoire déjà capturée durablement dépasse 2,5 s, la carte « victoire en attente » s'affiche pendant que la commande continue, sans aucun crédit local, puis devient la célébration confirmée après l'accusé serveur. Les événements `victory_pending_shown`, `victory_pending_upgraded` et `victory_sync_timing` (durée en ms, sans identifiant) alimentent les mesures avant/après.

**Play Console product identifiers (2026-11):** Google Play requires underscores in the external SKU (`real_adventure_02` … `real_adventure_09`, `real_sky_all`). The application converts canonical internal pack/catalogue IDs (`real-adventure-02` … `real-adventure-09`, `real-sky-all`) only at the Play API boundary. The Edge Function validates the external SKU and maps it back to the internal catalogue ID before granting any rights; no existing purchase or entitlement IDs are renamed. The Play package is `com.nopuna.lumen`.

### Offline start and unreachable backend (#847)

The owner-bound offline proof (`lumenOfflineVerifiedOwnerV1`) is written as soon
as an online hydration is verified. Before #847 it was written only as a side
effect of an access decision; #807 removed the hint-spend path that triggered it,
so a signed-in player could stay on « Tu es hors ligne » in airplane mode.
A transport failure while `navigator.onLine` is still true (Auth refresh or RPC
without HTTP answer, or a backend silent for 15 s plus an 8 s probe) is treated
as offline: the page reads `navigator.onLine` as false through an instance
property, so every existing offline rule applies unchanged. Only the stored
owner, with a valid proof and no pending identity change, plays its local cache;
otherwise the explicit offline screen stays. A probe every 30 s (backoff to
5 min, immediate on `online`) reloads once the backend answers, deferred while
an attempt is running. No data is deleted and no write is sent while unreachable.

### Attempt run identity and ranking verdict (#851)

`attemptOperationId(attempt)` (`attemptId-reset-<runSegment>`) identifies a run
for the victory receipt and the ranking capture, which `ranking_finish` matches
by this exact id. New attempts start at `runSegment: 0` and keep it across
resets; an attempt restored from an older release takes `runSegment = resetCount`;
challenges keep their historical per-reset id. The client keeps the
`ranking_begin` verdict and the run's qualification to state a refusal:
`cooldown` (begin refused, the only begin refusal), `not_qualifying`,
`not_better` (confirmed, ranked best unchanged), `unknown` otherwise. No SQL
change and no historical ranking modification.

Since #1545 (migration `20261229120000_virtual_companions_1545.sql`), `ranking_board` returns
humans only. The thirty virtual companions are computed on read by `lumen_companions`, apart from every
ranking: no account, attempt, score or player row is written, and nothing about them enters a player's
save. Stored: `companions` (names), `companion_calibration` (one aggregated line per calibrated grid,
written only by the operator's `companion_calibrate`) and `companion_control` (stop switch).
Since #1564 (migration `20261230100000_companions_fill_1564.sql`), `companion_control.fill_to`
(10) caps a list: a quest shows `fill_to` minus its ranked players, a day never more than that, and none
from `fill_to` players on. Read-time only, as before; the only new read is the count of ranked players.
#1580: `20270101111000_companions_podium_1580.sql` (applied on 2027-01-01) kept the simulated times of a quest
behind its third player. `20270102100000_companions_equal_order_1580.sql` (not applied) removes that shift for
quests and days: a simulated time only depends on the calibration. Still read-time only, official results untouched.
Rules: `docs/VIRTUAL_COMPANIONS_1545.md`.

Companions' invitations (#1548, `20261229150000_virtual_comeback_1548.sql`, shipped closed): one line per invitation
and the last visible return of a consenting account, both erased with it; an anonymous daily count of withdrawals.
`eligible_social_result_push` and `prepare_social_result_push` wrap their unchanged #1035 versions (suffix `_1035`).
Contract: `docs/VIRTUAL_COMEBACK_1548.md`.

Player duels (#1547, `20261229130000_player_duels_1547.sql`): `lumen.player_refs` (opaque reference),
`lumen.challenge_preferences`, `lumen.player_blocks` and `lumen.virtual_duels` belong to an account and are
erased and exported with it (`20261229140000_companions_duels_erasure.sql`, registered in `lumen_privacy.policy()`). A challenge from a result copies the caller's own `ranking_scores` line. The
training duel keeps its attempt under `lumenActiveAttemptV1:duel:<owner>:<duel>`, never in the campaign
slot nor in the cloud profile. Contract: `docs/PLAYER_DUELS_1547.md`.

« Mes défis » history (#1570, `20261230110000_challenge_history_1570.sql`, not yet applied): the read-only
`lumen_list_played_challenges_v1(p_anonymous_id,p_display_name)` returns the caller's own 50 latest
participations (link or invitation, never their own challenge), with the sender's reference only once the
attempt is over, as `lumen_get_social_challenge` does; `lumen_list_social_challenges` keeps its columns
and limit but selects the 50 most recently active challenges. No table, no write. The client reads it only
when « Mes défis » opens and falls back on the targeted inbox when the function is absent (PGRST202). The
manual archive of unanswered invitations stays on the device (`lumenChallengeArchiveV1:<owner>`, at most
200 ids), never in the cloud profile: it hides nothing that a participation has reached.

Since #1389 (migration `20261222150000_ranking_personal_reason_1389.sql`, an
in-place patch of `ranking_board` and of the quest kind of `competition_ranking`,
the read used by the V2 result review, applied once, marker `1389-personal-reason`),
both reads also carry `personalReason` when the caller has no place: the
refusal of their last finished run on this grid (`ranking_runs.result.status =
ineligible`), `cooldown` when its begin was refused, `not_qualifying`
otherwise; null when there is no such run. A result reviewed later, on any
device, then states the reason instead of « Aucun temps compétitif pour cette
révision »; a personal record without a known reason reads « Ton record personnel
n'est pas au classement de cette révision ». The review now passes the personal
record to the ranking view, so record and best ranked time are told apart there too. Admission, scores, places and stored
rows are unchanged; an older client ignores the field.

## LUMEN Premium foundation (#1030)

Migration `20261127200000_premium_foundation_1030.sql`, additive and idempotent, all
switches off. Premium is a server right derived from the confirmed purchase ledger
(`lumen_commands.premium_status`) or a traced grant (`premium_grants`), distinct from
`lumen.entitlements` and mastery; a paid `lumen-premium` owns the main sky through the
existing entitlement path. Daily quotas keep a local per-owner ledger
(`src/campaign/premium-quota.js`) reconciled in batches with `quota_attempts`
(dedup by attempt identity, imputed to the local start day); `src/persistence/commerce.js`
reads the public switches with a 6 h cache and the account state only when the
commercial model or the QA preview applies. A failed read never revokes a confirmed
right. Player tables are erased with the account. Contract, offline compromises,
costs and activation/rollback: [PREMIUM_1030](PREMIUM_1030.md).

#974 hotfix: `20261127230000_ranking_page_fix_974.sql` replaces `lumen_commands.group_ranking` with the same read-only body using scalar variables, so a ranking page never reads an unassigned record. See [HIGHSCORE_ROLLOUT](HIGHSCORE_ROLLOUT.md).

#1030 lot 2: `20261128090000_premium_mixed_sky_1030.sql` adds the `admin_mixed_full_sky` grant source (owner decision 27/11: whole main sky from administrative grants plus confirmed unit purchases, no mastery) to the traced backfill; nothing is granted by the migration. Advanced statistics (`src/ui/premium-stats.js`) and playable archives read `lumen_premium_stats` / `lumen_daily_archive` on demand only; an archive replay is a training run and writes no daily run, standing or ranking. See [PREMIUM_1030](PREMIUM_1030.md).

#1030 (28/11): `persistence/commerce.js` keeps the public commerce config cached for 6 h, but re-reads a signed-in account's Premium state once per page session when Premium is live or cached, so a refunded or revoked Premium is no longer displayed at the next opening (owner report, Anup14). Local cache only; no new persisted field.

## « Mes 7 derniers jours », a personal recap on demand (#1085)

Migration `20261204170000_seven_days_recap_1085.sql`: **one read-only function, no table, no column, no new collection**. `public.lumen_my_seven_days(p_expected_user_id)` (`STABLE`, `SECURITY DEFINER`, signed-in caller only, closed to `anon`, refused for another account) counts rows that already exist for the caller over the last seven Paris days, today included, using server dates only:

- `quests`: victory receipts (`lumen_commands.canonical_receipts` and `legacy_receipts`, `recorded_at`); `new_quests`: those with `outcome.firstCompletion`;
- `badges`: badges held after a victory and not before (`outcome.savedPerformance.badges` against `outcome.priorBadges`);
- `records`: replays whose time beats the earlier best (`request.facts.seconds` below `outcome.priorPerformance.bestTime`); an unreadable time is never a record;
- `dailies`: Daily Challenge attempts started (`daily_runs.started_at`, catch-ups included);
- `days`: distinct Paris days with a victory or a Daily Challenge attempt.

It returns the window (`from`, `to`) and these six counts: no identifier, no rank, no comparison, no streak. Client: `src/ui/seven-days.js`, a section of Mon espace shown to signed-in accounts only (free). The read happens when the player opens the section, at most once per five minutes and account, never in the background; nothing is stored on the device. A week without play shows « Une quête pour reprendre ? » and nothing else; an indicator the server does not return is omitted, never shown as zero; an error shows « Bilan indisponible pour le moment. ». A change of account empties the section. Ma semaine (#1101) and the Premium statistics (#1030) are unchanged and not duplicated.

CI: `scripts/fixtures/seven-days-recap-1085.sql` is **not yet a step of the `ledger-sql` job** (workflows are frozen during this chantier, #1039); it was run on a local PostgreSQL 17 after the whole job, with the migration applied twice and Supabase's default anon grants reproduced.
## Direct Google sign-in, behind a switch that ships off (#876)

Option C of #850. `src/ui/google-direct.js` and `signInWithGoogleToken` in `src/persistence/cloud.js`. No migration, no new table, no new stored field; the vendored Supabase client already has `signInWithIdToken`.

- **Switch**: `GOOGLE_DIRECT_DEFAULT = true` since #1301 (owner decision of 11/12/2026, after the Chrome desktop recette): without a flag nor a device preference, « Continuer avec Google » opens the direct path. The unchanged `signInWithOAuth` redirect stays as the fallback: automatic when Google Identity Services is unavailable or unsupported, one tap away (« Utiliser l'autre connexion Google »), and explicit with `?googleDirect=0`, which uses the redirect for that page and clears the device preference, with nothing asked of Google by the page. `?googleDirect=1` still forces the direct path on a test device (kept in `lumenGoogleDirectV1`, local, not synchronised). A sign-in happens before any account is known, so the switch is the same for every device. Going back is the same constant set to `false` in a reviewed PR.
- **Path**: the tap on « Continuer avec Google » loads `https://accounts.google.com/gsi/client` (never before), creates a nonce of 256 random bits, gives its SHA-256 to `google.accounts.id.initialize` with the public Web client identifier already used by Supabase, and lets Google draw its own button in the dialog. The token Google returns goes to `auth.signInWithIdToken({provider:'google', token, nonce})` with the raw nonce; Supabase checks signature, audience and nonce, then finds the account of that Google identity (`provider = google`, same `sub`): the one the redirect path finds. No `signUp`, no `linkIdentity`, no merge is called by Lumen. The account then arrives through the existing `onAuthStateChange` restoration, as after an e-mail sign-in.
- **One nonce per attempt**: an answered attempt, accepted or refused, is replaced by a new `initialize` with a new nonce; a repeated answer is ignored.
- **Fallback**: script blocked, missing, slow (8 s) or incomplete, or no Web Crypto: the redirect path runs at once. The dialog also offers « Utiliser l'autre connexion Google ». Closing Google's window sends nothing and forces nothing.
- **Late answers**: closing the dialog, another account arriving, or another client make the surface stale; a token arriving afterwards is dropped without being sent.
- **Token hygiene**: the token is an argument of one function and is never stored, logged or put in a diagnostic or an analytics event; failures return bounded reasons (`id_token`, `network`, `credential`, `stale`, `script`), never the provider's message. No secret is in the client: the client identifier is public.
- **Unchanged**: PKCE, `state` and the redirect allowlist of the fallback, the existing OAuth client and its redirect URI, account switch (#711), recovery (#820), guest to account, the account offer.
- **Owner setting before any recette** (not done by this change): Google Cloud → OAuth Web client → add `https://lumen.nopuna.fr` to the authorised JavaScript origins; Supabase → Auth → Google: same client identifier, « Skip nonce check » off. Until then Google refuses the direct path on the recette device and the fallback is used.

## Android launcher update outcome (#1510)

From the next AAB, the launcher adds `lumen-update=<word>[.<offered code>]` to the launch fragment, next to
`lumen-native` (#848): what its Google Play update check came to at this cold start. The word belongs to a
closed list shared by `UpdateOutcome.java` and `persistence/native-version.js`. The game removes it from the
address, keeps it in `sessionStorage` (`lumenNativeUpdateV1`) and shows it only in the local diagnostic of
« Mon espace ». It is not a player fact: nothing is saved to the profile, sent to Supabase, counted or
merged, and an older launcher simply says nothing.

## Android invitation, one account at a time (#1194)

Migration `20261203190000_play_invitation_1194.sql`, additive and idempotent. New player-owned tables `lumen_commands.play_invitations` (one row per account an administrator invited: `active`, `native_seen_at`) and `lumen_commands.play_invitation_audit` (enable / disable, actor, date), both without client access and erased with the account (privacy policy chain). New feature flag `play_invitation` (ships **on**; it is the global safety switch, and invites nobody because no account is enabled by the migration). `public.lumen_admin_play_invitation(p_expected_user_id, p_action, p_target_user_id)` (`analytics_cockpit` checked on the server): `list`, `enable`, `disable` for one account, `suspend` / `resume` for the campaign; a repeated action changes nothing; there is no collective action. `public.lumen_play_invitation(p_native)` is the player's own answer `{invite}`: true only for an enabled account, campaign on, no native session observed; called with `p_native=true` from the Android application it records the first native session of an **invited** account and never invites. An account that is not invited leaves no row. `native_seen_at` is what the application reports about itself: it is not a proof of Google Play enrolment or origin.

Client: `src/ui/play-invitation.js` (who may ask, pause, screen) and `src/ui/play-invitation-panel.js` (administration, in the player panel beside Adventure access). The question is asked at most once per Web session, on Android outside the application, signed in, with Mon ciel open and a verified profile, never over a grid, a Daily Challenge, a celebration or the first welcome; « Continuer sur le Web » pauses it for 3 days on that device (`lumenPlayInvitationLaterV1:<account>`, local, not synchronised). A native session reports at most once per civil day (`lumenPlayNativeReportedV1:<account>`). Measurement reuses the existing consent-gated events with `surface: 'play_invitation'`: `pwa_install_offer` (shown), `pwa_install_choice` (`choice: install | open_app`), `pwa_install_later`. A click is not an enrolment. No progress, badge, right or synchronisation is read or written by this feature.

## Closed-test campaign measurements (#1192)

Owner decision of 03/12/2026, because the optional analytics events are empty and the application was only known by its last observation per device. Migration `20261204090000_play_campaign_measures_1192.sql`, additive and idempotent.

- `lumen_commands.native_days` (account, Europe/Paris day, package version): one row per day on which the Android application declared its version. Fed by a trigger on the existing `outbox_health` observation (`native_observed_at`); the client sends nothing new. No time of day, no session, no count; 90 days; erased with the account. It is what the application says about itself, not a proof of a Google Play installation or enrolment.
- `lumen_commands.play_invitations` gains the funnel of **invited accounts only**: `first_shown_at`, `last_shown_at`, `shown_count`, `install_clicked_at`, `open_clicked_at`, `later_at`, written by `public.lumen_play_invitation_event(p_action)` (`shown`, `install`, `open_app`, `later`). An account that is not invited leaves no trace. Enabling an account again clears its funnel. A tap is not an enrolment.
- `public.lumen_admin_play_invitation` also returns the funnel and `native_days_14` of the account; `public.lumen_admin_play_campaign(p_expected_user_id, p_days)` (`analytics_cockpit`, 1 to 90 days) returns aggregates only: per day the external and internal accounts seen in the application (`covered=false` before the first measured day: unknown, not zero), external accounts over the period and those seen on 3 days or more, and the invitation totals. No account identifier.

## Android invitation: three-day pause after any answer (#1194, 4 December 2026)

Owner's recette of 04/12/2026: after « J'ai déjà l'application : l'ouvrir », a new Web connection could show the invitation again at once. Migration `20261204160000_play_invitation_pause_1194.sql`, additive and idempotent (one nullable column, three functions replaced with the same signatures; `active` is never written, so no individual targeting changes).

- `lumen_commands.play_invitations.paused_at`: latest answer of the account. `public.lumen_play_invitation_event` sets it for `install`, `open_app` and `later` alike (`shown` is not an answer); the funnel columns of #1192 keep their meaning. Answers recorded before the migration pause from their own date.
- `public.lumen_play_invitation(false)` answers `{invite:false}` during the three days that follow `paused_at` (`lumen_commands.play_invitation_pause()`), so the pause holds for the account on every browser and across reconnections. With an invitation it answers `{invite:true, since}`, where `since` is the instant of the current activation; every other answer is unchanged.
- A tap is not a proof of migration: only `native_seen_at` (a native session reported by the application) ends the invitations, whatever the pause.
- `lumen_admin_play_invitation`: `enable` after `disable` clears `paused_at` together with the native observation and the funnel, for that account only, and the answer carries `paused_until` (null outside a pause), which the panel reads as « en pause jusqu'au … ».
- Client (`src/ui/play-invitation.js`): the three answers also write `lumenPlayInvitationLaterV1:<account>` = `{at, since}` on the device, in case the answer never reached the server. That local pause counts only for the same account and the same `since`: a new activation by the administrator makes the device forget it. The device asks the server once per Web session and decides afterwards; the earlier bare-date value of that key is ignored.
- Limit, by design: a native session is reported at most once per civil day and device, so an account reactivated and opened in the application the same day is seen as native again from the next day only.
- CI: the fixture `scripts/fixtures/play-invitation-pause-1194.sql` is **not yet a step of the `ledger-sql` job**, because workflows are frozen during this chantier (CI changes belong to #1039). It was run on a local PostgreSQL 17 after the whole job (migration applied twice, then this fixture and the two earlier invitation fixtures). The step to add is the #1192 step with the new migration and fixture.

## Notifications and retention read (#1036)

Migration `20261204180000_push_retention_1036.sql`, additive and idempotent: one `stable security definer` function, `public.lumen_admin_push_retention(boolean)`, executable by `authenticated` and refused without the `analytics_cockpit` capability. No table, no write, no new measurement. It aggregates `push_preferences`, `push_devices`, `push_daily_dispatches` (kept 7 days), victory receipts and `daily_runs`, and returns counts only. Contract: [ANALYTICS_1036](ANALYTICS_1036.md). Rollback: drop the function.

Social push, lot 1 (#1035) — see [SOCIAL_PUSH_1035.md](SOCIAL_PUSH_1035.md). Migration `20261212120000_friend_challenge_push_1035.sql`, additive and idempotent, prepares an optional push for a challenge received from a friend and ships it closed (`feature_flags.social_push = false`, no sender deployed, no job). It is kept apart from the daily reminder: `lumen_commands.push_social_consents` (one dated accord per category, none by default), `push_social_devices` (a registration of its own) and `push_friend_challenge_dispatches` (one row per received challenge and device) follow their account in `lumen_privacy.policy`; the account exports redact the new delivery secrets. `lumen.social_challenge_invites.seen_at` is the server read state of a received challenge, set by `public.lumen_challenge_inbox_seen()`. `public.lumen_social_push_v1` is the account command (read, enable, disable, refresh, unlink); `lumen_reserve/authorize/finish/cleanup_friend_challenge_push_v1` belong to the service role and re-read consent, quiet hours (21:00–09:00 on the device), read state and friendship at authorization. Client: `src/ui/social-push.js`, worker `src/ui/social-push-worker.js`; sender (not deployed) `supabase/functions/lumen-friend-challenge-push`.

Social push, lot 2 (#1035). Migration `20261212140000_social_push_results_1035.sql`, additive and idempotent, prepares the three other categories — `duel_result`, `daily_result`, `weekly_recap` — and ships them closed too (the `social_push` flag is not touched, no sender deployed, no job). `lumen_commands.push_social_result_dispatches` (one row per announced event and device; `event_key` is the participation id, the day or the Monday; no foreign key into a player's table) follows its account in `lumen_privacy.policy`. `lumen_commands.social_push_v1` now offers the four categories. Eligibility reuses the existing read states and frozen results, and writes none of them: `social_challenge_participations.sender_read_at` (a friend's finished duel on a challenge the account sent), `daily_standings` + `daily_finalized` with `daily_recap_seen.day` (participants of a final day), `daily_week_chrono_finalized` with `daily_recap_seen.closure_monday` (players of a closed week). `lumen_reserve/authorize/finish/cleanup_social_result_push_v1` belong to the service role; with the flag open and an accord given, the reservation first freezes yesterday's ranking and last week's with the existing `daily_finalize` / `daily_week_chrono_finalize` (the sender is then their first reader), and does nothing otherwise. Sender (not deployed) `supabase/functions/lumen-social-result-push`; deep links `/?myChallenges=<id>&duel=1`, `/?dailyResult=<day>`, `/?dailyWeek=<monday>` open existing screens.

Social push, private commissioning (#1035). Migration `20261212150000_social_push_private_1035.sql`, functions only (no table, no column), idempotent. The public `social_push` flag is not touched and stays closed; like the private rehearsal of the reminder (#1034), the service also answers for an account holding the capability `social_push_preview` in `lumen.internal_capabilities`, valid and not expired (`lumen_commands.social_push_available`). The migration grants it to nobody. It patches in place the three readers of the flag (`social_push_v1`, `eligible_friend_challenge_push`, `social_push_ready_devices`) and `prepare_social_result_push`, so every other rule of lots 1 and 2 is carried over. Job: `lumen-social-push-dispatch` (pg_cron, every 5 minutes) runs `run_social_push_job`, which first asks `social_push_due` (same exclusions as the reservations) and, only when a message is due, queues one pg_net call per sender concerned; `lumen-social-push-cleanup` runs daily in SQL. Job token: drawn in the database and stored only in Vault (`lumen_social_push_job_token`); the senders hold no copy and ask `public.lumen_social_push_job_v1(text)` (service role only, digest comparison) whether the token they received matches. No new data, so no change to erasure or export.

## Audience measurement exempt from consent (#1251)

Migration `20261206200000_audience_measurement_1251.sql`, idempotent; contract [ANALYTICS_1251](ANALYTICS_1251.md). `public.lumen_track_event` keeps its signature and historical path; rows marked `properties.basis='audience'` (`attempt_started`, `attempt_abandoned`) require an account, a closed list of properties, a platform and ≤ 2 KB, are unique per account, event and attempt (partial unique index) and are purged after 13 months (partial index on `occurred_at`). New player-owned table `lumen_commands.attempt_closures` (one row per non-won attempt, primary key `(user_id, attempt_id)`, RLS without client access, erased and exported through `lumen_privacy.policy()` → `policy_before_audience_1251`, 13 months). `lumen_commands.screen_views` gains `platform` (`unknown` before, then `web`/`android_app`/`ios_pwa`) in its primary key. `public.lumen_track_screens(text,jsonb)` is replaced by `(text,jsonb,text default null,jsonb default null)`: same counters, plus the platform and ≤ 10 closures handled before the batch deduplication, and bounded purges for every account. Aggregated read `public.lumen_admin_audience_1251(integer,boolean)` (`analytics_cockpit`).

## Screens opened (#1078)

Migration `20261201160000_screen_views_1078.sql`, additive and idempotent. New player-owned tables `lumen_commands.screen_views` (one counter per account, Europe/Paris day, screen and previous screen; closed list of seven screens) and `lumen_commands.screen_view_batches` (batch identifiers already applied, 8 days), both under RLS without client access and erased with the account through `lumen_privacy.policy()`. Writer `public.lumen_track_screens(p_batch_id, p_views)`: authenticated, at most 20 counters per call, idempotent per batch identifier, days from today back to seven days, 500 openings per account and day, purge at 90 days. Reader `public.lumen_admin_screen_adoption(p_days, p_include_internal)`: `analytics_cockpit` capability, aggregates only. No progression, reward, entitlement or save field is involved; counters stay in memory while the player navigates; only a batch whose sending failed is kept under its own local storage key (`lumenScreenJournalV1:<owner>`), which never enters a game save. Rollback: drop the two functions and the two tables, restore `lumen_privacy.policy()` from `policy_before_screen_views_1078`. Contract: [ANALYTICS_1078](ANALYTICS_1078.md).

## Analytics activity, Premium limits and shop conversion (#1044)

#1164 (01/12): `20261201150000_admin_quota_players_1164.sql`, additive and idempotent, adds one read, `public.lumen_admin_quota_players(p_days, p_include_internal, p_view, p_filter, p_channel, p_offset, p_limit)`: limit blocks (`limit_block`) or shop openings (`shop_open`) per account and per Europe/Paris day over the existing `commerce_events` journal. `stable security definer`, `analytics_cockpit` capability checked on the server, `anon` revoked, bounded parameters (1–90 days, 1–100 rows). The answer carries position, nickname (null when the account has none), counts and totals only: no account identifier, e-mail or raw event. No table, index, writer or player data changes; rollback = drop the function. Contract: [ANALYTICS_1044 §7](ANALYTICS_1044.md).

#1044 (28/11, updated description): `20261128150100_admin_activity_phases_1044.sql` replaces `lumen_admin_activity` by a 4-argument version (`p_discovery_quests` from the client catalogue order, like the #1030 simulation): replay distribution, behaviour per phase (free discovery / free past the threshold / Premium) and distinct quests per day, still one bounded aggregate read.

## Adventure ranking exhaustiveness (#1077 with #974)

Migration `20261128150000_ranking_participation_1077.sql`. A **certain resolution** (canonical projection solved, or legacy projection solved without an overriding scoped reset) of a participating player now always scores in `ranking_quest_points`: a timed result keeps the #974 scale; without a usable official time on the current grid, a **participation** row (place null, 20 completion + durable badges 15/15, no time, timed participants unchanged). History is re-imported through `import_ranking_history` (batch `10770000-0000-4000-8000-000000001077`, `ranking_import_backup`) and on every join through `import_ranking_history_user`; projection triggers also react to solved changes; `ranking_coverage_audit()` / `lumen_admin_ranking_coverage()` report resolutions without points, absent player-adventures and totals mismatches (aggregates only). No source record, receipt, progression, badge or entitlement is changed. Rollback: re-apply `20261127051221` then `ranking_rebuild()`, and `rollback_ranking_history(batch)`.

Migration `20261128120000_admin_activity_1044.sql`, additive and idempotent. New player-owned table `lumen_commands.commerce_events` (shop visit/close, Premium call to action, checkout start/cancel/error, blocked first gesture, limit dialog shown; no payment data), written only through `public.lumen_track_commerce` (authenticated, batches of 20, event-id idempotence, 300 rows/account/24 h, purge after 90 days, erased with the account via `lumen_privacy.policy()`). It is **not** part of the cloud save: no restore/merge, no device-to-device ownership, nothing read back by the client. Reads are three cockpit aggregates (`lumen_admin_activity`, `lumen_admin_conversion`, `lumen_admin_quota_simulation`) behind `analytics_cockpit`. The migration also declares the #974 view `ranking_reset_proven_candidates` as a derived view in the erasure inventory. See [ANALYTICS_1044](ANALYTICS_1044.md).

#1029 fix: `play-billing.js::toPlayProductId` maps `lumen-premium` to the Play SKU `lumen_premium` (Play Console forbids hyphens), like the historical Adventure and sky products; the Edge verifier and the Android wrapper already accept it (#1030). No persisted data changes.

#974 records fix: `20261127240000_ranking_reset_proven_records_974.sql` imports historical best times excluded as « ambiguous_revision » when the projection proves them on the current grid (scoped reset to the current revision, best time qualified after the reset): same guards as the 11/11 import, no penalty, better scores kept, backup in `ranking_import_backup`, idempotent; adventure points follow through the existing trigger.

## Chapters and Chapter II (#1175)

A chapter is the product name of one sky of the content model (#66); there is no
second catalogue. `src/campaign/chapters.js` lists them with stable ids that do not
depend on any label: `chapter-01` is `real-sky`, `chapter-02` is `imaginary-sky`.
Titles live in the locale files (`chapter.realSky`, `chapter.imaginarySky`).

- **Published state: Chapters I and II** (catalogue revision 5, 1,880 quests, 19
  adventures, 188 constellations). Chapter II is part of LUMEN Premium: its ten packs
  have access `premium` (`PREMIUM_PACK_ACCESS`), no store product, no price and no
  mastery unlock. `withPremiumPacks` adds them to the entitlements of an account whose
  Premium right is held (`premiumHeld` in `game-screen.js`: signed in, server state
  `premium` or preview); the offer of a Premium-only adventure (`premiumOnly` in
  `adventure-offer.js`) only ever proposes Premium. Without Premium the chapter is
  visible once earned (see below) and stays locked. The store seed
  (`adventure-store-seed.mjs`) leaves these packs out: the server store tables keep
  the Real Sky only.
- **Server contracts** (migration `20261204190000_chapter_ii_publication_1175.sql`,
  additive): catalogue origin 5 for profiles created from now on (origins 1 to 4
  unchanged, no backfill), the 1,000 quest rules and allowlist entries, their ranking
  groups and designed ranking targets, and the support capture ceiling (1 MiB). It
  must be applied before the client is deployed: a client of revision 5 writes
  `catalogueOrigin: 5`, which the previous guard refuses.
- **Catalogue description.** `content/catalogue/chapter-ii-staging.json` (status `published`) describes
  the sky and its ten adventures (Jalon 3): packs `imaginary-adventure-10` to `19`,
  orders 9 to 18, constellations `imaginary-aNN-c01` to `c10`. The ids are final; the
  100 names and silhouettes were validated by the owner on 4 December 2026. English
  and Spanish names live in the locale catalogues (`adventure.<pack id>` and
  `constellation.<id>.name`, French there being the staging name word for word) and
  are read by `adventureDisplayName` and `constellationDisplayName` like the real
  sky; an imaginary constellation has a name but no fact sheet.
- **Grids.** `content/generated/chapter-ii-grids.json` holds the 1,000 grids under
  their final quest ids (`pack-imaginary-adventure-NN-qXXX`); `chapter-ii-grids.js`
  attaches them to the constellations (see GRID_CATALOG.md).
- **When a chapter appears (owner rule, 4 December 2026).** A chapter is in the
  player's map only once every quest of the chapter before it is solved, whatever
  the badges: `earnedChaptersMap` removes the later skies from the map model, so
  there is no page in Mon ciel, no lock and no offer until then. Every map model
  the game shows goes through it (`playerMapModel` in `game-screen.js`); only the
  admin preview bypasses it.
- **Silhouettes.** `content/catalogue/chapter-ii-figures.json` holds the 100 hand-drawn
  figures as polylines on a 29 × 11 grid, independent of the puzzles.
  `chapter-ii-figures.js` projects them into the frame of the real-sky figures
  (290 × 115, 12 px padding) and `verifiedAstronomicalFigure` returns them for an
  `imaginary-` id, so Mon ciel, the constellation screen and the reveal draw them with
  the code of the real sky. `scripts/chapter-ii-figures-tests.mjs` checks ids and
  names against the staging, the frame, the spacing of the stars, that every star is
  linked, and that no figure repeats another one or a real constellation. `chapter-ii-staging.js` refuses to load if an id collides
  with the published registries, and `chapterIIPreviewMap(model)` returns a copy of a
  map model followed by that sky. The staged adventure has no quest: it can be
  browsed, never played or bought.
- **Chapter completion** counts solved quests, never badges (`chapterScope`).
  `chapterTransitionDue` answers only when a finished chapter is directly followed, in
  the given map, by a chapter that has an adventure.
- **« Seen » mark.** `lumenChapterTransitionSeen:<chapter id>:<account id or guest>`
  in local storage, written when the player leaves the transition by either button
  or Escape. It is not a save and is not synchronised: on another device, or after
  the storage is cleared, the transition is shown once more. It never changes
  progress, badges, rights or records. An interruption before a choice leaves the
  mark unset, so the transition comes back at the next opening of Mon ciel.

Chapter II was published on 4 December 2026 on the owner's decision (#1175).

## Cockpit Central (#1213)

The dedicated desktop shell at `/admin/` reuses the Lumen session and capability
checks. Private `lumen_cockpit` projections read authoritative ledgers and existing
operations sources, with bounded closed reporting windows and server pagination.
The additional capacity readings and probe buckets have no player identity.
Premium grant operations reuse the existing grants and events, adding actor,
reason and idempotency identity under the separate `premium_grants_write`
capability. Their transaction re-reads effective purchase-backed access.
The privacy policy removes target events and clears actor references through the
existing erasure mechanism. See [Cockpit Central](COCKPIT_CENTRAL_1213.md).

24 h availability (#1215): `20261206160000_cockpit_availability_1215.sql` adds the
read-only `lumen_cockpit.availability_at` and the capability-checked
`lumen_cockpit.availability`, and replaces only the public overview wrapper so its
`availability` key comes from them. The ratio counts o2switch buckets; GitHub is a
separate supplement. No table, column, player data or new collection. See
[availability](COCKPIT_CENTRAL_1213.md#disponibilité-24-h-1215).


### Petite Ourse: revision switch without a player reset (#1226)

The ten Petite Ourse quest identities remain unchanged. Revision 3 retains
revision 2 data and proven receipts. An unchanged saved revision-2 projection
is accepted on snapshot updates; the authority checks for badge and performance
values still apply. New and historical commands require matching operation and
timing grid revisions. Their official times remain in separate keys, even when
a delayed revision-2 command follows a revision-3 replay. The group ranking
counts one contribution per quest, using the higher point result from separate
revision cohorts; the activation rolls back if any existing points change.
No player-profile, entitlement, reward, or ranking-score backfill is performed.
The snapshot guard accepts a registered previous-to-current grid transition
only when the verified command stamped the matching authority projection.
Other first-completion fields, including unknown metadata, and all prior
badges are still protected. A pending replay refused before this patch may
be resent using the existing manual sync retry, without recreating the run.
The Petite Ourse UI shows the faster personal time across both versions;
competitive timing cohorts are unchanged.
See [the catalogue rollout](GRID_CATALOG.md#petite-ourse--remplacement-ciblé-en-révision-3-1226).

### Targeted Real Sky revision 4 (#1229)

The private previous-grid map adds seven stable revision-2 and nine numeric
revision-0 quests, all with the same stable IDs. The revision-3 Petite Ourse
scope is unchanged. Existing receipts still return their original outcome.
New commands require an operation matching their timing grid. Pending old
commands and an already-authorized ranked attempt keep their own revision.
The original numeric best is imported only through the existing historical
record checks. The numeric completion mirror is retained, but a new v4
completion never enters its duration into the v0 mirror. Group scores still
compare only times from the same revision and take one contribution per quest.
The migration is rejected if the old group point rows would change on activation.
No historical save, leaderboard time or badge is rewritten or reset.

### Quest 5 leaderboard continuity, revision 5 (#1568)

`20261230120000_quest5_grid_continuity_1568.sql` moves `base-q005` from soft revision 1
to revision 5 with a single data write (`quest_rules.grid_revision`). It writes no
profile, receipt, score, run, badge or Wallet row. The private previous-grid map gains
`base-q005`@5 → 1, so the existing #1226 readers serve one best time per player across
both boards (quest leaderboard, victory podium, Mon ciel place, inherited official
record). `grid_continuity_previous` limits the new rules to this quest:
`quest_standing_entries` gives each best time its revision and both leaderboards add
`previousGrid: true` only to rows from revision 1 (other boards keep their bytes); the
quest's adventure and chapter points use that single cohort instead of one per revision;
`ranking_begin` keeps an already authorised revision-1 start idempotent and records any
new revision-1 start as not eligible (terminal, no resend loop); `commit_legacy` needs
`gv5` with revision-5 timing, or no marker with revision 0/1 or no timing, and keeps
revision-5 durations out of the numeric `lumen.progress` mirror, as #1229 did. Existing
receipts are answered before any guard. Activation rolls back if the quest's point rows,
adventure or constellation totals, or leaderboard rows would change. The client switch
(`quest-grid-continuity-1568.json`, `inheritsQuestRecord`, the shared row mark) ships
only after this migration is applied. Rollback and order:
[GRID_CATALOG](GRID_CATALOG.md#quête-5-continuité-du-classement-1568).

## Staged catalogue of chapters III to X (#1266)

`content/catalogue/expansion/` holds the catalogue of the eight next chapters, built
by `scripts/build-expansion-catalogue.mjs` from the design masters under
`docs/design/lumen-expansion/`. Every file says `staging-only`; the game imports none
of them and no player can see or reach this content.

Per chapter: `chapter-NN.json` (chapter texts, sky, ten adventures in play order and
their constellations), `chapter-NN-cards.fr.json` (the card of each constellation:
legend, facts, sources) and `chapter-NN-figures.json` (stars, lines and the ten reveal
steps, as whole numbers). The three are separate so that a chapter can later be loaded
on demand, and its cards per language. `chapter-NN-celebrations.fr.json` is presentation
data for #1265, built from `catalog/celebrations.json`: the scene that ends the chapter
(one per chapter, and the grand finale of the game for Chapter X), a fresco and a
sentence for the end of each adventure, a gesture for the end of each constellation.
It grants nothing; `src/campaign/expansion-celebrations.js` checks and indexes it (see below). `chapter-NN-names.json` holds the English and Spanish names of the chapter, its
adventures and its constellations (masters: `catalog/i18n/`); cards exist in French only
for now. `manifest.json` lists sizes and SHA-256.

Identities are final: `chapter-NN`, `expansion-sky-NN`, `expansion-cNN-pNN` (adventure,
by position in play order), `expansion-cNN-pNN-kNN` (constellation) and
`expansion-cNN-pNN-kNN-qNN` (quest, see `docs/GRID_CATALOG.md`). The design identifier
(`C08-A02-K04`) is kept as `designId` for traceability only. Access follows Chapter II:
`premium`, with no product and no price of its own.

`src/campaign/expansion-figures.js` decodes these drawings and returns only what a given reveal step may show (`visibleFigure`), so that a hidden part never reaches the DOM. The step is the unbroken run of solved quests of the constellation (`revealStep`). The module is pure and not yet imported by any screen.

### Quests of chapters III to X (#1266)

`src/campaign/expansion-quests.js` holds what the game will read at publication. The 8,000 identities are regular (`expansion-cNN-pNN-kNN-qNN`: eight chapters of ten adventures of ten constellations of ten quests), so they are derived (`expansionQuestIdentities`), never listed. A grid travels as one line of about ninety characters (`encodeExpansionQuest`: 64 region digits, 8 solution digits, family, hardest rule, measured score, proof steps and rule counts) and is decoded at its first reading only (`expansionPlayIndex(file).grid(id)`): the eight chapters weigh about 800 KB instead of 4 MB, and decoding is synchronous, so no screen has to wait for a chapter. A play file with no chapter means that nothing is published. The module is pure and not yet imported by the game.

### Endings of chapters III to X in the game screen (#1265, #1266)

`src/ui/chapter-ending.js` is the one place that decides what an ending says and plays; it is pure and grants nothing. `chapterEnding({ due, celebration, language, t, replay, adventureName })` returns the theme and the labels of the chapter scene: without a celebration entry (chapters I and II) there is no theme and the labels are the ones of #1175, except that the sentence about the real sky stays the one of Chapter I and Chapter II now closes on `chapter.endCopy`; with an entry (`EXPANSION_CONTENT.celebration(chapterId)`) the scene and the voice are the chapter's, the closing sentence is the one written for it in French and `chapter.endCopy` in English and Spanish. A transition marked `finale` (the last chapter, no next one) has no « Explorer » and ends on `chapter.backToSky`: nothing is offered for sale there. `celestialEnding` gives the gesture of a constellation and the fresco and line of an adventure; it returns nothing for chapters I and II and for mastery.

« Maîtriser mon ciel » (#1303; « Compléter mon ciel » before #1319) is a third, optional choice of the chapter scene. `game-screen.js::skyCompletionTarget` asks `celestial-progress.js::firstQuestToPerfect(quests, progress, accessible)` for the first quest, in catalogue order, that is already solved, still lacks a badge and sits in an adventure the player can open; an unsolved quest and a locked adventure are never pointed at. With a target, `chapterEnding({ …, completeSky: true })` adds `labels.complete` (`chapter.completeSky`) and `chapter-celebration.js` draws `.chapter-complete` between « Explorer » and « Plus tard » — for every chapter, for the last one beside `chapter.backToSky`, and in a replay beside « Fermer »; without a target the labels and the screen are exactly the former ones, and the admin preview never offers it. The choice calls `v2-sky.js::completeFrom({ questId, constellationId })`: it turns the existing « À compléter » filter on, draws one line of help under it (`#v2FilterHelp`, `v2.filterCompleteHelp`: the filter is on, touch it to see every quest again), reuses the navigation of #1241 (`openPackOf`, `showConstellation`) and highlights the real button of the quest (`is-guided`, `data-guided="complete"`), which takes the focus. Nothing is launched: no board, no attempt, no clock. The guidance ends when the filter is touched, a quest is opened or Mon ciel is left (`endCompletion`); the filter then stays as the player left it. It is presentation only: nothing is stored, no cloud writer, and the target choice is separate from `skyGuideTarget`, whose replay still resets the filter.

`showChapterTransition` passes that theme to the one celebration engine. The drawings of the finished chapter come from the lazy store: `chapterDrawingsReady` asks for them when they are missing, shows nothing and marks nothing as seen meanwhile, and runs the announcement (if Mon ciel is still open) or the replay when they land. The replay of the chapter menu names its chapter (`chapterComplete(chapterId)`, `onChapterReplay(origin, chapterId)`, `chapterTransitionDue({ chapterId })`), and the last chapter offers its replay although no chapter follows it. In the menu every published chapter is named, closed ones behind a padlock (owner's decision, 10 December 2026): the next to open says it opens once the chapter before it is complete (`v2.chapterClosed`), those after it name the chapter they wait for (`chapter.opensAfter`); only chapters not yet published stay numbered and unnamed (`chapter.mystery`).

### Drawings of chapters III to X on the screens (#1266)

The eight `content/catalogue/expansion/chapter-NN-figures.json` files (about 100 KB each) are not part of the start-up graph. `src/campaign/expansion-figure-store.js` fetches one chapter with a dynamic JSON import the first time one of its drawings is asked, only when that chapter is published (`publishedExpansionChapters`); a chapter that is not published is never requested. Reading stays synchronous: `expansionFigures.figure(id)` returns null while the chapter is on its way and the listeners (`subscribe`) are told when it lands; `game-screen.js` then draws the visible V2 Mon ciel again, keeping its scroll. A failed fetch is not remembered. The service worker keeps the file like any other `/content/` response, so a chapter opened once is drawn offline.

Every screen draws a constellation through `astronomicalIllumination` and `astronomicalPrimarySvg` (`src/ui/astronomical-reference-svg.js`). For a constellation of these chapters they return `expansionDrawing(id, earned, total)`: the part of the drawing reached after `earned` solved quests out of ten (`visibleFigure`), projected in a square in the middle of the usual 290 x 115 frame (`EXPANSION_FRAME`; `figure.frame` is that square, which the Mon ciel card uses as its `viewBox` so that the first stars do not move when the others arrive). What is not earned is not in the returned figure, hence never in the page; every part shown is lit, the part revealed since `beforeEarned` carries `new-star` and `new-line`, the principal star has a ring (`sky-principal`), and no reward light is added. The markup is wrapped in `<g class="sky-drawing" data-figure="expansion">`: the styles hang on that marker (finer strokes, one glow for the group) and no rule of the real sky or of Chapter II changes. `verifiedAstronomicalFigure` still answers null for these constellations: the earlier V1 screens, which draw a whole figure with dim stars, draw nothing of them. The end of a chapter takes the complete drawings (`expansionDrawing(id, 10, 10)`).

### Long saves and the earlier map under the V2 sky (#1266)

With chapters III to X published a save can hold several thousand quests, and four reads that used to be done once per call were done once per quest, per adventure or per render. They are now tied to the identity of the object read, which is safe because the saved quest state is never changed in place (every write copies it):

- `savedEntries` (`src/persistence/canonical-progress.js`) checks a store once (`checkedStores`, a `WeakSet`); a new store, even with the same content, is checked again, so an unknown or misplaced quest is still refused.
- `hasPackAccess` (`src/campaign/content.js`) reads the adventures a save has started from `canonicalStartedPacks(rows)`, built once per store; the historical `started` lookup is skipped for an adventure without historical quest.
- `pendingNavigationProfile` (`src/persistence/pending-navigation.js`) returns the profile itself when nothing is pending for the player, builds the view of the same pending wins once, and indexes the quest list once per list; `game-screen.js` passes it one list (`navigationQuests`).
- `canonicalScopeProgress` (`src/campaign/canonical-quests.js`) reads the quests of an adventure or of a constellation from two indexes when it is asked about the whole catalogue (`scopeMembers`), and filters as before for any other list.

None of these changes what is read or written: `scripts/large-save-tests.mjs` counts the work and compares the indexed results with the filtered ones.

A constellation of chapters III to X carries `expansion: true` in the content model (`src/campaign/expansion-content.js`). It has no historical star shape, so `getShape` in `game-screen.js` answers `null` for it and the earlier map, still rendered under the V2 sky when a quest is opened, draws nothing of it instead of failing on a shape without points. `scripts/expansion-sky-browser-tests.mjs` plays a quest of Chapter III in the real page and fails on any page error.

### Cards of chapters III to X in the V2 sky (#1266)

A constellation of these chapters has a card instead of an astronomy sheet: Latin name, principal star, region, one-line summary, legend, « did you know? » and a little story (`content/catalogue/expansion/chapter-NN-cards.<language>.json`, about 120 KB per chapter and language). `src/campaign/expansion-card-store.js` fetches one chapter with a dynamic JSON import the first time one of its cards is opened, only when the chapter is published, and keeps a file whole or not at all (`expansionCardIndex`: a hundred cards of that chapter and language, every text present, a kind of `fiction` or `fact`, and a source for every `fact`). `EXPANSION_CARD_LANGUAGES` gives, for each language, the chapters whose cards are written in it; it is read from `content/catalogue/expansion/cards-languages.json`, which the catalogue build writes. A player whose language does not have a chapter yet reads its French cards, and the dialog then carries `lang="fr"` on its text. The English and Spanish texts live in `docs/design/lumen-expansion/catalog/i18n/cards/cNN-pNN.json`, one file per adventure in play order with ten cards per language (`star`, `region`, `summary`, `legend`, `trivia`, `anecdote`); `buildExpansionCardTranslation` (`scripts/build-expansion-catalogue.mjs`) assembles `chapter-NN-cards.en.json` and `chapter-NN-cards.es.json` only when the ten adventures of the chapter are translated in that language, so a chapter is never half translated. A translation carries text only: the identity, the Latin name, what is fact or fiction and the sources come from the French card, the name from the translated names.

`src/ui/expansion-card-dialog.js` builds the button and the dialog (`#expansionCard`), created on the first card shown. `game-screen.js` gives it to the V2 sky as `factButton` for an entry with `expansion: true` and keeps the astronomy sheet for every other constellation; `v2-sky.js` labels the button `v2.storySheet` when it carries `data-sheet="story"`. The legend and the little story are always labelled imaginary; the « did you know? » is labelled as a true fact only when the card says so, and then names its sources by title (no outgoing link in the game). The dialog opens at once with a waiting line, is filled when the file lands, and says so when the card cannot be read (offline on a first visit); nothing is remembered of a failure.

### Cards of the Imaginary Sky (#1500)

The 100 constellations of Chapter II use the same card, store and dialog. Their texts live in `content/catalogue/chapter-ii-cards.<language>.json` (French, English and Spanish, about 70 KB each), edited by hand, one card per constellation in catalogue order. Eight « did you know? » are sourced facts; everything else is labelled imaginary. A file is fetched on the first card opened, never at start-up. `constellationSheetButton` in `game-screen.js` tries the story card first, then the astronomy sheet.

### Server contracts of chapters III to X (#1266)

The server knows a quest through four things: its rule (`lumen_commands.quest_rules`: ordinal, stars, bonus), its place in the allowlist (`lumen.canonical_quest_allowlist`), its ranking group (`lumen_commands.ranking_groups`) and its designed ranking target (`ranking_reference_seconds`). For chapters I and II these are literal rows in the migrations (473 KB of SQL for the 1,000 quests of Chapter II), written and checked by `scripts/quest-command-fixtures.mjs`, `scripts/ranking-groups-fixtures.mjs` and `scripts/ranking-reference-fixtures.mjs`. Those three now stop at Chapter II.

The 8,000 quests of chapters III to X are regular: `expansion-cNN-pNN-kNN-qNN`, consecutive ordinals in play order, three stars on the tenth quest of a constellation and two on the fifth, one bonus every sixth ordinal. `scripts/expansion-server-contract.mjs` therefore writes one compact block (about 6 KB per chapter) between `-- BEGIN EXPANSION CONTRACTS` and `-- END EXPANSION CONTRACTS`: the block builds the rows with `generate_series` from one line per chapter (first ordinal and the 1,000 targets), then recomputes an MD5 over every row it inserted (rule, bonus, target, group, allowlist) and raises unless it equals the digest the generator computed from the game's own model. A block that would build anything else aborts its transaction. `expansionContractRows` refuses, before any SQL is written, a quest that does not follow the rule the block relies on.

`--check` compares the migrations with the published catalogue: no block while no chapter is published, exactly the generated block once they are. The migration that carries the block therefore lands with the opening of the publication switch, in the same pull request, and is applied to production before that pull request is merged. `--parity` prints a disposable-PostgreSQL script that compares every row, value by value, with the game's expectation, independently of the digest.

### Publication switch of chapters III to X (#1266)

Three files decide whether these chapters exist for the players, and they move together:

- `content/catalogue/expansion-publication.json`: the published chapters with their adventures, constellations, English and Spanish names and celebrations. `src/campaign/expansion-content.js` checks it and turns it into the skies, adventures, constellations and chapters of the content model (`EXPANSION_CONTENT` in `content.js`, appended to `CONTENT_SKIES`, `CONTENT_PACKS`, `CONTENT_CONSTELLATIONS` and `CHAPTERS`).
- `content/generated/expansion-play.json`: their grids, one compact line each, read by `canonical-quests.js` through lazy properties (a grid is decoded when a screen reads `reg`, `sol`, `difficulty`…).
- `content/catalogue/access-origins.json`: a catalogue revision that **extends** the previous one with whole chapters (`{ revision, extends, expansion: { chapters }, digest }`). `catalogue-origin.js` derives the quests of such a revision; earlier revisions are never rewritten.

With the first two empty and the history stopped at revision 5, the three modules build exactly the lists they built before (same digests for every grid revision). `canonical-quests.js` refuses to start if the three files do not name the same chapters.

**Grouped opening (#1266, PR #1283).** The three files now name the eight chapters and the history ends at revision 6 (9,880 quests). The opening migration `20261209200000_expansion_opening_1266.sql`, applied to production before the merge, is additive and idempotent:

- catalogue origin 6 for a profile created from then on (origins 1 to 5 unchanged; `lumen.protect_catalogue_origin`);
- profile ceiling raised from 2 MiB to 8 MiB on `lumen.profile_snapshots` and in every profile-writing function (`src/persistence/profile-size.js` follows): a profile that finished the 9,880 quests measures about 5.2 MB as JSONB;
- support captures: 6 MiB and 30,000 facts per copy (`validate_support`, `src/persistence/support-capture.js`); the three copies, eight captures per account and the global budget do not move;
- the compact contracts block of the 8,000 quests described above.

No player row is read, rewritten or backfilled. The ceilings that did not move at the opening (`localStorage`, account-rights export) are handled by #1279 (below); no player reaches them at the opening, since everyone starts from at most 1,880 quests. In Mon ciel, the figures of a chapter arrive after the step that entered it: the redraw keeps the scroll position and gives keyboard focus back to the same control.

`scripts/publish-expansion.mjs` is the only writer. `--check` states the current state; `--preview 3,4 --out DIR` writes the three files elsewhere for a test; `--write --open` is the grouped opening and only accepts the eight chapters together, each with audited staged grids. Access follows Chapter II (`premium`, no product, no price) and a chapter still enters a player's map only when the chapter before it is finished (`earnedChaptersMap`). Difficulty labels use the Chapter II scale (same generator, same measured score).

`scripts/expansion-published-loader.mjs` is for tests only: `node --import ./scripts/expansion-published-loader.mjs …` answers the three files with a preview of the staged chapters, so the real game model can be exercised « as published » without changing the repository.

### Very large profiles (#1279)

Measured on a synthetic account that finished the 9,880 quests with varied times, badges and days (`scripts/packed-storage-tests.mjs`): 4.58 million characters of profile JSON, against about 5.2 million characters of `localStorage` per origin in browsers; one recovery copy no longer fits.

- **Local storage** (`src/persistence/packed-storage.js`): `game-screen.js` reads and writes through `createPackedStorage(() => globalThis.localStorage)`, which shadows `localStorage` in that module and is handed to every persistence module. A value over 1,500,000 characters (about 3,200 finished quests; today's players start from at most 1,880) is stored packed under `lumenPackedV1:<key>` and the plain key is removed; every reader gets the exact original text back (lossless LZW over UTF-8, one 15-bit code per character, length and FNV-1a check). The finished profile packs to about 256,000 characters, three copies to about 770,000. A key stays packed until removed, so a crash between the two writes of a switch leaves the newest copy under the packed key. An older version reads no plain key and starts like a new device (the account hydrates from the cloud); it never parses packed text. A damaged packed copy is ignored (the plain value, if any, is read). Space measurements (`measureLocalStorage`) count the physical, packed size.
- **Support capture**: unchanged protocol and #1283 limits; the finished profile projects about 70,000 facts, captured in full in three copies (test above).
- **Account-rights export**: migration `20261210120000_account_export_parts_1279.sql` (additive) adds `lumen_privacy.export_account_part(uid, actors, part, rows_per_part default 10000)`, operator session only. Same tables, same order and same redactions as `export_account`, cut every `rows_per_part` rows; each part carries `snapshot`, `capturedAt`, `parts`, `rows` and the row count of every table, to be called for every part in one `REPEATABLE READ READ ONLY` transaction. A part over 8 MiB stops with `LUMEN_EXPORT_BOUND_EXCEEDED_REVIEW_REQUIRED` (fewer rows per part): nothing is ever cut. The single export is unchanged.

### Celebrations of chapters III to X (#1265)

There is one celebration engine, not two. The three existing views take a name from the data and play a variant of what chapters I and II already show; without a name, or with a name the style sheet does not know, they play exactly what they played before.

- **End of a constellation** (800): `createCelestialCelebration().show({ gesture })` sets `data-gesture` on the reveal. Six gestures: `trace` (the plain reveal), `pulse`, `cascade`, `bloom`, `echo`, `orbit`.
- **End of an adventure** (80): `show({ fresco })` sets `data-fresco`. Five frescoes (`ring`, `procession`, `spiral`, `stair`, `weave`) change how the constellations of the adventure come together, with one closing sentence per adventure.
- **End of a chapter** (8): `createChapterCelebration().show({ theme: { scene, sound, finale } })` plays the 24-second sequence of #1175 in a scene of its own. `src/ui/chapter-scenes.js` lays out the hundred constellations and the decor of each scene (`parade`, `portee`, `galerie`, `generique`, `planisphere`, `frise`, `mobile`, `aube`); the constellations appear in play order instead of a shuffled one; the colours come from `data-scene` in the style sheet; `sound.js` gives each scene a voice (`kazoo`, `strings`, `bronze`, `projector`, `wind`, `clock`, `musicbox`, `choir`) on the same cues.
- **Grand final** (Chapter X): a chapter marked `finale` in `CHAPTERS` is due with no next chapter (`chapterTransitionDue` returns `next: null`, `pack: null`, `finale: true`). The screen then offers no « Explorer » and nothing to buy: the ten rings of the whole game light up, dawn rises, and the only choice leads back to Mon ciel.

Rules kept from #1175 and #886: the views validate no win and write no progress; « Passer » leads to the final screen at any time; reduced motion shows the final screen at once and plays no sound; a replay from Mon ciel never reads or writes the « seen » mark (`chapterTransitionDue({ chapterId })` asks for one chapter). Since a celebration grants nothing, replaying it cannot grant anything twice. `expansionCelebrationIndex(file)` refuses a file with an unknown scene, voice, fresco or gesture, so a chapter cannot be published with a celebration that cannot be played. Nothing of this is wired to a published chapter yet: chapters III to X are not in the game.

### Adventure podium notifications (#1388)

The existing victory and ranking RPCs remain authoritative for validation,
receipt idempotency, and score writes. Their wrappers only record a
transaction-local baseline at the first affected adventure rollup, under the
existing adventure lock. A confirmed game response compares that baseline
with committed totals; administrative refresh, rank withdrawal and imports
have no notification context. In-app alerts are optional and owner-only.
Their failure must not undo the victory; the same authoritative rank and
tie behavior is preserved. No new queue calls, retries, or phone subscription
are added to the victory client. See [the product contract](HIGHSCORE_ROLLOUT.md#alerte-de-recul-depuis-le-podium-dune-aventure-1388).

#1413 (migration `20261222230000_podium_moves_1413.sql`) widens the alert to every podium
move, up and down, on the adventure and on its chapter (#1417): entering, moving up,
taking first place, moving down, leaving. Owner decisions: always in the bell, the
player who has just played included; no push; ties share a place; the #1388 switch
covers both scopes. The chapter podium before the command is captured at the same
moment as the adventure baseline (`lumen.podium_chapter_before`, one bounded read of the
chapter's top three, `podium_board`), and `podium_record_moves` compares both with the
podium after. Moves go to `lumen_commands.podium_moves` (owner only, 30 days, last 20,
erased with the account); #1388 alerts stay readable until they expire.
`lumen_adventure_podium_v1` returns both, with `scope`, `oldPlace` and `newPlace` (null
outside the podium). The bell shows a green ▲ « Progression » or red ▼ « Recul », the
time, and marks the older move of one ranking « plus à jour ».

#1509: the bell keeps one card per ranking (adventure or chapter), its newest move whatever
its direction, so one ranking counts for one unread. The server history is unchanged. The
device state `lumenSocialNotificationsV1:<account>` gains `podium`: per ranking, the last
move read (`read`) and set aside (`aside`), so a late or partial answer never lights an
older move again; only a newer move does. There is still no podium push (#1413).
« Déjà lues » follows the same rule (recette of 30/12): one entry per ranking, its newest
move, none while that ranking has an active card. Entries stored before the grouping are
read the same way (their target names the ranking); setting a newer move aside replaces
the older entries of that ranking. Nothing is sent to the server.

Since migration `20261222120000`, the bell alert is on by default for every Lumen
account. `adventure_podium_preferences.enabled` is the account's server-owned
choice: a missing row means on, and only a player's own change writes a row. A
guest is excluded because the bell endpoint refuses guests. An alert written by
a victory concurrent with a refusal stays hidden and is dropped if the player
turns the setting on again. The choice is never stored or merged on the device.

### Daily recap acknowledged after display (#1393)

Migration `20261222140000_daily_recap_ack_1393.sql` (additive, no table, no data
change) splits the once-per-account recap claim of #1015 / #1101 in two:
`lumen_daily_recap_peek()` returns the recap due without writing
`daily_recap_seen`, and `lumen_daily_recap_seen(kind, day)` writes it only when
that very recap is still due. Both are `security definer`, executable by
`authenticated` only, and share the private `lumen_commands.daily_recap_next`.
`lumen_daily_recap()` keeps its historical claim for installed applications. The
watermark is the same row; the weekly push (#1035) keeps reading it, so a closure
read but never displayed still counts as unseen.

### Google Play review request (#1369)

`src/ui/store-review.js` keeps one local record per installation,
`lumenStoreReviewV1` (`quests`, `sessions`, `lastSession`, `lastAttempt`, `askedAt`,
`webAskedAt`, `optOut`, `appSeen`),
and a per-tab session marker `lumenStoreReviewSessionV1` in sessionStorage. This record is never
sent to the server, synced, exported or tied to an account; it is not player
progress and an account change leaves it as is. In the Android app (TWA, native code
≥ 13) it opens `lumen-app://review`, handled by `ReviewActivity`
(Play In-App Review). Details and acceptance: [android/PLAY.md](../android/PLAY.md#noter-lumen-sur-google-play-1369).

The request starts on the result screen once its celebration is over and the victory is
confirmed (« Quête suivante » never opens Mon ciel), or on a free Mon ciel. #1496: on
Android outside the application, the same threshold opens the `#playRating` window, which
leads to the Play listing; its date is `webAskedAt`, so it never delays the native card.
The browser and the application share localStorage on the same phone: `appSeen` stops the
window once the application was opened. iOS and desktop ask nothing. `optOut` is the
« Ne plus demander d’avis » choice of the help window. Older records stay valid.

#1606: migration `20270102190000_store_review_measure_1606.sql` adds `store_review_daily`, daily totals
without account, device or identifier (day, place, action, version, guest or account; erasure:
`retain-rule`). `lumen_store_review_signal` adds one, `lumen_admin_store_review_1606` reads it for the
cockpit. See [ANALYTICS_1606](ANALYTICS_1606.md).

### Database hygiene of the #1430 audit (#1435, #1437, #1438, #1443)

Migration `20261223120000_db_hygiene_1430.sql`, idempotent, owner-validated audit. It unschedules the inactive `lumen-push-reminders-hourly` job (push subscriptions untouched); revokes execute on `lumen_has_analytics_cockpit()` from the API roles (no call since 2026-08-01; removal after 30 days of observation, with the other unused RPCs of #1437); indexes the eleven foreign keys that point at a player, so an account deletion does not scan those tables (catalogue keys unchanged, no index dropped: the unused ones weigh about 150 kB in total); reads `auth.uid()` once per query in the `lumen.entitlements` policy; drops the empty `lumen_391_test` schema (`lumen_recette` stays). No player row, rule or grant used by a client changes. Fixture: `scripts/fixtures/db-hygiene-1430.sql`.

### Analytics summary and guarded retention (#1436)

Migration `20261223140000_analytics_rollup_1436.sql`. `lumen_commands.roll_up_analytics()` summarises whole UTC days from a watermark (`analytics_rollup_state`), 31 days per call, with the cockpit's own reading (`cockpit_events`: human traffic, QA excluded): `analytics_daily` (day × event), `analytics_daily_players` (distinct players per day) and `analytics_players` (first and last visit, furthest quest per player key; erased with the account through `lumen_privacy.policy()`, unowned anonymous keys forgotten after 13 months). `purge_rolled_analytics()` then deletes raw events older than 90 days, never past the watermark, bounded to 20 000 rows, the non-gameplay allowlist at first, then, by owner decision of 2026-12-23 (`20261223160000_analytics_purge_gameplay_1436.sql`), every summarised optional event including victory, attempt and hint evidence; audience events keep their 13-month retention. One nightly SQL job `lumen-analytics-rollup` (03:29 UTC, no HTTP) runs both. The legacy in-game cockpit reads first visits and the daily curve from the summary (a summarised day is complete and wins over its raw remainder), and `lumen_admin_accounts` takes the latest of raw and summarised activity; per-player detail stays raw. Fixture `scripts/fixtures/analytics-rollup-1436.sql` checks the purge guard and the cockpit parity before and after a purge.

### Cold-start reads shared (#1439)

Census of a signed-in cold start (browser fixture `masteryFixture('quests')`, caller stacks): 39 RPC calls before, 37 after. `createDailyClient().today()` and `createChallengeClient().sent()` now share one answer for 3 s and while pending (`TODAY_SHARE_MS`, `SENT_SHARE_MS`, per identity for the challenge list); every write of the same client (`begin`, `finish`, `catchupBegin`; `create`, `start`, `finish`, `markRead`) forgets it, and a failed read is never kept. The remaining repeats are deliberate and stay: `lumen_restore_profile`/`lumen_profile_digest` (verification after authentication, then read-back after the compatibility CAS), `lumen_cas_profile_digest` and `lumen_get_progress` (the later save and its legacy mirror check), `lumen_record_sync_health` (two distinct stages) and `lumen_record_outbox_health` (periodic). Removing a read-back would weaken the cloud persistence invariant.

### Cockpit Joueurs 360°: highest quest reached

Migration `20261223190000_cockpit_players_max_quest.sql` patches `lumen_cockpit.players` in place: each listed row carries `max_quest`, the catalogue number (`quest_rules.rules->>'ordinal'`) of the highest quest the player started as a ranked run, solved (`quest_run_authority`) or holds in the legacy progress, for the account and every merged guest. All-time, independent of the window, null for a player who never played; read-only, one bounded sub-read per listed row (25 at most). Shown as the column « Quête max atteinte » and in the player sheet.

Migration `20261225070000_cockpit_players_last_attempt_1494.sql` (#1494) patches `lumen_cockpit.players` in place: `activity.last` is the later of the last campaign attempt and the last daily challenge started (`daily_runs`), merged guests included, and `activity.lastKind` is `quest`, `daily` or null. Both are read over the same window: 30 days, or the asked period when it goes further back. `lastQuest`, `lastResolved`, attempts, resolutions and minutes stay campaign only. Read-only, no new collection.

### « Voyageur céleste » (#1585 to #1590)

Migration `20270101100000_celestial_voyager_1585.sql` (applied on 01/01/2027; leaves the mode « off »), contract [CELESTIAL_VOYAGER_1585](CELESTIAL_VOYAGER_1585.md). Eight private tables in `lumen_commands`: `voyager_control` and `voyager_control_audit` (mode, pilot, who changed it), `voyager_steps` and `voyager_items` (catalogue), `voyager_grants` (levels earned, never deleted by the feature), `voyager_looks` (equipped avatar), `voyager_invites` and `voyager_referrals` (opaque code, one sponsor per new player). Five player functions and one cockpit function; every one checks `voyager_active()`. Facts are read from the existing authorities on demand; no score, badge, XP, currency or purchase is written. All player tables are in `lumen_privacy.policy()`.

Device memory: `lumenVoyagerLookSeenV1` (accounts already told that their avatar was dressed automatically, eight at most), `lumenVoyagerV1` (owner, date, last answer; shown 24 hours at most without news) and `lumenVoyagerInviteV1` (invitation code, seven days, only on a device that has never played and without audience opt-out, removed once sent). Neither is a save: losing them costs one read.

Migration `20270102110000_voyager_invites_1590.sql` (applied on 02/01/2027): invitations wait for the « all » mode. `voyager_invites_open()` guards the code, the arrival, its qualification and its follow-up at sign-up; `lumen_voyager` adds `invites`. Without that field the client asks for no code and shares the ordinary link.

Migration `20270102120000_voyager_avatars_1588.sql` (applied on 02/01/2027): `voyager_items.rank` (prestige inside a slot), `voyager_looks.caught_up` and `voyager_looks.chosen`. A frame or halo is equipped once, when its level is granted; the first catch-up only fills an empty slot. The cockpit counts an avatar as customised when `chosen` is true. No item is withdrawn from a player. Pictures are static files in `src/ui/avatars/`, cached like the rest of `/src/`.

Migration `20270102140000_voyager_career_1598.sql` (applied on 02/01/2027): `lumen_voyager_career` ranks accounts by the XP proven by `canonical_receipts` and `legacy_receipts` (first win 15 or 10, bonus 25, once per quest), never by the saved balance, which a device can raise. `career_merged_xp` keeps the proven credits of a merged guest (erasure: delete). `voyager_control.career` is the separate switch for the « all » mode. `voyager_human` also refuses the `lumen_qa` mark.

Migration `20270102150000_voyager_career_months_1598.sql` (applied on 02/01/2027): optional `p_month` reads a past month (Europe/Paris), recomputed from the same receipts, between the month of the first receipt and the current one; the answer adds `month` and `firstMonth`. No write, no new table, one request per month opened.

Migration `20270102160000_voyager_default_title_1585.sql`: `voyager_looks.title_chosen` (false: the server shows the title of highest level, then a fixed order of families; true: the player's own choice, a title taken off included). `lumen_voyager` is completed in place from its current source: a later migration must do the same, never start again from an older file, or it loses what was added since (`career`, #1598).

Migration `20270102170000_my_sky_places_1617.sql`: `lumen_my_sky_places` gives the caller's place and the number of ranked players for every chapter, adventure and constellation, from the totals of `lumen_group_ranking`. Read only, no name nor score; one request when « Classements › Mon ciel » opens, kept one minute.

Migration `20270102180000_career_month_closure_1612.sql`: `career_closures` and `career_months` (month, account, XP, place; erasure: delete) keep each finished month of the XP ranking. `close_career_months()` runs daily (`lumen-career-closure`, 01:07 UTC), closes every finished month not closed yet and otherwise does nothing. Places are final; a withdrawn player is hidden. The career ranking still reads the receipts: they cannot be purged.

Device memory `lumenVoyagerPraiseV1` (#1614): levels won and not congratulated yet, for one account, removed when the card is shown.

Navigation (#1598): opening « Amis » reads the friend list, the inbox and the sent challenges; the badge may read the first two again; the duels themselves are read by « Compétition › Duels » only.
