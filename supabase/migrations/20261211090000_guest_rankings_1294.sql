-- #1294 lot 1: guests in the campaign rankings under a temporary pseudonym, and their
-- performances carried over to the account they sign in to. Server side only, behind
-- the closed switch `guest_rankings`.
--
-- A guest is an anonymous Supabase Auth session (auth.jwt()->>'is_anonymous'). The
-- project allows anonymous sign-ins, so this migration first closes what such a
-- session could do until now, whatever the switch:
--   - choose a nickname (set_nickname) or join the rankings under one;
--   - play the official daily challenge (daily_caller): it stays reserved to accounts.
-- With the switch closed a guest also reads no ranking, and nothing changes for accounts.
--
-- With the switch open:
--   - at its first ranked run a guest receives a pseudonym given by the server, never
--     chosen, stable and unique (« Gardien-4821 »). That shape is reserved: an account
--     cannot take it, so no one can pass for a guest;
--   - it joins the quest, constellation and adventure rankings with the same server
--     qualification as an account (ranking_begin, canonical victory, ranking_finish);
--   - it can withdraw like an account (ranking_membership(false) erases its scores).
--
-- Carrying over: the guest session asks for a single-use ticket; once signed in, the
-- account presents it and receives the guest's best scores. For each quest the better of
-- the two results is kept; the account's record is never replaced by a worse one. The
-- guest leaves the rankings, its pseudonym is released, and a receipt makes a replay
-- harmless. Points, places and totals follow from ranking_scores through its triggers.
--
-- Additive and idempotent: two tables, helper functions, in-place guards marked
-- `1294-guest` (applied once). No player row is read or rewritten by the migration.
-- Rollback: disable nothing (the switch is closed); to remove, restore the patched
-- functions from the previous migrations and drop the two tables and the helpers.
begin;

insert into lumen_commands.feature_flags(name, enabled) values ('guest_rankings', false)
on conflict (name) do nothing;

create or replace function lumen_commands.session_is_anonymous() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'false'
$$;

create or replace function lumen_commands.guest_rankings_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from lumen_commands.feature_flags f where f.name = 'guest_rankings'), false)
$$;

-- A guest reads the rankings only while they are open to guests.
create or replace function lumen_commands.guest_reader() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if lumen_commands.session_is_anonymous() and not lumen_commands.guest_rankings_open() then
    raise exception using errcode = '42501', message = 'account_required';
  end if;
end $$;

