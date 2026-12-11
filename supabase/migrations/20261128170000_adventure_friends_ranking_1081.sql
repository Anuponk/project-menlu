-- #1081 D21: adventure ranking restricted to the caller and accepted friends.
-- Same totals, points and tie rule as lumen_commands.group_ranking (#974); bounded to 50 rows.
create or replace function lumen_commands.group_ranking_friends(p_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_total integer;
  v_result jsonb;
begin
  if u is null then raise insufficient_privilege; end if;
  if p_id is null then raise invalid_parameter_value; end if;
  select count(*) into v_total from lumen_commands.ranking_groups where adventure_id = p_id;
  if v_total = 0 then raise invalid_parameter_value; end if;
  with circle as (
    select u as user_id
    union
    select e.friend_user_id from lumen.social_friend_edges e
    where e.user_id = u and e.state = 'friends'
  ), totals as (
    select t.user_id, t.points, t.quests
    from lumen_commands.ranking_adventure_totals t
    join circle c using (user_id)
    where t.adventure_id = p_id
  ), ranked as (
    select r.*, p.nickname,
      1 + (select count(*) from totals x where x.points > r.points) as place,
      row_number() over (order by r.points desc, r.user_id) as pos
    from totals r join lumen.profiles p using (user_id)
  )
  select jsonb_build_object(
    'scoringVersion', 2, 'scope', 'friends', 'kind', 'adventure', 'id', p_id,
    'maxPoints', v_total * 100, 'questTotal', v_total,
    'participants', (select count(*) from ranked),
    'participating', exists(select 1 from lumen_commands.ranking_members m where m.user_id = u and m.participating),
    'top', coalesce((select jsonb_agg(jsonb_build_object('nickname', nickname, 'points', points, 'quests', quests,
       'mine', user_id = u, 'place', place) order by pos) from ranked where pos <= 3), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('nickname', nickname, 'points', points, 'quests', quests,
       'mine', user_id = u, 'place', place) order by pos) from ranked where pos > 3 and pos <= 50), '[]'::jsonb),
    'personal', (select jsonb_build_object('place', place, 'points', points, 'quests', quests) from ranked where user_id = u),
    'more', (select count(*) from ranked) > 50)
  into v_result;
  return v_result;
end $$;
revoke all on function lumen_commands.group_ranking_friends(text) from public, anon;
grant execute on function lumen_commands.group_ranking_friends(text) to authenticated;

create or replace function public.lumen_group_ranking_friends(p_id text)
returns jsonb
language sql
stable
set search_path = ''
as $$ select lumen_commands.group_ranking_friends(p_id); $$;
revoke all on function public.lumen_group_ranking_friends(text) from public, anon, authenticated;
grant execute on function public.lumen_group_ranking_friends(text) to authenticated;
