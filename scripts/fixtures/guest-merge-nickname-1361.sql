-- #1361: a guest's ranked result shows under the account as soon as the account picks
-- its nickname, without a new ranked game. Disposable identities only; rolled back.
begin;
create or replace function pg_temp.act(p_user uuid, p_anonymous boolean) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'is_anonymous', p_anonymous)::text, true)
$$;

do $$
declare
  guest constant uuid := '00000000-0000-4000-8000-000000013611';
  account constant uuid := '00000000-0000-4000-8000-000000013612';
  guest_out constant uuid := '00000000-0000-4000-8000-000000013613';
  account_out constant uuid := '00000000-0000-4000-8000-000000013614';
  guest_held constant uuid := '00000000-0000-4000-8000-000000013615';
  account_held constant uuid := '00000000-0000-4000-8000-000000013616';
  plain constant uuid := '00000000-0000-4000-8000-000000013617';
  q text[];
  r integer[];
  ticket text;
  result jsonb;
  board jsonb;
begin
  insert into auth.users(id) values (guest), (account), (guest_out), (account_out), (guest_held), (account_held), (plain);
  insert into lumen_commands.ranking_control(singleton, activated_at, automatic_after)
  values (true, now() - interval '1 day', now() - interval '1 day')
  on conflict (singleton) do update set activated_at = excluded.activated_at, automatic_after = excluded.automatic_after;
  update lumen_commands.feature_flags set enabled = true where name = 'guest_rankings';
  select array_agg(quest_id order by quest_id), array_agg(grid_revision order by quest_id) into q, r
  from (select quest_id, grid_revision from lumen_commands.quest_rules order by quest_id limit 1) x;
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  values (guest, q[1], r[1], 11, 0), (guest_out, q[1], r[1], 12, 0), (guest_held, q[1], r[1], 13, 0);

  -- The recette: the guest signs up, the merge runs before the nickname is chosen.
  perform pg_temp.act(guest, true);
  ticket := lumen_commands.guest_merge_ticket();
  perform pg_temp.act(account, false);
  result := lumen_commands.guest_merge(ticket);
  assert result->>'status' = 'merged' and (result->>'scores')::int = 1, result::text;
  assert exists(select 1 from lumen_commands.ranking_scores where user_id = account and quest_id = q[1] and seconds = 11),
    'the result belongs to the account';
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = account), 'no nickname yet, nothing shown';
  assert lumen_commands.set_nickname('Recette1361') = 'Recette1361';
  assert exists(select 1 from lumen_commands.ranking_members where user_id = account and participating and nickname = 'Recette1361'),
    'choosing the nickname shows the merged result';
  board := lumen_commands.ranking_board(q[1], r[1]);
  assert exists(select 1 from jsonb_array_elements(board->'rows') x
                where x->>'nickname' = 'Recette1361' and not coalesce((x->>'virtual')::boolean, false)),
    'visible at the first look, without a new ranked game: ' || board::text;
  assert (board->'personal'->>'place') is not null, 'the account sees its own place: ' || board::text;
  assert board::text !~ '00000000-0000-4000-8000', 'no identifier exposed';
  -- A later rename keeps one row under the new name.
  assert lumen_commands.set_nickname('Recette1361b') = 'Recette1361b';
  assert (select count(*) from lumen_commands.ranking_members where user_id = account) = 1;
  assert exists(select 1 from lumen_commands.ranking_members where user_id = account and nickname = 'Recette1361b');

  -- An account that withdrew from the rankings stays out: its choice stands.
  perform pg_temp.act(guest_out, true);
  ticket := lumen_commands.guest_merge_ticket();
  perform pg_temp.act(account_out, false);
  insert into lumen.profiles(user_id, ranking_opted_out) values (account_out, true);
  assert (lumen_commands.guest_merge(ticket))->>'status' = 'merged';
  assert lumen_commands.set_nickname('Retrait1361') = 'Retrait1361';
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = account_out), 'a withdrawal is respected';

  -- An explicit membership row is never overridden.
  perform pg_temp.act(guest_held, true);
  ticket := lumen_commands.guest_merge_ticket();
  perform pg_temp.act(account_held, false);
  assert (lumen_commands.guest_merge(ticket))->>'status' = 'merged';
  insert into lumen_commands.ranking_members values (account_held, 'Tenu1361', false);
  assert lumen_commands.set_nickname('Tenu1361b') = 'Tenu1361b';
  assert exists(select 1 from lumen_commands.ranking_members where user_id = account_held and not participating),
    'an existing choice is kept';

  -- Unchanged for an account without merged results: a nickname alone joins nothing.
  perform pg_temp.act(plain, false);
  assert lumen_commands.set_nickname('Simple1361') = 'Simple1361';
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = plain), 'no ranked result, no ranking row';
end $$;
rollback;
