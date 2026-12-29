# Dependencies and data flow

Compétition V2 #1101 §8: existing adventure totals / exact-revision quest scores /
daily runs / frozen week standings → one authenticated read-only bounded RPC →
`competition-ranking.js` → shared podium + full paginated list. Owner/client and
view generations reject late replies. `daily-attempt-storage.js` maps the unchanged
attempt engine to owner/day/official-training-archive slots for V2 daily play;
`game-screen.js` supplies the captured scope and keeps campaign evidence intact.
V1 keeps its existing slot and sources. The offline worker crawls the new imports.

Adventure ranking #974: current eligible `ranking_scores` + server durable badge
projections (`quest_run_authority` / indexed `legacy_authority`, reset first) →
quest-scoped 20/50/30 points → adventure totals → one adventure read, then pages
after the cached podium. Source statements coalesce affected quests; adventure
locks protect shared totals. The new UI never reads constellation aggregates.
Chronometric quest podiums and Daily Challenge keep their existing pipelines.

Push rehearsal #1034: verified account session → server `daily_push_preview`
capability → available account settings → explicit device consent → separate
`push_test_dispatches` ticket → Vault/pg_net → job-authenticated Edge worker →
one-time service authorization → provider. No client secret or automatic test send.
The scheduled reminder uses the same account gate with its own daily ledger.

Google Play review #796: private grant/revoke events → account-bound
`lumen_can_use_play_review` → `play-review-navigation.js` → Mon ciel quest
selection. The catalogue and existing entitlement access remain required.
Suspended attempts are local to the account and restore through the normal
attempt engine.

Owned entry #783: account/client-scoped `lumen_get_entitlements` response →
transient verification state + `contentMapModel` → Mon ciel rail/cards. Pack access
→ within-pack `catalogueQuestDecision` → map/start/resume; `extendedQuestLimit`
only bounds legacy indices. No new persisted field or server command.

Actionable Analytics #708: existing product/quest/health/account responses →
`analytics-dashboard.js` qualified projection → overview/journeys/technical views
→ guarded existing navigation/player/session/diagnostic readers. Account list +
recent registered events → one bounded directory → existing observation batch.
Product-source failure does not gate technical evidence. No new save/collection edge.
KPI correction: canonical/historical receipts + Lumen membership + quest rules →
private `service_activity` → existing guarded cockpit RPC → receipt cards,
quest volumes and account links. The same `cockpit_events` ownership/filter feeds
summary, quest and recent-player reads. Outbox last-known and fresh counts remain
separate. No analytics edge enters a save, reward command or consent preference.

Analytics #708 B1: Administration/direct URL → shared root shell →
`ui/analytics-navigation.js` section/history → existing cockpit readers/RPCs.
Capability/owner change → close and clear sensitive hosts → guarded fresh reads.
`admin/.htaccess` → root index; publisher → HTTP parity check and existing release
rollback. No new edge to saves, rewards or collection.

Worker updates: `game-screen.js` injects browser APIs and live `appVersion` into
`app-updates.js` → worker registration / deployed build metadata / deferred reload / public asset
caches only. No edge to player storage, Auth or cloud writers. Welcome and
OAuth-return guards remain in the same listener.

Competition #638/#647: attempt (version/start/aid counters) → separate durable
ranking capture → confirmed existing victory receipt → private ranking admission
and minimum → server Top 3 + personal position + human count → result after
finite celebration completion and at least two seconds, then an explicit
« Voir le classement » button; the scene otherwise remains indefinitely. Canonical profile
nickname/withdrawal gates admission; the separately gated historical minima import
uses private per-batch backups and conditional rollback. Owner/client guards
apply across every await. No edge points back into progression, Wallet or badges.
Manual marking is forced by the live game-engine injection; proof-audit tooling
retains historical simulation behavior for meaningful non-regression comparisons.

Support projection -> complete current copy + optional bounded checkpoints ->
server-representation byte budget with metadata reserve -> existing support RPC.
No edge to a game writer or original-data cleanup; an unfit current copy fails.

Pending result -> bounded command scheduler -> same-owner clean-session gate ->
owning durable queue's retryable operation -> frozen victory coordinator ->
existing receipt/read-back. Auth/review holds and active writer guards remain.
Victory failure -> fixed incident projection -> optional reporter/support.

