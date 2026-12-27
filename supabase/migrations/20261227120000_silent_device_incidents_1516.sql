-- #1516 · Une alerte de sauvegarde ne reste plus figée sur un appareil muet.
--
-- `lumen_observe_critical_incidents` bornait l'ancienneté des échecs de restauration, pas
-- celle des relevés de sauvegarde : un appareil qui n'envoyait plus rien gardait l'incident
-- ouvert pour toujours, et un nouveau cas du même type n'envoyait plus aucun avis.
--
--  * `monitor_settings.outbox_active_hours` (72 h, réglable sans redéploiement) : au-delà,
--    un relevé ne compte plus comme incident actif. L'appareil qui revient avec la même
--    opération bloquée compte de nouveau, sous un nouvel épisode, avec un avis.
--  * `lumen_ops.silent_accounts()` : ces comptes, et ceux dont la restauration a échoué sans
--    réussite depuis, restent visibles à part (nombre et dates seulement).
--  * L'avis de clôture porte `silent` quand il reste des comptes sans nouvelles.
--
-- Lecture seule sur les données joueurs. Rejouable sans effet.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

alter table lumen_ops.monitor_settings add column if not exists outbox_active_hours integer not null default 72
 constraint monitor_settings_outbox_active_hours_check check (outbox_active_hours between 1 and 720);

create or replace function lumen_ops.silent_accounts()
returns table(signature text,severity text,affected integer,oldest_at timestamptz,latest_at timestamptz)
language sql stable set search_path='' as $$
 with s as (select now()-make_interval(hours=>hydration_active_hours) as hydration_since,
   now()-make_interval(hours=>outbox_active_hours) as outbox_since from lumen_ops.monitor_settings where id),
 blocked as (
  select o.user_id,max(o.updated_at) as seen_at
  from lumen_commands.outbox_health o join auth.users u on u.id=o.user_id
  where (o.state in ('critical','review') or (o.state='pending' and o.pending>0 and o.failures>=3))
   and lumen_ops.activity_player(u) group by o.user_id
 ), unrestored as (
  select h.user_id,max(h.recorded_at) as seen_at
  from public.lumen_sync_health h join auth.users u on u.id=h.user_id
  where (h.event='hydration_failed' or (h.event='hydration_reconciliation' and h.outcome='blocked'))
   and coalesce(h.reason,'unknown') not in ('network','offline') and lumen_ops.activity_player(u)
   and not exists(select 1 from public.lumen_sync_health ready
    where ready.user_id=h.user_id and ready.event='hydration_ready'
     and (ready.recorded_at,ready.id)>(h.recorded_at,h.id))
  group by h.user_id
 )
 select 'hydration','P1',count(*)::integer,min(b.seen_at),max(b.seen_at)
  from unrestored b cross join s where b.seen_at<s.hydration_since having count(*)>0
 union all
 select 'outbox','P1',count(*)::integer,min(b.seen_at),max(b.seen_at)
  from blocked b cross join s where b.seen_at<s.outbox_since having count(*)>0
$$;
revoke all on function lumen_ops.silent_accounts() from public,anon,authenticated,service_role;

drop function if exists lumen_ops.observe_incident(text,bigint,integer,integer,integer);
create or replace function lumen_ops.observe_incident(
 p_signature text,p_sample bigint,p_affected integer,p_failures integer,p_recoveries integer,p_silent integer default 0)
