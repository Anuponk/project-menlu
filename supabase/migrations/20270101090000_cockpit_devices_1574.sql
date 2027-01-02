-- #1574: coarse device evidence on the existing health observation. No new identity,
-- request, table or disclosure of user agent. Historic ambiguous platforms are not proof.
begin;
set local lock_timeout = '5s';
alter table lumen_commands.outbox_health
 add column if not exists observed_device text check (observed_device in ('computer','mobile','unknown')),
 add column if not exists device_observed_at timestamptz,
 add column if not exists computer_seen_at timestamptz,
 add column if not exists mobile_seen_at timestamptz;

create or replace function lumen_commands.record_outbox_health_device(p_expected_user_id uuid,p_client_id uuid,p_session_id uuid,
 p_started_at timestamptz,p_sequence integer,p_platform text,p_state text,p_pending integer,
 p_failures integer,p_oldest_at timestamptz,p_version text,p_device_kind text,
 p_storage_kb integer default null,p_storage_ratio integer default null,p_storage_error text default null,
 p_storage_detail jsonb default null,p_native_version text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_new boolean;
begin
 if p_device_kind is null or p_device_kind not in ('computer','mobile','unknown','off') then
  raise exception using errcode='22023',message='invalid device category'; end if;
 -- Lock the current observation, including the case of two reports in one transaction.
 select (p_started_at,p_sequence)>(h.session_started,h.sequence) into v_new
 from lumen_commands.outbox_health h where h.user_id=auth.uid() and h.client_id=p_client_id for update;
 if p_storage_detail is not null then
  perform lumen_commands.record_outbox_health(p_expected_user_id,p_client_id,p_session_id,p_started_at,p_sequence,
   p_platform,p_state,p_pending,p_failures,p_oldest_at,p_version,p_storage_kb,p_storage_ratio,p_storage_error,p_storage_detail,p_native_version);
 else
  perform lumen_commands.record_outbox_health(p_expected_user_id,p_client_id,p_session_id,p_started_at,p_sequence,
   p_platform,p_state,p_pending,p_failures,p_oldest_at,p_version,p_storage_kb,p_storage_ratio,p_storage_error,p_native_version);
 end if;
 -- Only a report accepted by the original ordering guard can refresh device evidence.
 update lumen_commands.outbox_health set
  observed_device=case when p_device_kind='off' then null else p_device_kind end,
  device_observed_at=case when p_device_kind='off' then null else now() end,
  computer_seen_at=case when p_device_kind='off' then null when p_device_kind='computer' then now() else computer_seen_at end,
  mobile_seen_at=case when p_device_kind='off' then null when p_device_kind='mobile' then now() else mobile_seen_at end
 where coalesce(v_new,true) and user_id=auth.uid() and client_id=p_client_id and session_id=p_session_id and session_started=p_started_at
  and sequence=p_sequence and updated_at=now();
end $$;
create or replace function public.lumen_record_outbox_health_device(p_expected_user_id uuid,p_client_id uuid,p_session_id uuid,
 p_started_at timestamptz,p_sequence integer,p_platform text,p_state text,p_pending integer,
 p_failures integer,p_oldest_at timestamptz,p_version text,p_device_kind text,
 p_storage_kb integer default null,p_storage_ratio integer default null,p_storage_error text default null,
 p_storage_detail jsonb default null,p_native_version text default null)
returns void language sql security invoker set search_path='' as $$
 select lumen_commands.record_outbox_health_device(p_expected_user_id,p_client_id,p_session_id,p_started_at,p_sequence,
  p_platform,p_state,p_pending,p_failures,p_oldest_at,p_version,p_device_kind,p_storage_kb,p_storage_ratio,p_storage_error,p_storage_detail,p_native_version)
$$;
revoke all on function lumen_commands.record_outbox_health_device(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,text,integer,integer,text,jsonb,text),
 public.lumen_record_outbox_health_device(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,text,integer,integer,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.record_outbox_health_device(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,text,integer,integer,text,jsonb,text),
 public.lumen_record_outbox_health_device(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,text,integer,integer,text,jsonb,text) to authenticated;

notify pgrst,'reload schema';
commit;
