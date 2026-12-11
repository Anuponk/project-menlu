-- #1078 (owner decision of 01/12/2026, « voie A »): which screens signed-in players
-- open, measured in Supabase. Contract: docs/ANALYTICS_1078.md.
--
-- * A counter, not a timeline: one row per account, Europe/Paris day, screen and
--   previous screen, incremented. No timestamp of a visit, no session, no order
--   beyond « came from ». Volume is bounded by the number of combinations, whatever
--   the activity.
-- * Closed list of screens. The shop is not one of them: its openings are already
--   measured by the #1044 journal (commerce_events) and are not counted twice.
-- * Written only by lumen_track_screens: batched (≤ 20 counters), idempotent (client
--   batch identifier, a resent batch counts once), bounded (500 views per account and
--   day), self-purging (90 days). An invalid item is skipped; the game is never refused.
-- * Read only by lumen_admin_screen_adoption: analytics_cockpit capability checked on
--   the server, aggregates only, no account identifier.
-- * Signed-in accounts only (guests are not measured). Erased with the account.
begin;

create table if not exists lumen_commands.screen_views(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 screen text not null check (screen in ('play','sky','constellation','challenges','rankings','social','account')),
 previous text not null check (previous in ('none','play','sky','constellation','challenges','rankings','social','account')),
 views integer not null check (views between 1 and 500),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(user_id,day,screen,previous)
);
create index if not exists screen_views_day_idx on lumen_commands.screen_views(day);
alter table lumen_commands.screen_views enable row level security;
revoke all on lumen_commands.screen_views from public,anon,authenticated;

-- Batch identifiers already applied (idempotence of a resent batch); kept 8 days,
-- one day more than the oldest day a client may still report.
create table if not exists lumen_commands.screen_view_batches(
 user_id uuid not null references auth.users(id) on delete cascade,
 batch_id text not null check (batch_id ~ '^[A-Za-z0-9._:-]{8,80}$'),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(user_id,batch_id)
);
alter table lumen_commands.screen_view_batches enable row level security;
revoke all on lumen_commands.screen_view_batches from public,anon,authenticated;

