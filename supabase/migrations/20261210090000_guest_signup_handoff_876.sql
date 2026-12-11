-- #876: a guest who signs up by email keeps their progress, whichever browser opens the
-- confirmation link.
--
-- The confirmation link often opens in the mail app's browser, not in the window the
-- guest played in. That browser has no guest progress, so the new account started
-- empty. The signup request now carries the guest's progress (the same seed the guest
-- browser would have sent at its first login). The mail function hands it to the
-- account it has just prepared, and the account's first profile is created from it.
--
-- Additive and idempotent: one new table and three functions. No player row is read,
-- rewritten or backfilled.
-- Rollback: drop the three functions and the table. The client then falls back to
-- today's path (an empty or local-guest first profile).
begin;

create table if not exists lumen_commands.guest_signup_handoffs (
  owner uuid primary key references auth.users(id) on delete cascade,
  seed jsonb not null check (jsonb_typeof(seed) = 'object'),
  created_at timestamptz not null default clock_timestamp()
);
alter table lumen_commands.guest_signup_handoffs enable row level security;
revoke all on lumen_commands.guest_signup_handoffs from public, anon, authenticated, service_role;

-- What a guest seed may carry: the shape lumen_initialize_profile accepts, at most
-- 2 MiB (a guest that finished chapters I and II weighs under 1 MiB), and none of the
-- authorities only an account has (wallet, legacy victories).
create or replace function lumen_commands.guest_seed_valid(p_seed jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select p_seed is not null and jsonb_typeof(p_seed) = 'object'
    and jsonb_typeof(p_seed->'solved') = 'object'
    and jsonb_typeof(p_seed->'badges') = 'object'
    and not (p_seed ? 'walletRevision') and not (p_seed ? 'legacyVictoryRevision')
    and octet_length(p_seed::text) <= 2097152
$$;
revoke all on function lumen_commands.guest_seed_valid(jsonb) from public, anon, authenticated, service_role;

-- Only the server-generated signup can hand a seed to the account it has just
-- prepared: an account whose email is not confirmed yet. A repeated signup for the
-- same address replaces the seed with the newest one. Handoffs never claimed are
-- forgotten after 30 days.
create or replace function public.lumen_guest_handoff_bind(p_owner uuid, p_seed jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from lumen_commands.guest_signup_handoffs where created_at < clock_timestamp() - interval '30 days';
  if p_owner is null or not lumen_commands.guest_seed_valid(p_seed) then return false; end if;
  if not exists(select 1 from auth.users where id = p_owner and email_confirmed_at is null)
    or exists(select 1 from lumen.profile_snapshots where user_id = p_owner) then return false; end if;
  insert into lumen_commands.guest_signup_handoffs(owner, seed) values(p_owner, p_seed)
  on conflict (owner) do update set seed = excluded.seed, created_at = clock_timestamp();
  return true;
end $$;

-- The account's first profile, created from its handoff. Nothing happens when the
-- account has no handoff or already has a profile (the handoff is then forgotten).
-- Returns the stored profile, or null when there is no handoff to use.
create or replace function public.lumen_initialize_profile_from_handoff(p_expected_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  h lumen_commands.guest_signup_handoffs;
  v_payload jsonb;
begin
  if u is null or p_expected_user_id is distinct from u then
    raise exception using errcode = '42501', message = 'profile account changed';
  end if;
  if coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'false' then return null; end if;
  select * into h from lumen_commands.guest_signup_handoffs where owner = u for update;
  if not found then return null; end if;
  if exists(select 1 from lumen.profile_snapshots where user_id = u) then
    delete from lumen_commands.guest_signup_handoffs where owner = u;
    return null;
  end if;
  if not lumen_commands.guest_seed_valid(h.seed) then
    delete from lumen_commands.guest_signup_handoffs where owner = u;
    return null;
  end if;
  insert into lumen.profile_snapshots(user_id, payload) values(u, h.seed)
  on conflict (user_id) do nothing;
  delete from lumen_commands.guest_signup_handoffs where owner = u;
  select payload into v_payload from lumen.profile_snapshots where user_id = u;
  return v_payload;
end $$;

revoke all on function public.lumen_guest_handoff_bind(uuid, jsonb),
  public.lumen_initialize_profile_from_handoff(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lumen_guest_handoff_bind(uuid, jsonb) to service_role;
grant execute on function public.lumen_initialize_profile_from_handoff(uuid) to authenticated;

commit;
