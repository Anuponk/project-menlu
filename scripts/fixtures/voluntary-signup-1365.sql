-- #1365 + #1360: the voluntary conversion read before and after the wall's removal.
-- Disposable identities only; everything is rolled back.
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
-- Noon (Paris) of the n-th day after the Paris day of a moment.
create or replace function pg_temp.noon(p_at timestamptz, p_days integer) returns timestamptz language sql as $$
  select ((((p_at at time zone 'Europe/Paris')::date + p_days) + time '12:00') at time zone 'Europe/Paris')
$$;
create or replace function pg_temp.run(p_user uuid, p_op text, p_quest text, p_at timestamptz) returns void language sql as $$
  insert into lumen_commands.ranking_runs(user_id, operation_id, quest_id, grid_revision, started_at, issued_at, eligible)
  values (p_user, p_op, p_quest, 0, p_at, p_at, true)
$$;

do $$
declare
  before_guest constant uuid := '00000000-0000-4000-8000-000000013651';
  before_conv constant uuid := '00000000-0000-4000-8000-000000013652';
  acc_new constant uuid := '00000000-0000-4000-8000-000000013653';
  after_guest constant uuid := '00000000-0000-4000-8000-000000013654';
  after_conv constant uuid := '00000000-0000-4000-8000-000000013655';
  acc_old constant uuid := '00000000-0000-4000-8000-000000013656';
  after_tester constant uuid := '00000000-0000-4000-8000-000000013657';
  acc_internal constant uuid := '00000000-0000-4000-8000-000000013658';
  acc_player constant uuid := '00000000-0000-4000-8000-000000013659';
  owner_ constant uuid := '00000000-0000-4000-8000-000000013660';
  q6_before_guest constant timestamptz := pg_temp.noon(now(), -20);
  q6_before_conv constant timestamptz := pg_temp.noon(now(), -18);
  q6_after_guest constant timestamptz := pg_temp.noon(now(), -9);
  q6_after_conv constant timestamptz := pg_temp.noon(now(), -5);
  q6_tester constant timestamptz := pg_temp.noon(now(), -3);
  r jsonb;
