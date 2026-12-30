# Verified historical causes

## Release #1062 — historical PR base blocked a reviewed squash

The reviewed head and merged main had identical trees, and all required CI jobs
passed. GitHub retained the opening base c1914936 while the actual main parent
was bbd8b7b0; the verifier rejected that legitimate advancement. The new regression
fails before the fix and permits it only with identical merged/tested trees and
proof that main contains the historical base and the tested head contains main.
Wrong parents, divergent or missing ancestry, missing trees and failed jobs stay
blocked. Windows runs the pure gate tests; disposable Linux publication tests
still run in CI. No player, Supabase, app or marketing behavior changes.

#974 mobile expansion: the full-list request started at offset 0 after rendering
the first three entries as a podium, so those entries appeared twice. Regression
tests fail against the previous controller and pass when expansion starts after
the cached podium. Collapsing/reopening keeps loaded pages without new reads;
real-DOM mobile coverage retains personal highlighting and three podium colors.
The concurrent owner decision changes general rankings to adventure-only and
20/50/30; that is a product evolution, separate from the duplicated-row defect.

Analytics #708, reproduced at `d4d914b`: the collector permission defaults off
and the UI supplies no provider, so a successful empty RPC was rendered as zero
player activity. Receipt-only activity is independent evidence. Node regressions
also reproduce idle sessions never renewing, valid large diagnostic totals
becoming zero and equivalent version spellings staying split. Disposable SQL
regressions cover explicit owners sharing a browser, paired completion events,
WAU cut by the selected day, and missing/mixed grid revisions. See the existing
PRODUCT_ANALYTICS and TESTING contracts for units and limits.

Sky return after a canonical board, reproduced at `4657ab7`: the default map
opener used a dormant legacy index; even explicit constellation destinations
could lose to an earlier pack's numeric match because the renderer mixed the
two searches pack by pack. Node and real-browser regressions fail before the
correction. The active stable constellation now supplies default returns, and
explicit constellation resolution wins globally before legacy fallback.
All nine Adventures, replay/victory, previous browsing and last-page selection
are covered without progression/reward/attempt identity changes.

