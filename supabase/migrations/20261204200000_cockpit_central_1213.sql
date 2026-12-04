-- #1213: administration only. Read existing ledgers and record existing probes.
begin;
set local lock_timeout = '5s';

create schema if not exists lumen_cockpit;
revoke all on schema lumen_cockpit from public, anon, authenticated;
grant usage on schema lumen_cockpit to authenticated;

create or replace function lumen_cockpit.require_admin(p_actor uuid)
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_actor is null or p_actor is distinct from auth.uid()
     or not lumen_commands.has_capability(p_actor, 'analytics_cockpit') then
    raise insufficient_privilege using message = 'cockpit authorization required';
  end if;
end $$;

create or replace function lumen_cockpit.require_range(p_from date, p_until date)
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_from is null or p_until is null or p_until - p_from not between 1 and 90
     or p_until > (now() at time zone 'Europe/Paris')::date then
    raise invalid_parameter_value using message = 'invalid closed reporting period';
  end if;
end $$;

create index if not exists ranking_runs_1213_time_idx
  on lumen_commands.ranking_runs (issued_at);
create index if not exists ranking_runs_1213_player_time_idx
  on lumen_commands.ranking_runs (user_id, issued_at);

create or replace function lumen_cockpit.campaign(
  p_from date, p_until date, p_actor uuid default null, p_internal boolean default false
) returns table (
  player uuid, quest text, day date, started timestamptz, has_win boolean, replay boolean,
  seconds integer, badges bigint, hints integer, errors integer
) language sql stable security invoker set search_path = '' as $$
  with runs as (
    select r.user_id, r.quest_id, r.operation_id, r.issued_at,
           regexp_replace(r.operation_id, '-reset-[0-9]+$', '') as root
    from lumen_commands.ranking_runs r
    where r.issued_at >= p_from::timestamp at time zone 'Europe/Paris'
      and r.issued_at < p_until::timestamp at time zone 'Europe/Paris'
      and (p_actor is null or r.user_id = p_actor)
      and (p_internal or not exists (
        select 1 from lumen.internal_capabilities c where c.user_id = r.user_id
      ))
  ),
  candidates as (
    select r.*, coalesce(base.issued_at, r.issued_at) as began,
           coalesce(c.request, l.request) as req, coalesce(c.outcome, l.outcome) as result
    from runs r
    left join lumen_commands.ranking_runs base
      on (base.user_id, base.operation_id) = (r.user_id, r.root) and r.root <> r.operation_id
    left join lumen_commands.canonical_receipts c
      on (c.user_id, c.operation_id) = (r.user_id, r.operation_id)
    left join lumen_commands.legacy_receipts l on c.user_id is null
      and (l.user_id, l.operation_id) = (r.user_id, r.operation_id)
    where coalesce(base.issued_at, r.issued_at) >= p_from::timestamp at time zone 'Europe/Paris'
  ),
  grouped as (
    select x.user_id, min(x.quest_id) as quest, min(x.began) as started,
           (array_agg(x.req order by x.issued_at desc, x.operation_id desc)
            filter (where x.req is not null))[1] as req,
           (array_agg(x.result order by x.issued_at desc, x.operation_id desc)
            filter (where x.req is not null))[1] as result
    from candidates x group by x.user_id, x.root
  )
  select g.user_id, g.quest, (g.started at time zone 'Europe/Paris')::date, g.started,
         g.req is not null,
         case when g.result->>'firstCompletion' in ('true','false')
           then (g.result->>'firstCompletion') = 'false' end,
         case when g.req #>> '{facts,seconds}' ~ '^[0-9]{1,5}$'
           and (g.req #>> '{facts,seconds}')::integer between 1 and 21600
           then (g.req #>> '{facts,seconds}')::integer end,
         case when jsonb_typeof(g.result #> '{savedPerformance,badges}') = 'object'
           and jsonb_typeof(g.result->'priorBadges') = 'object'
           then (select count(*) from jsonb_each(g.result #> '{savedPerformance,badges}') b
                 where b.value = 'true'::jsonb
                   and coalesce(g.result->'priorBadges'->b.key, 'false'::jsonb) <> 'true'::jsonb) end,
         case when jsonb_typeof(g.req #> '{facts,hintUsed}')='boolean'
           then (g.req #>> '{facts,hintUsed}')::boolean::integer end,
         case when jsonb_typeof(g.req #> '{facts,mistakeCommitted}')='boolean'
           then (g.req #>> '{facts,mistakeCommitted}')::boolean::integer end
  from grouped g
$$;

create table if not exists lumen_cockpit.probe_history (
  bucket timestamptz not null,
  source text not null check (source in ('o2switch','github')),
  sampled_at timestamptz not null,
  ok boolean not null,
  primary key (bucket, source)
);
alter table lumen_cockpit.probe_history enable row level security;
revoke all on lumen_cockpit.probe_history from public, anon, authenticated, service_role;

create or replace function lumen_cockpit.capture_probe()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare stamp timestamptz; slot timestamptz; origin text := current_setting('lumen.cockpit_probe_source', true);
begin
  if new.signature <> 'availability' or new.sample <= old.sample or origin not in ('o2switch','github')
     or origin is null then return new; end if;
  stamp := to_timestamp(new.sample / 1000.0);
  if stamp not between now() - interval '20 minutes' and now() + interval '30 seconds' then return new; end if;
  slot := date_bin(interval '5 minutes', stamp, '2000-01-01 00:00:00+00'::timestamptz);
  insert into lumen_cockpit.probe_history as target(bucket,source,sampled_at,ok)
  values(slot,origin,stamp,new.affected = 0)
  on conflict (bucket,source) do update set sampled_at = excluded.sampled_at, ok = excluded.ok
  where target.sampled_at < excluded.sampled_at;
  delete from lumen_cockpit.probe_history where bucket < slot - interval '7 days';
  return new;
end $$;
drop trigger if exists cockpit_capture_probe on lumen_ops.critical_incidents;
create trigger cockpit_capture_probe after update of sample on lumen_ops.critical_incidents
for each row when (new.signature = 'availability') execute function lumen_cockpit.capture_probe();

create or replace function public.lumen_observe_critical_incidents_v2(
  p_sample bigint, p_probe_ok boolean, p_stall_minutes integer, p_failures integer,
  p_recoveries integer, p_backlog integer, p_source text
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_source not in ('o2switch','github') or p_source is null then
    raise invalid_parameter_value using message = 'unknown probe source';
  end if;
  perform set_config('lumen.cockpit_probe_source', p_source, true);
  return public.lumen_observe_critical_incidents(
    p_sample, p_probe_ok, p_stall_minutes, p_failures, p_recoveries, p_backlog
  );
end $$;
revoke all on function public.lumen_observe_critical_incidents_v2(bigint, boolean, integer, integer, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.lumen_observe_critical_incidents_v2(bigint, boolean, integer, integer, integer, integer, text)
  to service_role;

create table if not exists lumen_cockpit.capacity (
  metric text primary key check (metric in ('database','egress','log_query','log_ingestion','edge','auth','storage')),
  scope text not null check (scope in ('project','organization')),
  consumed numeric not null check (consumed >= 0),
  quota numeric not null check (quota > 0),
  projected numeric check (projected >= 0),
  unit text not null check (unit in ('MB','GB','requests','accounts')),
  read_at timestamptz not null,
  cycle_from date,
  cycle_until date,
  check (cycle_until is null or cycle_from < cycle_until)
);
alter table lumen_cockpit.capacity enable row level security;
revoke all on lumen_cockpit.capacity from public, anon, authenticated, service_role;

alter table lumen_commands.premium_grant_events
  add column if not exists actor_id uuid references auth.users(id) on delete set null,
  add column if not exists reason text check (char_length(reason) between 3 and 160),
  add column if not exists admin_operation_id uuid,
  add column if not exists changed boolean not null default true;
create unique index if not exists premium_grant_admin_operation_1213_idx
  on lumen_commands.premium_grant_events (admin_operation_id) where admin_operation_id is not null;

create or replace function lumen_cockpit.premium(
  p_actor uuid, p_target uuid, p_action text, p_reason text, p_operation uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_right jsonb;
  grant_row lumen_commands.premium_grants%rowtype;
  prior_event lumen_commands.premium_grant_events%rowtype;
  reason_clean text := btrim(p_reason);
  may_write boolean;
  changed boolean := false;
  event_action text;
begin
  perform lumen_cockpit.require_admin(p_actor);
  may_write := lumen_commands.has_capability(p_actor, 'premium_grants_write');
  if p_target is null or not exists (select 1 from lumen.users u where u.user_id = p_target) then
    raise invalid_parameter_value using message = 'unknown Lumen account';
  end if;
  if p_action is null or p_action not in ('read','grant','revoke') then
    raise invalid_parameter_value using message = 'unknown Premium action';
  end if;
  if p_action <> 'read' then
    if not may_write then raise insufficient_privilege using message = 'Premium write permission required'; end if;
    if p_target = p_actor then raise insufficient_privilege using message = 'self grant unavailable'; end if;
    if p_operation is null or reason_clean is null or length(reason_clean) not between 3 and 160
       or reason_clean ~ '[[:cntrl:]]' then raise invalid_parameter_value using message = 'reason and operation required'; end if;

    -- Serialize both the chosen operation identity and the entitlement row.
    perform pg_advisory_xact_lock(1213, hashtext(p_operation::text));
    perform pg_advisory_xact_lock(1030, 1);
    perform pg_advisory_xact_lock(1214, hashtext(p_target::text));
    select * into prior_event from lumen_commands.premium_grant_events e where e.admin_operation_id = p_operation;
    if found then
      if prior_event.user_id is distinct from p_target or prior_event.actor_id is distinct from p_actor
         or (prior_event.action = 'revoke') <> (p_action = 'revoke')
         or prior_event.reason is distinct from reason_clean then
        raise invalid_parameter_value using message = 'operation does not match the previous Premium action';
      end if;
    else
      current_right := lumen_commands.premium_status(p_target);
      select * into grant_row from lumen_commands.premium_grants g where g.user_id = p_target for update;
      if p_action = 'grant' and current_right->>'active' is distinct from 'true' then
        event_action := case when grant_row.user_id is null then 'grant' else 'restore' end;
        insert into lumen_commands.premium_grants(user_id,source,evidence)
        values(p_target,'admin','{}'::jsonb)
        on conflict (user_id) do update
        set source = excluded.source, granted_at = excluded.granted_at, revoked_at = null, evidence = excluded.evidence;
      elsif p_action = 'revoke' and grant_row.user_id is not null and grant_row.revoked_at is null then
        event_action := 'revoke';
        update lumen_commands.premium_grants set revoked_at = clock_timestamp() where user_id = p_target;
      end if;
      changed := event_action is not null;
      insert into lumen_commands.premium_grant_events(user_id,action,source,actor_id,reason,admin_operation_id,changed)
      values(p_target,coalesce(event_action,p_action),coalesce(case when p_action = 'revoke' then grant_row.source end,'admin'),
        p_actor,reason_clean,p_operation,changed);
    end if;
  end if;
  return jsonb_build_object(
    'changed',changed,'canWrite',may_write and p_actor <> p_target,
    'premium',lumen_commands.premium_status(p_target),
    'granted',exists(select 1 from lumen_commands.premium_grants g where g.user_id=p_target and g.revoked_at is null),
    'history',coalesce((
      select jsonb_agg(to_jsonb(h) order by h.recorded_at desc)
      from (select e.action,e.source,e.reason,e.recorded_at from lumen_commands.premium_grant_events e
            where e.user_id=p_target and e.changed order by e.recorded_at desc,e.id desc limit 20) h
    ),'[]'::jsonb)
  );
end $$;

create or replace function public.lumen_admin_cockpit_premium(
  p_actor uuid, p_target uuid, p_action text, p_reason text default null, p_operation uuid default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select lumen_cockpit.premium(p_actor,p_target,p_action,p_reason,p_operation)
$$;
revoke all on function lumen_cockpit.premium(uuid,uuid,text,text,uuid),
  public.lumen_admin_cockpit_premium(uuid,uuid,text,text,uuid) from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.premium(uuid,uuid,text,text,uuid),
  public.lumen_admin_cockpit_premium(uuid,uuid,text,text,uuid) to authenticated;

create or replace function lumen_cockpit.overview(p_actor uuid, p_from date, p_until date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  previous date := p_from - (p_until-p_from);
  slot timestamptz := date_bin(interval '5 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz);
  result jsonb;
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from, p_until);
  with days as (
    select previous+i as day from generate_series(0,p_until-previous-1) i
  ), activity as materialized (
    select r.player,r.day from lumen_cockpit.campaign(previous,p_until) r group by 1,2
  ), counts as (
    select d.day,count(a.player) players from days d left join activity a using (day) group by d.day
  ), samples as (
    select * from lumen_cockpit.probe_history p
    where p.source='o2switch' and p.bucket>=slot-interval '24 hours' and p.bucket<slot
  ), terminal as (
    select h.user_id,h.event from public.lumen_sync_health h
    where h.recorded_at>=now()-interval '24 hours'
      and h.event in ('hydration_ready','hydration_failed')
      and coalesce(h.reason,'') not in ('network','offline')
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=h.user_id)
  ), failures as (
    select h.user_id,min(h.recorded_at) since from public.lumen_sync_health h
    where h.recorded_at>=now()-interval '24 hours'
      and (h.event='hydration_failed' or (h.event='hydration_reconciliation' and h.outcome='blocked'))
      and coalesce(h.reason,'') not in ('network','offline')
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=h.user_id)
      and not exists(select 1 from public.lumen_sync_health ready
        where ready.user_id=h.user_id and ready.event='hydration_ready'
          and (ready.recorded_at,ready.id)>(h.recorded_at,h.id))
    group by h.user_id
    union all
    select o.user_id,o.oldest_pending_at from lumen_commands.outbox_health o
    where o.oldest_pending_at is not null and (o.state in ('critical','review')
      or (o.state='pending' and o.pending>0 and o.failures>=3))
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=o.user_id)
  ), blockers as (
    select user_id,min(since) since from failures group by user_id
  ), active as (
    select i.signature,i.severity,i.episode,i.opened_at,i.sampled_at,i.affected,i.acknowledged_at
    from lumen_ops.critical_incidents i where i.opened_at is not null and i.resolved_at is null
    union all
    select 'purchase','P0',null,min(m.observed_at),max(m.observed_at),count(distinct m.owner_id)::integer,null
    from lumen_commands.activity_mail m join lumen_commands.purchases p
      on p.id::text=m.source_id and p.user_id=m.owner_id and p.status='paid'
    where m.kind='purchase_missing_access'
      and not exists(select 1 from lumen_commands.activity_mail cleared
        where cleared.kind='purchase_access_restored' and cleared.source_id=m.source_id)
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.owner_id)
    having count(*)>0
  )
  select jsonb_build_object(
    'asOf',statement_timestamp(),
    'dataStart',(select (min(r.issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs r),
    'activity',jsonb_build_object(
      'current',(select count(distinct player) from activity where day>=p_from),
      'reference',(select count(distinct player) from activity where day<p_from),
      'days',(select jsonb_agg(to_jsonb(c) order by c.day) from counts c)),
    'availability',jsonb_build_object(
      'expected',288,'samples',(select count(*) from samples),'successful',(select count(*) from samples where ok),
      'lastWorkerAt',(select max(p.sampled_at) from lumen_cockpit.probe_history p where p.source='o2switch'),
      'last',(select jsonb_build_object('sampledAt',i.sampled_at,'ok',i.affected=0)
        from lumen_ops.critical_incidents i where i.signature='availability' and i.sampled_at is not null)),
    'sync',jsonb_build_object(
      'persistent',(select count(*) from blockers where since<=now()-interval '15 minutes'),
      'temporary',(select count(*) from blockers where since>now()-interval '15 minutes'),
      'success',(select count(*) from terminal where event='hydration_ready'),
      'terminal',(select count(*) from terminal),
      'sampledAt',(select min(i.sampled_at) from lumen_ops.critical_incidents i
        where i.signature in ('hydration','outbox') having count(i.sampled_at)=2)),
    'incidents',coalesce((select jsonb_agg(to_jsonb(a) order by a.severity,a.signature) from active a),'[]'::jsonb),
    'incidentSampledAt',(select min(i.sampled_at) from lumen_ops.critical_incidents i having count(i.sampled_at)=4),
    'recent',coalesce((select jsonb_agg(to_jsonb(a) order by a.observed_at desc) from (
      select m.kind,m.observed_at,m.payload->>'signature' signature
      from lumen_commands.activity_mail m
      where m.observed_at>=now()-interval '7 days'
        and m.kind in ('incident_open','incident_resolved','purchase_missing_access','purchase_access_restored','performance_regression')
        and (m.owner_id is null or not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.owner_id))
      order by m.observed_at desc limit 12
    ) a),'[]'::jsonb),
    'capacity',coalesce((select jsonb_agg(to_jsonb(c) order by c.metric) from lumen_cockpit.capacity c),'[]'::jsonb)
  ) into result;
  return result;
end $$;
create or replace function public.lumen_admin_cockpit_overview(p_actor uuid,p_from date,p_until date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select lumen_cockpit.overview(p_actor,p_from,p_until)
$$;
revoke all on function lumen_cockpit.overview(uuid,date,date),
  public.lumen_admin_cockpit_overview(uuid,date,date) from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.overview(uuid,date,date),
  public.lumen_admin_cockpit_overview(uuid,date,date) to authenticated;

create or replace function lumen_cockpit.health(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return jsonb_build_object('health',public.lumen_admin_health_snapshot(7),
    'incidents',public.lumen_admin_critical_incidents());
end $$;
create or replace function public.lumen_admin_cockpit_health(p_actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.health(p_actor)
$$;
revoke all on function lumen_cockpit.health(uuid),public.lumen_admin_cockpit_health(uuid)
  from public,anon,authenticated,service_role;
grant execute on function lumen_cockpit.health(uuid),public.lumen_admin_cockpit_health(uuid) to authenticated;

create or replace function lumen_cockpit.capacity_read(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.metric) from lumen_cockpit.capacity c),'[]'::jsonb);
end $$;
create or replace function public.lumen_admin_cockpit_capacity(p_actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.capacity_read(p_actor)
$$;
revoke all on function lumen_cockpit.capacity_read(uuid),public.lumen_admin_cockpit_capacity(uuid)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.capacity_read(uuid),public.lumen_admin_cockpit_capacity(uuid) to authenticated;

create or replace function lumen_cockpit.explore(
  p_actor uuid,p_from date,p_until date,p_metric text,p_axis text,p_segment text,
  p_compare boolean,p_focus text,p_difficulty jsonb
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  previous date := p_from-(p_until-p_from);
  first_day date;
  data jsonb;
  is_game boolean := p_metric in ('players','attempts','wins','minutes','badges');
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_compare is null or p_metric is null or p_axis is null or p_segment is null
     or p_segment not in ('all','free','premium')
     or p_metric not in ('players','attempts','wins','minutes','badges','signups','shop','blocks','purchases','incidents')
     or not (case
       when is_game then p_axis in ('date','adventure','constellation','quest','player','difficulty','heat')
       when p_metric='signups' then p_axis='date'
       when p_metric='incidents' then p_axis in ('date','severity','signature')
       else p_axis in ('date','channel','player') end)
     or (not is_game and p_segment<>'all')
     or length(coalesce(p_focus,''))>120
     or (p_axis in ('difficulty','heat') and (jsonb_typeof(p_difficulty) is distinct from 'object' or pg_column_size(p_difficulty)>100000))
  then raise invalid_parameter_value using message='unsupported metric or dimension'; end if;

  first_day := case
    when is_game then (select (min(issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs)
    when p_metric in ('shop','blocks') then (select (min(occurred_at) at time zone 'Europe/Paris')::date from lumen_commands.commerce_events)
    when p_metric='incidents' then (select (min(observed_at) at time zone 'Europe/Paris')::date from lumen_commands.activity_mail)
    when p_metric='signups' then (select (min(first_seen_at) at time zone 'Europe/Paris')::date from lumen.users)
    else (select (min(purchased_at) at time zone 'Europe/Paris')::date from lumen_commands.purchases)
  end;

  with facts as (
    select c.player,c.day,c.quest,
           case p_axis when 'adventure' then g.adventure_id when 'constellation' then g.constellation_id
             when 'difficulty' then p_difficulty->>c.quest when 'heat' then p_difficulty->>c.quest
             when 'quest' then c.quest end dimension,
           case p_metric when 'minutes' then c.seconds::numeric/60
             when 'wins' then c.has_win::int
             when 'badges' then c.badges else 1 end value
    from lumen_cockpit.campaign(case when p_compare then previous else p_from end,p_until) c
    left join lumen_commands.ranking_groups g on g.quest_id=c.quest
    where is_game and (p_segment='all' or
      (p_segment='premium')=coalesce(lumen_commands.premium_since(c.player)<=c.started,false))
    union all
    select m.user_id,(m.occurred_at at time zone 'Europe/Paris')::date,null,m.channel,1
    from lumen_commands.commerce_events m
    where (p_metric='shop' and m.type='shop_open' or p_metric='blocks' and m.type='limit_block')
      and m.occurred_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and m.occurred_at<p_until::timestamp at time zone 'Europe/Paris'
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.user_id)
    union all
    select p.user_id,(p.purchased_at at time zone 'Europe/Paris')::date,null,p.provider,1
    from lumen_commands.purchases p join auth.users u on u.id=p.user_id
    where p_metric='purchases' and lumen_ops.activity_player(u)
      and p.purchased_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and p.purchased_at<p_until::timestamp at time zone 'Europe/Paris'
      and (p.status='paid' or exists(select 1 from lumen_commands.purchase_events e where e.purchase_id=p.id and e.status='paid'))
      and ((p.provider='play' and p.settled_amount is not null and p.settled_currency ~ '^[A-Za-z]{3}$')
        or (p.provider='stripe' and exists(select 1 from lumen_commands.stripe_checkout_sessions c
            where c.session_id=p.provider_ref and c.livemode and c.user_id=p.user_id and c.product_id=p.product_id
              and c.amount_cents=p.amount_cents and c.currency=p.currency and c.status in ('paid','refunded','disputed'))))
    union all
    select u.id,(greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at) at time zone 'Europe/Paris')::date,null,null,1
    from lumen.users lu join auth.users u on u.id=lu.user_id
    where p_metric='signups' and lumen_ops.activity_player(u)
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)>=
        (case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)<p_until::timestamp at time zone 'Europe/Paris'
      and (u.raw_app_meta_data->>'provider'='google' or
        (u.raw_app_meta_data->>'provider'='email' and u.email_confirmed_at is not null))
    union all
    select null,(m.observed_at at time zone 'Europe/Paris')::date,null,
           case p_axis when 'severity' then case when m.kind='purchase_missing_access' then 'P0' else m.payload->>'severity' end
             else case when m.kind='purchase_missing_access' then 'purchase' else m.payload->>'signature' end end,1
    from lumen_commands.activity_mail m where p_metric='incidents'
      and m.observed_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and m.observed_at<p_until::timestamp at time zone 'Europe/Paris'
      and (m.kind='incident_open' and m.owner_id is null or m.kind='purchase_missing_access' and
        not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.owner_id))
  ), normalized as materialized (
    select f.player,f.day,f.value,
           case p_axis when 'date' then (f.day+case when f.day<p_from then p_until-p_from else 0 end)::text
             when 'heat' then (f.day+case when f.day<p_from then p_until-p_from else 0 end)::text
               ||'|'||coalesce(f.dimension,'unknown')
             when 'player' then f.player::text else coalesce(f.dimension,'unknown') end as key
    from facts f where f.day>=case when p_compare then previous else p_from end and f.day<p_until
  ), filtered as materialized (
    select * from normalized n where p_focus is null or p_focus=n.key
  ), buckets as (
    select key,
           case when p_metric='players' then count(distinct player) filter (where day>=p_from)
             else sum(value) filter (where day>=p_from) end as current_value,
           case when p_metric='players' then count(distinct player) filter (where day<p_from)
             else sum(value) filter (where day<p_from) end as reference_value
    from filtered group by key
  ), output as (
    select b.key,b.current_value,b.reference_value,
      case when p_axis='player' then coalesce(nullif(p.nickname,''),'Joueur '||left(b.key,8)) end label
    from buckets b left join lumen.profiles p on p_axis='player' and p.user_id::text=b.key
  )
  select jsonb_build_object(
    'dataStart',first_day,'groupCount',(select count(*) from buckets),
    'total',(select case when p_metric='players' then count(distinct player) else sum(value) end from filtered where day>=p_from),
    'reference',(select case when p_metric='players' then count(distinct player) else sum(value) end from filtered where day<p_from),
    'rows',coalesce((select jsonb_agg(to_jsonb(o)) from
      (select * from output order by case when p_axis in ('date','heat') then key end,current_value desc nulls last,key limit 1000) o), '[]'::jsonb)
  ) into data;
  return data;
end $$;

create or replace function public.lumen_admin_cockpit_explore(
  p_actor uuid,p_from date,p_until date,p_metric text,p_axis text,p_segment text default 'all',
  p_compare boolean default true,p_focus text default null,p_difficulty jsonb default null
) returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.explore(p_actor,p_from,p_until,p_metric,p_axis,p_segment,p_compare,p_focus,p_difficulty)
$$;
revoke all on function lumen_cockpit.explore(uuid,date,date,text,text,text,boolean,text,jsonb),
  public.lumen_admin_cockpit_explore(uuid,date,date,text,text,text,boolean,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.explore(uuid,date,date,text,text,text,boolean,text,jsonb),
  public.lumen_admin_cockpit_explore(uuid,date,date,text,text,text,boolean,text,jsonb) to authenticated;

create or replace function lumen_cockpit.shop_funnel(p_actor uuid,p_from date,p_until date,p_compare boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_compare is null then raise invalid_parameter_value; end if;
  with ranges as (
    select 'current' as period,p_from as first_day,p_until as last_day
    union all select 'reference',p_from-(p_until-p_from),p_from where p_compare
  ), coverage as (
    select (min(occurred_at) at time zone 'Europe/Paris')::date as first_day
    from lumen_commands.commerce_events
  ), events as materialized (
    select r.period,e.user_id,e.type,e.occurred_at
    from ranges r cross join coverage c join lumen_commands.commerce_events e
      on e.occurred_at>=r.first_day::timestamp at time zone 'Europe/Paris'
      and e.occurred_at<r.last_day::timestamp at time zone 'Europe/Paris'
    where r.first_day>c.first_day and e.type in ('shop_open','cta_click','checkout_start')
      and not exists(select 1 from lumen.internal_capabilities i where i.user_id=e.user_id)
  ), visits as (
    select period,user_id,min(occurred_at) as opened from events where type='shop_open' group by 1,2
  ), actions as (
    select v.*,min(e.occurred_at) as clicked
    from visits v left join events e on (e.period,e.user_id)=(v.period,v.user_id)
      and e.type='cta_click' and e.occurred_at>=v.opened
      and (e.occurred_at at time zone 'Europe/Paris')::date<=(v.opened at time zone 'Europe/Paris')::date+7
    group by v.period,v.user_id,v.opened
  ), checkouts as (
    select a.*,min(e.occurred_at) as checkout
    from actions a left join events e on (e.period,e.user_id)=(a.period,a.user_id)
      and e.type='checkout_start' and e.occurred_at>=a.clicked
      and (e.occurred_at at time zone 'Europe/Paris')::date<=(a.opened at time zone 'Europe/Paris')::date+7
    group by a.period,a.user_id,a.opened,a.clicked
  ), outcomes as (
    select x.*,exists (
      select 1 from lumen_commands.purchases p join lumen_commands.store_products s on s.product_id=p.product_id
      where s.kind='premium' and p.user_id=x.user_id and p.purchased_at>=x.checkout
        and p.purchased_at<r.last_day::timestamp at time zone 'Europe/Paris'
        and (p.purchased_at at time zone 'Europe/Paris')::date<=(x.opened at time zone 'Europe/Paris')::date+7
        and (p.status='paid' or exists(select 1 from lumen_commands.purchase_events e where e.purchase_id=p.id and e.status='paid'))
        and ((p.provider='play' and p.settled_amount is not null and p.settled_currency ~ '^[A-Za-z]{3}$')
          or (p.provider='stripe' and exists(select 1 from lumen_commands.stripe_checkout_sessions c
            where c.session_id=p.provider_ref and c.livemode and c.user_id=p.user_id and c.product_id=p.product_id
              and c.amount_cents=p.amount_cents and c.currency=p.currency and c.status in ('paid','refunded','disputed'))))
    ) as paid
    from checkouts x join ranges r using(period)
  ), tally as (
    select r.period,case when r.first_day>c.first_day then jsonb_build_array(
      count(o.user_id),count(o.clicked),count(o.checkout),count(*) filter(where o.paid)
    ) end as levels
    from ranges r cross join coverage c left join outcomes o using(period)
    group by r.period,r.first_day,c.first_day
  )
  select jsonb_object_agg(period,levels) into result from tally;
  return result;
end $$;
create or replace function public.lumen_admin_cockpit_shop_funnel(p_actor uuid,p_from date,p_until date,p_compare boolean)
returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.shop_funnel(p_actor,p_from,p_until,p_compare)
$$;
revoke all on function lumen_cockpit.shop_funnel(uuid,date,date,boolean),
  public.lumen_admin_cockpit_shop_funnel(uuid,date,date,boolean) from public,anon,authenticated,service_role;
grant execute on function lumen_cockpit.shop_funnel(uuid,date,date,boolean),
  public.lumen_admin_cockpit_shop_funnel(uuid,date,date,boolean) to authenticated;

create or replace function lumen_cockpit.players(
  p_actor uuid,p_from date,p_until date,p_query text,p_plan text,p_order text,p_offset integer,p_target uuid,p_internal boolean
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; today date := (now() at time zone 'Europe/Paris')::date;
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_offset is null or p_offset not between 0 and 10000 or length(coalesce(p_query,''))>100
     or p_internal is null or p_plan is null or p_plan not in ('all','free','premium','grant')
     or p_order is null or p_order not in ('recent','name','newest','plan','activity') then
    raise invalid_parameter_value using message='invalid player filter'; end if;

  with accounts as materialized (
    select lu.user_id,p.nickname,u.email::text email,u.created_at,lu.last_seen_at,
           lumen_commands.premium_status(lu.user_id) as premium,
           exists(select 1 from lumen_commands.premium_grants g where g.user_id=lu.user_id and g.revoked_at is null) as granted
    from lumen.users lu join auth.users u on u.id=lu.user_id
    left join lumen.profiles p on p.user_id=lu.user_id
    where (p_target is null or p_target=lu.user_id)
      and (p_target is not null or p_internal or not exists(select 1 from lumen.internal_capabilities c where c.user_id=lu.user_id))
      and (coalesce(btrim(p_query),'')='' or position(lower(btrim(p_query)) in lower(coalesce(p.nickname,'')))>0
        or position(lower(btrim(p_query)) in lower(coalesce(u.email::text,'')))>0 or lu.user_id::text=btrim(p_query))
  ), filtered as (
    select * from accounts a where p_plan='all' or p_plan='grant' and granted
      or p_plan='premium' and premium->>'active'='true' or p_plan='free' and premium->>'active'='false'
  ), selected as materialized (
    select a.* from filtered a
    order by case when p_order='name' then lower(a.nickname) end nulls last,
      case when p_order='newest' then a.created_at end desc nulls last,
      case when p_order='plan' then (a.premium->>'active')::boolean end desc,
      case when p_order='activity' then a.last_seen_at end desc nulls last,
      a.last_seen_at desc nulls last,a.user_id
    offset p_offset limit 26
  ), page as (
    select * from selected limit 25
  ), details as (
    select a.*, facts.data as activity,
      case when p_target is not null then
        jsonb_build_object(
          'days',facts.days,'lastQuest',facts.last_quest,
          'progression',(select count(*) from (
            select q.quest_id from lumen_commands.quest_run_authority q
            where q.user_id=a.user_id and q.projection->>'solved'='true'
            union
            select q.quest_id from lumen.progress p join lumen_commands.quest_rules q on q.legacy_index=p.puzzle_id
            where p.user_id=a.user_id
          ) solved),
          'dailyStarts',(select count(*) from lumen_commands.daily_runs d where d.user_id=a.user_id and d.day>=p_from and d.day<p_until),
          'dailyAbandoned',(select count(*) from lumen_commands.daily_runs d where d.user_id=a.user_id and d.day>=p_from and d.day<p_until and d.status='abandoned'),
          'commerce',(select coalesce(jsonb_object_agg(c.type,c.n),'{}'::jsonb) from (
            select m.type,count(*) n from lumen_commands.commerce_events m where m.user_id=a.user_id
              and m.occurred_at>=p_from::timestamp at time zone 'Europe/Paris'
              and m.occurred_at<p_until::timestamp at time zone 'Europe/Paris'
            group by m.type) c))
      end as detail
    from page a
    cross join lateral (
      with history as materialized (
        select * from lumen_cockpit.campaign(least(p_from,today-30),greatest(p_until,today+1),a.user_id,true)
      ), chosen as (
        select * from history r where r.day>=p_from and r.day<p_until
      )
      select jsonb_build_object(
        'played',(select count(*) from chosen),
        'wins',(select count(*) from chosen where has_win),
        'replays',(select count(*) from chosen where replay),
        'knownReplay',(select count(replay) from chosen),
        'distinct',(select count(distinct quest) from chosen where has_win),
        'minutes',(select round(sum(seconds)::numeric/60,1) from chosen),
        'minutes7',(select round(sum(seconds)::numeric/60,1) from history where day>=today-7 and day<today),
        'minutes30',(select round(sum(seconds)::numeric/60,1) from history where day>=today-30 and day<today),
        'badges',(select sum(badges) from chosen),
        'hints',(select sum(hints) from chosen),
        'errors',(select sum(errors) from chosen),
        'last',(select max(started) from history)) data,
        (select r.quest from history r order by r.started desc,r.quest limit 1) last_quest,
        (select jsonb_agg(jsonb_build_object('day',g.day,'minutes',g.minutes) order by g.day)
         from (select d.day,round(sum(r.seconds)::numeric/60,1) minutes
           from (select today-i as day from generate_series(0,6) i) d
           left join history r using(day) group by d.day) g) days
    ) facts
  )
  select jsonb_build_object(
    'dataStart',(select (min(r.issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs r),
    'canWritePremium',lumen_commands.has_capability(p_actor,'premium_grants_write'),
    'hasMore',(select count(*)>25 from selected),
    'rows',coalesce((select jsonb_agg(to_jsonb(d)) from details d),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create or replace function public.lumen_admin_cockpit_players(
  p_actor uuid,p_from date,p_until date,p_query text default null,p_plan text default 'all',
  p_order text default 'recent',p_offset integer default 0,p_target uuid default null,p_internal boolean default false
) returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.players(p_actor,p_from,p_until,p_query,p_plan,p_order,p_offset,p_target,p_internal)
$$;
revoke all on function lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean),
  public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean),
  public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean) to authenticated;

revoke all on function lumen_cockpit.require_admin(uuid),lumen_cockpit.require_range(date,date),
  lumen_cockpit.campaign(date,date,uuid,boolean),lumen_cockpit.capture_probe()
  from public, anon, authenticated, service_role;

create or replace function lumen_cockpit.gameplay(p_actor uuid,p_from date,p_until date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  return coalesce((select jsonb_agg(to_jsonb(g)) from (
    select c.quest,count(*) attempts,count(*) filter(where c.has_win) wins,
           count(c.seconds) timed,round((percentile_cont(.5) within group (order by c.seconds))::numeric,1) median_seconds,
           count(c.hints) hints_sample,count(*) filter(where c.hints>0) hints,
           count(c.errors) errors_sample,count(*) filter(where c.errors>0) errors
    from lumen_cockpit.campaign(p_from,p_until) c group by c.quest order by count(*) desc,c.quest limit 1000
  ) g),'[]'::jsonb);
end $$;
create or replace function public.lumen_admin_cockpit_gameplay(p_actor uuid,p_from date,p_until date)
returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.gameplay(p_actor,p_from,p_until)
$$;
revoke all on function lumen_cockpit.gameplay(uuid,date,date),public.lumen_admin_cockpit_gameplay(uuid,date,date)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.gameplay(uuid,date,date),public.lumen_admin_cockpit_gameplay(uuid,date,date) to authenticated;

create or replace function lumen_cockpit.store_capacity(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  projection numeric;
begin
  perform lumen_cockpit.require_admin(p_actor);
  if p_consumed is null or p_consumed not between 0 and 1e15 or p_quota is null
     or p_quota<=0 or p_quota>1e15 or (p_cycle_from is null)<>(p_cycle_until is null)
     or (p_cycle_from is not null and (p_cycle_until-p_cycle_from not between 1 and 93
       or today not between p_cycle_from and p_cycle_until))
    then raise invalid_parameter_value using message='invalid capacity reading'; end if;
  if p_recent_usage is not null then
    if p_metric in ('database','storage','auth') or p_recent_usage not between 0 and p_consumed
       or p_cycle_from is null or today-p_cycle_from<7 then
      raise invalid_parameter_value using message='projection requires seven complete days of flow usage'; end if;
    projection := p_consumed+(p_recent_usage/7)*(p_cycle_until-today);
  end if;
  insert into lumen_cockpit.capacity(metric,scope,consumed,quota,projected,unit,read_at,cycle_from,cycle_until)
  values(p_metric,p_scope,p_consumed,p_quota,projection,p_unit,clock_timestamp(),p_cycle_from,p_cycle_until)
  on conflict (metric) do update set scope=excluded.scope,consumed=excluded.consumed,quota=excluded.quota,
    projected=excluded.projected,unit=excluded.unit,read_at=excluded.read_at,cycle_from=excluded.cycle_from,cycle_until=excluded.cycle_until;
  return lumen_cockpit.capacity_read(p_actor);
end $$;
create or replace function public.lumen_admin_cockpit_store_capacity(
  p_actor uuid,p_metric text,p_scope text,p_consumed numeric,p_quota numeric,p_recent_usage numeric,
  p_unit text,p_cycle_from date,p_cycle_until date
) returns jsonb language sql security invoker set search_path='' as $$
  select lumen_cockpit.store_capacity(p_actor,p_metric,p_scope,p_consumed,p_quota,p_recent_usage,p_unit,p_cycle_from,p_cycle_until)
$$;
revoke all on function lumen_cockpit.store_capacity(uuid,text,text,numeric,numeric,numeric,text,date,date),
  public.lumen_admin_cockpit_store_capacity(uuid,text,text,numeric,numeric,numeric,text,date,date)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.store_capacity(uuid,text,text,numeric,numeric,numeric,text,date,date),
  public.lumen_admin_cockpit_store_capacity(uuid,text,text,numeric,numeric,numeric,text,date,date) to authenticated;
-- The existing grants journal already erases target rows. This also nulls the actor
-- when the operator's Lumen account is erased independently of shared Auth.
create or replace function lumen_cockpit.erase_operator_reference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update lumen_commands.premium_grant_events set actor_id=null where actor_id=old.user_id;
  return old;
end $$;
revoke all on function lumen_cockpit.erase_operator_reference() from public,anon,authenticated,service_role;
drop trigger if exists cockpit_erase_operator_reference on lumen.users;
create trigger cockpit_erase_operator_reference before delete on lumen.users
for each row execute function lumen_cockpit.erase_operator_reference();

do $$begin
  if to_regprocedure('lumen_privacy.policy_before_cockpit_1213()') is null then
    alter function lumen_privacy.policy() rename to policy_before_cockpit_1213;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_cockpit_1213() p
  union all values
    ('lumen_cockpit','probe_history',null,null,null,'retain-rule'),
    ('lumen_cockpit','capacity',null,null,null,'retain-rule');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_cockpit_1213()
  from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;
