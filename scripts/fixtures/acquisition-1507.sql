-- #1507: first measurable arrival and its players, on synthetic identities only.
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
create or replace function pg_temp.touch(p_source text, p_method text, p_at timestamptz, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('source', p_source, 'medium', null, 'campaign', null, 'content', null, 'domain', null, 'method', p_method,
   'confidence', 'high', 'at', p_at, 'platform', 'android_web', 'entry', 'smart_link', 'destination', 'google_play', 'opened_platform', 'android_app') || p_more
$$;
create or replace function pg_temp.grp(p jsonb, p_dim text, p_key text) returns jsonb language sql as $$
  select x from jsonb_array_elements(p->'groups'->p_dim) x where x->>'key' = p_key
$$;
create or replace function pg_temp.report(p_source text default null, p_campaign text default null, p_content text default null,
 p_platform text default null, p_internal boolean default false) returns jsonb language sql as $$
  select public.lumen_admin_acquisition_1507((now() at time zone 'Europe/Paris')::date - 20, (now() at time zone 'Europe/Paris')::date,
   p_source, p_campaign, p_content, p_platform, p_internal)
$$;

do $$
declare
  post1 constant uuid := '00000000-0000-4000-8000-000000015071';     -- campaign noel, publication 1, plays seven quests, D+1 and D+7
  post2 constant uuid := '00000000-0000-4000-8000-000000015072';     -- same campaign, publication 2, Q1 only
  nobody constant uuid := '00000000-0000-4000-8000-000000015073';    -- no source
  conv constant uuid := '00000000-0000-4000-8000-000000015074';      -- guest from LinkedIn, then an account
  acc constant uuid := '00000000-0000-4000-8000-000000015075';
  regular constant uuid := '00000000-0000-4000-8000-000000015076';   -- account of long standing
  second constant uuid := '00000000-0000-4000-8000-000000015077';    -- its owner, guest on another device
  tester constant uuid := '00000000-0000-4000-8000-000000015078';
  owner_ constant uuid := '00000000-0000-4000-8000-000000015079';
  silent constant uuid := '00000000-0000-4000-8000-000000015080';    -- new guest, nothing measured
  direct constant uuid := '00000000-0000-4000-8000-000000015081';    -- account created without a guest
  stranger constant uuid := '00000000-0000-4000-8000-000000015082';  -- another application's anonymous user
  r jsonb; q integer;
begin
  update auth.users set created_at = now() - interval '400 days' where created_at is null or created_at > now() - interval '30 days';
  insert into auth.users(id, is_anonymous, created_at) values (post1, true, pg_temp.noon(-9)), (post2, true, pg_temp.noon(-3)),
   (nobody, true, pg_temp.noon(-3)), (conv, true, pg_temp.noon(-3)), (second, true, pg_temp.noon(-3)), (tester, true, pg_temp.noon(-3)),
   (silent, true, now()), (stranger, true, now());
  insert into auth.users(id, is_anonymous, created_at, email_confirmed_at) values (acc, false, now() - interval '1 hour', now()),
   (regular, false, now() - interval '90 days', now()), (owner_, false, now() - interval '400 days', now()), (direct, false, now() - interval '1 hour', now());
  insert into lumen.internal_capabilities(user_id, capability) values (owner_, 'analytics_cockpit'), (tester, 'premium_preview');

  -- Rights: a player writes its own origin, only the cockpit reads, the table is closed.
  assert has_function_privilege('authenticated', 'public.lumen_acquisition_first_touch(jsonb, timestamptz)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_acquisition_first_touch(jsonb, timestamptz)', 'execute');
  assert not has_function_privilege('anon', 'public.lumen_admin_acquisition_1507(date, date, text, text, text, text, boolean)', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.acquisition_players(timestamptz, timestamptz)', 'execute');
  assert not has_table_privilege('authenticated', 'lumen_commands.acquisition_sources', 'select');
  assert (select relrowsecurity from pg_class where oid = 'lumen_commands.acquisition_sources'::regclass);
  assert (select count(*) from lumen_privacy.policy() where rel = 'acquisition_sources' and uid_col = 'identity' and action = 'delete') = 1;

  -- Out of the contract: refused as a whole. No proof, no name.
  perform pg_temp.act(post1, true);
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('myspace', 'tagged_link', now()), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'none', now()), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('unknown', 'tagged_link', now()), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now(), '{"campaign":"a@b.fr"}'), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('website', 'referrer', now(), '{"domain":"https://x.fr/?mail=a"}'), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now(), '{"at":"hier soir"}'), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now(), '{"platform":null}'), now())$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_acquisition_first_touch('[]', now())$q$, '22023');
  assert not exists(select 1 from lumen_commands.acquisition_sources);

  -- Two publications of the same campaign, on a device two hours ahead.
  assert public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', pg_temp.noon(-9) + interval '2 hours',
   '{"medium":"social","campaign":"noel","content":"post-1"}'), now() + interval '2 hours');
  assert (select arrived_at from lumen_commands.acquisition_sources where identity = post1)
   between pg_temp.noon(-9) - interval '1 minute' and pg_temp.noon(-9) + interval '1 minute', 'clock offset';
  -- Sent again, or back through another channel: the first arrival stays.
  assert public.lumen_acquisition_first_touch(pg_temp.touch('instagram', 'tagged_link', now(), '{"campaign":"autre"}'), now());
  assert (select source || campaign || content from lumen_commands.acquisition_sources where identity = post1) = 'facebooknoelpost-1';
  perform pg_temp.act(post2, true);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', pg_temp.noon(-3),
   '{"campaign":"noel","content":"post-2","platform":"iphone","destination":"web","opened_platform":"iphone"}'), now());
  -- No source: unknown, and a later link does not rename it.
  perform pg_temp.act(nobody, true);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('unknown', 'none', pg_temp.noon(-3), '{"entry":"game"}'), now());
  perform public.lumen_acquisition_first_touch(pg_temp.touch('linkedin', 'tagged_link', now()), now());
  assert (select source from lumen_commands.acquisition_sources where identity = nobody) = 'unknown', 'a later link is not the origin';
  -- An internal tester, the second device of a regular player, an account of long standing.
  perform pg_temp.act(tester, true);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', pg_temp.noon(-3), '{"campaign":"noel"}'), now());
  perform pg_temp.act(second, true);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('whatsapp', 'tagged_link', pg_temp.noon(-3)), now());
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values (second, regular, now(), 0, 0);
  assert exists(select 1 from lumen_commands.acquisition_sources where identity = second)
   and not exists(select 1 from lumen_commands.acquisition_sources where identity = regular), 'an existing account gets no new origin';
  perform pg_temp.act(regular, false);
  assert not public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now()), now());
  assert not exists(select 1 from lumen_commands.acquisition_sources where identity = regular);

  -- Guest from LinkedIn who creates an account: one player, one origin, whatever the order or the replay.
  perform pg_temp.act(conv, true);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('linkedin', 'tagged_link', pg_temp.noon(-3), '{"campaign":"pro"}'), now());
  perform pg_temp.run(conv, 'c1', 'base-q001', pg_temp.noon(-3)); perform pg_temp.win(conv, 'c1', 'base-q001', pg_temp.noon(-3));
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values (conv, acc, now(), 1, 1);
  perform pg_temp.win(acc, 'c1', 'base-q001', now());
  perform pg_temp.act(acc, false);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now()), now());
  assert (select string_agg(source || (converted_at is not null)::text || (opened_at = pg_temp.noon(-3))::text, ',')
   from lumen_commands.acquisition_sources where identity in (conv, acc)) = 'linkedintruetrue';
  -- An account created without a guest; then a late application referrer names an unknown origin.
  perform pg_temp.act(direct, false);
  perform public.lumen_acquisition_first_touch(pg_temp.touch('unknown', 'none', now()), now());
  perform public.lumen_acquisition_first_touch(pg_temp.touch('google_play', 'play_referrer', now()), now());
  assert (select source || method from lumen_commands.acquisition_sources where identity = direct) = 'google_playplay_referrer';
  -- Without a session, nothing.
  perform set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{}', true);
  assert not public.lumen_acquisition_first_touch(pg_temp.touch('facebook', 'tagged_link', now()), now());

  -- What they played.
  for q in 1..6 loop
   perform pg_temp.run(post1, 'p' || q, 'base-q00' || q, pg_temp.noon(-9)); perform pg_temp.win(post1, 'p' || q, 'base-q00' || q, pg_temp.noon(-9));
  end loop;
  perform pg_temp.run(post1, 'p7', 'planned-real-01-q07', pg_temp.noon(-8)); perform pg_temp.win(post1, 'p7', 'planned-real-01-q07', pg_temp.noon(-8));
  perform pg_temp.run(post1, 'p8', 'base-q001', pg_temp.noon(-2));
  perform pg_temp.run(post2, 'x1', 'base-q001', pg_temp.noon(-3)); perform pg_temp.win(post2, 'x1', 'base-q001', pg_temp.noon(-3));
  perform pg_temp.run(silent, 's1', 'base-q001', now());
  -- Counted only since the measurement exists: earlier players are not « unmeasured ».
  update auth.users set created_at = clock_timestamp() where id = silent;

  -- Reading: capability, parameters.
  perform pg_temp.act(acc, false);
  assert pg_temp.refused('select pg_temp.report()', '42501');
  perform pg_temp.act(owner_, false);
  assert pg_temp.refused($q$select public.lumen_admin_acquisition_1507('2026-01-02', '2026-01-01')$q$, '22023');
  assert pg_temp.refused($q$select public.lumen_admin_acquisition_1507('2024-01-01', '2026-01-01')$q$, '22023');

  -- Five new players; the tester and the regular player's second device are told apart.
  r := pg_temp.report();
  assert (r->'total'->>'players')::int = 5 and (r->>'hiddenInternal')::int = 1 and (r->>'mergedExisting')::int = 1, r::text;
  assert (r->>'unmeasured')::int = 1, 'the silent guest, never the anonymous user of another application: ' || (r->>'unmeasured');
  assert (r->'total'->>'q1')::int = 3 and (r->'total'->>'q6')::int = 1 and (r->'total'->>'q7')::int = 1, r::text;
  assert (r->'total'->>'guests')::int = 4 and (r->'total'->>'converted')::int = 1, r::text;
  -- Returns only on finished windows: D+1 is due for the four older players, D+7 for one.
  assert (r->'total'->>'d1Due')::int = 4 and (r->'total'->>'d1Returned')::int = 1
   and (r->'total'->>'d7Due')::int = 1 and (r->'total'->>'d7Returned')::int = 1, r::text;
  assert (pg_temp.grp(r, 'source', 'facebook')->>'players')::int = 2 and (pg_temp.grp(r, 'source', 'unknown')->>'players')::int = 1
   and (pg_temp.grp(r, 'source', 'linkedin')->>'converted')::int = 1 and pg_temp.grp(r, 'source', 'whatsapp') is null, r::text;
  assert (pg_temp.grp(r, 'campaign', 'noel')->>'players')::int = 2 and (pg_temp.grp(r, 'content', 'post-1')->>'q7')::int = 1
   and (pg_temp.grp(r, 'content', 'post-2')->>'q7')::int = 0 and pg_temp.grp(r, 'content', 'post-2')->>'parent' = 'noel', r::text;
  -- Filters apply together; the choices stay those of the period.
  r := pg_temp.report('facebook', 'noel', 'post-2', 'iphone');
  assert (r->'total'->>'players')::int = 1 and jsonb_array_length(r->'options'->'content') = 2, r::text;
  assert pg_temp.report('facebook', 'noel', 'post-2', 'desktop')->'total' = 'null'::jsonb, 'nobody: no figure';
  assert (pg_temp.report(null, null, null, null, true)->'total'->>'players')::int = 6, 'internal players on request';
  assert position(post1::text in pg_temp.report()::text) = 0, 'aggregated only';

  -- Erased with the identity; a refused statistic never blocks a merge.
  delete from auth.users where id = post1;
  assert not exists(select 1 from lumen_commands.acquisition_sources where identity = post1);
  alter table lumen_commands.acquisition_sources rename to acquisition_sources_gone;
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values (post2, direct, now(), 0, 0);
  assert exists(select 1 from lumen_commands.guest_merges where guest = post2);
end $$;
rollback;