-- The shape of a guest pseudonym: one of ten words, a hyphen, four digits.
create or replace function lumen_commands.guest_pseudonym_shape(p_nickname text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(btrim(p_nickname) ~* '^(gardien|veilleur|voyageur|eclaireur|astronome|navigateur|marcheur|reveur|pelerin|explorateur)-[0-9]{4}$', false)
$$;

-- The pseudonym of a guest: given once, then kept. Derived from the account id, never
-- from anything the player typed; a taken one moves on to the next candidate.
create or replace function lumen_commands.guest_pseudonym(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  words constant text[] := array['Gardien','Veilleur','Voyageur','Eclaireur','Astronome',
    'Navigateur','Marcheur','Reveur','Pelerin','Explorateur'];
  p lumen.profiles%rowtype;
  n bigint;
  candidate text;
begin
  select * into p from lumen.profiles where user_id = p_user for update;
  if found and p.nickname_ready then return p.nickname; end if;
  for attempt in 0..63 loop
    n := ((hashtextextended(p_user::text, attempt) % 100000) + 100000) % 100000;
    candidate := words[1 + (n % 10)::integer] || '-' || lpad(((n / 10) % 10000)::text, 4, '0');
    continue when exists(select 1 from lumen.profiles x
      where x.nickname_ready and lower(btrim(x.nickname)) = lower(candidate));
    perform set_config('lumen.guest_pseudonym', candidate, true);
    begin
      insert into lumen.profiles(user_id, nickname) values (p_user, candidate)
      on conflict (user_id) do update set nickname = excluded.nickname, updated_at = clock_timestamp();
    exception when unique_violation then
      perform set_config('lumen.guest_pseudonym', '', true);
      continue;
    end;
    perform set_config('lumen.guest_pseudonym', '', true);
    return candidate;
  end loop;
  raise exception using errcode = '55000', message = 'guest_pseudonym_unavailable';
end $$;

-- Single-use tickets asked by a guest session, presented by the account it signs in to.
-- Only a SHA-256 of the ticket is kept; a guest holds at most five, for 30 days.
create table if not exists lumen_commands.guest_merge_tickets (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  guest uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists guest_merge_tickets_guest on lumen_commands.guest_merge_tickets(guest, created_at);
alter table lumen_commands.guest_merge_tickets enable row level security;
revoke all on lumen_commands.guest_merge_tickets from public, anon, authenticated, service_role;

-- One receipt per guest carried over: the account it went to and what was carried.
create table if not exists lumen_commands.guest_merges (
  guest uuid primary key references auth.users(id) on delete cascade,
  account uuid not null references auth.users(id) on delete cascade,
  merged_at timestamptz not null default clock_timestamp(),
  scores integer not null default 0 check (scores >= 0),
  kept integer not null default 0 check (kept >= 0)
);
create index if not exists guest_merges_account on lumen_commands.guest_merges(account);
alter table lumen_commands.guest_merges enable row level security;
revoke all on lumen_commands.guest_merges from public, anon, authenticated, service_role;

create or replace function lumen_commands.guest_identity() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); p lumen.profiles%rowtype;
begin
  if u is null or not lumen_commands.session_is_anonymous() then
    raise exception using errcode = '42501', message = 'guest_only';
  end if;
  if not lumen_commands.guest_rankings_open() then return jsonb_build_object('open', false); end if;
  select * into p from lumen.profiles where user_id = u;
  return jsonb_build_object('open', true,
    'pseudonym', case when p.nickname_ready then p.nickname end,
    'withdrawn', coalesce(p.ranking_opted_out, false),
    'participating', exists(select 1 from lumen_commands.ranking_members m where m.user_id = u and m.participating),
    'merged', exists(select 1 from lumen_commands.guest_merges g where g.guest = u));
end $$;

create or replace function lumen_commands.guest_merge_ticket() returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); token text;
begin
  if u is null or not lumen_commands.session_is_anonymous() then
    raise exception using errcode = '42501', message = 'guest_only';
  end if;
  delete from lumen_commands.guest_merge_tickets where created_at < clock_timestamp() - interval '30 days';
  delete from lumen_commands.guest_merge_tickets t where t.guest = u and t.ticket_hash not in (
    select k.ticket_hash from lumen_commands.guest_merge_tickets k where k.guest = u order by k.created_at desc limit 4);
  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into lumen_commands.guest_merge_tickets(ticket_hash, guest)
  values (encode(sha256(convert_to(token, 'UTF8')), 'hex'), u);
  return token;
end $$;

create or replace function lumen_commands.guest_merge(p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  g uuid;
  done lumen_commands.guest_merges%rowtype;
  p lumen.profiles%rowtype;
  v_scores integer := 0;
  v_kept integer := 0;
begin
  if u is null then raise insufficient_privilege; end if;
  if lumen_commands.session_is_anonymous() then
    raise exception using errcode = '42501', message = 'account_required';
  end if;
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message = 'guest_ticket_invalid';
  end if;
  select t.guest into g from lumen_commands.guest_merge_tickets t
  where t.ticket_hash = encode(sha256(convert_to(p_ticket, 'UTF8')), 'hex')
    and t.created_at >= clock_timestamp() - interval '30 days';
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if g = u then return jsonb_build_object('status', 'same'); end if;
  -- Both identities, always in the same order: a concurrent merge or ranked run waits.
  perform pg_advisory_xact_lock(hashtextextended('ranking:' || least(u, g)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('ranking:' || greatest(u, g)::text, 0));
  select * into done from lumen_commands.guest_merges where guest = g;
  if found then
    if done.account <> u then return jsonb_build_object('status', 'claimed'); end if;
    return jsonb_build_object('status', 'merged', 'scores', done.scores, 'kept', done.kept, 'replay', true);
  end if;
  select * into p from lumen.profiles where user_id = u;
  select count(*) into v_scores from lumen_commands.ranking_scores where user_id = g;
  -- An account that withdrew from the rankings receives nothing: its choice stands.
  if not coalesce(p.ranking_opted_out, false) then
    insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
    select u, s.quest_id, s.grid_revision, s.seconds, s.penalty
    from lumen_commands.ranking_scores s where s.user_id = g
    on conflict (user_id, quest_id, grid_revision) do update
      set seconds = excluded.seconds, penalty = excluded.penalty
      where excluded.seconds + excluded.penalty < lumen_commands.ranking_scores.score;
    get diagnostics v_kept = row_count;
    -- The account appears under its own nickname, with the automatic membership of a
    -- ranked victory (#638). Without a nickname yet, its scores wait for one.
    if coalesce(p.nickname_ready, false)
       and exists(select 1 from lumen_commands.ranking_control c where clock_timestamp() >= c.automatic_after) then
      insert into lumen_commands.ranking_members values (u, btrim(p.nickname), true)
      on conflict (user_id) do update set nickname = excluded.nickname, participating = true;
    end if;
  end if;
  -- The guest leaves the rankings for good and its pseudonym is released.
  delete from lumen_commands.ranking_scores where user_id = g;
  delete from lumen_commands.ranking_members where user_id = g;
  update lumen.profiles set nickname = null, ranking_opted_out = true, updated_at = clock_timestamp()
  where user_id = g;
  insert into lumen_commands.guest_merges(guest, account, scores, kept) values (g, u, v_scores, v_kept);
  return jsonb_build_object('status', 'merged', 'scores', v_scores, 'kept', v_kept, 'replay', false);
end $$;

-- Whether guests are ranked: read before any anonymous identity is made, so that a
-- visitor never receives one while the switch is closed (each counts as an Auth user).
create or replace function public.lumen_guest_rankings_open() returns boolean
language sql stable security definer set search_path = '' as $$ select lumen_commands.guest_rankings_open() $$;

create or replace function public.lumen_guest_identity() returns jsonb
language sql security invoker set search_path = '' as $$ select lumen_commands.guest_identity() $$;
create or replace function public.lumen_guest_merge_ticket() returns text
language sql security invoker set search_path = '' as $$ select lumen_commands.guest_merge_ticket() $$;
create or replace function public.lumen_guest_merge(p_ticket text) returns jsonb
language sql security invoker set search_path = '' as $$ select lumen_commands.guest_merge(p_ticket) $$;

-- In-place guards on the installed functions, applied once (marker `1294-guest`).
do $patch$
declare d text; needle text; replacement text;
begin
  -- No nickname chosen by a guest session.
  select pg_get_functiondef('lumen_commands.set_nickname(text)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if u is null then raise insufficient_privilege;end if;
$f$;
    replacement := $r$ if u is null then raise insufficient_privilege;end if;
 -- 1294-guest: a guest never chooses a nickname; the server gives its pseudonym.
 if lumen_commands.session_is_anonymous() then raise exception using errcode='42501',message='account_required';end if;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected set_nickname definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- The official daily challenge stays reserved to accounts.
  select pg_get_functiondef('lumen_commands.daily_caller()'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if me is null then raise exception using errcode='42501',message='account_required';end if;
$f$;
    replacement := $r$ if me is null then raise exception using errcode='42501',message='account_required';end if;
 -- 1294-guest: an anonymous Auth session is not an account.
 if lumen_commands.session_is_anonymous() then raise exception using errcode='42501',message='account_required';end if;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected daily_caller definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- Joining the rankings: a guest only while they are open, under its given pseudonym.
  select pg_get_functiondef('lumen_commands.ranking_membership(boolean,text)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if p_enabled then
  if not p.nickname_ready then raise invalid_parameter_value using message='nickname_required';end if;
$f$;
    replacement := $r$ if p_enabled then
  -- 1294-guest: a guest (re)joins only while guest rankings are open, under its pseudonym.
  if lumen_commands.session_is_anonymous() then
   if not lumen_commands.guest_rankings_open() then raise exception using errcode='42501',message='account_required';end if;
   perform lumen_commands.guest_pseudonym(u);
   select * into p from lumen.profiles where user_id=u for update;
  end if;
  if not p.nickname_ready then raise invalid_parameter_value using message='nickname_required';end if;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected ranking_membership definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- Automatic membership at a ranked run: a guest receives its pseudonym first.
  select pg_get_functiondef('lumen_commands.ranking_auto(timestamp with time zone)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ select * into p from lumen.profiles where user_id=u for update;
$f$;
    replacement := $r$ -- 1294-guest: a guest joins only while guest rankings are open, and keeps a withdrawal.
 if lumen_commands.session_is_anonymous() then
  if not lumen_commands.guest_rankings_open() then return;end if;
  if exists(select 1 from lumen.profiles x where x.user_id=u and x.ranking_opted_out) then return;end if;
  perform lumen_commands.guest_pseudonym(u);
 end if;
 select * into p from lumen.profiles where user_id=u for update;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected ranking_auto definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- The pseudonym shape is reserved to the server.
  select pg_get_functiondef('lumen_commands.profile_nickname_guard()'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if char_length(new.nickname) not between 3 and 20 or new.nickname !~ '^[[:alnum:]][[:alnum:] _.-]*$' then raise invalid_parameter_value;end if;
$f$;
    replacement := $r$ if char_length(new.nickname) not between 3 and 20 or new.nickname !~ '^[[:alnum:]][[:alnum:] _.-]*$' then raise invalid_parameter_value;end if;
 -- 1294-guest: guest pseudonyms (« Gardien-4821 ») are given by the server only: no one
 -- chooses one, so no one passes for a guest.
 if lumen_commands.guest_pseudonym_shape(new.nickname)
    and current_setting('lumen.guest_pseudonym',true) is distinct from new.nickname then
  raise invalid_parameter_value using message='nickname_reserved';
 end if;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected nickname guard definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- Reading: the campaign rankings (quest, adventure) are open to guests only while
  -- guest rankings are open; the daily challenge and its week never are.
  select pg_get_functiondef('lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception using errcode='42501',message='ux_v2_access_required';
 end if;
$f$;
    replacement := $r$ -- 1294-guest: a guest reads the quest and adventure rankings while guest rankings
 -- are open; the official daily challenge and its week stay reserved to accounts.
 if lumen_commands.session_is_anonymous()
    and (p_kind is null or p_kind not in ('quest','adventure') or not lumen_commands.guest_rankings_open()) then
  raise exception using errcode='42501',message='ux_v2_access_required';
 end if;
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected competition ranking definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  select pg_get_functiondef('lumen_commands.group_ranking(text,text,integer,integer)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if u is null then raise insufficient_privilege; end if;
$f$;
    replacement := $r$ if u is null then raise insufficient_privilege; end if;
 perform lumen_commands.guest_reader(); -- 1294-guest
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected group ranking definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- Installed in production (#1081); absent from the reduced CI schema.
  if to_regprocedure('lumen_commands.group_ranking_friends(text)') is not null then
    select pg_get_functiondef('lumen_commands.group_ranking_friends(text)'::regprocedure) into d;
  else
    d := '1294-guest';
  end if;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$if u is null then raise insufficient_privilege; end if;
$f$;
    replacement := $r$if u is null then raise insufficient_privilege; end if;
  perform lumen_commands.guest_reader(); -- 1294-guest
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected friends ranking definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  select pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure) into d;
  if strpos(d, '1294-guest') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ if u is null then raise insufficient_privilege;end if;
$f$;
    replacement := $r$ if u is null then raise insufficient_privilege;end if;
 perform lumen_commands.guest_reader(); -- 1294-guest
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected victory board definition'; end if;
    execute replace(d, needle, replacement);
  end if;
end $patch$;

revoke all on function lumen_commands.session_is_anonymous(), lumen_commands.guest_rankings_open(),
  lumen_commands.guest_reader(), lumen_commands.guest_pseudonym_shape(text), lumen_commands.guest_pseudonym(uuid)
  from public, anon, authenticated, service_role;
revoke all on function lumen_commands.guest_identity(), lumen_commands.guest_merge_ticket(),
  lumen_commands.guest_merge(text), public.lumen_guest_identity(), public.lumen_guest_merge_ticket(),
  public.lumen_guest_merge(text) from public, anon, authenticated, service_role;
revoke all on function public.lumen_guest_rankings_open() from public, anon, authenticated, service_role;
grant execute on function public.lumen_guest_rankings_open() to anon, authenticated;
grant execute on function lumen_commands.guest_identity(), lumen_commands.guest_merge_ticket(),
  lumen_commands.guest_merge(text), public.lumen_guest_identity(), public.lumen_guest_merge_ticket(),
  public.lumen_guest_merge(text) to authenticated;

-- Erasure and export: both tables follow their account (same pattern as #876).
do $$begin
  if to_regprocedure('lumen_privacy.policy_before_guest_rankings_1294()') is null then
    alter function lumen_privacy.policy() rename to policy_before_guest_rankings_1294;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_guest_rankings_1294() p
  union all values ('lumen_commands','guest_merge_tickets','guest',null::text,null::text,'delete'),
                   ('lumen_commands','guest_merges','account',null::text,null::text,'delete');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_guest_rankings_1294()
  from public,anon,authenticated,service_role;
-- Installs the guards and checks that every Lumen table is covered (aborts otherwise).
select lumen_privacy.install_guards();

notify pgrst, 'reload schema';
commit;
