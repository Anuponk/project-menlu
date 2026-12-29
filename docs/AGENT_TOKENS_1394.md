# Agent tokens per ticket (#1394)

Pilot measurement of what one ticket costs an agent on Lumen, and the ticket sheet that came out of it. CI cost is tracked separately in #1039.

## Setup

- Three representative cases, replayed on isolated worktrees of the same commit `0d925b42` (main after #1392):
  - **diag**: diagnosis without code. Why does a later review of « Le Vitrail » show « Aucun temps compétitif » next to a 2:49 record (the #1389 report)?
  - **ui**: small UI fix. Same screen: say that the personal record is not ranked, in FR/EN/ES, with a regression test.
  - **evo**: bounded client evolution. Read the daily recap without consuming it, then acknowledge it (client contract of #1393).
- Each case was run twice on the same commit, by the same model (Claude Opus 5.5, default reasoning effort), with the same ticket text and the same acceptance check:
  - **before**: ticket text plus « read AGENTS.md and follow its rules »;
  - **after**: ticket text plus a short per-case sheet (likely files, bounded reading, exact tests, stop rule, report length). The sheets are reproduced below.
- Common rules for both runs: work in the worktree only, no git, no network, no Supabase, no browser, no sub-agent.
- All runs were cold starts: a fresh agent, with no prior session context.
- Measured from the agent transcripts, which record the exact API usage of every model call (deduplicated by message id). Nothing was estimated from durations.
- Acceptance:
  - diag: the three expected points, with file and line;
  - ui and evo: hidden acceptance tests written beforehand, run on the result. They were not shown to the agent.

## Results (Claude)

| Case | Run | Model calls | Tool calls | Cache write | Cache read | Uncached input | Output | All input | Duration | Accepted | Extra round-trips |
|---|---|---|---|---|---|---|---|---|---|---|---|
| diag | before | 26 | 25 | 86 748 | 1 656 418 | 52 | 12 150 | 1 743 218 | 212 s | yes | 0 |
| diag | after | 6 | 5 | 45 422 | 191 473 | 12 | 3 044 | 236 907 | 57 s | yes | 0 |
| ui | before | 19 | 19 | 64 265 | 979 461 | 38 | 7 993 | 1 043 764 | 166 s | yes | 0 |
| ui | after | 5 | 4 | 43 419 | 151 797 | 10 | 2 643 | 195 226 | 52 s | yes | 0 |
| evo | before | 39 | 37 | 205 347 | 2 911 974 | 82 | 28 348 | 3 117 403 | 915 s | yes | 0 |
| evo | after | 5 | 4 | 50 948 | 167 459 | 10 | 7 872 | 218 417 | 85 s | yes | 0 |

Change from before to after (all input tokens, i.e. cache write + cache read + uncached):

| Case | All input | Output | Model calls | Duration |
|---|---|---|---|---|
| diag | −86 % | −75 % | 26 → 6 | −73 % |
| ui | −81 % | −67 % | 19 → 5 | −69 % |
| evo | −93 % | −72 % | 39 → 5 | −91 % |

The pilot target was −25 % of measurable tokens on the small reproducible fix, with no more round-trips. The ui case reached −81 % with the same acceptance and 0 extra round-trips.

### Quality

- All six results were accepted.
- The two diagnoses agree with the server facts and point to the same lines.
- The before runs did more than was asked:
  - evo-before also changed four browser mocks and two docs, and ran 98 Node suites;
  - ui-before also took screenshots.
- The after runs ran only the listed tests.
- Neither shape is a PR. Both would still go through the full CI and the PR template before a merge.

### Limits

- **One run per pair.** The gaps are 5× to 14×, so they are unlikely to be noise. They are still not averages.
- **Prior knowledge in the sheets.** The after sheets name the likely files. The author of the sheets (Claude) knew them from having already worked on #1389 and #1393. In real use the sheet author also needs that knowledge: from the ticket, the repo maps (`docs/architecture/feature-map.md`, `test-map.md`) or an earlier diagnosis. Part of the gain belongs to that knowledge, not to the format.
- **Bundled levers.** The sheet combines several levers (likely files, no full AGENTS.md read, bounded reads, exact tests, stop rule), and they were not measured one by one.
- **Session resume not measured.** Only cold starts were measured.
- **Codex not measured.** No Codex run was available in this session. Its input, output, cache and duration figures are therefore **unavailable**, and Claude's counters are not used as a proxy. The sheet below applies to Codex as is, through AGENTS.md.

## Where the budget goes

- **Cache reads are 93–95 % of all input in the before runs (77–81 % after).** Each model call re-reads the whole conversation so far: system prompt, tools, every earlier tool result. Cost therefore grows with the *number of calls × the size of the context*. Before runs made 4–8× more calls on a context that kept growing.
- **Fixed floor.** About 40–50 k tokens of cache write per cold start (system prompt and tool definitions), whatever the task. The after runs are close to that floor: one short task is cheaper than a long session, but not free.
- **Tool output read in full.** Before runs took in 38–103 k characters of tool output (full files, long greps, test logs). After runs took 12–18 k, through `grep -n` then `sed -n` windows.
- **Speculative work.** Searches repeated with variants, extra suites run « to be safe », extra docs and mocks outside the ticket.
- **AGENTS.md itself is small** (about 15 k characters, roughly 4 k tokens). The cost is not reading it once. The cost is what it sends the agent to do on a small ticket: open several large documents, run broad suites, follow the full PR workflow.

## Ticket sheet (Claude and Codex)

AGENTS.md stays the single source of rules. This sheet only says how much of it, and of the repo, a ticket needs.

### Route by task size

| Size | Examples | What to load | Tests while iterating | Before merge |
|---|---|---|---|---|
| **Diagnosis** (no code) | « why does the screen show X? » | the brief and the likely files only; no full doc reads | none, or the one existing suite that covers the path | no merge |
| **Small fix** (1–3 files, no schema, no persisted data) | wording, display condition, one guard | brief + likely files; AGENTS.md workflow section only (clone, PR template, labels) | the failing test first, then the suites listed in the brief; `npm run test:affected` before pushing | full CI green on the exact SHA |
| **Bounded evolution** (client contract, one domain) | new RPC call with fallback, new option | brief + likely files + the domain section of `DATA_AND_ARCHITECTURE.md` named in the brief | listed suites, then `npm run test:affected` | full CI green; docs-consistency on committed files |
| **Large or sensitive** (migration, cloud persistence, commerce, production, privacy) | any SQL migration, erasure, payments | full AGENTS.md and every contract it points to for that domain; higher reasoning effort | listed suites + the local SQL replay or the browser shards concerned | full CI; production steps only as AGENTS.md allows |

When in doubt, use the larger route. A cheap answer that has to be redone costs more than the larger route.

### Minimal brief

```
Goal: <one sentence, the user-visible result>
Repro / expected: <steps or the failing assertion>
Out of scope: <what not to touch>
Likely files: <path (function, ~line)>, … — mark any file over 1 000 lines « grep only »
Tests: <exact commands>; rerun only after a change
Stop when: <the listed tests pass / the N points are established>
State: <branch, SHA, what is done> (resume only)
Report: ≤ 8 lines, file:line, tests run with result, what was not tested
```

### Reading rules

- `grep -n` first, then `sed -n` on ±25 lines. Never read a file over 300 lines in full. Never read `src/ui/game-screen.js` (≈ 8 700 lines) beyond a few-line window.
- Do not repeat the same search with a variant: widen it once, or read the hit.
- Summarise logs: `--log-failed`, `grep -nE "not ok|✗|Error"`, `tail`. Do not read a whole CI log.
- No sub-agent for a task that fits in a handful of tool calls.

### Resume rule

- One ticket per session.
- At a pause, leave a relay note on the GitHub issue: branch, SHA, done, next step, tests already green **on that SHA**.
- On resume, read that note and the diff (`git diff origin/main...HEAD --stat`), not the whole history.
- A test result stays valid while the SHA and the files it covers are unchanged. Do not rerun it.

### Guardrails unchanged

- The sheet does not remove any mandatory test or integrity check. Full CI before merge, the PR template and the production rules of AGENTS.md all still apply.
- Agent permissions are unchanged.

## Next trial

- Repeat each pair at least twice, and measure one session resume (relay note against reread history).
- Run the same six briefs in Codex and record what it reports. Do not compare its counters with Claude's.
- Isolate the « likely files » lever: run the after sheet without the file list, to tell the format gain from the prior-knowledge gain.
- If the gain holds, add a pointer to this sheet near the top of AGENTS.md, so both tools find it from their single entry point.

## Appendix: the after sheets used

- **diag**: read-only. Do not read AGENTS.md or the docs in full. Likely files: `supabase/migrations/20261111060216_highscore_victory.sql` (`ranking_begin`, `ranking_board`), `20261123000000_ranking_finish_reason_962.sql` (`ranking_finish`), `src/persistence/ranking.js` (`rankingReason`), `src/ui/ranking.js` (`rows`, `rankingVerdict`). Targeted `grep -n`, then `sed -n` on ±25 lines; never a file over 300 lines in full; never the same search twice. Stop once the three points are established. Report ≤ 12 lines with file:line.
- **ui**: likely files `src/ui/ranking.js` (`rows`, the `ranking.noCompetitiveTime` line, `personalBest`), `src/ui/locales/{fr,en,es}/results.js`, test in `scripts/quest-review-tests.mjs` (`fakeDocument` helper, test « #754 » as an example). Do not read AGENTS.md, the docs or `game-screen.js`. Tests, and only these: `node --test scripts/quest-review-tests.mjs`; `node scripts/i18n-audit.mjs` (after `--review <new keys>`); `npm run -s format:check`. Rerun only after a change. Stop when they pass. Report ≤ 8 lines.
- **evo**: likely files `src/campaign/daily-challenge.js` (`createDailyClient`), `src/ui/daily-recaps.js` (`setupDailyRecaps`), one line of `src/ui/game-screen.js` found with `grep -n` (±5 lines at most), `scripts/daily-recaps-tests.mjs` (short, read in full). Do not read AGENTS.md or the docs. Tests, and only these: `node scripts/daily-recaps-tests.mjs`; `node scripts/daily-popups-tests.mjs`; `npm run -s format:check`. Rerun only after a change. Stop when they pass. Report ≤ 8 lines.

## Phase 2: automatic preparation (#1444)

The tools of #1445–#1451 (`agent:context`, `agent:diag`, `agent:test`, `agent:relay`, `agent:locate`, the split AGENTS.md and `docs/agents/ROUTING.md`) were measured against the optimized reference of this pilot.

### Setup

- Same commit as the pilot (`0d925b42`), same model (Claude Opus 5.5, default effort), fresh agent per run, worktree only, no git, network, Supabase, browser or sub-agent.
- **Reference** (`base`): the pilot's short sheet, **written by hand with the likely files** (prior knowledge of the author).
- **Phase 2** (`new`): the same task text, the new short AGENTS.md, and the sheet generated by `agent:context` (or `agent:relay` / `agent:diag`). No file named by a person.
- Scenarios: `diag` (#1389 diagnosis), `ui` (#1389 wording fix, FR/EN/ES, regression test), `resume` (finish a diagnosis from a relay note after another commit changed a covered file), `sync` (fictitious blocked-sync incident built on #1344, with injected personal data and a token).
- Measured: the harness usage line of each sub-agent run (`subagent_tokens`, tool uses, duration). Cache reads and writes, uncached input and output are **not available** in this harness (transcripts are not kept), so the totals are not comparable with the pilot table above. **Codex: not measured** (no Codex run available); nothing is extrapolated from Claude.
- One run per pair; two runs for the `new` diag and ui (the sheet was improved between them: title words and rare file names; this is tuning on the same cases).

### Results (Claude)

| Scenario | Run | Tokens | Tool uses | Duration | Accepted | Notes |
|---|---|---|---|---|---|---|
| diag | base | 67 834 | 3 | 24 s | yes | missed the review read path (`lumen_competition_ranking`) |
| diag | new 1 | 80 817 | 15 | 81 s | yes | found the review read path, the second half of the real fix (#1403) |
| diag | new 2 | 76 596 | 12 | 72 s | yes | |
| ui | base | 63 299 | 4 | 41 s | yes | 23/23 |
| ui | new 1 | 77 995 | 17 | 111 s | yes | test failed before the fix; also tried a browser suite |
| ui | new 2 | 74 657 | 12 | 90 s | yes | test failed before the fix; 4 Node suites |
| resume | base | 69 631 | 6 | 41 s | yes | flagged the stale test, did not rerun it |
| resume | new | 84 102 | 13 | 86 s | yes | flagged it from `agent:relay` and reran it on the new SHA |
| sync | base | 67 555 | 4 | 37 s | yes | the raw export, token and e-mail included, entered the agent context |
| sync | new | 69 050 | 6 | 44 s | yes | only the allow-list summary entered the context |

### Reading

- **Target missed.** Against the hand-written reference, Phase 2 costs +2 % (sync) to +18 % (ui, best run) tokens, 1.5× to 4× the tool calls and 1.2× to 3× the duration. The −40 % tokens and −50 % diagnosis time targets are **not** reached on these cases.
- **What the reference hides.** Its likely files come from someone who already knew the answer; in real use that knowledge has a cost that the reference does not count (see the pilot's limits). Phase 2 reaches the same acceptance with no file named by a person, which is the realistic starting point.
- **Quality and safety gains, measured:** the generated diagnosis found the path the hand sheet left out; the resume never reported a stale test as valid; the incident summary kept personal data and the token out of the agent context.
- **Where the extra cost goes:** reading the new AGENTS.md (about 5 k characters) and the sheet (about 4 k), then 8 to 13 extra calls to confirm hypotheses. The next lever is a sheet that already gives the exact windows of the top symbols (`agent:locate`), so confirming takes one call instead of several.
- Limits: one or two runs per pair, Claude only, totals as reported by the harness, cases already known to the author of the tools.

## Phase 3: which suites to run (#1523, 29/12/2026)

`npm run -s agent:suites` lists at most six suites tied to the current changes: direct and indirect imports,
repository paths read by the suite, same file name, then the rare ids, classes and function names shared with
the changed lines (browser suites load the whole page and import nothing). Local, under a second, no AI call.
**A shortlist to iterate with: `agent:test`, the full gate and the PR CI are unchanged and still mandatory.**

**Method.** 200 past changes of `main`, each replayed on its parent commit: does the selection find the suites
that the change itself had to edit (382 in all)? Tuned on one change out of two, checked on the other half.

| Selection, first 6 suites | Suites found (check half) | Changes with at least one |
|---|---|---|
| Rule of the current sheet (suites naming `/file.js`) | 59 / 191 (31 %) | 48 / 100 |
| Imports, paths, names | 101 / 191 (53 %) | 69 / 100 |
| + names shared with the changed lines (**delivered**) | 116 / 191 (61 %) | 77 / 100 |

Time of the short loop, three runs each: 1.2 s (`podium.js`), 0.9 s (`cloud-profile.js`), 0.35 s
(`operations.js`), against about 4 min 30 for all Node suites on the same machine.

**Tried and dropped, on the 60 changes whose ticket is readable:** the same ranking inside the ticket sheet,
before any edit, finds 38 suites out of 120 instead of 39: the limit there is guessing the files (85 out of
246), not the suites. Giving more weight to the title, or less to linked tickets, makes that guess worse
(79, 72 and 61). The sheet keeps its ranking and only names the new command.

**Limits.** Four edited suites out of ten are still missed. A suite edited with a change is a proxy: nothing says
the others would have stayed green. Tokens and calls per session: **not measured again**, on Claude or Codex; no
saving is claimed. Ticket texts are today's, possibly edited since.
