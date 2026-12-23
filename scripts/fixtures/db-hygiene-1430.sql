-- Database hygiene of #1430 (#1435, #1437, #1438, #1443): stand-ins for the production-only
-- objects, the migration replayed twice, then every effect checked. Rolled back.
begin;
create schema lumen_391_test;
create table lumen_391_test.canonical_reward_events(id int);
do $$ begin
  if to_regrole('anon') is null then create role anon nologin; end if;
  if to_regrole('authenticated') is null then create role authenticated nologin; end if;
end $$;
create function public.lumen_has_analytics_cockpit() returns boolean language sql security definer as 'select false';
grant execute on function public.lumen_has_analytics_cockpit() to anon, authenticated;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
alter table lumen.entitlements enable row level security;
create policy "read own lumen entitlements" on lumen.entitlements for select to authenticated using (auth.uid() = user_id);
\i supabase/migrations/20261223120000_db_hygiene_1430.sql
\i supabase/migrations/20261223120000_db_hygiene_1430.sql
do $$
declare n int;
begin
  assert to_regnamespace('lumen_391_test') is null, 'test schema dropped';
  assert not has_function_privilege('anon', 'public.lumen_has_analytics_cockpit()', 'execute'), 'anon loses execute';
  assert not has_function_privilege('authenticated', 'public.lumen_has_analytics_cockpit()', 'execute'), 'authenticated loses execute';
  select count(*) into n from pg_indexes where indexname in ('circle_links_created_by_idx','circles_owner_user_id_idx',
    'difficulty_ratings_user_id_idx','historical_performance_user_id_idx','social_challenge_participations_participant_idx',
    'adventure_access_audit_actor_idx','daily_guest_runs_bound_owner_idx','play_invitation_audit_actor_idx',
    'premium_grant_events_actor_id_idx','ranking_import_backup_user_id_idx','support_access_actor_idx');
  -- Only the columns of this replay: production has all eleven (checked before applying).
  assert n = (select count(*) from (values ('lumen.circle_links','created_by'),('lumen.circles','owner_user_id'),('lumen.difficulty_ratings','user_id'),
    ('lumen.historical_performance','user_id'),('lumen.social_challenge_participations','participant_user_id'),('lumen_commands.adventure_access_audit','actor'),
    ('lumen_commands.daily_guest_runs','bound_owner'),('lumen_commands.play_invitation_audit','actor'),('lumen_commands.premium_grant_events','actor_id'),
    ('lumen_commands.ranking_import_backup','user_id'),('lumen_commands.support_access','actor')) v(t,c)
    join pg_attribute a on a.attrelid=to_regclass(v.t) and a.attname=v.c and not a.attisdropped), format('one index per player foreign key, got %s', n);
  assert n >= 10, format('at least ten indexes created in the replay, got %s', n);
  assert (select qual from pg_policies where tablename = 'entitlements' and policyname = 'read own lumen entitlements')
         ilike '%select auth.uid()%', 'policy reads auth.uid() once per query';
end $$;
rollback;
