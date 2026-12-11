-- #1226 / #1229: keep a single real-player leaderboard across a vetted board
-- replacement while keeping the original score, timing, badge and point rows.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function lumen_commands.quest_standing_scores(p_quest_id text,p_grid_revision integer)
returns table(user_id uuid,score integer,seconds integer,penalty integer)
language sql stable set search_path='' as $$
 select distinct on (s.user_id) s.user_id,s.score,s.seconds,s.penalty
 from lumen_commands.quest_rules q
 join lumen_commands.ranking_scores s on s.quest_id=q.quest_id
   and (s.grid_revision=p_grid_revision
     or s.grid_revision=lumen_commands.petite_ourse_previous_grid(q.quest_id,p_grid_revision))
 where q.quest_id=p_quest_id and q.grid_revision=p_grid_revision
 order by s.user_id,s.score,s.grid_revision desc
$$;
revoke all on function lumen_commands.quest_standing_scores(text,integer) from public,anon,authenticated;

-- Trusted private record projection, independent of participation. Do not
-- import a raw time as official; the existing prior reader handles legacy proof
-- and a verified public score can fill a missing previous-grid record.
create or replace function lumen_commands.revised_quest_record_times(old jsonb,u uuid,q text,revision integer)
returns jsonb language sql stable set search_path='' as $$
 select lumen_commands.merge_official_times(
   lumen_commands.official_prior(old,u,q,revision),
   lumen_commands.merge_official_times(
     lumen_commands.official_prior(old,u,q,previous.grid_revision),
     (select jsonb_build_object(previous.grid_revision::text,s.score)
       from lumen_commands.ranking_scores s
       where s.user_id=u and s.quest_id=q and s.grid_revision=previous.grid_revision)
   ))
 from (select lumen_commands.petite_ourse_previous_grid(q,revision) as grid_revision) previous
$$;
revoke all on function lumen_commands.revised_quest_record_times(jsonb,uuid,text,integer) from public,anon,authenticated;

do $migration$
declare d text; needle text; replacement text;
begin
 -- Keep authorization, paging, the real player population, tie logic and all
 -- other ranking kinds exactly as currently installed.
 select pg_get_functiondef('lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer)'::regprocedure) into d;
 if strpos(d,'1226-cohort-continuity')=0 then
  d:=replace(d,E'\r\n',E'\n');
  needle:=$find$from lumen_commands.ranking_scores s join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
   where s.quest_id=p_id and s.grid_revision=p_grid_revision and m.participating$find$;
  replacement:=$replace$from lumen_commands.quest_standing_scores(p_id,p_grid_revision) s -- 1226-cohort-continuity
   join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
   where m.participating$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected quest leaderboard definition'; end if;
  execute replace(d,needle,replacement);
 end if;

 select pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure) into d;
 if strpos(d,'1226-cohort-continuity')=0 then
  d:=replace(d,E'\r\n',E'\n');
  needle:=$find$from lumen_commands.ranking_scores s join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
  where s.quest_id=p_quest_id and s.grid_revision=p_grid_revision and m.participating$find$;
  replacement:=$replace$from lumen_commands.quest_standing_scores(p_quest_id,p_grid_revision) s -- 1226-cohort-continuity
  join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
  where m.participating$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected victory leaderboard definition'; end if;
  d:=replace(d,needle,replacement);
  -- The review board uses real players only; on these 26 quests, the live
  -- victory podium must put the same players (and no echoes) in the same order.
  needle:=$find$from generate_series(1,greatest(0,10-(select count(*)::integer from humans))) i$find$;
  replacement:=$replace$from generate_series(1,case
    when lumen_commands.petite_ourse_previous_grid(p_quest_id,p_grid_revision) is not null then 0
    else greatest(0,10-(select count(*)::integer from humans)) end) i$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected victory leaderboard echoes'; end if;
  execute replace(d,needle,replacement);
 end if;

 select pg_get_functiondef('lumen_commands.ranking_finish(text,integer,integer)'::regprocedure) into d;
 if strpos(d,'1226-cohort-improvement')=0 then
  needle:=$find$res:=jsonb_build_object('status','confirmed','questId',r.quest_id,'improved',improved);$find$;
  replacement:=$replace$-- 1226-cohort-improvement: keep the exact grid score, but do not announce a worse
  -- new-grid time as an improvement of the inherited leaderboard result.
  improved:=improved and not exists(
    select 1 from lumen_commands.quest_rules q join lumen_commands.ranking_scores s on s.quest_id=q.quest_id
     where q.quest_id=r.quest_id and s.user_id=u and s.grid_revision<>r.grid_revision
      and lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision) is not null
      and r.grid_revision in(q.grid_revision,lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision))
      and s.grid_revision in(q.grid_revision,lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision))
      and s.score<=raw+p_hint_uses*15+p_verify_uses*5
  );
  res:=jsonb_build_object('status','confirmed','questId',r.quest_id,'improved',improved);$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected ranking finish result'; end if;
  execute replace(d,needle,replacement);
 end if;

 select pg_get_functiondef('lumen_commands.get_official_records(text,integer)'::regprocedure) into d;
 if strpos(d,'1226-inherited-record-read')=0 then
  needle:=$find$return jsonb_build_object('officialTimes',lumen_commands.official_prior(old,u,q,revision));$find$;
  replacement:=$replace$-- 1226-inherited-record-read: audited previous-grid data is read, never rewritten.
 if lumen_commands.petite_ourse_previous_grid(q,revision) is not null then
  return jsonb_build_object('officialTimes',lumen_commands.revised_quest_record_times(old,u,q,revision));
 end if;
 return jsonb_build_object('officialTimes',lumen_commands.official_prior(old,u,q,revision));$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected official record reader'; end if;
  execute replace(d,needle,replacement);
 end if;
