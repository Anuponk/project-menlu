# Agents · diagnostic

Chargé pour un bug ou un incident avant toute correction.

## Locate before reading

- In the fresh clone, start with `git status --short`, the symptom and affected invariant. Use [feature-map](../architecture/feature-map.md) to select modules, then relevant rows of [dependency-map](../architecture/dependency-map.md) and [test-map](../architecture/test-map.md). Do not load all maps by default.
- Follow the eight steps in [debugging-guide](../architecture/debugging-guide.md). Search symbols/references with scoped `rg -n`; discover paths with `rg --files`. Read bounded excerpts, then recent `git log`/`git show` for those paths. Broaden only when evidence requires it.
- Confirm root cause with a reproduction, assertion or trace before corrective edits. Distinguish hypotheses from confirmed causes; reuse verified [bug-history](../architecture/bug-history.md) entries.
- Match effort to complexity. No parallel agents for simple work. When delegation is justified, assign disjoint investigations and share evidence instead of repeating reads.
- Preserve useful context: keep short notes of inspected paths, symbols, evidence, decisions and remaining questions. Re-read only changed/newly relevant excerpts. Transfer durable findings to repository documentation with a Git reference.
- Keep detailed logs in local temporary files outside tracked sources; show only relevant errors and a short result. Never include credentials, personal data or player saves. Distinguish mocks, browser checks and live validation; report only tests actually run.

## Tools

- `npm run -s agent:context -- <issue>` gives the likely files, tests and contracts with proofs and hypotheses kept apart.
- `npm run -s agent:diag -- <incident.json>` turns an already authorised cockpit export or bounded log aggregate into an anonymised summary (allow-list). It never collects anything new.
- Production logs: see the bounded-log rule in [cloud](cloud.md).

- A failed production journey (#1457) with `hostRefusals` above zero is the o2switch filter, not the version.
