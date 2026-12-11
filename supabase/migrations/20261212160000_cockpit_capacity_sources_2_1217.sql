-- #1217 (owner feedback, 11/12/2026: « only one measure is read automatically »).
-- Two more readings become automatic, each from an official source that is free,
-- needs no secret and whose scope is verified:
--   * Storage: total size of the objects of this project, the SQL figure Supabase
--     documents for that quota (https://supabase.com/docs/guides/platform/manage-your-usage/storage-size).
--     The Free ceiling of 1 GB is counted for the organization: the reading is the share
--     of this project and says so. A fresh manual reading of the whole organization,
--     more complete, is never replaced by it.
--   * GitHub Actions job duration of a closed UTC day, sent once a day by the workflow
--     `cockpit-readings.yml` through the function `lumen-cockpit-readings`, which
--     verifies the OIDC identity of the run. Informative: no ceiling, no threshold.
-- The five other Supabase quotas (egress, logs, Edge invocations, MAU) are counted for
-- the organization and exposed by no official API: they stay manual, as do the billed
-- minutes of the GitHub account (personal token needed) and the Play track.
-- Functions only (no table, no column), additive and replayable.
-- Requires 20261212130000_cockpit_capacity_sources_1217.sql.
-- Rollback: select cron.schedule('lumen-cockpit-capacity-database','7 */6 * * *',
--           'select lumen_cockpit.collect_database_capacity();');
begin;
set local lock_timeout = '5s';

create or replace function lumen_cockpit.collect_storage_capacity()
returns void language plpgsql security definer set search_path='' as $$
declare
  bytes numeric;
  held lumen_cockpit.capacity;
begin
  -- A fresh manual reading of the organization covers more than this project.
  select * into held from lumen_cockpit.capacity c where c.metric='storage';
  if found and held.origin='manual' and held.read_at>clock_timestamp()-interval '24 hours' then
    return;
  end if;
  begin
    if to_regclass('storage.objects') is null then
      raise exception 'no storage schema';
    end if;
    execute 'select coalesce(sum((o.metadata->>''size'')::numeric),0) from storage.objects o' into bytes;
  exception when others then
    bytes := null;
  end;
  if bytes is null or bytes<0 then
    perform lumen_cockpit.write_capacity('storage','project',null,null,null,'MB',null,null,true,null,null,
      'Lecture Storage en échec','automatic','Postgres · storage.objects');
  else
    perform lumen_cockpit.write_capacity('storage','project',round(bytes/1048576.0,2),1024,null,'MB',null,null,
      false,null,null,'Part de ce projet ; plafond Free de 1 GB compté pour l’organisation',
      'automatic','Postgres · storage.objects');
  end if;
end $$;

create or replace function lumen_cockpit.collect_automatic_capacity()
returns void language plpgsql security definer set search_path='' as $$
begin
  perform lumen_cockpit.collect_database_capacity();
  perform lumen_cockpit.collect_storage_capacity();
end $$;

create or replace function lumen_cockpit.refresh_capacity(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.collect_automatic_capacity();
  return lumen_cockpit.capacity_read(p_actor);
end $$;

-- The reading of the workflow. A closed UTC day, a week old at most (its window ends
-- at the next midnight: a cycle is stored with an exclusive end); the same day sent
-- twice writes the line again without growing the history beyond its twelve entries.
create or replace function lumen_cockpit.store_actions_jobs(
  p_day date,p_minutes numeric,p_runs integer,p_jobs integer
) returns void language plpgsql security definer set search_path='' as $$
declare
  today date := (clock_timestamp() at time zone 'UTC')::date;
begin
  if p_day is null or p_day>=today or p_day<today-7
     or p_minutes is null or p_minutes not between 0 and 1000000
     or p_runs is null or p_runs not between 0 and 100000
     or p_jobs is null or p_jobs not between 0 and 1000000 then
    raise exception using errcode='22023',message='cockpit_invalid_reading';
  end if;
  perform lumen_cockpit.write_capacity('actions_jobs','repository',round(p_minutes,2),null,null,'minutes',
    p_day,p_day+1,false,null,null,
    p_runs::text||' runs, '||p_jobs::text||' jobs · journée UTC du '||to_char(p_day,'DD/MM/YYYY'),
    'automatic','API GitHub · durée des jobs des runs');
end $$;
create or replace function public.lumen_cockpit_store_actions_jobs_v1(
  p_day date,p_minutes numeric,p_runs integer,p_jobs integer
) returns void language sql security definer set search_path='' as $$
  select lumen_cockpit.store_actions_jobs(p_day,p_minutes,p_runs,p_jobs)
$$;

revoke all on function lumen_cockpit.collect_storage_capacity(),lumen_cockpit.collect_automatic_capacity(),
  lumen_cockpit.store_actions_jobs(date,numeric,integer,integer),
  public.lumen_cockpit_store_actions_jobs_v1(date,numeric,integer,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.lumen_cockpit_store_actions_jobs_v1(date,numeric,integer,integer) to service_role;

do $do$
begin
  -- Same job, same rhythm (four reads a day): it now reads both automatic sources.
  if to_regclass('cron.job') is not null then
    perform cron.schedule('lumen-cockpit-capacity-database', '7 */6 * * *',
      'select lumen_cockpit.collect_automatic_capacity();');
  end if;
  perform lumen_cockpit.collect_automatic_capacity();
end $do$;

notify pgrst,'reload schema';
commit;
