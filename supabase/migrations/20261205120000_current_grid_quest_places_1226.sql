-- Mon ciel shows the same current-grid place as the quest leaderboard.
-- Historical times and adventure points stay in their respective ledgers.
begin;

create or replace function lumen_commands.my_quest_places(p_constellation text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_result jsonb;
begin
  if u is null then raise insufficient_privilege; end if;
  if p_constellation is null or p_constellation !~ '^[A-Za-z0-9._-]{1,120}$' then
    raise invalid_parameter_value;
  end if;
  -- Same real-player eligibility, grid revision and competition rank
  -- as competition_ranking('quest', ...); lower score is better, ties share a place.
  with mine as (
    select s.quest_id, s.grid_revision, s.score
    from lumen_commands.ranking_groups g
    join lumen_commands.quest_rules q using (quest_id)
    join lumen_commands.ranking_scores s
      on s.quest_id=g.quest_id and s.grid_revision=q.grid_revision and s.user_id=u
    join lumen_commands.ranking_members m on m.user_id=s.user_id and m.participating
    join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready and not p.ranking_opted_out
    where g.constellation_id=p_constellation
    order by s.quest_id
    limit 50
  ), places as (
    select mine.quest_id, 1 + (
      select count(*)
      from lumen_commands.ranking_scores s
      join lumen_commands.ranking_members m on m.user_id=s.user_id and m.participating
      join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready and not p.ranking_opted_out
      where s.quest_id=mine.quest_id and s.grid_revision=mine.grid_revision and s.score<mine.score
    ) as place
    from mine
  )
  select coalesce(jsonb_object_agg(quest_id, place), '{}'::jsonb) into v_result from places;
  return v_result;
end $$;

revoke all on function lumen_commands.my_quest_places(text) from public, anon;
grant execute on function lumen_commands.my_quest_places(text) to authenticated;

commit;
