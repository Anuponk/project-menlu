-- #1458: emergency pauses on synthetic accounts. Everything is rolled back.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true),
         set_config('request.jwt.claims', case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, true)
$$;
create or replace function pg_temp.refused(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  if sqlstate <> p_state then raise exception 'expected % from %, got %: %', p_state, p_sql, sqlstate, sqlerrm; end if;
  return true;
end $$;
do $$
declare
  boss constant uuid := '00000000-0000-4000-8000-000000014581';
  player constant uuid := '00000000-0000-4000-8000-000000014582';
  expired constant uuid := '00000000-0000-4000-8000-000000014583';
  m text; r jsonb; flags_before jsonb; flags_after jsonb; n integer;
  call text;
begin
  insert into auth.users(id) values (boss), (player), (expired);
  insert into lumen.internal_capabilities(user_id, capability) values (boss, 'analytics_cockpit');
  insert into lumen.internal_capabilities(user_id, capability, expires_at) values (expired, 'analytics_cockpit', now() - interval '1 day');
  select jsonb_object_agg(f.name, f.enabled) into flags_before from lumen_commands.feature_flags f;

  -- Nothing is paused by the migration itself.
  assert public.lumen_paused_modules() = '{}'::text[], 'no module is paused by default';

  -- Administrators only: visitor, player, expired capability, borrowed identity.
  call := 'select public.lumen_admin_module_pause(%L, ''pause'', ''daily'', ''test'')';
  perform pg_temp.act(null);
  assert pg_temp.refused(format(call, player), '42501'), 'visitor';
  perform pg_temp.act(player);
  assert pg_temp.refused(format(call, player), '42501'), 'player';
  assert pg_temp.refused(format(call, boss), '42501'), 'another identity';
  assert pg_temp.refused(format('select public.lumen_admin_module_pause(%L)', player), '42501'), 'a player cannot read the reasons';
  perform pg_temp.act(expired);
  assert pg_temp.refused(format(call, expired), '42501'), 'expired capability';
  assert public.lumen_paused_modules() = '{}'::text[], 'a refusal changes nothing';
  assert not has_table_privilege('authenticated', 'lumen_commands.module_pauses', 'select'), 'private table';
  assert not has_table_privilege('authenticated', 'lumen_commands.module_pause_audit', 'select'), 'private audit';
  assert has_function_privilege('anon', 'public.lumen_paused_modules()', 'execute'), 'a guest reads the names';
  assert not has_function_privilege('anon', 'public.lumen_admin_module_pause(uuid,text,text,text)', 'execute'), 'never anonymous';

  -- Every module: paused, seen by players, resumed. A repeated action is a no-op.
  perform pg_temp.act(boss);
  assert pg_temp.refused(format('select public.lumen_admin_module_pause(%L, ''pause'', ''daily'', '' '')', boss), '22023'), 'reason required';
  assert pg_temp.refused(format('select public.lumen_admin_module_pause(%L, ''pause'', ''game'', ''test'')', boss), '22023'), 'unknown module';
  assert pg_temp.refused(format('select public.lumen_admin_module_pause(%L, ''drop'', ''daily'', ''test'')', boss), '22023'), 'unknown action';
  foreach m in array array['rankings','daily','notifications','purchases','social','animations'] loop
    r := public.lumen_admin_module_pause(boss, 'pause', m, 'incident simulé');
    assert (r->>'changed')::boolean and public.lumen_paused_modules() = array[m], m || ' paused alone';
    r := public.lumen_admin_module_pause(boss, 'pause', m, 'double appui');
    assert not (r->>'changed')::boolean, 'a second pause changes nothing';
    assert (select x->>'reason' from jsonb_array_elements(r->'modules') x where x->>'module' = m) = 'incident simulé', 'first reason kept';
    r := public.lumen_admin_module_pause(boss, 'resume', m);
    assert (r->>'changed')::boolean and public.lumen_paused_modules() = '{}'::text[], m || ' resumed';
  end loop;
  select count(*) into n from lumen_commands.module_pause_audit a where a.actor = boss;
  assert n = 12, 'one trace per real change, got ' || n;

  -- Web payments: no new session during the pause, usual answers before and after.
  assert pg_temp.refused(format('select public.lumen_stripe_checkout_begin(%L, ''none'', null)', player), '22023'), 'usual control before';
  perform public.lumen_admin_module_pause(boss, 'pause', 'purchases', 'incident simulé');
  assert public.lumen_stripe_checkout_begin(player, 'none', null) = '{"result":"not_eligible"}'::jsonb, 'no new payment';
  perform public.lumen_admin_module_pause(boss, 'resume', 'purchases');
  assert pg_temp.refused(format('select public.lumen_stripe_checkout_begin(%L, ''none'', null)', player), '22023'), 'usual control after';
  -- #1030: an account already Premium is refused a second payment, as before this migration.
  update lumen_commands.store_products set active = true where product_id = 'lumen-premium';
  perform public.lumen_record_purchase('play', 'p-1458', player, 'lumen-premium', 499, 'EUR', 'paid');
  assert lumen_commands.is_premium(player), 'premium fixture';
  assert public.lumen_stripe_checkout_begin(player, 'lumen-premium', now()) = '{"result":"already_owned"}'::jsonb, 'premium never paid twice';

  -- Notifications: nothing reserved, nothing written, and the job stops before any call.
  assert pg_temp.refused('select public.lumen_reserve_daily_push_v1(0)', '22023'), 'sender live before';
  perform public.lumen_admin_module_pause(boss, 'pause', 'notifications', 'incident simulé');
  assert public.lumen_reserve_daily_push_v1(0) = '[]'::jsonb and public.lumen_reserve_friend_challenge_push_v1(0) = '[]'::jsonb
     and public.lumen_reserve_social_result_push_v1(0) = '[]'::jsonb, 'three senders at rest';
  assert lumen_commands.run_social_push_job(now()) = 0, 'job at rest';
  perform public.lumen_admin_module_pause(boss, 'resume', 'notifications');
  assert pg_temp.refused('select public.lumen_reserve_daily_push_v1(0)', '22023'), 'sender live after';

  -- Launch switches are untouched by twelve pauses and resumes.
  select jsonb_object_agg(f.name, f.enabled) into flags_after from lumen_commands.feature_flags f;
  assert flags_before = flags_after, 'launch switches unchanged';

  -- An erased administrator leaves the trace without a name.
  delete from lumen.internal_capabilities where user_id = boss;
  delete from auth.users where id = boss;
  assert (select count(*) from lumen_commands.module_pause_audit a where a.actor is null) >= 12, 'trace kept, actor forgotten';
end $$;
rollback;
\echo 'module pauses #1458: ok'
