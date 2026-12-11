-- Disposable PostgreSQL only; synthetic players, rolled back. #1101: the V2 constellation
-- detail reads the caller's own place on each quest of one constellation in one bounded
-- call: guests refused, other players never exposed, only that constellation's quests,
-- no invented place, malformed ids refused and unknown ids empty.
begin;
do $$
declare
 a uuid := '00000000-0000-4000-8000-000011010001';
 b uuid := '00000000-0000-4000-8000-000011010002';
 c text; q1 text; q2 text; r jsonb; pa integer; pb integer;
begin
 select g.constellation_id into c from lumen_commands.ranking_groups g
  join lumen_commands.quest_rules q using (quest_id)
  group by g.constellation_id having count(*) >= 2 order by g.constellation_id limit 1;
 select min(quest_id), max(quest_id) into q1, q2 from (select g.quest_id from lumen_commands.ranking_groups g
  join lumen_commands.quest_rules using (quest_id) where g.constellation_id = c order by g.quest_id limit 2) x;
 assert c is not null and q1 <> q2, 'fixture constellation with two quests';
 insert into auth.users(id) values (a), (b);
 insert into lumen.profiles(user_id, nickname) values (a, 'P1101_a'), (b, 'P1101_b');
 insert into lumen_commands.ranking_members(user_id, nickname, participating)
  values (a, 'P1101_a', true), (b, 'P1101_b', true)
  on conflict (user_id) do update set participating = true;
 -- b is faster than a on q1; only a has a time on q2.
 insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  select b, q1, grid_revision, 30, 0 from lumen_commands.quest_rules where quest_id = q1;
 insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  select a, q1, grid_revision, 40, 0 from lumen_commands.quest_rules where quest_id = q1;
 insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  select a, q2, grid_revision, 50, 0 from lumen_commands.quest_rules where quest_id = q2;
 select place into pa from lumen_commands.ranking_quest_points where user_id = a and quest_id = q1;
 select place into pb from lumen_commands.ranking_quest_points where user_id = b and quest_id = q1;
 assert pa is not null and pb is not null and pb < pa, 'projection places';

 perform set_config('request.jwt.claim.sub', '', true);
 begin perform public.lumen_my_quest_places(c); raise exception 'guest read';
 exception when insufficient_privilege then null; end;

 perform set_config('request.jwt.claim.sub', a::text, true);
 r := public.lumen_my_quest_places(c);
 assert jsonb_typeof(r) = 'object', 'one object keyed by quest id';
 assert (r->>q1)::integer = pa and (r->>q2)::integer = (select place from lumen_commands.ranking_quest_points where user_id = a and quest_id = q2),
  'my places, as projected';
 assert not exists (select 1 from jsonb_object_keys(r) k where k not in (select quest_id from lumen_commands.ranking_groups where constellation_id = c)),
  'only this constellation';
 assert (select count(*) from jsonb_object_keys(r)) <= 50, 'bounded';
 assert r::text !~ b::text and r::text !~ 'P1101_b', 'no other player';

 perform set_config('request.jwt.claim.sub', b::text, true);
 r := public.lumen_my_quest_places(c);
 assert (r->>q1)::integer = pb and r->>q2 is null, 'no place without a ranked time';

 assert public.lumen_my_quest_places('missing-constellation') = '{}'::jsonb, 'unknown constellation is empty';
 begin perform public.lumen_my_quest_places('bad id!'); raise exception 'malformed id';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_my_quest_places(null); raise exception 'null id';
 exception when invalid_parameter_value then null; end;

 if exists (select 1 from pg_roles where rolname = 'anon') then
  assert not has_function_privilege('anon', 'public.lumen_my_quest_places(text)', 'execute'), 'anon cannot read';
  assert has_function_privilege('authenticated', 'public.lumen_my_quest_places(text)', 'execute'), 'signed-in players can read';
 end if;
end $$;
rollback;
