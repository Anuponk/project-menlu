-- Un invité qui rejoint un compte EXISTANT perdait ses quêtes à grille révisée, ou restait
-- bloqué : lumen_commands.reconcile_acquisitions écartait toute quête dont la grille a une
-- révision supérieure à 1, même gagnée sur la grille actuelle.
--
-- Désormais adoptées :
--  * une quête sans index historique gagnée sur la révision ACTUELLE de sa grille ;
--  * une quête à index historique : sa copie ne porte pas de révision et le client l'unit
--    déjà telle quelle par sauvegarde ordinaire.
-- Toujours écartées : grille d'une autre révision, quête réinitialisée (reset_info).
-- Même politique positive, sans reçu, récompense ni classement. Rejouable sans effet.
--
-- Et une seule quête que le serveur ne peut pas reconnaître (inconnue de son catalogue,
-- ancienne grille, réinitialisée) n'empêche plus de créer un compte : elle est mise de
-- côté, la copie complète de l'invité est archivée (acquisition_recovery_sources, table
-- existante, effacée avec le compte), et tout le reste est repris. Le garde ne change pas.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $rename$ begin
 if to_regprocedure('lumen_commands.first_profile_adopt(uuid,jsonb)') is null then
  alter function lumen_commands.first_profile_quest_runs(uuid,jsonb) rename to first_profile_adopt;
 end if;
end $rename$;
create or replace function lumen_commands.first_profile_quest_runs(p_owner uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p jsonb:=lumen_commands.first_profile_adopt(p_owner,p_payload);kept jsonb;
begin
 if jsonb_typeof(p->'canonicalQuestState') is distinct from 'object' then return p;end if;
 -- Exactly what protect_quest_runs would refuse, and nothing else.
 select coalesce(jsonb_object_agg(s.key,s.value),'{}') into kept
 from jsonb_each(p->'canonicalQuestState') s
 where exists(select 1 from lumen_commands.quest_run_authority a where a.user_id=p_owner and a.quest_id=s.key)
  or not (jsonb_typeof(s.value)='object' and (s.value ? 'runPerformance' or s.value ? 'resetRevision'
   or (s.value->'solved'='true' and exists(select 1 from lumen_commands.quest_rules q where q.quest_id=s.key and q.grid_revision>1))));
 if kept=p->'canonicalQuestState' then return p;end if;
 insert into lumen_commands.acquisition_recovery_sources(user_id,digest,source)
 values(p_owner,sha256(convert_to(p_payload::text,'UTF8')),p_payload) on conflict(user_id,digest) do nothing;
 return p||jsonb_build_object('canonicalQuestState',kept);
end $$;
revoke all on function lumen_commands.first_profile_quest_runs(uuid,jsonb),lumen_commands.first_profile_adopt(uuid,jsonb)
 from public,anon,authenticated,service_role;

do $migration$
declare d text;needle text;replacement text;
begin
 select replace(pg_get_functiondef('lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)'::regprocedure),E'\r','') into d;
 if position('acquisitions-current-grid' in d)>0 then return;end if;
 needle:='and not exists(select 1 from lumen_commands.quest_rules current_grid where current_grid.quest_id=r.quest_id and current_grid.grid_revision>1)';
 replacement:='and (r.grid_revision<=1 or r.legacy_index is not null or local_states->r.quest_id->''gridRevision''=to_jsonb(r.grid_revision)) -- acquisitions-current-grid';
 if position(needle in d)=0 then raise exception 'Acquisition grid boundary changed';end if;
 d:=replace(d,needle,replacement);
 needle:='for q in select r.quest_id,r.legacy_index,r.rules from';
 if position(needle in d)=0 then raise exception 'Acquisition selection changed';end if;
 d:=replace(d,needle,'for q in select r.quest_id,r.legacy_index,r.rules,r.grid_revision from');
 needle:='state_keys:=array_append(state_keys,q.quest_id);';
 if position(needle in d)=0 then raise exception 'Acquisition projection changed';end if;
 d:=replace(d,needle,'if q.grid_revision>1 and q.legacy_index is null then saved:=saved||jsonb_build_object(''gridRevision'',q.grid_revision);end if;
    '||needle);
 needle:='where state.value ? ''runPerformance'' order by state.key';
 if position(needle in d)=0 then raise exception 'Acquisition authority changed';end if;
 d:=replace(d,needle,'where state.value ? ''runPerformance'' or state.value ? ''gridRevision'' order by state.key');
 execute d;
end $migration$;
commit;
