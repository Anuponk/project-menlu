# Agents · base de données et migrations

Chargé pour toute migration, fonction SQL, RLS, tâche planifiée ou requête de production. Lire aussi [cloud](cloud.md).

## Rules

- A migration is a **critical** task. Write it idempotent (`create or replace`, `if not exists`), with a fixture in `scripts/fixtures/` and a step in the `ledger-sql` job of `.github/workflows/canonical-ledger.yml`.
- Replay that job locally before pushing: disposable PostgreSQL, the job's `run` blocks in order (`.github/workflows/canonical-ledger.yml`), then your fixture. A fixture that only passes on production data is not a test.
- Applying a migration or any write on the production project needs the owner's explicit approval **each time**, after the PR is green. Prefer a dry run first (a `DO` block that ends with `raise exception`). Function bodies in production may contain CRLF: strip `\r` before matching.
- Reads on production stay bounded and aggregated; logs only through the bounded-log rule of [cloud](cloud.md). Never paste player rows, identifiers or free text into an issue, a PR or a summary.
- Never hardcode catalogue totals in SQL or fixtures: read them from the catalogue.
- Repository and production histories differ (applied as plain SQL, other apps, rehearsal schemas): read [migration-history](../architecture/migration-history.md) before assuming a file is or is not applied.
- With the daily web window active ([#1498](../DAILY_RELEASE_1498.md)), the public client can stay up to a day behind `main`: a migration must keep the version still online working (add first, remove in a later release).
- Classify every new migration in `scripts/release-compatibility.json` (#1462): does the client still online, or one restored by a rollback, keep working with it?
