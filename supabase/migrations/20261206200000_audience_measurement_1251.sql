-- #1251 (owner decision of 06/12/2026, after the #1209 audit): audience measurement
-- exempt from consent, three collections. Contract: docs/ANALYTICS_1251.md.
--
-- * P1 · attempt_started / attempt_abandoned, already instrumented, accepted by
--   lumen_track_event when marked basis=audience: signed-in accounts only, closed list
--   of properties, one row per account, event and attempt (unique partial index),
--   ≤ 400 rows per account and 24 h, kept 13 months then purged by the writes.
--   anonymous_id keeps the device identifier, as for every analytics row, so that
--   the erasure review (verified actors) is unchanged.
--   The historical (opt-in) path of lumen_track_event is unchanged.
-- * P2 · lumen_commands.attempt_closures: one row per non-won attempt (abandoned or
--   replaced), idempotent on (account, attempt), client closing time verified
--   (≤ 30 days old, not in the future), ≤ 10 per call and 300 per account and 24 h,
--   kept 13 months. Carried by lumen_track_screens, no new call.
-- * P3 · platform (web, android_app, ios_pwa) on lumen_commands.screen_views, part of
--   the key; rows written before are 'unknown'. Screen counters stay 90 days, now
--   purged for every account (bounded), not only for the account that writes.
-- * Read only through lumen_admin_audience_1251 (analytics_cockpit capability,
--   aggregates, no account identifier). Erased and exported with the account.
begin;

-- P1 ---------------------------------------------------------------------------
create unique index if not exists analytics_events_audience_once_idx
 on lumen.analytics_events(user_id,event_name,(properties->>'attempt_id'))
 where properties->>'basis'='audience';
create index if not exists analytics_events_audience_age_idx
 on lumen.analytics_events(occurred_at) where properties->>'basis'='audience';

