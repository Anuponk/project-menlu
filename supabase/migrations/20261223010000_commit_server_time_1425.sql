-- #1425 lot 2: less server work per quest validation on large profiles, same answers.
-- Measured on a local copy of a 272 KB profile (production's largest is ~860 KB on a CPU
-- about 2.3 times slower): a historical validation took ~75 ms, of which
--  * 10 ms: the solved-prefix loop of commit_legacy, one query per solved quest;
--  * 12-16 ms: ranking_legacy_badges_changed reading every historical quest of the
--    projection to find the one that changed;
--  * legacy_reward_projection building the same projection twice.
-- Each change keeps the result: the prefix is the same first unsolved index and the same
-- star sum; the ranking trigger applies its unchanged per-quest condition, only to the
-- entries that differ (an unchanged entry can never satisfy it). protect_quest_runs is
-- left as it is: it must still refuse an identical rewrite of an invalid stored state
-- (scripts/fixtures/quest-runs-guard-bounded.sql). Markers make it idempotent.
-- Production functions may carry CRLF line ends: they are normalised before matching.
begin;

do $do$
declare s text;
begin
 -- 1. commit_legacy: one statement for the solved prefix and its stars; no copy of the
 -- whole profile for a reward map that already exists.
 s:=replace(pg_get_functiondef('lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure),E'\r','');
 if position('commit-prefix-bounded' in s)=0 then
  if position(' while v_prefix<v_campaign_count and coalesce(v_profile->''solved''->>v_prefix::text,''0'') in (''true'',''1'') loop
  v_sky:=v_sky+coalesce((select (rules->>''stars'')::integer from lumen_commands.legacy_rules where legacy_index=v_prefix),0);v_prefix:=v_prefix+1;
 end loop;' in s)=0 then raise exception 'commit_legacy prefix needle missing'; end if;
  s:=replace(s,' while v_prefix<v_campaign_count and coalesce(v_profile->''solved''->>v_prefix::text,''0'') in (''true'',''1'') loop
  v_sky:=v_sky+coalesce((select (rules->>''stars'')::integer from lumen_commands.legacy_rules where legacy_index=v_prefix),0);v_prefix:=v_prefix+1;
 end loop;',' -- commit-prefix-bounded: the first unsolved index from 0, and the stars before it.
 select coalesce(min(i),greatest(coalesce(v_campaign_count,0),0)) into v_prefix
  from generate_series(0,coalesce(v_campaign_count,0)-1) i
  where coalesce((v_profile->''solved'')->>i::text,''0'') not in (''true'',''1'');
 select v_sky+coalesce(sum(coalesce((r.rules->>''stars'')::integer,0)),0) into v_sky
  from lumen_commands.legacy_rules r where r.legacy_index>=0 and r.legacy_index<v_prefix;');
  if position(' while v_prefix<v_campaign_count and coalesce(v_profile->''solved''->>v_prefix::text,''0'') in (''true'',''1'') loop v_prefix:=v_prefix+1; end loop;' in s)=0
  then raise exception 'commit_legacy second prefix needle missing'; end if;
  s:=replace(s,' while v_prefix<v_campaign_count and coalesce(v_profile->''solved''->>v_prefix::text,''0'') in (''true'',''1'') loop v_prefix:=v_prefix+1; end loop;',
   ' select coalesce(min(i),greatest(coalesce(v_campaign_count,0),0)) into v_prefix
  from generate_series(0,coalesce(v_campaign_count,0)-1) i
  where coalesce((v_profile->''solved'')->>i::text,''0'') not in (''true'',''1'');');
  if position('v_profile:=v_profile||jsonb_build_object(v_name,coalesce(v_profile->v_name,''{}''));' in s)=0
  then raise exception 'commit_legacy map needle missing'; end if;
  s:=replace(s,'v_profile:=v_profile||jsonb_build_object(v_name,coalesce(v_profile->v_name,''{}''));',
   'if not v_profile ? v_name then v_profile:=v_profile||jsonb_build_object(v_name,''{}''::jsonb);end if;');
  execute s;
 end if;

 -- 2. commit_quest: same, no copy of the whole profile for a map that already exists.
 s:=replace(pg_get_functiondef('lumen_commands.commit_quest(text,uuid,text,jsonb)'::regprocedure),E'\r','');
 if position('commit-copies-bounded' in s)=0 then
  if position('p:=p||jsonb_build_object(k,coalesce(p->k,''{}''));' in s)=0 then raise exception 'commit_quest map needle missing'; end if;
  s:=replace(s,'p:=p||jsonb_build_object(k,coalesce(p->k,''{}''));',
   'if not p ? k then p:=p||jsonb_build_object(k,''{}''::jsonb);end if; -- commit-copies-bounded');
  execute s;
 end if;

 -- 3. ranking_legacy_badges_changed: the same per-quest condition, applied only to the
 -- historical entries whose solved flag or performance differs.
 s:=replace(pg_get_functiondef('lumen_commands.ranking_legacy_badges_changed()'::regprocedure),E'\r','');
 if position('ranking-changed-entries' in s)=0 then
  if position('   join lumen_commands.quest_rules q on q.legacy_index is not null
   join lumen_commands.ranking_groups g on g.quest_id=q.quest_id
   where not exists(' in s)=0 then raise exception 'ranking_legacy_badges_changed needle missing'; end if;
  s:=replace(s,'   join lumen_commands.quest_rules q on q.legacy_index is not null
   join lumen_commands.ranking_groups g on g.quest_id=q.quest_id
   where not exists(','   -- ranking-changed-entries: an unchanged entry gives equal tuples below, so only
   -- the entries that differ need to be read.
   cross join lateral (
    select coalesce(a.key,b.key) as k from jsonb_each(coalesce(n.projection->''solved'',''{}'')) a
     full join jsonb_each(coalesce(o.projection->''solved'',''{}'')) b on a.key=b.key where a.value is distinct from b.value
    union
    select coalesce(a.key,b.key) from jsonb_each(coalesce(n.projection->''performances'',''{}'')) a
     full join jsonb_each(coalesce(o.projection->''performances'',''{}'')) b on a.key=b.key where a.value is distinct from b.value
   ) changed
   join lumen_commands.quest_rules q on q.legacy_index is not null and q.legacy_index::text=changed.k
   join lumen_commands.ranking_groups g on g.quest_id=q.quest_id
   where not exists(');
  execute s;
 end if;
end $do$;

-- 4. One projection instead of two (same value).
create or replace function lumen_commands.legacy_reward_projection(p jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_set(x.j,'{performances}',
  coalesce((select jsonb_object_agg(key,value-'attempts') from jsonb_each(x.j->'performances')),'{}'))
 from (select lumen_commands.legacy_projection(p) as j) x;
$$;

notify pgrst,'reload schema';
commit;
