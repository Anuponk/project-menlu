# Existing verification map

Shipped V2 #1109/#1115: `my-space-browser-tests.mjs` covers the real account
menu, the V2 shell for a former Lab holder (no selector, no
`lumen_ux_v2_access` read) and Mon espace fitting 360×640. `v2-browser-fixture.mjs`
runs `v2-sky`, `v2-competition` and `v2-notifications` on the shipped V2, without the local
legacy harness. Since #1115 lot 2a `connectBrowser()` runs the shipped V2 by default; suites not yet migrated opt in with `connectBrowser({legacyUx:true})` (list in `docs/LUMEN_V2_QA.md`); a board suite calls `playFromSky(evaluate)` after each load to leave the V2 arrival in Mon ciel through the Jouer tab. `v2-shell-tests.mjs` covers the tab, bar, bell and Défi dot projection. `v2-sky-tests.mjs` covers
the D15 percentage, card states and catalogue order; `neighbourConstellation` (one continuous carousel across empty/filtered adventures and chapters, no wrap, growth), `skyPlace` (chapter and position from the map model), `questDots` (0/4…4/4, order, gold/blue) and `questJourneyShapes`/`questJourneyRows` (rows of the winding path, one row on a wide panel) (#1255); `v2-play-tests.mjs` the Jouer
home and game-heading models; `v2-sky-browser-tests.mjs`
the real V2 Mon ciel (arrival, no scrolling at 360×640/390×844, badge rules,
V2 star journey fitting 390×804 with ten quests and scrolling at 360×640, locked prerequisite, filter kept across
the carousel and the adventure arrows, a row acting through the V1 card, locked adventure in place with its strip, the Compétition tab
with its adventure board and V2 without the former grant). The #1235 portrait
fixture checks independent real touch swipes, adaptive 4/3/3 and 5/5 journeys,
inherited quest rank and time, cooldown, exact adventure mastery and FR/EN/ES
at 200% root text. The #1238 cases verify one accessible filter in the heading,
restoring the full view, preserving it across swipes, and handling mastery or an
empty adventure. #1255 makes Mon ciel one screen on every device (no card grid, no
detail screen; five slides and a centred column on a computer, also checked by
`desktop-layout-browser-tests.mjs`) and adds the chapter drop-down list (header or first line of
Mon ciel, list, Escape, focus), the adventure arrows and carousel crossing into the
next adventure and back, the winding path (rows adapted to the height, no
scrolling), four dots on the lower arc of every circle (order, symmetry,
brighter and larger when earned, gold only at 4/4) and the locked adventure's tiles
under the carousel. `sky-navigation-browser-tests.mjs` exercises Next Quest, the
filtered return from actual replay victories and, on a synthetic catalogue, the
carousel crossing into a locked adventure without wrapping. `v2-sky-chapter-browser.mjs`
(#1228 → #1255) verifies the end of the sky before Chapter II (› opening the chapter
list, closed chapter), the crossing into Chapter II by arrows, carousel and list
(selector, announcement, strip), the replay from the chapter list with
keyboard and browser Back, and the desktop detail crossing the chapter. `qa-scenarios-browser-tests.mjs` also exercises the
two local #1221 profiles through Analytics → Support, through the last quest
and first announcement, then checks repeated replay and the established Premium
access or offer. The profiles cover local persistence. `v2-rankings-tests.mjs` covers the ranking
arrows over accessible adventures; `group-ranking-tests.mjs` the bounded friends
board (one read, no paging, back to Général). The same browser suite checks the V2 game
screen (header, labelled status, Pause, back to Mon ciel, no bar, fits 360×640)
and Mon espace reachable above Mon ciel, the Mon ciel Défi banner hidden once
played (#1083) and the outside tap (#1094); `v2-dismiss-tests.mjs` covers the
gesture rule and the excluded dialogs; `v2-swipe-tests.mjs` the swipe threshold
and direction, the browser suite swipes in the detail and across adventures. The former `fixtures/ux-lab-1087.sql` was removed by #1453 (Lab withdrawn by #1115);
`ux-v2-public-1109.sql` and `ux-v2-frozen-1115.sql` cover roles and flags in the `ledger-sql` job.

Compétition V2 #1101 §8: `competition-ranking-tests.mjs` rejects legacy incomplete
boards and invalid windows; `daily-attempt-storage-tests.mjs` uses the real engine
to preserve campaign evidence across isolated runs, account changes and write
failures. `v2-week-chrono-browser-tests.mjs` (#1101) covers the provisional weekly chrono view, day marks, Premium/free catch-up offers, the first-gesture catch-up and the closure pop-up; `fixtures/daily-week-chrono-1101.sql` the server rules. #1324 (ranked from the first finished challenge, by count then cumulated time): `fixtures/daily-week-count-rank-1324.sql` (order, one result, none, abandon, tie, penalty, catch-up, partial week, friends, second page, Monday freeze, earlier weeks unchanged), `fixtures/daily-week-count-current-week-1324.sql` with the frozen-week guard of the same `ledger-sql` step (start installed on 7 December 2026, never moved over a frozen week), `daily-week-tests.mjs` (rule and ranked state) and scenarios 03a/05b of `v2-week-chrono-browser-tests.mjs` (« 6/7 · 9:30 » on the podium, the list, the pinned own line and the closure pop-up, FR/EN/ES, 390/360/320 px). `v2-competition-browser-tests.mjs` covers normal entry, full pagination,
reversed scope responses, historical/missed/future days, quest return/replay,
Premium archive reload and official begin failure with a paused campaign, FR/EN/ES
at 360×640. The 30/11 regressions also cover the daily dot after completion,
reload, training and a new day, and real midpoint placements at 360×640/390×804:
stable geometry, reachable cells, hint priority and omission when space is too small.
SQL `competition-ranking-bootstrap.sql` + actual
`20261129120420_competition_paged_rankings_v2.sql` + `competition-ranking.sql`
exercise >100 real participants, ties, last pages, revision isolation, roles and
friend scope in a separate disposable PostgreSQL 17 database in ledger CI. The actual
Lab authority migration is installed there too: beta accepted, ordinary/anonymous/
expired/kill-switch accounts denied, forged user metadata ignored, participants
unchanged. #1115 lot 5: `competition-account-guard-1115.sql` (ledger CI, after the
#1101 step) applies `20261201120000_competition_account_guard_1115.sql` twice and checks,
with the V2 switches off, that an ordinary account passes the guard while anonymous
and signed-out sessions are denied; the live smoke now expects ordinary accounts to be
admitted. #1115 lot 6: `ux-v2-frozen-1115.sql` (included at the end of
`competition-ranking.sql`) applies `20261201130000_ux_v2_switch_frozen_1115.sql` and
checks, with both switches off, that the legacy RPCs answer true / signed-in only.
`competition-postgrest-tests.mjs` checks the redacted HTTP verifier;
`competition-postgrest-smoke.mjs --preflight` requires existing approved beta and
ordinary sessions before any request. Its non-preflight mode is a separate live
PostgREST check, never a CI call to production or a substitute for real sessions.

Adventure ranking #974 (27/11): `group-ranking-tests.mjs` checks 20/50/30, an
adventure-only entry, cached expansion after row three, small populations and
stale/error responses. `assistance-browser.mjs` checks actual mobile layout,
personal highlighting and podium colors in FR/EN/ES. SQL score upgrade fixtures
`rankings-974-score-bootstrap.sql` / `rankings-974-score.sql` preserve chronometric
sources, verify canonical/legacy badge provenance and resets, and exercise 1,000
participants. `rankings-score-concurrency.py` covers concurrent records, badges
and population changes on two quests of the same adventure. See the
[score contract](../HIGHSCORE_ROLLOUT.md#classement-général-par-aventure-974).

Companions' invitations #1548 (shipped closed): `fixtures/virtual-comeback-1548.sql` (four deadlines over sixty days on a
simulated clock, night, summer time, two devices, return or withdrawal just before the send) and `social-push-tests.mjs`.

Player card and duels #1547: `player-duels-tests.mjs`, `player-duels-browser-tests.mjs` (card on top, two separate
actions, companion duel, rematch, challenge from a result) and `fixtures/player-duels-1547.sql` (reference kept
after a rename, one delivery, limits, block, preference, training duel apart).

Virtual companions #1545: `companions-tests.mjs` (each one reachable once over the pages, never ranked),
`fixtures/virtual-companions-1545.sql` (calibration rule, whole catalogue, human podium, day arrivals) and
`v2-competition-browser-tests.mjs` (quest list with thirty companions). Fill to ten #1564:
`fixtures/companions-fill-1564.sql` (ten spread marks, one leaves per ranked player, names and times kept,
hidden players not counted, target setting, stop, day never above ten lines, podium human). Comparison list
#1580: `fixtures/companions-podium-1580.sql` (0 to 11 players, ties, slow third, withdrawal, official board
unchanged) replaced on 02/01 by `fixtures/companions-order-1580.sql` (no time ever moves, quest and day) and
`companions-tests.mjs` (one order, shared places over the pages, podium at the head, 0 to 11 players);
`victory-ranking-access-browser.mjs` and `v2-competition-browser-tests.mjs` (one ranked player: same podium, no mark).
Real players #1600: `fixtures/cockpit-real-players-1600.sql` (marked, unmarked, test account, reversible; three databases).
Date columns #1596: `cockpit-players-sort-tests.mjs`.

Test guests #1582: `fixtures/guest-test-journeys-1582.sql` (both markers, signed up or not, five readings).
Flash challenges #1584: `flash-challenge-tests.mjs` (whole catalogue, exact limit, attempt begun before the rule).
Session refused after a lost reply #1593: `sync-conflict-1593-tests.mjs` (own write, other device, waiting wins).
Save notice: `sync-notice-tests.mjs` (never on the game screen unless the win is unprotected).

Reinstalled app #1544: `daily-push-ui-tests.mjs` (Android on / browser denied, late answer, retry,
request finished once) and `social-push-tests.mjs` (lost friends' registration restored once, never
after a refusal). Real reception stays a physical recipe (`docs/DAILY_PUSH_1032.md`).

Push rehearsal #1034: `daily-push-ui-tests.mjs` covers private menu discovery,
pending permission feedback and button recovery after a rejected request.
Android `tools/packaging.test.mjs` checks the permission activity declaration;
`tools/verify-artifacts.py` also checks the compiled APK/AAB manifests. Those
checks do not demonstrate permission prompts or receipt on a physical Android.
The same UI suite retains
explicit device consent, account changes and distinct service-worker tags;
`daily-push-dispatch-tests.mjs` covers isolated job-authenticated test delivery.
Notifications screen #1349 / #1035: `notification-settings-tests.mjs` covers the phone
kept or repaired after a reconnection and every state of the V2 screen on a fake server;
`v2-notification-settings-browser-tests.mjs` covers the screen on the real page.
Friend-challenge push #1035 (shipped closed): `social-push-tests.mjs` covers the client, the
hidden switch, the read marker, the dedicated worker and deep links, FR/EN/ES copy and the
undeployed sender; `fixtures/friend-challenge-push-1035.sql` covers consent per category,
quiet hours, read state, grouping, revocation and the untouched daily reminder.
Lot 2 (duel result, Défi du jour result, weekly recap; shipped closed): the same suite covers
the four independent switches, the worker's per-type accord and deep links and the result
sender; `fixtures/social-result-push-1035.sql` covers friends-only duels, participants only,
final rankings only, the reused read states, the week standing for its Sunday and revocation
of one category.
Private commissioning #1035 (public switch closed): the same suite covers the senders asking
the database whether the job token matches; `fixtures/social-push-private-1035.sql` covers
the named test account served alone, the job calling a sender only when a message is due,
the vault token and the expired capability.
`fixtures/private-push-rehearsal-1034.sql` verifies hosted grants, capability expiry,
enrollment, revocation and one-time test tickets with a synthetic HTTP transport.
CI replays both historical push fixtures after the additive migration. Physical
Android/iPhone/desktop receipt and provider delivery remain manual acceptance.

