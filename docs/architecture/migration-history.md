# Migration history: repository and production (#1441)

Snapshot of 2026-12-23 (main `8071443c`, production project `tjdjlavmusmncuszhsuw`). Read-only comparison; nothing was replayed. Refresh it with the queries at the end before relying on it.

## Summary

- **190** migration files in `supabase/migrations/` (before #1430 lot B), **206** entries in `supabase_migrations.schema_migrations`.
- **146** files match a production entry by name (the production version is the time of application: migrations applied through the API get a new timestamp).
- **40** files have no entry but their objects exist in production: they were applied as plain SQL (SQL editor or `execute_sql`), so the history table does not record them. They are **applied**.
- **3** files create no object that can be checked by name (pure grants, patches): status **unknown**, compare their effect before relying on them.
- **1** file is deliberately **not applied**: `20261022192259_lumen_technical_retention.sql` (retention stamps, prepared but waiting for the privacy release gate, see `docs/PRIVACY_RELEASE_CHECKLIST.md`).
- **60** production entries have no file: 11 belong to the other apps of the shared project, 12 to the private rehearsal schemas (`lumen_recette`, the former `lumen_391_test`, erasure QA), **37** are Lumen changes made before the repository kept every migration (October) or applied under another name.

## Rebuilding a Lumen database

1. The repository alone does **not** rebuild production: the Lumen schema of early October (the first prod-only entries below) has no file. The `ledger-sql` job of `.github/workflows/canonical-ledger.yml` is the reference rebuild: it starts from its own bootstrap fixtures, then applies the files it lists, in order.
2. To compare a rebuilt database with production, compare function definitions (`pg_get_functiondef`), not the history table.
3. Never replay a file on production to "fill the history": many files patch function bodies in place and are only idempotent on the state they were written for.
4. New migrations: one file per change, applied once with owner approval; the file name is the source of truth even when the production version differs.

## Files applied without a history entry

- `20261005_lumen_remove_catalogue_ceilings.sql`
- `20261007_lumen_social_challenge_dynamic_catalog.sql`
- `20261022184145_lumen_account_rights_export.sql`
- `20261023211412_historical_claim_rollout.sql`
- `20261024042823_sync_cohort_activation_control.sql`
- `20261101180000_lumen_self_erasure.sql`
- `20261114120000_lumen_full_account_deletion.sql`
- `20261115180000_admin_adventure_access_724.sql`
- `20261115200000_purchases_mastery_store_728.sql`
- `20261115210000_mastery_completion_fix_728.sql`
- `20261115220000_play_purchase_gateway_729.sql`
- `20261116090000_pause_daily_light_streak_752.sql`
- `20261116195500_feature_flags_privacy_752.sql`
- `20261116200000_purchase_accounting_records_732.sql`
- `20261117120000_stripe_checkout_test_730.sql`
- `20261117180000_stripe_live_switch_730.sql`
- `20261120120000_sky_upgrade_offers_865.sql`
- `20261122090000_daily_challenge_882.sql`
- `20261122130000_private_circles_929.sql`
- `20261122200000_admin_activity_mail_950.sql`
- `20261122210000_critical_incidents_947.sql`
- `20261122220000_performance_monitor_948.sql`
- `20261122230000_health_cockpit_949.sql`
- `20261124100000_friend_find_972.sql`
- `20261124130000_monitor_settings_947_948.sql`
- `20261126200100_constellation_rankings_974.sql`
- `20261127200000_premium_foundation_1030.sql`
- `20261128090000_premium_mixed_sky_1030.sql`
- `20261128120000_admin_activity_1044.sql`
- `20261128150100_admin_activity_phases_1044.sql`
- `20261204190000_chapter_ii_publication_1175.sql`
- `20261204210000_cockpit_players_window_1213.sql`
- `20261206150000_cockpit_capacity_versions_1217.sql`
- `20261206160000_cockpit_availability_1215.sql`
- `20261206180000_cockpit_players_360_1209.sql`
- `20261206190000_cockpit_explorer_1216.sql`
- `20261206200000_audience_measurement_1251.sql`
- `20261206210000_cockpit_explorer_suite_1252.sql`
- `20261222100000_q6_unconfirmed_1386.sql`
- `20261222110000_adventure_podium_notifications_1388.sql`

## Files with unknown status

- `20261007_lumen_admin_player_identity_rollup.sql`
- `20261114090000_onboarding_grid_revision_650.sql`
- `20261122100000_daily_anon_revoke_882.sql`

## Production entries without a file

Lumen:

- `create_lumen_schema`
- `create_lumen_progress`
- `add_lumen_progress_rpc`
- `add_lumen_daily_streak`
- `add_lumen_analytics_and_entitlements`
- `add_lumen_beta_feedback`
- `add_lumen_push_reminders`
- `fix_lumen_push_cron_header`
- `add_lumen_profiles`
- `fix_lumen_anonymous_analytics_rpc`
- `add_lumen_player_analytics_view`
- `lumen_atomic_daily_rewards`
- `lumen_historical_trophies`
- `lumen_social_identity_merge`
- `lumen_recover_no_error_80pct_mastery`
- `lumen_expose_historical_no_error`
- `lumen_daily_push_preferences`
- `lumen_admin_players_human_traffic_and_schema_reload`
- `lumen_cockpit_embedded_players`
- `lumen_cockpit_restore_pre_players`
- `lumen_admin_players_rpc_v2`
- `lumen_admin_feedback_players_transport`
- `lumen_admin_players_group_authenticated_identity`
- `restore_lumen_admin_feedback_original_contract`
- `lumen_admin_player_snapshot_table`
- `refresh_postgrest_schema_cache_for_player_snapshot`
- `fix_player_snapshot_rls_v2`
- `fix_admin_snapshot_authenticated_progress`
- `admin_accounts_progress_from_progress_table`
- `refresh_admin_snapshot_progress`
- `admin_accounts_lumen_users_only`
- `lumen_social_challenge_remove_100_limit`
- `lumen_social_challenge_rpc_remove_100_limit`
- `daily_challenge_anon_revoke_882`
- `admin_cockpit_materialized_owners_962`
- `configure_lumen_daily_push_cron_1034_inactive`
- `expansion_opening_1266_origin`

Rehearsal schemas:

- `lumen_391_isolated_schema`
- `lumen_391_isolated_rpc`
- `create_lumen_recette_schema`
- `install_lumen_recette_command_structure`
- `install_lumen_recette_guest_receipts`
- `install_lumen_recette_fault_injection`
- `bind_recette_commands_to_private_claim_reader`
- `install_recette_cohort_control`
- `historical_claim_and_closed_cohort_control`
- `support_574_private_recipe_verification`
- `qa_lumen_erasure_isolated_namespaces_20261104`
- `qa_lumen_erasure_schema_guard_verification_20261104`

Other apps of the shared project (out of scope):

- `nounou_calendar_exceptions`
- `schedule_nounou_calendar_refresh`
- `create_noel_famille_private_schema`
- `noel_family_secure_api`
- `noel_gift_givers_assignment`
- `noel_givers_secure_rpc`
- `noel_donor_secure_claims`
- `noel_guest_shared_invitation`
- `noel_guest_persist_identity`
- `fix_noel_guest_invitation_random_bytes_schema`
- `add_echeanciers`

## Refresh

- Production entries: `select version, name from supabase_migrations.schema_migrations order by version` (read-only).
- A file without an entry: check one object it creates (`to_regprocedure`, `to_regclass`) before calling it missing.
