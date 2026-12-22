-- #1417: ranking of one chapter, read on demand (decision of 22/12/2026).
-- A chapter's points are the sum of the player's adventure totals (#974) over the
-- adventures of that chapter. Adventure totals are themselves the sum of the quest
-- points, so nothing is counted twice and nothing is added to quest validation: the
-- chapter board is computed only when someone opens it.
-- Same response shape, places and tie rule as lumen_commands.group_ranking
-- (place = 1 + players with strictly more points), so the existing dialog reads it.
begin;

-- The catalogue owns the chapters (src/campaign/chapters.js, one chapter per sky).
-- Adventure ids carry their chapter; scripts/chapter-ranking-tests.mjs checks this
-- rule against every published adventure.
create or replace function lumen_commands.chapter_of_adventure(p_adventure text)
returns text language sql immutable parallel safe set search_path='' as $$
 select case
  when p_adventure='base-real-sky' or p_adventure like 'real-adventure-%' then 'chapter-01'
  when p_adventure like 'imaginary-adventure-%' then 'chapter-02'
  when p_adventure ~ '^expansion-c[0-9]{2}-' then 'chapter-'||substr(p_adventure,12,2)
 end
$$;
revoke all on function lumen_commands.chapter_of_adventure(text) from public, anon, authenticated;

create or replace function lumen_commands.chapter_ranking(p_id text, p_offset integer, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid := auth.uid(); v_total integer; v_participants integer; v_mine_points integer; v_mine_quests integer; v_place integer;
        v_offset integer := greatest(0, least(coalesce(p_offset, 0), 100000)); v_limit integer := greatest(0, least(coalesce(p_limit, 0), 50));
        v_top jsonb:='[]'::jsonb; v_rows jsonb;
begin
 if u is null then raise insufficient_privilege; end if;
 if p_id is null or p_id !~ '^chapter-[0-9]{2}$' then raise invalid_parameter_value; end if;
 select count(*) into v_total from lumen_commands.ranking_groups g where lumen_commands.chapter_of_adventure(g.adventure_id) = p_id;
 if v_total = 0 then raise invalid_parameter_value; end if;
 -- One aggregate read; rank() is « 1 + players with strictly more points ».
 with board as (
  select a.user_id, sum(a.points)::integer as points, sum(a.quests)::integer as quests
  from lumen_commands.ranking_adventure_totals a
  where lumen_commands.chapter_of_adventure(a.adventure_id) = p_id
  group by a.user_id
 ), ranked as (
  select b.*, (rank() over (order by b.points desc))::integer as place,
         row_number() over (order by b.points desc, b.user_id) as slot
  from board b
 )
 select count(*)::integer,
        max(r.points) filter (where r.user_id = u), max(r.quests) filter (where r.user_id = u),
        max(r.place) filter (where r.user_id = u),
        coalesce(jsonb_agg(jsonb_build_object('nickname', p.nickname, 'points', r.points, 'quests', r.quests,
          'mine', r.user_id = u, 'place', r.place) order by r.slot) filter (where v_limit = 0 and r.slot <= 3), '[]'::jsonb),
        coalesce(jsonb_agg(jsonb_build_object('nickname', p.nickname, 'points', r.points, 'quests', r.quests,
          'mine', r.user_id = u, 'place', r.place) order by r.slot)
          filter (where v_limit > 0 and r.slot > v_offset and r.slot <= v_offset + v_limit), '[]'::jsonb)
 into v_participants, v_mine_points, v_mine_quests, v_place, v_top, v_rows
 from ranked r left join lumen.profiles p using (user_id);
 -- A page never resends the personal summary (same as group_ranking).
 if v_limit > 0 then v_place := null; end if;
 return jsonb_build_object('scoringVersion',2,'maxPoints',v_total*100,'kind','chapter','id',p_id,'questTotal',v_total,'participants',v_participants,
  'participating', exists(select 1 from lumen_commands.ranking_members m where m.user_id = u and m.participating),
  'top', v_top,
  'personal', case when v_place is null then null else jsonb_build_object('place', v_place, 'points', v_mine_points, 'quests', v_mine_quests) end,
  'rows', coalesce(v_rows, '[]'::jsonb), 'offset', v_offset,
  'more', v_limit > 0 and v_offset + v_limit < v_participants);
end $$;
revoke all on function lumen_commands.chapter_ranking(text, integer, integer) from public, anon;
grant execute on function lumen_commands.chapter_ranking(text, integer, integer) to authenticated;

-- The public entry point stays the same RPC: the dialog asks for kind 'chapter'.
create or replace function public.lumen_group_ranking(p_kind text, p_id text, p_offset integer default 0, p_limit integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when p_kind = 'chapter'
  then lumen_commands.chapter_ranking(p_id, p_offset, p_limit)
  else lumen_commands.group_ranking(p_kind, p_id, p_offset, p_limit) end;
$$;
revoke all on function public.lumen_group_ranking(text, text, integer, integer) from public, anon;
grant execute on function public.lumen_group_ranking(text, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
