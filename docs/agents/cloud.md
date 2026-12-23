# Agents · cloud, persistance et Supabase

Chargé pour auth, sauvegarde, synchronisation, progression ou tout appel Supabase. Règles déplacées telles quelles depuis AGENTS.md (#1450).

## Supabase Free-first

- Lumen is Free-first on Supabase. Every feature or instrumentation must minimise API/RPC calls, transferred bytes (egress), storage, Edge and Realtime executions and logs; prefer appropriate local work, aggregates, coherent caches, bounded queries, anti-loop guards, actionable structured logs, sampling/TTL and frugal alerts. Never read or send a whole profile when a digest or a bounded part suffices, without weakening server authority. No permanent DEBUG and no unbounded polling in production; scheduled jobs check for due work in SQL before any HTTP/Edge call. Never compromise progression, synchronisation, receipts, purchases, security, backups or diagnosis of critical incidents to save quota. Measure the quota impact before/after and document any exception. Details and audit: [Free-first observability](../OBSERVABILITY_946.md#sobriété-supabase-free-first-995).
- **Log queries are bounded (#1158).** Before any Supabase log consultation (MCP `query_logs`, Logs Explorer), run `node scripts/log-query-guard.mjs` and use the window it prints: explicit start and end (15 min by default, 2 h at most), one source, the service looked at, an aggregate first. A `LIMIT` bounds nothing. Never query logs without both timestamps (the tool then scans 24 h), never in a loop; beyond 2 h, a written reason, 2 h slices and 12 h in total. See [bounded log consultation](../OBSERVABILITY_946.md#consultation-bornée-des-logs-1158).

## Cloud persistence

- **Cloud persistence — blocking invariant:** before auth, persistence, progression or commerce edits, read [cloud contract](../DATA_AND_ARCHITECTURE.md#cloud-persistence-contract) and [cloud regression matrix](../TESTING.md#cloud-persistence-regression-matrix). Never overwrite newer cloud progress with stale local state. Offline data remains pending until acknowledged; server transactions/entitlements remain authoritative.
