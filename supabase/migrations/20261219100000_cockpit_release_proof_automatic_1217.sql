-- #1217: the GitHub build of main is read by the workflow `cockpit-readings.yml`, without
-- an operator and without a secret (same proven identity as the job-duration reading).
-- Additive and functions only: no table, no column, no player data.
-- An automatic proof is recognised by the reserved start of its remark; the operator's
-- entry refuses that start, so a typed proof can never present itself as automatic.

-- Read: every proof now says where it comes from.
create or replace function lumen_cockpit.releases_read(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  perform lumen_cockpit.require_admin(p_actor);
  return jsonb_build_object(
    'asOf',clock_timestamp(),
    'proofs',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('origin',
        case when r.note like 'Automatique · %' then 'automatic' else 'manual' end) order by r.kind,r.channel)
      from lumen_cockpit.release_proofs r),'[]'::jsonb),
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

-- Operator's entry: unchanged, except that its remark cannot claim the automatic origin.
create or replace function lumen_cockpit.store_release_proof(
  p_actor uuid,p_kind text,p_channel text,p_status text,p_version text,p_version_code integer,
  p_sha text,p_run_id bigint,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  remark text := nullif(btrim(p_note),'');
begin
  perform lumen_cockpit.require_admin(p_actor);
  if remark ilike 'Automatique%' then
    raise invalid_parameter_value using message='invalid release proof';
  end if;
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

-- The reading of the workflow: the checks GitHub ran on one commit of main (push event),
-- all finished. A run id grows with time: an automatic reading never replaces a more
-- recent automatic one, so two publications close together cannot go back in time.
create or replace function lumen_cockpit.store_main_build(
  p_sha text,p_run_id bigint,p_status text,p_checks integer,p_failed integer
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  written integer;
begin
  if p_sha is null or p_sha !~ '^[0-9a-f]{40}$' or p_run_id is null or p_run_id<=0
     or p_status is null or p_status not in ('success','failure')
     or p_checks is null or p_checks not between 1 and 50
     or p_failed is null or p_failed not between 0 and p_checks
     or (p_status='success')<>(p_failed=0) then
    raise exception using errcode='22023',message='cockpit_invalid_reading';
  end if;
  insert into lumen_cockpit.release_proofs as r(kind,channel,status,version,version_code,sha,run_id,note,read_at)
  values('github_build','main',p_status,null,null,p_sha,p_run_id,
    'Automatique · API GitHub · '||p_checks::text||case when p_checks=1 then ' contrôle' else ' contrôles' end
      ||' de main'||case when p_failed=0 then '' else ', '||p_failed::text||' en échec' end,
    clock_timestamp())
  on conflict (kind,channel) do update set status=excluded.status,version=excluded.version,
    version_code=excluded.version_code,sha=excluded.sha,run_id=excluded.run_id,note=excluded.note,
    read_at=excluded.read_at
  where not (r.note like 'Automatique · %' and r.run_id>excluded.run_id);
  get diagnostics written = row_count;
  return written=1;
end $$;
create or replace function public.lumen_cockpit_store_main_build_v1(
  p_sha text,p_run_id bigint,p_status text,p_checks integer,p_failed integer
) returns boolean language sql security definer set search_path='' as $$
  select lumen_cockpit.store_main_build(p_sha,p_run_id,p_status,p_checks,p_failed)
$$;

revoke all on function lumen_cockpit.store_main_build(text,bigint,text,integer,integer),
  public.lumen_cockpit_store_main_build_v1(text,bigint,text,integer,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.lumen_cockpit_store_main_build_v1(text,bigint,text,integer,integer) to service_role;
