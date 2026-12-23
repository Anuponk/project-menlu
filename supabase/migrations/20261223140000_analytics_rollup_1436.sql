-- #1436 (audit #1430): keep a compact summary of the optional statistics, then purge the raw
-- non-gameplay events after 90 days, only once they are summarised. Owner-validated design (2026-12-23).
-- 6a summary tables, nightly SQL job and one-off catch-up; 6b the cockpit reads the summary for
-- first visits, daily players and account activity; 6c purge guarded by the summary watermark.
-- Audience events (basis = 'audience') keep their own 13-month retention (lumen_track_event).
-- Idempotent. Rollback: select cron.unschedule('lumen-analytics-rollup'); restore the two
-- function definitions saved in lumen_commands.*_before_1436; drop the four tables.
begin;

create table if not exists lumen_commands.analytics_players(
  player_key text primary key check (player_key ~ '^[ua]:'),
  user_id uuid,
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  furthest_ordinal integer
);
create index if not exists analytics_players_user_idx on lumen_commands.analytics_players(user_id) where user_id is not null;
create table if not exists lumen_commands.analytics_daily(
  day date not null, event_name text not null, players integer not null, events integer not null,
  primary key (day, event_name)
);
create table if not exists lumen_commands.analytics_daily_players(day date primary key, players integer not null);
create table if not exists lumen_commands.analytics_rollup_state(
  id boolean primary key default true check (id), rolled_until timestamptz not null
);
do $$
declare t text;
begin
  foreach t in array array['analytics_players','analytics_daily','analytics_daily_players','analytics_rollup_state'] loop
    execute format('alter table lumen_commands.%I enable row level security', t);
    execute format('revoke all on lumen_commands.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- A player's first and last visit are personal data: account erasure deletes them (#316).
-- The daily totals hold no identifier: they are kept like the other aggregates.
do $do$begin
 if to_regprocedure('lumen_privacy.policy_before_analytics_players_1436()') is null then
  alter function lumen_privacy.policy() rename to policy_before_analytics_players_1436;
  create function lumen_privacy.policy()
  returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
  language sql stable security definer set search_path='' as $f$
   select * from lumen_privacy.policy_before_analytics_players_1436()
   union all values ('lumen_commands','analytics_players','user_id',null::text,null::text,'delete'),
    ('lumen_commands','analytics_daily',null,null,null,'retain-rule'),
    ('lumen_commands','analytics_daily_players',null,null,null,'retain-rule'),
    ('lumen_commands','analytics_rollup_state',null,null,null,'retain-rule')
  $f$;
 end if;
end $do$;
revoke all on function lumen_privacy.policy(), lumen_privacy.policy_before_analytics_players_1436()
  from public, anon, authenticated, service_role;
select lumen_privacy.install_guards();

-- Summarise whole UTC days from the watermark, at most 31 days per call, with the cockpit's own
-- reading of the events (cockpit_events: human traffic, QA excluded, same player keys).
create or replace function lumen_commands.roll_up_analytics(p_until timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_from timestamptz;
  v_until timestamptz := coalesce(p_until, date_trunc('day', statement_timestamp() at time zone 'UTC') at time zone 'UTC');
  v_days integer;
begin
  perform pg_advisory_xact_lock(1436);
  select s.rolled_until into v_from from lumen_commands.analytics_rollup_state s;
  if v_from is null then
    select date_trunc('day', coalesce(min(e.occurred_at), v_until) at time zone 'UTC') at time zone 'UTC'
      into v_from from lumen.analytics_events e;
  end if;
  v_until := least(v_until, v_from + interval '31 days');
  if v_until <= v_from then return jsonb_build_object('days', 0, 'rolled_until', v_from); end if;
  create temporary table if not exists pg_temp.rollup_1436 on commit drop as
    select * from lumen_commands.cockpit_events(null) limit 0;
  truncate pg_temp.rollup_1436;
  insert into pg_temp.rollup_1436
    select * from lumen_commands.cockpit_events(null) e where e.occurred_at >= v_from and e.occurred_at < v_until;
  insert into lumen_commands.analytics_daily(day, event_name, players, events)
    select (r.occurred_at at time zone 'UTC')::date, r.event_name, count(distinct r.player_key), count(*)
      from pg_temp.rollup_1436 r group by 1, 2
  on conflict (day, event_name) do update set players = excluded.players, events = excluded.events;
  insert into lumen_commands.analytics_daily_players(day, players)
    select (r.occurred_at at time zone 'UTC')::date, count(distinct r.player_key) from pg_temp.rollup_1436 r group by 1
  on conflict (day) do update set players = excluded.players;
  insert into lumen_commands.analytics_players(player_key, user_id, first_seen, last_seen, furthest_ordinal)
    select r.player_key,
           case when r.player_key ~ '^u:[0-9a-f-]{36}$' then substr(r.player_key, 3)::uuid end,
           min(r.occurred_at), max(r.occurred_at),
           max(r.quest_ordinal) filter (where r.event_name in ('attempt_started','puzzle_start','attempt_completed','puzzle_complete'))
      from pg_temp.rollup_1436 r group by r.player_key
  on conflict (player_key) do update set
    first_seen = least(lumen_commands.analytics_players.first_seen, excluded.first_seen),
    last_seen = greatest(lumen_commands.analytics_players.last_seen, excluded.last_seen),
    furthest_ordinal = greatest(lumen_commands.analytics_players.furthest_ordinal, excluded.furthest_ordinal);
  insert into lumen_commands.analytics_rollup_state(id, rolled_until) values (true, v_until)
  on conflict (id) do update set rolled_until = excluded.rolled_until;
  -- Unowned anonymous visitors are forgotten after 13 months, like the audience events.
  delete from lumen_commands.analytics_players p where p.user_id is null and p.last_seen < statement_timestamp() - interval '13 months';
  v_days := (extract(epoch from v_until - v_from) / 86400)::integer;
  return jsonb_build_object('days', v_days, 'rolled_until', v_until);
end $$;

-- Delete raw optional events older than p_keep, never past the summary watermark, bounded.
-- Only the explicit non-gameplay allowlist of docs/PRIVACY_RETENTION_PROPOSAL.md (the same list as
-- 20261022192259_lumen_technical_retention.sql): victory, attempt and hint evidence is never purged here.
create or replace function lumen_commands.purge_rolled_analytics(p_keep interval default interval '90 days', p_limit integer default 20000)
returns integer language plpgsql security definer set search_path='' as $$
declare v_cut timestamptz; removed integer;
begin
  if p_keep is null or p_keep < interval '30 days' then
    raise exception using errcode = '22023', message = 'analytics_retention_too_short';
  end if;
  if p_limit is null or p_limit not between 1 and 50000 then
    raise exception using errcode = '22023', message = 'analytics_retention_limit_invalid';
  end if;
  select least(s.rolled_until, statement_timestamp() - p_keep) into v_cut from lumen_commands.analytics_rollup_state s;
  if v_cut is null then return 0; end if; -- nothing summarised yet: nothing is deleted
  delete from lumen.analytics_events e where e.ctid = any(array(
    select x.ctid from lumen.analytics_events x
     where x.occurred_at < v_cut and coalesce(x.properties->>'basis', '') <> 'audience'
       and x.event_name in ('session_start','app_opened','referral_visit','share_result','pwa_install_offer',
         'pwa_install_choice','pwa_install_later','pwa_installed','push_offer','push_choice','feedback_submitted')
     order by x.occurred_at limit p_limit));
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function lumen_commands.roll_up_analytics(timestamptz), lumen_commands.purge_rolled_analytics(interval, integer)
  from public, anon, authenticated, service_role;

-- 6b: the cockpit reads the summary where the raw events may be gone. Text patches of the
-- installed definitions (CRLF-safe), each checked; the previous bodies are kept for rollback.
do $patch$
declare d text; patched text;
begin
  d := replace(pg_get_functiondef('public.lumen_admin_cockpit(integer)'::regprocedure), E'\r', '');
  if position('analytics-rollup-1436' in d) = 0 then
    if to_regprocedure('lumen_commands.admin_cockpit_before_1436(integer)') is null then
      execute replace(replace(d, 'public.lumen_admin_cockpit(', 'lumen_commands.admin_cockpit_before_1436('), 'CREATE OR REPLACE FUNCTION', 'CREATE FUNCTION');
      revoke all on function lumen_commands.admin_cockpit_before_1436(integer) from public, anon, authenticated, service_role;
    end if;
    patched := replace(d,
      'first_seen as(select player_key,min(occurred_at) first_seen from history group by player_key),',
      'first_seen as(select player_key,min(first_seen) first_seen from (select player_key,min(occurred_at) first_seen from history group by player_key union all select player_key,first_seen from lumen_commands.analytics_players) f group by player_key), -- analytics-rollup-1436');
    if patched = d then raise exception 'lumen_admin_cockpit: first_seen needle not found'; end if;
    d := patched;
    patched := replace(d,
      '  select (occurred_at at time zone ''UTC'')::date activity_date,count(distinct player_key) players from base group by 1
 )',
      'select coalesce(s.day,r.activity_date) activity_date,coalesce(s.players,r.players) players from (
   select (occurred_at at time zone ''UTC'')::date activity_date,count(distinct player_key) players from base group by 1) r
  full join (select x.day,x.players from lumen_commands.analytics_daily_players x
   where x.day>=((now()-make_interval(days=>p_days)) at time zone ''UTC'')::date) s on s.day=r.activity_date -- a summarised day is complete
 )');
    if patched = d then raise exception 'lumen_admin_cockpit: daily needle not found'; end if;
    execute patched;
  end if;

  d := replace(pg_get_functiondef('public.lumen_admin_accounts(integer)'::regprocedure), E'\r', '');
  if position('analytics-rollup-1436' in d) = 0 then
    if to_regprocedure('lumen_commands.admin_accounts_before_1436(integer)') is null then
      execute replace(replace(d, 'public.lumen_admin_accounts(', 'lumen_commands.admin_accounts_before_1436('), 'CREATE OR REPLACE FUNCTION', 'CREATE FUNCTION');
      revoke all on function lumen_commands.admin_accounts_before_1436(integer) from public, anon, authenticated, service_role;
    end if;
    patched := replace(d,
      'p.nickname,a.last_activity,
        greatest(pr.current_quest,a.current_quest)',
      'p.nickname,greatest(a.last_activity,(select x.last_seen from lumen_commands.analytics_players x where x.user_id=u.id)), -- analytics-rollup-1436
        greatest(pr.current_quest,a.current_quest,(select x.furthest_ordinal from lumen_commands.analytics_players x where x.user_id=u.id))');
    if patched = d then raise exception 'lumen_admin_accounts: select needle not found'; end if;
    execute patched;
  end if;
end $patch$;

-- Catch up once (October to now, 31 days per call), then every night in SQL only, no HTTP.
do $$
declare r jsonb; i integer := 0;
begin
  loop
    r := lumen_commands.roll_up_analytics();
    i := i + 1;
    exit when (r->>'days')::integer = 0 or i >= 24;
  end loop;
  if to_regclass('cron.job') is not null then
    perform cron.schedule('lumen-analytics-rollup', '29 3 * * *',
      'select lumen_commands.roll_up_analytics(); select lumen_commands.purge_rolled_analytics();');
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
