-- #1294 lot 3: a guest's ranked performances reach the account even when the
-- confirmation link opens in another browser than the guest's.
--
-- Lot 1 lets an account claim a guest with the ticket only the guest's browser holds;
-- the claim runs when the account signs in on that browser. An email confirmation
-- often opens in the mail app's browser instead. The signup request now also carries
-- the ticket: the mail function hands it to the account it has just prepared (same
-- conditions as the #876 progress handoff), and that account claims the guest at its
-- first profile, wherever it is.
--
-- Additive and idempotent: one new table, three functions, guest_merge rewritten
-- around a shared body with the same answers. No player row is read, rewritten or
-- backfilled. Inert while the guest_rankings switch is closed (no guest has a ticket).
-- Rollback: drop the table and the three functions, restore guest_merge from
-- 20261211090000. Unclaimed tickets are then only claimable in the guest's browser.
begin;

create table if not exists lumen_commands.guest_signup_tickets (
  owner uuid primary key references auth.users(id) on delete cascade,
  ticket_hash text not null check (ticket_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp()
);
alter table lumen_commands.guest_signup_tickets enable row level security;
revoke all on lumen_commands.guest_signup_tickets from public, anon, authenticated, service_role;

-- The merge itself (lot 1), for an account and a ticket digest. Never callable directly.
create or replace function lumen_commands.guest_merge_digest(p_account uuid, p_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := p_account;
  g uuid;
  done lumen_commands.guest_merges%rowtype;
  p lumen.profiles%rowtype;
  v_scores integer := 0;
  v_kept integer := 0;
begin
  select t.guest into g from lumen_commands.guest_merge_tickets t
  where t.ticket_hash = p_hash and t.created_at >= clock_timestamp() - interval '30 days';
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

-- Same contract as lot 1: an account session presents the ticket it holds.
create or replace function lumen_commands.guest_merge(p_ticket text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise insufficient_privilege; end if;
  if lumen_commands.session_is_anonymous() then
    raise exception using errcode = '42501', message = 'account_required';
  end if;
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message = 'guest_ticket_invalid';
  end if;
  return lumen_commands.guest_merge_digest(u, encode(sha256(convert_to(p_ticket, 'UTF8')), 'hex'));
end $$;

-- Only the server-generated signup hands a ticket to the account it has just prepared:
-- an account whose email is not confirmed yet, and a live ticket. A repeated signup
-- for the same address keeps the newest one. Tickets never claimed go after 30 days.
create or replace function public.lumen_guest_signup_ticket_bind(p_owner uuid, p_ticket text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  delete from lumen_commands.guest_signup_tickets where created_at < clock_timestamp() - interval '30 days';
  if p_owner is null or p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$' then return false; end if;
  if not exists(select 1 from auth.users where id = p_owner and email_confirmed_at is null) then return false; end if;
  v_hash := encode(sha256(convert_to(p_ticket, 'UTF8')), 'hex');
  if not exists(select 1 from lumen_commands.guest_merge_tickets t
                where t.ticket_hash = v_hash and t.created_at >= clock_timestamp() - interval '30 days') then
    return false;
  end if;
  insert into lumen_commands.guest_signup_tickets(owner, ticket_hash) values (p_owner, v_hash)
  on conflict (owner) do update set ticket_hash = excluded.ticket_hash, created_at = clock_timestamp();
  return true;
end $$;

-- The account claims the guest its signup carried, once; null when there is none.
create or replace function lumen_commands.guest_merge_signup() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_hash text;
begin
  if u is null then raise insufficient_privilege; end if;
  if lumen_commands.session_is_anonymous() then
    raise exception using errcode = '42501', message = 'account_required';
  end if;
  delete from lumen_commands.guest_signup_tickets where owner = u returning ticket_hash into v_hash;
  if v_hash is null then return null; end if;
  return lumen_commands.guest_merge_digest(u, v_hash);
end $$;
create or replace function public.lumen_guest_merge_signup() returns jsonb
language sql security invoker set search_path = '' as $$ select lumen_commands.guest_merge_signup() $$;

revoke all on function lumen_commands.guest_merge_digest(uuid, text), lumen_commands.guest_merge_signup(),
  public.lumen_guest_merge_signup(), public.lumen_guest_signup_ticket_bind(uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function lumen_commands.guest_merge(text) from public, anon, authenticated, service_role;
grant execute on function lumen_commands.guest_merge(text), lumen_commands.guest_merge_signup(),
  public.lumen_guest_merge_signup() to authenticated;
grant execute on function public.lumen_guest_signup_ticket_bind(uuid, text) to service_role;

-- Erasure and export: the table follows its account (same pattern as #876).
do $$begin
  if to_regprocedure('lumen_privacy.policy_before_guest_signup_1294()') is null then
    alter function lumen_privacy.policy() rename to policy_before_guest_signup_1294;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_guest_signup_1294() p
  union all values ('lumen_commands','guest_signup_tickets','owner',null::text,null::text,'delete');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_guest_signup_1294()
  from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

notify pgrst, 'reload schema';
commit;
