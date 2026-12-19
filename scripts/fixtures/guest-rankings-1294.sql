-- #1294 lot 1: guests in the campaign rankings, their pseudonym, and the carrying over of
-- their performances to an account. Disposable identities only; everything is rolled back.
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
  g_one constant uuid := '00000000-0000-4000-8000-000000012941';
  g_two constant uuid := '00000000-0000-4000-8000-000000012942';
  acc constant uuid := '00000000-0000-4000-8000-000000012943';
  g_stranger constant uuid := '00000000-0000-4000-8000-000000012944';
  acc_out constant uuid := '00000000-0000-4000-8000-000000012945';
  g_late constant uuid := '00000000-0000-4000-8000-000000012946';
  g_timed constant uuid := '00000000-0000-4000-8000-000000012947';
  tq text;
  tidx integer;
  trev integer;
  started timestamptz;
  facts jsonb;
  q text[];
  r integer[];
  pseudonym text;
  again text;
  ticket text;
  result jsonb;
  board jsonb;
begin
  insert into auth.users(id) values (g_one), (g_two), (acc), (g_stranger), (acc_out), (g_late), (g_timed);
  insert into lumen_commands.ranking_control(singleton, activated_at, automatic_after)
  values (true, now() - interval '1 day', now() - interval '1 day')
  on conflict (singleton) do update set activated_at = excluded.activated_at, automatic_after = excluded.automatic_after;
  select array_agg(quest_id order by quest_id), array_agg(grid_revision order by quest_id) into q, r
  from (select quest_id, grid_revision from lumen_commands.quest_rules order by quest_id limit 3) x;
  assert array_length(q, 1) = 3, 'three ranked quests to play';

  -- The switch is closed by default: nothing is open to a guest, nothing changes for accounts.
  assert not lumen_commands.guest_rankings_open();
  assert not public.lumen_guest_rankings_open(), 'a visitor learns the switch is closed';
  assert has_function_privilege('anon', 'public.lumen_guest_rankings_open()', 'execute');
  perform pg_temp.act(g_one, true);
  assert pg_temp.refused('select lumen_commands.set_nickname(''Lune'')', '42501'), 'a guest never chooses a nickname';
  assert pg_temp.refused('select lumen_commands.daily_caller()', '42501'), 'the official daily challenge is for accounts';
  assert pg_temp.refused('select lumen_commands.ranking_membership(true, null)', '42501');
  perform lumen_commands.ranking_auto(now());
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = g_one), 'no membership while closed';
  assert not exists(select 1 from lumen.profiles where user_id = g_one and nickname_ready), 'no pseudonym while closed';
  assert pg_temp.refused(format('select lumen_commands.ranking_board(%L, %s)', q[1], r[1]), '42501'), 'no ranking read while closed';
  assert pg_temp.refused(format('select lumen_commands.competition_ranking(''quest'', %L, %s, null, ''general'', 0, 13)', q[1], r[1]), '42501');
  assert lumen_commands.guest_identity() = '{"open": false}';
  assert pg_temp.refused('select lumen_commands.guest_merge(repeat(''a'', 64))', '42501'), 'a guest session merges nothing';

  -- The pseudonym shape is reserved, whatever the case; other nicknames are unchanged.
  perform pg_temp.act(acc, false);
  assert pg_temp.refused('select lumen_commands.set_nickname(''Gardien-4821'')', '22023'), 'an account cannot pass for a guest';
  assert pg_temp.refused('select lumen_commands.set_nickname(''explorateur-0007'')', '22023');
  assert lumen_commands.set_nickname('Gardien4821') = 'Gardien4821', 'only the exact g_one shape is reserved';
  assert lumen_commands.set_nickname('Astrid') = 'Astrid';
  assert pg_temp.refused('select lumen_commands.guest_identity()', '42501'), 'an account has no guest identity';
  assert pg_temp.refused('select lumen_commands.guest_merge_ticket()', '42501');

  -- Open: at its first ranked run the guest receives a stable, unique pseudonym.
  update lumen_commands.feature_flags set enabled = true where name = 'guest_rankings';
  assert public.lumen_guest_rankings_open();
  perform pg_temp.act(g_one, true);
  assert pg_temp.refused('select lumen_commands.set_nickname(''Lune'')', '42501'), 'still no chosen nickname';
  assert pg_temp.refused('select lumen_commands.daily_caller()', '42501'), 'still no official daily challenge';
  assert pg_temp.refused('select lumen_commands.competition_ranking(''daily'', null, 0, current_date, ''general'', 0, 13)', '42501');
  assert pg_temp.refused('select lumen_commands.competition_ranking(''week'', null, 0, current_date, ''general'', 0, 13)', '42501');
  perform lumen_commands.ranking_auto(now());
  select nickname into pseudonym from lumen.profiles where user_id = g_one and nickname_ready;
  assert lumen_commands.guest_pseudonym_shape(pseudonym), 'a server-given pseudonym: ' || coalesce(pseudonym, 'none');
  assert exists(select 1 from lumen_commands.ranking_members where user_id = g_one and participating and nickname = pseudonym);
  perform lumen_commands.ranking_auto(now());
  assert lumen_commands.guest_pseudonym(g_one) = pseudonym, 'stable for the profile';
  result := lumen_commands.guest_identity();
  assert result->>'pseudonym' = pseudonym and (result->>'participating')::boolean and not (result->>'merged')::boolean;

  -- A pseudonym already taken is never given twice.
  perform set_config('lumen.guest_pseudonym', 'Veilleur-0001', true);
  insert into lumen.profiles(user_id, nickname) values (g_stranger, 'Veilleur-0001');
  perform set_config('lumen.guest_pseudonym', '', true);
  perform pg_temp.act(g_two, true);
  perform lumen_commands.ranking_auto(now());
  select nickname into again from lumen.profiles where user_id = g_two;
  assert again <> pseudonym and lumen_commands.guest_pseudonym_shape(again);
  update lumen.profiles set nickname = null where user_id = g_stranger;

  -- Guests appear in the rankings under their pseudonym, never with an identifier.
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values
    (g_one, q[1], r[1], 40, 0), (g_one, q[2], r[2], 90, 15), (g_one, q[3], r[3], 70, 0);
  perform pg_temp.act(acc, false);
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values
    (acc, q[1], r[1], 60, 0), (acc, q[2], r[2], 50, 0);
  perform lumen_commands.ranking_auto(now());
  board := lumen_commands.ranking_board(q[1], r[1]);
  assert exists(select 1 from jsonb_array_elements(board->'rows') x where x->>'nickname' = pseudonym and not (x->>'virtual')::boolean),
    'the guest is in the quest ranking: ' || board::text;
  assert board::text !~ '00000000-0000-4000-8000', 'no identifier exposed';
  perform pg_temp.act(g_one, true);
  board := lumen_commands.ranking_board(q[1], r[1]);
  assert (board->'personal'->>'place')::integer = 1 and board->'personal'->>'nickname' = pseudonym, 'the guest sees its real rank';

  -- Withdrawal: the guest leaves the rankings, and stays out until it rejoins.
  perform lumen_commands.ranking_membership(false, null);
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id = g_one);
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = g_one);
  perform lumen_commands.ranking_auto(now());
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = g_one), 'a withdrawal stands';
  perform lumen_commands.ranking_membership(true, 'Choisi');
  assert exists(select 1 from lumen_commands.ranking_members where user_id = g_one and nickname = pseudonym), 'back under the same pseudonym';
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values
    (g_one, q[1], r[1], 40, 0), (g_one, q[2], r[2], 90, 15), (g_one, q[3], r[3], 70, 0);

  -- Tickets: asked by the guest session only, kept as hashes, at most five per g_one.
  for i in 1..6 loop ticket := lumen_commands.guest_merge_ticket(); end loop;
  assert ticket ~ '^[0-9a-f]{64}$';
  assert (select count(*) from lumen_commands.guest_merge_tickets where guest = g_one) = 5;
  assert not exists(select 1 from lumen_commands.guest_merge_tickets where ticket_hash = ticket), 'never stored in clear';

  -- Carrying over to the acc: the better result of each quest, no double entry.
  perform pg_temp.act(acc, false);
  assert pg_temp.refused('select lumen_commands.guest_merge(''not-a-ticket'')', '22023');
  assert lumen_commands.guest_merge(repeat('b', 64)) = '{"status": "unknown"}';
  result := lumen_commands.guest_merge(ticket);
  assert result->>'status' = 'merged' and (result->>'scores')::integer = 3 and (result->>'kept')::integer = 2
    and not (result->>'replay')::boolean, result::text;
  assert (select score from lumen_commands.ranking_scores where user_id = acc and quest_id = q[1]) = 40, 'the guest''s better time';
  assert (select score from lumen_commands.ranking_scores where user_id = acc and quest_id = q[2]) = 50, 'the account''s record is never replaced by a worse one';
  assert (select score from lumen_commands.ranking_scores where user_id = acc and quest_id = q[3]) = 70, 'a quest only the guest played';
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id = g_one), 'no double entry';
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = g_one);
  assert exists(select 1 from lumen_commands.ranking_members where user_id = acc and participating and nickname = 'Astrid'),
    'the account appears under its own nickname';
  assert (select not nickname_ready and ranking_opted_out from lumen.profiles where user_id = g_one), 'pseudonym released, g_one out for good';
  board := lumen_commands.ranking_board(q[1], r[1]);
  assert not exists(select 1 from jsonb_array_elements(board->'rows') x where x->>'nickname' = pseudonym);
  assert (board->'personal'->>'score')::integer = 40;

  -- Idempotent: a replay changes nothing; another account cannot take the same g_one.
  result := lumen_commands.guest_merge(ticket);
  assert result->>'status' = 'merged' and (result->>'replay')::boolean and (result->>'kept')::integer = 2;
  assert (select count(*) from lumen_commands.ranking_scores where user_id = acc) = 3;
  perform pg_temp.act(g_stranger, false);
  assert lumen_commands.guest_merge(ticket) = '{"status": "claimed"}';
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id = g_stranger);
  perform pg_temp.act(g_one, true);
  perform lumen_commands.ranking_auto(now());
  assert not exists(select 1 from lumen_commands.ranking_members where user_id = g_one), 'a carried-over guest never comes back';

  -- An accountount that withdrew from the rankings receives nothing; the guest still leaves.
  perform pg_temp.act(acc_out, false);
  perform lumen_commands.ranking_membership(false, null);
  perform pg_temp.act(g_two, true);
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values (g_two, q[1], r[1], 30, 0);
  ticket := lumen_commands.guest_merge_ticket();
  perform pg_temp.act(acc_out, false);
  result := lumen_commands.guest_merge(ticket);
  assert result->>'status' = 'merged' and (result->>'kept')::integer = 0;
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id in (acc_out, g_two));

  -- A ticket expires after 30 days.
  perform pg_temp.act(g_late, true);
  ticket := lumen_commands.guest_merge_ticket();
  update lumen_commands.guest_merge_tickets set created_at = now() - interval '31 days' where guest = g_late;
  perform pg_temp.act(g_stranger, false);
  assert lumen_commands.guest_merge(ticket) = '{"status": "unknown"}';

  -- Recette du 19/12: a guest's win sent as the page now sends it, with its official timing.
  -- The guest's own profile keeps the official time, penalties included, and the ranking
  -- publishes that same time: the rank shown and the time of the reopened quest agree.
  perform pg_temp.act(g_timed, true);
  insert into lumen.profile_snapshots(user_id, payload) values (g_timed,
    '{"solved":{},"historyBackup":{},"badges":{},"stars":{},"performances":{},"noHint":{},"daily":{"dates":{},"rewards":{}},"challenges":{},"xp":0,"skyScore":0,"skyHistoryVersion":4,"shards":3}');
  select quest_id, legacy_index, grid_revision into tq, tidx, trev
  from lumen_commands.quest_rules where legacy_index is not null order by legacy_index limit 1;
  started := clock_timestamp() - interval '2 minutes';
  assert public.lumen_ranking_begin('guest-official-time', tq, trev, started)->'eligible' = 'true';
  facts := jsonb_build_object('seconds', 60, 'assistanceUsed', true, 'hintUsed', true, 'mistakeCommitted', false,
    'qualifying', true, 'challengeFailed', false, 'qualifiedDay', current_date::text, 'qualifiedAt', started,
    'timing', jsonb_build_object('version', 1, 'gridRevision', trev, 'helpUses', '{"hint":1,"verify":1,"guided":0}'::jsonb));
  perform public.lumen_commit_legacy_command('guest-official-time', g_timed, tq, facts);
  assert (select payload->'performances'->(tidx::text)->'officialTimes'->(trev::text) = '80'
    from lumen.profile_snapshots where user_id = g_timed), 'the guest profile keeps 60 s + 15 s + 5 s';
  assert public.lumen_ranking_finish('guest-official-time', 1, 1)->>'status' = 'confirmed';
  assert (select seconds = 60 and penalty = 20 and score = 80 from lumen_commands.ranking_scores
    where user_id = g_timed and quest_id = tq and grid_revision = trev), 'the ranking publishes the same time';
  assert public.lumen_get_official_records(tq, trev)->'officialTimes'->(trev::text) = '80', 'the guest reads its official record';
  assert public.lumen_ranking_board(tq, trev)->'personal'->>'score' = '80';

  -- Rights: only signed-in sessions call the three entry points; the tables stay closed.
  assert has_function_privilege('authenticated', 'public.lumen_guest_identity()', 'execute');
  assert has_function_privilege('authenticated', 'public.lumen_guest_merge_ticket()', 'execute');
  assert has_function_privilege('authenticated', 'public.lumen_guest_merge(text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_guest_merge(text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_guest_merge_ticket()', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.guest_pseudonym(uuid)', 'execute');
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_merge_tickets', 'select');
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_merges', 'select');
  assert exists(select 1 from lumen_privacy.policy() where rel = 'guest_merge_tickets' and uid_col = 'guest');
  assert exists(select 1 from lumen_privacy.policy() where rel = 'guest_merges' and uid_col = 'account');
  raise notice 'guest rankings (#1294): closed switch, reserved pseudonyms, daily challenge, rankings, withdrawal and carrying over verified';
end $$;
rollback;
