-- #1459, #1460: health of the last published version against the one before, and one alert.
-- * lumen_ops.app_build() reads every form a client sends: « 1.11.1+921 », « 1.11.1+921 abc1234 »
--   and « Version 1.11.1+921 · abc1234 ». lumen_ops.hydration_error_comparison() (#948) only knew
--   the first two, while the game sends the third: that alert could never open.
-- * lumen_ops.release_health(): aggregates only, no player, on indexed windows. A measure without
--   observation is null, never zero. The publication is dated by its first observation.
-- * lumen_ops.observe_release(): one more signature in the incident queue of #947, which already
--   owns duration, single episode, deduplication, mail and recovery notice.
-- Read-only on player data. Order: publish the website first, so that the o2switch mail worker
-- knows the new signature. Rollback: drop observe_release's call by replaying #948. Idempotent.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function lumen_ops.app_build(p_version text)
returns table(version text,build integer,revision text) language sql immutable set search_path='' as $$
 select m[1]||'+'||m[2],m[2]::integer,m[3]
 from regexp_match(p_version,'^(?:[Vv]ersion +)?([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})\+([0-9]{1,9})(?:[ .·-]+([0-9a-f]{7,40}))?$') m
 where m is not null
$$;
revoke all on function lumen_ops.app_build(text) from public,anon,authenticated,service_role;

-- #948 with the versions the game really sends; same periods, thresholds and answer.
create or replace function lumen_ops.hydration_error_comparison()
returns jsonb language sql stable set search_path='' as $$
 with s as (select * from lumen_ops.monitor_settings where id),
 events as (
  select case when h.recorded_at>=now()-make_interval(days=>s.perf_recent_days) then 'recent' else 'reference' end as period,
   b.version,b.build,h.user_id,h.event
  from public.lumen_sync_health h join auth.users u on u.id=h.user_id cross join s
   cross join lateral lumen_ops.app_build(h.app_version) b
  where h.recorded_at>=now()-interval '14 days'
  and h.event in ('hydration_ready','hydration_failed') and lumen_ops.activity_player(u)
 ), periods as (
  select period,(array_agg(version order by build desc,version desc))[1] as version,
   count(distinct user_id)::integer as samples,
   round(10000.0*count(*) filter(where event='hydration_failed')/count(*))::integer as rate
  from events group by period
 )
 select jsonb_build_object('version',c.version,'reference',r.version,'samples',c.samples,
  'reference_samples',r.samples,'metric','hydration_error_rate','rate',c.rate,'reference_rate',r.rate,
  'regression',true,'confidence',lumen_ops.performance_confidence(c.samples,r.samples))
 from periods c join periods r on r.period='reference' cross join s
 where c.period='recent' and c.samples>=s.perf_min_accounts and r.samples>=s.perf_min_accounts
  and c.rate-r.rate>=500 and c.rate>=r.rate*s.perf_ratio
$$;
revoke all on function lumen_ops.hydration_error_comparison() from public,anon,authenticated,service_role;

create or replace function lumen_ops.release_health(p_now timestamptz default now())
returns jsonb language sql stable set search_path='' as $$
 with settings as (select * from lumen_ops.monitor_settings where id),
 events as materialized (
  select h.user_id,h.recorded_at,h.event,h.outcome,h.reason,b.version,b.build,b.revision
  from public.lumen_sync_health h join auth.users u on u.id=h.user_id
   cross join lateral lumen_ops.app_build(h.app_version) b
  where h.recorded_at>=p_now-interval '14 days' and h.recorded_at<=p_now and lumen_ops.activity_player(u)
 ), release as (
  select version,build,max(revision) as revision,min(recorded_at) as first_seen from events
  group by version,build order by build desc limit 1
 ), previous as (
  select e.version,e.build,max(e.revision) as revision from events e,release r where e.build<r.build
  group by e.version,e.build order by e.build desc limit 1
 ), sides as (
  -- After: the new version since its first sign, a day at most. Before: the older versions,
  -- over the week that ends there; a single day would compare a handful of players.
  select 'after' as side,e.* from events e,release r
   where e.build=r.build and e.recorded_at<r.first_seen+interval '24 hours'
  union all
  select 'before',e.* from events e,release r
   where e.build<r.build and e.recorded_at<r.first_seen and e.recorded_at>=r.first_seen-interval '7 days'
 ), counted as (
  select side,count(distinct user_id)::integer as players,
   count(*) filter(where event='hydration_ready')::integer as starts,
   count(*) filter(where event='hydration_failed')::integer as failures,
   -- A lost network says nothing about a version.
   count(distinct user_id) filter(where coalesce(reason,'unknown') not in ('network','offline')
    and (event='hydration_failed' or (event='hydration_reconciliation' and outcome='blocked')))::integer as affected,
   max(recorded_at) as latest
  from sides group by side
 ), wins as (
  select case when w.recorded_at>=r.first_seen then 'after' else 'before' end as side,count(*)::integer as wins
  from release r join lateral (
   select recorded_at from lumen_commands.canonical_receipts c
    where c.recorded_at>=r.first_seen-interval '24 hours' and c.recorded_at<least(p_now,r.first_seen+interval '24 hours')
   union all
   select recorded_at from lumen_commands.legacy_receipts l
    where l.recorded_at>=r.first_seen-interval '24 hours' and l.recorded_at<least(p_now,r.first_seen+interval '24 hours')
  ) w on true group by 1
 ), latency as (
  select case when s.build=r.build then 'after' else 'before' end as side,count(distinct s.owner_id)::integer as players,
   round(percentile_cont(0.95) within group(order by (s.metrics->>'cloud_rpc')::numeric)::numeric)::integer as p95
  from lumen_commands.performance_samples s,release r
  where s.recorded_at>=p_now-interval '14 days' and s.metrics ? 'cloud_rpc' and s.build<=r.build group by 1
 ), waiting as (
  select count(distinct o.user_id) filter(where o.state<>'confirmed' and o.pending>0
    and o.oldest_pending_at<p_now-interval '5 minutes')::integer as players,
   min(o.oldest_pending_at) filter(where o.state<>'confirmed' and o.pending>0) as oldest,max(o.updated_at) as latest
  from lumen_commands.outbox_health o join auth.users u on u.id=o.user_id cross join settings s
  where o.updated_at>=p_now-make_interval(hours=>s.outbox_active_hours) and lumen_ops.activity_player(u)
 )
 select jsonb_build_object('v',1,'read_at',p_now,
  'release',(select jsonb_build_object('version',version,'revision',revision,'first_seen',first_seen) from release),
  'previous',(select jsonb_build_object('version',version,'revision',revision) from previous),
  'hours',(select round(extract(epoch from least(p_now-first_seen,interval '24 hours'))/3600,1) from release),
  'min_players',(select perf_min_accounts from settings),
  'after',(select to_jsonb(c)-'side' from counted c where side='after'),
  'before',(select to_jsonb(c)-'side' from counted c where side='before'),
  'wins',jsonb_build_object('after',(select wins from wins where side='after'),'before',(select wins from wins where side='before')),
  'latency',jsonb_build_object('after',(select to_jsonb(l)-'side' from latency l where side='after'),
   'before',(select to_jsonb(l)-'side' from latency l where side='before')),
  'waiting',(select case when latest is null then null else to_jsonb(w) end from waiting w))
$$;
revoke all on function lumen_ops.release_health(timestamptz) from public,anon,authenticated,service_role;

create or replace function public.lumen_admin_release_health()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform lumen_ops.require_incident_admin();
 return lumen_ops.release_health(now());
end $$;
revoke all on function public.lumen_admin_release_health() from public,anon;
grant execute on function public.lumen_admin_release_health() to authenticated;

-- The alert. Null = nothing can be said: too few players, no reference, or silence.
alter table lumen_ops.critical_incidents drop constraint if exists critical_incidents_signature_check;
alter table lumen_ops.critical_incidents add constraint critical_incidents_signature_check
 check (signature in ('availability','hydration','outbox','backlog','release'));
insert into lumen_ops.critical_incidents(signature,severity) values('release','P1') on conflict do nothing;

create or replace function lumen_ops.release_affected(h jsonb,p_now timestamptz default now())
returns integer language sql stable set search_path='' as $$
 select case
  when (h#>>'{after,players}')::integer>=s.perf_min_accounts and (h#>>'{before,players}')::integer>=s.perf_min_accounts
   and (h#>>'{after,latest}')::timestamptz>=p_now-interval '6 hours' then
   case when a>=3 and a::numeric/ap-b::numeric/bp>=0.10 and a::numeric/ap>=s.perf_ratio*b/bp then a else 0 end
  end
 from lumen_ops.monitor_settings s,
  lateral (select (h#>>'{after,affected}')::integer a,(h#>>'{after,players}')::integer ap,
   (h#>>'{before,affected}')::integer b,(h#>>'{before,players}')::integer bp) x where s.id
$$;
revoke all on function lumen_ops.release_affected(jsonb,timestamptz) from public,anon,authenticated,service_role;

create or replace function lumen_ops.observe_release(p_now timestamptz default now())
returns void language plpgsql set search_path='' as $$
declare h jsonb:=lumen_ops.release_health(p_now);
begin
 -- Two hourly observations to open, two to close.
 perform lumen_ops.observe_incident('release',(extract(epoch from p_now)*1000)::bigint,lumen_ops.release_affected(h,p_now),2,2);
 update lumen_commands.activity_mail m set payload=m.payload||jsonb_build_object(
   'version',h#>>'{release,version}','revision',h#>>'{release,revision}','reference',h#>>'{previous,version}',
   'players',h#>'{after,players}','reference_players',h#>'{before,players}','reference_affected',h#>'{before,affected}')
  from lumen_ops.critical_incidents i
  where i.signature='release' and m.kind in ('incident_open','incident_resolved')
   and m.source_id='release:'||i.episode and not m.payload ? 'version';
end $$;
revoke all on function lumen_ops.observe_release(timestamptz) from public,anon,authenticated,service_role;

-- Hourly, with the comparisons of #948. A failure here must not stop the other alerts.
do $patch$
declare d text; needle constant text:=' return queued;';
begin
 d:=replace(pg_get_functiondef('public.lumen_observe_performance()'::regprocedure),chr(13),'');
 if position('observe_release' in d)>0 then return;end if;
 if (length(d)-length(replace(d,needle,'')))/length(needle)<>1 then raise exception 'lumen_observe_performance has changed: review #1460';end if;
 execute replace(d,needle,' begin perform lumen_ops.observe_release(); exception when others then raise warning ''release health: %'',sqlstate; end;'||chr(10)||needle);
end $patch$;

notify pgrst,'reload schema';
commit;
