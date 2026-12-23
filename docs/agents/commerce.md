# Agents · achats, monnaie et droits

Chargé pour boutique, Premium, Stripe, Google Play, monnaie ou droits. Lire aussi [cloud](cloud.md).

## Currency and receipts

- Spendable currency never reconciles by numeric maximum. Wallet/legacy/canonical receipts, exact server cursors and current read-back own the result. A pending navigation view must never be serialized as rewards, badges, entitlements or a confirmed save. See the P0 cutover/runbook in `docs/CLOUD_RECOVERY_391.md`.

## Payment providers

- Stripe and Google Play: follow [STRIPE_730](../STRIPE_730.md) and [PREMIUM_1030](../PREMIUM_1030.md) (Google Play purchases); test keys only in tests, live keys never in the repository, an issue, a PR or a log. Entitlements stay server-authoritative.
