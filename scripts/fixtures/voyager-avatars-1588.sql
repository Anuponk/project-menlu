-- #1588: a frame or halo just won is worn once; a later choice stays; former choices are kept. Rolled back.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true), set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
-- The first p_count quests of one constellation after another.
create or replace function pg_temp.win(p_user uuid, p_count integer) returns void language sql as $$
  insert into lumen_commands.legacy_authority
    select p_user, 1, jsonb_build_object('solved', coalesce(jsonb_object_agg(n::text, 1), '{}'), 'performances', '{}'::jsonb) from generate_series(0, p_count - 1) n
  on conflict (user_id) do update set projection = excluded.projection
$$;
create or replace function pg_temp.wears(r jsonb, p_frame text, p_halo text) returns boolean language sql as $$
  select r->'look'->>'frame' = p_frame and r->'look'->>'halo' = p_halo
$$;
do $$
declare
  boss constant uuid := '00000000-0000-4000-8000-000000158801';
  old_one constant uuid := '00000000-0000-4000-8000-000000158802';
  partial constant uuid := '00000000-0000-4000-8000-000000158803';
  other constant uuid := '00000000-0000-4000-8000-000000158804';
  r jsonb; u jsonb; xp jsonb;
begin
  insert into auth.users(id, created_at, is_anonymous) select x, now() - interval '90 days', false from unnest(array[boss, old_one, partial, other]) x;
  insert into lumen.internal_capabilities(user_id, capability) values (boss, 'analytics_cockpit');
  insert into lumen.profiles(user_id, nickname, nickname_ready) values (boss, 'Avatar Boss', true), (old_one, 'Avatar Ancien', true), (partial, 'Avatar Partiel', true), (other, 'Avatar Autre', true) on conflict (user_id) do nothing;
  update lumen_commands.voyager_control set mode = 'all', pilot_user = boss;
  perform pg_temp.act(boss);
  r := public.lumen_voyager(boss);
  assert pg_temp.wears(r, 'plain', 'none') and r->'equipped' = '{}', 'a new player starts bare';
  -- Two levels at once (one frame each): the most prestigious is worn, once.
  perform pg_temp.win(boss, 2);
  r := public.lumen_voyager(boss);
  assert r->'equipped' = '{"frame":"silver"}' and pg_temp.wears(r, 'silver', 'none'), r::text;
  assert public.lumen_voyager(boss)->'equipped' = '{}', 'said once';
  -- A choice made afterwards stays at every reading, and nothing else moves it.
  perform public.lumen_voyager_equip(boss, 'glow', 'copper', 'none');
  r := public.lumen_voyager(boss);
  assert r->'equipped' = '{}' and pg_temp.wears(r, 'copper', 'none'), 'an old win never comes back';
  -- The next win of that slot is worn again; a halo won at the same time too; the guardian never by itself.
  perform pg_temp.win(boss, 5);
  r := public.lumen_voyager(boss);
  assert r->'equipped' = '{"halo":"sunrise","frame":"celestial"}' and r->'look'->>'guardian' = 'glow', r::text;
  perform public.lumen_voyager_equip(boss, 'fox', 'plain', 'none');
  assert pg_temp.wears(public.lumen_voyager(boss), 'plain', 'none'), 'taken off for good';
  begin perform public.lumen_voyager_equip(boss, 'dragon', 'plain', 'none'); assert false, 'locked guardian'; exception when invalid_parameter_value then null; end;
  begin perform public.lumen_voyager_equip(boss, 'fox', 'astrolabe', 'none'); assert false, 'locked frame'; exception when invalid_parameter_value then null; end;
  -- First reading after many wins: the best of each empty slot, without an announcement.
  perform pg_temp.win(old_one, 5);
  perform pg_temp.act(old_one);
  r := public.lumen_voyager(old_one);
  assert r->'equipped' = '{}' and pg_temp.wears(r, 'celestial', 'sunrise'), r::text;
  -- An account from before this migration: its frame is kept, its empty halo is dressed.
  perform pg_temp.win(partial, 5);
  insert into lumen_commands.voyager_looks(user_id, guardian, frame, halo, chosen) values (partial, 'fox', 'copper', 'none', true);
  insert into lumen_commands.voyager_grants(user_id, step_id) select partial, s.step_id from lumen_commands.voyager_steps s where s.kind = 'grade' and s.position <= 5;
  perform pg_temp.act(partial);
  r := public.lumen_voyager(partial);
  assert pg_temp.wears(r, 'copper', 'sunrise') and r->'look'->>'guardian' = 'fox', r::text;
  -- Counts: deliberate choices only. Names: the appearance read by others is the one worn.
  perform pg_temp.act(boss);
  u := public.lumen_admin_voyager(boss)->'usage';
  assert (select count(*) from lumen_commands.voyager_looks where chosen and user_id in (boss, old_one, partial)) = 2 and (u->>'customized')::int >= 2, u::text;
  r := public.lumen_voyager_looks(array['Avatar Ancien'])->0;
  assert r->>'frame' = 'celestial' and r->>'halo' = 'sunrise', r::text;
  -- Pilot: nobody else is dressed or read.
  update lumen_commands.voyager_control set mode = 'pilot';
  perform pg_temp.win(other, 5);
  perform pg_temp.act(other);
  assert public.lumen_voyager(other) = '{"v":1,"active":false}' and not exists (select 1 from lumen_commands.voyager_looks where user_id = other), 'outside the pilot';
  perform pg_temp.act(boss);
  assert public.lumen_voyager_looks(array['Avatar Ancien']) = '[]', 'nobody else appears';
end $$;
rollback;
\echo voyager avatars 1588: ok
