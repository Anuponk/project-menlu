# Feature map

Shipped V2 (#1109, #1115 lots 1 and 4): the V2 interface renders for every player
from the first frame, the Video Studio preview (#1070) included; the
`UX_V2_RELEASED` constant, the V1 branches and the local V1 test harness are gone; the former LUMEN Lab (`ui/ux-lab.js`, #1087)
is removed from the client, while `lumen_ux_v2_access()` stays on the server for
cached clients and the Compétition guard. `account-switch-boot.js` sets
`data-v2-boot` on a plain cold start so the board and map stay unpainted until
`game-screen.js::applyUxVariant` arrives in Mon ciel. `ui/v2-shell.js` (#1081 PR 1) renders the V2
chrome: bottom bar (Jouer, Mon ciel, Défis, Social) and header kept on
every screen, the board included (D44), bell on the social counter, Défi dot on
Défis, sounds and « Partager Lumen » in Mon espace. Tabs reach existing screens by their ids; the board, attempts and
saves are untouched. `game-screen.js::applyUxVariant` arrives once in Mon ciel
after the entry context. In V2, `ui/v2-sky.js` (#1081 PR 2) replaces the Mon ciel
overview pages and its constellation detail with one screen on every device (#1255): a chapter drop-down list (`chapterSelector`, `openChapterMenu`; in the app header through `getHeading().node`, or the first line of Mon ciel under 600 px and under the QA banner, `game-screen.js::skyChapterInHeader`; replay of the finished chapter, Premium strip and mystery chapters in its list), the adventure band (`renderSummary`, `skyPlace`; arrows across chapters, `stepAdventure`), the constellation carousel over the continuous sky (`renderCompact`, `neighbourConstellation`; three slides, five on a wide window) and the quests of the selected constellation (`renderDetail`: official time and four badge dots on the circle, `questDots`; a locked row reveals its V1 lock reason; a row clicks the hidden V1 quest card, so access guards and holds are unchanged). A locked adventure is shown in place under a « Découvrir Premium » strip that opens the shop, with its constellations as tiles (#1240). The learning tour keeps V1.
The carousel crosses adventures and chapters without wrapping at the ends of the sky;
a swipe on the adventure band changes adventure, anywhere else it steps the carousel.
The quests follow a winding path whose rows adapt to the free height
(`questJourneyShapes`, `fitQuestRows`). On a portrait touch screen up to 700 px (#1235)
the adventure band takes its compact look. The
portrait view uses the same quest access, record and badge projections.
Weekly chrono ranking, Premium catch-up and closure pop-up (#1101): `daily-week.js::weekBoardState`, `v2-competition.js`, `daily-recaps.js::createWeekClosure`, server `20261130120000_daily_week_chrono_catchup_1101.sql` (see `docs/DAILY_CHALLENGE.md`).
The V2 Défis tab (`ui/v2-competition.js`, #1101 §11) owns the in-place day/week
selection, launch/result and expanded ranking. First gesture defers the existing
begin request until the board is used; campaign and daily attempts keep separate
storage. The adventure link in Mon ciel opens the existing adventure/quest flow.
`ui/competition-ranking.js` reads bounded real-player pages through
`lumen_competition_ranking` (adventure/quest/daily/final week); no per-player query.
The existing review trophy uses the same paged source through an optional V2
reader in `group-ranking.js`; V1 keeps its original reader.
It reuses the shared podium, separates position from tied rank, and excludes podium
and visible personal duplicates. V1 keeps its existing ranking services.
Virtual companions (#1545): `ui/companions.js` reads `lumen_companions` apart and merges its marks into the
general list of a quest or a day; official ranks, rewards and headcount never see them.
Rules, calibration and stop: `docs/VIRTUAL_COMPANIONS_1545.md`. Fill to ten (#1564): `companion_quest_fill`,
`companion_control.fill_to`, migration `20261230100000_companions_fill_1564.sql`, server only. One order by time (#1580):
`companions.js::comparisonRows` / `comparisonPodium`, shared by `competition-ranking.js` and the victory podium
(`ranking.js`); official place apart, information in the help dialog (`rules.rankings`).
The V2 constellation
detail (#1101) numbers rows 1–10, shows the local official record of the current grid
revision and the caller's place from `lumen_my_quest_places(p_constellation)` (one
bounded read per constellation, 5 min cache, never per row). Its two-column star
journey keeps catalogue/keyboard order. In Mon ciel V2 (#1238), the single
« À compléter » button hides mastered constellations and mastered quests. The quest
list and Next Quest share `celestial-progress.js::questNeedsCompletion`. V2 notifications (`social-notifications.js`, `dismissible`) leave the
active list when opened or swiped, without acting on their object; the bell counts
the active ones and turns neutral at zero; #1416 keeps the ones that left it under a folded
« Déjà lues (n) » (`recordHistory`, `readHistory`; device only, 30 days, 50 entries, forgotten on sign-out). Social groups its entries under headings. Mon espace uses five exclusive sections
in `v2-shell.js`; its support row and the header shortcut open the same feedback form. The V2 game screen (`ui/v2-play.js`,
#1081 PR 3) adds a quest line constellation / quest · Pause, labels the
official clock and Guardians, adds « Règles » beside Contrôle guidé and moves the
mastery line under the commands; every control clicks its V1 counterpart.
Jouer V2 opens the existing normal quest grid directly, with local quest numbering
in the compact header. `ui/v2-play-home.js` remains dormant in the final navigation.
The V2 constellation detail (`ui/v2-sky.js`, #1101 §6) leads with
the enlarged drawing, one pair of arrows (`neighbourConstellation`, crossing into the
neighbouring accessible adventure), « Badges ⓘ » (existing `#badgeRulesModal`) and the
« À compléter » filter. `ui/v2-play.js` now moves the V1 clock (with its speed
countdown), guardian counter, Contrôle guidé and feedback line, by id, into the V2
head, bar, ⋯ menu and a fixed zone under the commands (hint, mastery line, `#msg`),
and puts them back for V1; the board component is untouched. On V2
navigation screens the header icons (bell, Mon espace) stay fixed above them.
`ui/v2-dismiss.js` (#1094) closes listed non full-screen V2 dialogs on a backdrop
tap or Escape through their own close control; confirmations, unsaved input,
results and celebrations are excluded. `ui/v2-swipe.js` (D45) maps a horizontal
swipe to the arrows: adventure (Mon ciel, Classements), constellation (detail);
quest-to-quest swipe in the review already exists (unchanged); never on the board. See [LUMEN V2 QA](../LUMEN_V2_QA.md). `ui/seven-days.js` (#1085) is the personal recap of Mon espace: six counts over the last seven days, read on demand from `lumen_my_seven_days`. `ui/google-direct.js` (#876) is the direct Google sign-in behind a switch that ships off: nonce, on-demand Google script, official button, late-answer guard; the redirect sign-in stays the fallback. `ui/play-invitation.js` and `ui/play-invitation-panel.js` (#1194) invite one administrator-chosen account from the Android Web to the Android application, without blocking the Web. `campaign/chapters.js` (#1175) names the skies of the content model as chapters and decides when a chapter transition is due; `campaign/chapter-ii-staging.js` holds the unpublished Chapter II for previews; `ui/chapter-celebration.js` is the transition dialog (presentation only).

Google Play review #796: `game-screen.js` uses the standard catalogue
decisions in Mon ciel and rechecks `play-review-navigation.js` before direct
selection. The private review events and account-scoped RPC own the right.
The attempt engine restores actual runs and keeps unstarted direct selections
out of storage.

Owned Adventure entry #783: `catalogue-access.js` scopes quest frontiers to the
target pack; `playable-navigation.js` selects unfinished owned content;
`extended-boundary.js` supplies the numeric runtime bound without a contiguous
ownership requirement. `cloud.js::loadEntitlements` owns transient verification
state and response isolation. Mon ciel consumes that state; purchase Explore
focuses the purchased pack's first constellation. Rules: [PROGRESSION](../PROGRESSION.md).

Actionable Analytics #708: the in-game window (`ui/analytics-dashboard.js`,
`ui/analytics-navigation.js`, `ui/analytics-activity.js`, `ui/analytics-quota-players.js`)
was removed by #1566; Cockpit Central (`/admin/`) is the only administration screen.
KPI correction: `lumen_commands.service_activity` reads existing victory receipts
through the same cockpit RPC; `cockpit_events` unifies qualified identities.
No new collector, player-state writer or capability. See PRODUCT_ANALYTICS/TESTING.

Former route `/admin/analytics` (#1566): `admin/.htaccess` still serves the root
shell (the publisher checks it), and `src/main.js` → `ui/legacy-admin-route.js`
replaces it with `/admin/` and the same `section`, before the game starts. Activity
and alert mails keep working through it. The game reads no `lumen_admin_*` report;
its Administration menu keeps the Cockpit Central link, the test profiles and the
previews (`setupAdminPreviews`), shown only with `analytics_cockpit`.

Maintenance #59/#60/#62: `package.json` owns locked development commands;
`scripts/format.mjs` checks reviewed `format-scope.json` with syntax comparison.
`ui/app-updates.js` owns release detection, deferred reload and manual asset refresh,
composed once by `game-screen.js` with the live version getter. Current topology
heads DATA_AND_ARCHITECTURE; October counts remain historical. See TESTING.

Sky return identity: `game-screen.js::openJourneyMap` defaults to the active
quest's stable constellation; explicit numeric teaching destinations remain
supported. `sky-navigation.js::skyQuestTarget` resolves explicit constellation
identity across all accessible skies before numeric fallback. Browsing never
changes campaign state. Regressions: `sky-return-tests.mjs` and
`sky-return-browser-tests.mjs` (header, previous browsing, replay/victory, pages).

Mixed pacing revision 2: immutable `logical-grids-v2.json` → canonical revision
adapter → score-owned `logical-difficulty-bands.js` → existing gameplay/card
readers. Offline policy/search and independent acceptance live in
`mixed-difficulty-policy`, `regenerate-mixed-difficulty` and `mixed-difficulty-tests`.
`quest_rules.grid_revision` guards current commands; historical social boards
retain their own geometry. Scoped player resets preserve earlier archives.
Adventures 1–4 have an exact baseline-definition fingerprint; see GRID_CATALOG.

Explicit reset of replaced quests: `persistence/quest-reset.js` aligns verified
server epochs; `quest-reset-install.js` preserves the original through the
durable recovery store before installing epochs, with async ownership guards.
`durable-canonical-outbox.js::retireQuestResets` archives revoked
intents; hydration reloads before replay. Attempt engine/resume reject obsolete
epochs. Private `reset_replaced_quests` owns reset scope and originals, guarded
quest commands own new records/rewards. See DATA_AND_ARCHITECTURE and TESTING.

Logical grid difficulty #640: `game/logical-difficulty.js` owns solution-blind
human-style propagation and dependency traces. `canonical-quests.js` applies
the scoped versioned replacement manifest; original source grids remain available
to audit tooling. `attempt-engine.js` and `campaign-resume.js` reject obsolete
active boards. Offline search, independent acceptance and distribution:
`scripts/regenerate-logical-grids.mjs`, `logical-difficulty-tests.mjs`,
`logical-grid-tests.mjs`; see [GRID_CATALOG](../GRID_CATALOG.md).

Grid similarity #1175 (offline only): `scripts/grid-similarity.mjs` owns the
canonical signature, the aligned comparison and the near-duplicate thresholds;
`scripts/catalogue-diversity-audit.mjs` produces the all-pairs baseline;
`grid-similarity-tests.mjs`. No runtime module imports them.

Chapter II candidates #1175 (offline only): `scripts/independent-grid-builder.mjs`
builds one deduction-only grid per lineage; `scripts/chapter-ii-pilot.mjs` owns the
difficulty plan, slot filling and report; candidates live in
`scripts/generated/chapter-ii/` and are not catalogue content;
`chapter-ii-pilot-tests.mjs`.

Support size boundary: `support-capture.js` budgets the complete current
projection and optional checkpoints using server `jsonb::text` bytes. No profile,
outbox or archive mutation; unchanged support schema/limits. See SUPPORT_574.

Pending victory foreground retry: `game-screen.js::canRetryPresentedVictory`,
`retryPresentedVictory` and `canonicalRecovery` reuse the bounded scheduler and
owning durable queue while the result sheet is open. No background-play guard
is relaxed. Existing fixed diagnostic vocabulary receives victory failures via
`diagnostic-reporter.js::mapCloudDiagnostic`; see the cloud persistence contract.

Privacy P0: `lumen_privacy.scope_predicate` and `install_guards` extend the
existing #526 operator policy to current metadata and private support ownership.
Audit/conditions: [PRIVACY_P0_CONSOLIDATION](../PRIVACY_P0_CONSOLIDATION.md).

Celestial milestones/mastery (#575/#519): `ui/celestial-progress.js` is the pure
catalogue/badge projection; `celestial-effects.js` draws seeded background dust;
`masteryDrawing` and `gildDrawing` (same modules) turn the drawing of a fully
mastered constellation gold on the victory screen and in the review.
`celestial-celebration.js` presents the existing victory sheet. `game-screen.js`
captures only confirmed win transitions and adapts existing access/navigation;
`sky-navigation.js` reuses the layer behind unchanged astronomical cards. No
profile writer, cockpit, introduction or reward path is added.

Temporary support #574: `persistence/support-capture.js` owns the closed typed
profile/checkpoint projection; `support-session.js` owns separate consent,
volatile retries/expiry/revocation; `ui/support-panel.js` owns account and selected
player disclosures. `game-screen.js` wires live identity and existing incident
signals. Private support RPC/migration reuses capability/cron, never game writers.
Manual preview/confirmation and Analytics reference lookup (#776) reuse that
same session and dossier reader; `mountSupportLookup` resolves the exact private
reference through `lumen_support`, without a preselected player.
See [audit and rollout](../SUPPORT_574.md).

Admin Adventure grants #724: `ui/adventure-access-panel.js` (player detail, mounted by
`game-screen.js::loadAdminTimeline`) calls `lumen_admin_adventure_access`; the server
owns validation, `lumen.entitlements` writes and the private audit. See
[PROGRESSION](../PROGRESSION.md#admin-adventure-grants-724).

Purchases and mastery unlocks #728/#811: `ui/mastery-unlock.js` projects the previous Adventure’s server mastery criteria for the shop, and requests a grant after
hydration or a local Adventure mastery, wired in `game-screen.js::maybeClaimMasteryUnlocks`);
server `record_purchase` (service_role), `sync_purchase_entitlements`,
`claim_mastery_unlock`; store seed from `scripts/adventure-store-seed.mjs`. See
[PROGRESSION](../PROGRESSION.md#purchases-and-mastery-unlocks-728).

Critical monitoring (#947): the independent GitHub runner checks public availability and supplies the incident state machine, which reads #398 observations. The existing analytics sync pane acknowledges incidents through the capability-gated RPC. See [critical alerts](../OBSERVABILITY_946.md#alertes-critiques-947).

Health cockpit and digest (#949): `src/ui/health-cockpit.js` presents the capability-gated service view inside the existing sync pane. The o2switch mail worker uses the service-role RPC to queue the digest for the previous local day. See [cockpit and digest](../OBSERVABILITY_946.md#cockpit-de-santé-et-bilan-quotidien-949). Silent devices (#1516) come from `lumen_ops.silent_accounts()`.

Performance monitoring (#948): `src/analytics/performance-sampler.js` collects bounded optional timing metrics. `lumen_admin_performance_health` presents grouped comparison data, and the existing external monitor queues P1 notifications. See [performance monitoring](../OBSERVABILITY_946.md#détection-des-régressions-948).

Admin activity notifications (#950): the private activity-mail queue reads verified Auth membership and the purchase ledger. The cPanel worker started by `scripts/o2switch-activity-mail.sh` dispatches the shared queue through Brevo. See [supervision](../OBSERVABILITY_946.md). Each new player report (`lumen.feedback`) also queues a `feedback` alert, carrying only its category, time and number, and linking to the cockpit support inbox (#1383).

Payment providers: Google Play #729 `persistence/play-billing.js` → Edge
`lumen-play-purchase` → Google Orders API → `lumen_record_play_purchase`; Stripe web/PWA TEST #730 `persistence/stripe-checkout.js` →
Edges `lumen-stripe-checkout` and `lumen-stripe-webhook` (`functions/_shared/lumen-stripe.ts`)
→ `lumen_stripe_*` → `record_purchase`. Wired in `game-screen.js::purchaseAdventure`,
`restorePlayForCurrentAccount`, `handleStripeReturn`. See [STRIPE_730](../STRIPE_730.md).

Restored board selection: `game-screen.js::resumeHydratedCampaignSelection`
uses `playable-navigation.js::nextCanonicalQuest` after verified installation of
an existing account with a changed owner. Original attempt archival precedes
the handoff; the real grid and label refresh together without a map visit.
Same-owner runs, guest registration and social challenges retain their flows.

The same hook now checks an owned READY/empty/unstarted campaign selection:
archive it before replacing an earlier catch-up board with the origin frontier.
An optional archive refusal preserves board/readiness with a bounded diagnostic.

Virgin-browser account restore: `persistence/guest-account.js` scopes the default
reserve/catalogue exception to unowned profiles without acquired facts. Both
guest checks in the UI hydration hook use it; account authorities stay unchanged.
The shared `cloud-profile.js::isAttemptStartPerformance` also distinguishes
first-gesture timestamps from earned results. Unowned active attempts use the
existing verified archive before account installation.

Cockpit visual status: `ui/cockpit-dates.js::playerSyncStatus` qualifies existing
queue timestamps; `ui/cockpit-sessions.js` renders text/symbol/colour badges and
closed date disclosures and uses the same status for filters. Tests extend the
dates suite and native browser coverage. No new backend or player-state writer.

Registered-player cockpit view: `registeredPlayers` joins existing bounded admin
account data by identity for nickname/email labels; `playerMatchesSearch` owns
case/accent/whitespace-insensitive name/email search. `index.html` owns the eleven
native collapsible section wrappers, preserved through content refresh. Tests
extend the registered-player and loader suites plus actual-HTML native browser
coverage; no new RPC or persistent state.

Registered-player cockpit view: `registeredPlayers` in `ui/cockpit-sessions.js`
filters key/type before rendering and metadata reads; `loadAdminTimeline` refuses
anonymous navigation. Tests: `cockpit-registered-players-tests.mjs`, the recent
player loader fixture and the independent native cockpit browser.

Positive acquisition recovery (#391): `cloud-profile.js`
`reconcilePlayerAcquisitions` is the bounded same-owner hydration fallback in
`ui/game-screen.js`. The additive SQL RPC owns positive merging and private
original archives under the existing snapshot/authority locks. See the owning
cloud contract and `cloud-player-favorable-tests.mjs`, production hydration hook,
SQL fixture and concurrency suite. Wallet/daily receipts remain independent.

Cockpit acceptance (#534 lot 3): `cockpit-acceptance-tests.mjs` guards immediate
administrative scope clearing and stale network failures. The dated acceptance
record distinguishes synthetic/native checks from physical/release evidence.

Cockpit sessions (#534 lot 2): `ui/cockpit-sessions.js` renders directory filters,
independent session disclosures and nested `incident-investigation.js` episodes.
`lumen_admin_player_sessions` selects bounded, closed existing telemetry fields;
tests: `cockpit-sessions-tests.mjs`, `cockpit-browser.mjs` in the independent
incident browser, and disposable `fixtures/cockpit-sessions.sql`.

Cockpit dates (#534 lot 1): `ui/cockpit-dates.js` qualifies analytics activity,
Auth and per-domain durable receipt dates. `lumen_admin_player_observations`
adds a bounded capability-checked read; `cockpit-dates-tests.mjs` and the
disposable `fixtures/cockpit-dates.sql` verify scope, dates and stale timelines.

Historical recreated-capture recovery: `legacy-command.js`
(`assertRecreatedLegacyCapture`, `loadCommittedLegacyAttempt`) supplies the exact
receipt/current projection proof; `durable-canonical-outbox.js`
(`archiveRecreatedCapture`, Legacy namespace) preserves the covered copy and
receipt before cleanup. UI `recoverQueuedLegacyReceipt` connects hydration and
reconnect recovery. An older slower capture can be covered by the better exact
receipt; chronology cannot replace its strict unchanged-facts/projection proof.

First welcome/story (#532): `ui/first-welcome.js` owns the local presentation
marker, deterministic narrative clock and accessible overlay; its CSS is separate.
`ui/intro-music.js` owns the optional original Web Audio score and disposes its
nodes/context on pause or exit; it reads the sound preference without writing it.
`game-screen.js` captures eligibility before startup, supplies the first catalogue
constellation's reference SVG and binds Aide replay to existing pause/focus behavior.
No campaign, reward, Auth or cloud writer is added. See UX_AND_VISUAL_DIRECTION.

Historical/rollout preparation: historical-inventory.js → private dry-run CLI;
guest-claim.js → cloud-profile initialize → expected-account guest claim RPC,
private immutable receipt and current covered projection. The original guest
copy/manifest and unknown fields survive. rollout-gates.js owns evidence checks,
not activation or cleanup. See CLOUD_RECOVERY_391.md for the unfulfilled real
device, rollout and retirement gates; old writers stay enabled until parity.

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

Reviewed device recovery (#536/#537): `persistence/approved-device-recovery.js`
installs a re-read cloud snapshot after an explicit reviewed file matches the
authenticated owner and exact local/cloud SHA-256 digests. `game-screen.js`
exposes the account diagnostic chooser; no file/profile upload or pending purge.

Incident versions (#534): `ui/incident-investigation.js` derives ordered version
observations from the existing bounded cockpit response, combines episode filters
and revokes review/draft actions whenever the view changes. No new persistence.

Installation quota (#536/#537): `cloud-profile.js` retries achievement installation
once after verified bounded archival by `storage-maintenance.js`. Wallet
`recoverWalletCacheDurably` uses the existing original snapshot store and exact
receipt predicate. Neither path fabricates rewards or releases unproven holds.

Countdown touch stability (#548): `ui/styles.css` reserves the hidden countdown's
space. `clock()` owns visibility; cells keep their coordinates across transitions.

Guided correction (#548): `ui/gesture-click-suppression.js` scopes suppression
to the handled pointer's release, shared with Guardian hold. `game-screen.js`
clears it on each new gesture; no global post-correction input cooldown.

Navigation « Jouer, Mon ciel, Compétition, Amis » (#1598): bar in `ui/v2-shell.js`, `ui/duel-center.js` (duels in three parts), `ui/sky-rankings.js` (chapter, adventures and constellations, #1617), the `hub` of
`ui/v2-competition.js`, `dailyBanner` of `ui/v2-sky.js`, friends in `#socialHubMenu`. See [NAVIGATION_1598](../NAVIGATION_1598.md).

Right click (#1608): `game-screen.js::eraseMark`, one mark cleared with a mouse on an interactive board; same undo, save and mistake rule as an erasing swipe.

Touch hold (#531): `ui/long-press-guardian.js` recognises one 500 ms touch and
suppresses its own release click. `game-screen.js` owns live guards and dispatches
the dedicated gesture into the existing cell handler; no alternate game writer.

Incident investigation (#534 phase 2): `ui/incident-investigation.js` owns
bounded episode grouping, observed-state filters, fixed hypotheses and sanitised
report/GitHub drafts. `game-screen.js` feeds only authorised diagnostic data and
adds grouped detail signals to the existing alert list. No new persistence.

Optional incidents (#534): `persistence/diagnostic-reporter.js` owns bounded
transport, fixed codes and safe runtime listeners; `game-screen.js` owns account
choice, cloud/outbox hooks and #533 markers. The diagnostic migration extends
the same #398 cockpit/cron and hardens legacy ingestion. See OBSERVABILITY_534.

Storage diagnostics/retention: `persistence/storage-maintenance.js` owns aggregate
size inventory and verified archival of older recovery copies; `game-screen.js`
wires account diagnostics, explicit maintenance and recovery export. See
DATA_AND_ARCHITECTURE for exclusions and transaction/session guards.

Local quota recovery: `cloud-profile.js` `reconcileCloudAchievementsDurably`
uses the existing verified IndexedDB snapshot fallback before cache installation;
the account recovery export includes that store. See DATA_AND_ARCHITECTURE and
the quota suite/native browser scenario in TESTING. Wallet holds stay separate.

Completed quest holds (#537): `game-screen.js` preserves completed card labels
and displays the replay hold in constellation detail. `catalogue-access.js` and
the canonical adapter still own action authorization; no persistence policy changes.

Verified against `bef5f32` (2026-10-18). Paths are repository-relative. This lookup index complements contracts in `docs/AGENT_CONTRACTS.md`, `docs/PROGRESSION.md` and `docs/DATA_AND_ARCHITECTURE.md`. Recheck symbols after relevant changes; historical counts in validation reports are not current catalogue totals.

## Entry points and shape

Technical retention: prepared private `lumen_privacy.retain_technical_data` and
server date triggers, no scheduled production job. Scope and holds:
`docs/TECHNICAL_RETENTION_RUNBOOK.md`; operational recommendations:
`docs/PRIVACY_LOGS_AND_BACKUPS.md`.

Operator access/portability: private `lumen_privacy.export_account`, prepared
migration `20261022184145_lumen_account_rights_export.sql`; stable read-only
snapshot, bounded scope, manual review before sharing. Procedure:
`docs/ACCOUNT_RIGHTS_RUNBOOK.md`. Retention decisions proposed separately in
`docs/PRIVACY_RETENTION_PROPOSAL.md`; no new production cleanup enabled.

Privacy entry points: `supprimer-compte.html` prepares a request only;
Install from the presentation page (#748): `src/ui/install-request.js` (`consumeInstallRequest`, `requestedInstallCopy`) read by `game-screen.js::offerRequestedInstall`; `src/landing/install-qr.svg` is generated by `scripts/landing-qr.mjs` from the vendored encoder.
Sheet on the result screen (#1499): `game-screen.js` (`attachRevealSheet`) puts the button of Mon ciel (`constellationSheetButton`) beside the drawing of the victory and of « Ton bilan »; a constellation without a sheet has no button. Test: `victory-challenge-browser.mjs`.

Constellation facts (#856, #853, #855): `src/campaign/constellation-facts.js`
owns identity, sources and metrics for `src/ui/constellation-fact-dialog.js`
(Mon ciel) and `scripts/render-constellations.mjs` (static FR/EN public guide).
`src/ui/locales/{fr,en}/constellations.js` owns names and editorial text. The game
loads both catalogues through the offline shell graph. Guide search filters the
existing HTML. See [sources and editorial review](../ASTRONOMY_DATA_ATTRIBUTION.md#fiches-culturelles-des-constellations).

Acquisition (#708): `analytics/acquisition.js` validates the same-origin discovery referrer and the fixed UTM pairs. `analytics/events.js` uses the existing optional event transport for invite intent and attributed quest 1. The read-only aggregate is documented in PRODUCT_ANALYTICS.

Partner directories (#1575): `partenaires/index.html` serves the official PlaySora badge in static HTML. The o2switch publishers verify the public route against the staged HTML. Keep the badge available through PlaySora approval.

Public invitation and confirmed result sharing (#779/#759): `ui/lumen-share.js` owns the public payload, image and native/copy dialog. `game-screen.js` binds the account menu and confirmed victory. The social challenge keeps its own action and opaque link.

Native seasonal events and organic acquisition (#1056/#1057/#1064): campaign/seasonal-events.js supplies game labels, private push titles, Studio and posts. acquisition/daily-link.js routes dated and legacy links to the real daily with honest date states. studio/ uses the native screen on an isolated initiation grid. marketing/private-daily-plan.mjs stages the private date-to-board assignment used for the full initial JPEGs. marketing/social-posts.mjs produces captions and CSV; Meta publication remains disabled. acquisition/daily-guest.js holds the temporary receipt for optional claim into the existing rankings. The seasonal presentation itself requires no Supabase queries. See [seasonal events](../marketing/EVENEMENTS_SAISONNIERS.md).

Locale foundation (#754) lives in `src/ui/i18n.js` with domain catalogues in `src/ui/locales/`. `src/ui/first-welcome.js`, `src/ui/pwa-first-open.js` and `src/ui/learning-copy.js` render onboarding from semantic keys. `src/ui/game-screen.js` uses the board catalogues for the controls, attempt prompts, cell labels and rules dialog. The public entry point, `src/main.js`, initializes the device language preference. The rules dialog can switch the translated surfaces while preserving the board. The remaining player-facing surfaces are tracked in #754. See the [locale rollout and catalogue guide](../UX_AND_VISUAL_DIRECTION.md#localisation-754). German, Italian and Brazilian Portuguese (#1530, #1571) are published as `src/ui/locales/{de,it,pt}.js`, loaded on demand by `loadLocale()` (`src/main.js` waits for the chosen one), outside the offline copy of other players; `publishedLocale()` gives English to links, legal pages, manifests, mails, notifications and payment.

Presentation and search (#736/#754): `decouvrir.html` and `discover.html` (static FR/EN discovery with reciprocal language links, `VideoGame` JSON-LD and localized social previews), `jeu-de-logique/index.html` (French logic-first acquisition page, playable first catalogue quest through the shared game engine, without a saved attempt; Google Play only on Android and the web game elsewhere; no new tracker), `comment-jouer.html` (#758, rules and a worked example of quest 1, `HowTo` JSON-LD, illustrations from `scripts/how-to-play.mjs`), `apprendre-constellations.html` (#769, learning the real figures through play, first-Adventure constellations from the catalogue, sky-finding notes), `src/landing/` (style and visuals regenerated by `scripts/landing-assets.mjs` from the real app), `robots.txt`, `sitemap.xml`, and the description and Open Graph tags in `index.html`. All are published through the closed public-page lists of `o2switch-cron-publish.sh` and `o2switch-safe-release.sh`.
`mentions-legales.html` and `confidentialite.html` are explicitly unapproved
HTML candidates, linked from `index.html`, using `src/privacy/pages.css` without
SDK/login. Owning legal text: `docs/legal/`; vendor evidence:
`docs/PRIVACY_PROCESSORS.md`. HTML presence does not clear Play readiness.
Fluid onboarding (#569/#576): `ui/onboarding-preferences.js` owns local scoped
auto choice/tip history; `game-screen.js` reuses the real coach/checkbox, existing
`autoCrossUnlockSeen` acknowledgement and ordinary victory navigation. Quest 1
remains constrained; quests 2–5 have optional advice. No new cloud writer.
Mon ciel welcome (#1241): `ui/v2-sky-guide.js` owns the eligibility model, the local
`lumenSkyWelcomeV1` marker and the inline help element; `ui/v2-sky.js::renderDetail` inserts it
above the quest rows and highlights the real row (`guide`/`renderGuide` options, `focusGuide`);
`game-screen.js` (`currentSkyGuide`, `leaveSkyGuideFor`, `replaySkyGuide`) wires « Passer », quest
launch, the Jouer tab, the badges-hint suppression and « Revoir l’accueil de Mon ciel » in Aide. Recette #1241: `skyGuideTarget` picks the next playable quest (ready; before #1365 also behind the account wall), `skyKnownAtBoot` reads the swipe hint before the first draw, and `skyGuideClosedThisVisit` holds the badges hint until the next visit. Recette du 11/12/2026 : `replaySkyGuide` navigates to the quest it names — `v2-sky.js::showConstellation` positions Mon ciel on the constellation of the next quest (chapter and adventure follow from it, filter untouched, no quest opened) and `focusGuide` adds the full quest list for the replay.
Daily release window (#1498, [contract](../DAILY_RELEASE_1498.md)): `scripts/o2switch-release-window.py` chooses and publishes one candidate a day from the o2switch cron and writes `release-status.json`; `release-window-watch.yml` checks it from outside; `src/admin/operations.js` shows it.

Player journey after publication (#1457, [contract](../DAILY_RELEASE_1498.md)): `scripts/release-journey.mjs` plays the served version in a throwaway mobile browser that can only read the site; `release-journey.yml` runs it after a publication and once a day.

Rollback control (#1462, [contract](../DAILY_RELEASE_1498.md)): `scripts/release-rollback-check.py` and `scripts/release-compatibility.json`, called by `o2switch-cron-publish.sh --rollback` before any change.

Emergency pauses (#1458, [contract](../MODULE_PAUSES_1458.md)): `src/persistence/module-pauses.js` answers the calls of a paused module without network (both Supabase clients of `game-screen.js` are guarded); `src/admin/operations.js` shows and commands them; migration `20261229090000_module_pauses_1458.sql`.

« Voyageur céleste » (#1585 to #1590, [contract](../CELESTIAL_VOYAGER_1585.md)): `src/ui/voyager-entry.js` is the only part every player downloads; `src/persistence/voyager.js` (eligibility, memory, equipped look, appearances of names), `src/campaign/voyager-catalogue.js` (levels, titles, items; same rows as the migration), then for an eligible account `src/ui/voyager-view.js`, `voyager-avatar.js` and `voyager.css`. `src/acquisition/invite-code.js` keeps a personal invitation on the `/go/` page. Cockpit: `src/admin/voyager.js` (« Versions & exploitation »). Migration `20270101100000_celestial_voyager_1585.sql`.

State of the service (#1461, #1463, [contract](../SERVICE_LOAD_1463.md)): `src/persistence/service-load.js` observes the essential calls and bounds the secondary reads of both Supabase clients.

Step-by-step activation of a risky function (#1467, [contract](../PROGRESSIVE_ACTIVATION_1467.md)): `lumen_commands.feature_active()`, `set_feature_stage()`, `feature_report()`. No caller yet.

Health of the last version (#1459, #1460, [contract](../OBSERVABILITY_946.md)): `lumen_ops.release_health()` and the `release` incident (migration `20261229100000_release_health_1459.sql`), panel in `src/admin/operations.js`, mail in `scripts/lumen_activity_mail.py`.

Restoration episodes (#1550, same contract): `lumen_ops.restoration_trend()`, the `restoration` incident (migration `20261229160000_restoration_episodes_1550.sql`, not applied), `restorationPanel` in `src/admin/operations.js`, `trend_details` in `scripts/lumen_activity_mail.py`.

Backup and verified restore dates (#1459, [contract](../OBSERVABILITY_946.md)): `lumen_cockpit.backup_checks`, `lumen_cockpit_store_backup_check_v1`, `lumen_admin_backup_checks` (migration `20261229170000_backup_checks_1459.sql`, applied on 30/12/2026), job `backup-checks` of `cockpit-readings.yml`, `sendBackups` in `scripts/cockpit-readings-send.mjs`, `backupReading` in `supabase/functions/_shared/lumen-cockpit-readings.js`, `backupLines` in `src/admin/operations.js`.
Guest journeys (#1504, [contract](../ANALYTICS_1504.md)): `analytics/guest-journey.js` keeps the last known state of a guest (fed by `attemptEngine` `onChange` / `onClose`, the V2 shell state, the sign-up funnel steps and window errors), `ui/analytics-guest-journeys.js` shows it in Cockpit › Business › Parcours invités. `automatedBrowser()` keeps tests out of guest sessions (#1503).

Acquisition (#1507, [contract](../ACQUISITION_1507.md)): `analytics/attribution.js` notes the first arrival and sends it once, `acquisition/smart-link.js` routes the smart link (`go/`, generated by `scripts/smart-link-pages.mjs`) and gives every public page its Android destination, `landing/play-callout.js` + `.css` draw the Google Play badge with its title and arrows, `ui/analytics-acquisition-sources.js` shows Cockpit › Business › Sources des joueurs. Android reads the Google Play install reference in `InstallOrigin.java`.
Voluntary account (#1365 / #1355): `ui/account-invite.js` owns the invitation (pacing `lumenAccountInviteV1`, moments, the three buttons, the Défis guest screen); `game-screen.js` shows it between two quests (`maybeInviteAfterVictory`), gives `v2-competition.js` its `guestInvite` / `nicknameInvite` and `v2-sky.js` its `accountBanner`, and brings the player back to Défis after the sign-in (`lumenAuthReturnV1`). `campaign/catalogue-access.js` no longer has an account status. Measure: `analytics/signup-funnel.js` (`SIGNUP_SOURCES`, invitation steps), cockpit `ui/analytics-voluntary-signup.js`.
Challenge invitation (#1380): `ui/challenge-invite.js` owns the moments, the device memory (`lumenChallengeInviteV1`: each moment once, never twice on a grid, one invitation every seven days) and the dialog. `game-screen.js` notes the moment after `configureVictoryChallenge` (`noteChallengeInviteMoment`), shows it on the result screen once the celebration ends (`maybeShowChallengeInvite`), and opens the existing « Défier » journey (`successShare`).
Friends window (#1402): `ui/friends-share.js` owns the threshold (second complete constellation, second session), the device memory (`lumenFriendsShareV1`: once per installation, seven days away from `lumenChallengeInviteV1` and `lumenStoreReviewV1`) and the dialog. `game-screen.js` notes the victory with the #1380 moment (`noteFriendsShare`), shows it once the celebration ends when « Défier un ami » has nothing (`maybeShowFriendsShare`), and opens `lumenShare.invite(…, {page: friendsPageFor})` (`analytics/acquisition.js`: `/jeu-de-logique/` in French).

Google Play reviews (#1369, #1496): `ui/store-review.js` owns the threshold, the device record and the place (native card in the Android application, `#playRating` window in an Android browser, nothing elsewhere); `game-screen.js` checks it at `lumen:celebration-end` (`resultFree`) and on a free Mon ciel (`skyFree`), and wires the help options (`#helpRate`). Counts without identifier (#1606): `analytics/store-review-meter.js`, read by `admin/store-review.js` (cockpit, Business › Avis Google Play). Tests: `store-review-tests.mjs`, `victory-challenge-browser.mjs` (mode `play-rating`).
Mon ciel by chapters and mastery in the foreground (#1315 · #1318 · #1319): `ui/v2-sky.js` holds the
two views of Mon ciel (`data-view`: `sky`, one adventure under its « ‹ Chapitre · Aventure » landmark;
`chapters`, « Chapitres et aventures ») and the pure models `sharePercent`, `progressShares` (#1329:
« Terminé » and « Maîtrisé » of a chapter line or an adventure card, and the three parts of their
single bar, drawn by `progressMeter`), `adventureCardPlace`,
`questMark` and the two counters; `ui/group-ranking.js` reads the constellation, the adventure or (#1417, « 3e · Classement » under a
started chapter line, `v2-chapter-ranking`) the chapter perimeter of the same bounded ranking; `ui/mastery-attempt.js` (`masteryAttemptSummary`,
`masteryAttemptLine`, `masteryAttemptNote`, `masteryConditionLabel`) reads the attempt that just
ended from `campaign/performance.js` for the victory line and the « Conditions de maîtrise » dialog
of `game-screen.js`. No writer, no table, no rule.
« Maîtriser mon ciel » (#1303, renamed by #1319): `ui/celestial-progress.js::firstQuestToPerfect` picks the first
solved quest lacking a badge in the open sky; `ui/chapter-ending.js` (`completeSky` →
`labels.complete`) and `ui/chapter-celebration.js` (`.chapter-complete`, `onComplete`) offer it
after every chapter and in a replay; `ui/v2-sky.js` (`completeFrom`, `completing`,
`endCompletion`, `#v2FilterHelp`) turns « À maîtriser » on, explains it and highlights the real
quest button without opening it; `game-screen.js` (`skyCompletionTarget`,
`showChapterTransition`) wires both. Separate from the welcome help of #1241.
`game/learning.js::learningStep` applies the row → column → corners → territory order to every
Guardian (`EXCLUSION_ORDER`, step `group`); `ui/learning-copy.js` maps groups to `learning.next*`.

Hydration #536: `cloud-profile.js` fixed-domain/stage diagnostic helpers retain
wallet refusals separately from partial reward recovery. The game-screen hook
checks its account/client after the final mirror await. No new reward policy,
writer or profile field; see `docs/validation/2026-10-23-hydration-536.md`.

Guest registration (#528): `src/persistence/guest-account.js` selects an ownership-safe initial profile and verifies an account-scoped original backup before UI hydration. Existing cloud conflicts retain guest progress. Guided Undo (#533): UI `clearGuidedConflict` clears the stale interaction lock while restoring history. Badge eligibility (#529): `performanceEligibility` exposes all four goals from quest 1; quest 3/6 are explanations, not badge unlocks.

Session recovery #530: `cloud-profile.js` canonical achievement coverage accepts
only server badge additions on identical immutable victory evidence.
`achievementRecoveryDiagnostic` supplies fixed failure categories;
UI `cloudReconciliationMessage` explains held local data. See the dedicated
report in `docs/validation/2026-10-22-achievement-recovery-530.md`.

Published definitions: `quest-definition.js` validates the current revision
exposed by `catalogue-origin.js` and consumed by `canonical-quests.js`, with
variable sizes and unchanged saved identities/grids. Board feedback lives in
UI `rewardProgressPulse` (real mutations versus render/restore) and the group
hint handler (source/target roles).
`quest-view.js` owns the ephemeral saved-record/label projection consumed by
`init`, `currentAttemptAnalytics`, `trackCurrentPuzzleStart` and
`startBadgeCooldownRefresh`; telemetry and periodic card updates keep historical
keys separate from active stable quest identity.

Victory challenge visibility: UI `configureVictoryChallenge` applies the existing
first-play rule to both victory surfaces. The stable quest social migration adds
a stable-ID RPC while preserving the historical numeric protocol.
`createSocialChallengeFromSuccess` guards pending creation and reuses that
offer's URL. Adventure focus/scroll lives in `sky-navigation.js` (`revealAdventure`).

Quest convergence (#522): `quest-rules.js` owns visible teaching/access milestones
and shared qualification; `quest-rewards.js` owns compatibility reward definitions;
`flash-challenge.js` owns the time really allowed by a Flash challenge (#1584);
`quest-victory.js` is the pure QA/fixture projection. `quest-command.js` validates
V2 receipt/current-profile authority. See the cloud candidate contract in
`DATA_AND_ARCHITECTURE.md`; the three pending 20261022 quest migrations require
separate production authorization. Admin quest reads use stable metrics/timeline.

Astronomy fidelity: `scripts/audit-astronomical-figures.mjs` rebuilds all shipped
figures from versioned source fixtures under `scripts/fixtures/astronomy/`.
`renderMap` selects `renderCanonicalSky` for every verified catalogue figure,
including generated entries; mobile detail CSS reserves drawing space.

Quest reward marks: `questSecondaryStarsSvg` in
`src/ui/astronomical-reference-svg.js`, consumed by overview navigation and
detail/victory primary SVGs. Canonical quest metadata owns every displayed total;
only a real-star shortfall adds decorative lights through `quest-secondary-stars.js`. Large figures have no decoration; source geometry and awards are unchanged.
Finale viewport fitting: `fitFinaleBoard` in `game-screen.js`, observed banner/app
content size plus CSS square-board budgets in `styles.css`.

`index.html` loads the Supabase CDN client and `src/main.js` → `startGameScreen()` in `src/ui/game-screen.js`. Native ES modules without a required application bundler. A root `package.json` provides `test:affected` and `test:full` scripts; do not confuse the absence of a build step with the absence of a package manifest. `src/ui/styles.css` owns styling; `manifest.webmanifest` and `sw.js` own PWA metadata/network behavior. `scripts/build-static.mjs` is a packaging utility, not a required application bundler. The large UI controller wires factories, mutable live state, rendering and async hooks; search symbols before reading excerpts.

| Feature | Responsible files / principal symbols | Entry / source of truth |
|---|---|---|
| Browser dependencies | `src/vendor/`; `content/legal/browser-dependencies.json`; `scripts/browser-dependency-tests.mjs` | Exact local SDK/QR assets and hashes/license copies; no CDN scripts at startup. Updates documented in vendor README; Families review remains open |
| Play preparation / privacy | `src/analytics/events.js`: `analyticsAllowed`; `src/privacy/account-deletion.js`; `supprimer-compte.html`; `scripts/play-readiness.mjs`; `content/legal/publisher.json` | Optional product analytics defaults off; user explicitly sends a prepared deletion-request email. No automatic deletion or Play submission. Evidence and open gates in `docs/PLAY_STORE_READINESS.md` |
| Android closed-test delivery | `.github/workflows/android-signed-aab.yml`, `android/tools/sign-aab.sh`, `android/tools/play-closed-release.py` | Maintainer dispatch, version selection from Play, isolated build and signing, then a single configured closed track. See [Android signing](../../android/SIGNING.md#générer-et-envoyer-un-aab-en-test-fermé-depuis-github) |
| Private Android recipe preview | `docs/ISOLATED_VALIDATION_PREVIEW.md`; source is the existing private Sites project, with a dated archive under `docs/validation/isolated-preview-20261022/` | Reusable isolated UI/PWA/storage validation with synthetic Auth/RPC; v2 verifies uncached HTTP before simulated acknowledgement. Not live account/cloud proof |
| P0 wallet and offline recovery | `src/persistence/wallet-command.js`, `pending-navigation.js`, `sync-presentation.js`, `unconfirmed-writes.js` (#1593), `outbox-health.js`; UI `afterAuthCloudSync`, `presentPendingVictory`, `refreshCanonicalOutboxNotice` | Wallet durable domain, immutable receipt and current cursor for historical operations. New player aids record time through the attempt engine. Pending navigation grants no reward or access. Runbook in `docs/CLOUD_RECOVERY_391.md` |
| Persistent Auth storage | UI `window.supabase.createClient` initialization | Explicit persistent localStorage and automatic renewal; SDK retains token/key/rotation authority. Readable existing sessions survive the SDK writable-probe failure; no quota-write or revoked-session bypass |
| PWA updates / public asset freshness | `sw.js`: install/activate/fetch; UI `checkLumenUpdate` and controller-change reload | Same-origin managed assets bypass HTTP/resource cache; explicit successful Cache API fallback; document version alone does not identify every dependency |
| Canonical campaign resume | `src/campaign/campaign-resume.js`; UI `restoreCanonicalCampaignAttempt`, `resumeCanonicalCampaignBoundary`, `resumeCanonicalVictoryAfterHydration` | Stable-ID attempt restored before `init`; verified hydration resumes the first canonical quest at a completed numeric boundary and rechecks a restored solved board for the same owner/run. Preserve evidence and verify backup on account switch |
| Catalogue compatibility / acquired access | `src/campaign/catalogue-access.js`: `catalogueQuestDecision`; `catalogue-origin.js`: `catalogueOrigin`; `canonical-quests.js`: `canonicalCampaignQuestDecision`; `content/catalogue/access-origins.json` | Frozen origin identities + verified completion → local/global frontier; pack/auth/cloud gates stay separate. Server immutable cohort trigger; see PROGRESSION #470 |
| Historical victory commands | `src/campaign/legacy-victory.js`, `src/persistence/legacy-command.js`; UI `captureLegacyCommandVictory`, `canReplayLegacyOutbox`, `retryPendingLegacyOutboxOnReconnect`; migration `20261018193133_legacy_victory_commands.sql` | Legacy durable namespace → catalogue-derived server effects/receipt/authority → exact receipt/current projection. Queued commands may recover under verified partial hydration without local installation; wallet/daily cutover is prepared in the P0 integration above; read-only `loadCommittedLegacyAttempt` recovers an acknowledged run without recapturing elapsed time |
| Cloud hydration/sync | `src/ui/game-screen.js`: `afterAuthCloudSync` hook, `flushCloudProfile`, `scheduleCloudProfile`, `confirmCloudReward`; `src/persistence/cloud-profile.js`: `loadVerifiedProfile`, `archiveCanonicalStartMetadata`, `reconcileCompatibleCloudProfiles`, `cloudSafelyCoversLocal`, `compareAndSwapCloudProfile`, `CLOUD_PROFILE_FIELDS` | Auth callback → verified snapshot / guarded reconciliation; server profile, not last local write |
| Canonical command receipts | `src/persistence/canonical-command.js`: `canonicalCommandsSupported`, `commitCanonicalCommand`; `supabase/migrations/20261018153436_canonical_command_receipts.sql` | Protocol-1 V2 operation identity → private immutable receipt + existing ledger in one transaction → account-scoped receipt lookup and verified current profile. Additive migration requires separate reviewed application; V1/old servers retain existing ledger |
| Canonical victories/retry | `src/persistence/canonical-progress.js`: `commitCanonicalVictoryViaLedger`, `acknowledgeCanonicalVictory`; `src/persistence/durable-canonical-outbox.js`, `indexed-outbox-store.js`: async V1/V2 intent storage and retry sidecars; `canonical-recovery-errors.js`: structured refusal classification; `canonical-outbox.js`: `replayCanonicalVictoryOutbox`; `cloud-retry-scheduler.js`: bounded retry; UI: `celebrateCanonicalSuccess`, `canReplayCanonicalOutbox`, `retryPendingCanonicalOutboxOnReconnect`, `resumeCanonicalAfterAuthRefresh`, `retryAccountCloudSync` | Stable quest ID → ledger RPC → read-back; immutable per-run evidence, IndexedDB/localStorage, old intents preserved; auth holds require verified session reads, review holds allow independent quests; verified legacy conflict permits session-bound background replay without replacing local progress; see `docs/CLOUD_RECOVERY_391.md` for remaining authority cutover |
| Local/guest/offline | `src/persistence/local.js`: `createLocalPersistence`; `src/game/attempt-engine.js`: `createAttemptEngine`; `src/persistence/guest-transfer.js`: `exportGuestSave`, `importGuestSave`; `sw.js` | Guest `lumenProgressV1`; attempt `lumenActiveAttemptV1`; authenticated local data is cache/staging, not proof of server acknowledgement |
| Auth/account switching | `src/persistence/cloud.js`: `initLumenCloud`, `confirmBrandedAuthLink`, `signIn`, `emailPasswordAuth`, `requestPasswordRecovery`, `setAccountPassword`, `signOut`; UI: `password-recovery.js` (#820 recovery screen), `account-switch-boot.js`, `updateAccountSwitchHold`, `updateAuthUI`, `setupMobileAuth` | Stored sessions and auth returns open a neutral hold before first paint. Verified offline cache can continue. Google, email/password and local guest preserve recovery and confirmation flows. The signup notice (#814) appears only after the dedicated mail request is accepted. `auth-link-result.js` reads/classifies e-mail link verdicts (#820); `pwa-first-open.js` owns the installed-app first choice (#832). #1343: `account-switch-boot.js` also watches the start of the shell (`window.lumenBoot`, signalled by `main.js`) and turns the hold into a failure card (retry, asset-cache repair, technical detail) when it cannot load or stops on an error |
| Auth mail routing | `src/auth/email-brand-routing.js`, `src/auth/email-delivery-plan.js`; `supabase/functions/lumen-auth-mail/index.ts`, `supabase/functions/lumen-soldezen-auth-email/index.ts` | Dedicated mail functions and shared-project isolation; see `docs/AUTH_APP_SEPARATION.md` |
| Badges/replay | `src/campaign/performance.js`: `performanceEligibility`, `performanceAttempt`, `mergeEarnedBadges`, `badgeCooldownRemaining`; `src/campaign/progression.js`: `createCampaign` → `performanceRun`, `savePerformance`; UI: `celebrateSuccess`, `celebrateCanonicalSuccess`, `performanceBadges`, `canonicalPerformanceBadges` | Attempt evidence → eligible single run → awards. Legacy: `performances[index]`; new canonical: `canonicalQuestState[id].badges`. Profile-level `badges` is distinct |
| Progression/access | `src/campaign/content.js`: `CONTENT_PACKS`, `CONTENT_CONSTELLATIONS`, `hasPackAccess`, `preserveStartedAdventureAccess`, `contentMapModel`; `src/campaign/canonical-quests.js`: `canonicalQuestList`, `canonicalNextUnsolved`, `unlockedAdventureProgress`; `src/campaign/playable-navigation.js`: `resolveCanonicalQuest`, `nextCanonicalQuest` | Catalogue owns membership/order; included pack, entitlements or preserved started access own availability. READY alone and challenge play do not grant access |
| Catalogue/rewards | `src/campaign/data.js`, `src/campaign/catalogue.js`, `src/campaign/playable-quests.js`, `src/campaign/generated-rewards.js`, `src/campaign/generated-progression.js`; `content/generated/first-adventure.json`, `content/generated/issue-222-additions.json`, `content/generated/diverse-adventures-3-4.json` | Legacy schedule/audited grids plus generated manifests; `canonical-quests.js` composes stable identities. No fixed total replaces these relationships |
| Social challenges | `src/campaign/social-challenge.js`: `challengeEligibility`, `challengeSnapshot`, `createChallengeClient`; `src/campaign/canonical-challenges.js`: `resolveChallengeQuest`; UI: `bootstrapSocialChallenge`, `finishSocialChallenge` | `?challenge=` → RPCs → isolated challenge attempt; any qualifying run (#889), no campaign grants |
| Daily challenge (#882, #1015) | `src/campaign/daily-challenge.js`, `src/ui/daily-view.js`, `src/ui/daily-recaps.js`; `scripts/daily-schedule.mjs`, `content/generated/daily-schedule.json`; SQL `20261122090000_daily_challenge_882.sql` and `20261126161419_daily_weekly_recaps_1015.sql` | Server day → pinned grid → one official run → general/friends boards → frozen weekly points and account recaps ([contract](../DAILY_CHALLENGE.md)) |
| V2 morning recap | `src/ui/daily-morning.js`; scheduled by `src/ui/daily-popups.js` (start-up, foreground, Paris day change, closed window), wired in `game-screen.js::dailyPopups`; band from `daily-push.js::morningOffer` | First Paris-day visit, even without a restart → today's run? → yesterday's board → own result, podium, reminder band, « Jouer » ([contract](../DAILY_CHALLENGE.md)) |
| Daily challenge decors (#1353) | `src/campaign/daily-skins.js` (catalogue: decors, day editions, Monday weeks; `dailySkin(day, locale)`, `dailySkinPeriod`), `src/ui/daily-skin.js` (inline drawings, banner / Défis heading / result card blocks, short victory layer); wired in `game-screen.js::dailySkinOf` (official day, none during a seasonal event), `v2-play.js::sync` (banner) and `v2-competition.js` (heading chip); rules at the end of `src/ui/styles.css` | Cosmetic only: never the grid, timer, attempt, ranking, reminder, link or campaign. A new week is one calendar line. |
| Reminder moments (#1520) | `src/ui/reminder-invite.js`; after a daily from `game-screen.js::returnV2DailyResult`, phone lost from `src/ui/daily-popups.js` (last) | Local gate → one reminder read → dialog lending `daily-push.js::morningOffer` ([contract](../DAILY_PUSH_1032.md)) |
| V2 Notifications screen (#1349) | `src/ui/notification-settings.js` (presentation), `src/ui/daily-push.js::reminderModel` and the settings API (`model`, `setReminder`, `enrolPhone`, `removePhone`, `restoreDevice`), `src/ui/social-push.js` (`model`, `toggle`, `enrol`); row placed by `src/ui/v2-shell.js::setupV2MySpace`; wired in `game-screen.js` | Mon espace → Préférences → Notifications → one account switch → this device's state and action → friends' categories when served | `notification-settings-tests.mjs`, `v2-notification-settings-browser-tests.mjs` |
| Friend-challenge push (#1035, closed to the public) | `src/ui/social-push.js` (client, hidden switch in Mon espace, read marker), `src/ui/social-push-worker.js`; wired in `game-screen.js`; server `lumen_social_push_v1`, sender `supabase/functions/lumen-friend-challenge-push` (serves named test accounts only: private capability `social_push_preview`, job `lumen-social-push-dispatch`) | Accord per category → quiet hours → read state → one grouped message → `/?challenge=<id>` or `/?friends=challenges` | `social-push-tests.mjs`, `fixtures/friend-challenge-push-1035.sql` |
| Result pushes (#1035 lot 2, closed to the public): duel result, Défi du jour result, weekly recap | Same client, switch block and worker; boot deep links in `game-screen.js`; server `lumen_*_social_result_push_v1`, sender `supabase/functions/lumen-social-result-push` (same private commissioning and job) | Accord per category → quiet hours → existing read state (`sender_read_at`, `daily_recap_seen`) → one message → `/?myChallenges=<id>&duel=1`, `/?dailyResult=<day>` or `/?dailyWeek=<monday>` | `social-push-tests.mjs`, `fixtures/social-result-push-1035.sql` |
| Abandon and qualification window (#908) | `src/campaign/qualification-window.js` (`recordQualifyingStart`, `withQualifyingStart`, `abandonConfirmModel`); `attemptEngine.disqualify`; UI `openAbandonConfirm`, `confirmAbandon`, `questCooldownRemaining`, `demoteForServerWindow`; dialog `#abandonConfirm` | The 15-minute window runs from the qualifying start; abandon returns to Mon Ciel; challenges and Défi du jour unchanged |
| In-game confirmations (#921) | `src/ui/lumen-dialog.js` (`createLumenDialog`); dialogs `#lumenConfirm` (grid reset, friend removal, QA reset) and `#abandonConfirm`; UI `lumenConfirm()`, `resetBoardMarks`, `openAbandonConfirm`; copy in `src/ui/locales/{fr,en}/{board,social,admin}.js` | Presentation only; the caller keeps its business rule |
| Mastery celebration (#886) | `src/ui/mastery-prelude.js` (`playMasteryPrelude`, `masteryPreludeTiming`); UI `showCelestialVictory` (mastery branch); styles `#886` block in `src/ui/styles.css`; copy `results.mastery*` | Presentation only; one-shot `celestialPending` event |
| Menu pause (#925) | `src/ui/menu-pause.js` (`createMenuPause`); UI `menuPause` beside `pauseGameClock`/`resumeGameClock`, `updateAttemptUI` (opaque mask, inert board), `openMyChallenges` (`hold`) | Reuses the attempt-engine pause; Mon ciel unchanged |
| Private circles (#929, **switched off by #928**) | Switch: `PRIVATE_CIRCLES_ENABLED`/`privateCirclesEnabled` (client) and `feature_flags` `private_circles` + `lumen.circle_caller()` (migration `20261212110000_private_circles_off_928.sql`). `src/ui/circles.js` (`createCircleClient`, `setupCircles`, `readCircleToken`, `renderCircleBoard`); `#openCircles`/`#circlesModal`; RPCs `public.lumen_circle_*` (migration `20261122130000_private_circles_929.sql`); copy `src/ui/locales/{fr,en}/circles.js` | Server owns rules; official scores only |
| Analytics release comparison (#708 D) | `src/ui/analytics-versions.js` (`buildVersionModel`, `renderVersionHealth`); RPC `lumen_admin_version_health` (`20261121170000_admin_version_health_708.sql`); host `#analyticsVersions` in the sync section | Failure rate per version with exposure and sample-size guard |
| Analytics acquisition & engagement (#708 C) | `src/ui/analytics-engagement.js` (`buildEngagementModel`, `renderAnalyticsEngagement`); RPC `lumen_admin_engagement` (`20261121160000_admin_engagement_708.sql`); Cockpit Central › Business | Aggregates only, admin capability, honest unavailable / not measurable states ([contract](../PRODUCT_ANALYTICS.md#mesure-dacquisition-708)) |
| Companions' invitations to an absent player (#1548, closed) | category `virtual_challenge` in `src/ui/social-push.js` (`cameBack`), `social-push-worker.js`, `supabase/functions/_shared/lumen-social-result-push.js`; SQL `virtual_comeback_*` | Accord → absence of 2, 5, 10, 20 days → prepared duel → existing social sender ([contract](../VIRTUAL_COMEBACK_1548.md)) |
| Player card and virtual duels (#1547) | `src/campaign/player-duels.js` (clients, tapped target, sign-in intent), `src/ui/player-card.js` (card, confirmation, preference), `podium.js::playerName`; wired in `game-screen.js` (`playerCard`, `finishVirtualDuel`, `renderVirtualDuels`, review `#skyRevealShare`) | Name → `lumen_player_card` → reference → `lumen_player_act`; `?duel=` → `lumen_virtual_duel` in its own attempt slot ([contract](../PLAYER_DUELS_1547.md)) |
| « Mes défis » history (#1570) | `src/campaign/challenge-history.js` (sections, result-date order, archive marks), `duel-view.js::renderChallengeHistory`, `social-challenge.js::played`; wired in `game-screen.js` (`loadMyChallenges`, `rebuildChallengeHistory`, `handleChallengeHistoryAction`) | Sent list + `lumen_challenge_inbox` + `lumen_list_played_challenges_v1` at opening; archive in `lumenChallengeArchiveV1:<owner>` ([contract](../PLAYER_DUELS_1547.md)) |
| Friend duels presentation (#896) | `src/campaign/duel-view.js` (`duelOutcome`, `renderDuelRow`, `renderDuelCard`, list renderers); `showDuelCard` in `game-screen.js` | « Mes défis » / « Amis et défis » rows and the result card from existing #18/#35/#889 reads ([UX](../UX_AND_VISUAL_DIRECTION.md#social-challenge-ux)) |
| Recul depuis le podium d’aventure (#1388) | `ui/adventure-podium-notifications.js`, `ui/notification-settings.js`, `ui/social-notifications.js`, migrations `20261222110000`, `20261222120000` (activé par défaut) | Choix du compte (activé sauf refus) → cloche → classement général exact de l’aventure | `adventure-podium-1388.sql`, `adventure-podium-default-on-1388.sql`, `social-notifications-tests.mjs`, `v2-notification-settings-browser-tests.mjs` |
| Montées et reculs sur les podiums d’aventure et de chapitre (#1413) | `ui/social-notifications.js` (`podiumMove`, arrow, one card per ranking #1509), `ui/adventure-podium-notifications.js`, migration `20261222230000_podium_moves_1413.sql` (`podium_board`, `podium_record_moves`, `podium_moves`) | Moves from the podium before a confirmed command to the podium after, adventure and chapter; chapter moves open the chapter ranking |
| Lien Google Play d’une application Android en retard (#1510) | `ui/native-update.js`, `src/android-update-policy.json` (`recommendedVersionCode`), `android/…/LauncherActivity.java`, `UpdatePolicy.java` | `native-update-tests.mjs`, `UpdatePolicyTest` |
| Espace social (#898) | `src/ui/social-hub.js` (`setupSocialHub`, `badgeCount`); markup `#openSocial`/`#socialHub` in `index.html`; wired after `setupFriends()` in `game-screen.js` | Header icon → panel → existing screens (#35 friends, #18 Mes défis, #779 invite, #882 daily, #638 rankings); global badge = sum of #35 counters + unseen acceptances; notifications feed in `src/ui/social-notifications.js` (derived, local read state) ([UX](../UX_AND_VISUAL_DIRECTION.md#social-challenge-ux)) |
| Adventure ranking (#974, decision 27/11) | `ui/group-ranking.js`, `ui/ranking.js`, `ui/sky-navigation.js`; `lumen_group_ranking`; migration `20261127051221_adventure_ranking_score_974.sql` | Official qualifying quest time + durable badge authorities → 20/50/30 quest points → adventure total. Adventure-only UI, top 3 + personal position, cached remainder pages. #1569: the same dialog shows the general ranking of one quest (`questReader`, `lumen_competition_ranking` kind quest, companions), opened from the rank tile of a victory, guests included. [Contract](../HIGHSCORE_ROLLOUT.md#classement-général-par-aventure-974) |
| Daily push consent (#1032) | `lumen_daily_push_v1`, `lumen_commands.push_preferences`, `push_devices`, `push_configuration` | Verified Lumen account and fresh consent record, optional device registration, server revision, default-off flag. [Contract](../DAILY_PUSH_1032.md) |
| Daily push dispatch (#1034) | `lumen_reserve_daily_push_v1`, `lumen_authorize_daily_push_v1`, `lumen_finish_daily_push_v1`, `lumen_cleanup_daily_push_v1`; private QA `lumen_daily_push_test_v1` | Service role dispatch, account-bound preview capability, device-local reminder window, separate one-time test tickets, provider result and bounded cleanup. [Contract](../DAILY_PUSH_1032.md) |
| Friends and direct challenges (#35) | `src/campaign/social-friends.js`: `createFriendsClient`, renderers, `renderFriendSearchRows`; UI: `setupFriends`, `runFriendSearch` (#972), `openFriendPicker` in `game-screen.js`; SQL `20261121100000_friends_direct_challenges_35.sql`, `20261124100000_friend_find_972.sql` (`lumen_friend_find`) | « Amis et défis » → friend RPCs (nickname only) → existing challenge link |
| Daily engagement | `src/campaign/daily-engagement.js`: `grantDaily`, `grantAutonomyMilestone`; `src/persistence/daily-hydration.js`: `reconcileDailyIntoCloudProfile`; `src/persistence/cloud.js`: `cloudMergeDaily`, `cloudSaveDaily` | Daily/engagement reads and profile hydration; independent of social challenge rewards |
| Rules/attempts/learning | `src/game/engine.js`: `createGameEngine`; `src/game/attempt-engine.js`: `createAttemptEngine`; `src/game/learning.js`; `src/ui/tutorial.js` | Live board → rules/proofs → attempt evidence. Campaign reset/replay differs from one-shot social attempts |
| Sky UI/astronomy | `src/ui/sky-navigation.js`: `createSkyNavigation`; `src/ui/astronomical-projection.js`, `src/ui/astronomical-catalogue.js`, `src/ui/astronomical-reference-svg.js` | Content/canonical view → sky rendering; licensed reference geometry |
| Campaign presentation / completion | `src/campaign/canonical-quests.js`: `canonicalScopeProgress`, `canonicalCampaignComplete`, `canonicalQuestMilestone`; UI `renderXP`, `showSkyReveal`, `endgameStats`, `renderSuccessRewards` | Current stable quest membership owns card counts, finale position and nonempty completion; acknowledged badges distinguish prior awards. Historical reward storage is unchanged |
| Analytics/diagnostics | `src/analytics/events.js`: `createAnalytics`; `src/testing/diagnostics.js`: `createDiagnostics`; UI: `recordCloudDiagnostic`, `cloudDiagnosticReport`, `recordCloudHealth`, `showAccountCloudDiagnostic` (account-menu read-only report) | Observations are not authoritative achievements/transactions |

Continue with the matching symptom in `docs/architecture/debugging-guide.md`, then select checks from `docs/architecture/test-map.md`.

Canonical committed-attempt recovery: `src/persistence/canonical-command.js` (`loadCommittedCanonicalAttempt`), `durable-canonical-outbox.js` (`archiveRecreatedCapture`) and UI `celebrateCanonicalSuccess` preserve/recover an exact owner/operation receipt without a second grant; see DATA_AND_ARCHITECTURE.

Queued canonical receipt recovery: UI `recoverQueuedCanonicalReceipt` connects the exact-receipt archive path to hydration/replay for earlier quests; canonical celebration uses `renderSuccessRewards` only after verified completion.
## Offline continuation (#597)

`persistence/offline-verified-owner.js` retains bounded owner/balance evidence;
`offline-wallet.js` reserves existing Wallet intents without writing balances.
`pending-navigation.js` projects durable wins for access only. UI Auth restoration
reloads these views before resumed navigation. `sw.js` caches the real public URL
graph; tests and physical acceptance remain distinguished in `docs/TESTING.md`.
### Records personnels (#600)

Competition #638 / manual marking #647: `campaign/ranking.js` validates penalties;
`persistence/ranking.js` owns separate durable per-owner captures; `ui/ranking.js`
owns the shared result list. `game-screen.js` wires start, pre-victory capture,
confirmed reveal and reconnection. `onboarding-preferences` ignores old auto
preferences without deleting them. Server authority is in the prepared
`20261110190629_grid_ranking.sql` migration.

`src/campaign/personal-records.js` calcule les minima des nouveaux parcours ;
`progression.js` et `quest-victory.js` alimentent les résumés existants.
`src/ui/personal-records.js` présente le record dans le plateau et le récapitulatif.
La réconciliation est dans `cloud-profile.js` ; l’autorité serveur demeure dans
les commandes et `recover_performance`, étendues par la migration des records.
### Aventure 5 — intégration canonique

`content/fifth-adventure-preview.json` décrit le pack et ses dix identités IAU ;
`content.js` porte leur unique descripteur, réutilisé par l’adaptateur de preview.
`fifth-adventure-candidates.json` fournit les 100 grilles à `canonical-quests.js`.
`access-origins.json` ajoute la révision 3 et conserve le préfixe historique.
Le générateur/validateur et la migration additive des règles restent séparés
de l’activation de production. Aucun writer de progression supplémentaire.

### Catalogue UAI complet — aventures 6 à 9

`content/catalogue/remaining-adventures.json` porte les 38 identités restantes,
leurs packs et récits. `remaining-adventures.json` dans `content/generated`
fournit les 380 grilles. `canonical-quests.js` les joint à la révision 4 ; les
révisions précédentes et les 500 anciennes quêtes restent immuables.
Voir [CATALOGUE_88](../CATALOGUE_88.md) pour les commandes, courbes et limites.


### Correctifs #629 / #632 / #627

Aides : `game-screen.js` → compte d’aides de l’essai et chrono officiel. Glissements : `drag-grid-path.js` → `moveDragCross`, marquage ou retrait selon la case de départ. Maîtrise : `celestial-progress.js` → célébration et `sky-navigation.js`. Contrats : GAMEPLAY, PROGRESSION, UX_AND_VISUAL_DIRECTION, DATA_AND_ARCHITECTURE.

Highscore finalization: ui/victory-presentation.js owns animation completion and
activation consumption; ui/ranking.js owns the compact view. The follow-up SQL
owns canonical nickname uniqueness, durable opposition and operator-only history.
Production gates and restore procedure: docs/HIGHSCORE_ROLLOUT.md.

Official attempt time: campaign/official-time.js derives technical elapsed +
assistance and revision-specific officialTimes; attempt-engine retains elapsed.
persistence/official-time.js negotiates optional receipt timing, while existing
Legacy/Quest commands and cloud-profile own its persistence/recovery. UI record
presentation reads official records only; victory-presentation owns the explicit
two-second/animation gate and ranking button (#652).

UX #784/#786: `ui/quest-review-navigation.js` selects only the immediate canonical
neighbour after the existing map access guard; `game-screen.js` renders a saved or
unfinished review without starting a board. `ui/adventure-offer.js` counts distinct
delivered grids in inaccessible product packs, excluding other skies and future
slots. Web prices remain in `campaign/store-catalogue.js`; Play labels and safe
diagnostics come from `persistence/play-billing.js::createPlayPriceLoader`.
`game-screen.js::renderAdventureOffer` refreshes the active card on loading/retry;
Play never substitutes a catalogue price when the provider is unavailable.

### Mises à jour du wrapper Android (#845)

`android/app/src/main/java/fr/nopuna/lumen/LauncherActivity.java` vérifie
l’éligibilité Play au démarrage à froid avant la TWA. La politique
`src/android-update-policy.json` fixe le minimum Android indépendamment du
service worker. Voir [publication Android](../../android/PLAY.md#mises-à-jour-natives-android-845).

Assistance loop (chantier E #959/#960/#1020): `ui/beta-feedback.js` (single report entry, required minimal diagnostic for bugs, optional complete copy), `ui/report-snapshot.js` (moment snapshot, memory only), `ui/my-reports.js` (« Mes signalements »; #1415: its summary, which also gives `latest_answer_at` (migration `20261222210000`), feeds a `report-reply` bell notification through `onSummary` → `social-notifications.js::recompute`, no extra read; the dot on the account button is removed), `ui/feedback-inbox.js` (admin inbox), migration `20261126200000`. Player health (#708): `ui/player-health.js` + `ui/cockpit-sessions.js::renderPlayerDirectory` (dense table). Native version (#848): `persistence/native-version.js`, Android `NativeVersion.java`. Rankings (#974): `ui/group-ranking.js`, migration `20261126200100`, `scripts/ranking-groups-fixtures.mjs`. Daily quest banner (#1049): `game-screen.js::renderDailyQuestBanner`. See [ASSISTANCE_CHANTIER_E](../ASSISTANCE_CHANTIER_E.md), [HIGHSCORE_ROLLOUT](../HIGHSCORE_ROLLOUT.md#classements-constellation-et-aventure-974) and [DAILY_CHALLENGE](../DAILY_CHALLENGE.md).

LUMEN Premium (#1030): `campaign/premium-quota.js` owns the daily quota rules and the per-owner local ledger; `persistence/commerce.js` the cached switches, Premium state and batched `lumen_quota_sync`; `game-screen.js::ensureAttemptStarted` is the only gate (first gesture of a new attempt identity). `adventure-offer.js` shows the single Premium offer behind `shop_premium`. Server: `20261127200000_premium_foundation_1030.sql`. All off by default. See [PREMIUM_1030](../PREMIUM_1030.md).

Notifications and retention (#1036): `ui/analytics-push.js` renders one admin-only aggregate read (`lumen_admin_push_retention`) loaded by `game-screen.js` when Acquisition & engagement is shown; no write, no new measurement ([ANALYTICS_1036](../ANALYTICS_1036.md)).

Screens opened (#1078): `analytics/screen-journal.js` counts, for the signed-in account, each screen of the V2 navigation per Paris day with the screen it came from, fed by `v2-shell.js` (`onState`) through `game-screen.js`; written by `lumen_track_screens` (idempotent batches), read by `lumen_admin_screen_adoption` and rendered by `ui/analytics-screens.js` in Acquisition & engagement, loaded only when that section is shown. Counters only, no timeline, shop excluded. See [ANALYTICS_1078](../ANALYTICS_1078.md).

Audience measurement (#1251, [contract](../ANALYTICS_1251.md)): `analytics/audience.js` owns the opposition (`audienceOptedOut`, per device, GPC), the platform (`audiencePlatform`), the reduced P1 properties and the P2 closure item; `analytics/events.js` sends `attempt_started`/`attempt_abandoned` for a signed-in account that did not object; `game/attempt-engine.js` reports non-won attempts through `onClose`; `analytics/screen-journal.js` stores closures and sends them with the screen counters and the platform (`lumen_track_screens`, 4 arguments). Opposition switch: `#audienceMeasure` in Mon espace (`game-screen.js`). Server: `20261206200000_audience_measurement_1251.sql`; read `lumen_admin_audience_1251`.

Analytics activité & Premium (#1044, in-game section removed by #1566; the RPCs stay in place, no longer called): `ui/analytics-activity.js` rendered the cockpit section `activity` (charts, funnels, simulation) from `lumen_admin_activity`, `lumen_admin_conversion` and `lumen_admin_quota_simulation`, loaded together by `game-screen.js::loadActivityCockpit` only when the section is shown. `ui/analytics-quota-players.js` (#1164) renders the per-player, per-day table of limit blocks and shop openings inside the Quotas block from `lumen_admin_quota_players` (same group read, then one read per view, filter or page; no new collection). `analytics/commerce-journal.js` is the only writer of the shop/limit journal (`lumen_track_commerce`), fed by `sky-navigation.js` (`onOfferOpen`/`onOfferClose`, one visit per display), `adventure-offer.js` (`onCta`), the Stripe/Play purchase paths and `ensureAttemptStarted`/`showQuotaLimit`. Server: `20261128120000_admin_activity_1044.sql`. See [ANALYTICS_1044](../ANALYTICS_1044.md).

LUMEN podium and Premium shop UI (#974/#1029/#1015, owner mock-up 27/11/2026): `ui/podium.js` owns the shared leaderboard components (2 – 1 – 3 podium with celestial medallions, cyan « Ta position » card, rank rows, empty state, window around the player) for DOM and HTML strings; used by `group-ranking.js` (adventure), `ranking.js` (quest and victory podium, historical step geometry kept), `daily-view.js::renderDailyBoard` (Défi du jour global/friends, history, week, seasonal days, recaps) and `circles.js::renderCircleBoard`. `adventure-offer.js::mountPremiumOffer` renders the compact Premium offer when the shop switch is on. « Ma semaine » lives in the daily intro (`#dailyWeekFromIntro`); the Mon ciel element is the hidden Social trigger.

## Cockpit Central (#1213)

`src/admin/*` owns the dedicated desktop shell at `/admin/`, closed-day reporting, player drilldown and Premium administration. Existing Analytics renderers supply business and health reports. Since #1566 it is the only administration screen: `src/admin/support-tools.js` mounts in Support the panels of the former in-game window (reports inbox and answers, dossier lookup, one player's sessions, private dossier, unlocked adventures and Play invitation, opened from Joueurs 360° or a report) and, in Santé technique, the sync investigations (`lumen_admin_sync_health`). `src/admin/operations.js` (#1217) renders Capacité & coûts and Versions & exploitation from timestamped readings (`20261206150000_cockpit_capacity_versions_1217.sql`). Each capacity reading carries its origin and source; the database size is read automatically by Postgres (`20261212130000_cockpit_capacity_sources_1217.sql`), the other quotas stay manual. `scripts/actions-usage-reading.mjs` produces the sourced GitHub Actions reading (job duration and billed minutes) an operator types in. See [Cockpit Central](../COCKPIT_CENTRAL_1213.md). Two more readings are automatic (`20261212160000_cockpit_capacity_sources_2_1217.sql`): the storage size of the project, read by Postgres with the database size, and the job duration of the repository, sent daily by `.github/workflows/cockpit-readings.yml` (`scripts/cockpit-readings-send.mjs`) to the Edge function `supabase/functions/lumen-cockpit-readings`, which verifies the OIDC identity of the run; an unread line shows where its reading is expected from. The GitHub build proof of `main` is automatic too (`20261219100000_cockpit_release_proof_automatic_1217.sql`): the same workflow sends it once a day and after each publication (`scripts/cockpit-readings-send.mjs --main-build`); Play tracks stay typed.

Joueurs 360° highest quest: column « Quête max atteinte » (`max_quest`, catalogue number of the highest quest started, solved or kept in legacy progress, all-time, merged guests included; migration `20261223190000_cockpit_players_max_quest.sql`, fixture `scripts/fixtures/cockpit-players-max-quest.sql`).

Joueurs 360° last attempt (#1494): column « Dernière tentative » covers quests and daily challenges; the player sheet adds « Quête » or « Défi » (`activity.lastKind`; migration `20261225070000_cockpit_players_last_attempt_1494.sql`, fixture `scripts/fixtures/cockpit-players-last-attempt-1494.sql`).

Joueurs 360° (#1209): `src/admin/views.js` (`playerHeaders`, `playerRows`, `sourceCoverage`, `playerDetail`) renders one row per account from `lumen_cockpit.players` (`20261206180000_cockpit_players_360_1209.sql`); `cockpit.js` adds the QA/admin inclusion filter. Audit of uncovered journeys and collection proposals: [ANALYTICS_1209](../ANALYTICS_1209.md). Tests: `cockpit-central-tests.mjs`, `cockpit-central-browser-tests.mjs`, `fixtures/cockpit-players-360.sql`. #1378 (`20261221120000_cockpit_players_guests_1378.sql`): an account row includes the play of guests merged into it, and temporary accounts (anonymous, never merged) are listed. In the UI, `views.js::planLabel` shows « Temporaire » and `playerPlan` maps the Droit filter (« Tous » → `everyone`, « Temporaires » → `temporary`, Premium view never temporary). Fixture: `fixtures/cockpit-players-guests-1378.sql`.

Explorer (#1216): `src/admin/data.js` owns the metric/axis matrix (`metrics`, `dimensions`, `compatibility`), favourite sanitising (`favoriteValues`, `sanitizeFavorites`) and export naming; `cockpit.js::renderExplorer` shows applied filters and axis coverage from `lumen_cockpit.explore` (`20261206190000_cockpit_explorer_1216.sql`: plan, platform and version axes, `coverage`). Fixture: `fixtures/cockpit-explorer-1216.sql`.

## game-screen.js module plan (#1449)

`src/ui/game-screen.js` is one `startGameScreen()` closure (≈ 8 800 lines, 635 inner functions). Agents never read it whole: `npm run -s agent:locate -- <function>` prints the exact line window (`--callers` adds the files that name it, `--clusters` recomputes the table). The table is the module plan handed to #1442, which owns the actual split; it groups inner functions by name (`CLUSTERS` in `scripts/agent-locate.mjs`), measured on `c67bf808`.

| Order | Future module | Inner functions | Lines | Source anchors used by tests | Risk and tests to keep green |
|---|---|---|---|---|---|
| 1 | ranking + notifications | 20 | ≈ 100 | 1 | low · `ranking-client-tests`, `social-notifications-tests`, `notification-settings-tests` |
| 2 | admin (cockpit, support, QA) | 22 | ≈ 350 | 3 | low, internal screens · `admin-*-tests`, `support-*-tests` |
| 3 | learning (tutorial, guided play) | 43 | ≈ 290 | 4 | medium, onboarding contract · `learning-browser-tests`, `first-welcome-browser-tests` |
| 4 | social (friends, duels, invitations) | 45 | ≈ 310 | 11 | medium · `social-*-tests`, `play-invitation-tests` |
| 5 | commerce (shop, Premium, quota) | 35 | ≈ 340 | 6 | critical, read [commerce](../agents/commerce.md) · `premium-quota-tests`, `store-*-tests` |
| 6 | daily (Défi du jour, week, archives, recaps) | 64 | ≈ 690 | 8 | medium · `daily-*-tests`, `v2-*recap*-browser-tests` |
| 7 | sky (Mon ciel, adventures, chapters) | 39 | ≈ 570 | 0 | medium, visual · `v2-sky-*`, `sky-navigation-browser-tests` |
| 8 | account (auth, guest, profile) | 42 | ≈ 530 | 2 | critical · `account-session-browser-tests`, cloud regression matrix |
| 9 | cloud (sync, outbox, restore, canonical) | 55 | ≈ 1 040 | 19 | critical, last · `cloud-*-tests`, `canonical-*-tests`, SQL ledger |
| — | stays: board (attempt, hints, victory) and shell | 270 | ≈ 2 530 | 23 | the play screen itself |

Boundaries and contracts for every extraction:
- Move functions verbatim; the module receives the shared state through one explicit context object created in `startGameScreen()` and never imports `game-screen.js` back (no circular import). The live board/progress object stays owned by the shell.
- 125 test scripts read the source text of `game-screen.js`, and 51 of them cut it between two `function name(` anchors. `scripts/game-screen-source.mjs` (`gameScreenSource()`, done) returns the concatenated source of `game-screen.js` and its extracted modules; 133 suites read through it, so every anchor keeps matching wherever the function lives. A PR that extracts a module adds its file to `GAME_SCREEN_FILES`.
- One module per PR, smallest risk first (order above); each PR runs the tests named in its row, then the full CI. Critical modules (commerce, account, cloud) follow their domain file and the cloud regression matrix.