Server support case → private audit ownership → reviewed erasure predicate;
erase before loss of attribution, retain shared Auth. Unknown old audit is a
review blocker. No profile/reconciliation dependency is changed.

Retention preview → explicit owner confirmation → bounded technical-only DELETE
under schema/trigger checks and DDL locks. Existing erasure guards remain;
server closure/disable clocks live on the same exported/erasable rows. No
game-state rewrite or scheduled job. `docs/TECHNICAL_RETENTION_RUNBOOK.md`.

Access/portability request → verified operator scope → private SECURITY INVOKER
`lumen_privacy.export_account` → existing policy/review → stable read-only JSON
→ manual third-party review and secure delivery. No public API or Auth export.
Prepared only; see `docs/ACCOUNT_RIGHTS_RUNBOOK.md`.

Account erasure: standalone request page → operator-verified scope → private
`lumen_privacy.review_erasure` / `erase_account` → explicit Lumen relation
policy and write guards. Shared Auth is preserved. Procedure and limits:
`docs/ACCOUNT_DELETION_RUNBOOK.md`; SQL/concurrency coverage: `docs/TESTING.md`.
The published HTML legal pages (`cgv.html`, `mentions-legales.html`,
`confidentialite.html`, owner publication 17/11/2026) and the request page share
only CSS/navigation; they load no Auth/analytics SDK and mutate no game storage. Vendor metadata/source review is in `docs/PRIVACY_PROCESSORS.md`.
Confirmed victory: before-scope projection → existing receipt/outcome → current
scope comparison → one celestial result (global > Adventure > constellation).
Badge additions → owner/catalogue-scoped ephemeral playhead → visible Mon ciel
background. SVG failures return to ordinary actions; rendering/skip/navigation
cannot write rewards. Actual geometry remains owned by the licensed atlas.

