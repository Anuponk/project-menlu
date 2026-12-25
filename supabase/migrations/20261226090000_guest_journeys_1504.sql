-- #1504: where and in which circumstances a guest stops playing.
-- Contract: docs/ANALYTICS_1504.md (fifth collection of the #1251 audience measurement).
--
-- * Two bounded tables keyed by the guest's anonymous Auth identity: one row per journey
--   (last known state) and one row per attempt (final or last known state). The client
--   keeps the state on the device and sends it in one call when the app goes to the
--   background or an attempt ends, never per gesture. Closed lists and counters only: no
--   e-mail, IP, user agent, device identifier, address or free text.
-- * lumen_guest_journey_sync: guest sessions only, idempotent (a client revision per row:
--   a resent or late call never overwrites a newer state), times corrected by the device
--   clock offset, ≤ 10 attempts per call, ≤ 400 per guest.
-- * Two admin reads (analytics_cockpit): the list with the quest funnel and the returns,
--   and the timeline of one journey. The cause of a stop is only stated when it was
--   observed; everything else, and everything before this measurement, is « unknown ».
-- * Erased and exported with the guest identity, kept 13 months at most (guest identities
--   themselves are erased earlier by the #1294 purge).
-- * Additive: no existing row is read for writing or rewritten. Rollback: drop the three
--   public functions; the client ignores the refusal.
begin;

create table if not exists lumen_commands.guest_journeys (
 guest uuid primary key references auth.users(id) on delete cascade,
 rev integer not null,
 entry text not null default 'unknown',
 shown_at timestamptz,
 first_action_at timestamptz,
 last_screen text,
 last_action text,
 last_signal text not null,
 last_at timestamptz not null,
 platform text not null,
 version text,
 pending smallint not null default 0,
 failures smallint not null default 0,
 error text,
 error_at timestamptz,
 days date[] not null default '{}',
 received_at timestamptz not null default clock_timestamp(),
 constraint guest_journeys_lists check (
  rev between 1 and 1000000
  and entry in ('direct','install','play','share','invite','challenge','daily','mini_puzzle','campaign','referral','unknown')
  and last_signal in ('start','background','resume','switch','error','end','action')
  and platform in ('web','android_app','ios_pwa')
  and version ~ '^[A-Za-z0-9._+-]{1,40}$'
  and pending between 0 and 999 and failures between 0 and 999
  and error in ('script','resource','storage','session','sync')
  and cardinality(days) <= 60),
 constraint guest_journeys_places check (
  last_screen in ('play','sky','constellation','challenges','rankings','social','account','victory','invitation')
  and last_action in ('open','start','board','hint','verify','guided','mistake','reset','pause','win','abandon',
   'invite_shown','invite_continue','signup'))
);
create index if not exists guest_journeys_last_idx on lumen_commands.guest_journeys(last_at);

create table if not exists lumen_commands.guest_attempts (
 guest uuid not null references auth.users(id) on delete cascade,
 attempt_id text not null,
 rev integer not null,
 quest_id text not null,
 kind text not null,
 started_at timestamptz not null,
 outcome text not null,
 last_signal text not null,
 last_at timestamptz not null,
 seconds integer not null default 0,
 hints smallint not null default 0,
 verifies smallint not null default 0,
 guided smallint not null default 0,
 resets smallint not null default 0,
 mistake boolean not null default false,
 backgrounds smallint not null default 0,
 resumes smallint not null default 0,
 screen text,
 action text,
 error text,
 error_open boolean not null default false,
 platform text not null,
 version text,
 primary key (guest, attempt_id),
 constraint guest_attempts_lists check (
  attempt_id ~ '^[A-Za-z0-9._:-]{1,80}$' and quest_id ~ '^[A-Za-z0-9._:-]{1,80}$'
  and rev between 1 and 1000000
  and kind in ('new','replay','challenge')
  and outcome in ('open','won','abandoned','replaced')
  and last_signal in ('start','background','resume','switch','error','end')
  and platform in ('web','android_app','ios_pwa')
  and version ~ '^[A-Za-z0-9._+-]{1,40}$'
  and error in ('script','resource','storage','session','sync')),
 constraint guest_attempts_places check (
  screen in ('play','sky','constellation','challenges','rankings','social','account','victory','invitation')
  and action in ('open','start','board','hint','verify','guided','mistake','reset','pause','win','abandon',
   'invite_shown','invite_continue','signup')),
 constraint guest_attempts_counts check (
  seconds between 0 and 21600 and hints between 0 and 999 and verifies between 0 and 999
  and guided between 0 and 999 and resets between 0 and 999
  and backgrounds between 0 and 999 and resumes between 0 and 999)
);
create index if not exists guest_attempts_last_idx on lumen_commands.guest_attempts(last_at);
alter table lumen_commands.guest_journeys enable row level security;
alter table lumen_commands.guest_attempts enable row level security;
revoke all on table lumen_commands.guest_journeys, lumen_commands.guest_attempts from public, anon, authenticated;
comment on table lumen_commands.guest_journeys is
 '#1504 last known state of a guest journey (audience measurement, docs/ANALYTICS_1504.md). Erased with the guest identity; 13 months at most.';
comment on table lumen_commands.guest_attempts is
 '#1504 state of each attempt of a guest (audience measurement, docs/ANALYTICS_1504.md). Erased with the guest identity; 13 months at most.';

-- The state of the current guest. Anything but a guest session is ignored; a payload out
-- of the contract is refused as a whole (22023), which the client drops.
create or replace function public.lumen_guest_journey_sync(p_journey jsonb, p_attempts jsonb, p_sent_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
 me uuid := auth.uid();
 v_now timestamptz := clock_timestamp();
 v_shift interval;
 v_count integer;
begin
 if me is null or not lumen_commands.session_is_anonymous() then return false; end if;
 if p_sent_at is null or jsonb_typeof(p_journey) is distinct from 'object'
  or jsonb_typeof(p_attempts) is distinct from 'array' or jsonb_array_length(p_attempts) > 10
  or pg_column_size(p_journey) > 4096 or pg_column_size(p_attempts) > 16384 then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 -- The device clock may be wrong: every time is shifted by its distance to the server.
 v_shift := v_now - p_sent_at;
 begin
  insert into lumen_commands.guest_journeys as j(guest, rev, entry, shown_at, first_action_at, last_screen, last_action,
   last_signal, last_at, platform, version, pending, failures, error, error_at, days, received_at)
  select me, x.rev, coalesce(x.entry, 'unknown'), least(x.shown_at + v_shift, v_now), least(x.first_action_at + v_shift, v_now),
   x.screen, x.action, x.signal, least(x.last_at + v_shift, v_now), x.platform, x.version, coalesce(x.pending, 0),
   coalesce(x.failures, 0), x.error, least(x.error_at + v_shift, v_now),
   coalesce((select array_agg(distinct d order by d) from (select unnest(x.days) d) s
     where d between (v_now at time zone 'Europe/Paris')::date - 40 and (v_now at time zone 'Europe/Paris')::date), '{}'), v_now
  from jsonb_to_record(p_journey) as x(rev integer, entry text, shown_at timestamptz, first_action_at timestamptz, screen text,
   action text, signal text, last_at timestamptz, platform text, version text, pending integer, failures integer, error text,
   error_at timestamptz, days date[])
  on conflict (guest) do update set rev = excluded.rev,
   entry = case when j.entry = 'unknown' then excluded.entry else j.entry end,
   shown_at = least(j.shown_at, excluded.shown_at), first_action_at = least(j.first_action_at, excluded.first_action_at),
   last_screen = excluded.last_screen, last_action = excluded.last_action, last_signal = excluded.last_signal,
   last_at = greatest(j.last_at, excluded.last_at), platform = excluded.platform, version = excluded.version,
   pending = excluded.pending, failures = excluded.failures, error = coalesce(excluded.error, j.error),
   error_at = coalesce(excluded.error_at, j.error_at), received_at = excluded.received_at,
   days = (select array_agg(d order by d) from (select distinct d from unnest(j.days || excluded.days) d order by d desc limit 60) s)
  where excluded.rev > j.rev;
  select count(*) into v_count from lumen_commands.guest_attempts a where a.guest = me;
  insert into lumen_commands.guest_attempts as a(guest, attempt_id, rev, quest_id, kind, started_at, outcome, last_signal, last_at,
   seconds, hints, verifies, guided, resets, mistake, backgrounds, resumes, screen, action, error, error_open, platform, version)
  select distinct on (x.id) me, x.id, x.rev, x.quest, x.kind, least(x.started_at + v_shift, v_now), x.outcome, x.signal,
   least(x.last_at + v_shift, v_now), coalesce(x.seconds, 0), coalesce(x.hints, 0), coalesce(x.verifies, 0), coalesce(x.guided, 0),
   coalesce(x.resets, 0), coalesce(x.mistake, false), coalesce(x.backgrounds, 0), coalesce(x.resumes, 0), x.screen, x.action,
   x.error, coalesce(x.error_open, false), x.platform, x.version
  from jsonb_to_recordset(p_attempts) as x(id text, rev integer, quest text, kind text, started_at timestamptz, outcome text,
   signal text, last_at timestamptz, seconds integer, hints integer, verifies integer, guided integer, resets integer,
   mistake boolean, backgrounds integer, resumes integer, screen text, action text, error text, error_open boolean,
   platform text, version text)
  where v_count < 400 or exists(select 1 from lumen_commands.guest_attempts k where k.guest = me and k.attempt_id = x.id)
  order by x.id, x.rev desc
  on conflict (guest, attempt_id) do update set rev = excluded.rev, outcome = excluded.outcome,
   last_signal = excluded.last_signal, last_at = greatest(a.last_at, excluded.last_at), seconds = greatest(a.seconds, excluded.seconds),
   hints = excluded.hints, verifies = excluded.verifies, guided = excluded.guided, resets = excluded.resets,
   mistake = excluded.mistake, backgrounds = excluded.backgrounds, resumes = excluded.resumes, screen = excluded.screen,
   action = excluded.action, error = excluded.error, error_open = excluded.error_open, platform = excluded.platform,
   version = excluded.version
  -- A closed attempt stays closed.
  where excluded.rev > a.rev and (a.outcome = 'open' or excluded.outcome <> 'open');
 exception when check_violation or not_null_violation or data_exception then
  raise exception using errcode = '22023', message = 'invalid_parameter_value';
 end;
 -- Bounded purge: 13 months at most.
 delete from lumen_commands.guest_attempts a where a.ctid in (select y.ctid from lumen_commands.guest_attempts y
  where y.last_at < v_now - interval '13 months' limit 100);
 delete from lumen_commands.guest_journeys j where j.ctid in (select y.ctid from lumen_commands.guest_journeys y
  where y.last_at < v_now - interval '13 months' limit 100);
 return true;
end $$;
revoke all on function public.lumen_guest_journey_sync(jsonb, jsonb, timestamptz) from public, anon;
grant execute on function public.lumen_guest_journey_sync(jsonb, jsonb, timestamptz) to authenticated;

-- Privacy: erased and exported with the guest identity (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_guest_journeys_1504()') is null then
  alter function lumen_privacy.policy() rename to policy_before_guest_journeys_1504;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_guest_journeys_1504()
 union all values ('lumen_commands','guest_journeys','guest',null::text,null::text,'delete'),
  ('lumen_commands','guest_attempts','guest',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(), lumen_privacy.policy_before_guest_journeys_1504()
 from public, anon, authenticated, service_role;
select lumen_privacy.install_guards();

-- Every attempt of the guests created since p_from (or of one guest): the registered runs
-- and wins of the server completed by the journal of the device, once per attempt; after a
-- merge, the later attempts of the account belong to the same person.
--
-- cause, only what was observed, in this order: won (server receipt) · won_unconfirmed (won
-- on the device, no receipt) · abandoned (the player confirmed it) · replaced (another game
-- took its place) · in_progress (seen less than 30 minutes ago) · technical (an error, and
-- no action after it) · interrupted (left in the background, never back) · unknown.
create or replace function lumen_commands.guest_attempt_rows(p_from timestamptz, p_guest uuid default null)
returns table(guest uuid, as_guest boolean, attempt_id text, quest_id text, kind text, started_at timestamptz, last_at timestamptz,
 cause text, observed boolean, seconds integer, hints integer, verifies integer, guided integer, resets integer, mistake boolean,
 backgrounds integer, resumes integer, screen text, action text, error text, platform text, version text, registered_at timestamptz,
 won_at timestamptz)
language sql stable security definer set search_path = '' as $$
 with g as (
  select u.id guest, m.account, m.merged_at
  from auth.users u left join lumen_commands.guest_merges m on m.guest = u.id
  where coalesce(u.is_anonymous, false) and u.created_at >= p_from and (p_guest is null or u.id = p_guest)
 ), who as (
  select guest, guest as owner, true as_guest, '-infinity'::timestamptz since from g
  union all select guest, account, false, merged_at from g where account is not null
 ), runs as (
  select w.guest, bool_or(w.as_guest) as_guest, regexp_replace(r.operation_id, '-reset-[0-9]+$', '') aid, min(r.quest_id) quest_id,
   min(r.started_at) started_at, min(r.issued_at) registered_at, bool_or(r.result is not null) finished
  from who w join lumen_commands.ranking_runs r on r.user_id = w.owner and r.started_at >= w.since
  group by 1, 3
 ), wins as (
  select w.guest, bool_or(w.as_guest) as_guest, regexp_replace(c.operation_id, '-reset-[0-9]+$', '') aid, min(c.quest_id) quest_id, min(c.recorded_at) won_at
  from who w cross join lateral (
   select l.operation_id, l.request->>'questId' quest_id, l.recorded_at from lumen_commands.legacy_receipts l
    where l.user_id = w.owner and l.recorded_at >= w.since
   union all
   select k.operation_id, k.request->>'questId', k.recorded_at from lumen_commands.canonical_receipts k
    where k.user_id = w.owner and k.recorded_at >= w.since) c
  where c.quest_id is not null
  group by 1, 3
 ), journal as (
  select a.* from g join lumen_commands.guest_attempts a on a.guest = g.guest
 ), ids as (
  select guest, aid, bool_or(as_guest) as_guest from (
   select guest, aid, as_guest from runs union all select guest, aid, as_guest from wins
   union all select guest, attempt_id, true from journal) s group by guest, aid
 ), joined as (
  select i.guest, i.as_guest, i.aid, coalesce(j.quest_id, r.quest_id, w.quest_id) quest_id, coalesce(j.kind, 'unknown') kind,
   coalesce(j.started_at, r.started_at, w.won_at) started_at,
   greatest(j.last_at, r.started_at, w.won_at) last_at, w.won_at, r.registered_at, coalesce(r.finished, false) finished, j.outcome,
   j.last_signal, j.attempt_id is not null observed, j.seconds, j.hints, j.verifies, j.guided, j.resets, j.mistake, j.backgrounds,
   j.resumes, j.screen, j.action, j.error, coalesce(j.error_open, false) error_open, j.platform, j.version
  from ids i
  left join runs r on r.guest = i.guest and r.aid = i.aid
  left join wins w on w.guest = i.guest and w.aid = i.aid
  left join journal j on j.guest = i.guest and j.attempt_id = i.aid
 )
 select x.guest, x.as_guest, x.aid, x.quest_id, x.kind, x.started_at, x.last_at,
  case when x.won_at is not null or x.finished then 'won'
   when x.outcome = 'won' then 'won_unconfirmed'
   when x.outcome = 'abandoned' then 'abandoned'
   when x.outcome = 'replaced' then 'replaced'
   when x.last_at > clock_timestamp() - interval '30 minutes' then 'in_progress'
   when x.error_open then 'technical'
   when x.last_signal = 'background' then 'interrupted'
   when x.last_signal = 'switch' then 'replaced'
   else 'unknown' end,
  x.observed, x.seconds, x.hints::integer, x.verifies::integer, x.guided::integer, x.resets::integer, x.mistake,
  x.backgrounds::integer, x.resumes::integer, x.screen, x.action, x.error, x.platform, x.version, x.registered_at, x.won_at
 from joined x
$$;
revoke all on function lumen_commands.guest_attempt_rows(timestamptz, uuid) from public, anon, authenticated, service_role;

-- One row per temporary profile created since p_from: identity (temporary pseudonym),
-- last known attempt, returns. « suspect » is a probable automated test, never deleted nor
-- certain: a single attempt on another quest than the first one, no win, no invitation and
-- no journal (the game no longer opens a guest session in an automated browser, #1503).
create or replace function lumen_commands.guest_journey_rows(p_from timestamptz, p_guest uuid default null)
returns table(guest uuid, body jsonb, internal boolean, suspect boolean, quiet boolean, day0 date, active_days date[],
 last_quest text, last_cause text)
language sql stable security definer set search_path = '' as $$
 with a as materialized (
  select * from lumen_commands.guest_attempt_rows(p_from, p_guest)
 ), g as (
  select u.id guest, u.created_at, m.account, m.merged_at,
   case when m.account is null then null when acc.created_at >= u.created_at then 'new' else 'existing' end account_kind
  from auth.users u
  left join lumen_commands.guest_merges m on m.guest = u.id
  left join auth.users acc on acc.id = m.account
  where coalesce(u.is_anonymous, false) and u.created_at >= p_from and (p_guest is null or u.id = p_guest)
   and (exists(select 1 from lumen_commands.guest_journeys j where j.guest = u.id) or lumen_commands.guest_identity_known(u.id))
 ), sums as (
  select a.guest, count(*) attempts, count(*) filter (where a.cause = 'won') wins,
   count(*) filter (where a.cause = 'won_unconfirmed') unconfirmed, count(*) filter (where a.cause = 'abandoned') abandons,
   count(distinct a.quest_id) quests, count(distinct a.quest_id) filter (where a.cause = 'won') quests_won,
   sum(a.seconds) seconds, sum(a.hints) hints, sum(a.verifies) verifies, sum(a.guided) guided,
   count(*) filter (where a.mistake) mistakes, max(a.last_at) last_at, min(a.quest_id) only_quest
  from a group by a.guest
 ), last as (
  select distinct on (a.guest) a.guest, a.quest_id, a.cause, a.started_at from a order by a.guest, a.started_at desc, a.attempt_id
 ), days as (
  select d.guest, array_agg(distinct d.on_day order by d.on_day) list from (
   select a.guest, (a.started_at at time zone 'Europe/Paris')::date on_day from a
   union all select a.guest, (a.last_at at time zone 'Europe/Paris')::date from a
   union all select j.guest, unnest(j.days) from lumen_commands.guest_journeys j join g on g.guest = j.guest) d
  group by d.guest
 ), invites as (
  select f.journey guest, count(*) filter (where f.step = 'invite_shown') shown, count(*) filter (where f.step = 'invite_continue') continued,
   bool_or(f.step in ('cta_signup','cta_signin')) asked,
   bool_or(f.step = 'request_result' and f.detail = 'pending_confirmation') waiting
  from lumen_commands.signup_funnel f join g on g.guest = f.journey group by f.journey
 )
 select g.guest,
  jsonb_build_object('id', g.guest, 'name', p.nickname, 'createdAt', g.created_at, 'entry', j.entry, 'shownAt', j.shown_at,
   'firstActionAt', j.first_action_at, 'platform', j.platform, 'version', j.version, 'measured', j.guest is not null,
   'lastScreen', j.last_screen, 'lastAction', j.last_action, 'lastSignal', j.last_signal, 'error', j.error, 'errorAt', j.error_at,
   'pending', j.pending, 'failures', j.failures, 'lastAt', greatest(j.last_at, s.last_at, g.created_at),
   'attempts', coalesce(s.attempts, 0), 'wins', coalesce(s.wins, 0), 'unconfirmed', coalesce(s.unconfirmed, 0),
   'abandons', coalesce(s.abandons, 0), 'quests', coalesce(s.quests, 0), 'questsWon', coalesce(s.quests_won, 0),
   'seconds', s.seconds, 'hints', s.hints, 'verifies', s.verifies, 'guided', s.guided, 'mistakes', s.mistakes,
   'lastQuest', l.quest_id, 'cause', coalesce(l.cause, 'none'),
   'invitesShown', coalesce(i.shown, 0), 'invitesContinued', coalesce(i.continued, 0), 'signupAsked', coalesce(i.asked, false),
   'signupWaiting', coalesce(i.waiting, false) and g.account is null, 'merged', g.account_kind, 'mergedAt', g.merged_at),
  g.account is not null and exists(select 1 from lumen.internal_capabilities c where c.user_id = g.account),
  j.guest is null and g.account is null and coalesce(s.attempts, 0) = 1 and coalesce(s.wins, 0) = 0
   and s.only_quest <> 'base-q001' and i.guest is null and g.created_at < clock_timestamp() - interval '1 hour',
  greatest(j.last_at, s.last_at, g.created_at) < clock_timestamp() - interval '24 hours',
  (g.created_at at time zone 'Europe/Paris')::date, coalesce(d.list, '{}'), l.quest_id, coalesce(l.cause, 'none')
 from g
 left join lumen_commands.guest_journeys j on j.guest = g.guest
 left join lumen.profiles p on p.user_id = g.guest
 left join sums s on s.guest = g.guest
 left join last l on l.guest = g.guest
 left join days d on d.guest = g.guest
 left join invites i on i.guest = g.guest
$$;
revoke all on function lumen_commands.guest_journey_rows(timestamptz, uuid) from public, anon, authenticated, service_role;

create or replace function public.lumen_admin_guest_journeys_1504(
 p_days integer default 14, p_include_internal boolean default false, p_include_suspect boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 v_today date := (clock_timestamp() at time zone 'Europe/Paris')::date;
 v_from timestamptz;
 v_out jsonb;
begin
 if not lumen_commands.has_capability(auth.uid(), 'analytics_cockpit') then
  raise exception using errcode = '42501', message = 'analytics_cockpit capability required'; end if;
 if p_days is null or p_days not between 1 and 30 or p_include_internal is null or p_include_suspect is null then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 v_from := (v_today - (p_days - 1))::timestamp at time zone 'Europe/Paris';
 with every_one as materialized (
  select * from lumen_commands.guest_journey_rows(v_from)
 ), kept as (
  select * from every_one e where (p_include_internal or not e.internal) and (p_include_suspect or not e.suspect)
 ), a as materialized (
  select r.* from lumen_commands.guest_attempt_rows(v_from) r join kept k on k.guest = r.guest
  where r.kind <> 'challenge'
 ), per_quest as (
  select a.quest_id, count(distinct a.guest) started, count(distinct a.guest) filter (where a.cause in ('won','won_unconfirmed')) won,
   count(distinct a.guest) filter (where a.cause = 'abandoned') abandoned, count(*) attempts,
   percentile_cont(0.5) within group (order by a.seconds) filter (where a.seconds is not null) median_seconds,
   sum(a.hints) hints, count(*) filter (where a.mistake) mistakes, count(*) filter (where a.observed) observed
  from a group by a.quest_id
 ), stops as (
  -- Quiet for 24 hours: the last known point, which is not an abandon by itself.
  select k.last_quest quest_id, k.last_cause cause, count(*) n from kept k
  where k.quiet and k.last_quest is not null group by 1, 2
 )
 select jsonb_build_object('days', p_days, 'from', v_from, 'includeInternal', p_include_internal, 'includeSuspect', p_include_suspect,
  'measuredSince', (select min(j.received_at) from lumen_commands.guest_journeys j),
  'profiles', (select count(*) from kept),
  'hiddenInternal', (select count(*) from every_one where internal and not p_include_internal),
  'hiddenSuspect', (select count(*) from every_one where suspect and not p_include_suspect and (p_include_internal or not internal)),
  'withoutAttempt', (select count(*) from kept where last_quest is null),
  'quiet', (select count(*) from kept where quiet),
  'merged', (select count(*) from kept where body->>'merged' is not null),
  'mergedNew', (select count(*) from kept where body->>'merged' = 'new'),
  'd1Due', (select count(*) from kept where day0 + 1 < v_today),
  'd1Returned', (select count(*) from kept where day0 + 1 < v_today and day0 + 1 = any(active_days)),
  'd7Due', (select count(*) from kept where day0 + 7 < v_today),
  'd7Returned', (select count(*) from kept where day0 + 7 < v_today and day0 + 7 = any(active_days)),
  'causes', coalesce((select jsonb_object_agg(s.cause, s.n) from (select last_cause cause, count(*) n from kept where quiet group by 1) s), '{}'::jsonb),
  'quests', coalesce((select jsonb_agg(jsonb_build_object('quest', q.quest_id, 'started', q.started, 'won', q.won, 'abandoned', q.abandoned,
    'attempts', q.attempts, 'observed', q.observed, 'medianSeconds', round(q.median_seconds::numeric), 'hints', q.hints, 'mistakes', q.mistakes,
    'stops', coalesce((select jsonb_object_agg(s.cause, s.n) from stops s where s.quest_id = q.quest_id), '{}'::jsonb)) order by q.quest_id)
   from per_quest q), '[]'::jsonb),
  'list', coalesce((select jsonb_agg(x.body || jsonb_build_object('suspect', x.suspect, 'internal', x.internal, 'quiet', x.quiet,
     'd1', case when x.day0 + 1 < v_today or x.day0 + 1 = any(x.active_days) then x.day0 + 1 = any(x.active_days) end,
     'd7', case when x.day0 + 7 < v_today or x.day0 + 7 = any(x.active_days) then x.day0 + 7 = any(x.active_days) end)
     order by x.body->>'lastAt' desc)
   from (select * from kept order by (body->>'lastAt')::timestamptz desc limit 200) x), '[]'::jsonb)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_guest_journeys_1504(integer, boolean, boolean) from public, anon;
grant execute on function public.lumen_admin_guest_journeys_1504(integer, boolean, boolean) to authenticated;

-- The timeline of one temporary profile (30 days at most, like the list).
create or replace function public.lumen_admin_guest_journey_1504(p_guest uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := clock_timestamp() - interval '31 days'; v_out jsonb;
begin
 if not lumen_commands.has_capability(auth.uid(), 'analytics_cockpit') then
  raise exception using errcode = '42501', message = 'analytics_cockpit capability required'; end if;
 if p_guest is null then raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 select jsonb_build_object('profile', r.body || jsonb_build_object('suspect', r.suspect, 'internal', r.internal, 'quiet', r.quiet, 'days', r.active_days),
  'attempts', coalesce((select jsonb_agg(to_jsonb(x) - 'guest' order by x.started_at) from (
    select * from lumen_commands.guest_attempt_rows(v_from, p_guest) order by started_at desc limit 300) x), '[]'::jsonb),
  'steps', coalesce((select jsonb_agg(jsonb_build_object('step', f.step, 'detail', f.detail, 'first_at', f.first_at, 'last_at', f.last_at, 'hits', f.hits)
    order by f.first_at) from lumen_commands.signup_funnel f where f.journey = p_guest), '[]'::jsonb))
 into v_out from lumen_commands.guest_journey_rows(v_from, p_guest) r;
 return v_out;
end $$;
revoke all on function public.lumen_admin_guest_journey_1504(uuid) from public, anon;
grant execute on function public.lumen_admin_guest_journey_1504(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
