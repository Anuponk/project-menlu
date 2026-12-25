-- #1504 (and the diagnosis rules of #1503): guest journeys on synthetic identities only.
-- Everything is rolled back.
begin;
alter table auth.users add column if not exists is_anonymous boolean not null default false;
alter table auth.users add column if not exists created_at timestamptz default now();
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
create or replace function pg_temp.noon(p_days integer) returns timestamptz language sql as $$
  select ((((now() at time zone 'Europe/Paris')::date + p_days) + time '12:00') at time zone 'Europe/Paris')
$$;
create or replace function pg_temp.run(p_user uuid, p_op text, p_quest text, p_at timestamptz) returns void language sql as $$
  insert into lumen_commands.ranking_runs(user_id, operation_id, quest_id, grid_revision, started_at, issued_at, eligible)
  values (p_user, p_op || '-reset-0', p_quest, 0, p_at, p_at, true)
$$;
create or replace function pg_temp.win(p_user uuid, p_op text, p_quest text, p_at timestamptz) returns void language sql as $$
  insert into lumen_commands.legacy_receipts(user_id, operation_id, request, outcome, recorded_at)
  values (p_user, p_op || '-reset-0', jsonb_build_object('questId', p_quest), '{}', p_at)
$$;
create or replace function pg_temp.journey(p_rev integer, p_signal text, p_at timestamptz, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('rev', p_rev, 'entry', 'direct', 'shown_at', p_at - interval '10 minutes', 'screen', 'play', 'action', 'board',
   'signal', p_signal, 'last_at', p_at, 'platform', 'web', 'version', '1.2.3', 'pending', 0, 'failures', 0,
   'days', jsonb_build_array((p_at at time zone 'Europe/Paris')::date)) || p_more
$$;
create or replace function pg_temp.attempt(p_id text, p_rev integer, p_quest text, p_outcome text, p_signal text, p_at timestamptz, p_more jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'rev', p_rev, 'quest', p_quest, 'kind', 'new', 'started_at', p_at - interval '5 minutes', 'outcome', p_outcome,
   'signal', p_signal, 'last_at', p_at, 'seconds', 120, 'hints', 1, 'verifies', 0, 'guided', 0, 'resets', 0, 'mistake', true, 'backgrounds', 1,
   'resumes', 0, 'screen', 'play', 'action', 'board', 'platform', 'web', 'version', '1.2.3') || p_more
$$;
create or replace function pg_temp.item(p jsonb, p_guest uuid) returns jsonb language sql as $$
  select x from jsonb_array_elements(p->'list') x where (x->>'id')::uuid = p_guest
$$;
create or replace function pg_temp.quest(p jsonb, p_quest text) returns jsonb language sql as $$
  select x from jsonb_array_elements(p->'quests') x where x->>'quest' = p_quest
$$;

do $$
declare
  robot constant uuid := '00000000-0000-4000-8000-000000015041';      -- quest 4, nothing else (#1503)
  gone constant uuid := '00000000-0000-4000-8000-000000015042';       -- won Q1, left Q2 in the background
  quits constant uuid := '00000000-0000-4000-8000-000000015043';      -- confirmed abandon
  broken constant uuid := '00000000-0000-4000-8000-000000015044';     -- error, no action after it
  old constant uuid := '00000000-0000-4000-8000-000000015045';        -- before the measurement
  conv constant uuid := '00000000-0000-4000-8000-000000015046';       -- signed up, went on
  tester constant uuid := '00000000-0000-4000-8000-000000015047';     -- merged into an internal account
  acc constant uuid := '00000000-0000-4000-8000-000000015048';
  acc_internal constant uuid := '00000000-0000-4000-8000-000000015049';
  owner_ constant uuid := '00000000-0000-4000-8000-000000015050';
  stranger constant uuid := '00000000-0000-4000-8000-000000015051';   -- another application's anonymous user
  d3 constant timestamptz := pg_temp.noon(-3);
  r jsonb; d jsonb;
begin
  delete from lumen_commands.signup_funnel; delete from lumen_commands.ranking_runs;
  update auth.users set created_at = now() - interval '400 days' where is_anonymous;
  insert into auth.users(id, is_anonymous, created_at) values (robot, true, d3), (gone, true, d3), (quits, true, d3), (broken, true, d3),
   (old, true, d3), (conv, true, pg_temp.noon(-9)), (tester, true, d3), (stranger, true, d3);
  insert into auth.users(id, is_anonymous, created_at, email_confirmed_at) values (acc, false, pg_temp.noon(-9) + interval '1 hour', now()),
   (acc_internal, false, now() - interval '90 days', now()), (owner_, false, now() - interval '400 days', now());
  insert into lumen.internal_capabilities(user_id, capability) values (owner_, 'analytics_cockpit'), (acc_internal, 'premium_preview');

  -- Rights: guests write, only the cockpit reads, the tables are closed.
  assert has_function_privilege('authenticated', 'public.lumen_guest_journey_sync(jsonb, jsonb, timestamptz)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_guest_journey_sync(jsonb, jsonb, timestamptz)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_admin_guest_journeys_1504(integer, boolean, boolean)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_admin_guest_journey_1504(uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.guest_attempt_rows(timestamptz, uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.guest_journey_rows(timestamptz, uuid)', 'execute');
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_journeys', 'select');
  assert not has_table_privilege('authenticated', 'lumen_commands.guest_attempts', 'select');
  assert (select count(*) from lumen_privacy.policy() where rel in ('guest_journeys', 'guest_attempts') and uid_col = 'guest') = 2;

  -- An account writes nothing; a payload out of the contract is refused as a whole.
  perform pg_temp.act(acc, false);
  assert public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now()), '[]', now()) = false;
  assert not exists(select 1 from lumen_commands.guest_journeys);
  perform pg_temp.act(gone, true);
  assert pg_temp.refused($q$select public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now(), '{"entry":"https://x.test/?mail=a@b.c"}'), '[]', now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now(), '{"last_at":"demain"}'), '[]', now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now()), jsonb_build_array(pg_temp.attempt('a b', 1, 'base-q001', 'open', 'start', now())), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now()), jsonb_build_array(pg_temp.attempt('x', 1, 'base-q001', 'open', 'start', now(), '{"error":"TypeError: secret"}')), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', now()), (select jsonb_agg(pg_temp.attempt('x' || n, 1, 'base-q001', 'open', 'start', now())) from generate_series(1, 11) n), now())$q$, '22023');
  assert not exists(select 1 from lumen_commands.guest_journeys) and not exists(select 1 from lumen_commands.guest_attempts);

  -- gone: Q1 won, Q2 left in the background. Resent, late and out of order calls change nothing.
  perform pg_temp.run(gone, 'g1', 'base-q001', d3); perform pg_temp.win(gone, 'g1', 'base-q001', d3 + interval '3 minutes');
  perform public.lumen_guest_journey_sync(pg_temp.journey(3, 'background', d3 + interval '20 minutes'),
   jsonb_build_array(pg_temp.attempt('g1', 2, 'base-q001', 'won', 'end', d3 + interval '3 minutes'),
    pg_temp.attempt('g2', 3, 'base-q002', 'open', 'background', d3 + interval '20 minutes')), now());
  perform public.lumen_guest_journey_sync(pg_temp.journey(3, 'background', d3 + interval '20 minutes'),
   jsonb_build_array(pg_temp.attempt('g1', 2, 'base-q001', 'won', 'end', d3 + interval '3 minutes')), now());
  perform public.lumen_guest_journey_sync(pg_temp.journey(1, 'start', d3), jsonb_build_array(pg_temp.attempt('g1', 1, 'base-q001', 'open', 'start', d3),
   pg_temp.attempt('g2', 1, 'base-q002', 'open', 'start', d3)), now());
  assert (select last_signal from lumen_commands.guest_journeys where guest = gone) = 'background';
  assert (select string_agg(attempt_id || outcome || last_signal, ',' order by attempt_id) from lumen_commands.guest_attempts where guest = gone) = 'g1wonend,g2openbackground';
  -- A later revision never reopens a closed attempt.
  perform public.lumen_guest_journey_sync(pg_temp.journey(4, 'background', d3 + interval '20 minutes'), jsonb_build_array(pg_temp.attempt('g1', 9, 'base-q001', 'open', 'resume', d3)), now());
  assert (select outcome from lumen_commands.guest_attempts where guest = gone and attempt_id = 'g1') = 'won';

  -- quits: confirmed abandon, on a device whose clock is two hours ahead.
  perform pg_temp.act(quits, true);
  perform public.lumen_guest_journey_sync(pg_temp.journey(1, 'end', d3 + interval '2 hours'),
   jsonb_build_array(pg_temp.attempt('q1', 1, 'base-q001', 'abandoned', 'end', d3 + interval '2 hours')), now() + interval '2 hours');
  assert (select last_at from lumen_commands.guest_attempts where guest = quits) between d3 - interval '1 minute' and d3 + interval '1 minute', 'clock offset';
  -- broken: an error and nothing after it; one win on the device never confirmed.
  perform pg_temp.act(broken, true);
  perform public.lumen_guest_journey_sync(pg_temp.journey(2, 'background', d3, '{"error":"script","pending":1,"failures":3}'),
   jsonb_build_array(pg_temp.attempt('b1', 1, 'base-q001', 'won', 'end', d3 - interval '10 minutes'),
    pg_temp.attempt('b2', 2, 'base-q002', 'open', 'background', d3, '{"error":"script","error_open":true}')), now());
  -- old: only what the server already knew: no event is no abandon.
  perform pg_temp.run(old, 'o1', 'base-q001', d3);
  perform pg_temp.run(robot, 'r4', 'base-q004', d3);
  -- conv: Q1 as a guest, account, Q2 with it on D+1, back on D+7.
  perform pg_temp.run(conv, 'c1', 'base-q001', pg_temp.noon(-9)); perform pg_temp.win(conv, 'c1', 'base-q001', pg_temp.noon(-9) + interval '2 minutes');
  insert into lumen_commands.signup_funnel(journey, step, detail, first_at, last_at) values
   (conv, 'invite_shown', 'constellation', pg_temp.noon(-9), pg_temp.noon(-9)), (conv, 'cta_signup', 'constellation', pg_temp.noon(-9), pg_temp.noon(-9));
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values (conv, acc, pg_temp.noon(-9) + interval '1 hour', 1, 1),
   (tester, acc_internal, d3, 0, 0);
  -- The merge copies the guest's receipt to the account: still one win of one person.
  perform pg_temp.win(acc, 'c1', 'base-q001', pg_temp.noon(-9) + interval '1 hour');
  perform pg_temp.run(acc, 'c2', 'base-q002', pg_temp.noon(-8)); perform pg_temp.win(acc, 'c2', 'base-q002', pg_temp.noon(-8));
  perform pg_temp.run(acc, 'c3', 'base-q003', pg_temp.noon(-2));
  perform pg_temp.run(tester, 't1', 'base-q001', d3);
  -- An older game of an existing account is not part of the journey.
  perform pg_temp.run(acc_internal, 'i0', 'base-q005', now() - interval '20 days');

  -- Reading: capability and parameters.
  assert pg_temp.refused('select public.lumen_admin_guest_journeys_1504(14, false, false)', '42501');
  perform pg_temp.act(acc, false);
  assert pg_temp.refused('select public.lumen_admin_guest_journeys_1504(14, false, false)', '42501');
  assert pg_temp.refused('select public.lumen_admin_guest_journey_1504(null)', '42501');
  perform pg_temp.act(owner_, false);
  assert pg_temp.refused('select public.lumen_admin_guest_journeys_1504(31, false, false)', '22023');
  assert pg_temp.refused('select public.lumen_admin_guest_journeys_1504(14, null, false)', '22023');

  r := public.lumen_admin_guest_journeys_1504(14, false, false);
  assert (r->>'profiles')::int = 5 and (r->>'hiddenSuspect')::int = 1 and (r->>'hiddenInternal')::int = 1, r::text;
  assert pg_temp.item(r, robot) is null and pg_temp.item(r, stranger) is null and pg_temp.item(r, tester) is null, r::text;
  assert pg_temp.item(r, gone)->>'cause' = 'interrupted' and pg_temp.item(r, gone)->>'lastQuest' = 'base-q002'
   and (pg_temp.item(r, gone)->>'questsWon')::int = 1 and (pg_temp.item(r, gone)->>'seconds')::int = 240, pg_temp.item(r, gone)::text;
  assert pg_temp.item(r, quits)->>'cause' = 'abandoned', r::text;
  assert pg_temp.item(r, broken)->>'cause' = 'technical' and (pg_temp.item(r, broken)->>'unconfirmed')::int = 1
   and (pg_temp.item(r, broken)->>'pending')::int = 1, r::text;
  assert pg_temp.item(r, old)->>'cause' = 'unknown' and pg_temp.item(r, old)->>'measured' = 'false', 'no event is no abandon';
  assert pg_temp.item(r, conv)->>'merged' = 'new' and (pg_temp.item(r, conv)->>'attempts')::int = 3
   and (pg_temp.item(r, conv)->>'wins')::int = 2 and pg_temp.item(r, conv)->>'d1' = 'true' and pg_temp.item(r, conv)->>'d7' = 'true', pg_temp.item(r, conv)::text;
  -- Returns: an unfinished window is neither a return nor a loss.
  assert (r->>'d1Due')::int = 5 and (r->>'d1Returned')::int = 1 and (r->>'d7Due')::int = 1 and (r->>'d7Returned')::int = 1, r::text;
  assert jsonb_typeof(pg_temp.item(r, gone)->'d7') = 'null' and pg_temp.item(r, gone)->>'d1' = 'false', pg_temp.item(r, gone)::text;
  -- The funnel counts people, once after a merge; the stops carry their observed cause.
  assert (pg_temp.quest(r, 'base-q001')->>'started')::int = 5 and (pg_temp.quest(r, 'base-q001')->>'won')::int = 3
   and (pg_temp.quest(r, 'base-q001')->>'abandoned')::int = 1, pg_temp.quest(r, 'base-q001')::text;
  assert pg_temp.quest(r, 'base-q001')->'stops' = '{"unknown": 1, "abandoned": 1}'::jsonb, pg_temp.quest(r, 'base-q001')::text;
  assert (pg_temp.quest(r, 'base-q002')->>'started')::int = 3 and (pg_temp.quest(r, 'base-q002')->>'won')::int = 1
   and pg_temp.quest(r, 'base-q002')->'stops' = '{"technical": 1, "interrupted": 1}'::jsonb, pg_temp.quest(r, 'base-q002')::text;
  assert pg_temp.quest(r, 'base-q004') is null and pg_temp.quest(r, 'base-q005') is null, r::text;

  -- Hidden profiles are counted, and shown on request; the robot never counts as an abandon.
  r := public.lumen_admin_guest_journeys_1504(14, true, true);
  assert (r->>'profiles')::int = 7 and (r->>'hiddenSuspect')::int = 0 and (r->>'hiddenInternal')::int = 0, r::text;
  assert pg_temp.item(r, robot)->>'suspect' = 'true' and pg_temp.item(r, robot)->>'cause' = 'unknown', r::text;
  -- A profile with a journal is a real browser of ours, never suspected.
  perform pg_temp.act(robot, true);
  perform public.lumen_guest_journey_sync(pg_temp.journey(1, 'background', d3), '[]', now());
  perform pg_temp.act(owner_, false);
  assert pg_temp.item(public.lumen_admin_guest_journeys_1504(14, false, false), robot)->>'suspect' = 'false';

  -- The timeline: attempts in order, the invitation, the merge; nothing for another application.
  d := public.lumen_admin_guest_journey_1504(conv);
  assert (select string_agg(x->>'attempt_id' || ':' || (x->>'cause') || ':' || (x->>'as_guest'), ',') from jsonb_array_elements(d->'attempts') x)
   = 'c1:won:true,c2:won:false,c3:unknown:false', d::text;
  assert jsonb_array_length(d->'steps') = 2 and d->'profile'->>'mergedAt' is not null, d::text;
  assert position(acc::text in d::text) = 0, 'the account identifier never leaves the reading';
  assert public.lumen_admin_guest_journey_1504(stranger) is null;

  -- Erased with the identity.
  delete from lumen_commands.guest_journeys where guest = robot;
  delete from auth.users where id = gone;
  assert not exists(select 1 from lumen_commands.guest_attempts where guest = gone);
end $$;
rollback;