begin
  delete from lumen_commands.signup_funnel;
  delete from lumen_commands.ranking_runs;
  insert into auth.users(id, is_anonymous, created_at) values
   (before_guest, true, now() - interval '21 days'), (before_conv, true, now() - interval '19 days'),
   (after_guest, true, now() - interval '10 days'), (after_conv, true, now() - interval '6 days'),
   (after_tester, true, now() - interval '4 days');
  insert into auth.users(id, is_anonymous, created_at, email_confirmed_at) values
   (acc_new, false, now() - interval '18 days', now() - interval '18 days'),
   (acc_old, false, now() - interval '300 days', now() - interval '300 days'),
   (acc_internal, false, now() - interval '3 days', now()),
   (acc_player, false, now() - interval '100 days', now()),
   (owner_, false, now() - interval '400 days', now());
  insert into lumen.internal_capabilities(user_id, capability) values
   (owner_, 'analytics_cockpit'), (acc_internal, 'premium_preview');

  -- Rights.
  assert has_function_privilege('authenticated', 'public.lumen_admin_voluntary_signup_1365(integer, boolean)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_admin_voluntary_signup_1365(integer, boolean)', 'execute');

  -- The new steps of a guest session: closed lists, the old ones still accepted.
  perform pg_temp.act(after_guest, true);
  perform public.lumen_signup_funnel_step('invite_shown', 'quest_milestone');
  perform public.lumen_signup_funnel_step('invite_continue', 'quest_milestone');
  perform public.lumen_signup_funnel_step('cta_signup', 'ranking');
  perform public.lumen_signup_funnel_step('wall_shown', 'quest_milestone');
  perform public.lumen_signup_funnel_step('invite_shown', '');
  perform public.lumen_signup_funnel_step('invite_shown', 'popup');
  perform public.lumen_signup_funnel_step('cta_signup', 'extra');
  perform public.lumen_signup_funnel_step('invite_declined', 'quest_milestone');
  assert (select string_agg(step || ':' || detail, ',' order by step, detail) from lumen_commands.signup_funnel where journey = after_guest)
   = 'cta_signup:ranking,invite_continue:quest_milestone,invite_shown:quest_milestone,wall_shown:quest_milestone',
   (select string_agg(step || ':' || detail, ',') from lumen_commands.signup_funnel);
  -- The first invitation ever shown is the change: ten days ago.
  update lumen_commands.signup_funnel set first_at = now() - interval '10 days', last_at = now() - interval '10 days'
   where journey = after_guest and step in ('invite_shown', 'invite_continue');
  delete from lumen_commands.signup_funnel where journey = after_guest and step in ('cta_signup', 'wall_shown');

  -- Before the change: one guest who left, one who signed up (new account) and went on.
  -- After: one guest playing on without an account (Q7 as a guest, back at D+1 and D+7);
  -- one who played three quests, then signed up from a constellation invitation into an
  -- existing account after a technical error; one tester merged into an internal account.
  insert into lumen_commands.legacy_receipts(user_id, operation_id, request, outcome, recorded_at) values
   (before_guest, 'v1365-b6', '{"questId":"base-q006"}', '{}', q6_before_guest),
   (before_conv, 'v1365-c6', '{"questId":"base-q006"}', '{}', q6_before_conv),
   (after_guest, 'v1365-g6', '{"questId":"base-q006"}', '{}', q6_after_guest),
   (after_conv, 'v1365-a6', '{"questId":"base-q006"}', '{}', q6_after_conv),
   (after_tester, 'v1365-t6', '{"questId":"base-q006"}', '{}', q6_tester),
   (acc_player, 'v1365-p6', '{"questId":"base-q006"}', '{}', now() - interval '2 days');
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values
   (before_conv, acc_new, q6_before_conv + interval '30 minutes', 6, 6),
   (after_conv, acc_old, q6_after_conv + interval '2 days', 3, 3),
   (after_tester, acc_internal, q6_tester + interval '1 hour', 6, 6);
  perform pg_temp.run(acc_new, 'v1365-n7', 'planned-real-01-q07', q6_before_conv + interval '1 hour');
  perform pg_temp.run(after_guest, 'v1365-g7', 'planned-real-01-q07', q6_after_guest + interval '10 minutes');
  perform pg_temp.run(after_guest, 'v1365-g8', 'planned-real-01-q08', pg_temp.noon(q6_after_guest, 1));
  perform pg_temp.run(after_guest, 'v1365-g9', 'planned-real-01-q09', pg_temp.noon(q6_after_guest, 7));
  perform pg_temp.run(after_conv, 'v1365-a5', 'base-q005', q6_after_conv - interval '1 hour');
  perform pg_temp.run(after_conv, 'v1365-a6', 'base-q006', q6_after_conv - interval '5 minutes');
  perform pg_temp.run(after_conv, 'v1365-a7', 'planned-real-01-q07', q6_after_conv + interval '1 hour');
  perform pg_temp.run(acc_old, 'v1365-o8', 'planned-real-01-q08', q6_after_conv + interval '3 days');
  perform pg_temp.run(acc_internal, 'v1365-i7', 'planned-real-01-q07', q6_tester + interval '2 hours');
  perform pg_temp.run(acc_player, 'v1365-p8', 'planned-real-01-q08', now() - interval '1 day');
  insert into lumen_commands.signup_funnel(journey, step, detail, first_at, last_at) values
   (after_conv, 'invite_shown', 'constellation', q6_after_conv + interval '1 day', q6_after_conv + interval '1 day'),
   (after_conv, 'cta_signup', 'constellation', q6_after_conv + interval '1 day', q6_after_conv + interval '1 day'),
   (after_conv, 'cta_signin', 'menu', q6_after_conv + interval '3 days', q6_after_conv + interval '3 days'),
   (after_conv, 'request_result', 'unreachable', q6_after_conv + interval '1 day', q6_after_conv + interval '1 day');

  -- Reading: capability and parameters.
  perform pg_temp.act(after_guest, true);
  assert pg_temp.refused('select public.lumen_admin_voluntary_signup_1365(14, false)', '42501');
  perform pg_temp.act(acc_player, false);
  assert pg_temp.refused('select public.lumen_admin_voluntary_signup_1365(14, false)', '42501');
  perform pg_temp.act(owner_, false);
  assert pg_temp.refused('select public.lumen_admin_voluntary_signup_1365(0, false)', '22023');
  assert pg_temp.refused('select public.lumen_admin_voluntary_signup_1365(31, false)', '22023');
  assert pg_temp.refused('select public.lumen_admin_voluntary_signup_1365(14, null)', '22023');

  r := public.lumen_admin_voluntary_signup_1365(14, false);
  assert (r->>'split')::timestamptz between now() - interval '10 days 1 minute' and now() - interval '9 days 23 hours', r::text;
  -- Before: two guests, one signed up (new account) and entered Q7 with it.
  assert (r->'before'->>'cohort')::int = 2 and (r->'before'->>'merged')::int = 1
   and (r->'before'->>'mergedNew')::int = 1 and (r->'before'->>'enteredQ7')::int = 1
   and (r->'before'->>'enteredQ7Guest')::int = 0, r->'before'::text;
  -- After: two guests (the tester is internal), both entered Q7 as guests; one signed up
  -- into an existing account, from a constellation invitation (its last choice before
  -- the merge), after three quests; a declined invitation is not an abandon.
  assert (r->'after'->>'cohort')::int = 2 and (r->'after'->>'enteredQ7')::int = 2
   and (r->'after'->>'enteredQ7Guest')::int = 2, r->'after'::text;
  assert (r->'after'->>'merged')::int = 1 and (r->'after'->>'mergedExisting')::int = 1, r->'after'::text;
  assert r->'after'->'sources' = '{"constellation": 1}'::jsonb, r->'after'::text;
  assert (r->'after'->>'medianQuestsBeforeSignup')::numeric = 3, r->'after'::text;
  assert r->'after'->'invitesShown' = '{"quest_milestone": 1, "constellation": 1}'::jsonb
   and r->'after'->'invitesContinued' = '{"quest_milestone": 1}'::jsonb, r->'after'::text;
  assert r->'after'->'errors' = '{"unreachable": 1}'::jsonb, r->'after'::text;
  -- Return: D+1 is over for both, one came back; D+7 is over for one only, who came back.
  assert (r->'after'->>'d1Due')::int = 2 and (r->'after'->>'d1Returned')::int = 1
   and (r->'after'->>'d7Due')::int = 1 and (r->'after'->>'d7Returned')::int = 1, r->'after'::text;
  -- Unique active players of the last 14 days: the merged guest is its account, once.
  assert (r->'active'->>'total')::int = 3 and (r->'active'->>'guests')::int = 1
   and (r->'active'->>'accounts')::int = 2, r->'active'::text;
  assert jsonb_array_length(r->'active'->'daily') >= 3, r->'active'::text;
  assert r::text !~ '00000000-0000-4000-8000', 'no identifier leaves the reading';

  r := public.lumen_admin_voluntary_signup_1365(14, true);
  assert (r->'after'->>'cohort')::int = 3 and (r->'active'->>'total')::int = 4, 'internal accounts on request: ' || r::text;
  -- A shorter period keeps the same length on both sides.
  r := public.lumen_admin_voluntary_signup_1365(7, false);
  assert (r->'after'->>'cohort')::int = 1 and coalesce((r->'before'->>'cohort')::int, 0) = 0, r::text;

  -- #1386: only an identified Q6 invitation older than the grace period.
  delete from lumen_commands.legacy_receipts where user_id in (after_guest, after_tester);
  insert into lumen_commands.signup_funnel(journey, step, detail, first_at, last_at)
   values (after_tester, 'invite_shown', 'quest_milestone', q6_tester, q6_tester);
  update lumen_commands.signup_funnel set first_at = now(), last_at = now()
    where journey = after_guest and step = 'invite_shown';
  assert (public.lumen_admin_signup_funnel_1360(30,168,true)->>'q6Unconfirmed')::int = 0;
  update lumen_commands.signup_funnel set first_at = now() - interval '2 hours'
    where journey = after_guest and step = 'invite_shown';
  r := public.lumen_admin_signup_funnel_1360(30,168,false);
  assert (r->>'q6Unconfirmed')::int = 1, r::text;
  insert into lumen_commands.legacy_receipts(user_id, operation_id, request, outcome, recorded_at)
   values (after_guest, 'late-1386', '{"questId":"base-q006"}', '{}', now());
  assert (public.lumen_admin_signup_funnel_1360(30,168,false)->>'q6Unconfirmed')::int = 0;
  assert (public.lumen_admin_signup_funnel_1360(30,168,false)->>'cohort')::int = (r->>'cohort')::int + 1;
end $$;
rollback;
