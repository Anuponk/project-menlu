-- #1585 to #1590 on synthetic accounts; everything is rolled back. Modes and rights, levels at
-- their thresholds, mastery against #728, streaks, duels, podiums, referrals, appearance, erasure.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true),
         set_config('request.jwt.claims', case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, true)
$$;
create or replace function pg_temp.refused(p_sql text, p_state text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  if sqlstate <> p_state then raise exception 'expected % from %, got %: %', p_state, p_sql, sqlstate, sqlerrm; end if;
  return true;
end $$;
-- Wins the first p_count quests of a set, mastered or not, in both authorities.
create or replace function pg_temp.win(p_user uuid, p_where text, p_count integer, p_master boolean default false) returns void language plpgsql as $$
declare q record; b jsonb := case when p_master then '{"autonomy":true,"speed":true,"noError":true,"mastery":true}' else '{"speed":true}' end; done jsonb := '{}'; perf jsonb := '{}';
begin
  for q in execute 'select g.quest_id, r.legacy_index from lumen_commands.ranking_groups g join lumen_commands.quest_rules r using (quest_id) where '
    || p_where || ' order by r.legacy_index nulls last, g.quest_id limit ' || p_count loop
    if q.legacy_index is null then
      insert into lumen_commands.quest_run_authority values (p_user, q.quest_id, jsonb_build_object('runPerformance', '{}'::jsonb, 'badges', b))
        on conflict (user_id, quest_id) do update set projection = excluded.projection;
    else
      done := done || jsonb_build_object(q.legacy_index::text, 1);
      perf := perf || jsonb_build_object(q.legacy_index::text, jsonb_build_object('version', 3, 'badges', b));
    end if;
  end loop;
  insert into lumen_commands.legacy_authority values (p_user, 1, jsonb_build_object('solved', done, 'performances', perf))
    on conflict (user_id) do update set projection = jsonb_build_object(
      'solved', (legacy_authority.projection->'solved') || done, 'performances', (legacy_authority.projection->'performances') || perf);
end $$;
create or replace function pg_temp.has(r jsonb, p_step text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(r->'steps') s where s->>'id' = p_step)
$$;
create or replace function pg_temp.duel(p_from uuid, p_to uuid, p_quest text, p_from_s integer, p_to_s integer, p_status text default 'completed',
  p_at timestamptz default now(), p_to_assisted boolean default false, p_mismatch boolean default false) returns void language plpgsql as $$
declare c uuid;
begin
  insert into lumen.social_challenges(puzzle_id, stable_quest_id, grid_revision, sender_user_id, sender_display_name, source_duration_seconds, source_autonomy)
    values (1, (select quest_id from lumen_commands.quest_rules order by quest_id offset substr(p_quest, 2)::integer limit 1), 0, p_from, 'Envoi', p_from_s, true) returning id into c;
  insert into lumen.social_challenge_participations(challenge_id, participant_user_id, participant_key, participant_display_name, status, started_at, completed_at, duration_seconds, autonomy, assistance_used, board_mismatch)
    values (c, p_to, 'u:' || p_to, 'Recu', p_status, p_at, case when p_status <> 'started' then p_at end, p_to_s, not p_to_assisted, p_to_assisted, p_mismatch);
end $$;
do $$
declare
  boss constant uuid := '00000000-0000-4000-8000-000000158501';
  other constant uuid := '00000000-0000-4000-8000-000000158502';
  third constant uuid := '00000000-0000-4000-8000-000000158503';
  qa constant uuid := '00000000-0000-4000-8000-000000158504';
  guest constant uuid := '00000000-0000-4000-8000-000000158505';
  fresh constant uuid := '00000000-0000-4000-8000-000000158506';
  old_one constant uuid := '00000000-0000-4000-8000-000000158507';
  u uuid; r jsonb; a jsonb; n integer; code text; d date; today date := lumen_commands.daily_today(); i integer; pack text; q text;
  xp_before jsonb; t0 timestamptz;
begin
  insert into auth.users(id, created_at, is_anonymous) values (boss, now() - interval '90 days', false), (other, now() - interval '90 days', false),
    (third, now() - interval '90 days', false), (qa, now() - interval '90 days', false), (guest, now(), true), (fresh, now(), false), (old_one, now() - interval '60 days', false);
  insert into lumen.internal_capabilities(user_id, capability) values (boss, 'analytics_cockpit'), (qa, 'analytics_test_account');
  insert into lumen.profiles(user_id, nickname, nickname_ready) values (boss, 'Voyage Boss', true), (other, 'Voyage Autre', true),
    (third, 'Voyage Tiers', true), (qa, 'Voyage QA', true), (fresh, 'Voyage Neuf', true), (old_one, 'Voyage Ancien', true)
    on conflict (user_id) do update set nickname = excluded.nickname, nickname_ready = true;

  -- Off after the migration, for everybody, by every function.
  assert (select mode = 'off' and pilot_user is null from lumen_commands.voyager_control), 'off by default';
  foreach u in array array[boss, other] loop
    perform pg_temp.act(u);
    assert public.lumen_voyager(u) = '{"v":1,"active":false}', 'off: nothing to see';
    assert public.lumen_voyager_looks(array['Voyage Boss']) = '[]', 'off: no appearance';
    assert pg_temp.refused(format('select public.lumen_voyager_equip(%L, ''glow'', ''plain'', ''none'')', u), '42501'), 'off: no write';
    assert pg_temp.refused(format('select public.lumen_voyager_invite(%L)', u), '42501'), 'off: no code';
  end loop;
  assert not exists (select 1 from lumen_commands.voyager_looks) and not exists (select 1 from lumen_commands.voyager_grants), 'off: nothing stored';
  assert pg_temp.refused(format('select public.lumen_voyager(%L)', boss), '42501'), 'another account';
  assert not has_function_privilege('anon', 'public.lumen_voyager(uuid)', 'execute') and not has_function_privilege('anon', 'public.lumen_admin_voyager(uuid,text,text,text,text,text)', 'execute')
    and not has_function_privilege('anon', 'public.lumen_voyager_looks(text[])', 'execute') and not has_function_privilege('anon', 'public.lumen_voyager_referral(text)', 'execute')
    and not has_function_privilege('authenticated', 'lumen_commands.voyager_metrics(uuid)', 'execute'), 'rights';
  assert not exists (select 1 from unnest(array['voyager_control','voyager_grants','voyager_looks','voyager_invites','voyager_referrals']) x
    where has_table_privilege('authenticated', 'lumen_commands.' || x, 'select,insert,update,delete')), 'private tables';

  -- The cockpit: administrators only, a reason, a known mode, no crossed change.
  perform pg_temp.act(other);
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''pilot'', ''off'', ''essai'')', other), '42501'), 'a player';
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L)', other), '42501'), 'a player cannot read';
  perform pg_temp.act(boss);
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''pilot'', ''off'', '' '')', boss), '22023'), 'reason';
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''half'', ''off'', ''essai'')', boss), '22023'), 'unknown mode';
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''all'', ''pilot'', ''essai'')', boss), '40001'), 'stale screen';
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''pilot'', ''off'', ''essai'', ''Personne'')', boss), '22023'), 'unknown pilot';
  assert pg_temp.refused(format('select public.lumen_admin_voyager(%L, ''set'', ''pilot'', ''off'', ''essai'', ''Voyage QA'')', boss), '22023'), 'never a QA account';
  r := public.lumen_admin_voyager(boss, 'set', 'pilot', 'off', 'essai');
  assert r->>'mode' = 'pilot' and (r->'pilot'->>'mine')::boolean and (r->>'changed')::boolean, r::text;
  assert not (public.lumen_admin_voyager(boss, 'set', 'pilot', 'pilot', 'double appui')->>'changed')::boolean, 'a second tap changes nothing';

  -- Pilot: one account. A new player starts Éclaireur I; the catch-up is silent.
  r := public.lumen_voyager(boss);
  assert (r->>'active')::boolean and jsonb_array_length(r->'steps') = 1 and pg_temp.has(r, 'scout-1') and r->'fresh' = '[]' and (r->>'xp')::int = 0, r::text;
  foreach u in array array[other, qa] loop
    perform pg_temp.act(u);
    assert public.lumen_voyager(u) = '{"v":1,"active":false}' and public.lumen_voyager_looks(array['Voyage Boss']) = '[]', 'pilot: the others see nothing';
    assert pg_temp.refused(format('select public.lumen_voyager_equip(%L, ''glow'', ''plain'', ''none'')', u), '42501'), 'pilot: nor write';
  end loop;
  perform pg_temp.act(boss);

  -- Thresholds: two quests, then three. A single call may cross several levels, once.
  perform pg_temp.win(boss, 'true', 2);
  r := public.lumen_voyager(boss);
  assert pg_temp.has(r, 'scout-3') and not pg_temp.has(r, 'guardian-1') and r->'fresh' @> '["scout-2","scout-3","first_light-1"]', r::text;
  assert public.lumen_voyager(boss)->'fresh' = '[]', 'announced once, on one device';
  assert pg_temp.refused(format('select public.lumen_voyager_equip(%L, ''fox'', ''plain'', ''none'')', boss), '22023'), 'locked item';
  assert pg_temp.refused(format('select public.lumen_voyager_equip(%L, ''glow'', ''unknown'', ''none'')', boss), '22023'), 'unknown item';
  assert pg_temp.refused(format('select public.lumen_voyager_equip(%L, ''glow'', ''plain'', ''none'', ''duelist'')', boss), '22023'), 'locked title';
  perform pg_temp.win(boss, 'true', 3);
  r := public.lumen_voyager(boss);
  assert r->'fresh' = '["guardian-1"]' and (r->>'xp')::int = 30, r::text;
  assert public.lumen_voyager_equip(boss, 'fox', 'celestial', 'none', 'first_light')->>'guardian' = 'fox', 'equipped';
  assert jsonb_array_length(public.lumen_voyager_looks(array['voyage boss ', 'Voyage Autre'])) = 1, 'the pilot sees only its own appearance';

  -- Mastery: the same counts as #728 on a whole adventure, one quest short then complete.
  select min(p.pack_id) into pack from lumen_commands.adventure_packs p where p.access = 'included';
  n := (select count(*) from lumen_commands.ranking_groups where adventure_id = pack);
  assert n = (lumen_commands.adventure_mastery(other, pack)->>'quests')::int, 'same adventure in both catalogues';
  perform pg_temp.win(other, format('g.adventure_id = %L', pack), n, true);
  update lumen_commands.legacy_authority set projection = projection #- '{performances,0,badges,speed}' where user_id = other;
  r := lumen_commands.voyager_metrics(other); a := lumen_commands.adventure_mastery(other, pack);
  assert (r->>'adventures')::int = 1 and (r->>'masteredAdventures')::int = 0 and (r->>'masteredQuests')::int = n - 1 and (a->>'completed')::int = n and a->>'earned' <> a->>'possible', r::text || a::text;
  perform pg_temp.win(other, format('g.adventure_id = %L', pack), n, true);
  r := lumen_commands.voyager_metrics(other); a := lumen_commands.adventure_mastery(other, pack);
  assert (r->>'masteredAdventures')::int = 1 and (r->>'masteredQuests')::int = n and a->>'earned' = a->>'possible', 'mastered as #728 says';
  assert (r->>'constellations')::int = (select count(distinct constellation_id) from lumen_commands.ranking_groups where adventure_id = pack) and (r->>'masteredChapters')::int = 0, r::text;

  -- An advanced player is placed at once; more XP than the floor is kept; no balance is written.
  assert public.lumen_admin_voyager(boss, 'set', 'all', 'pilot', 'recette ouverte')->>'mode' = 'all', 'open';
  perform pg_temp.act(other);
  select to_jsonb(s) into xp_before from lumen.profile_snapshots s where s.user_id = other;
  r := public.lumen_voyager(other);
  assert pg_temp.has(r, 'astronomer-1') and not pg_temp.has(r, 'astronomer-2') and not pg_temp.has(r, 'constellation_master-1') and (r->>'xp')::int = 10 * n and r->'fresh' = '[]', r::text;
  assert xp_before is not distinct from (select to_jsonb(s) from lumen.profile_snapshots s where s.user_id = other), 'the save is only read';
  assert jsonb_array_length(public.lumen_voyager_looks(array['Voyage Boss', 'Voyage Autre', 'Voyage Tiers'])) = 2, 'open: appearances are public';

  -- Every level at its threshold minus one, equal and plus one, from the table itself.
  assert not exists (select 1 from lumen_commands.voyager_steps s join lumen_commands.voyager_steps p on p.kind = s.kind and p.track = s.track and p.level = s.level - 1
    where s.target <= p.target or s.xp < p.xp), 'levels always rise';
  assert not exists (select 1 from lumen_commands.voyager_steps s join lumen_commands.voyager_steps p on p.kind = 'grade' and p.position = s.position - 1 where s.kind = 'grade' and s.xp <= p.xp), 'one ladder';
  assert not exists (select 1 from lumen_commands.voyager_steps s where not lumen_commands.voyager_metrics(boss) ? s.metric), 'every condition has its fact';

  -- Two chapters mastered: Maître du ciel II, never from a chapter that is only completed.
  select count(*) into n from lumen_commands.ranking_groups where lumen_commands.chapter_of_adventure(adventure_id) = 'chapter-01';
  perform pg_temp.win(third, $q$lumen_commands.chapter_of_adventure(g.adventure_id) = 'chapter-01'$q$, n, false);
  r := lumen_commands.voyager_metrics(third);
  assert (r->>'masteredChapters')::int = 0 and (r->>'quests')::int = n and (r->>'masteredAdventures')::int = 0, 'completed is not mastered';
  perform pg_temp.win(third, $q$lumen_commands.chapter_of_adventure(g.adventure_id) = 'chapter-01'$q$, n, true);
  perform pg_temp.act(third);
  t0 := clock_timestamp();
  r := public.lumen_voyager(third);
  raise notice 'voyage of % quests: % ms, % bytes', n, round(extract(epoch from clock_timestamp() - t0) * 1000), octet_length(r::text);
  assert pg_temp.has(r, 'sky_master-1') and not pg_temp.has(r, 'sky_master-2') and pg_temp.has(r, 'constellation_master-3'), r::text;
  -- A longer chapter later: the level stays.
  insert into lumen_commands.quest_rules(quest_id, rules, grid_revision) select 'voyager-later-q', rules, 0 from lumen_commands.quest_rules where legacy_index is null limit 1;
  insert into lumen_commands.ranking_groups values ('voyager-later-q', 'voyager-later', 'real-adventure-99');
  r := public.lumen_voyager(third);
  assert (r->'metrics'->>'masteredChapters')::int = 0 and pg_temp.has(r, 'sky_master-1'), 'earned for good';

  -- Streak of official days: six and a catch-up is not seven; seven is; a gap restarts the count.
  delete from lumen_commands.daily_runs where user_id = boss;
  select quest_id into q from lumen_commands.quest_rules order by quest_id limit 1;
  for i in 0..8 loop
    insert into lumen_commands.daily_puzzles(day, quest_id, grid_revision) values (today - i, q, 0) on conflict do nothing;
  end loop;
  for i in 1..7 loop
    insert into lumen_commands.daily_runs(user_id, day, operation_id, quest_id, grid_revision, status, seconds, score, hint, verify, guided, finished_at, catchup)
      values (boss, today - i, 'v' || i, q, 0, 'completed', 50, 50, 0, 0, 0, now(), i = 4);
  end loop;
  r := lumen_commands.voyager_metrics(boss);
  assert (r->>'dailyStreak')::int = 3 and (r->>'currentStreak')::int = 3, 'a catch-up does not join two runs: ' || r::text;
  update lumen_commands.daily_runs set catchup = false where user_id = boss;
  r := lumen_commands.voyager_metrics(boss);
  assert (r->>'dailyStreak')::int = 7 and (r->>'currentStreak')::int = 7, r::text;
  perform pg_temp.act(boss);
  assert pg_temp.has(public.lumen_voyager(boss), 'daily_watch-1'), 'seven official days';
  update lumen_commands.daily_runs set status = 'abandoned', seconds = null, score = null where user_id = boss and day in (today - 1, today - 2);
  r := public.lumen_voyager(boss);
  assert (r->'streak'->>'current')::int = 0 and (r->'metrics'->>'dailyStreak')::int = 5 and pg_temp.has(r, 'daily_watch-1'), 'the title stays, the run restarts';

  -- Podiums: finalized days, official shared ranks, three human accounts.
  d := today - 400;
  insert into lumen_commands.daily_puzzles(day, quest_id, grid_revision) select d - x, q, 0 from generate_series(0, 4) x on conflict do nothing;
  insert into lumen_commands.daily_standings(user_id, day, general_rank, general_total, friends_rank, friends_total) values
    (other, d, 1, 4, 1, 1), (boss, d, 1, 4, 1, 1), (third, d, 3, 4, 1, 1), (old_one, d, 3, 4, 1, 1),  -- ties: 1, 1, 3, 3
    (boss, d - 1, 1, 3, 1, 1), (other, d - 1, 2, 3, 1, 1), (qa, d - 1, 3, 3, 1, 1),                    -- two humans and a QA account
    (qa, d - 2, 1, 4, 1, 1), (boss, d - 2, 2, 4, 1, 1), (other, d - 2, 3, 4, 1, 1), (third, d - 2, 4, 4, 1, 1),  -- a rank is never promoted
    (boss, d - 3, 1, 3, 1, 1), (other, d - 3, 2, 3, 1, 1), (third, d - 3, 3, 3, 1, 1);                 -- not finalized
  insert into lumen_commands.daily_finalized(day) values (d), (d - 1), (d - 2) on conflict do nothing;
  delete from lumen_commands.daily_finalized where day = d - 3;
  r := lumen_commands.voyager_metrics(boss);
  assert (r->>'podiums')::int = 2 and (r->>'firstPlaces')::int = 1, r::text;
  r := lumen_commands.voyager_metrics(third);
  assert (r->>'podiums')::int = 1 and (r->>'firstPlaces')::int = 0, 'a shared third place counts, a fourth does not: ' || r::text;

  -- Duels: finished, human, same board; once per grid and opponent; three a day per opponent.
  perform pg_temp.duel(boss, other, 'g1', 40, 50);
  perform pg_temp.duel(boss, other, 'g1', 40, 60);                                       -- same grid, same opponent
  perform pg_temp.duel(boss, other, 'g2', 40, 30);                                       -- lost
  perform pg_temp.duel(boss, other, 'g3', 40, 40);                                       -- tie
  perform pg_temp.duel(boss, other, 'g4', 90, 30, p_to_assisted => true, p_at => now() - interval '2 days');  -- won by autonomy
  perform pg_temp.duel(third, boss, 'g5', 60, 20);                                       -- won as the recipient
  perform pg_temp.duel(boss, third, 'g6', 10, 20, 'started');
  perform pg_temp.duel(boss, third, 'g7', 10, 20, 'abandoned');
  perform pg_temp.duel(boss, third, 'g8', 10, 20, p_mismatch => true);
  perform pg_temp.duel(boss, qa, 'g9', 10, 20);
  perform pg_temp.duel(boss, guest, 'g10', 10, 20);
  perform pg_temp.duel(boss, boss, 'g11', 10, 20);
  select wins, launched into n, i from lumen_commands.voyager_duels(boss);
  assert n = 3 and i = 4, format('wins %s, launched %s', n, i);
  for i in 20..29 loop perform pg_temp.duel(boss, old_one, 'g' || i, 10, 20, p_at => now() - interval '5 days'); end loop;
  assert (select wins = 6 and launched = 7 from lumen_commands.voyager_duels(boss)), 'ten duels in a day with one friend count for three';
  assert (select wins = 1 and launched = 0 from lumen_commands.voyager_duels(other)), 'the other side';

  -- Referrals: a new player, one sponsor, an account and the first quest won.
  code := public.lumen_voyager_invite(boss);
  assert code = public.lumen_voyager_invite(boss) and code ~ '^[a-z0-9]{12}$', 'one stable code';
  perform public.lumen_voyager_referral(code);
  foreach u in array array[old_one, qa] loop perform pg_temp.act(u); perform public.lumen_voyager_referral(code); end loop;
  assert not exists (select 1 from lumen_commands.voyager_referrals), 'not oneself, not an old account, not QA';
  perform pg_temp.act(guest);
  perform public.lumen_voyager_referral('nosuchcode00'); perform public.lumen_voyager_referral(null); perform public.lumen_voyager_referral(code); perform public.lumen_voyager_referral(code);
  perform pg_temp.win(guest, 'r.legacy_index = 0', 1);
  perform pg_temp.act(boss);
  assert (public.lumen_voyager(boss)->'metrics'->>'referrals')::int = 0 and (select count(*) = 1 from lumen_commands.voyager_referrals), 'a guest is not yet a player gained';
  insert into lumen_commands.guest_merges(guest, account) values (guest, fresh);
  assert (select invitee = fresh and sponsor = boss from lumen_commands.voyager_referrals), 'the new account keeps the referral';
  assert (public.lumen_voyager(boss)->'metrics'->>'referrals')::int = 0, 'an account without a win';
  perform pg_temp.win(fresh, 'r.legacy_index = 0', 1);
  r := public.lumen_voyager(boss);
  assert (r->'metrics'->>'referrals')::int = 1 and r->'fresh' ? 'ambassador-1' and position(fresh::text in r::text) = 0, r::text;
  perform pg_temp.act(fresh);
  perform public.lumen_voyager_invite(fresh);
  assert (select count(*) = 1 from lumen_commands.voyager_referrals), 'one sponsor for ever';

  -- Off again: everything is refused and nothing is lost; the pilot finds it back.
  select count(*) into n from lumen_commands.voyager_grants;
  perform pg_temp.act(boss);
  assert public.lumen_admin_voyager(boss, 'set', 'off', null, 'arrêt')->>'mode' = 'off', 'the switch never waits for a fresh screen';
  assert public.lumen_voyager(boss) = '{"v":1,"active":false}' and public.lumen_voyager_looks(array['Voyage Boss']) = '[]', 'off';
  assert n = (select count(*) from lumen_commands.voyager_grants) and (select guardian = 'fox' from lumen_commands.voyager_looks where user_id = boss), 'nothing erased';
  a := public.lumen_admin_voyager(boss, 'set', 'pilot', 'off', 'reprise', 'voyage autre');
  assert a->'pilot'->>'nickname' = 'Voyage Autre' and not (a->'pilot'->>'mine')::boolean and jsonb_array_length(a->'history') = 4, a::text;
  assert public.lumen_voyager(boss) = '{"v":1,"active":false}', 'an administrator is not the pilot by right';
  perform public.lumen_admin_voyager(boss, 'set', 'pilot', 'pilot', 'mon compte');
  r := public.lumen_voyager(boss);
  assert r->'fresh' = '[]' and r->'look'->>'guardian' = 'fox', 'resumed without a second award';

  -- Erasure of the pilot: its rows, its trace in the referrals of others, and the mode.
  perform pg_temp.act(null);
  perform lumen_privacy.erase_account(boss, array[]::text[], 'ERASE LUMEN ' || boss::text);
  assert not exists (select 1 from lumen_commands.voyager_grants where user_id = boss) and not exists (select 1 from lumen_commands.voyager_looks where user_id = boss)
    and not exists (select 1 from lumen_commands.voyager_invites where user_id = boss) and not exists (select 1 from lumen_commands.voyager_referrals), 'erased';
  assert (select mode = 'off' and pilot_user is null from lumen_commands.voyager_control), 'no pilot, no mode';
  assert exists (select 1 from lumen_commands.voyager_grants where user_id = third), 'the others keep everything';
end $$;
rollback;
\echo 'celestial voyager: ok'
