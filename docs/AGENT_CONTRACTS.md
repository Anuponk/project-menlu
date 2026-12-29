# LUMEN — Preserved agent contracts

Preserved instructions moved verbatim from the root AGENTS.md in phase 1, apart from this introduction and relative links. Read the sections relevant to a proposed change; the root AGENTS.md remains the workflow entry point. Historical counts and pending-issue statements below are context, not a current catalogue or issue-status source. Follow runtime catalogue data and verify GitHub status before relying on them.

## Non-negotiable workflow
1. Understand the affected invariant before editing.
2. Preserve campaign progression and existing player data.
3. Every code/gameplay/feature change must update the test contract in the same change: preserve or adapt existing non-regression tests when behavior intentionally changes, and add dedicated tests for the new behavior and its edge cases.
4. After **every gameplay change**, run the complete in-app test suite (`runHintTests()`) and the strict catalogue/grid audit described in `GRID_CATALOG.md`.
5. Never weaken/delete a regression test merely to make a change pass. A changed assertion must be justified by an intentional product-contract change and replaced by coverage of the new contract.
6. A grid is shippable only if it is valid, has one audited solution, and remains solvable by the explainable proof engine.
7. Test mobile interactions when touching board input: tap cycle and drag-to-exclude.
8. Before release, verify victory detection, progression, replay, rewards and persistence.
9. Do not treat a Git push as a production release. Report the Git commit SHA and verify the deployment corresponding to the intended Production commit.

