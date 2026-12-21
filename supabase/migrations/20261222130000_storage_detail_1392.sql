-- #1392 · The cockpit sees what fills a device's local storage without asking the player.
-- On 21/12/2026 the player table showed « Stockage local presque plein (80–90 %) » for
-- five players; finding out that 7.1 MiB of 8.2 were recovery copies needed a
-- screenshot from a device. The existing #962 observation (same tier, no extra consent)
-- now also carries rounded sizes per storage category and, for recovery copies, the
-- count and size per family from a fixed list of names. Never a key, a value, an
-- owner or a session. Additive and idempotent: one column, one validator, one overload
-- pair (the 14- and 15-argument versions stay for clients already installed), and the
-- player-health read gains two fields.
begin;

alter table lumen_commands.outbox_health add column if not exists storage_detail jsonb;

-- {"c":{"progress":64,"backups":7296,…},"f":{"CloudReconcileLocal":[2,1664],…}}: sizes in
-- KB (multiples of 64), counts at most 10000, family names are words without digits so
-- an identifier can never pass, at most 24 families, 2 KB of text in all.
create or replace function lumen_commands.valid_storage_detail(p jsonb)
returns boolean language sql immutable set search_path='' as $$
 select p is null or (
  jsonb_typeof(p)='object' and octet_length(p::text)<=2048
  and not exists (select 1 from jsonb_object_keys(p) k where k not in ('c','f'))
  and (p->'c' is null or (jsonb_typeof(p->'c')='object' and not exists (
   select 1 from jsonb_each(p->'c') e
    where e.key not in ('progress','backups','pending','logs','auth','settings','other')
       or jsonb_typeof(e.value)<>'number' or e.value::text !~ '^[0-9]{1,7}$' or e.value::text::int>1048576)))
  and (p->'f' is null or (jsonb_typeof(p->'f')='object'
   and (select count(*) from jsonb_object_keys(p->'f'))<=24
   and not exists (
   select 1 from jsonb_each(p->'f') e
    where e.key !~ '^[A-Z][A-Za-z]{1,39}$' or jsonb_typeof(e.value)<>'array' or jsonb_array_length(e.value)<>2
       or e.value->>0 !~ '^[0-9]{1,5}$' or (e.value->>0)::int>10000
       or e.value->>1 !~ '^[0-9]{1,7}$' or (e.value->>1)::int>1048576))))
$$;
revoke all on function lumen_commands.valid_storage_detail(jsonb) from public, anon, authenticated;

alter table lumen_commands.outbox_health drop constraint if exists outbox_health_storage_detail_check;
alter table lumen_commands.outbox_health add constraint outbox_health_storage_detail_check
  check (lumen_commands.valid_storage_detail(storage_detail));

-- Same observation as the 15-argument version. The detail is required here so that a
-- call without it always resolves to the older overloads; the native version keeps its
-- default. A null detail is never sent by this version; an invalid one is refused.
create or replace function lumen_commands.record_outbox_health(p_expected_user_id uuid,p_client_id uuid,p_session_id uuid,
 p_started_at timestamptz,p_sequence integer,p_platform text,p_state text,p_pending integer,
 p_failures integer,p_oldest_at timestamptz,p_version text,p_storage_kb integer,p_storage_ratio integer,p_storage_error text,
 p_storage_detail jsonb,p_native_version text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_storage_detail is null or not lumen_commands.valid_storage_detail(p_storage_detail) then
  raise exception using errcode='22023',message='invalid bounded storage detail';end if;
 perform lumen_commands.record_outbox_health(p_expected_user_id,p_client_id,p_session_id,p_started_at,p_sequence,
  p_platform,p_state,p_pending,p_failures,p_oldest_at,p_version,p_storage_kb,p_storage_ratio,p_storage_error,p_native_version);
 update lumen_commands.outbox_health set storage_detail=p_storage_detail
  where user_id=auth.uid() and client_id=p_client_id and session_id=p_session_id and sequence=p_sequence;
end $$;
create or replace function public.lumen_record_outbox_health(p_expected_user_id uuid,p_client_id uuid,p_session_id uuid,
 p_started_at timestamptz,p_sequence integer,p_platform text,p_state text,p_pending integer,
 p_failures integer,p_oldest_at timestamptz,p_version text,p_storage_kb integer,p_storage_ratio integer,p_storage_error text,
 p_storage_detail jsonb,p_native_version text default null)
returns void language sql security invoker set search_path='' as $$
 select lumen_commands.record_outbox_health(p_expected_user_id,p_client_id,p_session_id,p_started_at,p_sequence,p_platform,
  p_state,p_pending,p_failures,p_oldest_at,p_version,p_storage_kb,p_storage_ratio,p_storage_error,p_storage_detail,p_native_version);
$$;
revoke all on function lumen_commands.record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text),
 public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text) from public,anon;
