-- #1360: the funnel from the quest 6 account wall to quest 7, measured per guest journey.
-- Contract: docs/ANALYTICS_1360.md (fourth collection of the #1251 audience measurement).
--
-- * The journey is the guest's anonymous Auth identity (auth.uid() of a guest session):
--   stable, pseudonymous, impossible to forge from the client. No e-mail, token, IP or
--   free text is ever stored; a step carries at most a short category from a closed list.
-- * Client steps (lumen_signup_funnel_step, guest sessions only): wall shown, sign-up or
--   sign-in chosen, e-mail or Google chosen, request sent, sanitised result, confirmation
--   resent, wall closed. One row per journey × step × detail: first and last time and a
--   bounded count (reload, retry), ≤ 40 rows per journey.
-- * Server steps are read, never written here: the Q6 win (legacy receipt), the merge
--   receipt (guest_merges), the account (new or existing, confirmed) and its first ranked
--   run beyond the wall (any quest other than the six discovery quests, after the Q6 win:
--   quest 7 in the campaign order, whatever its id). A missing step is « not observed », never « failed ».
-- * Read only through lumen_admin_signup_funnel_1360 (analytics_cockpit capability,
--   aggregates, no identifier). A journey with no step whose Q6 came before the first step
--   ever recorded is counted apart (« not instrumented »), never as an abandon. A guest claimed by an account
--   is erased 30 days later (#1294 purge), so the read covers 30 days of cohorts at most.
-- * Erased and exported with the guest identity (lumen_privacy.policy()), kept 13 months
--   at most (bounded purge on each write).
begin;

create table if not exists lumen_commands.signup_funnel (
 journey uuid not null references auth.users(id) on delete cascade,
 step text not null,
 detail text not null default '',
 first_at timestamptz not null default clock_timestamp(),
 last_at timestamptz not null default clock_timestamp(),
 hits integer not null default 1,
 primary key (journey, step, detail),
 constraint signup_funnel_step check (step in (
  'wall_shown','cta_signup','cta_signin','method_email','method_google',
  'request_sent','request_result','resend','closed')),
 constraint signup_funnel_detail check (detail ~ '^[a-z_]{0,32}$'),
 constraint signup_funnel_hits check (hits between 1 and 1000)
);
create index if not exists signup_funnel_first_idx on lumen_commands.signup_funnel(first_at);
alter table lumen_commands.signup_funnel enable row level security;
revoke all on table lumen_commands.signup_funnel from public, anon, authenticated;
comment on table lumen_commands.signup_funnel is
 '#1360 steps of a guest journey at the account wall (audience measurement, docs/ANALYTICS_1360.md). Erased with the guest identity; 13 months at most.';

-- Steps and details accepted (closed lists); anything else is false, never an error.
create or replace function lumen_commands.signup_funnel_detail_ok(p_step text, p_detail text)
returns boolean language sql immutable set search_path = '' as $$
 select case p_step
  when 'request_sent' then p_detail in ('email_signup','email_signin','google')
  when 'request_result' then p_detail in ('pending_confirmation','connected','invalid_email','password',
   'rate_limited','unavailable','signup_failed','signin_failed','unreachable')
  when 'wall_shown' then p_detail in ('','quest_milestone')
  when 'cta_signup' then p_detail = ''
  when 'cta_signin' then p_detail = ''
  when 'method_email' then p_detail = ''
  when 'method_google' then p_detail = ''
  when 'resend' then p_detail = ''
  when 'closed' then p_detail = ''
  else false
 end
$$;

-- A step of the current guest journey. Never refuses the game: anything outside the
-- contract (account session, unknown step or detail, too many rows) is ignored.
create or replace function public.lumen_signup_funnel_step(p_step text, p_detail text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); v_detail text := coalesce(p_detail, '');
begin
 if me is null or not lumen_commands.session_is_anonymous() then return; end if;
 if p_step is null or not lumen_commands.signup_funnel_detail_ok(p_step, v_detail) then return; end if;
 if not exists(select 1 from lumen_commands.signup_funnel f where f.journey = me and f.step = p_step and f.detail = v_detail)
    and (select count(*) from lumen_commands.signup_funnel f where f.journey = me) >= 40 then return; end if;
 insert into lumen_commands.signup_funnel(journey, step, detail) values (me, p_step, v_detail)
 on conflict (journey, step, detail) do update
  set last_at = clock_timestamp(), hits = least(lumen_commands.signup_funnel.hits + 1, 1000);
 -- Bounded purge for every journey: 13 months at most, even for guests who left.
 delete from lumen_commands.signup_funnel f where f.ctid in (select x.ctid from lumen_commands.signup_funnel x
  where x.first_at < clock_timestamp() - interval '13 months' limit 100);
end $$;
revoke all on function public.lumen_signup_funnel_step(text, text) from public, anon;
grant execute on function public.lumen_signup_funnel_step(text, text) to authenticated;

-- Privacy: steps are erased and exported with the guest identity (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_signup_funnel_1360()') is null then
  alter function lumen_privacy.policy() rename to policy_before_signup_funnel_1360;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_signup_funnel_1360()
 union all values ('lumen_commands','signup_funnel','journey',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(), lumen_privacy.policy_before_signup_funnel_1360()
 from public, anon, authenticated, service_role;
select lumen_privacy.install_guards();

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
