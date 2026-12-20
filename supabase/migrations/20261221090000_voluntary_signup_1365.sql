-- #1365 + #1360: the account is no longer required after quest 6; the guest journey is
-- measured as a voluntary conversion. Contract: docs/ANALYTICS_1360.md (§7).
--
-- * Two new steps of the guest's own session (lumen_signup_funnel_step): the invitation
--   shown and « Continuer à jouer », each with its source; the sign-up / sign-in choice
--   now carries where it was asked from (provenance). Closed lists, as before; the
--   steps of #1360 (wall_shown, empty categories) stay accepted.
-- * lumen_admin_voluntary_signup_1365(p_days, p_include_internal): aggregates only, for
--   the cockpit. The cohorts of guests who won quest 6 before and after the first
--   invitation ever shown (the wall's removal) are compared on the same p_days: Q6 → Q7
--   with or without an account, voluntary conversion and its source, quests played
--   before signing up, return at D+1 / D+7, invitations seen and declined (never an
--   abandon of the game), technical errors. Unique active players: a guest merged into
--   an account counts once, as that account.
-- * Additive: a check constraint widened, one function replaced, one added. No row is
--   read or rewritten by the migration. Rollback: restore the previous constraint and
--   detail function (20261220090000), drop the new function; the client ignores refusals.
begin;

alter table lumen_commands.signup_funnel drop constraint if exists signup_funnel_step;
alter table lumen_commands.signup_funnel add constraint signup_funnel_step check (step in (
 'wall_shown','invite_shown','invite_continue','cta_signup','cta_signin','method_email','method_google',
 'request_sent','request_result','resend','closed'));

-- Steps and categories accepted (closed lists); anything else is false, never an error.
create or replace function lumen_commands.signup_funnel_detail_ok(p_step text, p_detail text)
returns boolean language sql immutable set search_path = '' as $$
 select case p_step
  when 'request_sent' then p_detail in ('email_signup','email_signin','google')
  when 'request_result' then p_detail in ('pending_confirmation','connected','invalid_email','password',
   'rate_limited','unavailable','signup_failed','signin_failed','unreachable')
  when 'wall_shown' then p_detail in ('','quest_milestone')
  when 'invite_shown' then p_detail in ('quest_milestone','constellation','sky_banner','ranking','daily','social','premium','menu')
  when 'invite_continue' then p_detail in ('quest_milestone','constellation','sky_banner','ranking','daily','social','premium','menu')
  when 'cta_signup' then p_detail in ('','quest_milestone','constellation','sky_banner','ranking','daily','social','premium','menu')
  when 'cta_signin' then p_detail in ('','quest_milestone','constellation','sky_banner','ranking','daily','social','premium','menu')
  when 'method_email' then p_detail = ''
  when 'method_google' then p_detail = ''
  when 'resend' then p_detail = ''
  when 'closed' then p_detail = ''
  else false
 end
$$;

create or replace function public.lumen_admin_voluntary_signup_1365(
 p_days integer default 14, p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 v_now timestamptz := clock_timestamp();
 v_today date := (clock_timestamp() at time zone 'Europe/Paris')::date;
 v_split timestamptz;
 v_before_from timestamptz;
 v_after_from timestamptz;
 v_out jsonb;
begin
 if not lumen_commands.has_capability(auth.uid(), 'analytics_cockpit') then
  raise exception using errcode = '42501', message = 'analytics_cockpit capability required'; end if;
 if p_days is null or p_days not between 1 and 30 or p_include_internal is null then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 -- The strategy changed with the first invitation ever shown (the wall was removed).
 select min(f.first_at) into v_split from lumen_commands.signup_funnel f where f.step = 'invite_shown';
 -- Same length on both sides: the p_days before the change, the last p_days after it.
 v_before_from := coalesce(v_split, v_now) - make_interval(days => p_days);
 v_after_from := greatest(v_split, v_now - make_interval(days => p_days));
 with q6 as (
  select r.user_id guest, min(r.recorded_at) q6_at
  from lumen_commands.legacy_receipts r join auth.users u on u.id = r.user_id
  where coalesce(u.is_anonymous, false) and r.request->>'questId' = 'base-q006'
  group by r.user_id
  having min(r.recorded_at) >= v_before_from
 ), j as (
  select q6.guest, q6.q6_at, m.account, m.merged_at,
   case when v_split is not null and q6.q6_at >= v_split then 'after' else 'before' end period,
   (q6.q6_at at time zone 'Europe/Paris')::date day0,
   case when m.account is null then null
        when a.created_at >= g.created_at then 'new' else 'existing' end account_kind
  from q6
  join auth.users g on g.id = q6.guest
  left join lumen_commands.guest_merges m on m.guest = q6.guest
  left join auth.users a on a.id = m.account
  where (v_split is null or q6.q6_at < v_split or q6.q6_at >= v_after_from)
   and (p_include_internal or m.account is null
    or not exists(select 1 from lumen.internal_capabilities c where c.user_id = m.account))
 ), runs as (
  -- The attempts of the person: as a guest, then as the account it was merged into.
  select j.guest, rr.quest_id, rr.started_at, rr.user_id = j.guest as as_guest
  from j join lumen_commands.ranking_runs rr
   on rr.user_id = j.guest or (j.account is not null and rr.user_id = j.account)
  where rr.started_at >= j.q6_at - interval '30 days'
 ), per as (
  select j.*,
   j.q6_at + interval '7 days' > v_now window_open,
   j.merged_at is not null and j.merged_at <= j.q6_at + interval '7 days' merged7,
   (select min(x.started_at) from runs x where x.guest = j.guest and x.started_at >= j.q6_at
     and x.quest_id not in ('base-q001','base-q002','base-q003','base-q004','base-q005','base-q006')) q7_at,
   exists(select 1 from runs x where x.guest = j.guest and x.as_guest and x.started_at >= j.q6_at
     and x.started_at <= j.q6_at + interval '7 days'
     and x.quest_id not in ('base-q001','base-q002','base-q003','base-q004','base-q005','base-q006')) q7_guest,
   j.day0 + 1 < v_today d1_due,
   exists(select 1 from runs x where x.guest = j.guest and (x.started_at at time zone 'Europe/Paris')::date = j.day0 + 1) d1,
   j.day0 + 7 < v_today d7_due,
   exists(select 1 from runs x where x.guest = j.guest and (x.started_at at time zone 'Europe/Paris')::date = j.day0 + 7) d7,
   case when j.merged_at is not null then (select count(distinct x.quest_id) from runs x
     where x.guest = j.guest and x.as_guest and x.started_at < j.merged_at) end quests_before,
   case when j.merged_at is null then null else coalesce((select f.detail from lumen_commands.signup_funnel f
     where f.journey = j.guest and f.step in ('cta_signup','cta_signin') and f.detail <> '' and f.last_at <= j.merged_at
     order by f.last_at desc limit 1), 'unknown') end source
  from j
 ), period as (
  select p.period,
   jsonb_build_object(
    'cohort', count(*),
    'windowOpen', count(*) filter (where p.window_open),
    'enteredQ7', count(*) filter (where p.q7_at <= p.q6_at + interval '7 days'),
    'enteredQ7Guest', count(*) filter (where p.q7_guest),
    'merged', count(*) filter (where p.merged7),
    'mergedNew', count(*) filter (where p.merged7 and p.account_kind = 'new'),
    'mergedExisting', count(*) filter (where p.merged7 and p.account_kind = 'existing'),
    'd1Due', count(*) filter (where p.d1_due),
    'd1Returned', count(*) filter (where p.d1_due and p.d1),
    'd7Due', count(*) filter (where p.d7_due),
    'd7Returned', count(*) filter (where p.d7_due and p.d7),
    'medianQuestsBeforeSignup', (select percentile_cont(0.5) within group (order by x.quests_before)
      from per x where x.period = p.period and x.quests_before is not null),
    'sources', coalesce((select jsonb_object_agg(s.source, s.n) from (select x.source, count(*) n from per x
      where x.period = p.period and x.merged7 group by x.source) s), '{}'::jsonb),
    'invitesShown', coalesce((select jsonb_object_agg(s.detail, s.n) from (select f.detail, count(distinct f.journey) n
      from lumen_commands.signup_funnel f join per x on x.guest = f.journey and x.period = p.period
      where f.step = 'invite_shown' group by f.detail) s), '{}'::jsonb),
    'invitesContinued', coalesce((select jsonb_object_agg(s.detail, s.n) from (select f.detail, count(distinct f.journey) n
      from lumen_commands.signup_funnel f join per x on x.guest = f.journey and x.period = p.period
      where f.step = 'invite_continue' group by f.detail) s), '{}'::jsonb),
    'errors', coalesce((select jsonb_object_agg(s.detail, s.n) from (select f.detail, count(distinct f.journey) n
      from lumen_commands.signup_funnel f join per x on x.guest = f.journey and x.period = p.period
      where f.step = 'request_result'
       and f.detail in ('unreachable','unavailable','signup_failed','signin_failed','rate_limited')
      group by f.detail) s), '{}'::jsonb)
   ) body
  from per p group by p.period
 ), active as (
  -- Unique active players of the last p_days: a merged guest is its account.
  select (rr.started_at at time zone 'Europe/Paris')::date as on_day,
   case when coalesce(u.is_anonymous, false) then coalesce(m.account, rr.user_id) else rr.user_id end person,
   coalesce(u.is_anonymous, false) and m.account is null guest
  from lumen_commands.ranking_runs rr
  join auth.users u on u.id = rr.user_id
  left join lumen_commands.guest_merges m on m.guest = rr.user_id
  where rr.started_at >= v_now - make_interval(days => p_days)
 ), active_kept as (
  select * from active a
  where p_include_internal or not exists(select 1 from lumen.internal_capabilities c where c.user_id = a.person)
 )
 select jsonb_build_object(
  'days', p_days, 'includeInternal', p_include_internal, 'split', v_split, 'windowDays', 7,
  'beforeFrom', v_before_from, 'afterFrom', v_after_from,
  'before', coalesce((select body from period where period = 'before'), '{}'::jsonb),
  'after', coalesce((select body from period where period = 'after'), '{}'::jsonb),
  'active', jsonb_build_object(
   'total', (select count(distinct person) from active_kept),
   'guests', (select count(distinct person) from active_kept where guest),
   'accounts', (select count(distinct person) from active_kept where not guest),
   'daily', coalesce((select jsonb_agg(jsonb_build_object('day', d.on_day, 'guests', d.guests, 'accounts', d.accounts) order by d.on_day)
     from (select on_day, count(distinct person) filter (where guest) guests, count(distinct person) filter (where not guest) accounts
       from active_kept group by on_day) d), '[]'::jsonb))
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_voluntary_signup_1365(integer, boolean) from public, anon;
grant execute on function public.lumen_admin_voluntary_signup_1365(integer, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
