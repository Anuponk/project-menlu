# Grid catalogue, generation and audit

Latest audit of the 9,880 delivered grids, with the copies and difficulty breaks to correct first: [CATALOGUE_AUDIT_1524](CATALOGUE_AUDIT_1524.md) (#1524).

## Onboarding boards for quests 3–6 (#650)

Owner-approved on 2026-11-14 after the #650 audit: quest 3 had no free start and
opened with an adjacency deduction, and quests 4–6 required 6–10 deductions before
the first Guardian (logic-v1 57 / 103 / 103 / 127). The legacy quests
`base-q003`–`base-q006` now use new audited 6×6 boards on **soft grid revision 1**
(`content/generated/onboarding-grids-650.json`): logic-v1 **41 / 49 / 58 / 70**,
monotone from quest 2 (28), at most three deductions before the first Guardian, and
quest 3 opens with a simple locked deduction. IDs, legacy indexes, order, rewards,
constellation and the displayed historical label are unchanged; the published
revision-0 boards stay available through `canonicalQuestListForRevision(0)` and
access-origin hashes are not rewritten. Completion, badges, stars and saved times
earned on the former boards are kept by owner decision. These four IDs are the only
explicit exception to the Adventures 1–4 equivalence below; protection tests compare
them at revision 0 and `onboarding-grids-650-tests` audits the replacements.

**#692 amendment (owner decision, 2026-11-14).** After real-device play, quests
4–6 were still too demanding: they are replaced again, **under the same soft
revision 1**, by boards using only the rules taught in the tutorial (zero
adjacency/pair/triple deduction): logic-v1 **42.7 / 46.0 / 48.0** (were 49 / 58 /
70). Quest 7 (`planned-real-01-q07`, 7×7, canonical non-legacy) moves to soft
revision 1 with a gentler board, **61.4** with two adjacency deductions (was 97.4
with six), so the step to 7×7 stays regular. Profile: 28 → 41.3 → 42.7 → 46.0 →
48.0 → 61.4. Each superseded #650 board keeps its hash (`supersededGridHash`) for
audit. Reusing revision 1 was accepted because only owner test runs existed on the
#650 boards; their two ranking scores are removed by an operator script, never by
a migration. Migration `20261114180000_quest7_grid_revision_692.sql` only moves
quest 7 to revision 1. Completion, badges, stars and saved times are kept.

## Current mixed pacing revision (2)

Adventures **1–4 remain equivalent as complete runtime quest definitions**:
all grids, solutions, IDs, order, rewards, displayed difficulty and learning
rules are checked against the published baseline hash in `mixed-difficulty-tests`.
Their historical difficulty model is not relabelled by this revision.

The `lumen-logic-v1` score remains unchanged. Fixed score boundaries **133.5,
140 and 149.25** determine Intermédiaire / Avancé / Expert / Maître independently
of Adventure membership. These preserve the initial measured band boundaries;
the estimates are not human-calibrated completion times.

| Adventure | Current measured mix |
|---|---|
| 5 | 80 Intermédiaire, 20 Avancé |
| 6 | 20 Intermédiaire, 60 Avancé, 20 Expert |
| 7 | 20 Avancé, 60 Expert, 20 Maître |
| 8 | 20 Expert, 80 Maître |
| 9 | 80 Maître |

`mixed-difficulty-policy.mjs` derives quotas from actual constellation membership
and uses a normalized pacing curve: opening, intermediate peak, relief, final
peak. It supports differing constellation lengths; the final grid is strongest.
The mean measured difficulty still rises between Adventures. Existing grids
whose band fits their slot remain exactly in place: **280 preserved**, **120
exchanged** across Adventures 5–8. Adventure 9 receives **80 independently
validated new Master grids**, with deeper opening deductions and no speculative
branching. Only **200 grid identities change geometry**; catalogue membership,
astronomy, order, rewards and access origins remain unchanged.

`logical-grids-v2.json` records previous/current hashes and per-quest grid
revisions. Unchanged revision-1 grids stay at revision 1; changed grids use 2.
`canonicalQuestListForRevision` and `canonicalQuestAtGridRevision` retain exact
revision-0 and revision-1 boards for historical social links. New challenges
must match the server's active reference metadata. Campaign reset epochs remain
independent from social attempts.

Regenerate offline with `node scripts/regenerate-mixed-difficulty.mjs`; independently
verify all 480 targeted grids with `node scripts/mixed-difficulty-tests.mjs`.
The audit recounts uniqueness, replays both logical engines, checks D4 diversity,
real score relief and preservation of protected content. The immutable #640
revision-1 audit still runs against its historical catalogue rather than being
weakened to accept different boards. See [current distribution](validation/mixed-logical-difficulty.json).

When an explicitly authorized player reset accompanies regenerated grids, its
quest scope comes from the replacement manifest, never ordinal ranges at runtime.
Grid revision and player reset epoch are independent: changing acquired records
on the same grid also invalidates that player's active attempt. Exact prior board
bytes are archived before replacement; quota or archive conflicts block it. Other
players and untouched grids keep their normal progression and active attempts.

## Logical difficulty and explicit grid revisions (#640)

The following describes the retained historical revision 1. Current pacing and
Adventure 9 are defined by revision 2 above.

`src/game/logical-difficulty.js` rates a territory matrix without reading its
stored solution. It always takes available singles before more complex rules.
It propagates exact-one rows, columns and territories, guardian conflicts,
house intersections, common non-touching consequences and Hall pairs/triples
between disjoint exact-one partitions. Sudoku digit techniques are not imported.
There is no speculative placement, contradiction branch or backtracking in this
model. Stalling rejects the candidate. Mathematical uniqueness is a separate
enumeration; the existing UI `proofEngine` must independently finish every grid.

Each deduction records targets, rule, candidate houses, prior elimination fact
IDs, dependency depth and remaining global candidates. Guardian propagation is
recorded separately with its placement as prerequisite. One fact may eliminate
several cells with identical premises. Depth is one plus the maximum premise
depth, not the trace index. Candidate scans have a fixed row/column/region and
row-major tie order; this is one reproducible solving policy, not the minimum
over every possible human solving path. Rule complexity and dependency structure
follow [Pelánek's overview and evaluation](https://arxiv.org/abs/1403.7373)
and [computational model](https://www.fi.muni.cz/~xpelanek/publications/flairs-sudoku.pdf).
Generate-and-test with independent uniqueness and inference checks follows
[Hunt, Pong and Tucker](https://aaaipress.org/Library/AAAI/2007/aaai07-361.php).

The v1 score is `10 * effort / N + 2 * maximumPlacementDepth +
4 * deductionsBeforeFirstPlacement + 8 * advancedDeductions / N`.
Effort weights: single 1, guardian propagation 0, intersection 2, common
adjacency 3, Hall pair 4, Hall triple 6. Advanced deductions are adjacency,
pairs and triples. Dimension has no additive reward. Initial singletons,
shallow placements (depth <= 3), first-placement depth, intermediate deductions,
rule diversity and total effort are reported separately. Forced branches are
explicitly zero. These are logical model estimates, **not human-calibrated times**.

`node scripts/regenerate-logical-grids.mjs` performs seeded boundary mutation
and connected growth offline. It rejects disconnected/singleton territories,
multiple solutions, stalled models, stalled UI proofs, shallow openings and D4
duplicates against the original catalogue. Selection also requires at least six
different cells between normalized D4 signatures, avoiding near-identical
boundary variants. All selected grids are 8×8: the increased difficulty in
Adventures 5–8 is not obtained by making the later boards larger. Scores form
strictly separated Adventure bands and ascend within each constellation. Band
labels are content assignments (Intermédiaire, Avancé, Expert, Maître), checked
against the measured distribution rather than claimed as player calibration.

`content/generated/logical-grids-v1.json` is the explicit, scoped replacement
manifest for Adventures 5–8. It records old/new SHA-256 grid hashes, unchanged
quest membership, seed/search statistics and independently reproducible ratings.
Original source manifests and access-origin hashes remain immutable;
`originalCanonicalQuestList()` is audit/rollback tooling, while gameplay uses
`canonicalQuestList()`. This is the owner-authorized exception to the general
unchanged-grid rule; future unlisted replacements still fail the audit. Astronomy,
quest IDs, order, rewards and rights do not change. Adventure 9 is unchanged.
Historical social links keep the original grid; new challenges carry revision 1
through the additive prepared RPC. Both versions remain independently auditable.

Run `node scripts/logical-grid-tests.mjs` to independently verify all replacements
and the committed [distribution](validation/logical-difficulty-640.json), then
the full quality gate and strict catalogue audit. `--write` recomputes the report;
it does not publish content. Review all source changes together in one PR. Do not
merge while production deployment is forbidden: the main quality workflow can
trigger the production publisher. Human timing/physical-device QA remains a
distinct acceptance step; touch-handler proof replays are automated evidence.

## Current state
Production does **not generate campaign grids on demand**. The canonical campaign combines the legacy pre-generated `CAT`/numeric schedule with audited committed JSON manifests through `canonical-quests.js`. Published catalogue revision 4 contains 880 quests across 88 constellations and nine Adventures. See [the full catalogue](CATALOGUE_88.md) and [the 380-grid replay report](validation/iau-completion.md).

The schedule starts with two 5x5 onboarding grids. Later Adventures use audited grids up to 10x10. Campaign length derives from the content model; the original 100 assignments and the entire previously published 500-quest prefix remain protected by frozen compatibility comparisons. Do not replace this with runtime random generation without an explicit product decision.

All future development must follow the [evolving catalogue contract](DATA_AND_ARCHITECTURE.md#evolving-catalogue-contract): catalogue totals are data, existing player identities are stable, and every addition must be checked across navigation, rewards, restoration and dependent product surfaces. Adding an audited unused grid does not automatically schedule it or grant access to it.

The issue-222 PR generator produces an audited downloadable artifact with
read-only repository permission; it must not commit or push generated content
onto the PR branch. Despite its historical `staged-only` label, the committed
`content/generated/issue-222-additions.json` contributes to the canonical
registry. Replacing its plan can reorder published identities and violate the
immutable catalogue revision. Review any promotion separately against access
origins and stable quest keys; a passing generation audit is not that review.

## Required puzzle representation
Each puzzle stores:
- `reg`: N x N territory identifiers;
- `sol`: one solution column per row.

## Hard structural validity
Every catalogue entry must satisfy:
1. square N x N region matrix;
2. exactly one stored Guardian per row by representation;
3. all solution columns unique;
4. all solution territories unique;
5. consecutive solution rows may not have columns within distance 1 (no touching diagonally/vertically);
6. every territory used by the puzzle is coherent with the one-per-territory rule;
7. no single-cell territory outside the two explicitly scripted onboarding entries. The approved exceptions are `CAT["5"][0]`, territory 2 at row/column 2 (the central first Guardian), and `CAT["5"][1]`, territory 0 at row/column 0. Indices are zero-based. No other singleton territory is permitted.

These two exceptions implement the explicit product request to introduce a forced first Guardian. They do not relax structural validity, connectivity, uniqueness or explainable replay. The former unused 4x4 onboarding entry has been removed.

## Uniqueness
The code comments describe campaign grids as having a **single audited solution**. Any future generator/audit must explicitly enumerate/count valid Guardian arrangements and require exactly one solution. Merely validating the stored `sol` is insufficient.

## Explainability / difficulty
A mathematically valid unique puzzle is still not campaign-ready. Starting from an empty board, the explainable `proofEngine()` must be able to replay it to completion without becoming stuck and without opaque search.

Accepted proof families in the current replay audit include structured single placements and eliminations such as `locked`, `group`, `diamond` and `manual`. Placement hints must not silently fall back to exhaustive `solutions()` or contradiction search inside `proofEngine()`.

Difficulty should come from the logical deductions required, board size and assistance restrictions—not from ambiguity or guessing. If adding generated puzzles, compute and store audit metadata (solution count, proof steps, rule mix, hardest rule, board size) so campaign ordering can be reviewed deterministically.

## Generator specification for future tooling
A safe offline generator should:
1. generate/choose a legal Guardian solution;
2. construct connected territories around it, with exactly one solution Guardian per territory;
3. reject malformed/single-cell territories;
4. enumerate all legal solutions and reject unless count == 1;
5. replay with `proofEngine`-equivalent logic and reject if stuck/opaque;
6. score difficulty from explainable proof trace;
7. deduplicate grids under relevant symmetries/identical region layouts;
8. output immutable JSON suitable for `CAT`;
9. run the full catalogue audit before insertion.

Generation belongs in an offline/dev script, not the player's runtime path.

The two onboarding grids were audited with one solution each. With the current proof engine, the central grid replays in 22 structured steps (17 group eliminations, 5 singles); the second replays in 11 (6 group eliminations, 5 singles). Their scripted placement order must also consist of forced territory placements rather than guesses.

## Mandatory catalogue audit

The canonical schedule reads the current published catalogue revision, validated
by `quest-definition.js`, instead of synthesizing fixed-size slots.
`catalogue-compatibility-tests.mjs` still checks every published hash/reference
against its immutable revision. This identity check and the separate `CAT`
audit do not replace uniqueness/explainable replay of generated manifests.
After any change touching `CAT`, solver/proof rules, board semantics or campaign schedule, audit **all campaign grids**, not only the currently displayed size. Check validity, unique solution, explainable replay, campaign count matching the content model, contiguous constellation mapping and absence of duplicate/broken schedule references. Audit quest rewards against each constellation's actual stars and their sum against the derived sky target. Adding content must not require replacing fixed totals in these assertions.

Run `node scripts/audit-catalogue.mjs` for a reproducible offline audit using the application's actual catalogue and proof engine. It checks all catalogue entries and campaign references and exits nonzero on failure. Known failures must remain visible; do not treat them as an allowlist or a passing release gate.

## Offline replacement tooling — 2026-10-03

`node scripts/replace-blocked-grids.mjs` generates replacements for entries in the 7x7 and 8x8 catalogues that the actual proof engine cannot finish. Add `--write` to insert them at their existing catalogue indices in `src/campaign/catalogue.js` and immediately audit the entire catalogue; an audit failure restores the original catalogue file. A catalogue with no blocked entries is left untouched.

The generator uses seed `20261003`, legal non-touching Guardian permutations and connected territory growth. It rejects singletons, multiple solutions and stalled/incorrect proof steps. Accepted layouts are deduplicated against the existing catalogue and each other under all eight square symmetries, independently of territory labels. It stores board size, solution count, proof steps, rule mix and hardest rule. Board size plus proof length/rules provide deterministic difficulty information; existing campaign sizes and indices are retained rather than silently reordering quests.

The 22 replacements (11 per size) were selected from 1,970 candidates. The 7x7 replacements need 45–48 structured proof steps; the 8x8 replacements need 61–64. `scripts/generated/replacements-2026-10-03.json` records the exact accepted grids, audits and hashes of the replaced data. Generation is offline only, and neither the proof engine nor player persistence changed. All 134 catalogue entries now pass the strict audit.

## Pedagogical topology validation (#57)

The opening catalogue data is unchanged. Its existing center singleton and connected territories already produce the requested lesson: forced placements (2,2), (4,3), (3,0), (0,1), (1,4), after real row/column/adjacency/territory eliminations. `scripts/learning-tests.mjs` verifies each placement has exactly one remaining candidate in its territory, and the full catalogue audit still checks mathematical uniqueness and explainable proof replay. The second Guardian reserves adjacent cells (4,0) and (4,1) to introduce the real drag gesture, right after the other cells of its row (#1241 order: row, column, corners, territory).

## Diverse offline candidates (#340)

`node scripts/generate-diverse-grids.mjs --size 8 --family serpentine --count 5 --seed 340 --attempts 10000 --out /tmp/lumen-candidates.json` proposes **new** candidates without touching `CAT` or saved progress. Supported experimental profiles: `classic`, `serpentine`, `mosaic`, `balanced`, `hybrid`. Use `--minimum-score` to filter by explainable proof score. The output contains reproducible source seed, unique puzzles, proof-derived metadata, geometry metrics and a shortfall field. Nonzero exit on shortfall. These are **candidates, not automatically published quests**; reviewers must still visually inspect them and schedule them through the catalogue contract. Scores are heuristics, not calibrated human difficulty or measured chain depth. Avoid making a claim about Expert difficulty from score alone.

Run `node scripts/generate-diverse-grids-tests.mjs` as a dedicated check and then the full quality gate before integrating content. Generated JSON never overwrites campaign grids. A later enhancement should model dependency chains, catalogue-level similarity and empirical player calibration.
## Catalogue-level similarity (#1175)

`scripts/grid-similarity.mjs` is the catalogue-level similarity called for at the
end of the #340 section. It keeps the canonical D4 signature (`canonicalSignature`
returns the same value as `signature()` in `generate-diverse-grids.mjs`) and adds a
comparison of two same-size grids after the best alignment among the eight square
symmetries and the best one-to-one pairing of territories, so that colours and
identifiers carry no weight. `compareGrids` reports the number of cells that would
have to change territory, the guardians standing on the same cell and the
similarity of the logic-v1 deduction profiles (techniques, deductions before the
first Guardian, first-placement depth, longest chain) read on the canonical
orientation, and classifies the pair as `exact`, `symmetric`, `near` or `distinct`.

`SIMILARITY_THRESHOLDS` are explicit: a pair is a near-duplicate when the layout
alone keeps 75 % of its cells, or when `0.6 × layout + 0.25 × guardians + 0.15 ×
profile` reaches 0.75. They were placed in the gap that separates derived grids
from independently built ones in the published 8×8 boards and apply unchanged to
new packs, among themselves and against the Real Sky. Do not relax them to fill a
quota.

`node scripts/catalogue-diversity-audit.mjs` compares every pair of the canonical
catalogue (about 25 s, offline, read-only); `--write` refreshes the
[baseline report](validation/catalogue-diversity-1175.md) and its JSON. The Real
Sky is the reference and is **not** modified: 54 grids are a rotation or mirror of
another one (all in Adventures 1–3), 697 of 880 have at least one near-duplicate
and 183 have none. The former "six cells between signatures" check (#640)
compared relabelled signatures position by position and let 578 pairs closer than
six cells through. `node scripts/grid-similarity-tests.mjs` covers mirrors,
rotations, recolouring, a moved boundary and the committed baseline.

## Independent lineages and the Abysses pilot (#1175)

The #640 search reached high logic-v1 scores by mutating a shared pool of parent
grids, which is where the near-duplicates of Adventures 5–9 come from.
`scripts/independent-grid-builder.mjs` (`lumen-independent-builder-v1`) builds
**one grid per lineage** instead: a random layout from one of the five #340 growth
profiles, repaired to a single solution (`makeUnique` moves a cell of a rival
solution into a neighbouring territory, which puts two of its Guardians together),
then shaped alone, one boundary cell at a time, towards a target score. A move is
kept only when the grid stays **finishable by deduction alone**: `hintSolvable` is
the fixed point of the rules `proofEngine` explains (single remaining cell, a
territory confined to one line, two or three territories confined to as many
lines). Those eliminations are sound, so reaching a full placement also proves the
solution unique; no speculative placement or contradiction branch is ever used.
The check agrees with a real `proofEngine` replay on every tested grid and the
pipeline still replays the real engine and recounts solutions on each retained
grid. Scores are read under the territory names the grid is stored with, because
the logic-v1 replay scans territories in name order. Each family caps how far one
territory may spread so that silhouettes differ.

`scripts/chapter-ii-pilot.mjs` fills the 10 × 10 slots of an adventure in play
order. Each slot has a target score: the #640 constellation pacing (opening, peak,
relief, final peak) around the adventure's level (150 for Adventure 10, +5 per
adventure), with a zigzag between constellations; nothing is sorted globally.
Targets stop at 215 (`peakCeiling`): the typical level keeps rising to 195 in
Adventure 19, but peaks no longer climb to 241, which 8×8 grids finished by
deduction alone almost never reach. Adventure 10 has no target above 196, so the
committed pilot is unchanged. A
candidate is rejected when it misses its target by more than 5 points, reuses a
Guardian layout of the adventure (up to symmetry), is not `distinct` from a Real
Sky grid or from a retained grid under the unchanged `SIMILARITY_THRESHOLDS`, or
scores 0.6 or more against a quest of its constellation or the previous quest.
Seeds derive from the plan seed, the adventure, the slot and the attempt, so a
slot can be rebuilt alone. The output is a candidate file and a report; the
catalogue, published IDs and saves are never written.
## Dry run at the scale of the chapter (#1175, Jalon 2 point 6)

The [dry run report](validation/chapter-ii-dry-run.md)
(`scripts/generated/chapter-ii/dry-run-1000.json`, status
`candidate-not-published`) holds the ten adventures 10 to 19 built in one pass,
about 75 minutes on one core: 1,000 8×8 candidates from 3,123 lineages, each with
one solution and finished by deduction alone, no symmetric copy and no
near-duplicate among them or against the 880 Real Sky grids. The median rises at
every adventure, from 149.75 to 193.75, with 17 to 19 measured reliefs per
adventure. Its first adventure is the committed pilot, grid for grid.

What the first pass with the original plan (peaks up to 241, 40 attempts per
slot) showed, and what was changed:

| | Peaks up to 241 | Peaks capped at 215 |
|---|---|---|
| Retained | 997 of 1,000 | 1,000 of 1,000 |
| Duration | 2 h 13 | 1 h 15 |
| Adventure 19 alone | 99 grids, 39 min | 100 grids, 14 min |
| Lineages missing their target | 1,574 | 1,376 |

The bottleneck was never diversity (68 and 66 rejections for closeness) but the highest targets: a slot at 210 or more needs 8 attempts on average
against 1.7 below 170. One peak slot of Adventure 18 was only reached at the 55th
attempt, so `attemptsPerSlot` is 80. Guardian layouts are unique within an
adventure, not across the chapter: 528 different layouts for 1,000 grids.

These candidates are not a catalogue: IDs are slot labels, nothing is published.
Human play of rise → peak → relief sequences was the acceptance step planned before
any integration; the owner asked for the integration on 4 December 2026 (below).

### Integration and publication (#1175)

`node scripts/build-chapter-ii-grids.mjs` turns these 1,000 candidates into
`content/generated/chapter-ii-grids.json`, one quest per line, with
the final identities: `pack-imaginary-adventure-NN-qXXX` (XXX from 001 to 100 in
play order), on the staged adventures and constellations
(`imaginary-aNN-cNN`, ten quests each). `src/campaign/chapter-ii-grids.js` exposes
them as `CHAPTER_II_STAGING_QUESTS` and refuses a file that does not match the
catalogue description. Since the publication (4 December 2026, catalogue revision
5) the game imports them: they are the grids of the 1,000 quests of Chapter II, and
`docs/validation/catalogue-diversity-1175.md` audits the 1,880 published grids
together.

`chapter-ii-grids-tests.mjs` checks all 1,000 grids again, independently of the run
that produced them: one solution, finished by deduction alone with no forced branch,
replayed by the game's proof engine, measured level equal to the stored one, no copy
(even turned or mirrored) among them or of a Real Sky grid.

Left for publication, each needing its own decision: published ordinals and catalogue
revision, server contracts and access.

Difficulty label (owner decision, 4 December 2026): the Imaginary Sky is read on its
own scale, calibrated on these 1,000 grids, because the Real Sky cut-offs (133.5,
140, 149.25) would name 756 of them « Maître ». Same measured score, three labels:
« Difficile » below 155 (301 grids), « Expert » from 155 (339), « Maître » from 185
(360). The first adventure holds 57 / 33 / 10 of them, the last 8 / 32 / 60. The
scale follows the sky (`CHAPTER_II_DIFFICULTY_THRESHOLDS`,
`qualifyDifficulty` on `imaginary-adventure-*` packs), never one adventure; the
Real Sky is unchanged.

Access (owner decision, same day): no new shop product; the chapter is included in
Premium.

## Larger formats tried, not adopted (#1175, Jalon 2 point 5)

8×8 is the largest published format. `scripts/chapter-ii-format-trial.mjs` builds
15 independent grids per size (8×8, 9×9, 10×10) for three targets of the Chapter
II plan (150, 195, 235) with the same builder and the same independent checks as
the pilot; the result is in the
[format trial report](validation/chapter-ii-format-trial.md)
(`scripts/generated/chapter-ii/format-trial.json`, status `trial-not-published`).

- The solver, the fast deduction check and the game's proof engine handle 9×9 and
  10×10 unchanged: no grid reached by the builder was refused by the proof replay.
- Size is not difficulty: at 150 and 195 the three formats reach the target about
  as often. Only the highest target separates them (235: 0, 1 and 4 grids out of
  15), so a larger board mainly makes the planned peaks reachable.
- A proof always takes one step per cell, so the same logical score costs 27 %
  more marks at 9×9 and 56 % more at 10×10.
- The board has nine territory colours: 9×9 fits, a tenth territory would reuse a
  colour, so 10×10 needs an interface change before it can be considered.
- On short screens the board is limited by the height. Measured cell sides run
  from 22.9 px (320×568) to 49 px (412×915) at 8×8, and are 11 % smaller at 9×9
  and 20 % smaller at 10×10.

Owner decision (2 December 2026): Chapter II stays 8×8 and its peaks are lowered
instead (`peakCeiling`, above). 9×9 remains available to the tooling for a later
chapter; its measured case was limited to the peaks of the last adventures, at
the cost of smaller cells on short phones.

An attempt to widen silhouettes by capping the share of the largest territory was
measured and dropped: with a cap of 20 % applied to the starting layout, 14 of 15
lineages found no start that deduction alone can finish. Even layouts leave too
few forced cells for this rule set, which is why `équilibrée` grids stay rare.

The committed [Abysses pilot](validation/chapter-ii-abysses-pilot.md)
(`scripts/generated/chapter-ii/abysses-pilot.json`, status
`candidate-not-published`) holds 100 8×8 candidates built in under five minutes
from 198 lineages: no symmetric copy, no near-duplicate among them or against the
880 Real Sky grids, 100 different Guardian layouts, median score 149.75 (93.5 to
200.5) and 19 measured reliefs after a peak. Its IDs are slot labels, not catalogue
identities. Human play of a few rise → peak → relief sequences remains a separate
acceptance step, as does the choice of the chapter's starting level.

Formats: published boards stop at 8×8; `TERRITORY_COLORS` holds nine colours, so
9×9 is the largest size the board can currently colour and 10×10 would first need
a tenth colour. Larger formats are not retained here.

## Aventure 5 — candidat de publication (#598 / #599)

« Les chemins du firmament » ajoute 100 quêtes canoniques, numérotées 401–500,
dans dix constellations réelles. Les identités, positions, grilles et clés de
sauvegarde des 400 quêtes précédentes restent exactes. La révision 3 est ajoutée
à l’historique immuable ; aucune ancienne révision ni origine de joueur n’est
réécrite. Les nouveaux IDs sont `pack-real-adventure-05-q001` à `q100`.

Le générateur conserve le même pool de 100 grilles inédites et ordonne le
candidat non publié par taille puis score de preuve croissants. Chaque
constellation passe de cinq 7×7 à cinq 8×8. Le score reste une heuristique,
pas une difficulté humaine acceptée. Le validateur rejoue proofEngine,
l’unicité, la connexité, l’absence de singleton et les signatures D4 contre les
autres aventures. Aucun point ou segment astronomique n’est inventé : les dix
figures utilisent l’atlas Western/Hipparcos déjà audité et attribué.

La migration candidate `20261104191554_adventure_05_catalogue.sql` ajoute les
100 contrats/allowlists et la prise en charge d’origine 3, sans backfill de
profils, droits, badges ou monnaie. Sa préparation n’autorise pas son activation.
La publication exige CI, recette, décision serveur distincte et read-back du
déploiement ; ne pas annoncer l’aventure disponible sur la seule génération.

## Petite Ourse : remplacement ciblé en révision 3 (#1226)

Livraison versionnée : appliquer la migration avant de fusionner le client, après validation sur une base de test et précontrôles en lecture seule. Seules les dix quêtes de la Petite Ourse (871–880) changent
de plateau. Les mêmes identifiants, ordre, accès, récompenses et badges acquis
sont conservés ; aucun reset ni backfill joueur. Les dix placements de
gardiens sont distincts même après rotation ou miroir, les profils de déduction
diffèrent et les niveaux Maître suivent une progression avec respirations.
`petite-ourse-grids-v3.json` conserve les identifiants des grilles, les preuves,
les familles du générateur et les graines choisies. `petite-ourse-grid-tests.mjs`
vérifie ces propriétés et reconstitue les deux versions sans serveur.

La révision 2 reste disponible pour les défis et les grilles du jour qui la
référencent. Le bilan conserve un seul record personnel pour la Petite Ourse :
le chrono acquis reste le record tant qu’un rejeu ne fait pas mieux. Les
badges restent acquis. Le serveur conserve les temps officiels par version,
sans les recopier dans le classement de la nouvelle grille.

La migration `20261204223000_petite_ourse_grid_v3_1226.sql` ne réécrit aucun
profil ni score. Elle accepte une projection 2 strictement inchangée lors d’une
synchronisation. Les commandes v2 en attente restent rejouables si leur identité
et leurs faits portent la même révision. Un ancien départ classé déjà validé peut
se terminer sur la révision 2 ; les nouveaux départs classés utilisent la
révision 3. Pour les totaux de constellation et d’aventure, on classe chaque
révision séparément et conserve la meilleure contribution par quête, sans
comparer ni recopier les temps des deux grilles. Le contrôle transactionnel
annule l’activation si les points existants changent pendant la bascule.

Avant publication, valider la sauvegarde et le rejeu avec un profil historique
sur une base isolée, relire les comptes et révisions en lecture seule, appliquer
la migration puis vérifier la version web exacte. Ne jamais utiliser
`reset_replaced_quests`. En cas de retour arrière, garder les deux preuves et ne
pas repasser les règles en 2 tant que des retours de parties v3 peuvent arriver.

Les fixtures historiques de la migration mixte (`--changed-only`) et les
scores de comparaison enregistrés du pilote des Abysses restent épinglés à
la révision 2. Les tests de la Petite Ourse valident séparément la révision 3
et la résolution des anciens liens ; aucune assertion n’est supprimée.

## Ciel réel : remplacement ciblé en révision 4 (#1229)

Ce lot remplace 16 grilles : Lyre (Q2, Q3, Q4, Q7), Gémeaux (Q3, Q4, Q6–Q8)
et Poisson austral (Q1, Q4–Q9). La sélection couvre 48 paires d’origine qui
avaient les mêmes placements de Gardiens à symétrie près et des territoires
proches. Aucun autre plateau ne change ; les anciennes versions (0 ou 2)
restent accessibles pour les défis et les grilles du jour existants.

`node scripts/real-sky-diversity-independent-proof.mjs` recompte les solutions,
puis rejoue les déductions du jeu sans essai. `node scripts/real-sky-diversity-lot-1-tests.mjs`
vérifie la portée, le maintien des anciens liens et chronos, l’unicité par
symétrie et les 48 paires éliminées. Les tailles, numéros, droits, progression,
récompenses, badges et niveaux affichés des quêtes historiques sont préservés.

La validation de la Petite Ourse #1226 précède la migration version 4.
Appliquer `20261205001500_targeted_real_sky_grid_v4_1229.sql` avec la CI
verte avant fusion et contrôle du déploiement. Conserver les anciens chronos
sous leur révision et sans les comparer aux nouveaux. Aucun reset. Voir
[le contrat de sauvegarde](DATA_AND_ARCHITECTURE.md#targeted-real-sky-revision-4-1229).

## Quête 5, continuité du classement (#1568)

Décision du propriétaire du 30/12/2026 : la quête 5 de la première constellation
(`base-q005`, 6×6) prend une grille plus facile, **sans remise à zéro**, contrairement à
#692. Seule cette quête change ; les quêtes 4, 6 et le reste du catalogue sont identiques.
`quest-grid-continuity-1568.json` porte la grille, son empreinte (`06ea002d…`, l'ancienne
`9353c16e…` de la révision 1) et ses preuves : une solution, territoires connexes (une
case seule, comme aux quêtes 1 et 2), six placements forcés sans déduction avancée, score
`lumen-logic-v1` 28 contre 46 (médiane des huit orientations 28 contre 67), aucune copie à
symétrie près parmi les grilles servies ou historiques. Identité, récompenses et niveau
affiché « Facile » ne changent pas.

La quête passe de la révision douce 1 à la révision 5. La révision 1 reste lisible pour
les liens de défi qui la nomment. Une partie en cours sur l'ancienne grille est archivée
octet pour octet et ne reprend pas sur la nouvelle ; une capture de classement de
l'ancienne grille est archivée, jamais renvoyée en boucle. Reçus, chronos officiels par
révision, badges, étoiles, progression et sauvegardes anciennes sont gardés tels quels.

**Classement de continuité.** Le classement de la quête lit, pour chaque joueur, son
meilleur temps des révisions 1 et 5. Au basculement, tous les joueurs classés gardent leur
temps et leur place, marqués « ancienne grille » ; un nouveau temps les dépasse
naturellement ; à égalité la nouvelle grille passe devant. Un joueur n'a qu'une ligne, et
les points d'aventure et de chapitre de cette quête suivent cette même place. Les records
exacts restent séparés par révision. Un départ classé déjà autorisé sur la révision 1 peut
se terminer ; un nouveau départ sur la révision 1 (client ancien encore en ligne) n'est
pas classé. Le record personnel affiché est le meilleur des deux grilles ; un temps plus
lent sur la nouvelle grille n'est jamais annoncé comme nouveau record.

**Ordre de mise en ligne.** Cette branche reste une PR à part, qui ne se fusionne
qu'après la migration : (1) CI verte ; (2) accord du propriétaire, puis
`20261230120000_quest5_grid_continuity_1568.sql` appliquée en production ; (3) lecture de
contrôle, qui doit rendre 5 :
`select grid_revision from lumen_commands.quest_rules where quest_id='base-q005';`
(4) seulement ensuite, fusion et publication du client. Le client encore en ligne
continue de fonctionner avec la migration (victoires acceptées en révision 1). Fusionner
le client avant la migration laisserait les victoires de la quête 5 en attente jusqu'à
la migration : c'est la désynchronisation à éviter.

**Retour arrière.** D'abord republier le client précédent et attendre qu'il soit en ligne
(une victoire en révision 5 arrivant ensuite resterait en attente, sans perte). Puis, avec
l'accord du propriétaire :

```sql
begin;
update lumen_commands.quest_rules set grid_revision=1 where quest_id='base-q005' and grid_revision=5;
select lumen_commands.ranking_refresh_quest('base-q005');
commit;
```

Le classement de la révision 1 redevient exactement celui d'avant. Les temps de la
révision 5 restent enregistrés, invisibles ; un joueur qui n'a joué que la nouvelle grille
perd sa place sur cette quête jusqu'à une nouvelle activation (rejouer la migration). Les
fonctions ajoutées restent installées et inactives : elles n'agissent que sur `base-q005`
en révision 5. Ne jamais utiliser `reset_replaced_quests`.

`node scripts/quest-grid-continuity-1568-tests.mjs` et l'étape SQL #1568 du job
`ledger-sql` vérifient tout cela ([TESTING](TESTING.md#quest-5-board-with-leaderboard-continuity--1568)).

## Candidate grids of chapters III to X (#1267)

`scripts/expansion-grids.mjs` applies the same builder, the same slot pacing and the
same unchanged `SIMILARITY_THRESHOLDS` to eight more chapters: 10 adventures of 100
grids each, 8,000 grids, all 8×8. Adventures are numbered after Chapter II (20 to 99)
and quest identifiers read `expansion-cNN-pNN-kNN-qNN`. The plan seed is 1249.

Each chapter opens one point above the previous opening (150 for Chapter III, 157 for
Chapter X) and climbs 4.5 points per adventure, so a new chapter starts lower than the
previous one ended and the last adventure of Chapter X is the highest of the game
(197.5). Peaks stop at 215 as in Chapter II.

- `warm --cache DIR` builds the lineages of every adventure in parallel processes and
  stores them in an append-only cache outside the repository. A cached lineage is the
  exact answer of the builder for its arguments, so a cached run retains the same grids.
- `generate --chapter N --cache DIR` fills the positions in play order and writes one
  file per adventure under `scripts/generated/expansion/chapter-NN/`. It resumes at the
  first missing file. A chapter needs every earlier chapter complete, because each grid
  is compared with all published grids and all earlier candidates. A file built under
  another plan is refused, never reused.
- `audit --chapter N [--deep]` reads the files only and proves every grid again: shape,
  identifier, seed, one solution, a full replay by the game's proof engine, recomputed
  score against the target, and no grid equal to another under the eight symmetries.
  `--deep` compares every pair again. Exit code 3 on any problem.
- `report --chapter N` runs the audit and writes
  `docs/validation/expansion-grids/chapter-NN.md` and `.json`.
- `status` prints what is on disk.

`scripts/build-expansion-grids.mjs --chapter N` then turns a complete, audited chapter into
`content/generated/expansion/chapter-NN-grids.json`: the same grids under the pack and
constellation identities of the staged catalogue (`content/catalogue/expansion/`), marked
`staging-only` and not imported by the game. `--check` fails if the file is out of date.

Every file carries `status: candidate-not-published`. The catalogue, published
identifiers, server contracts and saves are never written by this tool.
