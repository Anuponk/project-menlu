-- A validated revision replay can move the quest's revision, not its first win.
-- No data rewrite and no change to the independent ranking or timing cohorts.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

do $migration$
declare d text; needle text; replacement text;
begin
 select pg_get_functiondef('lumen_commands.commit_quest(text,uuid,text,jsonb)'::regprocedure) into d;
 if strpos(d,'1226-authority-grid-transition')=0 then
  needle:=$find$values(uid,p_quest_id,jsonb_build_object('runPerformance',performance,'badges',badges))$find$;
  replacement:=$replace$values(uid,p_quest_id,jsonb_build_object('runPerformance',performance,'badges',badges)
   -- 1226-authority-grid-transition: stamped by the validated command only.
   || case when exists(select 1 from lumen_commands.quest_rules qr where qr.quest_id=p_quest_id
      and lumen_commands.petite_ourse_previous_grid(qr.quest_id,qr.grid_revision) is not null)
    then jsonb_build_object('gridRevision',entry->'gridRevision') else '{}'::jsonb end)$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected canonical quest authority writer'; end if;
  execute replace(d,needle,replacement);
 end if;

 select pg_get_functiondef('lumen.protect_canonical_snapshot()'::regprocedure) into d;
 if strpos(d,'1226-preserve-first-win')=0 then
  needle:=$find$or not ((incoming-'badges'-'runPerformance') @> (quest.value-'badges'-'runPerformance')) then$find$;
  replacement:=$replace$or not (
       (incoming-'badges'-'runPerformance') @> (quest.value-'badges'-'runPerformance')
       -- 1226-preserve-first-win: only the registered prior -> current change
       -- with an authoritative command projection may differ.
       or (((incoming-'badges'-'runPerformance'-'gridRevision') @>
           (quest.value-'badges'-'runPerformance'-'gridRevision'))
          and exists(select 1 from lumen_commands.quest_run_authority a
           join lumen_commands.quest_rules qr on qr.quest_id=a.quest_id
           where a.user_id=new.user_id and a.quest_id=quest.key
            and incoming->'gridRevision'=to_jsonb(qr.grid_revision)
            and quest.value->'gridRevision'=to_jsonb(lumen_commands.petite_ourse_previous_grid(qr.quest_id,qr.grid_revision))
            and a.projection->'gridRevision'=incoming->'gridRevision'
            and a.projection->'runPerformance' is not distinct from incoming->'runPerformance'
            and a.projection->'badges' is not distinct from incoming->'badges'))
      ) then$replace$;
  if strpos(d,needle)=0 then raise exception 'Unexpected canonical snapshot guard'; end if;
  execute replace(d,needle,replacement);
 end if;
end $migration$;

commit;
