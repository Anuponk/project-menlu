-- #1217 (owner arbitration, 11/12/2026): sourced capacity readings.
-- * Every reading carries its origin (manual or automatic) and its source.
-- * The Postgres database size is read automatically from the official figure
--   Supabase documents for the 500 MB Free ceiling (sum of pg_database_size),
--   every six hours and on demand from the cockpit. No provider API, no
--   secret, no outbound call: the measure is local to this database.
-- * GitHub Actions: billed minutes (account quota) and job duration
--   (repository, informative, no ceiling) are two distinct lines.
-- * The trend only compares readings of the same scope, unit and cycle.
-- Manual entry stays available for every quota. Additive and replayable.
-- Requires 20261206150000_cockpit_capacity_versions_1217.sql.
-- Rollback: select cron.unschedule('lumen-cockpit-capacity-database');
begin;
set local lock_timeout = '5s';

alter table lumen_cockpit.capacity add column if not exists origin text not null default 'manual';
alter table lumen_cockpit.capacity add column if not exists source text;
alter table lumen_cockpit.capacity_history add column if not exists origin text not null default 'manual';
alter table lumen_cockpit.capacity_history add column if not exists source text;
alter table lumen_cockpit.capacity drop constraint if exists capacity_origin_1217_check;
alter table lumen_cockpit.capacity add constraint capacity_origin_1217_check
  check (origin in ('manual','automatic') and (source is null or char_length(source) between 1 and 120));

alter table lumen_cockpit.capacity drop constraint if exists capacity_metric_check;
alter table lumen_cockpit.capacity add constraint capacity_metric_check check (metric in
  ('database','egress','log_query','log_ingestion','edge','auth','storage','actions','actions_jobs'));
alter table lumen_cockpit.capacity drop constraint if exists capacity_scope_check;
alter table lumen_cockpit.capacity add constraint capacity_scope_check
  check (scope in ('project','organization','account','repository'));
-- A job duration is informative: it has a window but no ceiling, hence no ratio.
alter table lumen_cockpit.capacity drop constraint if exists capacity_reading_1217_check;
alter table lumen_cockpit.capacity add constraint capacity_reading_1217_check check (
  (unavailable and consumed is null and quota is null and projected is null and cost is null)
  or (not unavailable and consumed is not null and metric <> 'actions_jobs' and quota is not null)
  or (not unavailable and consumed is not null and metric = 'actions_jobs' and quota is null
    and projected is null and cost is null and cycle_from is not null));

-- Single writer shared by the operator form and the automatic source.
create or replace function lumen_cockpit.write_capacity(
  p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_projected numeric,p_unit text,
  p_cycle_from date,p_cycle_until date,p_unavailable boolean,p_cost numeric,p_currency text,p_note text,
  p_origin text,p_source text
) returns void language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz := clock_timestamp();
begin
  insert into lumen_cockpit.capacity(metric,scope,consumed,quota,projected,unit,read_at,cycle_from,cycle_until,
    unavailable,cost,currency,note,origin,source)
  values(p_metric,p_scope,p_consumed,p_quota,p_projected,p_unit,stamp,p_cycle_from,p_cycle_until,
    p_unavailable,p_cost,p_currency,p_note,p_origin,p_source)
  on conflict (metric) do update set scope=excluded.scope,consumed=excluded.consumed,quota=excluded.quota,
    projected=excluded.projected,unit=excluded.unit,read_at=excluded.read_at,cycle_from=excluded.cycle_from,
    cycle_until=excluded.cycle_until,unavailable=excluded.unavailable,cost=excluded.cost,
    currency=excluded.currency,note=excluded.note,origin=excluded.origin,source=excluded.source;
  insert into lumen_cockpit.capacity_history(metric,scope,consumed,quota,projected,unit,unavailable,cost,currency,
    read_at,cycle_from,cycle_until,origin,source)
  values(p_metric,p_scope,p_consumed,p_quota,p_projected,p_unit,p_unavailable,p_cost,p_currency,stamp,
    p_cycle_from,p_cycle_until,p_origin,p_source);
  delete from lumen_cockpit.capacity_history h where h.metric=p_metric and h.id not in (
    select k.id from lumen_cockpit.capacity_history k where k.metric=p_metric order by k.read_at desc, k.id desc limit 12);
