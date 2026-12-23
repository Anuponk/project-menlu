-- Database hygiene from the #1430 audit, owner-validated on 2026-12-23. Idempotent.
-- #1435: retire the legacy push job, inactive since 1 December (#1032). Subscriptions are untouched.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job
     where jobname = 'lumen-push-reminders-hourly' and not active;
  end if;
end $$;

-- #1437 step 1: no call since 2026-08-01 (pg_stat_statements); the API roles lose execute.
-- Removal of the function, and of the other unused RPCs, waits 30 days of observation.
do $$
begin
  if to_regprocedure('public.lumen_has_analytics_cockpit()') is not null then
    revoke execute on function public.lumen_has_analytics_cockpit() from public, anon, authenticated;
  end if;
end $$;

-- #1438: index the foreign keys that point at a player, so deleting an account
-- (auth.users, #316) does not scan these tables. Catalogue keys are left as they are.
do $$
declare
  t record;
begin
  for t in select * from (values
      ('lumen.circle_links', 'created_by', 'circle_links_created_by_idx'),
      ('lumen.circles', 'owner_user_id', 'circles_owner_user_id_idx'),
      ('lumen.difficulty_ratings', 'user_id', 'difficulty_ratings_user_id_idx'),
      ('lumen.historical_performance', 'user_id', 'historical_performance_user_id_idx'),
      ('lumen.social_challenge_participations', 'participant_user_id', 'social_challenge_participations_participant_idx'),
      ('lumen_commands.adventure_access_audit', 'actor', 'adventure_access_audit_actor_idx'),
      ('lumen_commands.daily_guest_runs', 'bound_owner', 'daily_guest_runs_bound_owner_idx'),
      ('lumen_commands.play_invitation_audit', 'actor', 'play_invitation_audit_actor_idx'),
      ('lumen_commands.premium_grant_events', 'actor_id', 'premium_grant_events_actor_id_idx'),
      ('lumen_commands.ranking_import_backup', 'user_id', 'ranking_import_backup_user_id_idx'),
      ('lumen_commands.support_access', 'actor', 'support_access_actor_idx')
    ) as v(tbl, col, idx)
  loop
    if to_regclass(t.tbl) is not null and exists (select 1 from pg_attribute
        where attrelid = to_regclass(t.tbl) and attname = t.col and not attisdropped) then
      execute format('create index if not exists %I on %s (%I)', t.idx, t.tbl, t.col);
    end if;
  end loop;
end $$;

-- #1438: auth.uid() evaluated once per query, not once per row (advisor auth_rls_initplan).
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'lumen' and tablename = 'entitlements'
             and policyname = 'read own lumen entitlements') then
    alter policy "read own lumen entitlements" on lumen.entitlements using ((select auth.uid()) = user_id);
  end if;
end $$;

-- #1443: the #391 test schema has no data and no caller; lumen_recette stays.
drop schema if exists lumen_391_test cascade;