Play review #796: `play-review-navigation-tests.mjs` for catalogue, stale
proof and attempt storage, `play-review-navigation-browser-tests.mjs` for
the real map and a synthetic account switch/victory, and
`fixtures/play-review-navigation.sql` in ledger CI for Auth scope,
permissions, audit, revocation and expiry. Physical acceptance uses the
[Android checklist](../../android/TESTING.md#recette-du-compte-de-revue-play-796).

Owned Adventure entry #783: `owned-adventure-access-tests.mjs` covers independent
pack entry, its own quest sequence, numeric bounds and entitlement-read isolation.
`owned-adventure-browser-tests.mjs` verifies delayed rights, map starts and reload
on a mobile viewport using synthetic RPCs. Physical purchase/device acceptance is
separate; see [TESTING](../TESTING.md).

KPI reliability #708: dashboard/session/incident Node regressions; synthetic
`fixtures/reliable-analytics.sql` in ledger CI (migration x2, receipt-only activity,
identity, deduplication, windows, durations, freshness, access/isolation). Real-app
Analytics browser verifies receipt cards despite zero optional events. Full gate,
production activation and physical-device acceptance remain distinct.

In-game Analytics removed (#1566): `admin-menu-tests.mjs` (no former window or
« Ouvrir Analytics », Cockpit Central link and previews only with the capability,
former route redirected), `cockpit-acceptance-tests.mjs` (menu visibility per profile;
support sessions in Cockpit Central: refusal shown, stale answer ignored, guards
revoked), `cockpit-registered-players-tests`, `cockpit-dates-tests` and
`incident-investigation-tests` (support-tools guards) and real-app
`analytics-admin-browser-tests.mjs` (320/390/1440: administrator menu, Cockpit Central
from the menu and from `/admin/analytics?section=support`, inbox → player tools;
non-admin and guest refused with no admin read). `cockpit-central-browser-tests.mjs`
opens a player's support tools from Joueurs 360°. Independent cockpit/report/support browser keeps
five viewport checks. Publisher fixtures cover scoped routing and HTTP-failure
rollback on Linux CI. Synthetic Auth/RPC does not replace real-device/live
acceptance. See TESTING for entry points and limits.

Maintenance #59/#60/#62: locked `npm run format:check` verifies the migrated
scope and parsed syntax preservation. `app-updates-tests.mjs` checks the actual
update module; `first-welcome-tests.mjs` retains first-controller/OAuth guards.
Real cache upgrade/player-data preservation remains in
`service-worker-update-browser-tests.mjs`. Run the full gate and complementary
suites for these tooling/UI changes; use actual reports for current counts.

Ranking/manual marking #638/#647: `ranking-tests.mjs`, `ranking-client-tests.mjs`,
`manual-marking-tests.mjs`, `ranking-browser-tests.mjs`, disposable SQL
`fixtures/ranking.sql` and PostgreSQL `ranking-concurrency.py`. Full gate includes
the new Node/browser suites; SQL concurrency runs in canonical-ledger CI.
Free-first #995: `quest-review-tests.mjs` proves the 30 s ranking wake reads the
board only when a capture settled or the podium is not ready; reconnects still re-read it.

Support: `support-tests.mjs` covers full catalogue copies, source preservation,
metadata headroom, oversized optional checkpoints, compact-versus-jsonb/exponent
limits, manual preview confirmation and incident/reconnect isolation (#776).
`support-browser.mjs` exercises preview/send and the existing private dossier
reader by reference. `fixtures/support-reference.sql` verifies the exact retained
case, live admin capability, mismatched owner, hash, revocation, expiry and audit.
`fixtures/support.sql` checks the actual
existing validator inside the disposable SQL workflow, never on production.

`cloud-pending-victory-tests.mjs`: actual UI retry declarations + bounded
scheduler + durable outboxes, with synthetic command confirmation. Covers both
victory domains, transient retry, Auth/review holds, unsafe contexts, session
switch during inspection, concurrent wakes and fixed diagnostic projection.
Included in quality gate; physical/live-account recovery is separate acceptance.

Erasure UI: `self-erasure-controls-tests.mjs` executes the production controls
with synthetic boundaries, proving strict acknowledgement, current ownership,
session isolation and signout success before local cleanup. It does not certify
or deploy the privileged backend in #611.

CDP shutdown: `browser-navigation-tests.mjs` executes the actual core-suite
teardowns and checks that `cdp-client.mjs::closeBrowser` preserves business and
non-shutdown failures while tolerating only the known missing close ACK.

Privacy consolidation #316: `privacy-current-schema.sql` checks real current
SQL dependencies and support expiry/export/rollback; `privacy-optional-support.sql`
checks absent/partial support; `privacy-support-concurrency.py` retains original
erasure races and adds real support lock ordering. See `docs/TESTING.md`.

Technical retention: `scripts/fixtures/technical-retention*.sql` and
`scripts/technical-retention-concurrency.py` in disposable PostgreSQL 17 CI.
Bounded log consultation #1158: `log-query-guard-tests.mjs` (Node, fictitious requests, no Supabase access) covers every refusal of `scripts/log-query-guard.mjs` (missing bound, source or service, window over 2 h, `select *`, detail before aggregate, repeat, daily budget) and the slicing of motivated exceptions.

Free-first #995 (canonical-ledger CI): `play-ack-cron-guard.sql` (due/not-due
acknowledgement work, idempotent command rewrite), `cron-run-details-retention.sql`
(7 days, latest run per job and running rows kept, bounded batches) and
`analytics-duplicate-indexes.sql` (only exact twins dropped, rows untouched).
Backup #999: `lumen-backup-script.yml` runs `scripts/lumen-backup.sh` on
`fixtures/backup-source.sql` in disposable PostgreSQL 17 (export, restore counts,
analytics rows excluded, RLS kept, cross-schema `lumen_ops` trigger and `lumen_private` data restored, missing table fails, no personal data in logs).
The weekly production run is `lumen-backup.yml`; see [BACKUP_RESTORE_999](../BACKUP_RESTORE_999.md).
See `docs/TESTING.md` for preview, dates, held/open data, rollback, role denial,
concurrent reenabling and DDL checks; no production purge is tested.

Private rights export: `scripts/fixtures/account-rights*.sql` after both privacy
migrations, in `canonical-ledger.yml` PostgreSQL 17. Covers bounds, stable
read-only requirement, role denial, guest/account scope, Auth/other-app/push
secret exclusion and access after erasure. Local PGlite is separate evidence.
Celestial UX (#575/#519): `celestial-ux-tests.mjs` verifies priority, catalogue
growth/order, badge ratios, historical evidence, deterministic dust, immutability
and the actual pulse consumer. `victory-mastered-gold-cases.mjs` (run by
`victory-layout-browser-tests.mjs`) covers the gold drawing on the victory screen.
`celestial-ux-browser.mjs`, imported by the sky
navigation runner, exercises real wins, skip/focus, all five requested formats,
15 comparative mastery captures, replay-only badge crossing, reduced motion and
decorative-failure fallback. The late-game runner retains global completion and
historical-award assertions in the new single scene. Physical acceptance remains.

Temporary support #574: `support-tests.mjs` joins the Node gate;
`fixtures/support.sql` and `support-concurrency.py` join disposable PostgreSQL CI.
`support-browser.mjs` extends the independent incident/cockpit browser at four
mobile/landscape sizes, with consent/send/revoke and detached-action checks.
See [limits and remaining live/physical acceptance](../SUPPORT_574.md).

Cockpit furthest point: disposable `fixtures/cockpit-furthest-quest.sql` covers
an older higher catalogue ordinal followed by a lower replay, reporting-window
independence, unchanged chronology, traffic filters and capability guards.
Canonical-ledger CI runs the forward migration; `cockpit-browser.mjs` checks
the explicit directory label and unknown state in the native UI.

Mon ciel welcome (#1241): `v2-sky-guide-tests.mjs` covers eligibility (new guest, « Passer »,
started, initiated, existing progress, account before hydration, replay), the follow-up on 2,
the single control, the row → column → corners → territory order for every Guardian (drag kept
inside the second Guardian's row) and « cercle » wording FR/EN/ES. `v2-sky-guide-browser-tests.mjs`
runs the shipped V2: FR/EN/ES welcome with the real 1 visible without scrolling at 390×844,
reload, « Passer », voluntary replay from Aide, initiated player, 320×568 and 200 % zoom
reachability, the real quest 1 (clock not started by the help, lesson order) and the return
after victory with 2 pointed out and no stacked hint. #1241 recette: `skyGuideModel` welcome on the next quest (`playNext`, quest behind the account wall included), `seen` shown once, known players skipped, no welcome past the first constellation; `campaign-resume-browser-tests.mjs` now measures the quest path once its rows are refitted after a resize; the browser suite plays a five-quest guest (welcome on 6, reload, « Passer », badges hint only after leaving Mon ciel and coming back) and a player who already knew Mon ciel (no welcome). Recette du 11/12/2026 (relecture) : Chapter I finished and four quests of « Les Abysses » played, the replay is asked from another chapter, from another constellation of the same adventure with the filter on, and from the first adventure of the sky; each time Mon ciel shows Chapter II, « Les Abysses », its first constellation and the real 5 highlighted, visible and focused, with no board, no attempt and unchanged progress.

« Compléter mon ciel » (#1303): `sky-navigation-tests.mjs` (target: first solved quest lacking a
badge, catalogue order, locked adventures skipped, none when nothing is missing),
`chapter-ending-tests.mjs` (label FR/EN/ES for chapters I, III+, the last one and a replay; former
labels untouched without it), `chapters-tests.mjs` (button order, single run, replay, Escape) and
`expansion-sky-browser-tests.mjs` (real page: three choices at 390×844 and 320×568, keyboard,
filter on and explained, real button highlighted and focused, no board, filter off again, replay,
no missing badge, chapter X).

Fluid onboarding (#569/#576): onboarding-fluid-tests.mjs executes direct ordinary
victory navigation, the real quest-6 lesson and account-scoped local preferences.
learning-browser-tests.mjs covers manual quest 1 (first Guardian at once, no mastery line in the tutorial, four badges explained once with the first victory, #1317), free 2–5, voluntary sky, reload,
the actual sixth-quest checkbox and immediate re-enable at 320/360/390 and desktop.
Existing policy/account/cloud suites preserve six-quest signup, rewards and holds.

Restored grid/label: `player-favorable-browser.mjs` checks actual quest identity,
grid and label before any map click and after reload, plus same-owner Auth
refresh preservation. `guest-account-hydration-tests.mjs` guards existing-account
handoff versus guest seeding; `campaign-resume-tests.mjs` covers both quest
formats and unavailable/social/session guards. Synthetic browser data and RPCs;
real-device acceptance remains separate.

Owned historical frontier: `player-favorable-browser.mjs` restores a dormant
inserted catch-up board with acquired access farther into a later Adventure.
Assert origin-frontier identity, grid/label, exact archive and unchanged cloud.
`campaign-resume-tests.mjs` guards active/replay/nonempty preservation and a
failed optional archive without a global readiness hold.

Guest start-only hydration: guest-account helper/hook tests run the real first
gesture producer, reject earned/unknown performance evidence, and verify attempt
backup failure conservation. The account browser suite starts a signed-out guest
by native input before Auth and restores from the same persisted mock cloud.
`campaign-resume-tests.mjs` guards parity of the shared start-only classifier.

Virgin-browser restore: `guest-account-tests.mjs` checks default-reserve/origin
coverage versus genuine guest facts; `guest-account-hydration-tests.mjs` executes
the production hook, verifies originals and unchanged cloud, then owned reload.
`player-favorable-browser.mjs` clears all synthetic local storage, including owner,
and tests a three-shard starter against the same persisted mock cloud. These are
automated fixtures, not proof of recovery on a real second device.

Historical recreated-capture recovery: `canonical-durable-outbox-tests.mjs`
covers paused duplicates, immutable facts, receipt/projection proof, archival and
session/storage refusals, including an older slower copy while retaining older
better/changed claims. `legacy-command-client-tests.mjs` exercises the real
UI reconnect helper and the #1010 cold start of an acknowledged run
(`legacy-ack-memo-tests.mjs` covers the memo); `cloud-unsynced-recovery-tests.mjs` verifies local archive
export alongside both IndexedDB stores. These fixtures do not prove phone recovery.

Player ergonomics (#791/#552/#566): `ux-lot-tests.mjs` (catalogue successor,
live guards, unchanged rewards, replay ready/running states) and
`ux-lot-browser-tests.mjs` (hint and 8×8 guided geometry, stable layout, board,
timer and controls anchored through 60 swipes on the 8×8 finale (#821), dismissal
and restored touch commands, guest account explanation and
retry, historical/inserted/constellation navigation by keyboard/mouse/touch).
Both are mandatory quality-gate suites; browser evidence is emulation with
synthetic saves, separate from physical mobile and live Auth/cloud acceptance.

First welcome/story (#532): `first-welcome-tests.mjs` checks local presentation
eligibility, refused storage, exact narrative timing, hidden-time exclusion and
cancellation. `first-welcome-browser-tests.mjs` exercises fresh/direct/full/skip/
reload/Aide flows against the real board, profile and attempt, responsive geometry,
motion preference, readable transcript and warm offline use. Both join the full
gate. Chromium emulation is not physical Android, screen-reader or account QA.
The same suites exercise music lifecycle/refusal with fake nodes and native Web
Audio, including a 30-second offline render, mute and pause/exit cleanup.

Private QA/cohort controls: `recette-schema-tests.mjs`,
`historical-rollout-tests.mjs`, disposable `scripts/fixtures/sync-cohort-control.sql`
and optional `supabase/recette/smoke.sql`. The latter executes actual SQL under
the private runner with synthetic claims and rolls back writes; it does not test
real Auth, HTTP or phones. Physical/retirement gates remain separate; see
[the recipe runbook](../CLOUD_RECOVERY_391.md#private-schema-recipe-and-activation-control-24-october-2026).

Historical provenance/rollout: historical-rollout-tests.mjs (mandatory Node),
historical-claim-browser.mjs (account browser suite; native storage/mock RPC),
fixtures/historical-claim-rollout.sql and guest-claim-concurrency.py (isolated
PostgreSQL CI). Preserve guest-account-hydration-tests.mjs and the prior cloud,
Wallet, quota, badge and recovery suites. Real Android/live-project evidence is
separate and required by persistence-release-check.mjs before rollout/retirement.

Persistence lot 3: gameplay-sync.js derives ephemeral domain readiness from a
current verified account/client/generation completion list. catalogue-access.js
and both UI access adapters isolate acquired replay from Wallet-only holds;
spending and pending-reward proofs remain guarded. Confirmed command results use
transactional-command-cache.js installAndRead before UI application; historical
startup readers remain compatible. Required coverage: gameplay-domain-tests.mjs,
Legacy UI tests and domain-replay-browser.mjs in the account browser suite.
See the cloud contract and PROGRESSION.md for proof and rollback boundaries.


Persistence lot 2: UI command imports → coordinated-command-adapters.js →
persistence-coordinator.js → existing Canonical/Legacy/Wallet proof adapters.
transactional-command-cache.js uses indexed-outbox-store.js version 1 to pair
immutable intentions with pending metadata and mirror owner-bound verified
profiles. Legacy UI cache reads remain active. Tests: persistence-coordinator-tests.mjs
and transactional-command-cache-browser.mjs (account-session browser suite).
Shadow instances inspect only; same-origin Web Locks serialize updated tabs.
See the cloud contract for fallback, authority and rollback limits.


Persistence foundations (lot 1): local.js returns verified durable results and
quarantines malformed bytes before replacement; game-screen.js reports refusals
and scopes hydration to account/client/generation, including rejected awaits.
profile-size.js owns the UTF-8/JSONB size boundary. Required checks:
local-persistence-contract-tests.mjs and cloud-hydration-generation-tests.mjs.
No reward authority, command identity or outbox format changes.

Reviewed device recovery: `approved-device-recovery-tests.mjs` covers explicit
wallet choice, exact owner/digests, expiry, lost acquisitions, changed cloud,
changed local bytes, account/session switch and failed archival. The existing
`quota-recovery-browser.mjs` also executes native storage/Web Crypto/backup
installation with simulated RPC. Physical-device confirmation remains separate.

Quest convergence (#522): `victory-next-quest-cases.mjs` (#1316, run by `victory-pending-browser-tests.mjs`: immediate result and « Quête suivante », one grid on a double tap, nothing late on the next grid, true end of a constellation), `quest-policy-tests`, `quest-victory-parity-tests`, `quest-parity-matrix-tests` (historical/stable/inserted quest matrix: rewards, badges, access, whole-catalogue navigation, chronometer threshold, 15-minute qualification window, resume, profile comparison and frozen save formats; docs/validation/2026-11-20-quest-parity-residual-522.md and 2026-12-01-quest-parity-522.md),
`quest-command-tests` cover visible rules,
same-run rewards, receipt/current-profile/account guards and stable analytics.
`quest-policy-browser` joins the standard browser runner; learning/account/
canonical-replay/campaign-resume runners cover actual handoff and persistence.
`quest-command-fixtures`, `quest-first-badges.sql`, receipt/social/analytics SQL fixtures and
`quest-command-concurrency.py` extend the disposable PostgreSQL ledger workflow.
See `docs/TESTING.md` for commands and distinction from production/device proof.

Incident version comparison (#534): `incident-investigation-tests.mjs` checks
numeric version ordering, unknown labels, separate aggregate/episode counts and
unchanged inputs. Its dedicated native browser suite checks combined filters,
stale draft revocation, renewed review and existing capability/privacy guards.

Quota continuation (#536/#537): `storage-maintenance-tests.mjs` owns the
installation-quota archival retry; `cloud-wallet-quota-recovery-tests.mjs` owns
receipt-covered wallet backup fallback and interrupted/failed storage. Native
quota, exact originals and idempotent retry run in `quota-recovery-browser.mjs`
through the existing account suite. Device/account confirmation remains separate.

Missed taps (#548): `guided-undo-browser.mjs` reproduces immediate input after
touch correction (RED/GREEN); `touch-input-browser.mjs` covers whole-board
consecutive center/border taps with small movement and stable board geometry
when the countdown appears/disappears at five viewport widths. Both run in the general
isolated browser. Affected physical Android/PWA confirmation remains pending.

Touch hold: `long-press-guardian-tests.mjs` covers timers, cancellation, input
guards, direct/short transitions and retargeted release. The native
`long-press-guardian-browser.mjs` extends the general browser suite. All learning,
incremental paint, Undo, gesture, hint/catalogue and cloud regressions remain.

Incident investigation: `incident-investigation-tests.mjs` checks correlation,
partial state, privacy, grouped signals and actual loader account/capability
races. `incident-investigation-browser-tests.mjs` runs its shared review helper
in a dedicated browser at 390/1440,
checks native review/filter/revocation UI without creating issues or live RPC.

Report review uses real pointer clicks on visible controls in the independent
`scripts/fixtures/incident-investigation.html` document, avoiding the preceding
cloud-recovery scenario's expected reloads. Hidden/review/revoke/privacy and
capability assertions remain mandatory. It is the tenth quality browser suite,
using CDP 9235 and `ci-incident-investigation.json`; previous nine suites remain.

Optional diagnostics (#534): `diagnostic-reporter-tests.mjs` covers privacy,
transport/account races and actual Undo markers under historical fault injection,
plus #1010: save failures keep network / session / server-refusal kinds and a settled
save wakes the replay of a pending victory.
PostgreSQL fixture/concurrency checks privileges, quotas, identity, consent and
retention. The account browser adds offline reload/reconnect and withdrawal
with native storage and synthetic Auth/RPC. See OBSERVABILITY_534 for limits.

Storage inventory/retention: `storage-maintenance-tests.mjs` owns privacy,
read-only measurement, archival/retention and failure/race coverage. The account
browser suite adds mobile touch and desktop/native IndexedDB checks, and the
quota fixture verifies space release without replacing the active profile.

Achievement backup quota (#536): `cloud-achievements-quota-recovery-tests.mjs`
covers alternate verified storage, interrupted sessions/local copies and closed
failure paths. `quota-recovery-browser.mjs` in the account suite fills native
localStorage on a blank disposable fixture and reads back the original from
native IndexedDB. This is storage validation, not a real-player repair.

Completed replay holds (#537): `campaign-presentation-tests.mjs` runs actual
detail/history renderers; `catalogue-access-tests.mjs` checks every published
completed ID. Account browser suite includes `completed-quest-hold-browser.mjs`
for native mobile touch and delayed/verified hydration with synthetic Auth/RPC.

Baseline: `bef5f32`. All paths are repository-relative. This phase indexes existing checks without changing tests or GitHub Actions. `docs/TESTING.md` retains execution contracts and detailed scenarios. Presence of a suite does not mean it ran or proves live production behavior.

## Select a check

Cockpit highest quest: `scripts/fixtures/cockpit-players-max-quest.sql` (`ledger-sql`, database `cockpit_1209_test`) checks the highest quest across an account and its merged guest, a temporary account, a player who never played and a window without play; `cockpit-central-tests.mjs` checks the column and the sheet.

Cockpit last attempt (#1494): `scripts/fixtures/cockpit-players-last-attempt-1494.sql` (`ledger-sql`, database `cockpit_1209_test`) checks a challenge after a quest, a quest after a challenge, challenges only, a merged guest, a player who never played and the reading window; `cockpit-central-tests.mjs` checks the sheet.

Play-screen source (#1442): suites read `src/ui/game-screen.js` through `gameScreenSource()` (`scripts/game-screen-source.mjs`); `game-screen-source-tests.mjs` (node gate) refuses a direct read.

Browser harness (#1483): `scripts/cdp-client-tests.mjs` covers the single announced retry of an evaluation after a navigation, and that page errors, timeouts and assertions are never retried.

Evidence files (#1434): `scripts/evidence-path-tests.mjs` (node gate) checks that screenshots and gate reports go to `LUMEN_VALIDATION_DIR` or a private temp directory, and that no script writes a screenshot straight into `docs/validation`.

Analytics retention (#1436): `scripts/fixtures/analytics-rollup-1436.sql` (`ledger-sql`) seeds old and recent events, checks that nothing is purged before the first summary, that every summarised optional event older than 90 days goes, gameplay evidence included (owner decision of 2026-12-23), while audience events stay, and that the legacy cockpit (new/returning players, daily curve) and `lumen_admin_accounts` answer the same before and after the purge.

Agent tools (#1444): `scripts/agent-tools-tests.mjs` (node gate) covers the context sheet (`agent-context.mjs`: references, map ranking FR→EN, bounded output, no-match case, file fallback), the anonymised diagnosis (`agent-diag.mjs`, fixtures `scripts/fixtures/agent-diag/` for #1344, #1410 and an incomplete trace with injected secrets), the test summary (`agent-test.mjs`, fixtures `scripts/fixtures/agent-test/`: grouped repeats, plain assertion, custom gate, unknown failure, timeout, raw exit code), the relay note (`agent-relay.mjs`: stale SHA and failed tests never reported valid), the routing grid (`agent-route.mjs`) and the AGENTS.md split (every former rule kept, `scripts/fixtures/agents-md-before-1450.md`, links resolve).

Lumen-only erasure: `scripts/fixtures/account-erasure-bootstrap.sql`,
`scripts/fixtures/account-erasure.sql`, `scripts/account-erasure-concurrency.py`
and the real private migration run after wallet regressions in
`canonical-ledger.yml` on disposable PostgreSQL 17. See `docs/TESTING.md` for
scope/denial/race assertions; this does not certify production/native deletion.

Compact tutorial coach: `learning-coach-placement-tests.mjs` reproduces the
short-screen header overlap using the real placement function; existing
`ux-cleanup-tests.mjs` checks browser help click, modal focus and preservation.

Play/privacy preparation: `privacy-readiness-tests.mjs` plus `analytics-tests.mjs`;
account-session browser runner invokes `privacy-browser.mjs` for mobile/desktop
request preparation without live mail/Auth. `play-readiness.mjs --enforce`
deliberately blocks missing real evidence; it is not a passing CI certification.
See `docs/PLAY_STORE_READINESS.md` and the account-deletion runbook.
The same browser runner reads the two published HTML legal pages at mobile/desktop
sizes (dated version, no candidate banner), without scripts/Auth, preserving saves
and retaining access to requests. `sales-terms-tests.mjs` checks the three pages
are dated, name Stripe and carry no candidate wording.

Browser libraries: `browser-dependency-tests.mjs` checks exact local assets,
hashes/licenses and absence of CDN script tags. `privacy-browser.mjs` loads the
real local exports and renders a fixture QR without Auth; worker cache tests
cover both bundles offline. Family-account design is not implementation evidence.
Hydration #536: `cloud-achievements-session-recovery-tests.mjs` covers the exact
reported event ordering with synthetic discordant profiles and durable adapters;
`cloud-hydration-mirror-session-tests.mjs` covers the demonstrated late-mirror
account/client race. Both are mandatory in quality and cloud-reconciliation CI.
Physical Android and the affected player's unknown state are separate limits.

Session achievement recovery: `cloud-achievements-session-recovery-tests.mjs`
executes coverage, partial installation and the production hydration hook with
Auth event permutations, durable archive and simulated wallet fallback/restart.
`cloud-diagnostics-tests.mjs` verifies bounded server signals despite local
diagnostic failure. Device/real IndexedDB proof is separate; see #530 report.

Private physical-device preview: see
[`ISOLATED_VALIDATION_PREVIEW.md`](../ISOLATED_VALIDATION_PREVIEW.md) for the
existing Site identity, controls, offline/reconnect recipes, isolation check,
source archive and limitations. Its backend is simulated; PostgreSQL concurrency
and live account recovery require separate evidence. Historical local drivers
in the archive are reference text, not additional CI suites.

P0 integration (#248/#391/#398/#518): `cloud-wallet-command-tests.mjs` covers
lost replies, real durable outbox restart, cursor recovery and late-token account
changes; `cloud-wallet-reconciliation-tests.mjs` rejects unexplained balances.
Daily session, pending navigation, sync presentation, victory notification and
outbox health suites are required Node checks. `wallet-flow-browser.mjs` extends
the account runner with native button clicks, real browser storage and simulated
RPC; it does not prove real Android behavior. SQL fixtures run in PostgreSQL CI;
`wallet-command-concurrency.py` races duplicate and distinct competing spends.
The PWA runner checks offline public navigation with retained local/IndexedDB data.

Quest definitions / board feedback: `quest-definition-tests.mjs`,
`board-feedback-tests.mjs`, `group-hint-tests.mjs` are mandatory Node gates.
`quest-view-tests.mjs` guards stable-identity telemetry, both saved formats and
the live map refresh's stable card identity after insertion/reordering.
`board-feedback-browser.mjs` extends the existing browser runner with actual
placement, group hints and border-preservation checks. See TESTING for limits.

Issues #511/#513/#514: `social-challenge-ui-tests.mjs` executes the victory decision
matrix; `victory-challenge-browser.mjs` is imported by canonical replay tests.
`sky-issue-513-514-browser.mjs` extends the existing sky browser runner with rail
geometry/focus/touch and empty/partial/complete astronomical drawing checks.
See TESTING for synthetic transport and affected-device limits.

Constellation facts (#856): `constellation-facts-tests.mjs` checks the IAU/ID
mapping, distinct entries, bilingual fields, surfaces, and ranks. The sky browser
suite checks both entry points, focus/keyboard, layout, and a second fact offline.
The first-welcome browser suite opens an English fact after a live language switch.
The landing suites check FR/EN discovery links, localized previews,
campaign attribution from both routes, the generated guide, SEO, search without accent
sensitivity, and responsive display. Browser validation can emit review
captures into the CI report artifact.

Astronomy source fidelity: `astronomical-fidelity-tests.mjs` (mandatory Node)
and CLI `audit-astronomical-figures.mjs`. Real overview/detail SVG fidelity and
clipping: `astronomical-rendering-browser.mjs`, invoked by the existing sky
navigation suite, all catalogue entries on three viewport sizes. Source fixtures
and their provenance are documented in `docs/ASTRONOMY_DATA_ATTRIBUTION.md`.

Card text/reward counters: `sky-navigation-browser-tests.mjs` measures text
ranges and exact counter totals in overview/detail/victory. Decorative geometry
and every increment/replay: `quest-secondary-stars-tests.mjs` (required Node gate).
Canonical Bouvier finale: `finale-responsive-browser.mjs`, imported by the
existing browser runner, seven viewports plus supported CDP safe-area overrides.
Guest account dismissal: account-session runner, repeated signup/login and
automatic post-victory offer; synthetic Auth only. See `docs/TESTING.md` for limits.

Readable existing Auth session with failed write probe: account-session browser
runner, mobile/desktop reload with synthetic session in localStorage and SDK
probe behavior simulated. Explicit logout/password recovery/account switching
remain covered. Real SDK 2.118.0 was additionally checked locally with blocked
provider requests; that check is distinct from the required fixture transport.

Spanish catalogue (#945) uses `i18n-es-tests.mjs` (parity, placeholders, plurals, punctuation, leftovers, glossary); Spanish activation uses `es-journeys-browser-tests.mjs` (FR-vs-ES journey comparison, no French left, switching, `es-MX` auto-detection).
The delivered catalogue audit (#1524) uses `catalogue-audit-1524-tests.mjs`; the full run is `catalogue-audit-1524.mjs`, by hand.
German, Italian and Brazilian Portuguese (#1530, #1571) use `i18n-prepared-tests.mjs` (catalogues, fallback, loading on demand, English towards the server) and `prepared-languages-browser-tests.mjs` (choice, loading, 320/360 px); `i18n-prepared.mjs` reports what is missing or outdated.
Header and Mon espace (#959, #1177) use `my-space-browser-tests.mjs` (four header actions, direct support and focus return, five initially folded exclusive sections, accessible tips, keyboard and focus, FR/EN); tips live in `src/ui/toggletip.js`.
Beta reports (#960) use `beta-feedback-tests.mjs`, `beta-feedback-browser-tests.mjs`, `feedback-journal-tests.mjs` (journal allowlist, automatic report triggers, consent and 6 h cooldown, #1010) and `fixtures/beta-feedback-960.sql` + `fixtures/feedback-journal-960.sql` (canonical-ledger CI); the client lives in `src/ui/beta-feedback.js`, the server in `20261122240000_beta_feedback_v2_960.sql`.
Locale foundation (#754) uses `locale-tests.mjs` for browser preference resolution,
storage isolation, catalogue parity and formatting. The welcome browser suite
mounts an English fixture. `onboarding-locale-tests.mjs` covers the first two quests’
translated coach steps against the existing learning logic. The coach-placement browser
suite exercises the public entry point in French and English, including installed first-open, tutorial layout, the live rules selector and restoration of the explicit choice after reload. The Node locale test verifies the rules and board keys against their render sites. The service worker suite covers the catalogue imports. The results coverage adds English leaderboard and record tests in the quest-review and ranking suites. The Node gate runs `i18n-audit.mjs` for FR/EN parity, source review and new unkeyed copy in the scanned files.

PWA update freshness: `service-worker-cache-tests.mjs` exercises actual worker
handlers; `service-worker-update-browser-tests.mjs` reproduces warm v9-to-v10
upgrade, stale HTTP module imports, a subsequent release with unchanged worker,
offline fallback and retained local/IndexedDB player data. Synthetic app, real
browser/service-worker/cache; no cloud writes or real-account recovery claim.

Historical command cutover and isolated recovery: `legacy-command-client-tests.mjs`
(actual scheduler/authority refusal/guards), `account-session-browser-tests.mjs`
(simulated mobile/desktop lost response and Auth resume), catalogue seed
check `legacy-command-fixtures.mjs --check`, generated SQL parity cases,
`fixtures/legacy-command-receipts.sql` and `legacy-command-concurrency.py`.
The SQL workflow uses disposable PostgreSQL; client simulations do not prove
transaction/privilege/concurrency behavior or live deployment. Details remain in
[the cloud matrix](../TESTING.md#cloud-persistence-regression-matrix).

From repository root, run a Node suite with `node scripts/<filename>.mjs` using the exact filenames below. Node 22+ is required; no npm install. Imports of JSON use import attributes. Each table row names executable files, not new proposed checks.

The table prioritizes the requested domains. For the complete current filename inventory without reading test bodies, use `rg --files scripts supabase/tests -g '*test*.mjs' -g '*equivalence.mjs' -g '*audit*.mjs' -g '*.sql' -g '*tests.py'`. Node membership is shared in `scripts/quality-gate-suites.mjs`; `scripts/quality-gate.mjs` orchestrates Node/browser checks. Not every standalone test is orchestrated there. CI scheduling, timing reports and comparison methodology: [CI efficiency](../CI_EFFICIENCY.md).

Phase 2: `npm run test:affected` / `node scripts/test-affected.mjs` selects the critical tier for known boundary edits and widens to the full client battery for uncertain impact. `--list` previews; `npm run test:full` runs the broad battery. [Commands, audit, regression proof and limits](../TESTING.md#local-affected-tests-phase-2). The gate now includes `unlocked-adventure-progress.test.mjs` and `test-affected-tests.mjs`; cloud restart and badge reload cases extend their existing suites. The phase 1 Adventure fixture failure below is corrected with separate locked/started coverage, preserving product rules.

| Domain / covered modules | Existing scripts under `scripts/` | Nature / scope |
|---|---|---|
| Historical / stable quest parity in the browser (#522) | `quest-parity-browser-tests.mjs` | Same journey for both origins (resume after reload, confirmed victory screen, next quest), synthetic account and RPCs; evidence in `docs/validation/2026-12-02-quest-parity-browser-522.md` |
| Campaign resume beyond numeric catalogue | `campaign-resume-tests.mjs`, `campaign-resume-browser-tests.mjs` | Authenticated mobile Grand Chien → Dauphin, canonical startup/reload/attempt identity and account-switch backup, using synthetic data and RPCs |
| Campaign cards / finale / prior badges | `campaign-presentation-tests.mjs`, `catalogue-access-tests.mjs`; browser `campaign-resume-browser-tests.mjs`, `canonical-replay-browser-tests.mjs`, `late-game-browser-tests.mjs` | Canonical counts/full illumination, historical Antlia access versus new-player order, actual finale and nonempty completion, previously earned Rapidité; no reward or player-data migration |
| Catalogue compatibility / acquired access | `catalogue-access-tests.mjs`, `catalogue-compatibility-tests.mjs`; `fixtures/catalogue-origin.sql` | Failing A/B reproduction, additive waves, local sequences, stable identities, all current new-player frontiers/reloads, UI start guard and immutable cloud cohort. SQL runs in disposable PostgreSQL only; real affected-device validation remains required |
| Divergence / profile reconciliation (`src/persistence/cloud-profile.js`) | `cloud-profile-transitions-tests.mjs`, `cloud-reconciliation-matrix-tests.mjs`, `cloud-bidirectional-reconcile-tests.mjs`, `cloud-safe-reconciliation-tests.mjs`, `performance-qualification-merge-tests.mjs`, `performance-conflict-details-tests.mjs`, `cloud-balance-reconciliation-tests.mjs`, `profile-digest-read-tests.mjs` (#1000 digest-confirmed read-back) | Simulated storage/RPC, conflict, CAS and read-back assertions; qualification regression does not grant rewards |
| Hydration / guest recovery (`src/ui/game-screen.js`, persistence modules) | `first-login-cloud-restore-tests.mjs`, `cloud-hydration-stage-tests.mjs`, `partial-hydration-status-tests.mjs`, `cloud-achievements-local-recovery-tests.mjs`, `cloud-unsynced-recovery-tests.mjs`, `cloud-local-quota-tests.mjs`, `guest-transfer-tests.mjs` | Mix of executable helpers, VM-extracted UI functions and source contracts; not a real cache-loss/device test |
| Canonical ledger / badges (`src/persistence/canonical-progress.js`, outbox, UI) | `canonical-ledger-client-tests.mjs`, `canonical-ledger-contract-tests.mjs`, `canonical-ambiguous-ack-tests.mjs`, `canonical-outbox-tests.mjs`, `canonical-outbox-multi-device-tests.mjs` | Requested badges versus solved-only reply; ambiguous acknowledgement, account isolation and durable retry. Client RPC simulations are separate from real SQL fixtures |
| Server command identities | `canonical-command-client-tests.mjs`; `fixtures/canonical-command-receipts.sql`, `canonical-command-concurrency.py` in the SQL workflow; `account-session-browser-tests.mjs` | Exact receipt + current profile, lost reply, capability compatibility, session guards, atomic rollback and real concurrent SQL calls. Browser RPCs remain simulated; no production migration proof |
| Durable retry policy (`canonical-recovery-errors.js`, durable outbox, UI) | `canonical-retry-state-tests.mjs`, `canonical-durable-outbox-tests.mjs`, `canonical-outbox-recovery-tests.mjs`, `cloud-retry-scheduler-tests.mjs`; `canonical-replay-browser-tests.mjs`, `account-session-browser-tests.mjs` | Persistent auth/review holds, verified session resume, transient backoff, V1/V2 evidence retention and independent quests; real browser IndexedDB restart with simulated RPC, not a production-account test |
| Resume / cloud health (UI orchestration) | `cloud-online-retry-tests.mjs`, `cloud-resume-retry-tests.mjs`, `cloud-mirror-retry-proof-tests.mjs`, `cloud-diagnostics-tests.mjs`, `cloud-regression-matrix-tests.mjs`, `cloud-contract-check.mjs` | Reconnect/resume hooks, legacy mirror and independent diagnostic channels. Some assertions inspect/extract source; not blanket E2E |
| Performance / attempts (`src/campaign/performance.js`, progression, attempt engine) | `performance-badge-tests.mjs`, `performance-time-merge-tests.mjs`, `hint-assistance-badge-regression-tests.mjs`, `attempt-engine-tests.mjs` | Eligibility, same-run mastery, timing, assistance/error/reset evidence |
| Adventure access / navigation (content, canonical/playable navigation, sky) | `content-architecture-tests.mjs`, `unlocked-adventure-progress.test.mjs`, `playable-navigation.test.mjs`, `canonical-constellation-catchup-tests.mjs`, `sky-navigation-tests.mjs`, `locked-quest-icon-tests.mjs` | Pack access, preserved started access, accessible totals, catch-up, locks. Icon test inspects source/CSS; it is not visual browser proof |
| Auth / sessions (`src/persistence/cloud.js`, UI) | `account-email-login-tests.mjs`, `account-session-modes-tests.mjs`, `cloud-client-session-tests.mjs`, `cloud-session-guard-tests.mjs`, `oauth-return.test.mjs`, `persistence-tests.mjs` | Google/password/guest/recovery contracts, startup/event ordering and session guards; isolated simulations/source assertions |
| Auth mail (`src/auth/`, dedicated mail functions) | `auth-mail-otp-tests.mjs`, `auth-email-brand-routing-tests.mjs`, `auth-email-delivery-plan-tests.mjs`, `auth-email-hook-integration-tests.mjs`, `auth-email-ledger-contract-tests.mjs` | Historical filename `auth-mail-otp-tests.mjs` now includes rejection of retired OTP/magic-link login; recovery/confirmation and routing remain relevant |
| Daily challenge (#882, header chip and public discovery #1003) | `daily-challenge-tests.mjs`, `daily-view-tests.mjs`, `daily-week-tests.mjs`, `daily-challenge-browser.mjs` (via canonical replay browser suite), `daily-schedule.mjs --check`, SQL `fixtures/daily-challenge-882.sql`, `daily-concurrency.py`, `fixtures/daily-rollback-882.sql` (canonical-ledger CI) | Paris day/DST, foreground rollover, pinned grid, one official attempt, both rankings from one row, frozen weekly ranks, English/French presentation and share, erasure |
| Daily challenge decors (#1353) | daily-skins-tests.mjs (calendar and priority, official day, catalogue, 4.5:1 contrast on the banner, separation from campaign/push/link, helpers on a fake page, style rules), daily-skins-browser-tests.mjs (official journey day by day through `officialDailyJourney` of daily-challenge-browser.mjs, Studio calendar, guest result card) | Same pinned grid, same boxes, same cells and same attempt with and without a decor at 320 × 568, 360 × 640 and 390 × 844; other time zones; Advent unchanged; reduced motion; three languages. No real device. |
| Native seasonal events and organic acquisition (#1056/#1057/#1064) | seasonal-events-tests.mjs, organic-acquisition-tests.mjs, mini-browser.mjs (landing suite), verifySeasonalDaily and verifySeasonalVictory in canonical replay browser, daily-pages.mjs --check, marketing/social-posts.mjs --check | Paris date boundaries/DST, FR/EN/ES, guests/accounts, no extra scroll or attempt, same official initial grid, safe preview, honest expired/future links, 102-column derived CSV, disabled Meta |
| Guest acquisition and post-victory claim (#1057) | verifyGuestAcquisition in canonical replay browser, fixtures/daily-guest-acquisition.sql in canonical ledger CI, auth-mail-otp-tests.mjs | First gesture, valid board proof and penalties, one guest receipt, idempotent claim, refusal to replace a real attempt, confirmed signup on another browser and account isolation |
| Guest progress handed to the account an email signup prepares (#876) | guest-signup-seed-tests.mjs, auth-mail-otp-tests.mjs, guest-account-hydration-tests.mjs, fixtures/guest-signup-handoff-876.sql in canonical ledger CI | What a signup carries (virgin browser, account cache, wallet cache, 2 MiB), binding by the mail function only to an unconfirmed account, first profile made once from it in another browser or on a shared device, own browser unchanged, existing profile kept, anonymous session refused, expiry after 30 days; `fixtures/guest-handoff-privacy-876.sql`: the handoff table is in the erasure policy (counted by `review_erasure`, guard installed) and no Lumen table is left outside it. |
| Guests in the campaign rankings and the carrying over of their performances (#1294, lot 1, switch `guest_rankings` closed) | fixtures/guest-rankings-1294.sql in canonical ledger CI | Closed switch: an anonymous Auth session chooses no nickname, plays no official daily challenge, joins and reads no ranking; accounts unchanged. Reserved pseudonym shape refused to accounts (any case). Open switch: server-given pseudonym at the first ranked run, stable and never given twice; guest in the quest ranking with its real place and no identifier; daily and week boards still refused; withdrawal erases its scores and stands until it rejoins under the same pseudonym. Tickets: guest session only, stored as SHA-256, at most five, expire after 30 days. Merge: account session only, better score per quest kept (the account's record never replaced by a worse one), quest only the guest played carried, no double entry, account listed under its own nickname, pseudonym released, replay idempotent, another account refused (`claimed`), withdrawn account receives nothing. Rights: three entry points for signed-in sessions only, tables closed, both tables in the erasure policy. A guest's win committed with its official timing: its profile keeps the penalised time and the ranking publishes the same one. |
| Merged guest result shown at the nickname (#1361) | fixtures/guest-merge-nickname-1361.sql in canonical ledger CI (then the #1294 merge and ranking fixtures again) | Merge before the nickname: scores carried, nothing shown yet; choosing the nickname lists the account in the quest board with its own place, without a new ranked game and with no identifier; a rename keeps one row; a withdrawn account stays out; an existing membership row is kept; an account with no merged result joins nothing. |
| Guest retention purge (#1294, lot 3) | fixtures/guest-purge-1294.sql in canonical ledger CI | Closed switch erases nothing. Open switch: a guest inactive for 90 days and a guest claimed over 30 days ago are erased with their Lumen data; a guest who played recently, a recent claim and an old account stay; an anonymous identity with nothing in Lumen (another application of the project) is never erased and does not take a place in the batch; a second pass finds nothing; the batch is bounded; no role can call the purge. |
| Guest ticket carried by an email signup (#1294, lot 3) | fixtures/guest-signup-merge-1294.sql in canonical ledger CI (then the lot 1 fixture again), auth-mail-otp-tests.mjs, guest-signup-seed-tests.mjs, guest-ranking-tests.mjs | Bind: service role only, unconfirmed account, live well-formed ticket, stored as SHA-256, newest kept, forgotten after 30 days. Claim at the first profile: both performances carried, no double entry, used once, a second call and an unrelated account find nothing, a guest session refused; the guest browser's later claim replays and another account gets `claimed`; claim in the guest browser first, then the signup claim replays. Mail function: signup only, malformed tickets ignored, ticket never in the email. Client: ticket sent with a signup only, none without a guest. Table closed and in the erasure policy. |
| Guest merged elsewhere after the first check (#1371) | scripts/guest-ranking-tests.mjs (signup mark, re-check at a ranked start at most once a minute, kept across renewal and reload, failed check never blocks, result-side question asked once, withdrawal by choice kept), scripts/quest-review-tests.mjs (merged line in FR/EN/ES, no « Participation désactivée », no question for a participating player), scripts/guest-ranking-browser.mjs (Q6 invitation, email signup carrying the ticket, merge elsewhere, quest 7 under a new guest and ranked, merge during quest 8 explained) | Full gate |
| Guest victory recovery and Q6 invitations without receipts (#1386) | scripts/guest-ranking-browser.mjs (offline Q6, reload, lost receipt, same operation, one finish), scripts/guest-ranking-tests.mjs (backoff, review, retention beyond 20 attempts), scripts/ranking-client-tests.mjs (pending gate and six orphan probes), scripts/signup-funnel-1360-tests.mjs (zero wins and older RPC), scripts/fixtures/voluntary-signup-1365.sql (one-hour grace, internal tester exclusion and late receipt) | Full gate and canonical ledger |
| Victory ranking entries on a 360 px phone (#1531 trophy, #1569 guest full quest ranking) | `victory-ranking-access-browser.mjs` (driven by `victory-layout-browser-tests.mjs`), `group-ranking-tests.mjs` (quest kind) | Browser (simulated Supabase, guest's real victory at 360×740, 640, 720, 800, places 1 and 5): the trophy and its 44 px target are what a finger meets, clear of the actions; a touch opens the Adventure ranking above the summary; the rank tile opens « Classement de la quête » above the summary (podium, places 4–13, next page 14–18, one companion and its note, the guest's row once), read through the guest session only, then back to the summary with focus on the tile and no score written. Node: the quest kind reads the paged general list of that grid and its companions, no friends tab, nothing without a session |
| Guests in the rankings, client session (#1294, lot 2) | scripts/guest-ranking-tests.mjs, guest-ranking-browser.mjs (quality gate) | Browser (simulated Supabase, 390 px): closed switch keeps the win local with no second client; open switch makes a separate session (`lumenGuestAuthV1`, sign-in URL ignored), an empty shadow profile, the server receipt before the ranking run (same start, same operation), nothing through the account client. Closed switch: no anonymous sign-in, nothing stored. Open switch: one anonymous session for concurrent callers, empty shadow profile (never the local progress), merge ticket kept then renewed after 7 days, stored session restored without a new sign-in, non-anonymous session under the guest key ignored, failed anonymous sign-in leaves the game untouched. Wins queued until the server receipt: kept after a transport failure, dropped after a refusal or 20 tries. Merge: ticket presented by the account once; settled answers forget the guest (session, ticket, queue, its ranking captures only); lost or refused replies keep it. Official time (19/12): the receipt carries the timing, the device keeps the same official time and the reopened quest shows it, whether the session opens before or after the win; closed switch invents none. |
| Abandon and qualification window (#908; Quitter label and Annuler · Effacer · Vérifier · Indice row #1008) | `abandon-attempt-908-tests.mjs`, `abandon-attempt-browser-tests.mjs`, `landscape-layout-browser-tests.mjs`, `attempt-engine-tests.mjs` | Full gate; #998: a qualifying start stamps only an existing performance record (never a new `{questIndex}` entry the legacy guard refuses) |
| In-game confirmations (#921) | `lumen-dialog-tests.mjs`, `lumen-dialog-browser-tests.mjs`, `quest-review-tests.mjs`, `abandon-attempt-browser-tests.mjs` | Full gate |
| Mastery celebration (#886) | `mastery-prelude-tests.mjs`, `adventure-mastery-browser-tests.mjs`, `admin-preview-browser-tests.mjs`, `celestial-ux-tests.mjs` | Full gate |
| Menu pause (#925) | `menu-pause-tests.mjs`, `menu-pause-browser-tests.mjs`, `abandon-attempt-browser-tests.mjs`, `attempt-engine-tests.mjs` | Full gate |
| Health cockpit and daily digest (#949) | `cockpit-central-browser-tests.mjs`, `incident-investigation-tests.mjs`, `lumen_activity_mail_tests.py`, `fixtures/health-cockpit.sql`, `fixtures/silent-device-incidents-1516.sql` (#1516) | Filtered view, local time cutoff, worker resilience and deduplicated send |
| Player report alert (#1383) | `.github/workflows/admin-activity-mail.yml`, `fixtures/feedback-admin-mail-1383*.sql`, `lumen_activity_mail_tests.py` | One queued alert per new report, category/time/reference only, no backfill, dedup, report kept if the queue fails, opt-out |
| Mail receipt rehearsal (#946) | `.github/workflows/lumen-mail-receipt.yml`, `scripts/lumen_activity_mail_receipt.py` | Disposable PostgreSQL and replay, plus manual o2switch transport and mailbox verification |
| Analytics release comparison (#708 D) | `analytics-versions-tests.mjs`, `fixtures/admin-version-health-708.sql` (ledger CI), `cockpit-central-browser-tests.mjs` | Full gate |
| Analytics acquisition & engagement (#708 C) | `analytics-engagement-tests.mjs`, `fixtures/admin-engagement-708.sql` (ledger CI), `cockpit-central-browser-tests.mjs` | Full gate |
| Analytics activity, Premium limits and conversion (#1044; in-game section removed by #1566, RPC kept) | `commerce-journal-tests.mjs`, `fixtures/admin-activity-1044.sql` (ledger CI), `sky-navigation-browser-tests.mjs` (visits) | Full gate |
| Screens opened (#1078) | `screen-journal-tests.mjs`, `analytics-screens-tests.mjs`, `fixtures/screen-views-1078.sql` (ledger CI), `v2-sky-browser-tests.mjs` (real navigation counted once per arrival), `cockpit-central-browser-tests.mjs` (Navigation V2) | Full gate |
| Audience measurement exempt from consent (#1251) | `audience-1251-tests.mjs`, `fixtures/audience-measurement-1251.sql` (ledger CI), `v2-sky-browser-tests.mjs` (opposition in Mon espace), `privacy-readiness-tests.mjs` (legal pages) | Full gate |
| Voluntary account, no wall after quest 6 (#1365) and Défis guest screen (#1355) | `account-invite-1365-tests.mjs`, `fixtures/voluntary-signup-1365.sql` (ledger CI), `catalogue-access-tests.mjs` / `quest-policy-tests.mjs` / `quest-parity-matrix-tests.mjs` (no `auth-required`, order and packs kept, an account still waits for its cloud profile), `cloud-profile-tests.mjs` (dismissal resumes the game, keeps provenance), `guest-ranking-browser.mjs` (invitation after the quest 6 win, provenance, quest 7 won and ranked in the guest session, 72 h pacing, Mon ciel line, nickname line, Défis screen and return after sign-in), `account-session-browser-tests.mjs` (Continuer / Escape / J’ai déjà un compte lead on, a guest win beyond discovery is kept), `ux-lot-browser-tests.mjs`, `v2-sky-guide-browser-tests.mjs` | Full gate |
| Guest journeys, cause of a stop, quest funnel and returns (#1504) | `guest-journey-1504-tests.mjs` (memory only per gesture, one call, offline, opt-out, cockpit model and labels), `fixtures/guest-journeys-1504.sql` (ledger CI), `guest-ranking-browser.mjs` (Q6, « Continuer à jouer », Q7, interruption, confirmed abandon), `cockpit-central-browser-tests.mjs` (list and timeline) | Full gate |
| First arrival, smart link, Google Play badge, acquisition cockpit (#1507) | `acquisition-1507-tests.mjs` (sources, routing, in-app browsers, badge, one call, cockpit model), `smart-link-browser-tests.mjs` (8 pages, 4 widths, Chrome and Facebook), `fixtures/acquisition-1507.sql` (ledger CI), `cockpit-central-browser-tests.mjs` (filters), `lumen_social_post_tests.py` (clicks), `InstallOriginTest.java` | Install reference and installed application: a real Android device |
| Emergency pauses per module (#1458) | `module-pauses-tests.mjs` (client, kept calls, unreadable state, panel), `release-journey-tests.mjs` (a quest with every module paused), `cockpit-operations-browser-tests.mjs`, `fixtures/module-pauses-1458.sql` (rights, trace, senders, web payments) | Full gate, ledger-sql |
| Navigation (#1598) | `sky-rankings-tests.mjs` and `my-sky-places-1617.sql` (grouped places: rare reads, accounts, same numbers as each ranking, ledger-sql), `navigation-browser-tests.mjs` (every account, guest, last line above the bar on every screen (#1610), tabs, « Mon ciel » rankings, week banner before and after the challenge, past months of the XP, duels, friends, one tap to the grid, states, 320 to 1440 px, six languages) |
| Right click clears a mark (#1608) | `right-click-erase-browser-tests.mjs` (real mouse, one undo step, other cells, native menu elsewhere, touch hold) |
| « Voyageur céleste » (#1585 to #1590) | `voyager-career-1598.sql` (credits, duplicates, ties, pages, month, merge, QA, switch, ledger-sql), `voyager-career-months-1598.sql` (Paris month bounds, pages, months out of range, four-argument client, rights, ledger-sql), `voyager-avatars-1588.sql` (order, automatic equipment once, player choice kept, locked item refused, ledger-sql), `career-month-closure-1612.sql` (finished month unchanged, withdrawal, erasure, missed night, ledger-sql), `voyager-default-title-1585.sql` (level then family, a choice kept, avatar saved without choosing, rights, ledger-sql), `voyager-invites-1590.sql` (no code, arrival or credit outside « all », ledger-sql), `voyager-tests.mjs` (same catalogue in SQL and JS, thresholds, client memory, account change, closing, invitation, cockpit form), `voyager-browser-tests.mjs` (closed account untouched, four screen sizes, six languages, avatar, avatar dressed by itself said once, congratulations on a calm screen only, ranking unchanged, new grade, offline), `cockpit-operations-browser-tests.mjs`, `fixtures/celestial-voyager-1585.sql` (ledger-sql) |
| Health of the last version, version alert (#1459, #1460) | `fixtures/release-health-1459.sql` (absent data, low volume, blocked players, silence, recovery, one notice), `cockpit-operations-tests.mjs`, `lumen_activity_mail_tests.py` | `health-cockpit.yml`, full gate |
| Backup and verified restore dates in the cockpit (#1459) | `fixtures/backup-checks-1459.sql` in `health-cockpit.yml`, `cockpit-readings-tests.mjs`, `cockpit-operations-tests.mjs` |
| No automated browser reaches the real service (#1503) | `browser-isolation-1503-tests.mjs`, `guest-ranking-browser.mjs` (no guest session when automated), `webkit-smoke-tests.mjs` (no answer from the service) | Full gate, WebKit workflow |
| Guest journey at the quest 6 account wall (#1360) | `signup-funnel-1360-tests.mjs` (closed lists, opt-out, bounded sends, cockpit model and labels), `fixtures/signup-funnel-1360.sql` (ledger CI), `guest-ranking-browser.mjs` (steps through the guest session after a slow restore, opt-out), `cloud-profile-tests.mjs` (dismissal measured) | Full gate |
| Blocks and shop openings per player and per day (#1164; in-game table removed by #1566, RPC kept) | `fixtures/admin-quota-players-1164.sql` (ledger CI) | Full gate |
| Adventure ranking exhaustiveness (#1077) | `fixtures/ranking-participation-1077.sql` (ledger CI) | Full gate |
| Clear-mind hint feedback (#1052) | `clear-mind-hint-browser.mjs` in `browser-tests.mjs` | Full gate |
| Friend duels (#896) | `duel-view-tests.mjs`, `duel-browser.mjs` in the canonical replay suite | Full gate |
| « Mes défis » history (#1570) | `challenge-history-tests.mjs` (30/12 link-duel regression, result-date order, no duplicate, archive rules, older-server fallback), `duel-view-tests.mjs`, `duel-browser.mjs` (sections, archive, reopen, older server) in the canonical replay suite, SQL `fixtures/challenge-history-1570.sql` (canonical-ledger CI) | Full gate |
| Espace social (#898) | `social-hub-tests.mjs` (badge sum, ids kept once, order), `social-notifications-tests.mjs` (derivation, read state, baseline, expiry, offline; #1101 V2 dismissal and active count), `social-hub-browser.mjs` in the canonical replay suite (guest 360×640, signed-in 390/1440, keyboard, focus trap, Escape, counters, rankings split, daily route, captures) | Full gate |
| Podium moves (#1413) | `fixtures/podium-moves-1413.sql` (CI SQL), `social-notifications-tests.mjs` (#1413 block), `v2-notifications-browser-tests.mjs` (`podiumMoves`) | Enter, rise, first, drop, exit on adventure and chapter; player who played included; ties keep the leader; untouched adventure silent; no replay; refusal and guest get nothing; read writes nothing; bounded; erasure; arrows green/red with names, older move « plus à jour », chapter move opens the chapter ranking |
| Réponse à un signalement dans la cloche (#1415) | `fixtures/report-reply-bell-1415.sql` (CI SQL), `social-notifications-tests.mjs` (#1415 block), `assistance-browser.mjs`, `v2-notifications-browser-tests.mjs` (`reportReply`) | Summary names the latest unread answer of this player only, nothing once read, new date on a later answer; one event per date, counted until seen, no network on recompute; bell opens the discussion, no dot, one summary read |
| Notifications déjà lues (#1416) | `social-notifications-tests.mjs` (#1416 block), `v2-notifications-browser-tests.mjs` (`readHistory`) | Newest first, 50 entries, 30 days, one copy per id, hidden while active again, never on the bell; folded « Déjà lues (n) », reopens the destination, survives reload; sign-out forgets that account only |
| Daily push consent (#1032) | `scripts/fixtures/daily-push-1032.sql` in canonical ledger SQL | Hosted grants, disabled flag, session ownership, strict consent, separate devices, revocation, erasure guard and redacted export |
| Daily push dispatch (#1034) | `scripts/fixtures/daily-push-dispatch-1034.sql` in canonical ledger SQL | Clock and DST, account completion, two availability flags, revocation after reserve, single authorization, ambiguous send, safe subscription cleanup, role grants |
| Weekly points and recaps (#1015) | `daily-recaps-tests.mjs`, `daily-recaps-browser.mjs` through the daily browser journey, `fixtures/daily-weekly-recaps-1015.sql` in ledger SQL | Frozen points and friends, ties, current privacy, account-scoped watermarks, idle display, FR/EN/ES, focus and erasure |
| Reminder moments (#1520) | `reminder-invite-tests.mjs`, `v2-morning-recap-browser-tests.mjs` | Who is asked, once, never after a refusal by choice; one read a day; order after recap and closure; real taps at 360 × 640 and 390 × 844 |
| V2 morning recap | `daily-morning-tests.mjs`, `v2-morning-recap-browser-tests.mjs` | Once per account, device and Paris day; no read when today is started locally; today's run read first; empty day; reminder band lent and returned, « Plus tard » for today only; FR/EN/ES; one screen at 360 × 640 and 390 × 844 |
| Daily grid opened by the first touch | `fixtures/daily-begin-fast.sql` (CI SQL), `daily-challenge-browser.mjs` (`first-touch`) | An enrolled player rewrites nothing when starting (no ranking recomputation); first enrolment, opt-out and new nickname kept; touch acknowledged at once, one begin whatever the taps, one retry with the same attempt |
| Ranked quest start without a full recomputation | `fixtures/ranking-begin-fast.sql` (CI SQL) | An enrolled player rewrites nothing on start or replay; 15-minute window, first enrolment, opt-out, new nickname and closed guest rankings kept; new time, new badge and quest solved without official time still ranked; rights unchanged |
| Quest run guard reads the player's map once | `fixtures/quest-runs-guard-bounded.sql`, replay of `fixtures/quest-reset.sql` (CI SQL) | Same acceptances, refusals and messages as the former trigger on creation, update and rewrite (changed run or badges, missing or malformed map, reset evidence, missing authority, older grid); at least 1.5 times faster with 1,500 quests |
| Lighter saves and saturated server (#1410) | `profile-patch-save-tests.mjs`, `fixtures/profile-patch-save-1410.sql` (CI SQL), `fixtures/health-cockpit.sql`, `ranking-client-tests.mjs`, `offline-network-browser-tests.mjs` (`busy`, `busy-writes`) | No write when the server confirms the same digest; changed entries only, exact rebuild or nothing, usual guards and refusals; no write behind a refused or failed read; known time zone without the catalogue; verified owner keeps playing when every request is cancelled, growing waits, nothing lost |
| Combined outages on two devices (#1465) | `outage-matrix-tests.mjs` (real commands, durable queues and SQL, seeded faults, witness account), `guest-signup-matrix-tests.mjs` (shared `fixtures/real-sql.mjs`) | `ledger-sql` |
| Calls of the game against the database (#1471) | `rpc-contracts.mjs`, `rpc-contracts-tests.mjs` | `ledger-sql`, Node gate |
| Server budgets (#1472) | `server-budgets.mjs`, `server-budgets.json` | `ledger-sql` |
| Disposable rebuild and upgrade (#1474) | `migration-recipe.py` (by hand); its target guard: `migration-recipe-tests.py` (`ledger-sql`) | — |
| Types of the critical data (#1470) | `types-tests.mjs`, `types/lumen.d.ts` | Node gate |
| Import cycles, forgotten tests, dead exports (#1469, #1475) | `architecture-tests.mjs`, `architecture-baseline.json` | Node gate |
| Unstable CI tests (#1476) | `flaky-tests-tests.mjs`, `flaky-tickets.json` | Node gate |
| Step-by-step activation (#1467) | `fixtures/progressive-activation-1467.sql` | `ledger-sql` |
| Former game versions on today's database (#1466) | `outage-matrix-tests.mjs --client`, `service-worker-update-browser-tests.mjs`, `release-rollback-check.py` | `ledger-sql`, full gate |
| Progress, purchases and rankings audit (#1464) | `progress-consistency-tests.mjs` for `progress-consistency-audit.sql` | `ledger-sql` |
| State of the service and bounded reads (#1461, #1463) | `service-load-tests.mjs` (states, places, priority of saves, separate accounts, simulation), `offline-network-browser-tests.mjs`, `victory-pending-browser-tests.mjs` | Full gate |
| Light quest commands (#1425) | `quest-command-tests.mjs` (#1425 tests), `legacy-command-client-tests.mjs` (#1425 test), `fixtures/light-commit-1425.sql` (CI SQL) | One call and no read when the base is proved and the digest matches; unproved base, wrong digest, error or no base read as before; old server keeps the four-argument command once detected; same receipt as v1, idempotent replay with an empty patch, refusals unchanged, small answer, grants |
| Stable language in the mastery fixture (#1428) | `fixtures/mastery-states.mjs` (`lumenFixtureSeed`), `v2-sky-browser-tests.mjs` (#1329 block) | A fixture with other parameters always starts from a clean tab, so each language pass shows its own legend; reloads of one fixture keep their state |
| Lighter validation server work (#1425 lot 2) | `fixtures/commit-server-time-1425.sql` then `commit-guards-bounded.sql`, `quest-runs-guard-bounded.sql`, `official-time.sql`, `first-quest-badges.sql`, `quest-first-badges.sql`, `ranking-reset-proven-974.sql`, `sky-upgrade-offers.sql` replayed on the new functions (CI SQL) | Same solved prefix and stars before it with gaps, maps kept or created, same reward projection, no loop left; the replayed fixtures give the same answers |
| Chapter ranking on demand (#1417) | `chapter-ranking-tests.mjs`, `fixtures/chapter-ranking-1417.sql` (CI SQL), `v2-sky-browser-tests.mjs` (#1315 block) | Sum of the chapter's adventure totals, shared ties, pages, no rank without points, unknown chapter refused, nothing written; every published adventure in its catalogue chapter; one read for a started chapter only, link outside the line, opens the chapter board, focus back on close |
| Lighter quest validation guards | `fixtures/commit-guards-bounded.sql` (CI SQL) | `protect_legacy_authority` and `protect_canonical_snapshot` give the same acceptances, refusals, messages and historical authority as their former versions on creation, update and rewrite (revision, rewards, attempt counters, XP, malformed data, canonical removals and badges); historical ranking recomputed only for a resolution or badge change |
| Acquisition reconciliation bounded by the local copy (#1344) | `fixtures/reconcile-acquisitions-reference-1344.sql`, `fixtures/reconcile-acquisitions-bounded-1344.sql`, replay of `fixtures/quest-reset.sql` (CI SQL) | Same answers, errors, snapshot, authorities, archives and ranking rows as the former function on 72 seeded recoveries; stale, foreign and corrupt calls; under 4 s and four times faster with 9,880 rules and a 750 kB copy; rights unchanged |
| Daily pop-ups on a page kept alive (#1323) | `daily-popups-tests.mjs`, `v2-recap-resume-browser-tests.mjs` | Controlled clock and visibility: night and several days in the background, midnight in Paris in front (DST, other time zone), burst of events, paused or running quest, window closed, failed or offline resume, today started here or elsewhere, Monday order, bounded reads |
| Social challenges (social/canonical challenge modules, UI, attempts) | `social-challenge-tests.mjs`, `social-challenge-ui-tests.mjs`, `issue-222-challenge-tests.mjs`, `challenge-rpc-contract-tests.mjs` (#883 RPC routing vs migrations), `challenge-recipient-browser.mjs` and `friends-browser.mjs` (via canonical replay browser suite), `social-friends-tests.mjs` (#35), SQL `fixtures/friends-direct-challenges-35.sql` and its rollback rehearsal `fixtures/friends-rollback-35.sql`, SQL `fixtures/challenge-rpc-matrix.sql` and `fixtures/challenge-qualifying-889.sql` (#889 qualifying-run writer, #888 resume facts; canonical-ledger CI) | First-play eligibility, quest identity, terminal comparison and campaign isolation |
| Challenge board pinning (#887) | `challenge-rpc-contract-tests.mjs`, `social-challenge-tests.mjs`, `duel-view-tests.mjs`, `fixtures/challenge-grid-revision-887.sql` (canonical-ledger CI), `canonical-replay-browser-tests.mjs` | Full gate |
| Current nicknames in challenges (#927) | `challenge-rpc-contract-tests.mjs`, `fixtures/current-nicknames-927.sql` (canonical-ledger CI) | Full gate |
| Private circles (#929, switched off by #928) | `circles-tests.mjs`, `circles-browser-tests.mjs` (shipped state first, dormant screens under the preview mark), `fixtures/private-circles-off-928.sql` then `fixtures/private-circles-929.sql` with the switch on (canonical-ledger CI), `social-hub-browser.mjs` | Full gate |
| Progression/daily (campaign modules, daily hydration) | `campaign-tests.mjs`, `late-game-tests.mjs`, `generated-progression.test.mjs`, `generated-rewards.test.mjs`, `daily-engagement-tests.mjs`, `daily-hydration-tests.mjs` | Legacy compatibility, catalogue boundaries, generated rewards and daily projection |
| Grids / astronomy | `audit-catalogue.mjs`, `difficulty-audit.mjs`, `grid-similarity-tests.mjs`, `chapter-ii-pilot-tests.mjs`, `validate-playable-astronomy-tests.mjs`, `astronomical-projection-tests.mjs`, `astronomical-catalogue-tests.mjs`, `content-architecture-tests.mjs` | Strict grid validity/uniqueness/proof replay; reference geometry/content contracts. See `docs/GRID_CATALOG.md` for full audits |

## Browser / aggregate commands

Phase 2 follow-up: `admin-catalogue.test.mjs`, `generated-adventure-map.test.mjs`, `staged-adventure.test.mjs` and `extended-boundary.test.mjs` now run inside the gate. Their obsolete catalogue/access expectations are corrected with retained identity, locked-access and historical-save assertions; [causes and red/green evidence](../TESTING.md#follow-up-four-obsolete-standalone-suites-corrected).

- `node scripts/quality-gate.mjs`: composes current Node and browser suites (Node list in `quality-gate-suites.mjs`, browser list in `quality-gate-browser-suites.mjs`). Starts its own server/browser and writes reports under `docs/validation/` (CI uses `LUMEN_VALIDATION_DIR` outside the checkout). `--node-only` and `--browser-shard=1/3`, `2/3`, `3/3` are the parallel CI partitions; the final `quality` job requires all applicable results. `quality-gate-shards-tests.mjs` guards inventory preservation, exact-once partitioning and failure/cancellation handling. Needs Chrome/Chromium/Edge; set `LUMEN_CHROME_BIN` if needed. Some differential suites need Git and their historical baseline. Read counts from the current report, not old snapshots.
- Browser runners: `scripts/account-session-browser-tests.mjs`, `scripts/browser-tests.mjs`, `scripts/ux-cleanup-tests.mjs`, `scripts/learning-browser-tests.mjs`, `scripts/late-game-browser-tests.mjs`, `scripts/sky-navigation-browser-tests.mjs`, `scripts/canonical-replay-browser-tests.mjs`. Prefer aggregate orchestration; standalone setup/server/CDP/report arguments are documented in `docs/TESTING.md` and runner headers. Use isolated temporary profiles.
- `await window.runHintTests()` and `await window.lumenDiagnostics.runAllHintTests()` execute `src/testing/hint-tests.js`; these exercise real local state. Never use a player's authenticated profile. `scripts/engine-equivalence.mjs` and `scripts/ui-equivalence.mjs` compare a historical baseline; check setup in `docs/TESTING.md` first.

## SQL and other checks

`scripts/fixtures/canonical-ledger-bootstrap.sql`, `scripts/fixtures/canonical-ledger-replay.sql`, `scripts/fixtures/canonical-snapshot-guard.sql` and `scripts/fixtures/sync-health-incidents.sql` exercise real migration behavior in disposable PostgreSQL. They cover replay/idempotence, snapshot protection and incident signals. Bootstrap deliberately creates `auth`/`lumen` schemas; never run these against a player database. See `docs/TESTING.md` for the existing SQL regression procedure. `supabase/tests/391_profile_preflight.sql` is an additional existing SQL check; inspect its prerequisites before execution. The former `391_isolated_reward_ledger.sql` and its schema `lumen_391_test` were removed by #1443 (superseded by the private `lumen_recette` rehearsal).

Daily release window (#1498): `scripts/o2switch-release-window-tests.py`, `scripts/cockpit-operations-tests.mjs`.

Player journey on the served version (#1457): `scripts/release-journey-tests.mjs` (`release-journey-tests.yml`, in parallel on the pull requests that touch it or the play screen: it does not fit in the ten minutes of the Node job), `release-journey.yml` (after publication).

Rollback compatibility (#1462): `scripts/o2switch-deploy-tests.py` (verdicts, refusal by the publisher, every recent migration classified in `scripts/release-compatibility.json`).
Deployment checks also exist as `scripts/o2switch-deploy-tests.py` and `scripts/o2switch-https-tests.py`. They are indexed only; deployment/Actions optimization belongs to phase 3.

Release verification also covers a historical PR base with an advanced main
parent: identical tested tree and both ancestry relations are mandatory for
squash and regular merges; missing trees, divergent ancestry, wrong head parent
and failed CI remain refusal cases. See [release contract](../RELEASE.md).

HTTPS deployment regressions also cover TigerProtect 429/503 classification,
bounded/private error bodies, validated support IDs and no retry after an
identified hosting refusal. `.github/workflows/diagnose-http.yml` is a manual,
credential-free production probe; it records status codes, not release success.

## Gaps and limits, without corrections

- Simulated RPC/session tests cannot prove live provider configuration, grants/RLS, installed-PWA storage retention or cross-device restoration. Affected-device login/reload and isolated live-account recovery remain separate manual checks described in `docs/TESTING.md`.
- Source/VM contract assertions can miss browser wiring/timing problems; a suite name alone does not establish E2E coverage. Canonical replay and account-session browser runners reduce this gap but do not prove real network/device behavior.
- `sw.js` has network-only navigation; a warm open board/offline pending victory is distinct from cold offline launch. No complete cold-offline support is claimed.
- Legacy balance reconciliation is an approximation, not a reconstructed spend/refund ledger; see `docs/architecture/dependency-map.md`. Do not declare all cloud contract scenarios implemented from passing client simulations.
- This is an index, not line/branch coverage measurement. Existing historical reports are evidence of their recorded revision only. Phase 1 checks and exact results are reported in the PR; full gameplay/browser/SQL suites are not required by a documentation-only change and are not implicitly claimed.

## Phase 1 checks (2026-10-18)

- Passed: `performance-qualification-merge-tests.mjs`, `canonical-ledger-client-tests.mjs`, `performance-badge-tests.mjs` (14 cases), `sky-navigation-tests.mjs`, `content-architecture-tests.mjs`, `cloud-contract-check.mjs` (commands prefixed with `node scripts/`). The content/policy checks pass with mandatory root contract phrases retained; no test changes were needed.
- Existing failure: `node scripts/unlocked-adventure-progress.test.mjs` fails at line 15, expected `{completed:1,total:2}`, actual `{completed:3,total:4}`. Reproduced independently on untouched `bef5f32`. Its fixture contains a solved quest in the nominally locked extra pack; current `hasPackAccess` recognizes that as started access. This is a fixture/expectation mismatch with the implemented access rule, not evidence that current players should lose access. Left unchanged for a separate phase.
- All documented concrete paths/links and the three symptom routes were checked; moved contracts were compared with the original, allowing only introduction and relative-link edits. `git diff --check` passes. Full quality gate, browser, SQL and live-device checks were not run in this documentation phase.

Guest registration, guided undo and universal badge eligibility: `guest-account-tests.mjs`, `guest-account-hydration-tests.mjs`, `guided-undo-tests.mjs`, `performance-badge-tests.mjs`; real browser interaction and SQL parity supplement these isolated fixtures (#528/#533/#529).
## Player-favorable recovery coverage (#391)

`cloud-player-favorable-tests.mjs` → client backup/CAS/read-back/install boundary;
`cloud-achievements-session-recovery-tests.mjs` → production hydration hook and
pending intent preservation; `fixtures/player-favorable-acquisitions.sql` plus
`acquisition-recovery-concurrency.py` → actual RPC/guards/concurrent spending.
See TESTING.md for native browser and physical-device evidence limits.

## Adventure 5 staging generation (#598)

`node scripts/generate-fifth-adventure.mjs` uses the deterministic existing candidate generator to target 100 puzzles, 50 per size (7 and 8), checking uniqueness, connected regions and proof replay before writing an **unpublished** artifact to `artifacts/adventure-05-candidates.json`. Its input is `content/fifth-adventure-preview.json`. `.github/workflows/adventure-05-staging.yml` is a manually dispatchable or branch-push staging job; its execution and artifact must be verified separately. This is **not** a catalogue integration test or a publication step. Before publishing, run strict catalogue audit, astronomical audit, content/progression and cloud regression tests, full quality gate and mobile acceptance. No execution result is claimed by this map entry.
## Account deletion request journey (#316)

`node --test scripts/account-deletion-request-journey.test.mjs` covers the public `supprimer-compte.html` form and `src/privacy/account-deletion.js`: manual mailto preparation, invalid-address rejection, explicit Lumen-only scope, and honest non-automatic-send messaging. `.github/workflows/account-deletion-request-journey.yml` runs this focused regression on PR changes. This is a simulated form contract, **not** browser/email delivery or a real-account production erasure test. The disposable PostgreSQL deletion test remains in `.github/workflows/privacy-sql-integration.yml` and should not be rerun for documentation-only changes.

### Adventure 5 staging verification — 4 November 2026

Generation was rerun deterministically: the 100 committed candidates are unchanged.
The strict staging validator now checks singleton-free territories and collisions
against all 400 published canonical quests, not only the historical CAT arrays.
Validation, the preview adapter and allowlist preparation passed. All ten IAU
figures resolve to the existing audited Western source. The workflow is artifact
only with contents:read and cannot push regenerated files to the PR branch.

This remains unpublished. Actual promotion requires a new immutable catalogue
revision, published pack/constellation/grid records, reviewed server quest_rules
and catalogue-origin support, full cloud/offline/browser audits and physical
acceptance. The allowlist generator alone does not install that metadata or
authorize a production migration. No player profile or entitlement was changed.

### Records personnels (#600)

`personal-records-tests.mjs` couvre les projections Legacy/Quest, minima et
récupération. `personal-records-browser-tests.mjs` couvre l’interface QA à
320/390/1440 px et le redémarrage. `fixtures/personal-records.sql` vérifie les
commandes réelles en base jetable, après les parités Legacy/Quest complètes.
L’intégration serveur et la recette réelle multi-appareils restent distinctes.

### Aventure 5 — candidat d’intégration après le staging initial

`adventure-05-runtime-tests.mjs` couvre le préfixe immuable, la courbe heuristique,
la progression et les replays. `adventure-05-browser-tests.mjs` vérifie les vraies
cartes/grilles QA, deux victoires, reload et précache aux trois largeurs.
`fixtures/adventure-05.sql` complète les parités de commandes en PostgreSQL
jetable, après la migration additive. Le candidat corrige l’ordre du même pool
non publié ; les comptes et les 400 anciennes grilles restent intacts.

### Catalogue UAI 88 / 880

`iau-completion-tests.mjs` couvre les comptes révision 3, le préfixe exact de
500 quêtes, A6→A9, les droits, les récompenses idempotentes et la taille JSONB
d’une progression complète. `validate-iau-completion.mjs` recompte les solutions,
rejoue toutes les preuves, contrôle la diversité D4 et la courbe mesurée ;
`--write` renouvelle son rapport déterministe. `iau-completion-browser-tests.mjs`
fait jouer les vraies cartes/grilles à 320/390/1440 px, les passages A6→A9,
la consultation hors ligne et les deux finales. `iau-completion-cloud-browser-tests.mjs`
exerce le chemin authentifié A5→A6 et la confirmation unique d’une victoire hors
ligne après reconnexion ; sa fixture RPC est partagée avec la reprise historique.
`celestial-ux-tests.mjs` exclut les
doubles célébrations, restaurations et lots distants. `fixtures/iau-completion.sql`
teste les 380 contrats, les reçus réessayés et les gains d’un second appareil
en PostgreSQL jetable. La parité existante couvre aussi les 880 quêtes.

Le job `astronomy` exécute `vizier-fetch-tests.py` avant de récupérer les données
fraîches : panne réseau CDS → miroir officiel CfA pour le même catalogue ; réponse
vide/invalide ou deux serveurs injoignables → échec maintenu.


### #629 / #632 / #627

`offline-wallet-ui-tests.mjs` vérifie les pénalités et l’absence de nouvelles réservations, `offline-wallet-tests.mjs` les réservations historiques. `drag-grid-path-tests.mjs` couvre le marquage et l’effacement. `celestial-ux-tests.mjs` couvre maîtrise et priorités. Les suites navigateur restent obligatoires dans `quality-gate.mjs` ; détails et limites dans TESTING.

Highscore follow-up: victory-presentation-tests.mjs, ranking-browser-tests.mjs,
fixtures/highscore-before.sql and fixtures/highscore.sql; full gate and SQL
concurrency required. Animation completion is presentation-only.

Official timing / #652: official-time-tests.mjs, official-time-browser-tests.mjs,
victory-presentation-tests.mjs, quest-command-tests.mjs and fixtures/official-time.sql
cover timing, strict records, restoration, read-back, receipt idempotence and
revision minima. ranking-browser-tests.mjs covers explicit pointer/keyboard entry,
seven viewports and reduced motion. The full gate includes the new suites.

Android closed-test delivery: the Android packaging workflow runs
`android/tools/test-play-closed-release.py` against a fake Play service and
`android/tools/test-aab-signing.sh` against a compiled AAB with a disposable
key. The Android packaging contract also checks that the closed-test build
installs the Android command-line tools before invoking sdkmanager. Real
delivery requires the Play track and credential setup in
[Android signing](../../android/SIGNING.md#générer-et-envoyer-un-aab-en-test-fermé-depuis-github).

Payments / #729 #730 #823: play-purchase-handler-tests.mjs and play-billing-tests.mjs
(Play verification, account binding, refunds, restore without Payment Request, #833 readiness probe, duplicate deliveries, licence-test capability and foreground recovery); stripe-handler-tests.mjs (real Stripe Edge handlers, synthetic Stripe API and
signatures), stripe-checkout-client-tests.mjs (web-only availability, return, no false
success) and fixtures/stripe-checkout.sql (ranks, ledger, cap, test isolation). Shared
ledger rules: fixtures/purchases-mastery.sql and fixtures/play-regional-receipts.sql. See [TESTING](../TESTING.md#stripe-checkout-webpwa-test-mode-730).
Play P1 price states/retry, nine SKUs, partial/error details and actual screen/CTA
wiring are covered by `play-billing-tests.mjs`; `quest-review-browser-tests.mjs`
adds Play mocks on real offer DOM at mobile/desktop sizes. Neither performs a payment.
Background Play messages #885: `play-billing-tests.mjs` covers a stale Play entry without Lumen purchases, current-account entitlement read-back, explicit restore and retry in FR/EN, and the Stripe notice boundary.

Play-held SKUs #864: `play-billing-tests.mjs` replays Lumen account A buying then account B on the same Google Play account (no sheet, explicit owned_elsewhere/account_unverified, no transfer, stale-cache sheet); #878 grouped restore summary (one instruction per state, focus first, length bound) and `play-purchase-handler-tests.mjs` refunded token of another account → `not_paid`. Whole-sky upgrades #865: `fixtures/sky-upgrade-offers.sql` (five commercial states, inactive seed, Stripe tier, Play eligibility, direct grant, refunds), `play-purchase-handler-tests.mjs` (outdated tier neither recorded nor acknowledged) and `adventure-offer-tests.mjs` (single personalised offer, SKU parity Edge/Android).

UX #784/#786: `quest-review-tests.mjs` covers canonical constellation/adventure
boundaries, independently owned entry, immediate locks/no skipping, unfinished
results, edge-safe pointer gestures, keyboard controls and late podium replies.
`adventure-offer-tests.mjs` covers incremental delivered content, existing rights,
future slots/other skies, catalogue growth, unknown rights and localised prices.
`quest-review-browser-tests.mjs` exercises actual touch/keyboard handlers and
unchanged progress/attempt snapshots at 320/360/390/1440px, with real offer DOM
and optional screenshots via LUMEN_UX_CAPTURE_DIR. Synthetic local browser checks
are not physical Android TWA or live payment acceptance.
For #817, the review browser suite also covers a signed-in podium: the response
replaces the touched step during the swipe, then the test exercises both
directions, vertical/edge/button gestures and ordinary taps with native CDP input.

Account continuity (#801, #820, #832): `guest-account-hydration-tests.mjs` covers
the guest acquisition recovery (wallet/daily divergence, concurrent spend, refused
recovery, identity guard). `auth-link-recovery-tests.mjs` covers e-mail link
verdicts, the recovery request contract, password errors and the recovery screen
state machine (`ui/password-recovery.js`).
`pwa-first-open-tests.mjs` covers the installed-app first choice and the iOS guest
warning; `install-request-browser-tests.mjs` and `account-session-browser-tests.mjs`
exercise them in Chrome. Real iPhone storage separation and live e-mail stay manual.

### Mises à jour du wrapper Android (#845)

`android/app/src/test/java/fr/nopuna/lumen/UpdatePolicyTest.java`,
`android/tools/packaging.test.mjs` et la CI Android couvrent le choix du flux,
l’alias du lanceur et le paquet. Suivre la
[recette Play interne et fermée](../../android/TESTING.md#recette-google-play-845)
pour l’éligibilité réelle, les reprises et la conservation des données.

Chantier 3 (#847, #851, #828, #830, #829): `offline-network-browser-tests.mjs`
(offline proof, unreachable backend, identity guard), `hint-catalogue-audit-tests.mjs`
(catalogue explainability), `landscape-layout-browser-tests.mjs` (short landscape),
`webkit-smoke-tests.mjs` (non-blocking WebKit workflow); reset and ranking verdict in
`attempt-engine-tests.mjs`, `official-time-tests.mjs`, `quest-review-tests.mjs`.
Harnesses running game-screen excerpts get new dependencies from
`scripts/fixtures/network-context.mjs`.

Chantier E / transverse UX: see [TESTING](../TESTING.md#chantier-e-and-transverse-ux-959-960-1020-708-848-974-1049) for the SQL fixtures, unit suites (`native-version`, `report-snapshot`, `player-health`, `group-ranking`) and browser suites (`assistance-browser`, `cockpit-browser`, `beta-feedback-browser-tests`, `daily-challenge-browser`).

LUMEN Premium foundation (#1030): `premium-quota-tests.mjs`, `fixtures/premium-foundation-1030.sql` (canonical-ledger CI, then the #929/#865 fixtures) and `adventure-offer-tests.mjs` (SKU parity); full gate. See [TESTING](../TESTING.md#lumen-premium-foundation-1030).

#974 hotfix: `scripts/fixtures/ranking-page-fix-974.sql` (canonical-ledger CI, own psql session) calls an adventure ranking page as the first call of a fresh connection, then checks the last page, ties and that every rank appears once.

## Cockpit Central (#1213)

`cockpit-central-tests.mjs`, `cockpit-central-browser-tests.mjs` and isolated `fixtures/cockpit-central.sql` cover closed periods, KPI thresholds, desktop widths, capability denial, account switching, chronological funnel and idempotent grant/revoke. `fixtures/cockpit-availability-1215.sql` covers the 24 h availability window (#1215). Existing Python monitor and delivery tests cover probe compatibility. #1217: `cockpit-operations-tests.mjs`, `cockpit-operations-browser-tests.mjs` and `fixtures/cockpit-capacity-versions.sql` cover grey states, 70/80 % thresholds, currency and cycle, SHA verification and release proofs; `fixtures/cockpit-capacity-sources-1217.sql` and `actions-usage-reading-tests.mjs` cover the automatic database reading, origin and source, the scope-and-cycle trend rule and job duration versus billed minutes; `o2switch-https-tests.py` keeps the publication SHA check. See [contract](../COCKPIT_CENTRAL_1213.md). #1209: `fixtures/cockpit-players-window.sql` and `fixtures/cockpit-players-360.sql` (ledger CI) plus the two cockpit-central suites cover Joueurs 360°; #1216 adds `fixtures/cockpit-explorer-1216.sql` for the explorer axes and coverage. #1252 adds `fixtures/cockpit-explorer-1252.sql` (ledger CI) for server-side crossings, series, screen (#1078) and reminder (#1036) indicators and server favourites (validation, ceiling, import, isolation, erasure); `cockpit-central-tests.mjs` covers crossing sanitisation and `cockpit-central-browser-tests.mjs` the favourites import, kept filter, series lines/heat map/table and legend-to-filter. #1217, automatic sources: `cockpit-readings-tests.mjs` covers the GitHub OIDC identity check, the receiver and the sender of the daily job-duration reading; `fixtures/cockpit-capacity-sources-2-1217.sql` covers the automatic storage reading and the workflow reading.

Independent blocks (#1257): `v2-sky-browser-tests.mjs` runs as named blocks through
`v2-sky-driver.mjs::blockRunner` — each block opens its own page, every block runs and
all failures are listed in one pass (the suite still exits in failure). The same module
exports `skyDriver` (first constellation, constellation and adventure steps): new Mon ciel
checks drive the screen through it instead of copying selectors.

Mon ciel by chapters (#1315 · #1318 · #1319 · #1329): `v2-sky-tests.mjs` (counters, `sharePercent`,
`progressShares`: the four cases of #1329 on ten quests, an empty scope, exact bar proportions,
`adventureCardPlace`, `questMark`, `mastery-attempt.js` on the real rule), `v2-sky-browser-tests.mjs`
with `v2-sky-chapter-browser.mjs` (landmark, chapter lines, adventure cards, two ranking perimeters,
four states, « À maîtriser »; `verifyChapterProgress`, #1329: « Terminé » and « Maîtrisé » on every
chapter line and adventure card against the model, legend, colours, accessible names, no overlap
at 320, 360, 390, 412 and 1366 px in FR/EN/ES, and the card that follows a new mastered success),
`group-ranking-tests.mjs` (perimeter read), `chapter-ending-tests.mjs`
and `chapters-tests.mjs` (« Maîtriser mon ciel » FR/EN/ES), `victory-layout-browser-tests.mjs` (the
mastery line of the victory screen at three phone sizes and its detail). The driver reaches an adventure through its card
(`skyDriver.openAdventure`, `SKY_NAV`); where the paragraphs below speak of the adventure band or of
its arrows, the same checks now run on the landmark and the cards. Fictitious states and the local
demo: `fixtures/mastery-states.mjs`, `serve-mastery-demo.mjs`. See
[TESTING](../TESTING.md#mon-ciel-by-chapters-mastery-in-the-foreground-and--à-maîtriser--1315--1318--1319).

Padlock of a locked adventure (#1302): `v2-sky-browser-tests.mjs` (block « #1302 ») walks
the adventures at 320×568, 390×844 and 1280×800: no padlock on an open adventure, one in
the band of the locked one (image named « Verrouillée » / « Locked » / « Bloqueada », not
focusable, not a control), name and arrows measured at the same place with and without
it, visible inside the band, clear of the arrows; touching it opens no shop and goes nowhere.

Guest purchase and locked adventures (#1240): `fixtures/visitor-payment-channel-1240.sql`
(canonical-ledger CI) checks that a visitor reads `off`/`live` from the switch alone, that a
signed-in player keeps the #730 channel and that checkout stays closed to anon.
`stripe-checkout-client-tests.mjs` covers `stripeAccountRequired` and the visitor channel
wiring; `adventure-offer-tests.mjs` the « account first » line of the offer and the resume
after verification. `v2-sky-browser-tests.mjs`, `v2-sky-chapter-browser.mjs` and
`sky-navigation-browser-tests.mjs` and `qa-scenarios-browser-tests.mjs` check that a locked adventure shows the same carousel and
constellation sheet as an open one, every quest padlocked with its reason, no fact sheet.

Replay hourglass on its quest (#1284): `abandon-attempt-browser-tests.mjs` (390 px and
1440 px) checks that the hourglass of the running replay window sits on the upper edge of
its own quest circle in Mon ciel V2, clear of the numeral, the four badge dots, the rank,
the time and the neighbouring circles, then that it leaves the open sheet, with its minutes
in the accessible label, when the window ends (no reload, no touch).
#1337: the same suite abandons quests never solved (stable id and legacy index): hourglass
at once, warning from Mon ciel and from the Jouer tab, reload, no badge inside the window,
expiry on return to the foreground, and a run in progress resumed without warning.

Sans erreur by touch (#82, #1338): `no-error-badge-browser-tests.mjs` (412 px) plays each way of
taking a wrong Guardian back (tap, long press, Undo, after a delay, a pause and a reload, full
board, guided control, slipping finger) and of building on it, then reads the persisted badges.

Opening without a way out (#1343): `opening-recovery-browser-tests.mjs` makes the shell fail (module
refused with HTTP 429, error at start, entry module without answer) with a stored session and as a
guest, and checks the failure card painted by `account-switch-boot.js` alone: copy in FR/EN/ES,
technical detail, « Réessayer », « Réparer l’application » (asset caches only, storage read back
unchanged) and no card on a normal start.

Very large profiles (#1279): `packed-storage-tests.mjs` checks lossless packing (random
text, Unicode, frozen dictionary, damaged or ill-formed input refused), the storage
contract (plain below the threshold, packed key above, newest copy after a crash, quota
errors keep the previous value), a finished 9,880-quest profile saved and reloaded through
`createLocalPersistence` with two recovery copies inside a 5.2-million-character storage,
and its support capture in full; `packed-storage-browser.mjs` has the shipped game read a packed profile, win a quest, save it packed again (no plain copy) and reload it. `fixtures/account-export-parts-1279.sql` (canonical-ledger
CI) exports 12,050 rows in two parts from one snapshot, refuses parts past the end and bad
bounds, matches the single export row for row on a small account and stays operator-only.

### Workflow syntax (#1370)

`.github/workflows/workflow-lint.yml` runs `actionlint` v1.7.12 on pull requests
that modify workflow YAML files (`.yml` or `.yaml`). It checks added and modified
workflows in the PR merge result against its base parent and fails on invalid
GitHub Actions syntax; the pinned release archive is attestation-verified.
ShellCheck and Pyflakes are disabled for this syntax-only gate. It needs no
production environment or secrets and never runs the workflows it validates.
The backup-script CI still tests synthetic PostgreSQL restores separately; the
weekly encrypted production backup is only triggered by its schedule or manual dispatch.
