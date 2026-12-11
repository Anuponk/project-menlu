-- #1294 lot 3: a guest's ticket carried by an email signup reaches the account in any
-- browser. Disposable identities only; everything is rolled back.
begin;
create or replace function pg_temp.act(p_user uuid, p_anonymous boolean) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', p_anonymous)::text, true)
$$;
create or replace function pg_temp.refused(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  if sqlstate <> p_state then raise exception 'expected % from %, got %: %', p_state, p_sql, sqlstate, sqlerrm; end if;
  return true;
end $$;

do $$
declare
  guest constant uuid := '00000000-0000-4000-8000-000000012951';
  fresh constant uuid := '00000000-0000-4000-8000-000000012952';
  confirmed constant uuid := '00000000-0000-4000-8000-000000012953';
  other_guest constant uuid := '00000000-0000-4000-8000-000000012954';
  rival constant uuid := '00000000-0000-4000-8000-000000012955';
  q text[];
  r integer[];
  ticket text;
  second text;
  result jsonb;
begin
  insert into auth.users(id) values (guest), (fresh), (other_guest), (rival);
  insert into auth.users(id, email_confirmed_at) values (confirmed, now());
  select array_agg(quest_id order by quest_id), array_agg(grid_revision order by quest_id) into q, r
  from (select quest_id, grid_revision from lumen_commands.quest_rules order by quest_id limit 2) x;
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  values (guest, q[1], r[1], 41, 0), (guest, q[2], r[2], 77, 0);
  perform pg_temp.act(guest, true);
  ticket := lumen_commands.guest_merge_ticket();

  -- Only the mail function (service role) binds, only to an unconfirmed account, only a live ticket.
  assert has_function_privilege('service_role', 'public.lumen_guest_signup_ticket_bind(uuid, text)', 'execute');
  assert not has_function_privilege('authenticated', 'public.lumen_guest_signup_ticket_bind(uuid, text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_guest_signup_ticket_bind(uuid, text)', 'execute');
  assert not public.lumen_guest_signup_ticket_bind(confirmed, ticket), 'a confirmed account takes no ticket';
  assert not public.lumen_guest_signup_ticket_bind(fresh, repeat('c', 64)), 'an unknown ticket is not stored';
  assert not public.lumen_guest_signup_ticket_bind(fresh, 'short'), 'a malformed ticket is not stored';
  assert not public.lumen_guest_signup_ticket_bind(null, ticket);
  assert public.lumen_guest_signup_ticket_bind(fresh, ticket), 'the prepared account receives the ticket';
  assert public.lumen_guest_signup_ticket_bind(fresh, ticket), 'a repeated signup replaces it';
  assert (select count(*) from lumen_commands.guest_signup_tickets where owner = fresh) = 1;
  assert not exists(select 1 from lumen_commands.guest_signup_tickets where ticket_hash = ticket), 'never stored in clear';

  -- A guest session claims nothing; another account finds nothing to claim.
  assert pg_temp.refused('select lumen_commands.guest_merge_signup()', '42501');
  perform pg_temp.act(rival, false);
  assert lumen_commands.guest_merge_signup() is null, 'nothing was handed to this account';

  -- The account claims at its first profile, in any browser, once.
  perform pg_temp.act(fresh, false);
  result := public.lumen_guest_merge_signup();
  assert result->>'status' = 'merged' and (result->>'scores')::int = 2 and not (result->>'replay')::boolean, result::text;
  assert (select count(*) from lumen_commands.ranking_scores where user_id = fresh) = 2, 'both performances carried';
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id = guest), 'no double entry';
  assert not exists(select 1 from lumen_commands.guest_signup_tickets where owner = fresh), 'the handed ticket is used up';
  assert lumen_commands.guest_merge_signup() is null, 'a second call finds nothing';
  -- The guest's own browser presents the same ticket later: the receipt answers identically.
  result := lumen_commands.guest_merge(ticket);
  assert result->>'status' = 'merged' and (result->>'replay')::boolean, result::text;
  perform pg_temp.act(rival, false);
  assert lumen_commands.guest_merge(ticket) = '{"status": "claimed"}', 'no other account takes the guest';

  -- A ticket handed then claimed in the guest browser first: the signup claim replays.
  perform pg_temp.act(other_guest, true);
  second := lumen_commands.guest_merge_ticket();
  update auth.users set email_confirmed_at = null where id = rival;
  assert public.lumen_guest_signup_ticket_bind(rival, second);
  perform pg_temp.act(rival, false);
  assert (lumen_commands.guest_merge(second))->>'status' = 'merged';
  result := lumen_commands.guest_merge_signup();
  assert result->>'status' = 'merged' and (result->>'replay')::boolean, result::text;

  -- An expired handoff is forgotten at the next bind.
  update lumen_commands.guest_signup_tickets set created_at = now() - interval '31 days';
  perform public.lumen_guest_signup_ticket_bind(null, null);
  assert not exists(select 1 from lumen_commands.guest_signup_tickets where created_at < now() - interval '30 days');

  -- Rights: the table is closed and follows its account in erasure and export.
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_signup_tickets', 'select');
  assert not has_table_privilege('service_role', 'lumen_commands.guest_signup_tickets', 'select');
  assert not has_function_privilege('authenticated', 'lumen_commands.guest_merge_digest(uuid, text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_guest_merge_signup()', 'execute');
  assert exists(select 1 from lumen_privacy.policy() where rel = 'guest_signup_tickets' and uid_col = 'owner');
end $$;
rollback;