create or replace function public.lumen_track_screens(p_batch_id text,p_views jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 e jsonb; v_day date; v_count integer; v_room integer; accepted integer:=0; skipped integer:=0;
begin
 if me is null then raise exception using errcode='42501',message='authentication_required';end if;
 if p_batch_id is null or p_batch_id !~ '^[A-Za-z0-9._:-]{8,80}$'
  or jsonb_typeof(coalesce(p_views,'null'::jsonb))<>'array' or jsonb_array_length(p_views)>20 then
  raise exception using errcode='22023',message='screen_batch_invalid';end if;
 perform pg_advisory_xact_lock(1078,hashtext(me::text));
 insert into lumen_commands.screen_view_batches(user_id,batch_id) values(me,p_batch_id) on conflict do nothing;
 if not found then return jsonb_build_object('accepted',0,'skipped',0,'duplicate',true);end if;
 for e in select value from jsonb_array_elements(p_views) loop
  begin v_day:=(e->>'day')::date;exception when others then v_day:=null;end;
  v_count:=case when e->>'count' ~ '^[0-9]{1,3}$' then (e->>'count')::integer end;
  if v_day is null or v_day>v_today or v_day<v_today-7 or v_count is null or v_count<1 then skipped:=skipped+1;continue;end if;
  select 500-coalesce(sum(views),0) into v_room from lumen_commands.screen_views where user_id=me and day=v_day;
  v_count:=least(v_count,v_room);
  if v_count<1 then skipped:=skipped+1;continue;end if;
  begin
   insert into lumen_commands.screen_views(user_id,day,screen,previous,views)
   values(me,v_day,e->>'screen',coalesce(nullif(e->>'previous',''),'none'),v_count)
   on conflict (user_id,day,screen,previous)
   do update set views=lumen_commands.screen_views.views+excluded.views,updated_at=clock_timestamp();
   accepted:=accepted+1;
  exception when check_violation or not_null_violation then skipped:=skipped+1;
  end;
 end loop;
 delete from lumen_commands.screen_views where user_id=me and day<v_today-90;
 delete from lumen_commands.screen_view_batches where user_id=me and recorded_at<clock_timestamp()-interval '8 days';
 return jsonb_build_object('accepted',accepted,'skipped',skipped,'duplicate',false);
end $$;
revoke all on function public.lumen_track_screens(text,jsonb) from public,anon;
grant execute on function public.lumen_track_screens(text,jsonb) to authenticated;

-- Privacy: both tables are erased with the account (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_screen_views_1078()') is null then
  alter function lumen_privacy.policy() rename to policy_before_screen_views_1078;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_screen_views_1078()
 union all values ('lumen_commands','screen_views','user_id',null::text,null::text,'delete'),
  ('lumen_commands','screen_view_batches','user_id',null,null,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_screen_views_1078() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

-- Adoption of the screens, aggregated. « Openers » opened Lumen (at least one screen
-- counted); « players » started at least one quest attempt (ranking_runs, #1044).
-- A day before the first counter is « not covered » (null), never 0.
create or replace function public.lumen_admin_screen_adoption(p_days integer default 30,p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_out jsonb; v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date; v_from date; v_first date;
begin
 if not lumen_commands.has_capability(auth.uid(),'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_days is null or p_days not between 1 and 90 or p_include_internal is null then
  raise exception using errcode='22023',message='invalid_parameter_value';end if;
 v_from:=v_today-(p_days-1);
 select min(day) into v_first from lumen_commands.screen_views;
 with ext as (select distinct user_id from lumen.internal_capabilities),
 sv as (select s.* from lumen_commands.screen_views s where s.day between v_from and v_today
  and (p_include_internal or not exists(select 1 from ext where ext.user_id=s.user_id))),
 openers as (select count(distinct user_id) n from sv),
 players as (select count(distinct r.user_id) n from lumen_commands.ranking_runs r
  where r.issued_at>=(greatest(v_from,coalesce(v_first,v_today+1))::timestamp at time zone 'Europe/Paris') and r.issued_at<lumen_commands.paris_day_end(v_today)
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=r.user_id))),
 per_user as (select user_id,bool_and(screen='play') only_play from sv group by 1)
 select jsonb_build_object(
  'source','screen_views + ranking_runs','timeZone','Europe/Paris','days',p_days,'from',v_from,'today',v_today,
  'includeInternal',p_include_internal,'viewsStart',v_first,
  'openers',(select n from openers),
  'players',case when v_first is null or v_first>v_today then null else (select n from players) end,
  'playOnly',(select count(*) from per_user where only_play),
  'screens',coalesce((select jsonb_agg(jsonb_build_object('screen',z.screen,'visitors',z.visitors,'views',z.views,'visitorDays',z.visitor_days) order by z.visitors desc,z.views desc,z.screen)
   from (select screen,count(distinct user_id) visitors,sum(views) views,count(distinct (user_id,day)) visitor_days from sv group by 1) z),'[]'::jsonb),
  'transitions',coalesce((select jsonb_agg(jsonb_build_object('from',z.previous,'to',z.screen,'views',z.views,'visitors',z.visitors) order by z.views desc,z.previous,z.screen)
   from (select previous,screen,sum(views) views,count(distinct user_id) visitors from sv where previous<>'none' group by 1,2) z),'[]'::jsonb),
  'daily',(select jsonb_agg(jsonb_build_object('day',dd::date,'covered',v_first is not null and dd::date>=v_first,'current',dd::date=v_today,
    'openers',case when v_first is not null and dd::date>=v_first then (select count(distinct user_id) from sv where day=dd::date) end,
    'views',case when v_first is not null and dd::date>=v_first then coalesce((select sum(views) from sv where day=dd::date),0) end) order by dd)
   from generate_series(v_from,v_today,interval '1 day') dd)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_screen_adoption(integer,boolean) from public,anon;
grant execute on function public.lumen_admin_screen_adoption(integer,boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
