-- « Voyageur céleste »: the most prestigious title by default, a player's choice kept. Rolled back.
begin;
create or replace function pg_temp.give(p_user uuid, variadic p_steps text[]) returns void language sql as $$
  insert into lumen_commands.voyager_grants(user_id, step_id) select p_user, s from unnest(p_steps) s on conflict do nothing
$$;
create or replace function pg_temp.shown() returns text language sql as $$
  select public.lumen_voyager(auth.uid())->'look'->>'title'
$$;
do $$
declare me constant uuid := '00000000-0000-4000-8000-000000158511'; r jsonb; seen text;
begin
  insert into auth.users(id, created_at, is_anonymous) values (me, now() - interval '90 days', false);
  insert into lumen.profiles(user_id, nickname, nickname_ready) values (me, 'Titre Defaut', true)
   on conflict (user_id) do update set nickname = excluded.nickname, nickname_ready = true;
  update lumen_commands.voyager_control set mode = 'all', career = true;
  perform set_config('request.jwt.claim.sub', me::text, true), set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  assert pg_temp.shown() is null, 'nothing won, nothing shown';
  assert public.lumen_voyager(me)->>'career' = 'true', 'what earlier migrations added stays (#1598)';
  perform pg_temp.give(me, 'first_light-1');
  assert pg_temp.shown() = 'first_light';
  -- The level first, then the order of the families.
  perform pg_temp.give(me, 'champion-1', 'podium-1', 'explorer-1', 'explorer-2');
  assert pg_temp.shown() = 'explorer', 'level II above level I';
  perform pg_temp.give(me, 'podium-2', 'champion-2');
  assert pg_temp.shown() = 'champion', 'same level: champion';
  -- Others read it at its level.
  r := public.lumen_voyager_looks(array['Titre Defaut']);
  assert r->0->>'title' = 'champion-2', r::text;
  -- Saving an avatar is not a choice of title.
  perform public.lumen_voyager_equip(me, 'glow', 'plain', 'none', 'champion');
  perform pg_temp.give(me, 'duelist-1', 'duelist-2', 'duelist-3');
  assert pg_temp.shown() = 'duelist', 'a better one follows';
  -- Another title, then none: both are kept, whatever is won next.
  perform public.lumen_voyager_equip(me, 'glow', 'plain', 'none', 'podium');
  perform pg_temp.give(me, 'star_master-1', 'star_master-2', 'star_master-3', 'star_master-4');
  assert pg_temp.shown() = 'podium', 'the choice stays';
  perform public.lumen_voyager_equip(me, 'glow', 'plain', 'none', null);
  assert pg_temp.shown() is null, 'taken off for good';
  assert not has_function_privilege('authenticated', 'lumen_commands.voyager_best_title(uuid)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.lumen_voyager(uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.lumen_voyager(uuid)', 'EXECUTE');
end $$;
rollback;
\echo 'voyager default title: ok'
