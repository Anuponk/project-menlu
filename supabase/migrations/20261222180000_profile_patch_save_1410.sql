-- #1410 : sauvegardes plus légères et contrôle de fuseau horaire sans relire le catalogue.
--
-- 1. lumen_cas_profile_patch : le client envoie les seules entrées modifiées, l'empreinte
--    SHA-256 du profil attendu et celle du profil voulu. Le serveur reconstruit le profil
--    sous le verrou de la ligne et n'écrit que si les deux empreintes sont exactes.
--    L'écriture passe par public.lumen_cas_profile : mêmes validations, déclencheurs et
--    refus. Le moindre doute n'écrit rien ; le client reprend alors l'envoi habituel.
--    Même format de différences que lumen_commands.profile_delta (#1000 lot 2).
-- 2. pg_timezone_names relit tous les fichiers de fuseaux à chaque appel : 0,86 s mesurée
--    en production pour vérifier « Europe/Paris ». Ce nom est reconnu directement ; tout
--    autre nom garde la vérification complète.
-- Aucune donnée ne change. Rejouable.
create or replace function public.lumen_cas_profile_patch(p_expected_sha256 text,p_patch jsonb,p_next_sha256 text,p_expected_user_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current jsonb;next jsonb;step jsonb;keys text[];applied boolean;
begin
 if auth.uid() is null or p_expected_user_id is distinct from auth.uid()
 then raise exception using errcode='42501',message='profile account changed';end if;
 if p_expected_sha256 is null or p_expected_sha256 !~ '^[0-9a-f]{64}$' or p_next_sha256 is null or p_next_sha256 !~ '^[0-9a-f]{64}$'
 then raise exception using errcode='22023',message='invalid profile digest';end if;
 if p_patch is null or jsonb_typeof(p_patch)<>'array' or octet_length(p_patch::text)>1048576 or jsonb_array_length(p_patch) not between 1 and 64
 then raise exception using errcode='22023',message='invalid profile patch';end if;
 select s.payload into current from lumen.profile_snapshots s where s.user_id=auth.uid() for update;
 if not found or encode(sha256(convert_to(current::text,'UTF8')),'hex')<>p_expected_sha256
 then return jsonb_build_object('version',1,'matched',false,'rebuilt',false,'applied',false);end if;
 next:=current;
 for step in select value from jsonb_array_elements(p_patch) loop
  if jsonb_typeof(step) is distinct from 'object' or jsonb_typeof(step->'path') is distinct from 'array'
   or jsonb_array_length(step->'path') not between 1 and 2
   or exists(select 1 from jsonb_array_elements(step->'path') k where jsonb_typeof(k)<>'string')
  then raise exception using errcode='22023',message='invalid profile patch';end if;
  select array_agg(k order by n) into keys from jsonb_array_elements_text(step->'path') with ordinality x(k,n);
  if step->>'op'='remove' then next:=next#-keys;
  elsif step->>'op'='set' and step ? 'value' then next:=jsonb_set(next,keys,step->'value',true);
  else raise exception using errcode='22023',message='invalid profile patch';end if;
 end loop;
 if encode(sha256(convert_to(next::text,'UTF8')),'hex')<>p_next_sha256
 then return jsonb_build_object('version',1,'matched',true,'rebuilt',false,'applied',false);end if;
 applied:=public.lumen_cas_profile(current,next);
 return jsonb_build_object('version',1,'matched',true,'rebuilt',true,'applied',coalesce(applied,false));
end $$;
revoke all on function public.lumen_cas_profile_patch(text,jsonb,text,uuid) from public,anon;
grant execute on function public.lumen_cas_profile_patch(text,jsonb,text,uuid) to authenticated;

do $migration$
declare target record;definition text;
begin
 for target in select * from (values
  ('public.lumen_enqueue_health_digest(date,text)','not exists(select 1 from pg_timezone_names z where z.name=p_zone)','p_zone'),
  ('lumen_commands.daily_push_v1(uuid,text,uuid,integer,boolean,jsonb,text,text)','not exists(select 1 from pg_catalog.pg_timezone_names as tz where tz.name=p_timezone)','p_timezone'),
  ('lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)','not exists(select 1 from pg_catalog.pg_timezone_names as tz where tz.name=p_timezone)','p_timezone')
 ) x(signature,needle,argument) loop
  -- Le cockpit de santé (#949) n'est pas installé sur toutes les bases de test.
  if to_regprocedure(target.signature) is null then raise notice 'absent: %',target.signature;continue;end if;
  select pg_get_functiondef(target.signature::regprocedure) into definition;
  if position('case when '||target.argument||'=''Europe/Paris'' then false' in definition)>0 then continue;end if;
  if (length(definition)-length(replace(definition,target.needle,'')))/length(target.needle)<>1 then
   raise exception 'Unexpected time zone check in %',target.signature;
  end if;
  execute replace(definition,target.needle,'(case when '||target.argument||'=''Europe/Paris'' then false else '||target.needle||' end)');
 end loop;
end $migration$;
notify pgrst,'reload schema';
