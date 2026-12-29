-- #1550 · Un incident de restauration ancien et récupéré n'est plus une régression P1.
--
-- Avant : la hausse des échecs comptait des ÉVÉNEMENTS (six essais d'un seul compte = 50 %),
-- portait la version la plus récente de la période, et sa clé changeait avec elle : la même
-- histoire pouvait repartir à chaque publication.
-- Après :
--   · `restoration_trend` sépare événements, comptes, récupérations et blocages actifs ;
--   · l'avis passe par les épisodes de #947 (signature « restoration ») : il s'ouvre sur des
--     échecs FRAIS de plusieurs comptes, et se ferme sur des preuves, jamais sur le silence ;
--   · l'attribution à une version reste à #1459 / #1460 (signature « release ») ;
--   · un seul compte bloqué reste visible par la signature « hydration » (#947), inchangée.
-- Lecture seule sur les joueurs. `app_build` et `release_health` ne changent pas.
--
-- Ordre : publier le web d'abord, pour que le serveur de courriels connaisse la signature.
-- Retour arrière : rejouer les définitions de #1459 pour hydration_error_comparison et de
-- #948 puis #1459 pour lumen_observe_performance ; la signature peut rester, inutilisée.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

alter table lumen_ops.critical_incidents drop constraint if exists critical_incidents_signature_check;
alter table lumen_ops.critical_incidents add constraint critical_incidents_signature_check
 check (signature in ('availability','hydration','outbox','backlog','release','restoration'));
insert into lumen_ops.critical_incidents(signature,severity) values('restoration','P1') on conflict do nothing;

-- Une restauration réussie prouve quelque chose si elle vient de la même version ou d'une
-- plus récente : sur une version plus ancienne, c'est un autre appareil. Aucun relevé ne
-- porte d'appareil ni de session : à version égale, le doute demeure et il est documenté.
create or replace function lumen_ops.restore_proves(p_ready text,p_failed text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce((select f.build from lumen_ops.app_build(p_failed) f),0)<=coalesce((select r.build from lumen_ops.app_build(p_ready) r),0)
$$;
revoke all on function lumen_ops.restore_proves(text,text) from public,anon,authenticated,service_role;

-- Deux fenêtres bornées par les réglages existants, et la fenêtre fraîche. Agrégats seuls.
create or replace function lumen_ops.restoration_trend(p_now timestamptz default now())
returns jsonb language sql stable set search_path='' as $$
 with s as (select m.*,p_now-make_interval(days=>m.perf_recent_days) as recent_from,
   p_now-make_interval(hours=>m.hydration_active_hours) as fresh_from from lumen_ops.monitor_settings m where m.id),
 events as materialized (
  select h.id,h.user_id,h.recorded_at,h.event='hydration_failed' as failed,h.app_version,b.version,b.build,
   coalesce(h.reason,'unknown') in ('network','offline') as network,h.recorded_at>=s.recent_from as recent,h.recorded_at>=s.fresh_from as fresh
  from public.lumen_sync_health h join auth.users u on u.id=h.user_id cross join s
   cross join lateral lumen_ops.app_build(h.app_version) b
  where h.recorded_at>=p_now-interval '14 days' and h.recorded_at<=p_now
   and h.event in ('hydration_ready','hydration_failed') and lumen_ops.activity_player(u)
 ), judged as (
  -- Un échec réseau ne dit rien d'une version ni d'un compte.
  select e.*,e.failed and not e.network as counts,
   -- La règle de restore_proves, sur les numéros déjà lus.
   e.failed and not e.network and not exists(select 1 from events r where r.user_id=e.user_id and not r.failed
    and (r.recorded_at,r.id)>(e.recorded_at,e.id) and coalesce(r.build,0)>=coalesce(e.build,0)) as unresolved
  from events e
 ), periods as (
  select recent,count(*)::integer as events,count(*) filter(where failed)::integer as failures,
   count(*) filter(where failed and network)::integer as network,
   count(distinct user_id)::integer as accounts,count(distinct user_id) filter(where counts)::integer as affected,
   count(distinct user_id) filter(where unresolved)::integer as active,
   max(recorded_at) as latest,max(recorded_at) filter(where counts) as last_failure,
   (array_agg(version order by build desc,version desc))[1] as version,
   to_jsonb((array_agg(distinct version order by version) filter(where counts))[1:5]) as failing_versions
  from judged group by recent
 ), fresh as (
  select count(distinct user_id)::integer as accounts,count(distinct user_id) filter(where counts)::integer as affected from judged where fresh
 )
 select jsonb_build_object('v',1,'read_at',p_now,'recent_from',s.recent_from,'reference_from',p_now-interval '14 days','fresh_from',s.fresh_from,
  'min_accounts',s.perf_min_accounts,
  'recent',(select to_jsonb(p)-'recent'||jsonb_build_object('recovered',p.affected-p.active) from periods p where p.recent),
  'reference',(select to_jsonb(p)-'recent'-'active' from periods p where not p.recent),
  'fresh',(select to_jsonb(f) from fresh f),
  -- Sur les 14 jours : encore sans preuve, y compris hors de la fenêtre récente.
  'unresolved',(select count(distinct user_id)::integer from judged where unresolved))
 from s
$$;
revoke all on function lumen_ops.restoration_trend(timestamptz) from public,anon,authenticated,service_role;

-- Combien de comptes pour l'avis. Null : rien ne peut être dit, l'épisode reste en l'état.
create or replace function lumen_ops.restoration_affected(h jsonb)
returns integer language sql stable set search_path='' as $$
 select case
  -- Personne vu récemment : le silence n'ouvre ni ne ferme rien.
  when x.accounts=0 then null
  when x.affected>=3 and x.accounts>=s.perf_min_accounts and x.reference>=s.perf_min_accounts
   and x.affected::numeric/x.accounts-x.reference_affected::numeric/x.reference>=0.10
   and x.affected::numeric/x.accounts>=s.perf_ratio*x.reference_affected/x.reference then x.affected
  -- Des échecs frais, mais trop peu pour une tendance : l'incident « hydration » les suit.
  when x.affected>0 or x.active>0 then null
  else 0 end
 from lumen_ops.monitor_settings s,lateral (select (h#>>'{fresh,accounts}')::integer as accounts,(h#>>'{fresh,affected}')::integer as affected,
  coalesce((h#>>'{recent,active}')::integer,0) as active,
  coalesce((h#>>'{reference,accounts}')::integer,0) as reference,coalesce((h#>>'{reference,affected}')::integer,0) as reference_affected) x
 where s.id
$$;
revoke all on function lumen_ops.restoration_affected(jsonb) from public,anon,authenticated,service_role;

create or replace function lumen_ops.observe_restoration(p_now timestamptz default now())
returns void language plpgsql set search_path='' as $$
declare h jsonb:=lumen_ops.restoration_trend(p_now);
begin
 -- Une observation ouvre, comme l'avis de #948 ; deux ferment.
 perform lumen_ops.observe_incident('restoration',(extract(epoch from p_now)*1000)::bigint,lumen_ops.restoration_affected(h),1,2,
  (h->>'unresolved')::integer);
 update lumen_commands.activity_mail m set payload=m.payload||jsonb_build_object('trend',h)
  from lumen_ops.critical_incidents i
  where i.signature='restoration' and m.kind in ('incident_open','incident_resolved')
   and m.source_id='restoration:'||i.episode and not m.payload ? 'trend';
end $$;
revoke all on function lumen_ops.observe_restoration(timestamptz) from public,anon,authenticated,service_role;

-- Bilan quotidien : la même question qu'avant (le taux par événement a-t-il monté ?), avec
-- la réponse complète. `regression` ne vaut vrai que si un épisode est en cours.
create or replace function lumen_ops.hydration_error_comparison()
returns jsonb language sql stable set search_path='' as $$
 with t as (select lumen_ops.restoration_trend(now()) as h), r as (
  select t.h,(h#>>'{recent,accounts}')::integer as samples,(h#>>'{reference,accounts}')::integer as reference_samples,
   round(10000.0*(h#>>'{recent,failures}')::integer/(h#>>'{recent,events}')::integer)::integer as rate,
   round(10000.0*(h#>>'{reference,failures}')::integer/(h#>>'{reference,events}')::integer)::integer as reference_rate
  from t where h->'recent' is not null and jsonb_typeof(h->'recent')='object' and jsonb_typeof(h->'reference')='object'
 )
 select jsonb_build_object('version',r.h#>>'{recent,version}','reference',r.h#>>'{reference,version}','samples',r.samples,
  'reference_samples',r.reference_samples,'metric','hydration_error_rate','rate',r.rate,'reference_rate',r.reference_rate,
  'regression',exists(select 1 from lumen_ops.critical_incidents i where i.signature='restoration' and i.opened_at is not null and i.resolved_at is null),
  'confidence',lumen_ops.performance_confidence(r.samples,r.reference_samples),'trend',r.h)
 from r cross join lumen_ops.monitor_settings s
 where s.id and r.samples>=s.perf_min_accounts and r.reference_samples>=s.perf_min_accounts
  and r.rate-r.reference_rate>=500 and r.rate>=r.reference_rate*s.perf_ratio
$$;
revoke all on function lumen_ops.hydration_error_comparison() from public,anon,authenticated,service_role;

-- L'heure : l'ancien avis attribué à une version laisse la place à l'épisode. Le reste du
-- corps en place (performances, purge, « release ») n'est pas réécrit.
do $patch$
declare d text; a integer; b integer;
begin
 d:=replace(pg_get_functiondef('public.lumen_observe_performance()'::regprocedure),chr(13),'');
 if position('observe_restoration' in d)>0 then return; end if;
 a:=position(' rate:=lumen_ops.hydration_error_comparison();' in d);
 b:=position(' begin perform lumen_ops.observe_release();' in d);
 if a=0 or b<=a or position('hydration_error_rate' in substr(d,a,b-a))=0 then raise exception 'lumen_observe_performance has changed: review #1550'; end if;
 execute left(d,a-1)||' begin perform lumen_ops.observe_restoration(); exception when others then raise warning ''restoration: %'',sqlstate; end;'||chr(10)||substr(d,b);
end $patch$;

-- Une réussite sur une version plus ancienne ne ferme plus un blocage : une condition de
-- plus dans les deux lectures de #947 et #1516, sans autre changement.
do $patch$
declare f regprocedure; d text; needle constant text:='(ready.recorded_at,ready.id)>(h.recorded_at,h.id)';
begin
 foreach f in array array['public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer)'::regprocedure,'lumen_ops.silent_accounts()'::regprocedure] loop
  d:=pg_get_functiondef(f);
  if position('restore_proves' in d)>0 then continue; end if;
  if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception '% has changed: review #1550',f; end if;
  execute replace(d,needle,needle||' and lumen_ops.restore_proves(ready.app_version,h.app_version)');
 end loop;
end $patch$;

-- L'historique reste consultable par l'administrateur, avec sa récupération.
create or replace function public.lumen_admin_restoration_trend()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform lumen_ops.require_incident_admin();
 return lumen_ops.restoration_trend(now());
end $$;
revoke all on function public.lumen_admin_restoration_trend() from public,anon;
grant execute on function public.lumen_admin_restoration_trend() to authenticated;

notify pgrst,'reload schema';
commit;
