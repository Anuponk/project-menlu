-- #1568: quest 5 of Adventure 1 (base-q005) moves from its soft revision 1 board to
-- revision 5, an easier owner-approved board, WITHOUT any reset. Nothing is deleted
-- or rewritten: profiles, receipts, official times, badges, stars, ranking_runs and
-- ranking_scores keep their exact revision. Only quest_rules.grid_revision changes.
--
-- Continuity, limited to this quest:
-- * the quest leaderboards (competition_ranking 'quest', ranking_board, my_quest_places)
--   read one best time per player across revisions 1 and 5, through the existing #1226
--   cohort reader; a time that comes from revision 1 is flagged previousGrid=true so the
--   client writes « ancienne grille ». A new time beats it naturally; ties go to the new
--   board. The exact records per revision stay in ranking_scores / officialTimes.
-- * the adventure and chapter points of this quest use that same single cohort, so a
--   player's place is the one the quest leaderboard shows (no first place on an empty
--   new board). Activation is refused if any existing point row would change.
-- * a ranked start already authorised on revision 1 can still finish (#1226 finish
--   rule); a NEW start on revision 1 (an older client still online) is recorded as not
--   eligible: it never loops and never adds an old-board time after the switch.
-- * legacy victory commands: revision 5 needs a gv5 operation with revision-5 timing;
--   an older client keeps sending revision-1 (or pre-#650 revision-0) facts without gv.
--   Revision-5 durations do not enter the numeric lumen.progress mirror (as #1229).
--
-- Order: apply this migration (green CI, owner approval), THEN publish the client of the
-- same PR. Rollback SQL is in docs/GRID_CATALOG.md#quête-5-continuité-du-classement-1568.
-- Idempotent: every patch is guarded by its marker; a second run changes nothing.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

do $prerequisite$
declare n integer;
begin
 if to_regprocedure('lumen_commands.petite_ourse_previous_grid(text,integer)') is null
  or to_regprocedure('lumen_commands.quest_standing_scores(text,integer)') is null
  or to_regprocedure('lumen_commands.revised_quest_record_times(jsonb,uuid,text,integer)') is null
 then raise exception '#1568 needs the #1226/#1229 continuity readers'; end if;
 select count(*) into n from lumen_commands.quest_rules
  where quest_id='base-q005' and legacy_index=4 and grid_revision in (1,5);
 if n<>1 then raise exception '#1568: unexpected base-q005 registry'; end if;
 -- The map below must be the #1229 one (or this migration's): never drop a later branch.
 if exists(select 1 from pg_proc where oid='lumen_commands.petite_ourse_previous_grid(text,integer)'::regprocedure
   and not (strpos(prosrc,'base-q060')>0 and strpos(prosrc,'pack-real-adventure-09-q039')>0
    and (length(prosrc)-length(replace(prosrc,'when p_grid_revision=','')))/length('when p_grid_revision=')
        =case when strpos(prosrc,'base-q005')>0 then 4 else 3 end))
 then raise exception '#1568: the previous-grid map changed since #1229; review it'; end if;
 -- Same bodies as production on 2026-12-30: the #1226 and #1229 patches are installed.
 if not exists(select 1 from pg_proc where oid='lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure
   and strpos(prosrc,'lot-1229-legacy-identity')>0)
  or not exists(select 1 from pg_proc where oid='lumen_commands.ranking_refresh_quest(text)'::regprocedure
   and strpos(prosrc,'lumen_commands.petite_ourse_previous_grid')>0)
  or not exists(select 1 from pg_proc where oid='lumen_commands.ranking_finish(text,integer,integer)'::regprocedure
   and strpos(prosrc,'1226-cohort-improvement')>0)
 then raise exception '#1568: the #1226/#1229 command and ranking patches are missing'; end if;
end $prerequisite$;

-- 1. The private previous-grid map: every #1226/#1229 branch kept verbatim, one added.
create or replace function lumen_commands.petite_ourse_previous_grid(p_quest_id text,p_grid_revision integer)
returns integer language sql immutable strict set search_path='' as $$
 select case
  when p_grid_revision=3 and p_quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' then 2
  when p_grid_revision=4 and p_quest_id in
   ('base-q022','base-q023','base-q024','base-q027','base-q055','base-q056','base-q058','base-q059','base-q060') then 0
  when p_grid_revision=4 and p_quest_id in
   ('pack-real-adventure-09-q031','pack-real-adventure-09-q034','pack-real-adventure-09-q035','pack-real-adventure-09-q036','pack-real-adventure-09-q037','pack-real-adventure-09-q038','pack-real-adventure-09-q039') then 2
  when p_grid_revision=5 and p_quest_id='base-q005' then 1 end
$$;
revoke all on function lumen_commands.petite_ourse_previous_grid(text,integer) from public,anon,authenticated;

-- The quests whose two boards form ONE leaderboard (#1568 only). Other revised quests
-- keep the #1226/#1229 rules (one cohort per revision for points, no provenance flag).
create or replace function lumen_commands.grid_continuity_previous(p_quest_id text,p_grid_revision integer)
returns integer language sql immutable strict set search_path='' as $$
 select case when p_grid_revision=5 and p_quest_id='base-q005' then 1 end
$$;
revoke all on function lumen_commands.grid_continuity_previous(text,integer) from public,anon,authenticated;

-- Same rows and order as quest_standing_scores, plus the revision each best time comes from.
create or replace function lumen_commands.quest_standing_entries(p_quest_id text,p_grid_revision integer)
returns table(user_id uuid,score integer,seconds integer,penalty integer,grid_revision integer)
language sql stable set search_path='' as $$
 select distinct on (s.user_id) s.user_id,s.score,s.seconds,s.penalty,s.grid_revision
 from lumen_commands.quest_rules q
 join lumen_commands.ranking_scores s on s.quest_id=q.quest_id
   and (s.grid_revision=p_grid_revision
     or s.grid_revision=lumen_commands.petite_ourse_previous_grid(q.quest_id,p_grid_revision))
 where q.quest_id=p_quest_id and q.grid_revision=p_grid_revision
 order by s.user_id,s.score,s.grid_revision desc
$$;
revoke all on function lumen_commands.quest_standing_entries(text,integer) from public,anon,authenticated;

-- A leaderboard row says previousGrid only when it is true: other boards keep their bytes.
create or replace function lumen_commands.standing_row(p_row jsonb)
returns jsonb language sql immutable strict set search_path='' as $$
 select case when p_row->'previousGrid'='true'::jsonb then p_row else p_row-'previousGrid' end
$$;
revoke all on function lumen_commands.standing_row(jsonb) from public,anon,authenticated;

do $patch$
declare d text; needle text; replacement text; head text; branch text; tail text; a integer; b integer;
begin
 -- 2. Défis / review quest leaderboard: provenance of each best time.
 select replace(pg_get_functiondef('lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1568-previous-grid')=0 then
  a:=strpos(d,$f$ elsif p_kind='quest' then$f$); b:=strpos(d,$f$ elsif p_kind='week' then$f$);
  if a=0 or b<=a then raise exception '#1568: unexpected competition_ranking branches'; end if;
  head:=left(d,a-1); branch:=substr(d,a,b-a); tail:=substr(d,b);
  needle:=$f$   select s.user_id::text as key,p.nickname,s.score,s.user_id=u as mine,false as virtual
   from lumen_commands.quest_standing_scores(p_id,p_grid_revision) s -- 1226-cohort-continuity$f$;
  replacement:=$r$   select s.user_id::text as key,p.nickname,s.score,s.user_id=u as mine,false as virtual,
    s.grid_revision<>p_grid_revision as "previousGrid" -- 1568-previous-grid
   from lumen_commands.quest_standing_entries(p_id,p_grid_revision) s -- 1226-cohort-continuity$r$;
  if (length(branch)-length(replace(branch,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected quest leaderboard rows'; end if;
  branch:=replace(branch,needle,replacement);
  needle:=$f$   select nickname,score,null::integer as points,null::integer as quests,mine,virtual,
    rank() over(order by score) as place$f$;
  replacement:=$r$   select nickname,score,null::integer as points,null::integer as quests,mine,virtual,"previousGrid",
    rank() over(order by score) as place$r$;
  if (length(branch)-length(replace(branch,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected quest leaderboard order'; end if;
  branch:=replace(branch,needle,replacement);
  if (length(branch)-length(replace(branch,'to_jsonb(r)','')))/length('to_jsonb(r)')<>3 then raise exception '#1568: unexpected quest leaderboard payload'; end if;
  branch:=replace(branch,'to_jsonb(r)','lumen_commands.standing_row(to_jsonb(r))');
  execute head||branch||tail;
 end if;

 -- 3. Victory podium: same flag, only when true.
 select replace(pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1568-previous-grid')=0 then
  needle:=$f$  select s.user_id::text as key,p.nickname,s.score,s.seconds,s.penalty,s.user_id=u as mine,false as virtual
  from lumen_commands.quest_standing_scores(p_quest_id,p_grid_revision) s -- 1226-cohort-continuity$f$;
  replacement:=$r$  select s.user_id::text as key,p.nickname,s.score,s.seconds,s.penalty,s.user_id=u as mine,false as virtual,
   s.grid_revision<>p_grid_revision as previous_grid -- 1568-previous-grid
  from lumen_commands.quest_standing_entries(p_quest_id,p_grid_revision) s -- 1226-cohort-continuity$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected victory leaderboard rows'; end if;
  d:=replace(d,needle,replacement);
  needle:=$f$0 as penalty,false as mine,true as virtual
  from generate_series($f$;
  replacement:=$r$0 as penalty,false as mine,true as virtual,false as previous_grid
  from generate_series($r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected victory leaderboard echoes'; end if;
  d:=replace(d,needle,replacement);
  needle:=$f$jsonb_build_object('nickname',nickname,'score',score,'mine',mine,'virtual',virtual,'place',place,'position',position) as row$f$;
  replacement:=$r$jsonb_build_object('nickname',nickname,'score',score,'mine',mine,'virtual',virtual,'place',place,'position',position)
  ||case when previous_grid then '{"previousGrid":true}'::jsonb else '{}'::jsonb end as row$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected victory leaderboard payload'; end if;
  execute replace(d,needle,replacement);
 end if;

 -- 4. Ranked start: an authorised revision-1 start stays idempotent; a new one is not eligible.
 select replace(pg_get_functiondef('lumen_commands.ranking_begin(text,text,integer,timestamptz)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1568-previous-begin')=0 then
  needle:=$f$ if not found or p_grid_revision is distinct from current_revision then raise invalid_parameter_value;end if;$f$;
  replacement:=$r$ if not found or (p_grid_revision is distinct from current_revision
   and p_grid_revision is distinct from lumen_commands.grid_continuity_previous(p_quest_id,current_revision)) -- 1568-previous-begin
 then raise invalid_parameter_value;end if;$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected ranking start guard'; end if;
  d:=replace(d,needle,replacement);
  needle:=$f$ insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,eligible) values(u,p_operation_id,p_quest_id,p_grid_revision,p_started_at,allowed);$f$;
  replacement:=$r$ -- 1568: a new start on the replaced board is kept, never ranked (older client online).
 if p_grid_revision<>current_revision then allowed:=false;end if;
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,eligible) values(u,p_operation_id,p_quest_id,p_grid_revision,p_started_at,allowed);$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected ranking start insert'; end if;
  execute replace(d,needle,replacement);
 end if;

 -- 4b. Finish of an authorised previous-board start: the #1226 rule, as production has it.
 -- (A database that received #1226 after its cohort-improvement patch skipped it.)
 select replace(pg_get_functiondef('lumen_commands.ranking_finish(text,integer,integer)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'petite_ourse_previous_grid(quest_id,grid_revision)=r.grid_revision')=0 then
  needle:=$f$where quest_id=r.quest_id and grid_revision=r.grid_revision) then$f$;
  replacement:=$r$where quest_id=r.quest_id and (grid_revision=r.grid_revision
    or lumen_commands.petite_ourse_previous_grid(quest_id,grid_revision)=r.grid_revision)) then$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected ranking finish guard'; end if;
  execute replace(d,needle,replacement);
 end if;

 -- 5. Adventure / chapter points of this quest: one cohort, one best time per player.
 select replace(pg_get_functiondef('lumen_commands.ranking_refresh_quest(text)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1568-one-cohort')=0 then
  needle:=$f$rank() over (partition by s.grid_revision order by s.score)::integer as place,
         count(*) over(partition by s.grid_revision)::integer as participants,$f$;
  replacement:=$r$rank() over (partition by case when lumen_commands.grid_continuity_previous(p_quest_id,v_revision) is null then s.grid_revision end order by s.score)::integer as place,
         count(*) over(partition by case when lumen_commands.grid_continuity_previous(p_quest_id,v_revision) is null then s.grid_revision end)::integer as participants,$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected quest points partition'; end if;
  d:=replace(d,needle,replacement);
  needle:=$f$     and m.participating and p.nickname_ready and not p.ranking_opted_out),
 -- #1077$f$;
  replacement:=$r$     and m.participating and p.nickname_ready and not p.ranking_opted_out
     -- 1568-one-cohort: the quest leaderboard's row, never both boards for one player.
     and (lumen_commands.grid_continuity_previous(p_quest_id,v_revision) is null or not exists(
      select 1 from lumen_commands.ranking_scores o
       where o.user_id=s.user_id and o.quest_id=s.quest_id and o.grid_revision<>s.grid_revision
        and o.grid_revision in (v_revision,lumen_commands.grid_continuity_previous(p_quest_id,v_revision))
        and (o.score<s.score or (o.score=s.score and o.grid_revision>s.grid_revision))))),
 -- #1077$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected quest points selection'; end if;
  execute replace(d,needle,replacement);
 end if;

 -- 6. Legacy victory: each board with its own timing; no new-board time in the numeric mirror.
 select replace(pg_get_functiondef('lumen_commands.commit_legacy(text,uuid,text,jsonb)'::regprocedure),E'\r\n',E'\n') into d;
 if strpos(d,'1568-legacy-identity')=0 then
  needle:=$f$ -- Refuse unknown/malformed reward data instead of silently repairing it.$f$;
  replacement:=$r$ -- 1568-legacy-identity: the current board needs its gv marker and timing;
 -- an older client keeps its unmarked revision-1 (or revision-0) facts.
 if exists(select 1 from lumen_commands.quest_rules q where q.quest_id=p_quest_id
  and lumen_commands.grid_continuity_previous(q.quest_id,q.grid_revision) is not null
  and not coalesce(
    (p_operation_id ~ ('^(qr[0-9]+[.])?gv'||q.grid_revision||'[.]') and p_facts#>'{timing,gridRevision}'=to_jsonb(q.grid_revision))
    or (p_operation_id !~ '^(qr[0-9]+[.])?gv[0-9]+[.]' and (not(p_facts ? 'timing')
     or p_facts#>'{timing,gridRevision}' in ('0'::jsonb,to_jsonb(lumen_commands.grid_continuity_previous(q.quest_id,q.grid_revision))))),false))
 then raise exception using errcode='23514',message='quest grid update required; refresh verified profile'; end if;
 -- Refuse unknown/malformed reward data instead of silently repairing it.$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected legacy command guard'; end if;
  d:=replace(d,needle,replacement);
  needle:=$f$ if p_facts#>'{timing,gridRevision}'='4'::jsonb
  and lumen_commands.petite_ourse_previous_grid(p_quest_id,4)=0 then$f$;
  replacement:=$r$ if (p_facts#>'{timing,gridRevision}'='4'::jsonb
  and lumen_commands.petite_ourse_previous_grid(p_quest_id,4)=0)
  or (p_facts#>'{timing,gridRevision}'='5'::jsonb and lumen_commands.grid_continuity_previous(p_quest_id,5) is not null) then -- 1568-mirror$r$;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '#1568: unexpected legacy numeric mirror'; end if;
  execute replace(d,needle,replacement);
 end if;
end $patch$;

-- 7. Activation: the switch itself. Every existing point row, total and leaderboard
-- row must read the same right after it; otherwise nothing is applied.
do $activate$
declare old_points text; new_points text; old_totals text; new_totals text; old_board text; new_board text;
begin
 if exists(select 1 from lumen_commands.quest_rules where quest_id='base-q005' and grid_revision=5) then return; end if;
 select md5(coalesce(jsonb_agg(jsonb_build_array(p.quest_id,p.user_id,p.place,p.points) order by p.quest_id,p.user_id)::text,'[]')) into old_points
  from lumen_commands.ranking_quest_points p where p.quest_id='base-q005';
 select md5(coalesce((select jsonb_agg(jsonb_build_array(t.adventure_id,t.user_id,t.points,t.quests) order by t.adventure_id,t.user_id)
   from lumen_commands.ranking_adventure_totals t
   where t.adventure_id in (select adventure_id from lumen_commands.ranking_groups where quest_id='base-q005')),'[]')::text
  ||coalesce((select jsonb_agg(jsonb_build_array(t.constellation_id,t.user_id,t.points,t.quests) order by t.constellation_id,t.user_id)
   from lumen_commands.ranking_constellation_totals t
   where t.constellation_id in (select constellation_id from lumen_commands.ranking_groups where quest_id='base-q005')),'[]')::text) into old_totals;
 select md5(coalesce(jsonb_agg(jsonb_build_array(s.user_id,s.score) order by s.user_id)::text,'[]')) into old_board
  from lumen_commands.quest_standing_entries('base-q005',1) s;
 update lumen_commands.quest_rules set grid_revision=5 where quest_id='base-q005' and grid_revision=1;
 -- quest_rules changes already refresh the quest points (#974 trigger); do it once more explicitly.
 perform lumen_commands.ranking_refresh_quest('base-q005');
 select md5(coalesce(jsonb_agg(jsonb_build_array(p.quest_id,p.user_id,p.place,p.points) order by p.quest_id,p.user_id)::text,'[]')) into new_points
  from lumen_commands.ranking_quest_points p where p.quest_id='base-q005';
 select md5(coalesce((select jsonb_agg(jsonb_build_array(t.adventure_id,t.user_id,t.points,t.quests) order by t.adventure_id,t.user_id)
   from lumen_commands.ranking_adventure_totals t
   where t.adventure_id in (select adventure_id from lumen_commands.ranking_groups where quest_id='base-q005')),'[]')::text
  ||coalesce((select jsonb_agg(jsonb_build_array(t.constellation_id,t.user_id,t.points,t.quests) order by t.constellation_id,t.user_id)
   from lumen_commands.ranking_constellation_totals t
   where t.constellation_id in (select constellation_id from lumen_commands.ranking_groups where quest_id='base-q005')),'[]')::text) into new_totals;
 select md5(coalesce(jsonb_agg(jsonb_build_array(s.user_id,s.score) order by s.user_id)::text,'[]')) into new_board
  from lumen_commands.quest_standing_entries('base-q005',5) s;
 if old_points is distinct from new_points or old_totals is distinct from new_totals then
  raise exception 'Existing ranking points would change; activation rolled back'; end if;
 if old_board is distinct from new_board then
  raise exception 'The quest 5 leaderboard would change; activation rolled back'; end if;
end $activate$;
commit;