## Cloud persistence — blocking invariant (issue #248)
Every new feature and every edit to existing player data MUST preserve durable cloud restoration. For authenticated players, earned progression, stars, badges, currency, purchased skills and Adventure entitlements must survive cache deletion, device changes, reinstall, reconnect and migration. The server is authoritative for transactions, balances and paid entitlements; local storage is a cache/offline staging area, never authoritative for purchases. Never overwrite a newer cloud state with an older/empty local snapshot. Merge per data type with explicit, idempotent rules; valid spends/refunds/revocations must remain possible and auditable. Preserve existing cloud fields and regressions even when adding an unrelated feature. Read the [cloud persistence contract](DATA_AND_ARCHITECTURE.md#cloud-persistence-contract) and [mandatory matrix](TESTING.md#cloud-persistence-regression-matrix) before editing authentication, commerce, progression or persistence. Every PR MUST complete the cloud-impact section of its template; added persisted fields require storage, restore, migration and regression tests in the same change. Never claim tests passed if they were not run. A failed required cloud regression check blocks merge.

## Astronomical source of truth — mandatory for all new content (#241)
Every newly generated Adventure, constellation or constellation drawing MUST use the versioned, licensed astronomical reference catalogue (IAU code, stable HIP star identifiers, genuine RA/Dec positions, and documented constellation-line convention) and the shared projection engine. **Never invent or hand-draw star coordinates or edges as a convenient fallback.** Missing or unlicensed reference data MUST fail generation with an explicit diagnostic; it must not silently produce an approximate/fictitious figure. Many quests can share one astronomical constellation figure. Validate source completeness, attribution, mapping and mobile/desktop rendering in CI before release. Historical stars, progression, badges, cloud keys and earned rewards must remain stable; use a verified non-destructive compatibility mapping for existing saves, never rewrite legacy source data. See [astronomical generation contract](GENERIC_ASTRONOMY_RENDERER.md).

## Fundamental invariant — catalogue-driven progression (mandatory)
All gameplay, navigation, completion, unlocking, rewards, badges, UI counters and analytics MUST derive the actual number and ordering of Adventures, constellations, quests and stars from the authoritative content catalogue at runtime. Never hardcode a count (such as 4 Adventures, 10 constellations, 10 or 100 quests), an ordinal boundary, a last-quest index or a fixed array length to decide gameplay behavior. Counts may appear in fixtures or display copy only when explicitly derived from the catalogue; historical IDs may remain solely as stable persistence compatibility keys.

Completion means a **nonempty** set of all quests belonging to the current catalogue Adventure (or constellation) are individually solved. An unlocked next quest must be determined from the catalogue order and saved completion, not a legacy numeric offset. Adding/removing/reordering content must not falsely complete an Adventure, strand a quest behind a lock, or erase existing progress. Every change to campaign logic MUST add or maintain tests for differing Adventure counts, differing quest counts per Adventure/constellation, inserted quests and partially completed content; CI must fail on hardcoded gameplay boundaries.

## Product decision superseding historical marking instructions — #647

From 10 November 2026, auto marking is retired in live play and onboarding.
Any older instruction below about unlocking/restoring it is historical and
superseded. Preserve preference bytes and prior badges; never re-enable it.
Proof-audit simulation APIs remain unchanged to retain meaningful regressions.

## Product invariants
- Campaign size and sky stars derive from the content catalogue, never fixed limits. Currently: 134 sequential quests across 24 constellations / 298 stars, including the preserved historical 100 quests / 12 constellations / 150 stars. Every constellation's quest rewards must sum exactly to its star count.
- A new campaign cannot skip an unsolved prerequisite. Catalogue additions preserve acquired access using the immutable origin policy in `PROGRESSION.md` (#470), without awarding completion. “Réinitialiser” resets the current board; only victory advances its sequence.
- Cell cycle: empty -> exclusion -> Guardian -> empty. The first tap must never be rejected as an invalid Guardian.
- Victory depends on the Guardian placement satisfying the puzzle, not on whether all remaining cells are manually excluded.
- Guardians: exactly one per row, column and territory; Guardians cannot touch, including diagonally.
- Completed quests are replayable to improve performance badges. Badges must describe a single attempt; no farming by combining achievements from different attempts. From quest 1, Sans erreur requires no assistance and no confirmed wrong Guardian; Maîtrise requires Autonomie + Rapidité + Sans erreur on the same badge run. A campaign/replay reset starts a fresh badge run without changing the technical/social attempt identity.
- Learning onboarding is a protected **SEE -> UNDERSTAND -> ACT** sequence: quest 1 must show and number the territories, explain the goal and all four Guardian constraints, and only then allow the first board interaction. Do not collapse this into immediate action. Territory numbers are teaching-only.\n- Learning: quests 1–5 force assistance; 6–10 make it optional; quest 11 introduces autonomous play. Quest 1 constrains real player actions with progressively lighter guidance through all five Guardians; quests 2–5 are free play with optional contextual advice (#569, 25 October 2026).
- Mobile drag across cells adds exclusions efficiently and must not trigger full-board renders during pointer movement.
- Guest progress works locally. Authenticated progress syncs to Supabase and local history is merged to cloud.
- Constellation progression is the canonical campaign representation.
- Mon ciel uses Ciel → Aventure (technical `pack`) → Constellation, one Adventure detail and six paginated cards at a time. Browsing must never change progression. The first ten real constellations form the included Adventure; retain access to Adventures already started by existing players and keep subsequent unstarted Adventures visibly locked. READY at a boundary is not proof of starting; social play never grants campaign access. Do not add an unlock/acquisition mechanism without a separate product decision. See `PROGRESSION.md` and `UX_AND_VISUAL_DIRECTION.md`.

## Before changing generated/catalogued grids
Read `GRID_CATALOG.md` and `TESTING.md`. Do not add a grid solely because it has a mathematical solution: it must pass uniqueness, structural, explainability and replay audits.

## Evolving catalogue: mandatory design rule
**Fundamental scalability invariant:** adding a new Adventure/pack, constellation, or quest must be a **catalogue-content operation**, not a project-wide code change. There is no fixed maximum of 100, 200, 300 or any other quest/constellation/Adventure count. All UI, navigation, completion, storage, rewards, entitlements, sharing, analytics, and restore must derive their bounds and relationships from catalogue metadata. Adding a pack must not require updating hard-coded switches, pagination sizes used as total limits, last-quest constants, routing tables, or database validations with numerical caps. Page size can be finite for UX, but total collections and paging are dynamic. Any technical hard limit must be documented, justified, and tested rather than silently assumed.
- **Acceptance for future content:** adding an Adventure with new constellations/quests through the supported catalogue workflow must work without changes to unrelated gameplay/UI/auth/persistence logic. Extend only content records and necessary assets, and run growth + legacy-save regression tests; if this is not yet possible, treat that as a defect and fix the generic consumer before shipping.

Treat catalogue growth as normal throughout development, including features that do not edit content directly. Follow the [evolving catalogue contract](DATA_AND_ARCHITECTURE.md#evolving-catalogue-contract).
- Derive campaign/pack boundaries, constellation ranges, star totals, completion and navigation from their owning content model. Never introduce a fixed total or last index in code, UI, analytics, persistence, fallback paths or CI.
- Distinguish all audited catalogue grids from quests scheduled in a campaign and from content accessible to a player. These counts are not interchangeable.
- Preserve existing quest IDs, grid assignments, saved history, badges and active attempts. Append content; any reordering/removal requires an explicit compatible migration. A previously complete campaign must resume at newly appended content without replaying its old finale.
- Check impacts on loading, local/cloud restoration, rewards, replay, final celebration, Mon ciel, sharing, onboarding, access and backend contracts before delivery. Record applicable impacts in the PR.
- Test hypothetical growth from N to N+k and recovery of an old completed/capped save. Assert contiguous coverage, unique references and exact rewards per constellation against data, rather than replacing old fixed totals with new ones.
- Fixed quest numbers are permitted for explicitly documented teaching milestones and frozen historical regression fixtures; they must not become limits on current content. Run the unified quality gate for content/progression changes.

## Current implementation and navigation
The static application uses native ES modules without a build step. `index.html` is markup; `src/main.js` starts the UI controller. Domain ownership: `src/game/` (rules/proofs), `src/campaign/` (catalogue/progression), `src/persistence/` (local/cloud), `src/ui/` (rendering/input/tutorial/audio), `src/analytics/` (events), `src/testing/` (browser regression suite/diagnostics).

Read the task → modules → tests map in `DATA_AND_ARCHITECTURE.md` and the executable commands in `TESTING.md`. `window.runHintTests` and `window.lumenDiagnostics` remain available. The UI owns one live board and progress object; injected adapters must read current values, including during async callbacks. Do not add parallel state stores.

Browser automation exists under `scripts/`, alongside strict catalogue and differential tests. Do not claim browser validation unless it was actually executed. Refactoring must preserve existing behavior; pending badges/learning issues #30/#31 require separate work.

## Documentation maintenance
When a product rule, reward, progression rule, data contract, UX invariant, analytics contract or release procedure changes, update the matching document in the same PR/commit. Durable decisions made in chat must be transferred to the repository; chat history is not the project source of truth. Prefer enriching an existing document over creating a competing source. If code and docs disagree, investigate rather than silently choosing one.

## Social challenge invariants
- (Owner decision 2026-11-20, #889, superseding the first-play-only rule.) A social challenge may be created from any **qualifying run** of the sender — first win or replay — using the attempt engine's own qualification (`attempt.qualifying`: badge/ranking 15-minute cooldown, confirmed by the victory receipt). Never add a second social qualification rule, and never declare a replay as a first play: the snapshot records `source_first_play` honestly and the UI shows « Première résolution » / « Rejeu qualifiant ». Help or an error does not remove qualification; a grid reset keeps it.
- Social “performance remarquable” means **Mastery on a qualifying run**. It changes CTA emphasis, not eligibility; « Maîtrise du premier coup » is reserved to a first play, a replay says « Maîtrise en rejeu qualifiant ».
- (#35) Friends and direct challenges are optional and account-only; a link challenge never requires an account. The only public identity is the chosen unique nickname — never an email or user ID in an RPC payload, list or UI. A direct challenge is an existing challenge sent to an accepted friend: no second challenge or qualification engine. Social tables keep one owner per row and are registered for Lumen erasure.
- (#888) A started participation never restarts from a blank clock: the same browser restores its own attempt; another device resumes at the server-measured elapsed time since the participation start; without that proof the resume is refused.
- The recipient has one challenge attempt, but may correct mistakes until solve or explicit abandon. Reload/background must restore the same attempt.
- Do not claim the recipient is seeing the grid for the first time; prior campaign exposure is allowed and recorded only for analytics.
- Hide the sender's reference performance until the recipient's attempt is terminal.
- Challenge play must never mutate campaign progression, stars, badges, daily qualification or unlocks.
- Guests remain supported but require a display name. Never put PII or performance data in challenge URLs.


- Learning handoff (#569, 25 October 2026): ordinary victories offer Quête suivante and voluntary Mon ciel; no mandatory tour before quest 3. Preserve the catalogue/access guards and important completion events.


- Assistance unlocks are teaching milestones. After quest-1 manual learning, Marquage auto defaults on and restores the voluntary per-account preference. At visible quest 6, spotlight the real control and require unchecking once (already unchecked satisfies it); explain badge impact and allow immediate re-enabling. At quest 11 (index 10), when Contrôle guidé becomes an autonomy choice, explain that it can be re-enabled; merely being enabled does not invalidate badges, but an actual guided intervention marks assistance. Assistance removes Autonomie and therefore Maîtrise, while Rapidité remains possible. Do not present assisted play as inferior.


- Badge onboarding follows `performanceEligibility`: all four badges are available from quest 1. Say nothing of them during the tutorial; explain the four conditions once, on the result screen of the very first victory (`skyRevealBadgesIntro`, #1317), without a badge-unlock promise. Preserve SEE → UNDERSTAND → ACT, same-run performance, assistance effects and qualification cooldown.


## Mandatory onboarding impact check
Onboarding is a dependent product surface, not a one-off tutorial. **Any change to a rule, unlock level, badge eligibility, assistance, interaction gesture, progression concept, navigation destination, or player-facing terminology MUST include an onboarding impact check before delivery.**

For every such change:
1. Identify whether the concept is introduced, demonstrated, unlocked, or explained anywhere in learning quests, success dialogs, Mon ciel tours, contextual tips, or assistance/badge tutorials.
2. If the underlying behavior or availability changes, update the corresponding onboarding in the same change/PR.
3. Prefer deriving tutorial timing from the same source of truth as gameplay. Do not duplicate quest numbers when an eligibility/unlock function can answer the question.
4. Add/update a regression test that compares onboarding timing/content with the gameplay source of truth.
5. In the PR description, include an **Onboarding impact** line: list the adapted learning steps, or explicitly state why no onboarding change is required.

Example: if Rapidité moves from quest 3 to quest 8, its introduction must move to the first quest where `performanceEligibility(...).speed` becomes true. A PR that changes eligibility without adapting that teaching milestone is incomplete.

This check is mandatory even when the requested change does not explicitly mention the tutorial.


## 2026-10-04 — Sans erreur and Mastery contract
Issue #82 introduced **Sans erreur**; #529 makes all four badges available from quest 1. A wrong Guardian is only committed as an error when the player continues with another logical board mutation before removing/undoing that Guardian. The pending state is silent: never reveal correctness during play. Time, a pause or a reload never confirms it; Undo that brings a removed wrong Guardian back makes it pending again (#1338). A drag that starts on the pending wrong Guardian is a slip while taking it back: it never confirms the error, even when it erases neighbouring crosses, and the Guardian stays pending (owner decision of 17/12/2026, #1338). A drag started on any other cell confirms it. Any effective assistance (Hint, Verify, Auto marking, guided intervention) makes Sans erreur ineligible for that badge run.

**Mastery = Autonomy + Speed + Sans erreur on the same badge run.** Existing persisted Mastery is grandfathered and must never be revoked retroactively.

**Réinitialiser la grille** (owner decision of 20/11/2026, #851, restoring the #36 rule and superseding #515) only clears the placements, in every mode. The attempt continues: `attemptId`, its run identity (`runSegment`, hence the victory receipt and ranking operation), elapsed official time, assistance and penalties, committed errors and badge/ranking qualification are kept. A reset can therefore never restart the clock, erase an aid or bypass the 15-minute badge/ranking window. A fresh run is only **Rejouer la quête** (a new attempt, requalified at its start). Social challenges remain one-shot. Attempts persisted by older releases keep the run identity they may already have begun on the server (`runSegment = resetCount` on restore).
