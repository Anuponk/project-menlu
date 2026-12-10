-- #876: a guest's progress handed to the account its email signup prepares.
-- Disposable accounts only; everything stays in the SQL fixture.
begin;
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-000000008761';
  b constant uuid := '00000000-0000-4000-8000-000000008762';
  c constant uuid := '00000000-0000-4000-8000-000000008763';
  seed constant jsonb := '{"solved":{"0":1,"1":1,"2":1,"3":1,"4":1,"5":1},"badges":{},"xp":60,"shards":5}';
  newer constant jsonb := '{"solved":{"0":1,"1":1,"2":1,"3":1,"4":1,"5":1,"6":1},"badges":{},"xp":70,"shards":5}';
  made jsonb;
begin
  insert into auth.users(id, email_confirmed_at) values (a, null), (b, null), (c, now());

  -- Only the service role binds, and only to an account whose email awaits confirmation.
  assert not has_function_privilege('authenticated', 'public.lumen_guest_handoff_bind(uuid,jsonb)', 'execute'), 'players cannot bind';
  assert not has_function_privilege('anon', 'public.lumen_guest_handoff_bind(uuid,jsonb)', 'execute'), 'visitors cannot bind';
  assert has_function_privilege('service_role', 'public.lumen_guest_handoff_bind(uuid,jsonb)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_initialize_profile_from_handoff(uuid)', 'execute');
  assert has_function_privilege('authenticated', 'public.lumen_initialize_profile_from_handoff(uuid)', 'execute');
  assert not public.lumen_guest_handoff_bind(c, seed), 'a confirmed account receives no seed';
  assert not public.lumen_guest_handoff_bind(null, seed);
  assert not public.lumen_guest_handoff_bind(a, '{"solved":{},"badges":{},"walletRevision":1}'), 'no account authority in a guest seed';
  assert not public.lumen_guest_handoff_bind(a, '{"solved":[],"badges":{}}'), 'the profile shape is checked';
  assert not public.lumen_guest_handoff_bind(a, jsonb_build_object('solved','{}'::jsonb,'badges','{}'::jsonb,'notes',repeat('x',2097152))), 'at most 2 MiB';
  assert public.lumen_guest_handoff_bind(a, seed);
  assert public.lumen_guest_handoff_bind(a, newer), 'a repeated signup keeps the newest seed';
  assert (select count(*) from lumen_commands.guest_signup_handoffs where owner = a) = 1;

  -- The account's first profile is made from the handoff, once, by the account itself.
  update auth.users set email_confirmed_at = now() where id = a;
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'is_anonymous', false)::text, true);
  begin
    perform public.lumen_initialize_profile_from_handoff(b);
    raise exception 'another account was accepted';
  exception when insufficient_privilege then null;
  end;
  made := public.lumen_initialize_profile_from_handoff(a);
  assert made = newer, 'the profile is the handed progress';
  assert (select payload from lumen.profile_snapshots where user_id = a) = newer;
  assert not exists(select 1 from lumen_commands.guest_signup_handoffs where owner = a), 'the handoff is forgotten once used';
  assert public.lumen_initialize_profile_from_handoff(a) is null, 'a second call changes nothing';
  assert (select payload from lumen.profile_snapshots where user_id = a) = newer;

  -- An account that already has a profile keeps it; its handoff is forgotten.
  assert public.lumen_guest_handoff_bind(b, seed);
  insert into lumen.profile_snapshots(user_id, payload) values (b, '{"solved":{},"badges":{},"xp":0}');
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'is_anonymous', false)::text, true);
  assert public.lumen_initialize_profile_from_handoff(b) is null;
  assert (select payload->>'xp' from lumen.profile_snapshots where user_id = b) = '0', 'an existing profile is never replaced';
  assert not exists(select 1 from lumen_commands.guest_signup_handoffs where owner = b);
  assert not public.lumen_guest_handoff_bind(b, seed), 'no handoff once a profile exists';

  -- An anonymous session never takes a handoff.
  delete from lumen.profile_snapshots where user_id = b;
  update auth.users set email_confirmed_at = null where id = b;
  assert public.lumen_guest_handoff_bind(b, seed);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'is_anonymous', true)::text, true);
  assert public.lumen_initialize_profile_from_handoff(b) is null;
  assert exists(select 1 from lumen_commands.guest_signup_handoffs where owner = b);

  -- A handoff never claimed is forgotten after 30 days.
  update lumen_commands.guest_signup_handoffs set created_at = now() - interval '31 days' where owner = b;
  assert not public.lumen_guest_handoff_bind(c, seed);
  assert not exists(select 1 from lumen_commands.guest_signup_handoffs where owner = b);

  -- The table is closed to clients.
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_signup_handoffs', 'select');
  assert not has_table_privilege('anon', 'lumen_commands.guest_signup_handoffs', 'select');
  raise notice 'guest signup handoff (#876): bind, first profile, idempotence, refusals and expiry verified';
end $$;
rollback;
