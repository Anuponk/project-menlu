-- #1344 : la réconciliation des acquisitions ne dépend plus de la taille du catalogue.
-- lumen_reconcile_acquisitions dépassait le délai de 8 s du rôle authenticated pour un
-- gros profil (≈750 ko, 1 235 quêtes avancées) : le compte restait en conflit de
-- synchronisation sans issue (8 délais dépassés en 2 h le 18/12/2026 en production).
-- Mesure locale avec 9 880 règles et un profil de cette taille : 8,5 s à la première
-- synchronisation, puis 14 s à chaque appel, même sans rien de nouveau.
--
-- Cause : la boucle parcourait toutes les lignes de quest_rules ; à chaque tour,
-- p_local->'canonicalQuestState' et p->'canonicalQuestState' recopiaient l'objet entier
-- (≈700 ko chacun), et chaque quête adoptée réécrivait tout le profil par jsonb_set.
--
-- Correction, sans changement de résultat :
--  * seules les règles dont la quête figure dans la copie locale sont parcourues
--    (les autres tours ne faisaient rien) ;
--  * solved, performances et canonicalQuestState sont lus une fois dans des variables,
--    puis réécrits une seule fois dans le profil après la boucle ;
--  * les deux exclusions (grille révisée, quête réinitialisée) restent les mêmes
--    sous-requêtes, évaluées dans la sélection.
-- Le plafond de taille en vigueur est repris de la définition en place : il diffère
-- selon les migrations appliquées (2 Mio, 8 Mio après #1266). Rejouable sans effet.
do $migration$
declare definition text;ceiling text;
begin
 select pg_get_functiondef('lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)'::regprocedure) into definition;
 ceiling:=(regexp_match(definition,'octet_length\(p_local::text\)>([0-9]+)'))[1];
 if ceiling is null or position('octet_length(p::text)>'||ceiling in definition)=0
 then raise exception 'Acquisition size ceiling changed';end if;
 if position('for q in select quest_id,legacy_index,rules from lumen_commands.quest_rules loop' in definition)=0
  and position('acquisitions-bounded-1344' in definition)=0
 then raise exception 'Acquisition catalogue boundary changed';end if;
 execute replace($definition$
create or replace function lumen_commands.reconcile_acquisitions(p_expected_user_id uuid,p_expected jsonb,p_local jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
-- acquisitions-bounded-1344
declare uid uuid:=auth.uid();p jsonb;before_profile jsonb;result jsonb;e record;q record;
 entry jsonb;saved jsonb;k text;
 local_solved jsonb;local_performances jsonb;local_states jsonb;
 solved_p jsonb;performances_p jsonb;states_p jsonb;
 solved_set boolean:=false;performances_set boolean:=false;
 state_keys text[]:='{}';state_values jsonb[]:='{}';i integer;
begin
 if uid is null or uid is distinct from p_expected_user_id then raise insufficient_privilege;end if;
 if jsonb_typeof(p_local) is distinct from 'object' or jsonb_typeof(p_local->'solved') is distinct from 'object'
  or jsonb_typeof(p_local->'badges') is distinct from 'object' or octet_length(p_local::text)>__CEILING__
 then raise exception using errcode='22023',message='invalid acquisition source';end if;
 -- Serialize with existing commands/CAS in the same order: snapshot first.
 select payload into p from lumen.profile_snapshots where user_id=uid for update;
 if p is null then raise exception using errcode='22023',message='verified profile required';end if;
 if p is distinct from p_expected then return null;end if;
 before_profile:=p;
 -- Both source snapshots are immutable and content-addressed; a response loss,
 -- duplicate client or second device cannot multiply either effects or archives.
 insert into lumen_commands.acquisition_recovery_sources(user_id,digest,source)
 select uid,sha256(convert_to(source::text,'UTF8')),source from (values(p_local),(p)) originals(source)
 on conflict(user_id,digest) do nothing;
 foreach k in array array['badges','stars','noHint','historyBackup','challenges'] loop
  if jsonb_typeof(p_local->k)='object' then
   p:=jsonb_set(p,array[k],lumen_commands.recover_positive_flags(p_local->k,p->k));
  end if;
 end loop;
 -- #1344: the three quest maps are read once. Reading them through p_local-> and p->
 -- at every turn copied each whole map; writing through jsonb_set copied the profile.
 local_solved:=p_local->'solved';local_performances:=p_local->'performances';local_states:=p_local->'canonicalQuestState';
 solved_p:=p->'solved';performances_p:=p->'performances';states_p:=p->'canonicalQuestState';
 -- Only catalogue-recognized quest identities become playable acquisitions.
 -- Unknown historical IDs remain archived, ready for a compatible future client.
 -- #1344: a rule absent from the local copy changes nothing, so only the rules the
 -- local copy names are visited; quest_id and legacy_index are unique, so each turn
 -- touches its own keys and the order of the turns does not matter.
 for q in select r.quest_id,r.legacy_index,r.rules from lumen_commands.quest_rules r
  where (r.legacy_index is not null and (local_solved ? r.legacy_index::text or local_performances ? r.legacy_index::text)
    or local_states ? r.quest_id)
   and not exists(select 1 from lumen_commands.quest_rules current_grid where current_grid.quest_id=r.quest_id and current_grid.grid_revision>1)
   and not exists(select 1 from lumen_commands.quest_run_authority a where a.user_id=uid and a.quest_id=r.quest_id and a.reset_info<>'{}')
 loop
  if q.legacy_index is not null then
   k:=q.legacy_index::text;
   if local_solved->k in ('true'::jsonb,'1'::jsonb) then
    solved_p:=coalesce(solved_p,'{}')||jsonb_build_object(k,1);solved_set:=true;
   end if;
   if jsonb_typeof(local_performances->k)='object' then
    performances_p:=coalesce(performances_p,'{}')||jsonb_build_object(k,
     lumen_commands.recover_performance(local_performances->k,performances_p->k));performances_set:=true;
   end if;
  end if;
  entry:=local_states->q.quest_id;saved:=states_p->q.quest_id;
  if jsonb_typeof(entry)='object' and entry->'solved' in ('true'::jsonb,'1'::jsonb) then
   if saved is null or jsonb_typeof(saved)='object' and coalesce(saved->'solved','false') in ('false'::jsonb,'0'::jsonb,'null'::jsonb) then
    -- Adopt only interpreted fields; do not promote unknown local properties
    -- into transactional evidence. The full original remains in the archive.
    saved:=coalesce(saved,'{}')||jsonb_build_object('solved',true,'badges',lumen_commands.recover_positive_flags(entry->'badges',saved->'badges',true));
    if jsonb_typeof(entry->'stars')='number' and (entry->>'stars')::numeric>=0
     and (entry->>'stars')::numeric<=(q.rules->>'stars')::numeric
     and trunc((entry->>'stars')::numeric)=(entry->>'stars')::numeric
    then saved:=saved||jsonb_build_object('stars',entry->'stars');end if;
    if jsonb_typeof(entry->'performance')='object' then
     saved:=saved||jsonb_build_object('performance',lumen_commands.recover_performance(entry->'performance','{}'));
    end if;
   end if;
   if jsonb_typeof(saved)='object' and saved->'solved' in ('true'::jsonb,'1'::jsonb) then
    if q.legacy_index is not null then
     solved_p:=coalesce(solved_p,'{}')||jsonb_build_object(q.legacy_index::text,1);solved_set:=true;
     performances_p:=coalesce(performances_p,'{}')||jsonb_build_object(q.legacy_index::text,
      lumen_commands.recover_performance(coalesce(entry->'runPerformance',entry->'performance','{}')||jsonb_build_object('badges',entry->'badges'),performances_p->q.legacy_index::text));performances_set:=true;
    end if;
    saved:=saved||jsonb_build_object('badges',lumen_commands.recover_positive_flags(entry->'badges',saved->'badges',true));
    if jsonb_typeof(entry->'runPerformance')='object' or jsonb_typeof(entry->'performance')='object' then
     saved:=saved||jsonb_build_object('runPerformance',lumen_commands.recover_performance(
      coalesce(entry->'runPerformance',entry->'performance'),coalesce(saved->'runPerformance',saved->'performance','{}')));
    end if;
    state_keys:=array_append(state_keys,q.quest_id);state_values:=array_append(state_values,saved);
   end if;
  end if;
 end loop;
 -- #1344: one write per map, with the values the turns would have written one by one.
 if solved_set then p:=jsonb_set(p,'{solved}',solved_p);end if;
 if performances_set then p:=jsonb_set(p,'{performances}',performances_p);end if;
 if cardinality(state_keys)>0 then
  if states_p is null or jsonb_typeof(states_p)='object' then
   states_p:=coalesce(states_p,'{}')||(select jsonb_object_agg(recovered.quest_id,recovered.state)
    from unnest(state_keys,state_values) recovered(quest_id,state));
  else
   -- A saved map that is not an object keeps the former turn-by-turn concatenation.
   for i in 1..cardinality(state_keys) loop
    states_p:=states_p||jsonb_build_object(state_keys[i],state_values[i]);
   end loop;
  end if;
  p:=jsonb_set(p,'{canonicalQuestState}',states_p);
 end if;
 -- One-way UI markers and existing compatibility grants are not transactions.
 foreach k in array array['autonomySeen','fullBadgeIntroSeen','autoCrossUnlockSeen','speedBadgeIntroSeen'] loop
  if p_local->k in ('true'::jsonb,'1'::jsonb) then p:=p||jsonb_build_object(k,1);end if;
 end loop;
 -- Non-spendable cumulative summaries keep their existing lower-bound max
 -- policy. Do not sum them or infer missing monetary rewards from completion.
 foreach k in array array['xp','skyScore'] loop
  if jsonb_typeof(p_local->k)='number' and (p_local->>k) ~ '^[0-9]{1,15}$'
   and (p->k is null or jsonb_typeof(p->k)='number')
  then p:=p||jsonb_build_object(k,greatest((p_local->>k)::bigint,coalesce((p->>k)::bigint,0)));end if;
 end loop;
 if jsonb_typeof(p_local->'autonomousWins')='number' and (p_local->>'autonomousWins') ~ '^[0-9]{1,9}$'
  and (p->'autonomousWins' is null or jsonb_typeof(p->'autonomousWins')='number')
 then p:=p||jsonb_build_object('autonomousWins',greatest((p_local->>'autonomousWins')::integer,coalesce((p->>'autonomousWins')::integer,0)));end if;
 if jsonb_typeof(p_local->'legacyAdventureAccess')='array' then
  select coalesce(jsonb_agg(value order by value),'[]') into result from (
   select distinct value from jsonb_array_elements(p_local->'legacyAdventureAccess') where jsonb_typeof(value)='string'
   union select value from jsonb_array_elements(coalesce(p->'legacyAdventureAccess','[]'))
  ) grants;
  p:=p||jsonb_build_object('legacyAdventureAccess',result);
 end if;
 if octet_length(p::text)>__CEILING__ then raise exception using errcode='22023',message='recovered profile too large';end if;
 if p is distinct from before_profile then
  -- Trusted recovery changes only positive projections. Keep ALL immutable
  -- receipts, spendable currency, daily, origins and command cursors intact.
  -- The ordinary snapshot guards remain active and verify these projections.
  update lumen_commands.legacy_authority set projection=lumen_commands.legacy_projection(p) where user_id=uid;
  -- #1344: the same projections as one statement per saved quest, written in two
  -- statements; a projection already equal to its saved state is not written again.
  insert into lumen_commands.quest_run_authority(user_id,quest_id,projection)
  select uid,state.key,state.value from jsonb_each(coalesce(p->'canonicalQuestState','{}')) state
  where state.value ? 'runPerformance' order by state.key
  on conflict(user_id,quest_id) do update set projection=excluded.projection
   where quest_run_authority.projection is distinct from excluded.projection;
  update lumen_commands.quest_run_authority a set projection=state.value
  from jsonb_each(coalesce(p->'canonicalQuestState','{}')) state
  where a.user_id=uid and a.quest_id=state.key and not state.value ? 'runPerformance'
   and a.projection is distinct from state.value;
  update lumen.profile_snapshots set payload=p,saved_at=now() where user_id=uid;
 end if;
 return jsonb_build_object('policy','positive-acquisitions-v1','userId',uid,'profile',p);
end $$
$definition$,'__CEILING__',ceiling);
end $migration$;