returns void language plpgsql set search_path='' as $$
declare i lumen_ops.critical_incidents; observed timestamptz := now(); event_kind text;
begin
 select * into strict i from lumen_ops.critical_incidents s where s.signature=p_signature for update;
 if p_sample <= i.sample or p_affected is null then return; end if;
 i.sample := p_sample;
 i.sampled_at := observed;
 i.affected := p_affected;
 if p_affected>0 then
  i.streak := least(greatest(i.streak,0)+1,p_failures);
  if (i.opened_at is null or i.resolved_at is not null) and i.streak>=p_failures then
   i.episode := i.episode+1;
   i.opened_at := observed;
   i.resolved_at := null;
   i.acknowledged_at := null;
   event_kind := 'incident_open';
  end if;
 else
  i.streak := greatest(least(i.streak,0)-1,-p_recoveries);
  if i.opened_at is not null and i.resolved_at is null and i.streak<=-p_recoveries then
   i.resolved_at := observed;
   event_kind := 'incident_resolved';
  end if;
 end if;
 update lumen_ops.critical_incidents s set
  sample=i.sample,streak=i.streak,episode=i.episode,affected=i.affected,
  sampled_at=i.sampled_at,opened_at=i.opened_at,resolved_at=i.resolved_at,
  acknowledged_at=i.acknowledged_at
 where s.signature=i.signature;
 if event_kind is not null then
  insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload) values
   (null,event_kind,i.signature||':'||i.episode,jsonb_build_object('signature',i.signature,
      'severity',i.severity,'affected',i.affected,'event_at',observed)
      -- #1516: closed because devices went quiet, which proves no recovery.
      ||case when event_kind='incident_resolved' and coalesce(p_silent,0)>0
        then jsonb_build_object('silent',p_silent) else '{}'::jsonb end)
  on conflict on constraint activity_mail_source_unique do nothing;
 end if;
end $$;
revoke all on function lumen_ops.observe_incident(text,bigint,integer,integer,integer,integer)
 from public,anon,authenticated,service_role;

create or replace function public.lumen_observe_critical_incidents(
 p_sample bigint,p_probe_ok boolean,p_stall_minutes integer default 15,
 p_failures integer default 3,p_recoveries integer default 2,p_backlog integer default 20)
returns boolean language plpgsql security definer set search_path='' as $$
declare cutoff timestamptz; active_since timestamptz; reported_since timestamptz; hydration integer; outbox integer; backlog integer; unverified_outbox boolean;
begin
 if p_sample is null or p_sample<1 or p_probe_ok is null
  or p_stall_minutes is null or p_stall_minutes not between 5 and 240
  or p_failures is null or p_failures not between 2 and 10
  or p_recoveries is null or p_recoveries not between 2 and 10
  or p_backlog is null or p_backlog not between 3 and 200 then
  raise exception using errcode='22023',message='invalid incident observation';
 end if;
 if not pg_try_advisory_xact_lock(947,1) then return false; end if;
 if exists(select 1 from lumen_ops.critical_incidents s where s.signature='availability' and s.sample>=p_sample) then
  return true;
 end if;

 cutoff := now()-make_interval(mins=>p_stall_minutes);
 -- #947: only recent unresolved failures are an active incident.
 -- #1516: likewise, only devices heard from recently hold a cloud save incident open.
 select now()-make_interval(hours=>s.hydration_active_hours),now()-make_interval(hours=>s.outbox_active_hours)
  into active_since,reported_since
 from lumen_ops.monitor_settings s where s.id;
 select count(distinct h.user_id)::integer into hydration
 from public.lumen_sync_health h join auth.users u on u.id=h.user_id
 where h.recorded_at<=cutoff and h.recorded_at>=active_since and lumen_ops.activity_player(u)
  and (h.event='hydration_failed' or (h.event='hydration_reconciliation' and h.outcome='blocked'))
  and coalesce(h.reason,'unknown') not in ('network','offline')
  and not exists(select 1 from public.lumen_sync_health ready
   where ready.user_id=h.user_id and ready.event='hydration_ready'
     and (ready.recorded_at,ready.id)>(h.recorded_at,h.id));
 select count(distinct o.user_id) filter (where o.state in ('critical','review')
                            or (o.state='pending' and o.pending>0 and o.failures>=3))::integer,
        count(distinct o.user_id) filter (where o.state='pending' and o.failures<3 and o.pending>=p_backlog)::integer,
        coalesce(bool_or(o.state='auth' and o.pending>0),false)
   into outbox,backlog,unverified_outbox
 from lumen_commands.outbox_health o join auth.users u on u.id=o.user_id
 where o.oldest_pending_at<=cutoff and o.state in ('pending','critical','review','auth')
   and o.updated_at>=reported_since and lumen_ops.activity_player(u);

 -- A payment alarm recovers only when the paid product's rights can be read back.
 insert into lumen_commands.activity_mail(owner_id,kind,source_id,payload)
 select m.owner_id,'purchase_access_restored',m.source_id,
   m.payload || jsonb_build_object('access','verified','event_at',now())
 from lumen_commands.activity_mail m
 join lumen_commands.purchases p on p.id::text=m.source_id and p.user_id=m.owner_id and p.status='paid'
 join lumen_commands.store_products product on product.product_id=p.product_id
 where m.kind='purchase_missing_access'
   and not exists(select 1 from lumen_commands.activity_mail cleared
     where cleared.kind='purchase_access_restored' and cleared.source_id=m.source_id)
   and not exists(select 1 from lumen_commands.adventure_packs a
     where a.access='locked' and (a.pack_id=product.pack_id or
       (product.kind in ('sky','sky_upgrade') and a.pack_id ~ '^real-adventure-0[2-9]$'))
     and not exists(select 1 from lumen.entitlements e where e.user_id=m.owner_id and e.entitlement=a.pack_id
       and (e.expires_at is null or e.expires_at>now())))
 order by m.observed_at,m.id limit 100
 on conflict on constraint activity_mail_source_unique do nothing;

 perform lumen_ops.observe_incident('availability',p_sample,case when p_probe_ok then 0 else 1 end,p_failures,p_recoveries);
 perform lumen_ops.observe_incident('hydration',p_sample,hydration,1,p_recoveries,
   (select s.affected from lumen_ops.silent_accounts() s where s.signature='hydration'));
 perform lumen_ops.observe_incident('outbox',p_sample,case when outbox=0 and unverified_outbox then null else outbox end,1,p_recoveries,
   (select s.affected from lumen_ops.silent_accounts() s where s.signature='outbox'));
 perform lumen_ops.observe_incident('backlog',p_sample,backlog,p_failures,p_recoveries);
 return true;
