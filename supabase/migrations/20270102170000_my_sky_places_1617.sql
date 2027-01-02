-- #1617 · My place in every chapter, adventure and constellation, in one read.
--
-- { "v": 1, "places": { "<id>": [my place or null, players ranked] } }. Same totals, same places and same ties as
-- lumen_group_ranking (1 + players with strictly more points). No name, no score, nothing about another player.
-- Read only: no table, no write. An older client never calls it; a newer client without it shows the rankings
-- without the places. Rollback: drop the function.
begin;
set local lock_timeout='5s';
create or replace function public.lumen_my_sky_places() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise insufficient_privilege; end if;
 perform lumen_commands.guest_reader();
 return jsonb_build_object('v',1,'places',(
  with totals as (
   select a.adventure_id id,a.user_id,a.points::bigint points from lumen_commands.ranking_adventure_totals a
   union all select c.constellation_id,c.user_id,c.points from lumen_commands.ranking_constellation_totals c
   union all select lumen_commands.chapter_of_adventure(a.adventure_id),a.user_id,sum(a.points) from lumen_commands.ranking_adventure_totals a
    where lumen_commands.chapter_of_adventure(a.adventure_id) is not null group by 1,2
  ), ranked as (
   select t.id,t.user_id,rank() over(partition by t.id order by t.points desc) place from totals t
  ), lines as (
   select r.id,max(r.place) filter(where r.user_id=me) place,count(*) players from ranked r group by r.id)
  select coalesce(jsonb_object_agg(l.id,jsonb_build_array(l.place,l.players)),'{}') from lines l));
end $$;
revoke all on function public.lumen_my_sky_places() from public,anon,service_role;
grant execute on function public.lumen_my_sky_places() to authenticated;
notify pgrst,'reload schema';
commit;