end $$;
revoke all on function lumen_cockpit.write_capacity(text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,
  text,text,text,text) from public, anon, authenticated, service_role;

-- The previous reading carries its scope and cycle: the view only draws a trend
-- between two readings that measure the same thing over the same cycle.
create or replace function lumen_cockpit.capacity_read(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('previous',(
      select jsonb_build_object('consumed',h.consumed,'quota',h.quota,'unit',h.unit,'scope',h.scope,
        'cycle_from',h.cycle_from,'cycle_until',h.cycle_until,'unavailable',h.unavailable,'read_at',h.read_at)
      from lumen_cockpit.capacity_history h
      where h.metric=c.metric and h.read_at<c.read_at
      order by h.read_at desc limit 1)) order by c.metric)
    from lumen_cockpit.capacity c),'[]'::jsonb);
end $$;

create or replace function lumen_cockpit.store_capacity_reading_v2(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date,p_unavailable boolean,p_cost numeric,p_currency text,
  p_note text,p_source text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  projection numeric;
  missing boolean := coalesce(p_unavailable,false);
  remark text := nullif(btrim(p_note),'');
  origin_source text := nullif(btrim(p_source),'');
  github boolean := p_metric in ('actions','actions_jobs');
  informative boolean := p_metric is not distinct from 'actions_jobs';
begin
  perform lumen_cockpit.require_admin(p_actor);
  if p_metric is null or p_metric not in
       ('database','egress','log_query','log_ingestion','edge','auth','storage','actions','actions_jobs')
     or p_scope is null or (p_metric='actions') <> (p_scope='account')
     or (p_metric='actions_jobs') <> (p_scope='repository')
     or p_unit is null or github <> (p_unit='minutes')
     or (p_cycle_from is null)<>(p_cycle_until is null)
     or (p_cycle_from is not null and (p_cycle_until-p_cycle_from not between 1 and 93
       or today not between p_cycle_from and p_cycle_until))
     or char_length(remark)>160 or char_length(origin_source)>120
    then raise invalid_parameter_value using message='invalid capacity reading'; end if;
  if missing then
    if p_consumed is not null or p_quota is not null or p_recent_usage is not null or p_cost is not null
       or p_currency is not null then
      raise invalid_parameter_value using message='an unavailable source carries no value'; end if;
  elsif informative then
    if p_consumed is null or p_consumed not between 0 and 1e15 or p_quota is not null
       or p_recent_usage is not null or p_cost is not null or p_currency is not null
       or p_cycle_from is null then
      raise invalid_parameter_value using message='a job duration has a window and no ceiling'; end if;
  else
    if p_consumed is null or p_consumed not between 0 and 1e15 or p_quota is null
       or p_quota<=0 or p_quota>1e15 then
      raise invalid_parameter_value using message='invalid capacity reading'; end if;
    if (p_cost is null)<>(p_currency is null) or (p_cost is not null and (p_cost not between 0 and 1e9
       or p_currency not in ('EUR','USD') or p_cycle_from is null)) then
      raise invalid_parameter_value using message='a cost needs its currency and its cycle'; end if;
  end if;
  if p_recent_usage is not null then
    if p_metric in ('database','storage','auth') or p_recent_usage not between 0 and p_consumed
       or p_cycle_from is null or today-p_cycle_from<7 then
      raise invalid_parameter_value using message='projection requires seven complete days of flow usage'; end if;
    projection := p_consumed+p_recent_usage*(p_cycle_until-today)/7;
  end if;
  perform lumen_cockpit.write_capacity(p_metric,p_scope,p_consumed,p_quota,projection,p_unit,p_cycle_from,
    p_cycle_until,missing,p_cost,p_currency,remark,'manual',origin_source);
  return lumen_cockpit.capacity_read(p_actor);
end $$;
create or replace function public.lumen_admin_cockpit_store_capacity_v2(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date,p_unavailable boolean default false,
  p_cost numeric default null,p_currency text default null,p_note text default null,p_source text default null
) returns jsonb language sql security invoker set search_path='' as $$
  select lumen_cockpit.store_capacity_reading_v2(p_actor,p_metric,p_scope,p_consumed,p_quota,p_recent_usage,
    p_unit,p_cycle_from,p_cycle_until,p_unavailable,p_cost,p_currency,p_note,p_source)
$$;
revoke all on function
  lumen_cockpit.store_capacity_reading_v2(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text),
  public.lumen_admin_cockpit_store_capacity_v2(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text)
  from public, anon, authenticated, service_role;
grant execute on function
  lumen_cockpit.store_capacity_reading_v2(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text),
  public.lumen_admin_cockpit_store_capacity_v2(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text)
  to authenticated;

-- The entry point of the Web revision published before this migration keeps
-- its signature and its grants; such a reading is manual, without a named source.
create or replace function lumen_cockpit.store_capacity_reading(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date,p_unavailable boolean,p_cost numeric,p_currency text,p_note text
) returns jsonb language sql security definer set search_path='' as $$
  select lumen_cockpit.store_capacity_reading_v2(p_actor,p_metric,p_scope,p_consumed,p_quota,p_recent_usage,
    p_unit,p_cycle_from,p_cycle_until,p_unavailable,p_cost,p_currency,p_note,null)
$$;

-- Automatic source: the database size Supabase holds against the Free ceiling
-- of 500 MB per project (https://supabase.com/docs/guides/platform/database-size).
-- The project is shared by Lumen and SoldeZen; the figure covers both.
-- A failed read is stored as an unavailable source, never as zero.
create or replace function lumen_cockpit.collect_database_capacity()
returns void language plpgsql security definer set search_path='' as $$
declare
  bytes numeric;
begin
  begin
    select sum(pg_catalog.pg_database_size(d.oid)) into bytes from pg_catalog.pg_database d;
  exception when others then
    bytes := null;
  end;
  if bytes is null then
    perform lumen_cockpit.write_capacity('database','project',null,null,null,'MB',null,null,true,null,null,
      'Lecture Postgres en échec','automatic','Postgres · pg_database_size');
  else
    perform lumen_cockpit.write_capacity('database','project',round(bytes/1048576.0,2),500,null,'MB',null,null,
      false,null,null,'Plafond Free de 500 MB par projet','automatic','Postgres · pg_database_size');
  end if;
end $$;
revoke all on function lumen_cockpit.collect_database_capacity() from public, anon, authenticated, service_role;

create or replace function lumen_cockpit.refresh_capacity(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.collect_database_capacity();
  return lumen_cockpit.capacity_read(p_actor);
end $$;
create or replace function public.lumen_admin_cockpit_refresh_capacity(p_actor uuid)
returns jsonb language sql security invoker set search_path='' as $$
  select lumen_cockpit.refresh_capacity(p_actor)
$$;
revoke all on function lumen_cockpit.refresh_capacity(uuid),public.lumen_admin_cockpit_refresh_capacity(uuid)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.refresh_capacity(uuid),public.lumen_admin_cockpit_refresh_capacity(uuid)
  to authenticated;

do $do$
begin
  -- cron.schedule upserts by name: re-running the migration keeps one job.
  -- Four reads a day keep the reading inside the 24 h freshness window.
  if to_regclass('cron.job') is not null then
    perform cron.schedule('lumen-cockpit-capacity-database', '7 */6 * * *',
      'select lumen_cockpit.collect_database_capacity();');
  end if;
  perform lumen_cockpit.collect_database_capacity();
end $do$;

notify pgrst,'reload schema';
commit;
