-- #1036 · Analytics › Acquisition & engagement › Notifications et rétention.
-- One aggregate read for the cockpit, reserved to accounts with the capability
-- `analytics_cockpit`. Additive and reversible (drop the function): it creates no
-- table, writes nothing and adds no measurement. It only counts what the daily
-- reminder (#1032, #1034) and the game already keep:
--   push_preferences        consent in force and its date (the date of a past
--                           deactivation is not kept);
--   push_devices            devices registered today (a removed device leaves no trace);
--   push_daily_dispatches   one line per device and Daily Challenge day, kept 7 days;
--   victory receipts and daily_runs   days on which an account played.
-- Sent means handed to the push service: nothing here says received or opened.
-- No account identifier leaves the function.
begin;

create or replace function public.lumen_admin_push_retention(p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_out jsonb; v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 v_since timestamptz:=((v_today-181)::timestamp at time zone 'Europe/Paris');
begin
 if not lumen_commands.has_capability(auth.uid(),'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_include_internal is null then
  raise exception using errcode='22023',message='invalid_parameter_value';end if;
 with ext as (select distinct user_id from lumen.internal_capabilities),
 scope as (select p.user_id,p.revision,p.daily_consented_at is not null as enabled,
   (p.daily_consented_at at time zone 'Europe/Paris')::date as d
  from lumen_commands.push_preferences p
  where p_include_internal or not exists(select 1 from ext where ext.user_id=p.user_id)),
 -- Cohort: accounts whose reminder is on today, dated by the day they turned it on.
 cohort as (select user_id,d from scope where enabled and d>=v_today-180),
 act as (select c.user_id,(c.recorded_at at time zone 'Europe/Paris')::date as day
   from lumen_commands.canonical_receipts c where c.recorded_at>=v_since
  union select l.user_id,(l.recorded_at at time zone 'Europe/Paris')::date
   from lumen_commands.legacy_receipts l where l.recorded_at>=v_since
  union select r.user_id,(r.started_at at time zone 'Europe/Paris')::date
   from lumen_commands.daily_runs r where r.started_at>=v_since),
 -- Reference: accounts that played on a day when a cohort account turned the reminder
 -- on, and whose own reminder is off. One line per account and such day.
 reference as (select distinct a.user_id,a.day as d from act a
  where a.day in (select d from cohort)
   and not exists(select 1 from lumen_commands.push_preferences p where p.user_id=a.user_id and p.daily_consented_at is not null)
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=a.user_id))),
 steps(n) as (values(1),(7),(30)),
 -- A return is counted only once day D+n is over in Paris.
 kept as (select 'cohort' as grp,c.d,s.n,
    count(*) filter(where c.d+s.n<v_today) as eligible,
    count(*) filter(where c.d+s.n<v_today and exists(select 1 from act a where a.user_id=c.user_id and a.day=c.d+s.n)) as returned
   from cohort c cross join steps s group by c.d,s.n
  union all select 'reference',c.d,s.n,
    count(*) filter(where c.d+s.n<v_today),
    count(*) filter(where c.d+s.n<v_today and exists(select 1 from act a where a.user_id=c.user_id and a.day=c.d+s.n))
   from reference c cross join steps s group by c.d,s.n),
 disp as (select x.* from lumen_commands.push_daily_dispatches x
  where p_include_internal or not exists(select 1 from ext where ext.user_id=x.user_id)),
 dev as (select x.user_id from lumen_commands.push_devices x
  where p_include_internal or not exists(select 1 from ext where ext.user_id=x.user_id)),
 -- An account and a finished day with at least one reminder sent. The reminder is
 -- only prepared for an account that has not started that day's challenge.
 weeks as (select date_trunc('week',d::timestamp)::date as week,count(*) as accounts from cohort group by 1),
 reminded as (select distinct user_id,challenge_day from disp where state='sent' and challenge_day<v_today)
 select jsonb_build_object(
  'source','push_preferences + push_devices + push_daily_dispatches + receipts + daily_runs',
  'timeZone','Europe/Paris','today',v_today,'includeInternal',p_include_internal,
  'accounts',jsonb_build_object(
   'enabled',(select count(*) from scope where enabled),
   'disabled',(select count(*) from scope where not enabled and revision>0),
   'devices',(select count(*) from dev),
   'withDevice',(select count(distinct user_id) from dev)),
  'dispatch',jsonb_build_object(
   'keptDays',7,'from',(select min(challenge_day) from disp),'to',(select max(challenge_day) from disp),
   'sent',(select count(*) from disp where state='sent'),
   'skipped',(select count(*) from disp where state='skipped'),
   'failed',(select count(*) from disp where state in ('expired','rejected')),
   'ambiguous',(select count(*) from disp where state='ambiguous'),
   'pending',(select count(*) from disp where state in ('reserved','dispatching')),
   'reminded',(select count(*) from reminded),
   'participated',(select count(*) from reminded m where exists(
     select 1 from lumen_commands.daily_runs r where r.user_id=m.user_id and r.day=m.challenge_day and not r.catchup))),
  'retention',(select jsonb_agg(jsonb_build_object('n',s.n,
    'eligible',coalesce((select sum(k.eligible) from kept k where k.grp='cohort' and k.n=s.n),0),
    'returned',coalesce((select sum(k.returned) from kept k where k.grp='cohort' and k.n=s.n),0),
    'referenceEligible',coalesce((select sum(k.eligible) from kept k where k.grp='reference' and k.n=s.n),0),
    'referenceReturned',coalesce((select sum(k.returned) from kept k where k.grp='reference' and k.n=s.n),0)) order by s.n) from steps s),
  'cohorts',coalesce((select jsonb_agg(jsonb_build_object('week',w.week,'accounts',w.accounts,
    'steps',(select jsonb_agg(jsonb_build_object('n',s.n,
      'eligible',coalesce((select sum(k.eligible) from kept k where k.grp='cohort' and k.n=s.n and date_trunc('week',k.d::timestamp)::date=w.week),0),
      'returned',coalesce((select sum(k.returned) from kept k where k.grp='cohort' and k.n=s.n and date_trunc('week',k.d::timestamp)::date=w.week),0)) order by s.n) from steps s)) order by w.week desc)
   from weeks w),'[]'::jsonb)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_push_retention(boolean) from public,anon;
grant execute on function public.lumen_admin_push_retention(boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
