-- #1360: steps of a guest journey at the account wall, and their aggregated reading.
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

do $$
declare
  guest constant uuid := '00000000-0000-4000-8000-000000013601';
  converted constant uuid := '00000000-0000-4000-8000-000000013602';
  account constant uuid := '00000000-0000-4000-8000-000000013603';
  historic constant uuid := '00000000-0000-4000-8000-000000013604';
  owner_ constant uuid := '00000000-0000-4000-8000-000000013605';
  tester constant uuid := '00000000-0000-4000-8000-000000013606';
  tester_account constant uuid := '00000000-0000-4000-8000-000000013607';
  old_guest constant uuid := '00000000-0000-4000-8000-000000013608';
  r jsonb;
begin
  delete from lumen_commands.signup_funnel;
  insert into auth.users(id, is_anonymous, created_at) values
   (guest, true, now() - interval '2 hours'), (converted, true, now() - interval '3 hours'),
   (historic, true, now() - interval '20 days'), (tester, true, now() - interval '2 hours'),
   (old_guest, true, now() - interval '14 months');
  insert into auth.users(id, is_anonymous, created_at, email_confirmed_at) values
   (account, false, now() - interval '1 hour', now() - interval '50 minutes'),
   (owner_, false, now() - interval '400 days', now() - interval '400 days'),
   (tester_account, false, now() - interval '1 hour', now());
  insert into lumen.internal_capabilities(user_id, capability) values (owner_, 'analytics_cockpit'), (tester_account, 'premium_preview');

  -- Rights: a signed-in session may call the step (it is ignored unless a guest), never anon.
  assert has_function_privilege('authenticated', 'public.lumen_signup_funnel_step(text, text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_signup_funnel_step(text, text)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_admin_signup_funnel_1360(integer, integer, boolean)', 'execute');
  assert not has_table_privilege('authenticated', 'lumen_commands.signup_funnel', 'select');
  assert not has_table_privilege('anon', 'lumen_commands.signup_funnel', 'select');

  -- An account session writes nothing; nor does a call with no session.
  perform pg_temp.act(account, false);
  perform public.lumen_signup_funnel_step('wall_shown', '');
  assert not exists(select 1 from lumen_commands.signup_funnel), 'an account is never a guest journey';

  -- A guest journey: closed lists, one row per step and detail, a bounded count.
  perform pg_temp.act(guest, true);
  perform public.lumen_signup_funnel_step('wall_shown', 'quest_milestone');
  perform public.lumen_signup_funnel_step('wall_shown', 'quest_milestone');
  perform public.lumen_signup_funnel_step('cta_signup');
  perform public.lumen_signup_funnel_step('method_email', null);
  perform public.lumen_signup_funnel_step('request_sent', 'email_signup');
  perform public.lumen_signup_funnel_step('request_result', 'pending_confirmation');
  perform public.lumen_signup_funnel_step('request_result', 'player@example.test');
  perform public.lumen_signup_funnel_step('request_result', 'Error: boom');
  perform public.lumen_signup_funnel_step('request_sent', 'facebook');
  perform public.lumen_signup_funnel_step('cta_signup', 'extra');
  perform public.lumen_signup_funnel_step('q7_entered', '');
  perform public.lumen_signup_funnel_step(null, '');
  assert (select count(*) from lumen_commands.signup_funnel where journey = guest) = 5,
   (select string_agg(step || ':' || detail, ', ') from lumen_commands.signup_funnel);
  assert (select hits from lumen_commands.signup_funnel where journey = guest and step = 'wall_shown') = 2, 'a repeat counts, one row';
  assert not exists(select 1 from lumen_commands.signup_funnel where detail ~ '[@:. ]'), 'no free text';

  -- Retention: a step older than 13 months leaves with the next write, whoever writes.
  insert into lumen_commands.signup_funnel(journey, step, detail, first_at, last_at)
   values (old_guest, 'wall_shown', '', now() - interval '14 months', now() - interval '14 months');
  perform public.lumen_signup_funnel_step('closed');
  assert not exists(select 1 from lumen_commands.signup_funnel where journey = old_guest), '13 months at most';

  -- The converted journey: wall, Google, merged into a new confirmed account, then Q7.
  insert into lumen_commands.signup_funnel(journey, step, detail, first_at, last_at) values
   (converted, 'wall_shown', 'quest_milestone', now() - interval '100 minutes', now() - interval '100 minutes'),
   (converted, 'method_google', '', now() - interval '99 minutes', now() - interval '99 minutes'),
   (converted, 'request_sent', 'google', now() - interval '99 minutes', now() - interval '99 minutes');
  insert into lumen_commands.legacy_receipts(user_id, operation_id, request, outcome, recorded_at) values
   (guest, 'f1360-g6', '{"questId":"base-q006"}', '{}', now() - interval '30 minutes'),
   (converted, 'f1360-c6', '{"questId":"base-q006"}', '{}', now() - interval '101 minutes'),
   (historic, 'f1360-h6', '{"questId":"base-q006"}', '{}', now() - interval '20 days'),
   (historic, 'f1360-h5', '{"questId":"base-q005"}', '{}', now() - interval '20 days'),
   (tester, 'f1360-t6', '{"questId":"base-q006"}', '{}', now() - interval '40 minutes'),
   (account, 'f1360-a6', '{"questId":"base-q006"}', '{}', now() - interval '10 minutes');
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values
   (converted, account, now() - interval '95 minutes', 6, 6),
   (tester, tester_account, now() - interval '35 minutes', 6, 6);
  insert into lumen_commands.ranking_runs(user_id, operation_id, quest_id, grid_revision, started_at, issued_at, eligible)
   values (account, 'f1360-q7', 'planned-real-01-q07', 0, now() - interval '80 minutes', now() - interval '80 minutes', true),
   -- a replay of a discovery quest is not « beyond the wall »
   (account, 'f1360-r1', 'base-q001', 0, now() - interval '90 minutes', now() - interval '90 minutes', true);

  -- Reading: capability, parameters, then aggregates only.
  perform pg_temp.act(guest, true);
  assert pg_temp.refused('select public.lumen_admin_signup_funnel_1360(30, 168, false)', '42501');
  perform pg_temp.act(owner_, false);
  assert pg_temp.refused('select public.lumen_admin_signup_funnel_1360(31, 168, false)', '22023');
  assert pg_temp.refused('select public.lumen_admin_signup_funnel_1360(30, 48, false)', '22023');
  assert pg_temp.refused('select public.lumen_admin_signup_funnel_1360(30, 168, null)', '22023');
  r := public.lumen_admin_signup_funnel_1360(30, 168, false);
  -- Cohort: guest, converted, historic (the tester merged into an internal account is out;
  -- an account's own Q6 is never a guest journey).
  assert (r->>'cohort')::int = 3, r::text;
  assert (r->>'instrumented')::int = 2 and (r->>'notInstrumented')::int = 1, 'the historic guest is not instrumented: ' || r::text;
  assert (r->'steps'->>'wall_shown')::int = 2 and (r->'steps'->>'method_google')::int = 1 and (r->'steps'->>'cta_signup')::int = 1, r::text;
  assert (r->'requests'->>'google')::int = 1 and (r->'requests'->>'email_signup')::int = 1, r::text;
  assert (r->'results'->>'pending_confirmation')::int = 1, r::text;
  assert (r->>'merged')::int = 1 and (r->>'mergedNew')::int = 1 and (r->>'mergedExisting')::int = 0, r::text;
  assert (r->>'confirmed')::int = 1 and (r->>'enteredQ7')::int = 1 and (r->>'pendingConfirmation')::int = 1, r::text;
  assert (r->>'medianMinutesToMerge')::numeric = 6 and (r->>'medianMinutesToQ7')::numeric = 21, r::text;
  assert (r->>'windowOpen')::int = 2, r::text;
  assert r::text !~ '00000000-0000-4000-8000', 'no identifier leaves the reading';
  r := public.lumen_admin_signup_funnel_1360(30, 168, true);
  assert (r->>'cohort')::int = 4 and (r->>'merged')::int = 2, 'internal accounts on request: ' || r::text;
  r := public.lumen_admin_signup_funnel_1360(7, 24, false);
  assert (r->>'cohort')::int = 2 and (r->>'notInstrumented')::int = 0, 'seven days leave the historic guest out: ' || r::text;

  -- Privacy: in the policy, erased with the guest identity.
  assert exists(select 1 from lumen_privacy.policy() where rel = 'signup_funnel' and uid_col = 'journey');
  delete from auth.users where id = guest;
  assert not exists(select 1 from lumen_commands.signup_funnel where journey = guest), 'erased with the guest';
end $$;
rollback;
