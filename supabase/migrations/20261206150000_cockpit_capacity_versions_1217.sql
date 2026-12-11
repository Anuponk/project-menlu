-- #1217: administration only. Manual, timestamped operator readings for the
-- "Capacité & coûts" and "Versions & exploitation" cockpit views.
-- No collection pipeline, no provider call, no log query: readings are typed by
-- an operator from the provider consoles; the only automatic read is a bounded
-- aggregate of the existing #1192 native_days table (self-declared versions).
-- Additive and replayable. Requires 20261204200000_cockpit_central_1213.sql.
begin;
set local lock_timeout = '5s';

-- Capacity: GitHub Actions minutes, explicit unavailable source, cycle cost.
alter table lumen_cockpit.capacity drop constraint if exists capacity_metric_check;
alter table lumen_cockpit.capacity add constraint capacity_metric_check check (metric in
  ('database','egress','log_query','log_ingestion','edge','auth','storage','actions'));
alter table lumen_cockpit.capacity drop constraint if exists capacity_scope_check;
alter table lumen_cockpit.capacity add constraint capacity_scope_check
  check (scope in ('project','organization','account'));
alter table lumen_cockpit.capacity drop constraint if exists capacity_unit_check;
alter table lumen_cockpit.capacity add constraint capacity_unit_check
  check (unit in ('MB','GB','requests','accounts','minutes'));
alter table lumen_cockpit.capacity alter column consumed drop not null;
alter table lumen_cockpit.capacity alter column quota drop not null;
alter table lumen_cockpit.capacity add column if not exists unavailable boolean not null default false;
alter table lumen_cockpit.capacity add column if not exists cost numeric;
alter table lumen_cockpit.capacity add column if not exists currency text;
alter table lumen_cockpit.capacity add column if not exists note text;
alter table lumen_cockpit.capacity drop constraint if exists capacity_reading_1217_check;
alter table lumen_cockpit.capacity add constraint capacity_reading_1217_check check (
  (unavailable and consumed is null and quota is null and projected is null and cost is null)
  or (not unavailable and consumed is not null and quota is not null));
alter table lumen_cockpit.capacity drop constraint if exists capacity_cost_1217_check;
alter table lumen_cockpit.capacity add constraint capacity_cost_1217_check check (
  (cost is null) = (currency is null) and (cost is null or (cost >= 0 and currency in ('EUR','USD')
    and cycle_from is not null)));
alter table lumen_cockpit.capacity drop constraint if exists capacity_note_1217_check;
alter table lumen_cockpit.capacity add constraint capacity_note_1217_check
  check (note is null or char_length(note) between 1 and 160);

-- Bounded history: the twelve latest readings per quota, for the trend only.
create table if not exists lumen_cockpit.capacity_history (
  id bigint generated always as identity primary key,
  metric text not null,
  scope text not null,
  consumed numeric,
  quota numeric,
  projected numeric,
  unit text not null,
  unavailable boolean not null,
  cost numeric,
  currency text,
  read_at timestamptz not null,
  cycle_from date,
  cycle_until date
);
create index if not exists capacity_history_1217_metric_idx
  on lumen_cockpit.capacity_history (metric, read_at desc);
alter table lumen_cockpit.capacity_history enable row level security;
revoke all on lumen_cockpit.capacity_history from public, anon, authenticated, service_role;

create or replace function lumen_cockpit.capacity_read(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('previous',(
      select jsonb_build_object('consumed',h.consumed,'quota',h.quota,'unit',h.unit,
        'unavailable',h.unavailable,'read_at',h.read_at)
      from lumen_cockpit.capacity_history h
      where h.metric=c.metric and h.read_at<c.read_at
      order by h.read_at desc limit 1)) order by c.metric)
    from lumen_cockpit.capacity c),'[]'::jsonb);
end $$;

