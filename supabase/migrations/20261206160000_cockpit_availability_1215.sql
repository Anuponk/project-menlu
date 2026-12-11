-- #1215 · Cockpit Central, disponibilité 24 h : lecture seule de lumen_cockpit.probe_history,
-- déjà alimentée par les sondes existantes (#947, migration 20261204200000). Aucune table,
-- aucun workflow ni appel de collecte ajouté.
-- Le ratio porte sur les créneaux de cinq minutes o2switch des 24 h glissantes qui précèdent
-- le créneau en cours (288 attendus). L'appoint GitHub est compté à part et n'entre jamais
-- dans le ratio. La dernière observation de la sonde et les incidents restent lus dans
-- lumen_ops.critical_incidents, indépendamment du ratio.
-- Seule l'entrée publique de la synthèse est remplacée : elle superpose ce bloc à la clé
-- « availability » de lumen_cockpit.overview, dont le corps n'est pas modifié.
begin;

create or replace function lumen_cockpit.availability_at(p_at timestamptz)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select date_bin(interval '5 minutes', p_at, '2000-01-01 00:00:00+00'::timestamptz) as slot
  ), win as (
    select p.source, p.bucket, p.ok, p.sampled_at
    from lumen_cockpit.probe_history p, bounds b
    where p.bucket >= b.slot - interval '24 hours' and p.bucket < b.slot
  ), gaps as (
    select g.ok from win g
    where g.source = 'github'
      and not exists (select 1 from win o where o.source = 'o2switch' and o.bucket = g.bucket)
  ), latest as (
    select p.source, p.sampled_at, p.ok
    from lumen_cockpit.probe_history p, bounds b
    where p.bucket >= b.slot - interval '7 days' and p.sampled_at <= p_at
    order by p.sampled_at desc, p.source limit 1
  )
  select jsonb_build_object(
    'windowStart', b.slot - interval '24 hours',
    'windowEnd', b.slot,
    'expected', 288,
    'samples', (select count(*) from win where source = 'o2switch'),
    'successful', (select count(*) from win where source = 'o2switch' and ok),
    'lastWorkerAt', (select max(p.sampled_at) from lumen_cockpit.probe_history p
      where p.source = 'o2switch' and p.bucket >= b.slot - interval '7 days' and p.sampled_at <= p_at),
    'last', (select jsonb_build_object('sampledAt', i.sampled_at, 'ok', i.affected = 0)
      from lumen_ops.critical_incidents i
      where i.signature = 'availability' and i.sampled_at is not null),
    'lastRecorded', (select jsonb_build_object('source', l.source, 'sampledAt', l.sampled_at, 'ok', l.ok)
      from latest l),
    'appoint', jsonb_build_object(
      'source', 'github',
      'samples', (select count(*) from win where source = 'github'),
      'successful', (select count(*) from win where source = 'github' and ok),
      'gapSamples', (select count(*) from gaps),
      'gapFailures', (select count(*) from gaps where not ok),
      'lastSampledAt', (select max(p.sampled_at) from lumen_cockpit.probe_history p
        where p.source = 'github' and p.bucket >= b.slot - interval '7 days' and p.sampled_at <= p_at))
  )
  from bounds b
$$;

create or replace function lumen_cockpit.availability(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return lumen_cockpit.availability_at(now());
end $$;

create or replace function public.lumen_admin_cockpit_overview(p_actor uuid, p_from date, p_until date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select lumen_cockpit.overview(p_actor, p_from, p_until)
    || jsonb_build_object('availability', lumen_cockpit.availability(p_actor))
$$;

revoke all on function lumen_cockpit.availability_at(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function lumen_cockpit.availability(uuid),
  public.lumen_admin_cockpit_overview(uuid, date, date)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.availability(uuid),
  public.lumen_admin_cockpit_overview(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';
commit;