create or replace function public.lumen_track_event(
 p_anonymous_id text,p_event_name text,p_session_id text,p_puzzle_id integer default null,p_properties jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path=''
as $$
declare me uuid:=auth.uid(); v_props jsonb;
begin
 if jsonb_typeof(p_properties)='object' and p_properties->>'basis'='audience' then
  -- #1251: never a guest, never another event, never an unbounded payload.
  if me is null or p_event_name not in ('attempt_started','attempt_abandoned')
   or coalesce(p_properties->>'attempt_id','') !~ '^[A-Za-z0-9._:-]{1,80}$'
   or coalesce(p_properties->>'platform','') not in ('web','android_app','ios_pwa')
   or pg_column_size(p_properties)>2048
   or coalesce(length(p_session_id),0) not between 8 and 100
   or coalesce(length(p_anonymous_id),0) not between 8 and 100
   or (p_puzzle_id is not null and p_puzzle_id not between 1 and 10000) then return;end if;
  select jsonb_object_agg(key,value) into v_props from jsonb_each(p_properties)
   where key in ('basis','platform','traffic_type','qa_mode','attempt_id','attempt_mode','entry_point','reason',
    'stable_quest_id','quest_ordinal','grid_revision','active_seconds','reset_count','assistance_used',
    'mistake_committed','app_version')
    and jsonb_typeof(value) in ('string','number','boolean') and length(value::text)<=82;
  if (select count(*) from lumen.analytics_events e where e.user_id=me
      and e.occurred_at>clock_timestamp()-interval '24 hours' and e.properties->>'basis'='audience')>=400 then return;end if;
  insert into lumen.analytics_events(user_id,anonymous_id,event_name,puzzle_id,session_id,properties)
  values(me,p_anonymous_id,p_event_name,p_puzzle_id,p_session_id,v_props)
  on conflict (user_id,event_name,(properties->>'attempt_id')) where properties->>'basis'='audience' do nothing;
  delete from lumen.analytics_events e where e.ctid in (select x.ctid from lumen.analytics_events x
   where x.properties->>'basis'='audience' and x.occurred_at<clock_timestamp()-interval '13 months' limit 100);
  return;
 end if;
 if length(p_anonymous_id) between 8 and 100
    and length(p_session_id) between 8 and 100
    and length(p_event_name) between 2 and 80
    and p_event_name = any(array[
      'session_start','app_opened','puzzle_start','puzzle_complete','tutorial_complete',
      'attempt_started','attempt_run_started','attempt_reset','attempt_completed','attempt_abandoned',
      'hint_used','verify_used','guided_intervention','auto_marking_enabled',
      'referral_visit','share_result','pwa_install_offer','pwa_install_choice','pwa_install_later','pwa_installed',
      'push_offer','push_choice','campaign_completed','account_signin_success','account_signin_failure','feedback_submitted'
    ])
    and (p_puzzle_id is null or p_puzzle_id between 1 and 10000)
 then
   insert into lumen.analytics_events(user_id,anonymous_id,event_name,puzzle_id,session_id,properties)
   values(me,p_anonymous_id,p_event_name,p_puzzle_id,p_session_id,coalesce(p_properties,'{}'::jsonb));
 end if;
end $$;
revoke all on function public.lumen_track_event(text,text,text,integer,jsonb) from public;
grant execute on function public.lumen_track_event(text,text,text,integer,jsonb) to anon,authenticated,service_role;

-- P2 ---------------------------------------------------------------------------
create table if not exists lumen_commands.attempt_closures(
 user_id uuid not null references auth.users(id) on delete cascade,
 attempt_id text not null check (attempt_id ~ '^[A-Za-z0-9._:-]{1,80}$'),
 quest_id text check (quest_id ~ '^[A-Za-z0-9._:-]{1,80}$'),
 kind text not null check (kind in ('new','replay')),
 outcome text not null check (outcome in ('abandoned','replaced')),
 active_seconds integer check (active_seconds between 0 and 21600),
 hints smallint not null default 0 check (hints between 0 and 999),
 verifies smallint not null default 0 check (verifies between 0 and 999),
 guided smallint not null default 0 check (guided between 0 and 999),
 mistake boolean not null default false,
 platform text not null check (platform in ('web','android_app','ios_pwa')),
 app_version text check (length(app_version) between 1 and 40),
 closed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(user_id,attempt_id)
);
create index if not exists attempt_closures_closed_idx on lumen_commands.attempt_closures(closed_at);
alter table lumen_commands.attempt_closures enable row level security;
revoke all on lumen_commands.attempt_closures from public,anon,authenticated;

-- P3 ---------------------------------------------------------------------------
alter table lumen_commands.screen_views add column if not exists platform text not null default 'unknown'
 check (platform in ('unknown','web','android_app','ios_pwa'));
do $$begin
 if not exists(select 1 from pg_constraint c where c.conrelid='lumen_commands.screen_views'::regclass and c.contype='p'
  and (select array_agg(a.attname::text order by a.attname) from pg_attribute a where a.attrelid=c.conrelid and a.attnum=any(c.conkey))
   =array['day','platform','previous','screen','user_id']) then
  execute (select format('alter table lumen_commands.screen_views drop constraint %I',conname)
   from pg_constraint where conrelid='lumen_commands.screen_views'::regclass and contype='p');
  alter table lumen_commands.screen_views add primary key(user_id,day,screen,previous,platform);
 end if;
end $$;

-- One entry point for both: the screen counters (#1078) and, with them, the closures.
-- The (batch, views) call of #1078 keeps working through the defaults.
drop function if exists public.lumen_track_screens(text,jsonb);
create or replace function public.lumen_track_screens(p_batch_id text,p_views jsonb,p_platform text default null,p_closures jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 e jsonb; v_day date; v_count integer; v_room integer; accepted integer:=0; skipped integer:=0;
 v_platform text:=case when p_platform in ('web','android_app','ios_pwa') then p_platform else 'unknown' end;
 v_closed timestamptz; v_closures_room integer; closed integer:=0; closed_skipped integer:=0;
begin
 if me is null then raise exception using errcode='42501',message='authentication_required';end if;
 if p_batch_id is null or p_batch_id !~ '^[A-Za-z0-9._:-]{8,80}$'
  or jsonb_typeof(coalesce(p_views,'null'::jsonb))<>'array' or jsonb_array_length(p_views)>20
  or (p_closures is not null and (jsonb_typeof(p_closures)<>'array' or jsonb_array_length(p_closures)>10)) then
  raise exception using errcode='22023',message='screen_batch_invalid';end if;
 perform pg_advisory_xact_lock(1078,hashtext(me::text));
 -- Closures first: idempotent on their own key, whatever happened to the batch.
 if jsonb_array_length(coalesce(p_closures,'[]'::jsonb))>0 then
  select 300-count(*) into v_closures_room from lumen_commands.attempt_closures
   where user_id=me and recorded_at>clock_timestamp()-interval '24 hours';
  for e in select value from jsonb_array_elements(p_closures) loop
   begin v_closed:=(e->>'closed_at')::timestamptz;exception when others then v_closed:=null;end;
   if v_closed is null or v_closed>clock_timestamp()+interval '10 minutes' or v_closed<clock_timestamp()-interval '30 days'
    or v_closures_room<1 or jsonb_typeof(e)<>'object' then closed_skipped:=closed_skipped+1;continue;end if;
   begin
    insert into lumen_commands.attempt_closures(user_id,attempt_id,quest_id,kind,outcome,active_seconds,hints,verifies,guided,mistake,platform,app_version,closed_at)
    values(me,e->>'attempt_id',e->>'quest_id',e->>'kind',e->>'outcome',
     case when e->>'active_seconds' ~ '^[0-9]{1,5}$' then (e->>'active_seconds')::integer end,
     case when e->>'hints' ~ '^[0-9]{1,3}$' then (e->>'hints')::smallint else 0 end,
     case when e->>'verifies' ~ '^[0-9]{1,3}$' then (e->>'verifies')::smallint else 0 end,
     case when e->>'guided' ~ '^[0-9]{1,3}$' then (e->>'guided')::smallint else 0 end,
     coalesce(e->>'mistake','false')='true',
     coalesce(e->>'platform',case when v_platform='unknown' then 'web' else v_platform end),
     nullif(left(coalesce(e->>'version',''),40),''),v_closed)
    on conflict (user_id,attempt_id) do nothing;
    if found then closed:=closed+1;v_closures_room:=v_closures_room-1;end if;
   exception when check_violation or not_null_violation then closed_skipped:=closed_skipped+1;
   end;
  end loop;
 end if;
 insert into lumen_commands.screen_view_batches(user_id,batch_id) values(me,p_batch_id) on conflict do nothing;
 if not found then return jsonb_build_object('accepted',0,'skipped',0,'duplicate',true,'closed',closed,'closedSkipped',closed_skipped);end if;
 for e in select value from jsonb_array_elements(p_views) loop
  begin v_day:=(e->>'day')::date;exception when others then v_day:=null;end;
  v_count:=case when e->>'count' ~ '^[0-9]{1,3}$' then (e->>'count')::integer end;
  if v_day is null or v_day>v_today or v_day<v_today-7 or v_count is null or v_count<1 then skipped:=skipped+1;continue;end if;
  select 500-coalesce(sum(views),0) into v_room from lumen_commands.screen_views where user_id=me and day=v_day;
  v_count:=least(v_count,v_room);
  if v_count<1 then skipped:=skipped+1;continue;end if;
  begin
   insert into lumen_commands.screen_views(user_id,day,screen,previous,platform,views)
   values(me,v_day,e->>'screen',coalesce(nullif(e->>'previous',''),'none'),v_platform,v_count)
   on conflict (user_id,day,screen,previous,platform)
   do update set views=lumen_commands.screen_views.views+excluded.views,updated_at=clock_timestamp();
   accepted:=accepted+1;
  exception when check_violation or not_null_violation then skipped:=skipped+1;
  end;
 end loop;
 delete from lumen_commands.screen_views where user_id=me and day<v_today-90;
 delete from lumen_commands.screen_view_batches where user_id=me and recorded_at<clock_timestamp()-interval '8 days';
 -- Bounded purges for every account (indexes on day and closed_at): retention holds
 -- for accounts that no longer play.
 delete from lumen_commands.screen_views s where s.ctid in (select x.ctid from lumen_commands.screen_views x where x.day<v_today-90 limit 200);
 delete from lumen_commands.attempt_closures c where c.ctid in (select x.ctid from lumen_commands.attempt_closures x
  where x.closed_at<clock_timestamp()-interval '13 months' limit 200);
 return jsonb_build_object('accepted',accepted,'skipped',skipped,'duplicate',false,'closed',closed,'closedSkipped',closed_skipped);
end $$;
revoke all on function public.lumen_track_screens(text,jsonb,text,jsonb) from public,anon;
grant execute on function public.lumen_track_screens(text,jsonb,text,jsonb) to authenticated;

-- Privacy: closures are erased and exported with the account (#1030 chain pattern).
-- analytics_events and screen_views are already in the policy.
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_audience_1251()') is null then
  alter function lumen_privacy.policy() rename to policy_before_audience_1251;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_audience_1251()
 union all values ('lumen_commands','attempt_closures','user_id',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_audience_1251() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

-- Aggregated reading (no account identifier). Internal accounts excluded by default.
create or replace function public.lumen_admin_audience_1251(p_days integer default 30,p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_out jsonb; v_from timestamptz; v_day date;
begin
 if not lumen_commands.has_capability(auth.uid(),'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_days is null or p_days not between 1 and 90 or p_include_internal is null then
  raise exception using errcode='22023',message='invalid_parameter_value';end if;
 v_from:=clock_timestamp()-make_interval(days=>p_days);
 v_day:=(clock_timestamp() at time zone 'Europe/Paris')::date-(p_days-1);
 with ext as (select distinct user_id from lumen.internal_capabilities),
 ev as (select e.event_name,e.properties->>'platform' platform,e.user_id from lumen.analytics_events e
  where e.properties->>'basis'='audience' and e.occurred_at>=v_from
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=e.user_id))),
 cl as (select c.* from lumen_commands.attempt_closures c where c.closed_at>=v_from
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=c.user_id))),
 sv as (select s.* from lumen_commands.screen_views s where s.day>=v_day
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=s.user_id)))
 select jsonb_build_object('days',p_days,'includeInternal',p_include_internal,
  'measuredSince',jsonb_build_object(
   'events',(select min(occurred_at) from lumen.analytics_events where properties->>'basis'='audience'),
   'closures',(select min(recorded_at) from lumen_commands.attempt_closures),
   'platforms',(select min(day) from lumen_commands.screen_views where platform<>'unknown')),
  'events',coalesce((select jsonb_agg(jsonb_build_object('event',z.event_name,'platform',z.platform,'events',z.n,'players',z.p) order by z.event_name,z.platform)
   from (select event_name,platform,count(*) n,count(distinct user_id) p from ev group by 1,2) z),'[]'::jsonb),
  'closures',coalesce((select jsonb_agg(jsonb_build_object('outcome',z.outcome,'kind',z.kind,'platform',z.platform,'attempts',z.n,'players',z.p,
    'medianActiveSeconds',z.med,'withHint',z.wh,'withMistake',z.wm) order by z.outcome,z.kind,z.platform)
   from (select outcome,kind,platform,count(*) n,count(distinct user_id) p,
    percentile_cont(.5) within group(order by active_seconds) med,
    count(*) filter(where hints>0) wh,count(*) filter(where mistake) wm from cl group by 1,2,3) z),'[]'::jsonb),
  'screens',coalesce((select jsonb_agg(jsonb_build_object('platform',z.platform,'openers',z.p,'views',z.v) order by z.platform)
   from (select platform,count(distinct user_id) p,sum(views) v from sv group by 1) z),'[]'::jsonb)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_audience_1251(integer,boolean) from public,anon;
grant execute on function public.lumen_admin_audience_1251(integer,boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
