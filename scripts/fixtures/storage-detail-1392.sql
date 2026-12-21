-- #1392: storage detail on the outbox observation and in the player-health read.
-- Disposable database only, invented identities. Runs after the chantier E fixture.
do $$begin
 if current_database()<>'lumen_test' then raise exception 'Disposable storage fixture requires lumen_test';end if;
end $$;
-- Hosted Supabase grants anon EXECUTE on new public functions: the explicit revokes
-- of the migration must hold anyway. Applied twice: additive and idempotent.
alter default privileges in schema public grant execute on functions to anon,authenticated;
\ir ../../supabase/migrations/20261222130000_storage_detail_1392.sql
\ir ../../supabase/migrations/20261222130000_storage_detail_1392.sql
alter default privileges in schema public revoke execute on functions from anon,authenticated;
begin;
do $$
declare
  player constant uuid := '00000000-0000-4000-8000-000000001392';
  admin constant uuid := '00000000-0000-4000-8000-000000001393';
  client uuid := gen_random_uuid(); session uuid := gen_random_uuid();
  detail constant jsonb := '{"c":{"progress":1024,"backups":7296,"logs":64},"f":{"CloudReconcileLocal":[2,1664],"Checkpoint":[2,512],"Other":[1,64]}}';
  row lumen_commands.outbox_health%rowtype; y jsonb; bad jsonb;
begin
  assert not has_function_privilege('anon', 'public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text)', 'execute');
  assert has_function_privilege('authenticated', 'public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text)', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.valid_storage_detail(jsonb)', 'execute');
  -- Installed clients keep their overloads.
  assert to_regprocedure('public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text)') is not null;
  assert to_regprocedure('public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,text)') is not null;

  insert into auth.users(id) values (player), (admin) on conflict do nothing;
  insert into lumen.users(user_id) values (player) on conflict do nothing;
  insert into lumen.internal_capabilities(user_id, capability) values (admin, 'analytics_cockpit') on conflict do nothing;

  perform set_config('request.jwt.claim.sub', player::text, true);
  -- Named call as PostgREST makes it, without the native version (its default).
  perform public.lumen_record_outbox_health(p_expected_user_id => player, p_client_id => client, p_session_id => session,
    p_started_at => now() - interval '1 hour', p_sequence => 1, p_platform => 'desktop', p_state => 'confirmed', p_pending => 0,
    p_failures => 0, p_oldest_at => null, p_version => '1.11.1+1031 78745c7', p_storage_kb => 8448, p_storage_ratio => 85,
    p_storage_error => null, p_storage_detail => detail);
  select * into row from lumen_commands.outbox_health where user_id = player and client_id = client;
  assert row.storage_detail = detail and row.storage_ratio = 85 and row.storage_kb = 8448, 'detail stored with the observation';
  -- With the native version too.
  perform public.lumen_record_outbox_health(player, client, session, now() - interval '1 hour', 2, 'android-pwa', 'confirmed', 0, 0, null,
    '1.11.1+1031 78745c7', 2304, 25, null, '{"c":{"progress":1024,"backups":1280}}'::jsonb, '1.0.9+12');
  select * into row from lumen_commands.outbox_health where user_id = player and client_id = client;
  assert row.native_version = '1.0.9+12' and row.storage_detail -> 'c' ->> 'backups' = '1280';
  -- An older client (14 arguments) leaves the last detail as it was.
  perform public.lumen_record_outbox_health(player, client, session, now() - interval '1 hour', 3, 'android-pwa', 'pending', 1, 0, now(),
    '1.11.1+1030 abcdef0', 2304, 25, null);
  select * into row from lumen_commands.outbox_health where user_id = player and client_id = client;
  assert row.storage_detail -> 'c' ->> 'backups' = '1280', 'older observation keeps the detail';

  -- Bounds: no key, value, identifier or free text can pass.
  foreach bad in array array[
    'null'::jsonb, '[]', '{"c":{"progress":-64}}', '{"c":{"progress":1.5}}', '{"c":{"lumenProgressV1":64}}',
    '{"c":{"progress":"64"}}', '{"c":{"progress":9999999}}', '{"x":{}}',
    '{"f":{"lumenBeforeCloudRestore_1700000000000":[1,64]}}', '{"f":{"Owner00000000":[1,64]}}',
    '{"f":{"cloudRestore":[1,64]}}', '{"f":{"CloudRestore":[1]}}', '{"f":{"CloudRestore":[1,64,3]}}',
    '{"f":{"CloudRestore":[20000,64]}}', '{"f":{"CloudRestore":["a",64]}}',
    ('{"f":{' || (select string_agg(format('"Family%s":[1,64]', chr(65 + i)), ',') from generate_series(0, 24) i) || '}}')::jsonb
  ] loop
    begin
      perform public.lumen_record_outbox_health(player, client, session, now() - interval '1 hour', 10, 'desktop', 'confirmed', 0, 0, null,
        '1.11.1+1031 78745c7', 64, 5, null, case when bad = 'null'::jsonb then null else bad end, null);
      raise exception 'storage detail accepted: %', bad;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin
    update lumen_commands.outbox_health set storage_detail = '{"c":{"secret":1}}' where user_id = player;
    raise exception 'constraint bypassed';
  exception when check_violation then null; end;

  -- Another account cannot write for this player.
  perform set_config('request.jwt.claim.sub', admin::text, true);
  begin
    perform public.lumen_record_outbox_health(player, client, session, now() - interval '1 hour', 11, 'desktop', 'confirmed', 0, 0, null,
      '1.11.1+1031 78745c7', 64, 5, null, '{"c":{"progress":64}}'::jsonb, null);
    raise exception 'cross-account observation stored';
  exception when others then
    if sqlerrm like 'cross-account%' then raise; end if;
  end;

  -- The cockpit reads the detail with the ratio.
  y := public.lumen_admin_player_health(array['u:' || player]);
  assert y -> 'players' -> ('u:' || player) -> 'devices' -> 0 -> 'storage_detail' -> 'c' ->> 'backups' = '1280';
  assert (y -> 'players' -> ('u:' || player) -> 'devices' -> 0 ->> 'storage_kb')::int = 2304;
  perform set_config('request.jwt.claim.sub', player::text, true);
  begin perform public.lumen_admin_player_health(array['u:' || player]); raise exception 'non-admin health';
  exception when others then if sqlerrm = 'non-admin health' then raise; end if; end;
  raise notice '#1392 storage detail: ok';
end $$;
rollback;