Explicit quest reset backup quota, reproduced at production baseline
`53b482a` (#640 follow-up): the synchronous reset installer writes its only
original copy into Web Storage. A native quota refusal keeps every grid behind
the hydration hold even with working IndexedDB. `cloud-reset-browser-tests.mjs`
is RED on that baseline and GREEN with the durable recovery installer, exact
original read-back, reload and real grid opening. Unit regressions also retain
session/owner/newer-cache guards and both-stores-unavailable refusal. This
incident journal confirms `QuotaExceededError` at `canonical_start_recovery`
while IndexedDB is available, matching this reproduced failure path.

Historical pending receipt chronology (reproduced on e5393fe, 6 November 2026):
an older slower captured intention was covered by a better exact server receipt,
with identical non-time facts and covered badges/attempts. The Legacy predicate
rejected it solely by capture date. Two business regressions fail before the
correction; receipt dominance now permits verified archival independent of date
ordering. Earlier better claims and changed flags still fail closed. Original
bytes/receipt are archived before retirement; no command, reward or profile write.
See canonical-durable-outbox-tests and the real UI historical recovery test.

Support capture preparation on advanced accounts (6 November 2026): a complete
current catalogue plus two checkpoints reproduces SUPPORT_SIZE before transport.
The initial validator also accepts compact JSON that the existing SQL jsonb text
limit refuses. Two business regressions fail on 8e84d57 before correction.
Capture now preserves the complete current projection and fits only optional
checkpoints within a matching server-representation budget and metadata reserve.
Original saves and all pending intentions stay unchanged. See support-tests and
disposable fixtures/support.sql; this is not proof of a real phone upload.

Pending result retry stalls (reproduced on 725e1c3, 6 November 2026): canonical
background readiness rejects the still-open canonical quest; historical retry
calls the coordinator while its pending-result guard returns immediately. Three
business regressions fail before the correction. The scheduler now retries the
displayed durable operation through a clean-session foreground route, keeping
outbox holds and immutable evidence. A fourth failing regression demonstrates
that victory failures were absent from shared incident mapping; existing fixed
codes now cover them. See `cloud-pending-victory-tests.mjs`; no live player
recovery is inferred from these simulations.

Historical pending copy after an acknowledged run: a synthetic regression on
`3496069` fails with a `22023`-paused later capture even though its original
receipt and current profile are available. Canonical outboxes already had an
archival path, but historical replay skipped all review holds. Historical replay
now permits receipt-only inspection of this specific hold and archives an exact
later copy only under the strict data-contract proof. See
`canonical-durable-outbox-tests.mjs`; device acceptance remains separate.

Small, evidence-based register, verified from Git diffs at `bef5f32`. These are historical fixes, not diagnoses of current player incidents. Add an entry only with a concrete causal diff/reproduction and a GitHub reference; do not infer causes from issue titles. Tests below exist; execution status belongs to the PR/report that ran them.

| Symptom | Confirmed cause / fix evidence | Module | GitHub reference | Associated existing test |
|---|---|---|---|---|
| Tutorial help cannot be clicked at 360x640 | Browser trace reproduced help at y=-49 and board at y=118 before scrollIntoView, then y=5/y=172 while the fixed coach stayed at y=14. Reserving header clearance alone did not handle that 54px scroll. Compact placement now uses the board wrapper's coordinate space and preserves header/focus clearance, moving immediately with the board; no pointer/focus assertions were changed | `game-screen.js`: `positionLearningCoach` | [PR #526](https://github.com/Anuponk/lumen/pull/526) | `learning-coach-placement-tests.mjs` geometry/scroll regression, original `ux-cleanup-tests.mjs` pointer/focus checks |
| A brief border touch reaches an adjacent row as the speed countdown appears | On `3fd1efb`, toggling the actual countdown changes the board's Y coordinate by 16.125 px at 390 px. Native event traces show the adjacent-row target; the deterministic geometry assertion is RED. Reserving the hidden countdown's space makes geometry and 216 native taps GREEN | `styles.css`, `clock()` visibility | [Issue #548](https://github.com/Anuponk/lumen/issues/548) | `touch-input-browser.mjs` geometry across five widths and native border taps |
| Restored achievements cannot be installed although IndexedDB is available | On `6f1e15f`, the preserved original succeeds but a larger achievement cache throws quota. Verified bounded archival of older local copies makes one retry succeed; aborted commits and changed session/owner/local bytes preserve the hold. Wallet backup-only quota separately requires durable originals before exact receipt-covered replacement | `cloud-profile.js`, `wallet-command.js`, `storage-maintenance.js` | [Issue #536](https://github.com/Anuponk/lumen/issues/536), [#537](https://github.com/Anuponk/lumen/issues/537) | `storage-maintenance-tests.mjs`, `cloud-wallet-quota-recovery-tests.mjs`, native account quota fixture |
| Valid taps disappear briefly after guided correction | On `cf9ec95`, correcting the offending Guardian sets a board-wide 700 ms click guard. Native touch RED leaves the next unrelated cell at 0 instead of 1; gesture-scoped compatibility-click suppression makes that same test GREEN. This confirms one path, not all behavior on Rachel's physical Android | `game-screen.js`, `gesture-click-suppression.js` | [Issue #548](https://github.com/Anuponk/lumen/issues/548), #531 | `guided-undo-browser.mjs`, `touch-input-browser.mjs` |
| Storage refusal claims the whole device is full; historical local backups have no maintenance path | On `f47d899`, the actual status formatter claims device saturation without a disk measurement. Diagnostics already rotate at 40 entries, while distinct recovery/checkpoint originals accumulate. Aggregate inventory and explicit committed/read-back archival retain recent local copies and all original evidence; no physical-device cause is inferred | `storage-maintenance.js`, account diagnostic/maintenance/export in `game-screen.js` | Follow-up to #536/#391 and PR #543 | `storage-maintenance-tests.mjs`, account browser touch flow, native quota fixture |
| Achievement restore refuses a full backup even when the updated cache fits | On `ec0a215`, synthetic backup-only quota fails before installation; the synchronous path has no alternate backup store. Durable recovery reuses the same achievement planner and the existing verified IndexedDB snapshot fallback. Full storage and wallet/reward conflicts remain holds; the affected phone is not verified | `cloud-profile.js`, hydration/export in `game-screen.js` | [Issue #536](https://github.com/Anuponk/lumen/issues/536), #537/#391 | `cloud-achievements-quota-recovery-tests.mjs`, `quota-recovery-browser.mjs` |
| Completed canonical card loses its completion label during a sync hold | RED actual-renderer tests show title/aria overwritten by the sync reason and catalogue history styled `done locked`. Keep completion alongside the reason and show a visible detail explanation; replay authorization remains unchanged. Loutre's real profile state is unproven | `game-screen.js` | [Issue #537](https://github.com/Anuponk/lumen/issues/537), #470/#391/#536 | `campaign-presentation-tests.mjs`, `catalogue-access-tests.mjs`, `completed-quest-hold-browser.mjs` |
| Known wallet refusal becomes generic; obsolete hydration reports after final mirror await | RED production-hook fixtures prove a discarded wallet reason and four late account/client mirror continuations. Retain classified refusal and recheck captured session after await; reward guards remain unchanged. Rachel's precise reward divergence is still unproven | `cloud-profile.js`, `game-screen.js` | [Issue #536](https://github.com/Anuponk/lumen/issues/536), #391/#530 | `cloud-achievements-session-recovery-tests.mjs`, `cloud-hydration-mirror-session-tests.mjs`; [report](../validation/2026-10-23-hydration-536.md) |
| Canonical badge replay blocks coverage/partial recovery after session restoration | Two red tests on `d5d7484`: exact canonical entry equality rejected a server badge addition despite identical stars/performance. Recognized badge superset coverage removes that false conflict; mutable wallet and contradictory evidence still hold. This does not diagnose the affected phone's unknown profiles | `cloud-profile.js`, hydration/status in `game-screen.js` | [Issue #530](https://github.com/Anuponk/lumen/issues/530) | `cloud-achievements-session-recovery-tests.mjs`, `cloud-diagnostics-tests.mjs`; [report](../validation/2026-10-22-achievement-recovery-530.md) |
| Real stars or quest marks missing from mobile detail; generated detail shows no drawing | Browser reproduced detail SVG below the viewport at 320x568 because its mobile height/flex basis was fixed to 190px. Generated entries also took the text-summary branch despite having a verified atlas. Responsive detail fitting and the common verified drawing fix these two presentation paths; all 88 source figures already matched | `styles.css`, `game-screen.js` | [Issue #508](https://github.com/Anuponk/lumen/issues/508), [Issue #504](https://github.com/Anuponk/lumen/issues/504) | `astronomical-rendering-browser.mjs`, `astronomical-fidelity-tests.mjs` |
| Badges label clipped on small Mon ciel cards | Fixed-height drawing consumed text space; actual text-range regression reproduced 7px overflow. Grid reserves all three text rows first, with compact gaps on short screens | `src/ui/styles.css` | [Issue #475](https://github.com/Anuponk/lumen/issues/475) | `sky-navigation-browser-tests.mjs` |
| Bouvier finale actions below the viewport | Existing board budgets omitted visible finale copy and wrapped action height. Browser reproduced buttons below 568px; measured banner/complete stack fitting includes safe-area changes | `game-screen.js`, `styles.css` | [Issue #315](https://github.com/Anuponk/lumen/issues/315) | `finale-responsive-browser.mjs` |
| A quest success can add no new astronomical point; detail total differs from overview | Legacy detail used 9 slots where canonical overview has 10. Canonical detail fixes the count; #512 gold counters were later rejected. The accepted #504 presentation lights real stars first and adds only the shortfall as unlinked secondary lights; large figures have no decoration | `astronomical-reference-svg.js`, `quest-secondary-stars.js`, `sky-navigation.js`, `game-screen.js` | [Issue #504](https://github.com/Anuponk/lumen/issues/504) | `quest-secondary-stars-tests.mjs`, sky-navigation browser |
| Entirely new constellations locked in a historically completed adventure | Catch-up required local legacy quests, so an empty historical group always failed; earlier additions held the global frontier. The A/B regression failed before correction. Frozen catalogue origins distinguish old acquired access from normal new-player sequencing | `catalogue-access.js`, `catalogue-origin.js`, canonical adapter and UI | [Issue #470](https://github.com/Anuponk/lumen/issues/470) | `scripts/catalogue-access-tests.mjs`, `scripts/catalogue-compatibility-tests.mjs`, historical scenario in `scripts/canonical-replay-browser-tests.mjs` |
| Compatible device profiles blocked on performance qualification metadata | Qualification timestamps/day were compared like immutable reward/run evidence. Diff introduces deterministic latest-valid qualification merge and checks that remote coverage retains it; balances and earned awards are not replayed | `src/persistence/cloud-profile.js`: `mergeQualificationMetadata`, `reconcileCompatibleCloudProfiles`, `cloudSafelyCoversLocal` | [PR #465](https://github.com/Anuponk/lumen/pull/465), [causal diff 41edffe](https://github.com/Anuponk/lumen/commit/41edffe35c092aec4ca9b6583151c6bdf9aef16e) | `scripts/performance-qualification-merge-tests.mjs` |
| Canonical replay badge could be treated as saved despite absent requested badges | Ledger transport accepted a read-back containing `solved` alone, including after ambiguous RPC failure. Diff requires all earned badges on both acknowledgement paths; replay SQL/client coverage protects badge upgrades without duplicating first-completion rewards | `src/persistence/canonical-progress.js`: `commitCanonicalVictoryViaLedger`; `supabase/migrations/20261017033619_canonical_replay_badges.sql` | [Issue #453](https://github.com/Anuponk/lumen/issues/453), [causal diff 7614980](https://github.com/Anuponk/lumen/commit/7614980a8e93fc5561a6f305d7d51572bf623bc7) | `scripts/canonical-ledger-client-tests.mjs`, `scripts/fixtures/canonical-ledger-replay.sql` |
| Victory progress denominator included inaccessible adventures | Prior campaign view lacked a filtered accessible-progress projection. Diff adds `unlockedAdventureProgress`, filtering packs via `hasPackAccess` and counting distinct solved legacy/canonical quests within them | `src/campaign/canonical-quests.js`: `unlockedAdventureProgress` | [PR #362](https://github.com/Anuponk/lumen/pull/362), [causal diff d2b70d3](https://github.com/Anuponk/lumen/commit/d2b70d31fcfd9821917abf6356fb7f30ddbbba7e) | `scripts/unlocked-adventure-progress.test.mjs` (current baseline failure detailed in `docs/architecture/test-map.md`) |

For a different locked-content symptom, use the access route in `docs/architecture/debugging-guide.md` and confirm evidence before applying the same diagnosis.


Canonical start isolation, reproduced against `d10d410`: `ensureAttemptStarted`
stamped a cooldown-only numeric performance while a new stable-ID board was
active, and `renderXP` rendered the dormant legacy finale. Exact metadata-only
archival preserves both originals and the current attempt; new canonical starts
and banners stay isolated. A separate real-render regression reproduces duplicate
async victory capture with differing elapsed time. `campaign-resume-tests.mjs`,
`canonical-outbox-recovery-tests.mjs` and the authenticated Dauphin browser flow
cover prevention, conservative local recovery and one acknowledged grant. This
is not blanket repair of unknown reward conflicts or proof of live-phone recovery.

## Solved canonical board renders before Auth (`63939b8` follow-up)

Phone build 476 showed `canonical_start_metadata_archived`, `hydration_ready`
and `flush_success`, but a restored solved board produced
`canonical_victory_failed` at `context` before every INITIAL_SESSION.
The renderer tried to capture while `lumenUser` was still null; verified
hydration never retriggered the board validator. VM regression reproduces the
false capture failure; the mobile browser fixture covers a solved board cold
reload with delayed Auth and a single acknowledged grant. Defer the premature
capture, then wake the ordinary validator after full hydration with exact
owner/client/quest/attempt/reset guards. Preserve the board, attempt, outbox
and all reward authority. Live phone confirmation remains outstanding.

## Already committed canonical attempt recreated (`a007a70` follow-up)

Build 477 resumed the solved board after hydration but failed at `command`.
Read-only production checks found the original Dauphin receipt and one reward
event, saved completion and all requested badges. Bounded PostgreSQL logs for
the reported interval contained `operation evidence changed`. The completed
board had outlived local acknowledgement and recreated that operation with a
later elapsed time. Preserve immutable server rejection; recover the exact
receipt plus current projection before another command, and archive only the
strictly recognized later capture before retiring it. Node/browser regressions
retain refusal of better timing/new badges/unknown evidence and verify one grant.
No production player data was modified during investigation or correction.

## Previous-quest pending notice and hidden canonical rewards (`6b765bd`)

Build 479 diagnostic showed healthy profile flushes but one persistent canonical
outbox entry; the player had advanced into Dauphin. Exact-receipt recovery was
only wired to celebration of the active quest; queued replay skipped every
review hold. Regression reproduces a previous-quest `22023` hold and adds the
existing proof/archive path to startup/replay without another command or board
mutation. Other holds and unproven evidence remain. Independently, canonical
celebration explicitly hid `successRewards`; its browser visibility regression
fails before the fix. Reuse the animated reward renderer with confirmed badges
and the pre-operation owned badges. No eligibility, reward rule or SQL change.

## Healthy sync hidden by nickname (`9efabe0` follow-up)

The phone showed only the nickname above a permanently available diagnostic
with historical events. The healthy branch used nickname OR sync verdict.
A regression on the real menu renderer fails for a healthy named account.
Keep the nickname plus an explicit success verdict, guard busy/dirty/offline/
failure/pending states, and mirror current status into an accessible diagnostic
summary with historical-log explanation. No auth/persistence/reward rule changes.


## Dauphin detail also displays Grand Chien (`7541836` follow-up)

The authenticated mobile browser regression reproduces Mon ciel -> Dauphin:
all three legacy detail panels still have rendered rectangles despite `hidden`.
Their author-level grid/flex CSS overrides the browser hidden default, so the
old Grand Chien cards and stars appear alongside the canonical quest list.
Enforce hidden direct children within map detail. The regression checks actual
visibility, exact canonical membership, refresh, overview, return to Grand Chien,
and unchanged board/progression/attempt. No quest identity, reward or save changes.
Onboarding impact: no new destination or gesture; the existing Mon ciel tour
and legacy badge/star panels remain visible for their intended constellation.


## Canonical constellation detail bypasses normal formatting (`bca5ef3` follow-up)

Hiding the dormant Grand Chien panels exposed the separate unstyled canonical
list. It lacked the normal two-row quest grid, earned badge slots, badge legend
and constellation card. A browser regression fails against that release.
Remove the parallel list renderer: the game screen resolves the selected stable
constellation ID into the existing card renderer, preserving availability,
replay and launch behavior. Canonical-only star cards use the licensed atlas and
completed canonical quests; the legacy cooldown timer must skip those cards.
Mobile/desktop tests compare geometry against Grand Chien and verify live earned
badges after a timer tick without changing the active attempt. Desktop card width
is capped because visual inspection also found the shared layout clipped the star
card. Screenshots are inspected locally; no production player save is used.
Onboarding impact: the same quest, badge and sky panels remain the tutorial's
existing targets. No rule, unlock, reward or gesture changes.

CI also exposed a fixture race after account switch: signed-in controls can appear
before profile readiness. The scenario now awaits the explicit synchronized
verdict before selecting a canonical quest, retaining the access checks.


## End-of-grid save retry reuses a blocked baseline (`0a8076e` follow-up)

The pending historical-victory button called the victory coordinator again,
whereas the account menu resumed durable queues and requested fresh hydration.
A not-ready or stale baseline therefore remained blocked through the board
button. Two new client regressions fail against the pre-fix coordinator. Route
only a confirmed durable capture through the account retry path, with owner,
client and frozen attempt/reset guards; retain local-capture retry otherwise.
The browser regression checks exact operation facts and one additional receipt
across reload on mobile and desktop. Its fixture must preserve simulated server
receipts across reload and use the actually accessible quest, keeping existing
partial-recovery and access assertions. No SQL/profile schema or reward rule
changes; unknown/divergent progress remains protected.
Onboarding impact: no new terminology, gesture, destination or badge rule; the
existing save-retry action now uses the account menu's recovery mechanism.


Validation also reproduced a pre-existing 3px app overflow at 375x667 against
both `0a8076e` and the retry change. The existing small-portrait board reservation
left insufficient space for the full stack and bottom inset. Increase that
reservation by 8px without reducing action fonts or touch controls; retain the
same seven-viewport, square-grid, tap/drag and overflow assertions. Overflow
failures now include control bounds for diagnosis. UX contract reviewed: no
onboarding, gesture, eligibility or navigation change.

## Canonical cards, finale and prior badges (`7a9220e` follow-up)

Four UI regressions reproduce against the parent: canonical-only sky cards read
zero historical lit slots and no drawing count; Grand Chien's old numeric final
is only 8/10 in its expanded constellation; the numeric endpoint can announce
global completion while canonical quests remain unplayed; the victory panel
omits an acknowledged Rapidité when it was already held before the attempt.
`campaign-presentation-tests.mjs` runs those actual adapters/renderers red before
the correction. Canonical stable membership now owns presentation totals,
milestone position and nonempty completion. Prior awards remain visible with an
explicit label, without changing same-run qualification or reward persistence.

Antlia being playable with unfinished preceding additions is not itself a bug:
the acquired-access contract preserves a historical frontier. The real-catalogue
access regression checks that case and the distinct current-cohort refusal,
including serialization and unchanged rewards. Device-specific recovery remains
separate from these synthetic/browser proofs. The prepared cohort migration
`20261018200805_catalogue_origin_access.sql` is a separate server release step;
its presence in Git is not deployment evidence.


## Victory challenges and mobile Adventure rail (#511/#514, baseline `af596de`)

Canonical-only victories explicitly hid sharing while the existing social RPC
only supports historical numeric identities. The agreed scope preserves that
limit and displays a disabled action plus its reason. A real browser assertion
failed before the explanation was added. Historical first victories remain
eligible with or without Mastery; Mastery only changes emphasis. A solved old
quest with no performance metadata reproduced a false first-play classification:
completion evidence now excludes that replay. The six-case real-renderer matrix
and mobile/desktop challenge flow protect eligibility, exact grid identity,
single pending creation, URL reuse and unchanged confirmed rewards.
A further mobile/desktop reproduction showed that the unified Share handler
consumed a pending Adventure completion before opening sharing. Sharing now
opens above the victory without routing away; Next still presents the pending
Adventure celebration after the sharing dialog is closed.

The Adventure renderer replaced its buttons on each selection, losing keyboard
focus; preserving only scrollLeft also left a selected partial chip clipped. The
new browser regression failed on focus retention before correction. Rendering
now restores focus and reveals the selected chip within the rail. Focus movement
also reveals chips; Arrow/Home/End handling follows direction and long labels
wrap. Rail gestures remain separate from constellation pagination and page scroll.

Antlia (#513) is already drawn by #517: `renderMap` delegates every verified
figure, including generated entries, to the common astronomical SVG. Its two
HIP points and one segment are authentic. Empty, partial (seven) and complete
fixtures for Antlia, Delphinus and Orion preserve source geometry and all earned
lights; no extra astronomical points or save repair is needed. The partial
Antlia screenshot is distinct from the prior all-complete atlas audit.

The user confirmed the affected-phone Grand Chien/Dauphin start/reload recipe
for #470 on 22 October 2026. That is user-reported physical validation; the
phone's version was not supplied. Automated access/resume fixtures remain
separate evidence. No player save, entitlement, migration or storage purge is
part of this follow-up.


### #629 / #632 / #627 — fix/offline-hints-drag-adventure-mastery

Les événements espacés ne marquaient que les extrémités (RED gestionnaire réel) ; interpolation des segments, mêmes cellules DOM. Le rôle exact du scintillement sur le téléphone signalé reste à confirmer. Le repli d’aide dépendait uniquement du drapeau hors ligne : une panne transport avec `onLine=true` refusait une réservation vérifiée (RED UI). Une restauration interrompue pouvait omettre les réservations du compteur. Le dernier badge d’aventure ne déclenchait aucune scène (RED transition) ; il a désormais sa priorité sans écrire de progression.

### #700 — victoires canoniques bloquées « en attente » alors que le serveur les a enregistrées

Depuis le chrono officiel (#653, `88bc227`), chaque requête V2 contient `facts.timing` (vérifié en base : 100 % des reçus `canonical_receipts` depuis le 12/11/2026). L'archivage d'une capture déjà acceptée par le serveur (`archiveRecreatedCapture`) exigeait encore l'ensemble exact des huit champs historiques : toute victoire relancée après un commit serveur non acquitté localement échouait en `CAPTURE_V2_PROOF_UNCONFIRMED` et restait indéfiniment en attente, sans perte côté cloud. Le chemin legacy acceptait déjà `timing`. Correction : `timing` est admis et doit être identique au reçu (`sameCloudProfile`), comme pour legacy ; aucune autre règle de preuve n'est assouplie. Les codes `CAPTURE_*` (#702) étaient en outre réduits à `UNKNOWN` par `classifyCanonicalRecoveryError` ; ils sont désormais transmis au diagnostic, toujours en `retry` (jamais de pause). Régressions : `scripts/canonical-durable-outbox-tests.mjs` (RED avant correction).

### #698 / #697 — chrono qui défile après la victoire et attente silencieuse en 4G

Le temps officiel était capturé à la détection, mais `clearInterval(timer)` n'intervenait qu'après la confirmation serveur (canonique) : le chrono visible défilait pendant les allers-retours réseau. RED : `victory-clock-freeze-tests.mjs`. Désormais `freezeVictoryClock()` fige affichage et secondes capturées à la détection locale. En réseau lent, la carte « victoire en attente » durable s'affiche après 2,5 s au lieu d'attendre l'échec, puis devient la célébration confirmée. Les erreurs de transport sans code (`Failed to fetch`, `Load failed`) sont étiquetées `CLOUD_NETWORK` et non plus `CLOUD_WRITE_REFUSED` (constat incident #700).

### #682 (périmètre I) / #699 / #706 — ancienne carte de victoire en attente et étoile grisée

Cause #699 confirmée dans le code : `presentPendingVictory` remplissait et affichait encore l'ancienne carte `successOverlay` (« Quête résolue ! », badges masqués), alors que la victoire confirmée passe par l'écran unique `skyReveal` (#686). Toute victoire lente, hors ligne ou en échec de commit montrait donc l'ancienne modale. Correction : le mode « en attente » de `showSkyReveal`, puis la confirmation sur place (`pendingRevealOpen`). Cause #706 : `rewardSlots` ne marquait l'étoile obtenue que si `stars>0`, or le jeu passe `0` pour un rejeu ou une victoire récupérée. Désormais l'étoile d'une quête accomplie est « déjà obtenue ». Régressions : `victory-celebration-tests`, `gameplay-domain-tests`, `victory-pending-browser-tests`.

### #711 — changement de compte impossible sur le téléphone (quota local saturé)

Cause confirmée par la télémétrie de #716 (`lumen_sync_health`, 15/11/2026, version `1fa966d`) : chaque échec d'hydratation des comptes B et d'un autre compte remontait `reason=storage_quota`, étape `owner_backup`. Chaque changement de compte écrivait une copie complète du profil précédent dans une nouvelle clé `lumenBeforeAccountSwitch_<time>`, jamais supprimée : après de nombreux allers-retours A↔B, le quota localStorage du téléphone était plein et tout nouveau changement échouait (non reproduit dans un Chrome neuf). RED : `account-switch-browser-tests.mjs` sature le quota avec d'anciennes copies ; l'ancien code ne connecte jamais A. Correction : les copies passent par `preserveRecoverySnapshot` (copie identique réutilisée, sinon copie vérifiée dans IndexedDB `lumenCloudRecoveryV1`), sans jamais supprimer d'anciennes copies ; avec un quota plein, le profil cloud vérifié tourne en mémoire (contrat #391). Le bouton « Diagnostic » de l'écran d'attente ouvrait le menu Compte, situé sous l'écran d'attente : le rapport s'affiche désormais dans la carte elle-même.

### #705 — écran de maîtrise : défilement et classement absent avec le podium

Constat propriétaire (téléphone ~412×915, aperçu admin) : défilement et « Pas encore classé ». Cause reproduite : `previewAdventureMastery` ne remplissait pas le bloc de performance et reprenait l'état laissé par une revue de quête (phrase `NO_OFFICIAL_TIME` en 22 px sur 5 lignes, classement figé, podium vide de 164 px) ; bloc à 385 px, défilement de 19 à 190 px selon la taille. Par ailleurs la règle compacte `height:140px` du podium sous 700 px était annulée par `min-height:164px`, donc même une vraie victoire classée débordait en 360×640. Correction : `fillSavedPerformance` partagé avec la revue (temps, badges, vrai classement), `setVictoryTime` réduit une phrase, règles compactes du podium pour l'écran de maîtrise. RED/GREEN : `admin-preview-browser-tests.mjs` (3 tailles, état résiduel, podium).

### #711 (suite) — écran « Tu es déconnecté » inerte sur un compte en plein tutoriel

Constat propriétaire (iPhone et Android, après chargement réussi de B) : B était dans le tutoriel de la quête 1 ; après déconnexion, « Se connecter » et « Créer un compte » ne réagissaient plus. Cause reproduite : `handleLearningTap` (écouteur `click` en capture sur `document`) bloque tout tap hors d'une liste blanche tant que l'apprentissage scénarisé est actif ; les écrans plein écran `#signedOutScreen`, `#accountSwitchHold`, `#mandatoryNickname` et `#erasedAccountNotice` n'y figuraient pas (le bouton « Diagnostic » de l'écran d'attente était donc aussi inerte). Correction : ces couches de compte rejoignent la liste blanche ; le plateau reste bloqué. RED/GREEN : `learning-browser-tests.mjs` (vrais taps pendant l'intro de la quête 1, 5 tailles).

### #724 — `CONTENT_PACKS` utilisé sans import dans `game-screen.js`

Depuis #405, `adventureAccessEntitlements` lisait `CONTENT_PACKS` sans l’importer : un administrateur doté de `all_adventures_access` aurait déclenché une `ReferenceError` au lieu d’ouvrir les aventures. Constaté en ajoutant le panneau #724 (`analytics-admin-browser-tests.mjs` : `ReferenceError` dans `loadAdminTimeline`). RED/GREEN : `adventure-access-tests.mjs` vérifie l’import et le comportement de la dérogation, qui n’est jamais enregistrée comme droit.

### #728 — maîtrise de l'aventure 1 impossible côté serveur

Vérification post-migration en production (15/11/2026) : aucun joueur n'avait « terminé » l'aventure 1 pour le serveur, alors que les plus avancés avaient ses 400 badges. Cause : 49 projections `quest_run_authority` (import historique ou ancien parcours) ont `badges` et `runPerformance` mais pas de clé `solved`. `adventure_mastery` ne lisait que `solved`. Correction (`20261115210000_mastery_completion_fix_728.sql`) : une quête canonique est terminée si `solved` est vrai **ou** si une partie gagnée est enregistrée ; la maîtrise exige toujours tous les badges, que le serveur n'accorde que sur victoire. RED/GREEN : `purchases-mastery.sql` reproduit une projection sans `solved`.

### #817 — swipe interrompu sur le classement

Reproduit sur main `ecb277f` en Chromium tactile à 360×640. Un swipe commencé sur une marche de chargement laisse le bilan sur la quête 3 si la réponse de classement rend le podium avant le relâchement. La trace montre que `touchend` arrive sur la marche détachée et ne remonte plus à `#skyReveal`. Cette écoute par délégation date de `39968b0` (#790). La CI de #790 et #807 exécutait bien le test de swipe, qui partait du dessin de la constellation en invité. Le test du podium vérifiait son rendu séparément. Le test de requêtes tardives pilotait directement le rendu sans événement tactile. La suite navigateur combine désormais le compte simulé, le podium réel et la réponse pendant le swipe. Le bilan capture le pointeur sur le dialogue après un mouvement horizontal, en laissant au navigateur le défilement vertical et le zoom.

Sur `cde111c`, le geste aboutissait mais l’écran tremblait. Le test Chromium
image par image (360×640) a mesuré 18 px de translation latérale et une opacité
minimale de 65 % pour toute la carte, dues à l’animation de navigation de
`39968b0`. Un rang hors podium agrandissait aussi la zone compacte au chargement
(réserve de 140 px pour 143 px de contenu). Le bilan change sur place et réserve
une ligne de rang personnel dès le chargement. Le test vérifie l’ancrage et
l’opacité à 360×640 et 390×844.

### #801 — profil Chrome historique bloqué après #802

Diagnostic +665 : `guest_reconciliation` refusait à chaque connexion un profil
invité sans propriétaire dont `shards` et `daily` divergeaient du Wallet vérifié.
Contrairement à la branche propriétaire, cette branche n’essayait jamais
`lumen_reconcile_acquisitions`. Régression reproduite par
`guest-account-hydration-tests.mjs` (rouge sur `208cb61`). La branche invitée
utilise désormais cette RPC serveur, qui conserve le Wallet. Leçon : un garde
de sécurité sans voie de reprise devient un blocage permanent.

### #820 — boutons d’un nouveau calque bloqués pendant l’apprentissage

Le test Chrome du verdict de lien a montré que `handleLearningTap` (capture)
bloque les clics hors de sa liste blanche pendant la quête 1. Tout nouveau
calque plein écran doit y être ajouté (`#authLinkResult`, `#pwaWelcome`).
Récidive le 20/11/2026 avec l'écran `#passwordRecovery` : même un bouton neuf
n'y recevait aucun clic. Ajouté à la liste ; garde statique dans
`auth-link-recovery-tests.mjs`.

### #820 — lien natif reçu par une fenêtre Lumen déjà ouverte

Recette du 20/11 après #869 : le lien de réinitialisation menait à l'écran
habituel. Reproduit avec le vrai SDK (réseau Supabase simulé) : un passage de
`/` à `/#access_token=…&type=recovery` dans le même document n'est lu ni par
`bootAuthLink` ni par le SDK. Un chargement complet fonctionnait. Correctif :
rechargement sur `hashchange` portant un résultat d'authentification.

### #847 — joueur connecté bloqué hors ligne

Reproduit sur `0516c42` (`offline-network-browser-tests.mjs`, rouge) : après une
hydratation vérifiée, la preuve hors ligne n'était jamais écrite ; elle l'était
avant #807 par le chemin de dépense d'indice. Mode avion → « Tu es hors ligne »
indéfiniment. Corrigé à l'hydratation, plus le cas d'un serveur injoignable
alors que `navigator.onLine` reste vrai.

### #851 — record personnel hors podium

`ranking_begin` refuse un essai commencé moins de 15 min après le précédent
essai éligible. L'ancien reset ouvrait un nouvel essai (`-reset-N`) avec un
chrono neuf : le 0:54 après reset était légitimement non classé. Le bilan
l'attribuait toujours au délai, même pour un essai non qualifiant. Décision du
20/11/2026 : le reset conserve l'essai (#36).

### #828 — message « solveur explicable » sur la quête 23

Le catalogue est valide (audit : 880 quêtes résolues par les indices). Une
grille complète dont la victoire était différée pendant la restauration Auth
partait au solveur, qui n'a plus rien à déduire. L'indice valide désormais la
victoire et la fin de la restauration la relance.

### #864 — « Article déjà possédé » sur un compte Lumen neuf

Un produit non consommable Google Play appartient au **compte Google Play** de
l'appareil, pas au compte Lumen. Constat en lecture seule (20/11/2026) :
`real-adventure-03` est enregistré au registre pour un compte Lumen antérieur
(`owned_elsewhere` pour tout autre compte) ; `real-adventure-02` a été payé le
19/11 à 05:04 UTC, avant la liaison `obfuscatedExternalAccountId` (migration
appliquée à 10:41 UTC), et reste donc `purchase_account_unverified` : le serveur
ne devine jamais son propriétaire. Le client ouvrait pourtant la feuille Play
(refus `ITEM_ALREADY_OWNED`) et la restauration résumait les deux refus en un
message vague. Correctif : `findOwnedPlayPurchase` lit `listPurchases()` avant et
après la feuille, fait vérifier le jeton pour le seul compte Lumen connecté et
`playOwnershipMessage` explique chaque cas. Aucun transfert entre comptes Lumen.

**Suite #878 (recette 20/11/2026)** : avec quatre achats détenus par le même
compte Google Play, la restauration manuelle concaténait quatre longues phrases
(`.join(' ')`), et `real_sky_all`, remboursé sans révocation, était présenté
comme « rattaché à un autre compte » parce que `verify()` testait le
propriétaire avant l'état `refunded`. Correctif : `playOwnershipSummary` groupe
par état ; l'Edge répond `not_paid` pour un jeton remboursé d'un autre compte,
sans écriture ni accusé de réception.

### #994 — Appuis Android lents ou sans effet (24/11/2026)

Symptôme : sur Android, un deuxième appui sur une case paraissait ignoré ou
effaçait la croix. Cause prouvée par `tap-jitter-browser-tests.mjs` (vrais
événements tactiles CDP) : tout déplacement > 8 px, même à l'intérieur de la case
de départ, transformait l'appui en glissé ; le clic natif était supprimé et le
mode effacement retirait la croix (1 → 0) au lieu de poser le Gardien ; sur un
Gardien, rien ne se passait. Avec 11 px de roulis sur une case de 53 px, la
séquence attendue [1, 2, 0] donnait [1, 0, 1]. Correctif : le glissé ne commence
qu'une fois sorti de la case de départ (aucune temporisation). Latence mesurée
appui → rendu : 20–45 ms en émulation (pas de délai intrinsèque). Les blocages
pendant un conflit guidé actif restent voulus (#533) ; validation sur appareil
Android réel à faire en recette.


## #1056 / #1057 / #1064 - Native seasonal event source

At 360×640, appending the full seasonal celebration to the victory heading
added 56 px of scroll in FR/EN/ES. Keep the event name in the short heading and
the celebration in its tooltip. verifySeasonalVictory compares themed and
ordinary results with the same pinned grid and one begin/finish; it fails on
the long-heading implementation before the fix. A success glyph also grew the
heading line box from 28 to 32 px on Windows Chrome; using only the event name
keeps the same 17 px general-board overflow as the ordinary result in FR/EN/ES.

Seasonal labels must refresh only seasonal message keys: a full translation pass after daily discovery overwrites the computed already-played state with fallback copy. The daily browser journey reproduces this and remains the regression. The daily browser cloud fixture now persists CAS payloads and returns their real digest, matching the server contract; immutable mock profiles caused a background full re-read during the no-rehydration handoff assertion. Production cloud persistence was not changed.

## #1241 — « Revoir l’accueil de Mon ciel » nommait la prochaine quête sans y aller (11/12/2026)

Symptôme (recette propriétaire, Pixel) : depuis une autre aventure, la relecture de
l'accueil restait hors du contexte de la prochaine quête (« Les Abysses », quête 5) ;
son vrai bouton n'était pas à l'écran. Cause prouvée par
`v2-sky-guide-browser-tests.mjs` (scénario 3b, en échec avant correctif : aventure
affichée `base-real-sky` au lieu de `imaginary-adventure-10`) : `replaySkyGuide`
positionnait Mon ciel sur la constellation de la **première** quête de la campagne,
alors que l'aide vise la prochaine quête à jouer. L'aide n'étant dessinée que dans la
fiche de sa constellation, elle n'apparaissait que si le joueur y retournait lui-même.
Correctif : la relecture lit la cible de l'aide (`currentSkyGuide`) et positionne Mon
ciel sur sa constellation (`v2-sky.js::showConstellation`), puis donne le focus au vrai
bouton. Navigation seule : aucune grille ouverte, aucune tentative créée.


## #1316 — Le résultat d'une première victoire attendait 2,25 s et la grille annonçait « Constellation complète. » (12/12/2026)

Symptôme (audit invité, Grande Ourse Q1) : l'étoile s'allume, mais le récapitulatif et
« Quête suivante » n'arrivent qu'ensuite ; la grille écrit « Constellation complète. »
à 1/10. Mesuré en Chrome local avant correctif : message à ≈ 0,1 s, bouton utilisable à
≈ 2,4 s. Causes : `celebrateSuccess` et `celebrateCanonicalSuccess` différaient
`showSkyReveal` de 2 250 ms pour laisser voler l'étoile (`launchWinStar`) ; le message
de la grille était une chaîne française en dur, héritée de l'époque où une grille
s'appelait une constellation. Correctif : résultat affiché aussitôt (≈ 0,2 s), étoile
révélée sur l'écran de résultat, sons conservés et arrêtés quand on quitte le résultat
(`clearWinStar`) ; message localisé `board.questSolved`, `board.constellationComplete`
(dernière quête manquante seulement) et `board.gridSolved` (défi). Aucune règle,
récompense ou sauvegarde modifiée.

## #1344 — La réconciliation des acquisitions dépassait 8 s sur un gros profil (19/12/2026)

Symptôme : un compte au profil volumineux (≈750 ko, 1 235 quêtes avancées) enregistrait
`hydration_reconciliation` / `reward_conflict` / `blocked` à chaque ouverture depuis le
16/12, sans jamais en sortir ; `lumen_reconcile_acquisitions` était annulée par le délai
de 8 s du rôle `authenticated` (8 annulations en 2 h le 18/12). Cause :
`lumen_commands.reconcile_acquisitions` parcourait les 9 880 règles du catalogue et, à
chaque tour, recopiait les deux cartes `canonicalQuestState` entières (≈700 ko chacune)
puis réécrivait tout le profil par `jsonb_set` ; les autorités de quête étaient écrites
une instruction par quête. Le coût croissait donc avec catalogue × taille du profil.
Reproduit en local sur une base jetable (9 880 règles, copie locale de 853 ko) : 8,5 à
9,9 s à la première synchronisation, 14 à 17 s ensuite, même sans rien de nouveau.
Correctif (`20261219090000_reconcile_acquisitions_bounded_1344.sql`) : seules les règles
nommées par la copie locale sont parcourues, chaque carte est lue et écrite une fois, les
autorités sont écrites en deux instructions ; 0,5 s et 0,6 s sur le même profil. Résultat
inchangé, prouvé par comparaison avec l'ancienne fonction
(`reconcile-acquisitions-bounded-1344.sql`). Leçon : une fonction qui parcourt le
catalogue entier par joueur hérite de la croissance du catalogue ; l'ouverture de
l'extension (9 000 quêtes) a multiplié par onze le nombre de tours sans qu'aucun test ne le mesure.

## Fin de quête lente : chaque essai classé recalculait tout le classement du joueur (21/12/2026)

Symptôme : synchronisation de fin de quête lente. En production, de 19 h 10 à 19 h 40,
`lumen_ranking_begin` prenait 5,3 s en médiane et 18,4 s au p95, avec 21 erreurs 500 sur
103 appels ; `lumen_commit_quest_command` restait à 1,2 s en médiane. Cause :
`ranking_begin` appelait `ranking_auto`, qui réécrit `ranking_members.participating` même
sans changement ; `ranking_points_on_membership` réimportait alors l'historique (2,7 s de
lecture mesurées pour le plus gros profil) et recalculait chaque quête du joueur. Le client
renvoie `lumen_ranking_begin` avant chaque `lumen_ranking_finish`, puis toutes les 30 s en
cas d'échec. Le même défaut avait été corrigé le 17/12 pour le seul Défi du jour.
Correctif : `20261222160000_ranking_begin_fast.sql`, `ranking_begin` passe par
`ranking_ensure_member`. Test `ranking-begin-fast.sql`, en échec avant correctif. Limite :
un ancien temps non officiel synchronisé après l'inscription n'est plus importé au début
d'un essai. Leçon : corriger la cause partagée, pas un seul de ses appelants.

## Sauvegarde du profil lente : le contrôle des essais recopiait la carte à chaque quête (21/12/2026)

Symptôme : lenteurs restantes après la correction de `lumen_ranking_begin`. En production,
de 21 h 32 à 21 h 58, `lumen_cas_profile_digest` prenait 0,8 s en médiane et 2,6 s au p95
(84 sauvegardes pour 29 validations). Une cause mesurée : le déclencheur
`lumen_commands.protect_quest_runs` évaluait `new.payload->'canonicalQuestState'` pour
chaque quête du joueur et recopiait donc la carte entière à chaque tour. Sur une base
jetable (1 454 quêtes, 964 ko) : 100 à 107 ms sur 146 à 160 ms d'écriture. Correctif :
`20261222170000_quest_runs_guard_bounded.sql`, carte lue une fois. Réponses identiques à
l'ancienne version, prouvées par `quest-runs-guard-bounded.sql`. Reste ouvert : chaque
sauvegarde envoie et réécrit le profil entier, environ trois fois par victoire. Leçon
(comme #1344) : dans une boucle, ne jamais relire un grand objet JSON depuis la ligne.

## #1410 — Base saturée : joueur bloqué sur « Synchronisation du compte requise » (21/12/2026)

Symptôme : vers 22 h 10 puis 22 h 28, un joueur connecté ne pouvait plus ouvrir la quête
suivante. Ses victoires confirmées étaient bien sur le serveur. Cause : la base (offre
gratuite, processeur partagé) saturait par à-coups ; un calcul témoin prenait 2 s au lieu de
0,07 s et 22 requêtes ont été annulées entre 22 h 25 et 22 h 31. Une requête annulée pendant
la vérification du compte était traitée comme un échec de profil ou un conflit, alors
qu'une panne de réseau laissait déjà jouer (#847). Correctif : `isServerOutage`, même repli
que hors connexion pour un propriétaire déjà vérifié, reprises espacées. La charge baisse
aussi : pas d'écriture d'un profil inchangé, envoi des seules différences, et fin de la
relecture de `pg_timezone_names` (0,86 s) par `lumen_enqueue_health_digest`, deuxième
consommateur de la base. Leçon : une réponse « serveur saturé » ne dit rien des données.

## Validation de quête : trois contrôles relisaient l'historique entier (22/12/2026)

Constat (#1410, audit) : en production, `lumen_commit_quest_command` prenait 683 ms en
moyenne. Mesure sur une base jetable avec un profil de 1 Mo, 1 454 quêtes récentes et
296 historiques : 204 ms, dont 66 ms pour `protect_legacy_authority`, qui relisait le profil
précédent pour chaque quête historique ; 24 ms pour `protect_canonical_snapshot`, qui
revérifiait chaque quête même identique ; 20 ms pour `ranking_legacy_badges_changed`, qui
comparait les 296 quêtes historiques alors qu'une quête récente n'en change aucune.
Correctif : `20261222190000_commit_guards_bounded.sql`, 106 ms après (−48 %). Équivalence
prouvée par `commit-guards-bounded.sql` (69 réponses identiques). Reste : la réponse renvoie
encore tout le profil (1 Mo) au téléphone, et `commit_quest` recopie le profil à chaque
modification (≈ 52 ms).

## Sauvegardes partielles plus lentes que l'envoi complet sur téléphone (22/12/2026)

Symptôme : sauvegarde ressentie plus lente après #1411. Cause mesurée (Node, profil de
486 ko) : chaque sauvegarde calculait l'empreinte du profil de départ et celle du nouveau,
une comparaison complète, puis les différences, soit 167 ms contre 62 ms avant #1411. Le
serveur n'est pas plus rapide pour une version partielle (86 à 112 ms contre 82 à 99 ms),
qui n'économise que l'envoi. Correctif : l'empreinte d'un profil confirmé est gardée en
mémoire ; la version partielle n'est envoyée que lorsque cette empreinte est connue ;
sinon, envoi complet puis calcul de l'empreinte quand l'appareil est libre. Résultat :
82 à 86 ms. Leçon : mesurer le chemin complet côté client avant de vanter un gain réseau.

### #1428 · Légende de Mon ciel en français dans la passe espagnole du test (22/12/2026)
`v2-sky-browser-tests.mjs` (#1329) échouait parfois : la passe es voyait « Terminé /
Maîtrisé ». Ce n'était pas un défaut de l'application. Reproduit localement (1 passe sur
48 en alternant fr, en et es) : sur la page fautive, `lumen.locale` était absent alors que
le drapeau `grandChienFixture` du fixture était déjà présent. La page précédente écrit
encore dans le `sessionStorage` de l'onglet après que le test l'a vidé, et le fixture
`masteryFixture` ne s'initialisait qu'en l'absence de ce drapeau : la langue demandée
n'était donc jamais posée. Correctif (dans le test seulement) : l'initialisation est
liée à ses paramètres (`lumenFixtureSeed`), et un fixture aux paramètres différents
repart d'un onglet propre. Les rechargements d'un même fixture gardent leur état.
Résultat : 132 passes consécutives sans échec. Leçon : un fixture qui s'initialise sur
un drapeau de l'onglet doit porter ses paramètres, pas seulement sa présence.

## Browser CI: « Inspected target navigated or closed » (#1483)

- **Symptom:** a browser shard failed with `{"code":-32000,"message":"Inspected target navigated or closed"}` at `scripts/cdp-client.mjs` (v2-sky #1329 block on #1480, canonical-replay on #1482); a rerun passed each time.
- **Cause:** a navigation committed while a `Runtime.evaluate` was in flight, so Chrome destroyed its execution context. The client threw at once, without the expression.
- **Fix:** `createEvaluate()` runs the evaluation again **once** on the page that replaced it, after `document.readyState==='complete'`, and prints `cdp: evaluation retried once after a navigation`. Page exceptions, failed assertions and protocol timeouts are never retried; a second failure carries the expression.
- **Test:** `scripts/cdp-client-tests.mjs` (node gate).

## Solved grid without « Quête suivante » after a tab change (#1491)

- **Symptom:** « Quête réussie. » on a complete grid, no result screen and no control working; the victory was saved.
- **Cause:** a tab closes the confirmed result (`onTab`, `isV2StableReveal`). Coming back to Jouer only closed the other screens, so the solved board stayed alone.
- **Fix:** `leaveSolvedBoard()` in `game-screen.js`: Jouer goes on like « Quête suivante ». A pending victory, a Défi, a review and a learning replay are untouched.
- **Why it was missed:** the suites left a result only through its own buttons. They now check one rule, whatever the way out: a usable result, another screen, or a grid still to be played, never a dead grid.
- **Test:** `scripts/victory-next-quest-cases.mjs` (tabs, Back button, replay, restart, last quest, completed constellation, signed-in player with the app in the background, win awaiting the server, grid in progress kept, Défi du jour left or finished).

## A guest past quest 7 could not create an account (« quest run authority missing »)

- **Symptom:** every sign-in of a new account stops at `hydration_failed` / `cloud_initialize`; the cockpit opens « Restauration du compte » and closes it 24 h later although the player is still blocked.
- **Cause:** a guest victory on a quest without a legacy index (from the 7th quest of the campaign) stores `runPerformance` in `canonicalQuestState`. `protect_quest_runs` requires a `quest_run_authority` row for it, and nothing created that row for a FIRST profile. Existing accounts were not affected: `reconcile_acquisitions` writes it.
- **Fix:** `20261227100000_guest_first_profile_quest_runs.sql`. The two functions that create a first profile adopt the guest's solved quests with the #391 policy (interpreted fields only, no receipt, reward or ranking) and register their authority. The guard is unchanged.
- **Why it was missed:** the guest and handoff fixtures only used legacy quests (`solved`), never `canonicalQuestState`.
- **Neighbours found by the battery:** joining an existing account could stop at `guest_reconciliation`, or silently lose quests with a revised grid (quest 22 from 30 quests played); one unrecognised quest refused the whole account. Fixed by `20261227110000_reconcile_current_grid_acquisitions.sql` and the hydration.
- **Test:** `scripts/guest-signup-matrix-tests.mjs` (real client, real SQL) and `scripts/fixtures/guest-first-profile-quest-runs.sql` (job `ledger-sql`).

## 2026-12-29 · A migration would have removed the « already Premium » guard (#1458)
- **Seen:** before applying, by comparing the live `lumen_stripe_checkout_begin` with the file. Never applied as such, no player concerned.
- **Cause:** the new function was written from the #730 definition; #1030 had redefined it since.
- **Fix:** the guard is back in `20261229090000_module_pauses_1458.sql`, applied that day in its corrected form.
- **Test:** `scripts/fixtures/module-pauses-1458.sql` (Premium account refused a second payment); fails on the former file.

## 2026-12-29 · The production journey blamed a healthy version (#1457)
- **Seen:** step « rechargement » failed twice on `edf4481`, with HTTP 429 on game modules.
- **Cause:** the tool reloaded without cache: 334 files in a few seconds, refused by the o2switch filter. A player keeps them in cache.
- **Fix:** ordinary reload, and a refusal by the host makes the result « unreadable », never « broken ».
- **Test:** `scripts/release-journey-tests.mjs` (filter at the reload; file really missing after the reload).

## 2026-12-30 · A guest merged in another browser kept playing unranked (#1371)
- **Seen:** owner's test, private window: email signup after quest 6, confirmation opened in another browser; quest 7 then said « Participation désactivée ». Production (read-only, aggregates): quests 7 and 8 began 1 and 3 min after the merge under the merged guest, receipts recorded, no ranking result on either run.
- **Cause:** the #1372 check (`lumen_guest_identity`) ran once per page, before the merge; nothing asked again in the same page.
- **Fix:** a signup marks the guest ticket; ranked starts ask again (at most once a minute) while the mark stands; a « withdrawn » result asks once whether it is a merge, explains it and offers the sign-in, and the next ranked start plays under a new guest.
- **Test:** `scripts/guest-ranking-tests.mjs`, `scripts/quest-review-tests.mjs`, `scripts/guest-ranking-browser.mjs` (all three failed before the fix).
