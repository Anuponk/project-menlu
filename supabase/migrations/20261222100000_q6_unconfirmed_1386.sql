begin;
-- #1386. Roll back by restoring the #1360 function definition.
-- Aggregated reading. Cohort: guest journeys whose quest 6 was won in the last p_days
-- days (1–30); each step counts when observed within p_window_hours (24 or 168) after
-- that win. No identifier leaves the function. Journeys merged into an internal account
-- are excluded unless p_include_internal.
create or replace function public.lumen_admin_signup_funnel_1360(
 p_days integer default 30, p_window_hours integer default 168, p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_since timestamptz; v_out jsonb; v_now timestamptz := clock_timestamp();
begin
 if not lumen_commands.has_capability(auth.uid(), 'analytics_cockpit') then
  raise exception using errcode = '42501', message = 'analytics_cockpit capability required'; end if;
 if p_days is null or p_days not between 1 and 30 or p_window_hours is null or p_window_hours not in (24, 168)
    or p_include_internal is null then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 select min(first_at) into v_since from lumen_commands.signup_funnel;
 with q6 as (
  select r.user_id journey, min(r.recorded_at) q6_at
  from lumen_commands.legacy_receipts r join auth.users u on u.id = r.user_id
  where coalesce(u.is_anonymous, false) and r.request->>'questId' = 'base-q006'
  group by r.user_id
  having min(r.recorded_at) >= v_now - make_interval(days => p_days)
 ), j as (
  select q6.*, q6.q6_at + make_interval(hours => p_window_hours) until_at,
   (v_since is not null and q6.q6_at >= v_since)
    or exists(select 1 from lumen_commands.signup_funnel f where f.journey = q6.journey) instrumented,
   m.account, m.merged_at,
   case when m.account is null then null
        when a.created_at is not null and g.created_at is not null and a.created_at >= g.created_at then 'new'
        else 'existing' end account_kind,
   a.email_confirmed_at is not null confirmed
  from q6
  join auth.users g on g.id = q6.journey
  left join lumen_commands.guest_merges m on m.guest = q6.journey
  left join auth.users a on a.id = m.account
 ), kept as (
  select * from j
  where p_include_internal or j.account is null
   or not exists(select 1 from lumen.internal_capabilities c where c.user_id = j.account)
 ), steps as (
  select k.journey, f.step, f.detail
  from kept k join lumen_commands.signup_funnel f on f.journey = k.journey
  where k.instrumented and f.first_at <= k.until_at
 ), q7 as (
  select k.journey, min(rr.started_at) q7_at
  from kept k join lumen_commands.ranking_runs rr on rr.user_id = k.account
   and rr.quest_id not in ('base-q001','base-q002','base-q003','base-q004','base-q005','base-q006')
  where k.account is not null and rr.started_at >= k.q6_at
  group by k.journey
 ), per as (
  select k.journey, k.instrumented, k.until_at,
   k.merged_at is not null and k.merged_at <= k.until_at merged,
   case when k.merged_at <= k.until_at then k.account_kind end account_kind,
   k.merged_at <= k.until_at and k.confirmed confirmed,
   q7.q7_at is not null and q7.q7_at <= k.until_at entered_q7,
   case when k.merged_at <= k.until_at then extract(epoch from k.merged_at - k.q6_at) / 60 end to_merge,
   case when q7.q7_at <= k.until_at then extract(epoch from q7.q7_at - k.q6_at) / 60 end to_q7
  from kept k left join q7 on q7.journey = k.journey
 )
 select jsonb_build_object(
  'days', p_days, 'windowHours', p_window_hours, 'includeInternal', p_include_internal,
  'measuredSince', v_since,
  -- Separate from every receipt-based denominator, even when internal rows
  -- are requested. Never infer test status for an unidentified device.
  'q6Unconfirmed', (
   select count(*) from lumen_commands.signup_funnel f
   join auth.users u on u.id = f.journey and u.is_anonymous
   left join lumen_commands.guest_merges m on m.guest = f.journey
   where f.step = 'invite_shown' and f.detail = 'quest_milestone'
    and f.first_at between v_now - make_interval(days => p_days) and v_now - interval '1 hour'
    and not exists(select 1 from lumen.internal_capabilities c where c.user_id in (f.journey, m.account))
    and not exists(select 1 from lumen_commands.legacy_receipts r
                   where r.user_id = f.journey and r.request->>'questId' = 'base-q006')
  ),
  'cohort', (select count(*) from per),
  'instrumented', (select count(*) from per where instrumented),
  'notInstrumented', (select count(*) from per where not instrumented),
  'windowOpen', (select count(*) from per where until_at > v_now),
  'steps', coalesce((select jsonb_object_agg(step, n) from (
    select step, count(distinct journey) n from steps group by step) s), '{}'::jsonb),
  'requests', coalesce((select jsonb_object_agg(detail, n) from (
    select detail, count(distinct journey) n from steps where step = 'request_sent' group by detail) s), '{}'::jsonb),
  'results', coalesce((select jsonb_object_agg(detail, n) from (
    select detail, count(distinct journey) n from steps where step = 'request_result' group by detail) s), '{}'::jsonb),
  'merged', (select count(*) from per where merged),
  'mergedNew', (select count(*) from per where account_kind = 'new'),
  'mergedExisting', (select count(*) from per where account_kind = 'existing'),
  'confirmed', (select count(*) from per where confirmed),
  'enteredQ7', (select count(*) from per where entered_q7),
  'pendingConfirmation', (select count(distinct s.journey) from steps s join per p using (journey)
    where s.step = 'request_result' and s.detail = 'pending_confirmation' and not p.merged),
  'medianMinutesToMerge', (select round(percentile_cont(0.5) within group (order by to_merge)::numeric, 1) from per where to_merge is not null),
  'medianMinutesToQ7', (select round(percentile_cont(0.5) within group (order by to_q7)::numeric, 1) from per where to_q7 is not null)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_signup_funnel_1360(integer, integer, boolean) from public, anon;
grant execute on function public.lumen_admin_signup_funnel_1360(integer, integer, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