#574: explicit account opt-in → live owner → typed read-only profile/checkpoint
projection + bounded incident codes → volatile support queue → separate private
RPC consent/metadata/content transaction. Selected cockpit player → existing
capability → audited authenticated download → local hash check/Blob. Withdrawal
and the existing cron delete only support copies. No edge to any game writer.
Manual preparation → exact filtered preview → explicit confirmation → same
volatile capture/receipt (#776). Analytics reference → live capability → exact
retained case/optional owner match → same audited dossier/hash reader. References
are identifiers, never public credentials; no ChatGPT retrieval channel is added.

Existing-account ownership handoff: verified profile + archived previous attempt
→ one live progress object → `nextCanonicalQuest` (catalogue origin/access)
→ `resumeHydratedCampaignSelection` → existing grid/tutorial initialization.
No completion, reward or wallet mutation is part of selection.

Same-owner idle board → READY/campaign/no-start/empty-cell guard → origin frontier
comparison → exact attempt backup → normal board initialization. Started, replay
and already-correct selections stop before archival or navigation.

Guest first gesture: `ensureAttemptStarted` → start-only performance timestamps →
shared strict `isAttemptStartPerformance` → guest coverage exception only without
acquired facts → verified original profile/attempt archives → existing cloud
installation. No guest timestamp is imported into account reward/cooldown state.

Virgin-browser restore: empty unowned guest cache → exact original backup →
`guestNeedsReconciliation` checks acquired evidence without starter reserve or
current-origin defaults → verified existing cloud → owner-bound installation.
Guest play during hydration is rechecked; genuine spending/acquisitions still
use conservative coverage. No server, receipt or wallet writer changes.

Player-favorable recovery: same-owner hydration refusal → verified originals →
`cloud-profile.js:reconcilePlayerAcquisitions` → expected-account RPC with snapshot
row lock/CAS → positive projection merge and private source archive → independent
read-back → cache and one live UI progress object → mirror verification and flush.
Wallet/daily operations and pending-intent acknowledgement keep their existing
authorities. See the cloud contract for interpretation and release boundaries.

Historical queued recapture: UI `recoverQueuedLegacyReceipt` reads the original
expected-account receipt and current profile through `legacy-command.js`.
`durable-canonical-outbox.js` calls its strict duplicate proof, archives exact
evidence, then retires the original pending copy through the transactional cache.
The cache retires its paired navigation row; no server command is emitted.

Optional story (#532): startup eligibility → first-welcome local presentation
marker → game-screen supplies catalogue-first astronomical SVG → inert overlay
and narrative clock → release/focus on the same actual learning board. Aide replay
uses existing pause, never loadPuzzle/reset or a reward path. Context changes
cancel the presentation; no dependency on cloud readiness or command dispatch.
Explicit story/replay action → intro-music local Web Audio context; presentation
pause/exit → synchronous silence and context close. Audio refusal stays local.

Private QA structure: `scripts/recette-schema.mjs` consumes reviewed structural
metadata, emitting only `lumen_recette` objects plus whitelisted catalogue reads.
The restricted runner owns QA tables/functions; synthetic SQL claims never grant
shared Auth access. Cohort activation is admin-only, with reviewed release digest,
durable activation and a default-closed emergency stop. Guest capability 0 selects
compatibility before mutation. See the [runbook](../CLOUD_RECOVERY_391.md#private-schema-recipe-and-activation-control-24-october-2026).

Historical initialization: game-screen.js supplies original guest bytes and
session guard → cloud-profile.js → guest-claim.js (capture/discovery/receipt) →
private SQL guest_claim_receipts. Existing initialize is used only after an
explicit missing-capability discovery, never after ambiguous command emission.
historical-inventory.js reads cloud field/coverage contracts without mutating them.
rollout-gates.js and its CLI only evaluate operator evidence; sync_cohorts has
no browser writer. No SQL retirement/deletion dependency is introduced.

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

Reviewed recovery: account file choice → captured owner/client →
`approved-device-recovery.js` exact snapshot digests → expected-account restore →
acquisition coverage → verified exportable originals → second cloud read →
local installation and reload. No cloud, attempt, reward or outbox writer.

Quest convergence (#522): catalogue definition → `quest-rules` / `quest-rewards`
→ active UI/onboarding/read view. Numeric reward adapters preserve old IDs.
Victory facts → existing durable canonical outbox → `quest-command` V2 → locked
server ledger/daily/wallet transaction → exact receipt + current profile read →
acknowledgement. Mutable `runPerformance` is separate from immutable first-win
evidence. Cloud restore adopts a covering server V2 summary, never creates one.
Social stable identity uses its own RPC; participation still bypasses campaign
writers. Admin metrics/timeline read stable identity under existing capability.

Installation quota: achievement plan → verified original → failed cache install
→ bounded verified archival → unchanged owner/session/local bytes → one retry.
Wallet receipt recovery → exact coverage predicate → two verified originals
(localStorage/IndexedDB) → unchanged owner/session/local bytes → cache install
→ guarded outbox acknowledgement. Full synchronization still needs server proof.

Guided correction: pointerdown on incorrect Guardian → existing correction and
save → suppress that gesture's compatibility click → next pointerdown releases
suppression immediately. Shared helper also owns long-hold click suppression.

Guardian hold: touch pointer → 500 ms recogniser / movement cancellation → live
cell/attempt/learning guards → normal cell action → existing history, mistake,
assistance and persistence. Pointer identity suppresses a release retargeted to
the pause mask. Moving hands off to exclusion drag; mouse/keyboard keep clicks.

Phase-2 investigation: existing admin capability/RPC → closed timeline projection
→ session/trace episodes → observed transitions, bounded detail alerts, reviewed
report/GitHub composer. Account/client/capability guard rejects stale results and
actions. Export never depends on accounts/profiles or live gameplay objects.

Optional diagnostics (#534): guarded capture → separate bounded queue → Auth and
closed-schema batch → consent-locked private details → existing cockpit guard.
The existing operator cron prunes bounded details/budgets/resolved old health.
No save/receipt/profile dependency or competing live incident/alert algorithm.

Storage maintenance: account diagnostic → aggregate local/IndexedDB/browser
inventory; explicit maintenance → retain recent copies → exact original in
existing IndexedDB recovery store → committed read-back + session/source recheck
→ local removal. Export includes the archive. No profile/RPC/reward mutation.

Achievement backup quota (#536): verified server achievements + unchanged local
profile → shared recovery planner → verified localStorage or IndexedDB original
→ session/owner/local-byte recheck → achievement-only cache installation.
Explicit recovery export reads both IndexedDB snapshot stores. Wallet and full
hydration holds retain their existing authority and release conditions.

Completed quest presentation (#537): confirmed progress + existing availability
decision → completed card/history + explicit replay hold. Renderers never write
the profile or change catalogue, pack, Auth or hydration guards.

Hydration #536: selected verified snapshot → existing reconciliation refusal →
classified wallet/reward/storage diagnostic and safe hold. Final mirror result →
account/client recheck → current-session presentation only. Diagnostic formatting
never supplies proof for a reward merge or wallet acknowledgement.

Session recovery #530: verified server profile → canonical badge coverage →
safe local install or protected partial recovery. Unconfirmed wallet/canonical
operations stay in their durable stores. Classified local failure → account
status and existing `hydration_reconciliation` telemetry (fixed reason only).
No new RPC, Auth configuration or persisted profile field.

Baseline: `bef5f32`. Paths are repository-relative. Consult relevant rows only. `docs/DATA_AND_ARCHITECTURE.md` owns contracts; this file identifies implemented boundaries and effects.

Published schedule (#522): current `access-origins.json` revision →
`catalogue-origin.publishedCatalogueQuests` → `quest-definition.buildQuestDefinitions`
→ canonical grid adapter. Active quest + existing progress →
`quest-view.readQuestView` → board label / attempt telemetry / stable-ID map badge refresh. These reads neither
grant access nor migrate saved rewards; old writers remain in their own domains.

| Boundary | Dependencies / flow | Effects / caution |
|---|---|---|
| Browser dependencies | HTML → local SDK/QR bundles → existing app APIs; inventory → integrity checks; worker → offline public asset copies | Pinned bytes replace CDN execution. Provider APIs and existing Auth/progress storage remain unchanged; SDK/family qualification is separate |
| Privacy / Play readiness | Optional analytics permission → event/session/referral; external account-deletion page → mailto composition only; publisher manifest → readiness report | No provider means no optional analytics. No Auth deletion or game-store clearing. Shared-identity deletion and family/native/Console evidence remain blocked; see privacy/readiness runbooks |
| P0 commands / presentation | Wallet durable intent → expected-account RPC → immutable receipt → account-bound current profile → verified cache → acknowledgement; victory intents → ephemeral `pending-navigation.js` view | Wallet, Canonical and Legacy namespaces remain isolated. Snapshot guards preserve server currency authority; pending navigation cannot serialize rewards. `sync-presentation.js` defers recoverable warnings during celebration; `outbox-health.js` emits bounded private counts, never save payloads |
| Catalogue origin / acquired access | Immutable `content/catalogue/access-origins.json` → `catalogue-origin.js` / `catalogue-access.js` → canonical adapter → map/start/navigation; local creation + guarded profile JSON | Pack ownership remains independent. Server cohort cannot be deleted/relabelled; explicit conflicts hold. Origin metadata never awards completion, changes attempts or invokes reward RPCs |
| Historical command | UI `captureLegacyCommandVictory` → Legacy durable outbox → `legacy-command.js` → locked profile, private rules/receipt/authority and existing daily/mirror RPCs | First accepted command protects legacy reward projection/revision against old snapshots. Guests/explicitly older unmigrated servers use `legacy-victory.js`; no ambiguous fallback |
| Android native updates | Launcher icon → Android task and Play install check → Play Core + `src/android-update-policy.json` → TWA | Play owns track eligibility. The launcher applies the minimum before browser startup. App Links and existing tasks retain the Android Browser Helper flow. |
| Bootstrap | `index.html` → `src/main.js` → `src/ui/game-screen.js` → injected factories | UI owns live progress/board; async callbacks must read current account/model |
| Auth | `src/persistence/cloud.js` → `src/persistence/config.js` + CDN Supabase client; `initLumenCloud` subscribes before confirmation / `getSession` | User, entitlements and capabilities change; deferred restore checks identity. Logout uses local scope. Mail functions are separate from progression RPCs |
| Catalogue | `src/campaign/data.js` / `src/campaign/catalogue.js` + generated JSON → `src/campaign/playable-quests.js` → `src/campaign/canonical-quests.js`; `src/campaign/content.js` supplies packs/access | Distinguish zero-based legacy index, one-based ordinal/RPC puzzle ID and stable canonical ID. `legacyIndex === null` identifies new canonical content |
| Constellation facts | Catalogue ID → shared facts → Mon ciel dialog and generated public guide | Read-only and independent of Adventure access; no player state or remote data required |
| Campaign presentation | Canonical membership + existing legacy/canonical completion and badge records → `canonicalScopeProgress`, `canonicalCampaignComplete`, `canonicalQuestMilestone` → sky cards, banners and victory/endgame UI | Read-only projection; astronomical geometry never supplies a quest total. Historical reward calculations and saved balances remain unchanged |
| Access/UI | `src/campaign/content.js`: `hasPackAccess` → `contentMapModel`; `src/campaign/canonical-quests.js`: `unlockedAdventureProgress`; `src/campaign/playable-navigation.js` → UI / `src/ui/sky-navigation.js` | Entitlements, solved membership, started non-challenge attempt and `legacyAdventureAccess` affect access. `sky-navigation.selectedConstellation()` supplies the stable viewed ID to the shared game-screen quest-card renderer. Browsing cannot mutate progress; visible totals include accessible adventures |
| Legacy win | `src/game/engine.js` + `src/game/attempt-engine.js` → UI `celebrateSuccess` → `src/campaign/progression.js` / `src/campaign/performance.js` → local save + scheduled snapshot flush/mirror | Completion, performance, currency and daily effects share orchestration. `cloudSavePuzzle` / `verifyLegacyProgressMirror` in `src/persistence/cloud.js` use numeric legacy RPCs |
| Canonical win | `canonical-command.js`: `loadCommittedCanonicalAttempt` reads an exact receipt/current projection; durable outbox `archiveRecreatedCapture` preserves recognized regenerated evidence before retirement. Verified hydration wakes the same-owner/run validator via UI `resumeCanonicalVictoryAfterHydration`; UI `celebrateCanonicalSuccess` → `src/persistence/canonical-outbox.js` → `commitCanonicalVictoryViaLedger` in `src/persistence/canonical-progress.js` → `lumen_commit_canonical_victory` → `loadVerifiedProfile` | Intent before network; requested badges must be present on read-back before acknowledgement. Retain intent on ambiguous failure; install acknowledged profile, never send canonical IDs as legacy puzzle numbers |
| Ledger | `supabase/migrations/20261015_canonical_reward_ledger.sql` + `supabase/migrations/20261017033619_canonical_replay_badges.sql` | Allowlist and `lumen.canonical_reward_events` govern canonical grants; replay upgrades badges without duplicate first rewards. Migration presence does not prove live deployment |
| Command receipts | V2 outbox/gameplay ID → `canonical-progress.js` → `canonical-command.js` → read-only capability → `lumen_commit_canonical_command` → private `lumen_commands` receipt + existing ledger → receipt lookup and current profile read-back | Same account/profile lock; exact evidence required for reused ID; no fallback after ambiguous command; auth/attempt rechecked after capability await. V1/verified old-server compatibility retained, production migration is separate |
| Full profile | UI `afterAuthCloudSync` / `flushCloudProfile` → `src/persistence/cloud-profile.js` → restore, backup, CAS, read-back | Baseline/dirty/ready flags gate writes; preserve both sides before installation. `reconcileCompatibleCloudProfiles` keeps the verified Wallet projection and uses the legacy cumulative maximum for `xp` and `skyScore`. Divergent historical Wallet evidence stays in recovery. |
| Snapshot protection | `supabase/migrations/20261010_lumen_cloud_first_cas.sql`, `supabase/migrations/20261017180841_protect_canonical_snapshot.sql` → `lumen.profile_snapshots` | CAS rejects changed baseline; trigger rejects destructive canonical replacement via backup/CAS. Spends/revocations are distinct from monotonic achievements |
| Local recovery | `src/persistence/local.js`, `src/persistence/cloud-profile.js`, UI `preserveUnsyncedCloudProgress` / `exportLumenRecoveryBundle` | `lumenProgressV1`, recovery keys, `lumenUnsyncedCloudBackupV1:` / `lumenUnsyncedCloudBackupV2:`; quota fallback to IndexedDB `lumen-unsynced-checkpoints`. Exports contain sensitive saves: keep out of chat/logs |
| Reconnect/resume | UI `retryPendingCloudWriteOnReconnect`, `retryPendingCanonicalOutboxOnReconnect`; online/focus/visible-page handlers | Snapshot retry and account-scoped replay are separate. `lumenCanonicalVictoryOutboxV1:` intents persist until acknowledgement; never replay another account's intent |
| PWA | `sw.js`: network-only navigation (`cache: no-store`), other GETs network-first/cache fallback | Install caches manifest/icons, not a complete offline app. Open-board persistence does not prove cold offline navigation; external Supabase/font dependencies remain relevant |
| Challenges | URL → UI `bootstrapSocialChallenge` → `src/campaign/canonical-challenges.js` → `src/campaign/social-challenge.js` RPCs → `src/game/attempt-engine.js` | Separate completion path; one attempt with resume; no campaign badges/stars/daily/unlocks. Hide reference until terminal state |
| Daily | `src/persistence/cloud.js` daily/engagement RPCs → `src/persistence/daily-hydration.js` → profile hydration | Daily read failure can block hydration even when primary profile loaded; inspect stage first |
| Observability | UI `recordCloudDiagnostic` → bounded history, health counters, `lumen_record_sync_health`; `src/analytics/events.js` is separate | Independent best-effort channels, not acknowledgement. Server incidents: `supabase/migrations/20261017181513_sync_health_incident_tracking.sql` |

Legacy/canonical coexistence and conservative recovery do not mean every reward already has server transaction authority. Read the cloud contract before changing either path.


Historical counter-only snapshot updates use the existing profile/CAS boundary
and private authority trigger; `20261020084328_legacy_attempt_counter_metadata.sql`
allows monotonic attempts while retaining exact command-owned reward evidence.
The owning compatibility/rollback contract is DATA_AND_ARCHITECTURE, with
client/SQL/concurrency coverage in TESTING. No new public RPC or writer exists.


Canonical start-state isolation: the UI passes the registered same-owner active
canonical attempt and verified cloud profile to `archiveCanonicalStartMetadata`
in cloud-profile.js. Exact cooldown-only numeric pollution is archived in the
existing recovery stores before a single reload; uncertain/earned data is never
removed. The real start renderer and victory capture share the active stable
quest; the dormant numeric index must not supply canonical start-performance
or finale identity.

Catalogue completion: `remaining-adventures.json` (configuration) → `content.js`
(packs/constellations) + `access-origins.json` revision 4 → `canonical-quests.js`
(committed proof-audited grids) → existing navigation, rewards and cloud commands.
`celestial-progress.js` selects one quest/badge crossing; `game-screen.js` renders
it through the existing celestial celebration. No new progression writer.


### #629 / #632 / #627

`game-screen.js` importe `drag-grid-path.js` et projette `celestialScope` vers `sky-navigation.js`. Le repli réseau conserve les outboxes Wallet, les verrous et les reçus existants. Aucune dépendance externe ajoutée.

Review/store #784/#786: canonical neighbour → existing map access guard → saved
review model → generation-guarded ranking/record reads. The gesture never enters
persistence or starts a board. Offer counts join delivered canonical grids with
current pack accessibility and the real-sky product scope; entitlement loading
keeps counts unknown. No purchase/restore or server contract changes.

Native seasonal presentation (#1056/#1057/#1064): static campaign/seasonal-events.js -> game labels and private push title; same module -> initial-grid creative -> dated OG pages + native post plan -> Metricool CSV. Marketing Studio imports the pinned native module. No reverse dependency from Metricool, no new profile field, query or competition.

## Cockpit Central (#1213)

Existing Supabase session -> internal capability -> private `lumen_cockpit` projections -> desktop views. Premium writes additionally require `premium_grants_write` and use the existing grants and journal. Existing monitors -> source-labelled probe history. See [contract](../COCKPIT_CENTRAL_1213.md).

## Contrôle des dépendances (#1469)

`npm run structure:check` refuse tout nouveau cycle d'imports dans `src/` et donne son chemin exact.
Référence du 29/12/2026 : aucun cycle. Exceptions et limites : [CODE_HEALTH_1456](../CODE_HEALTH_1456.md).
