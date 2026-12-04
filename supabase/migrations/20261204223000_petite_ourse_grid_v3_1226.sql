-- #1226: narrowly version the ten Petite Ourse boards without any player reset.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function lumen_commands.petite_ourse_previous_grid(p_quest_id text,p_grid_revision integer)
returns integer language sql immutable strict set search_path='' as $$
 select case when p_grid_revision=3 and p_quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' then 2 end
$$;
revoke all on function lumen_commands.petite_ourse_previous_grid(text,integer) from public,anon,authenticated;

do $patch$
declare def text; needle text; replacement text;
begin
 select pg_get_functiondef('lumen_commands.protect_quest_runs()'::regprocedure) into def;
 if position('lumen_commands.petite_ourse_previous_grid' in def)=0 then
  needle:=$find$(r.grid_revision>1 and incoming->'gridRevision' is distinct from to_jsonb(r.grid_revision))$find$;
  replacement:=$replace$(r.grid_revision>1 and incoming->'gridRevision' is distinct from to_jsonb(r.grid_revision)
    and (case when tg_op='UPDATE' and lumen_commands.petite_ourse_previous_grid(r.quest_id,r.grid_revision) is not null then
      not (incoming->'gridRevision' = to_jsonb(lumen_commands.petite_ourse_previous_grid(r.quest_id,r.grid_revision))
       and incoming is not distinct from (old.payload->'canonicalQuestState'->r.quest_id))
    else true end) is distinct from false)$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected save guard; review #1226';end if;
  execute replace(def,needle,replacement);
 end if;
 select pg_get_functiondef('lumen_commands.commit_quest(text,uuid,text,jsonb)'::regprocedure) into def;
 if position('lumen_commands.petite_ourse_previous_grid' in def)=0 then
  needle:=$find$and p_operation_id !~ ('^(qr[0-9]+[.])?gv'||q.grid_revision||'[.]'))$find$;
  replacement:=$replace$and (case when lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision) is not null then
   not coalesce(
    (p_operation_id ~ ('^(qr[0-9]+[.])?gv'||q.grid_revision||'[.]') and p_facts#>'{timing,gridRevision}'=to_jsonb(q.grid_revision))
    or (p_operation_id ~ ('^(qr[0-9]+[.])?gv'||lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision)||'[.]')
      and p_facts#>'{timing,gridRevision}'=to_jsonb(lumen_commands.petite_ourse_previous_grid(q.quest_id,q.grid_revision))),false)
   else p_operation_id !~ ('^(qr[0-9]+[.])?gv'||q.grid_revision||'[.]') end))$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected command guard; review #1226';end if;
  execute replace(def,needle,replacement);
 end if;
 select pg_get_functiondef('lumen_commands.official_records(jsonb,jsonb,uuid,text)'::regprocedure) into def;
 if position('lumen_commands.petite_ourse_previous_grid' in def)=0 then
  needle:=$find$ score:=lumen_commands.official_time(f,revision);$find$;
  replacement:=$replace$ if f#>'{timing,gridRevision}'=to_jsonb(lumen_commands.petite_ourse_previous_grid(q,revision)) then
  revision:=lumen_commands.petite_ourse_previous_grid(q,revision);
 end if;
 score:=lumen_commands.official_time(f,revision);$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected timing guard; review #1226';end if;
  execute replace(def,needle,replacement);
 end if;
 select pg_get_functiondef('lumen_commands.ranking_finish(text,integer,integer)'::regprocedure) into def;
 if position('lumen_commands.petite_ourse_previous_grid' in def)=0 then
  needle:=$find$where quest_id=r.quest_id and grid_revision=r.grid_revision) then$find$;
  replacement:=$replace$where quest_id=r.quest_id and (grid_revision=r.grid_revision
    or lumen_commands.petite_ourse_previous_grid(quest_id,grid_revision)=r.grid_revision)) then$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected ranking finish guard; review #1226';end if;
  execute replace(def,needle,replacement);
 end if;
 select pg_get_functiondef('lumen_commands.ranking_refresh_quest(text)'::regprocedure) into def;
 if position('lumen_commands.petite_ourse_previous_grid' in def)=0 then
  needle:=$find$select s.user_id, rank() over (order by s.score)::integer as place,
         count(*) over()::integer as participants$find$;
  replacement:=$replace$select s.user_id, s.grid_revision, rank() over (partition by s.grid_revision order by s.score)::integer as place,
         count(*) over(partition by s.grid_revision)::integer as participants$replace$;
  def:=replace(def,E'\r\n',E'\n');
  if position(needle in def)=0 then raise exception 'Unexpected ranking computation; review #1226';end if;
  def:=replace(def,needle,replacement);
  needle:=$find$where s.quest_id = p_quest_id and s.grid_revision = v_revision$find$;
  replacement:=$replace$where s.quest_id = p_quest_id and (s.grid_revision = v_revision
      or s.grid_revision = lumen_commands.petite_ourse_previous_grid(p_quest_id,v_revision))$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected ranking selection; review #1226';end if;
  def:=replace(def,needle,replacement);
  needle:=$find$select jsonb_build_object('u',user_id,'p',place,'pt',lumen_commands.ranking_points(place,participants,(bonus & 1)=1,(bonus & 2)=2)) x from timed$find$;
  replacement:=$replace$select jsonb_build_object('u',user_id,'p',place,'pt',points) x from (
   select distinct on (user_id) user_id,place,points from (
    select user_id,place,grid_revision,lumen_commands.ranking_points(place,participants,(bonus & 1)=1,(bonus & 2)=2) points from timed
   ) versions order by user_id,points desc,grid_revision desc
  ) best_version$replace$;
  if position(needle in def)=0 then raise exception 'Unexpected ranking projection; review #1226';end if;
  execute replace(def,needle,replacement);
 end if;
end $patch$;

do $activate$
declare n integer;old_points text;new_points text;
begin
 select count(*) into n from lumen_commands.quest_rules
  where quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' and legacy_index is null and grid_revision in(2,3);
 if n<>10 then raise exception 'Unexpected Petite Ourse registry; review #1226';end if;
 select md5(coalesce(jsonb_agg(to_jsonb(p) order by p.quest_id,p.user_id)::text,'[]')) into old_points
  from lumen_commands.ranking_quest_points p where p.quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$';
 update lumen_commands.quest_rules set grid_revision=3
  where quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' and legacy_index is null and grid_revision=2;
 select md5(coalesce(jsonb_agg(to_jsonb(p) order by p.quest_id,p.user_id)::text,'[]')) into new_points
  from lumen_commands.ranking_quest_points p where p.quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$';
 if old_points is distinct from new_points then raise exception 'Existing ranking points would change; activation rolled back';end if;
end $activate$;
commit;
