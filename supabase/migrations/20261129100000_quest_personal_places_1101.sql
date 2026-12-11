-- #1101 (V2 Mon ciel → constellation): the caller's own place on each quest of one
-- constellation, in a single bounded read (at most 50 quests, never another player).
-- Reads the #974 projection lumen_commands.ranking_quest_points; additive, no table.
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
  select coalesce(jsonb_object_agg(q.quest_id, q.place), '{}'::jsonb)
    into v_result
    from (select p.quest_id, p.place
            from lumen_commands.ranking_groups g
            join lumen_commands.ranking_quest_points p
              on p.quest_id = g.quest_id and p.user_id = u
           where g.constellation_id = p_constellation and p.place is not null
           order by p.quest_id
           limit 50) q;
  return v_result;
end $$;
revoke all on function lumen_commands.my_quest_places(text) from public, anon;
grant execute on function lumen_commands.my_quest_places(text) to authenticated;

create or replace function public.lumen_my_quest_places(p_constellation text)
returns jsonb
language sql
stable
set search_path = ''
as $$ select lumen_commands.my_quest_places(p_constellation); $$;
revoke all on function public.lumen_my_quest_places(text) from public, anon, authenticated;
grant execute on function public.lumen_my_quest_places(text) to authenticated;
