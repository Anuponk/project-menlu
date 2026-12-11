-- #1229: version only 16 grids, preserving profiles, distinct official clocks,
-- historic competitive contributions and pending operations.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

do $prerequisite$
begin
 if to_regprocedure('lumen_commands.petite_ourse_previous_grid(text,integer)') is null
  or (select count(*) from lumen_commands.quest_rules where quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' and grid_revision=3)<>10
 then raise exception 'Petite Ourse must be active before this lot'; end if;
 if not exists(
  select 1 from pg_proc where oid='lumen_commands.commit_quest(text,uuid,text,jsonb)'::regprocedure
    and strpos(prosrc,'lumen_commands.petite_ourse_previous_grid')>0)
 then raise exception 'Expected prior time and save guards are missing';end if;
end $prerequisite$;

-- Reuse the private mapping already consumed by the v3 server guards, never
-- relax the effective revision for a quest outside these two explicit lots.
create or replace function lumen_commands.petite_ourse_previous_grid(p_quest_id text,p_grid_revision integer)
returns integer language sql immutable strict set search_path='' as $$
 select case
  when p_grid_revision=3 and p_quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' then 2
  when p_grid_revision=4 and p_quest_id in
   ('base-q022','base-q023','base-q024','base-q027','base-q055','base-q056','base-q058','base-q059','base-q060') then 0
  when p_grid_revision=4 and p_quest_id in
   ('pack-real-adventure-09-q031','pack-real-adventure-09-q034','pack-real-adventure-09-q035','pack-real-adventure-09-q036','pack-real-adventure-09-q037','pack-real-adventure-09-q038','pack-real-adventure-09-q039') then 2 end
$$;
revoke all on function lumen_commands.petite_ourse_previous_grid(text,integer) from public,anon,authenticated;

do $patch$
declare def text; needle text; replacement text;
begin
 select pg_get_functiondef('lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure) into def;
 if position('lot-1229-legacy-identity' in def)=0 then
  needle:=$find$ -- Refuse unknown/malformed reward data instead of silently repairing it.$find$;
  replacement:=$replace$ -- lot-1229-legacy-identity: an existing receipt is checked first.
 if exists(select 1 from lumen_commands.quest_rules q where q.quest_id=p_quest_id and q.grid_revision=4
  and lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision)=0
  and not coalesce(
    (p_operation_id ~ '^gv4[.]' and p_facts#>'{timing,gridRevision}'='4'::jsonb)
    or (p_operation_id !~ '^gv[0-9]+[.]' and (not(p_facts ? 'timing') or p_facts#>'{timing,gridRevision}'='0'::jsonb)),false))
 then raise exception using errcode='23514',message='quest grid update required; refresh verified profile'; end if;
 -- Refuse unknown/malformed reward data instead of silently repairing it.$replace$;
  if position(needle in def)=0 then raise exception 'Unreadable legacy command guard for lot 1229';end if;
  def:=replace(def,needle,replacement);
  needle:=$find$ perform public.lumen_save_progress(v_index+1,v_seconds,case when v_hint then 1 else 0 end);$find$;
  replacement:=$replace$ if p_facts#>'{timing,gridRevision}'='4'::jsonb
  and lumen_commands.petite_ourse_previous_grid(p_quest_id,4)=0 then
  -- Keep the numeric mirror for completion, not for new-vs-old time comparison.
  perform public.lumen_save_progress(v_index+1,null,coalesce(
   (select hints_used from lumen.progress where user_id=v_uid and puzzle_id=v_index+1),case when v_hint then 1 else 0 end));
 else
  perform public.lumen_save_progress(v_index+1,v_seconds,case when v_hint then 1 else 0 end);
 end if;$replace$;
  if position(needle in def)=0 then raise exception 'Unreadable legacy mirror for lot 1229';end if;
  execute replace(def,needle,replacement);
 end if;
 select pg_get_functiondef('lumen_commands.official_prior(jsonb,uuid,text,integer)'::regprocedure) into def;
 if position('lot-1229-legacy-record' in def)=0 then
  needle:=$find$ prior:=coalesce(old->'officialTimes','{}');$find$;
  replacement:=$replace$ -- lot-1229-legacy-record: reuse the existing trusted revision-0 import.
 if revision=4 and not(old ? 'officialTimes')
  and lumen_commands.petite_ourse_previous_grid(q,revision)=0 then
  return lumen_commands.official_prior(old,u,q,0);
 end if;
 prior:=coalesce(old->'officialTimes','{}');$replace$;
  if position(needle in def)=0 then raise exception 'Unreadable legacy time baseline for lot 1229';end if;
  execute replace(def,needle,replacement);
 end if;
end $patch$;

do $activate$
declare n integer; old_points text; new_points text;
begin
 select count(*) into n from lumen_commands.quest_rules
  where lumen_commands.petite_ourse_previous_grid(quest_id,4) is not null
   and grid_revision in(4,lumen_commands.petite_ourse_previous_grid(quest_id,4))
   and (legacy_index is not null)=(lumen_commands.petite_ourse_previous_grid(quest_id,4)=0);
 if n<>16 then raise exception 'Unexpected grid registry for lot 1229';end if;
 select md5(coalesce(jsonb_agg(to_jsonb(p) order by p.quest_id,p.user_id)::text,'[]')) into old_points
  from lumen_commands.ranking_quest_points p where lumen_commands.petite_ourse_previous_grid(p.quest_id,4) is not null;
 update lumen_commands.quest_rules set grid_revision=4
  where grid_revision=lumen_commands.petite_ourse_previous_grid(quest_id,4);
 select md5(coalesce(jsonb_agg(to_jsonb(p) order by p.quest_id,p.user_id)::text,'[]')) into new_points
  from lumen_commands.ranking_quest_points p where lumen_commands.petite_ourse_previous_grid(p.quest_id,4) is not null;
 if old_points is distinct from new_points then raise exception 'Existing ranking points would change; activation rolled back';end if;
end $activate$;
commit;
