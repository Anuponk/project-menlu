-- Un invité qui a réussi une quête sans index historique (dès la 7e quête de la
-- campagne) ne pouvait plus créer son compte : sa copie porte `runPerformance`, le
-- garde `protect_quest_runs` exige une ligne `quest_run_authority`, et rien ne la créait
-- pour un premier profil. Chaque connexion échouait avec « quest run authority missing ».
--
-- Correction : à la création du PREMIER profil seulement, le serveur reprend les quêtes
-- réussies en invité avec la politique déjà appliquée aux comptes existants
-- (lumen_commands.reconcile_acquisitions, #391) : champs interprétés uniquement, étoiles
-- bornées par les règles, aucun reçu, aucune récompense, aucun classement. Il enregistre
-- leur autorité, puis écrit le profil. Le garde n'est pas modifié.
--
-- Restent refusés, comme avant : quête inconnue du catalogue, quête réinitialisée, grille
-- d'une autre révision. Un profil existant n'est jamais modifié. Rejouable sans effet.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

-- The four known badge flags as the guest saved them, earned or not; anything else is
-- dropped.
create or replace function lumen_commands.first_profile_badges(p_badges jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(b.key,b.value),'{}'::jsonb)
 from jsonb_each(case when jsonb_typeof(p_badges)='object' then p_badges else '{}'::jsonb end) b
 where b.key in ('autonomy','speed','noError','mastery') and b.value in ('true'::jsonb,'false'::jsonb,'1'::jsonb,'0'::jsonb)
$$;
revoke all on function lumen_commands.first_profile_badges(jsonb) from public,anon,authenticated,service_role;

-- One performance record as the guest saved it, reduced to the interpreted fields. The
-- client compares the saved copy strictly, so nothing it did not write is added and its
-- explicit « no qualified run yet » (null) is kept.
create or replace function lumen_commands.first_profile_performance(p_record jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select (clean-'badges')||case when p_record ? 'badges'
   then jsonb_build_object('badges',lumen_commands.first_profile_badges(p_record->'badges')) else '{}'::jsonb end
  ||case when p_record->'lastQualifiedAt'='null'::jsonb then '{"lastQualifiedAt":null}'::jsonb else '{}'::jsonb end
  ||case when p_record->'lastQualifiedDay'='null'::jsonb then '{"lastQualifiedDay":null}'::jsonb else '{}'::jsonb end
 from (select lumen_commands.recover_performance(p_record,'{}') as clean) c
$$;
revoke all on function lumen_commands.first_profile_performance(jsonb) from public,anon,authenticated,service_role;

create or replace function lumen_commands.first_profile_quest_runs(p_owner uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare states jsonb:=p_payload->'canonicalQuestState';adopted jsonb;
begin
 if jsonb_typeof(states) is distinct from 'object' or states='{}'::jsonb then return p_payload;end if;
 select jsonb_object_agg(e.key,
   jsonb_build_object('solved',true,'badges',lumen_commands.first_profile_badges(e.value->'badges'))
   ||case when q.grid_revision>1 then jsonb_build_object('gridRevision',q.grid_revision) else '{}'::jsonb end
   ||case when jsonb_typeof(e.value->'stars')='number' and (e.value->>'stars')::numeric>=0
      and (e.value->>'stars')::numeric<=(q.rules->>'stars')::numeric
      and trunc((e.value->>'stars')::numeric)=(e.value->>'stars')::numeric
     then jsonb_build_object('stars',e.value->'stars') else '{}'::jsonb end
   ||case when jsonb_typeof(e.value->'performance')='object'
     then jsonb_build_object('performance',lumen_commands.first_profile_performance(e.value->'performance')) else '{}'::jsonb end
   ||case when jsonb_typeof(e.value->'runPerformance')='object'
     then jsonb_build_object('runPerformance',lumen_commands.first_profile_performance(e.value->'runPerformance'))
     else '{}'::jsonb end)
 into adopted
 from jsonb_each(states) e join lumen_commands.quest_rules q on q.quest_id=e.key
 where jsonb_typeof(e.value)='object' and e.value->'solved' in ('true'::jsonb,'1'::jsonb)
  and not e.value ?| array['resetRevision','resetAt','rewardedBeforeReset']
  and (q.grid_revision<=1 or e.value->'gridRevision'=to_jsonb(q.grid_revision));
 if adopted is null then return p_payload;end if;
 insert into lumen_commands.quest_run_authority(user_id,quest_id,projection)
 select p_owner,a.key,a.value from jsonb_each(adopted) a
 where a.value ? 'runPerformance' or a.value ? 'gridRevision' order by a.key
 on conflict(user_id,quest_id) do nothing;
 return p_payload||jsonb_build_object('canonicalQuestState',states||adopted);
end $$;
revoke all on function lumen_commands.first_profile_quest_runs(uuid,jsonb) from public,anon,authenticated,service_role;

create or replace function public.lumen_initialize_profile(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_payload jsonb;uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'authentication required';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object'
   or jsonb_typeof(p_payload->'solved')<>'object'
   or jsonb_typeof(p_payload->'badges')<>'object'
   or octet_length(p_payload::text)>8388608
 then raise exception 'invalid Lumen profile';end if;
 -- Two tabs of a new account: one creates the profile, the other reads it.
 perform pg_advisory_xact_lock(hashtextextended('lumen-first-profile:'||uid::text,0));
 select payload into v_payload from lumen.profile_snapshots where user_id=uid;
 if v_payload is not null then return v_payload;end if;
 insert into lumen.profile_snapshots(user_id,payload)
 values(uid,lumen_commands.first_profile_quest_runs(uid,p_payload))
 on conflict(user_id) do nothing;
 select payload into v_payload from lumen.profile_snapshots where user_id=uid;
 return v_payload;
end $$;

create or replace function public.lumen_initialize_profile_from_handoff(p_expected_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  h lumen_commands.guest_signup_handoffs;
  v_payload jsonb;
begin
  if u is null or p_expected_user_id is distinct from u then
    raise exception using errcode = '42501', message = 'profile account changed';
  end if;
  if coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'false' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('lumen-first-profile:'||u::text,0));
  select * into h from lumen_commands.guest_signup_handoffs where owner = u for update;
  if not found then return null; end if;
  if exists(select 1 from lumen.profile_snapshots where user_id = u) then
    delete from lumen_commands.guest_signup_handoffs where owner = u;
    return null;
  end if;
  if not lumen_commands.guest_seed_valid(h.seed) then
    delete from lumen_commands.guest_signup_handoffs where owner = u;
    return null;
  end if;
  insert into lumen.profile_snapshots(user_id, payload)
  values(u, lumen_commands.first_profile_quest_runs(u, h.seed))
  on conflict (user_id) do nothing;
  delete from lumen_commands.guest_signup_handoffs where owner = u;
  select payload into v_payload from lumen.profile_snapshots where user_id = u;
  return v_payload;
end $$;
commit;