grant execute on function lumen_commands.record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text),
 public.lumen_record_outbox_health(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,integer,integer,text,jsonb,text) to authenticated;

-- Body of 20261126200000_assistance_loop_chantier_e.sql (identical in production on
-- 21/12/2026, md5 checked), plus storage_kb and storage_detail for each device.
create or replace function public.lumen_admin_player_health(p_player_keys text[])
returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare result jsonb;
begin
  perform lumen_commands.require_cockpit();
  if cardinality(p_player_keys) > 250 then raise exception using errcode = '22023', message = 'too many player keys'; end if;
  with keys as (
    select distinct lower(key) key from unnest(p_player_keys) key
     where key ~ '^u:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  ), players as (
    select k.key, u.id, u.last_sign_in_at from keys k join auth.users u on 'u:' || u.id::text = k.key
  ), rows as (
    select p.key, jsonb_build_object(
      'auth_at', p.last_sign_in_at,
      'domains', jsonb_build_object('canonical', c.at, 'legacy', l.at, 'wallet', w.at),
      'game_at', greatest(c.at, l.at),
      'devices', coalesce(d.list, '[]'::jsonb),
      'hydration', h.failure,
      'reports', r.summary) value
    from players p
    left join lateral (select x.recorded_at at from lumen_commands.canonical_receipts x where x.user_id = p.id order by x.recorded_at desc limit 1) c on true
    left join lateral (select x.recorded_at at from lumen_commands.legacy_receipts x where x.user_id = p.id order by x.recorded_at desc limit 1) l on true
    left join lateral (select x.recorded_at at from lumen_commands.wallet_receipts x where x.user_id = p.id order by x.recorded_at desc limit 1) w on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('platform', o.platform, 'state', o.state, 'pending', o.pending, 'failures', o.failures,
               'oldest_pending_at', o.oldest_pending_at, 'observed_at', o.updated_at, 'version', o.app_version,
               'native_version', o.native_version, 'native_observed_at', o.native_observed_at,
               'storage_ratio', o.storage_ratio, 'storage_kb', o.storage_kb, 'storage_detail', o.storage_detail,
               'storage_error', case when o.storage_error_at >= now() - interval '7 days' then o.storage_error end)
             order by o.updated_at desc) list
        from (select * from lumen_commands.outbox_health o where o.user_id = p.id order by o.updated_at desc limit 5) o
    ) d on true
    left join lateral (
      select jsonb_build_object('at', f.recorded_at, 'reason', coalesce(f.reason, 'unknown'), 'version', f.app_version) failure
        from public.lumen_sync_health f
       where f.user_id = p.id and f.recorded_at >= now() - interval '30 days'
         and (f.event = 'hydration_failed' or (f.event = 'hydration_reconciliation' and f.outcome = 'blocked'))
         and coalesce(f.reason, 'unknown') not in ('network', 'offline')
         and not exists (select 1 from public.lumen_sync_health ok where ok.user_id = f.user_id
               and ok.event = 'hydration_ready' and (ok.recorded_at, ok.id) > (f.recorded_at, f.id))
       order by f.recorded_at desc limit 1
    ) h on true
    left join lateral (
      select jsonb_build_object('total', count(*), 'open', count(*) filter (where x.status in ('new', 'reviewed')
               or (x.thread -> -1 ->> 'by') = 'player'), 'last_at', max(x.created_at)) summary
        from lumen.feedback x where x.user_id = p.id and x.created_at >= now() - interval '180 days'
    ) r on true
  ) select jsonb_build_object('observed_at', now(), 'players', coalesce(jsonb_object_agg(key, value), '{}'::jsonb))
      into result from rows;
  return result;
end $$;
revoke all on function public.lumen_admin_player_health(text[]) from public, anon;
grant execute on function public.lumen_admin_player_health(text[]) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