end $migration$;

create or replace function lumen_commands.my_quest_places(p_constellation text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); v_result jsonb;
begin
 if u is null then raise insufficient_privilege; end if;
 if p_constellation is null or p_constellation !~ '^[A-Za-z0-9._-]{1,120}$' then
   raise invalid_parameter_value;
 end if;
 with scope as (
  select g.quest_id,q.grid_revision,lumen_commands.petite_ourse_previous_grid(g.quest_id,q.grid_revision) as previous
  from lumen_commands.ranking_groups g join lumen_commands.quest_rules q using(quest_id)
  where g.constellation_id=p_constellation order by g.quest_id limit 50
 ), places as (
  select g.quest_id,p.place::bigint
  from scope g join lumen_commands.ranking_quest_points p on p.quest_id=g.quest_id and p.user_id=u
  where g.previous is null and p.place is not null
  union all
  select g.quest_id,mine.place
  from scope g cross join lateral (
    select x.place from (
      select s.user_id,rank() over(order by s.score) as place
      from lumen_commands.quest_standing_scores(g.quest_id,g.grid_revision) s
      join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
      where m.participating and p.nickname_ready and not p.ranking_opted_out
    ) x where x.user_id=u
  ) mine where g.previous is not null
 )
 select coalesce(jsonb_object_agg(quest_id,place),'{}'::jsonb) into v_result from places;
 return v_result;
end $$;
revoke all on function lumen_commands.my_quest_places(text) from public,anon;
grant execute on function lumen_commands.my_quest_places(text) to authenticated;

-- One read for the affected constellation, even for an old local save which
-- has not yet been enriched with officialTimes. No current/past save is altered.
create or replace function public.lumen_my_revised_quest_stats(p_constellation text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); p jsonb; places jsonb; records jsonb;
begin
 places:=lumen_commands.my_quest_places(p_constellation);
 select s.payload into p from lumen.profile_snapshots s where s.user_id=u;
 with scope as (
   select q.quest_id,q.grid_revision,q.legacy_index
   from lumen_commands.ranking_groups g join lumen_commands.quest_rules q using(quest_id)
   where g.constellation_id=p_constellation
     and lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision) is not null
   order by q.quest_id limit 50
 ) select coalesce(jsonb_object_agg(q.quest_id,lumen_commands.revised_quest_record_times(
    case when q.legacy_index is null then coalesce(p#>array['canonicalQuestState',q.quest_id,'runPerformance'],
      p#>array['canonicalQuestState',q.quest_id,'performance'],'{}')
    else coalesce(p#>array['performances',q.legacy_index::text],'{}') end,
    u,q.quest_id,q.grid_revision
  )),'{}'::jsonb) into records from scope q;
 return jsonb_build_object('places',places,'records',records);
end $$;
revoke all on function public.lumen_my_revised_quest_stats(text) from public,anon;
grant execute on function public.lumen_my_revised_quest_stats(text) to authenticated;

commit;
