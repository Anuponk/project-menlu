# Agents · livraison (PR, CI, cycle des tickets)

Chargé pour toute tâche qui ouvre une PR. Règles déplacées telles quelles depuis AGENTS.md (#1450).

## Fresh clone before any work — mandatory

- Before every task (investigation, fix, feature, documentation or backlog review), make a **fresh clone** of the remote repository (`git clone https://github.com/Anuponk/lumen.git`) into a new, empty directory outside the user's existing checkout (for example a temporary/scratch directory), then create the task branch from the freshly cloned `main`. Never start work in, or reuse, a pre-existing local checkout.
- The user's local checkout may be on an unrelated branch, behind `origin/main`, or contain untracked/uncommitted files (IDE folders, release builds, local saves). Never modify, stash, reset, clean, commit or push from it; leave it exactly as found.
- Read, edit, test, commit and push only from the fresh clone. If dependencies are needed, install them in the clone (e.g. `npm ci`). Record the cloned `main` SHA in notes and in the PR report.
- If cloning is impossible (no network, authentication failure), stop and report the blocker instead of silently falling back to the local checkout; work locally only with the owner's explicit approval.
- Remove the temporary clone once the PR is merged or the task is handed off, after confirming nothing unpushed remains.

## Execution efficiency and bounded scope

- Classify each task before editing: **light** (isolated UI/docs, no state or contract change), **standard** (bounded feature/bug), or **critical** (auth, cloud persistence, progression, rewards, commerce, migrations, historical records). Classification guides investigation and iteration, **not** permission to skip mandatory tests or contracts. Escalate when evidence shows wider impact.
- State a brief scope plan: user-visible outcome, likely owning modules from the feature map, risks/invariants, and initial focused tests. Do not combine unrelated backlog issues or refactor adjacent systems without necessity; record newly found work separately. Never silently defer a correctness or data-loss blocker.
- Read only the relevant map rows and bounded source excerpts first. Avoid repeatedly dumping full files, complete test logs, or unchanged documentation. Prefer existing scripts over generating one-off tracked helpers; put disposable scripts/logs outside the repository and remove any temporary artifacts before PR.
- Iterate with affected tests and nearby regression checks. Before opening the PR, run the affected/targeted checks locally (plus `npm run format:check` and documentation checks); the **pull-request CI is the full validation gate** (quality gate with browser suites, SQL ledger, cloud contract, reconciliation, documentation) and must be fully green before merge. Do not weaken or bypass gates to save tokens. If the same unchanged gate already passed for the exact commit, reuse that evidence instead of rerunning it. After a code change, rerun impacted checks and any mandatory final gate.
- After **two similar failed attempts**, stop speculative edits, summarize the observed failure and root-cause evidence, and reassess. If blocked or the investigation grows beyond the agreed task, report current changes, tests, unresolved risks and a proposed next step; do not merge unsafe or unvalidated changes.
- Claude and Codex: group compatible, related tickets into as few PRs as practical to minimize CI wait time. Test the batch locally before pushing. Link each ticket with its own acceptance checklist and keep all required checks. Split only when dependencies, risk or independent rollback require it. Separate server activation, production migrations and real-device acceptance from implementation when safe; do not claim they are complete. Do not change the established issue lifecycle or automatic merge authorization when all applicable checks actually pass.
- At completion, report concise evidence: files/areas changed, targeted/full tests actually run, PR/commit, CI/deployment state, and outstanding manual or production checks. Duration and token use should be measured from Codex session data when available; do not infer token savings from elapsed time alone.

## Validate and deliver

- For applicable bug fixes: reproduce with a business-behavior regression test, run it and confirm the expected failure, identify the root cause, fix the code, then confirm the test passes. Run neighboring tests and required pre-PR checks. After two similar failures, re-examine the diagnosis instead of stacking empirical fixes. Never weaken a test to obtain a pass; a broken fixture needs contract evidence and replacement coverage of both cases.
- Use `npm run test:affected` (or `node scripts/test-affected.mjs`) during corrections; inspect `--list` when needed. Group related fixes, retain only useful error output, and do not repeat unchanged validations without new evidence. Do **not** run `npm run test:full` locally by default: the PR CI runs the full gate for every non-documentation change. Run it locally only to reproduce or diagnose a CI failure, or when CI cannot execute a required suite. Targeted success does not replace the CI gate or applicable manual/real-device requirements. See [local selection](../TESTING.md#local-affected-tests-phase-2).
- Every code/gameplay/feature change updates its test contract in the same change, retaining regressions. Gameplay changes require complete in-app `runHintTests()` and strict catalogue audit; see [TESTING](../TESTING.md) for applicable commands and other mandatory checks. Board input changes require mobile tap/drag verification.
- Documentation-only changes require path/link checks, contract-preservation review and `git diff --check`; do not claim unexecuted runtime validation. Maintain maps when ownership/entry points/commands change, without duplicating product contracts.
- Complete the PR template's cloud-impact section; include Onboarding impact, actual validation and outstanding limits. Keep summaries short and evidence-based.
- User requests to implement, fix or update this repository implicitly authorize creating the PR and merging it once the work is complete and all applicable required checks pass. Proceed without asking for a separate merge confirmation unless the user explicitly requests review first, a draft or no merge. Existing test, data-preservation and branch-protection requirements still apply; do not bypass failed checks.
- A push or merge is not proof of production release; follow [RELEASE](../RELEASE.md), report the SHA and verify the intended deployment when releasing.

## Documentation maintenance for future changes

- Treat code and the owning documentation as one change. When modifying badges, shards, progression, onboarding, cloud persistence, catalogue or test commands, review and update the relevant existing document in the same PR; state explicitly when no text change is needed.
- The documentation consistency CI is a narrow drift detector, not a substitute for reading current code and running tests. Never change product behavior solely to make a documentation check green.
- When a check detects a discrepancy, verify source, tests and intended product rule before editing the document. Avoid duplicated rules across new documents.

## Issue lifecycle and acceptance — mandatory for every future task

- Treat GitHub issue state and functional validation as separate facts. Workflow: **To do → In progress → To be tested → Done**, with **On hold** as a reversible paused state. A PR with passing CI, merge or production deployment is **not** sufficient to declare functional validation complete.
- When implementation and required automated checks are finished, record the exact PR/commit, relevant deployment SHA if applicable, and remaining manual/physical acceptance scenarios. Set the project's **Status = To be tested** when a GitHub Project Status field exists and is writable. If the field is unavailable, preserve the issue as OPEN with a **to-be-tested** label if available, or a clear **[TO BE TESTED]** status entry in an issue comment; do not silently assume Done.
- **Do not close an issue automatically on merge.** Close as **Done** only when the acceptance criteria are demonstrated by sufficient evidence (including real mobile/multi-device validation where called for) or when the repository owner explicitly requests closure. If explicitly closed before manual validation, document that remaining testing is unverified, never claim a live check happened.
- If verification fails, return the issue to **In progress**, reproduce the failure and reopen as necessary. For tests not run, say **not tested** rather than **passed**.
- Each PR completion report must distinguish: **development complete**, **CI passed**, **merged**, **deployed with exact SHA**, **functional testing pending/completed**, and **issue closed**. Keep a short test checklist with device/browser, reproduction, expected outcome and result.
- Apply this workflow to **all new and existing backlog issues**, not only synchronization. During backlog reviews, cross-check open issues against merged PRs and commits; classify implemented-but-unverified work as **To be tested**, instead of calling it unimplemented.

## On hold status

- Use **On hold** when a task is intentionally paused by a decision, unmet dependency, external blocker, unavailable test environment, or deferred priority. This is **not** synonymous with To do, In progress, or To be tested.
- Every On hold issue must record **why it is paused**, **what unblocks it**, and **when or under what condition to review it again**. Keep it open and preserve implementation/test evidence.
- When unblocked, restore the appropriate prior status: To do if not started, In progress if work resumes, or To be tested when implementation is ready for acceptance. Never auto-close On hold issues.
- Set GitHub Project Status = On hold if writable; otherwise add an `on-hold` label, with a comment explaining the blocker. Remove stale status labels when changing state.