create or replace function lumen_cockpit.store_capacity_reading(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date,p_unavailable boolean,p_cost numeric,p_currency text,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  projection numeric;
  missing boolean := coalesce(p_unavailable,false);
  remark text := nullif(btrim(p_note),'');
  stamp timestamptz := clock_timestamp();
begin
  perform lumen_cockpit.require_admin(p_actor);
  if p_metric is null or p_metric not in ('database','egress','log_query','log_ingestion','edge','auth','storage','actions')
     or p_scope is null or (p_metric='actions') <> (p_scope='account')
     or p_unit is null or (p_metric='actions') <> (p_unit='minutes')
     or (p_cycle_from is null)<>(p_cycle_until is null)
     or (p_cycle_from is not null and (p_cycle_until-p_cycle_from not between 1 and 93
       or today not between p_cycle_from and p_cycle_until))
     or char_length(remark)>160
    then raise invalid_parameter_value using message='invalid capacity reading'; end if;
  if missing then
    if p_consumed is not null or p_quota is not null or p_recent_usage is not null or p_cost is not null
       or p_currency is not null then
      raise invalid_parameter_value using message='an unavailable source carries no value'; end if;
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
  insert into lumen_cockpit.capacity(metric,scope,consumed,quota,projected,unit,read_at,cycle_from,cycle_until,
    unavailable,cost,currency,note)
  values(p_metric,p_scope,p_consumed,p_quota,projection,p_unit,stamp,p_cycle_from,p_cycle_until,
    missing,p_cost,p_currency,remark)
  on conflict (metric) do update set scope=excluded.scope,consumed=excluded.consumed,quota=excluded.quota,
    projected=excluded.projected,unit=excluded.unit,read_at=excluded.read_at,cycle_from=excluded.cycle_from,
    cycle_until=excluded.cycle_until,unavailable=excluded.unavailable,cost=excluded.cost,
    currency=excluded.currency,note=excluded.note;
  insert into lumen_cockpit.capacity_history(metric,scope,consumed,quota,projected,unit,unavailable,cost,currency,
    read_at,cycle_from,cycle_until)
  values(p_metric,p_scope,p_consumed,p_quota,projection,p_unit,missing,p_cost,p_currency,stamp,p_cycle_from,p_cycle_until);
  delete from lumen_cockpit.capacity_history h where h.metric=p_metric and h.id not in (
    select k.id from lumen_cockpit.capacity_history k where k.metric=p_metric order by k.read_at desc, k.id desc limit 12);
  return lumen_cockpit.capacity_read(p_actor);
end $$;
create or replace function public.lumen_admin_cockpit_store_capacity_reading(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date,p_unavailable boolean default false,
  p_cost numeric default null,p_currency text default null,p_note text default null
) returns jsonb language sql security invoker set search_path='' as $$
  select lumen_cockpit.store_capacity_reading(p_actor,p_metric,p_scope,p_consumed,p_quota,p_recent_usage,
    p_unit,p_cycle_from,p_cycle_until,p_unavailable,p_cost,p_currency,p_note)
$$;
revoke all on function
  lumen_cockpit.store_capacity_reading(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text),
  public.lumen_admin_cockpit_store_capacity_reading(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text)
  from public, anon, authenticated, service_role;
grant execute on function
  lumen_cockpit.store_capacity_reading(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text),
  public.lumen_admin_cockpit_store_capacity_reading(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text)
  to authenticated;

-- The #1213 entry point keeps its signature for a frontend published before this
-- migration; it now records history and clears any earlier unavailable state.
create or replace function lumen_cockpit.store_capacity(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date
) returns jsonb language sql security definer set search_path='' as $$
  select lumen_cockpit.store_capacity_reading(p_actor,p_metric,p_scope,p_consumed,p_quota,p_recent_usage,
    p_unit,p_cycle_from,p_cycle_until,false,null,null,null)
$$;

-- Release proofs typed by the operator: the GitHub build validated on main and
-- each Google Play track. The public Web SHA is read by the view from build-info.json.
create table if not exists lumen_cockpit.release_proofs (
  kind text not null check (kind in ('github_build','play_track')),
  channel text not null,
  status text not null,
  version text check (version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,3}(\+[0-9]{1,9})?$'),
  version_code integer check (version_code between 1 and 2100000000),
  sha text check (sha ~ '^[0-9a-f]{40}$'),
  run_id bigint check (run_id > 0),
  note text check (note is null or char_length(note) between 1 and 160),
  read_at timestamptz not null,
  primary key (kind, channel),
  check (
    (kind='github_build' and channel='main' and version_code is null
      and ((status in ('success','failure') and sha is not null) or (status='unavailable' and sha is null and run_id is null)))
    or (kind='play_track' and channel in ('internal','closed','open','production') and sha is null and run_id is null
      and ((status in ('draft','in_review','available','halted') and version_code is not null)
        or (status='unavailable' and version_code is null and version is null))))
);
alter table lumen_cockpit.release_proofs enable row level security;
revoke all on lumen_cockpit.release_proofs from public, anon, authenticated, service_role;

create or replace function lumen_cockpit.releases_read(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  perform lumen_cockpit.require_admin(p_actor);
  return jsonb_build_object(
    'asOf',clock_timestamp(),
    'proofs',coalesce((select jsonb_agg(to_jsonb(r) order by r.kind,r.channel) from lumen_cockpit.release_proofs r),'[]'::jsonb),
    -- Android versions declared by the app (#1192), external accounts, seven days.
    -- Self-reported: never a Google Play distribution proof.
    'native',case when to_regclass('lumen_commands.native_days') is null then null else coalesce((
      select jsonb_agg(jsonb_build_object('version',v.native_version,'accounts',v.accounts,'lastDay',v.last_day)
        order by v.last_day desc,v.accounts desc)
      from (select n.native_version,count(distinct n.user_id) accounts,max(n.day) last_day
        from lumen_commands.native_days n
        where n.day between today-6 and today
          and not exists(select 1 from lumen.internal_capabilities c where c.user_id=n.user_id)
        group by n.native_version order by max(n.day) desc,count(distinct n.user_id) desc limit 20) v),'[]'::jsonb) end,
    'nativeFrom',today-6,
    'nativeUntil',today);
end $$;
create or replace function public.lumen_admin_cockpit_releases(p_actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.releases_read(p_actor)
$$;
revoke all on function lumen_cockpit.releases_read(uuid),public.lumen_admin_cockpit_releases(uuid)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.releases_read(uuid),public.lumen_admin_cockpit_releases(uuid) to authenticated;

create or replace function lumen_cockpit.store_release_proof(
  p_actor uuid,p_kind text,p_channel text,p_status text,p_version text,p_version_code integer,
  p_sha text,p_run_id bigint,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  remark text := nullif(btrim(p_note),'');
begin
  perform lumen_cockpit.require_admin(p_actor);
  begin
    insert into lumen_cockpit.release_proofs(kind,channel,status,version,version_code,sha,run_id,note,read_at)
    values(p_kind,p_channel,p_status,nullif(btrim(p_version),''),p_version_code,lower(nullif(btrim(p_sha),'')),
      p_run_id,remark,clock_timestamp())
    on conflict (kind,channel) do update set status=excluded.status,version=excluded.version,
      version_code=excluded.version_code,sha=excluded.sha,run_id=excluded.run_id,note=excluded.note,
      read_at=excluded.read_at;
  exception when check_violation or not_null_violation then
    raise invalid_parameter_value using message='invalid release proof';
  end;
  return lumen_cockpit.releases_read(p_actor);
end $$;
create or replace function public.lumen_admin_cockpit_store_release(
  p_actor uuid,p_kind text,p_channel text,p_status text,p_version text default null,
  p_version_code integer default null,p_sha text default null,p_run_id bigint default null,p_note text default null
) returns jsonb language sql security invoker set search_path='' as $$
  select lumen_cockpit.store_release_proof(p_actor,p_kind,p_channel,p_status,p_version,p_version_code,p_sha,p_run_id,p_note)
$$;
revoke all on function lumen_cockpit.store_release_proof(uuid,text,text,text,text,integer,text,bigint,text),
  public.lumen_admin_cockpit_store_release(uuid,text,text,text,text,integer,text,bigint,text)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.store_release_proof(uuid,text,text,text,text,integer,text,bigint,text),
  public.lumen_admin_cockpit_store_release(uuid,text,text,text,text,integer,text,bigint,text) to authenticated;

do $$begin
  if to_regprocedure('lumen_privacy.policy_before_cockpit_1217()') is null then
    alter function lumen_privacy.policy() rename to policy_before_cockpit_1217;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_cockpit_1217() p
  union all values
    ('lumen_cockpit','capacity_history',null,null,null,'retain-rule'),
    ('lumen_cockpit','release_proofs',null,null,null,'retain-rule');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_cockpit_1217()
  from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;