end $$;
revoke all on function public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer)
 from public,anon,authenticated;
grant execute on function public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer)
 to service_role;

-- The cockpit and the daily summary read the same projection.
do $migration$
declare d text;needle constant text:='''affected_floor'',';
begin
 if to_regprocedure('lumen_ops.health_snapshot(timestamptz,timestamptz)') is null then return;end if;
 select replace(pg_get_functiondef('lumen_ops.health_snapshot(timestamptz,timestamptz)'::regprocedure),E'\r','') into d;
 if position('lumen_ops.silent_accounts()' in d)>0 then return;end if;
 if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception 'Health projection changed';end if;
 execute replace(d,needle,'''silent'',coalesce((select jsonb_agg(to_jsonb(q) order by q.signature) from lumen_ops.silent_accounts() q),''[]''::jsonb),
  '||needle);
end $migration$;

drop function if exists public.lumen_admin_set_monitor_settings(integer,integer,numeric,integer);
create or replace function public.lumen_admin_set_monitor_settings(
 p_hydration_active_hours integer default null,p_perf_min_accounts integer default null,
 p_perf_ratio numeric default null,p_perf_recent_days integer default null,
 p_outbox_active_hours integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform lumen_ops.require_incident_admin();
 update lumen_ops.monitor_settings s set
  hydration_active_hours=coalesce(p_hydration_active_hours,s.hydration_active_hours),
  perf_min_accounts=coalesce(p_perf_min_accounts,s.perf_min_accounts),
  perf_ratio=coalesce(p_perf_ratio,s.perf_ratio),
  perf_recent_days=coalesce(p_perf_recent_days,s.perf_recent_days),
  outbox_active_hours=coalesce(p_outbox_active_hours,s.outbox_active_hours),
  updated_at=now()
 where s.id;
 return (select to_jsonb(s)-'id' from lumen_ops.monitor_settings s where s.id);
end $$;
revoke all on function public.lumen_admin_set_monitor_settings(integer,integer,numeric,integer,integer) from public,anon;
grant execute on function public.lumen_admin_set_monitor_settings(integer,integer,numeric,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
