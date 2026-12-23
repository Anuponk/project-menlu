-- #1436: optional statistics are summarised, then purged after 90 days, and the cockpit shows the
-- same first visits, daily players and account activity before and after the purge.
-- Synthetic data in the disposable ledger database only; everything is rolled back.
do $$begin
 if current_database()<>'lumen_test' then raise exception 'Disposable fixture requires the isolated test database';end if;
end $$;
\ir ../../supabase/migrations/20261223140000_analytics_rollup_1436.sql
\ir ../../supabase/migrations/20261223140000_analytics_rollup_1436.sql
\ir ../../supabase/migrations/20261223160000_analytics_purge_gameplay_1436.sql
\ir ../../supabase/migrations/20261223160000_analytics_purge_gameplay_1436.sql
begin;
do $$
declare
 admin uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
 today timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
 before_c jsonb; after_c jsonb; before_y jsonb; after_y jsonb; before_acc jsonb; after_acc jsonb;
 n integer; r jsonb;
begin
 -- Only the synthetic events of this fixture.
 delete from lumen.analytics_events;
 delete from lumen_commands.analytics_players; delete from lumen_commands.analytics_daily;
 delete from lumen_commands.analytics_daily_players; delete from lumen_commands.analytics_rollup_state;
 insert into auth.users(id) values (admin), (a), (b);
 insert into lumen.users(user_id) values (a), (b) on conflict do nothing;
 insert into lumen.internal_capabilities(user_id, capability) values (admin, 'analytics_cockpit');
 insert into lumen.analytics_events(user_id, anonymous_id, event_name, session_id, occurred_at, properties) values
  (a, 'anon-1436-a', 'session_start', 'sa1', today - interval '120 days' + interval '10 hours', '{"traffic_type":"human"}'),
  (a, 'anon-1436-a', 'attempt_started', 'sa1', today - interval '120 days' + interval '11 hours', '{"traffic_type":"human"}'),
  (a, 'anon-1436-a', 'session_start', 'sa2', today - interval '1 day' + interval '9 hours', '{"traffic_type":"human"}'),
  (b, 'anon-1436-b', 'session_start', 'sb1', today - interval '100 days' + interval '8 hours', '{"traffic_type":"human"}'),
  (null, 'anon-1436-c', 'session_start', 'sc1', today - interval '120 days' + interval '7 hours', '{"traffic_type":"human"}'),
  (null, 'anon-1436-q', 'session_start', 'sq1', today - interval '110 days', '{"traffic_type":"human","qa_mode":"1"}'),
  (a, 'anon-1436-a', 'attempt_started', null, today - interval '120 days' + interval '12 hours', '{"traffic_type":"human","basis":"audience","attempt_id":"x1436"}');

 -- Nothing summarised yet: the purge deletes nothing.
 assert lumen_commands.purge_rolled_analytics() = 0, 'no purge before the first summary';

 perform set_config('request.jwt.claim.sub', admin::text, true);
 before_c := public.lumen_admin_cockpit(7);
 before_y := public.lumen_admin_cockpit(365);
 select jsonb_object_agg(x.user_id::text, jsonb_build_array(x.last_activity, x.current_quest)) into before_acc
   from public.lumen_admin_accounts(1000) x where x.user_id in (a, b);
 perform set_config('request.jwt.claim.sub', '', true);

 loop r := lumen_commands.roll_up_analytics(today); exit when (r->>'days')::integer = 0; end loop;
 assert (select rolled_until from lumen_commands.analytics_rollup_state) = today, 'summary reaches today';
 assert (select players from lumen_commands.analytics_daily_players where day = (today - interval '120 days')::date) = 2,
   'two players on the oldest day (QA excluded)';
 assert (select count(*) from lumen_commands.analytics_players where user_id = a) = 1, 'one summary row per account';
 assert not exists (select 1 from lumen_commands.analytics_players where player_key like 'a:anon-1436-q%'), 'QA traffic is not summarised';

 n := lumen_commands.purge_rolled_analytics();
 -- Owner decision of 2026-12-23: every summarised optional event older than 90 days goes, gameplay
 -- evidence included (4 sessions, 1 attempt, the QA one never summarised); audience events stay.
 assert n = 5, format('five optional events older than 90 days purged, got %s', n);
 assert not exists (select 1 from lumen.analytics_events where session_id = 'sa1'), 'old gameplay evidence is purged once summarised';
 assert exists (select 1 from lumen.analytics_events where properties->>'basis' = 'audience'), 'audience events keep their own retention';
 assert exists (select 1 from lumen.analytics_events where session_id = 'sa2'), 'recent events stay';

 perform set_config('request.jwt.claim.sub', admin::text, true);
 after_c := public.lumen_admin_cockpit(7);
 after_y := public.lumen_admin_cockpit(365);
 select jsonb_object_agg(x.user_id::text, jsonb_build_array(x.last_activity, x.current_quest)) into after_acc
   from public.lumen_admin_accounts(1000) x where x.user_id in (a, b);
 perform set_config('request.jwt.claim.sub', '', true);

 -- Parity: a player first seen 120 days ago who came back yesterday is still returning, not new.
 assert after_c->'summary'->'new_players' = before_c->'summary'->'new_players', 'new players unchanged';
 assert after_c->'summary'->'returning_players' = before_c->'summary'->'returning_players', 'returning players unchanged';
 assert (before_c->'summary'->>'returning_players')::integer = 1, 'the fixture player returns';
 assert after_y->'daily' = before_y->'daily', format('daily players unchanged: %s vs %s', after_y->'daily', before_y->'daily');
 assert after_acc = before_acc, format('account activity unchanged: %s vs %s', after_acc, before_acc);

 -- Erasure inventory: the per-player summary is deleted with the account.
 assert exists (select 1 from lumen_privacy.policy() where ns = 'lumen_commands' and rel = 'analytics_players'
   and uid_col = 'user_id' and action = 'delete'), 'analytics_players is erased with the account';
 assert not has_function_privilege('authenticated', 'lumen_commands.roll_up_analytics(timestamptz)', 'execute'), 'internal job only';
 begin
   perform lumen_commands.purge_rolled_analytics(interval '7 days');
   raise exception 'short retention accepted';
 exception when sqlstate '22023' then null;
 end;
end $$;
rollback;
