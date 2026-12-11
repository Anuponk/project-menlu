-- #1294 lot 3: inactive or claimed guests are erased, only while the switch is open.
-- Disposable identities only; everything is rolled back.
begin;
alter table auth.users add column if not exists is_anonymous boolean not null default false;
alter table auth.users add column if not exists created_at timestamptz default now();
alter table auth.users add column if not exists last_sign_in_at timestamptz;

do $$
declare
  stale constant uuid := '00000000-0000-4000-8000-000000012961';
  playing constant uuid := '00000000-0000-4000-8000-000000012962';
  claimed_old constant uuid := '00000000-0000-4000-8000-000000012963';
  claimed_new constant uuid := '00000000-0000-4000-8000-000000012964';
  account constant uuid := '00000000-0000-4000-8000-000000012965';
  foreign_guest constant uuid := '00000000-0000-4000-8000-000000012966';
  batch uuid[];
  unknown uuid[];
  q text;
  rev integer;
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{}', true);
  select quest_id, grid_revision into q, rev from lumen_commands.quest_rules order by quest_id limit 1;
  insert into auth.users(id, is_anonymous, created_at, last_sign_in_at) values
    (stale, true, now() - interval '120 days', now() - interval '120 days'),
    (playing, true, now() - interval '120 days', now() - interval '120 days'),
    (claimed_old, true, now() - interval '40 days', now() - interval '40 days'),
    (claimed_new, true, now() - interval '10 days', now() - interval '10 days'),
    (account, false, now() - interval '400 days', now() - interval '400 days'),
    -- An anonymous identity of another application of the project: nothing in Lumen.
    (foreign_guest, true, now() - interval '400 days', now() - interval '400 days');
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty) values (stale, q, rev, 50, 0);
  insert into lumen_commands.ranking_runs(user_id, operation_id, quest_id, grid_revision, started_at, eligible, issued_at)
  values (playing, 'purge-1294-recent', q, rev, now() - interval '2 days', true, now() - interval '2 days');
  insert into lumen_commands.guest_merges(guest, account, merged_at, scores, kept) values
    (claimed_old, account, now() - interval '31 days', 0, 0),
    (claimed_new, account, now() - interval '5 days', 0, 0);

  -- Switch closed: nothing is erased, whatever the age.
  assert not lumen_commands.guest_rankings_open();
  assert lumen_commands.purge_inactive_guests(200) = 0;
  assert (select count(*) from auth.users where id in (stale, playing, claimed_old, claimed_new, account, foreign_guest)) = 6;
  assert lumen_commands.guest_identity_known(stale) and lumen_commands.guest_identity_known(claimed_old);
  assert not lumen_commands.guest_identity_known(foreign_guest);

  -- Switch open: the inactive guest and the guest claimed over 30 days ago go, Lumen data first.
  update lumen_commands.feature_flags set enabled = true where name = 'guest_rankings';
  assert lumen_commands.purge_inactive_guests(200) = 2;
  assert not exists(select 1 from auth.users where id in (stale, claimed_old)), 'inactive and long-claimed guests erased';
  assert not exists(select 1 from lumen_commands.ranking_scores where user_id = stale), 'their Lumen data with them';
  assert exists(select 1 from auth.users where id = playing), 'a guest who played recently stays';
  assert exists(select 1 from auth.users where id = claimed_new), 'a recent claim keeps its receipt window';
  assert exists(select 1 from auth.users where id = account), 'an account is never purged, whatever its age';
  assert exists(select 1 from lumen_commands.guest_merges where guest = claimed_new);
  assert exists(select 1 from auth.users where id = foreign_guest),
    'an anonymous identity unknown to Lumen is never purged, whatever its age';
  assert lumen_commands.purge_inactive_guests(200) = 0, 'a second pass finds nothing';

  -- The batch is bounded, and identities unknown to Lumen do not take its places.
  with made as (
    insert into auth.users(id, is_anonymous, created_at)
    select gen_random_uuid(), true, now() - interval '300 days' from generate_series(1, 3)
    returning id)
  select array_agg(id) into unknown from made;
  with made as (
    insert into auth.users(id, is_anonymous, created_at)
    select gen_random_uuid(), true, now() - interval '200 days' from generate_series(1, 3)
    returning id)
  select array_agg(id) into batch from made;
  insert into lumen_commands.ranking_scores(user_id, quest_id, grid_revision, seconds, penalty)
  select b, q, rev, 60, 0 from unnest(batch) b;
  assert lumen_commands.purge_inactive_guests(2) = 2;
  assert lumen_commands.purge_inactive_guests(2) = 1;
  assert lumen_commands.purge_inactive_guests(2) = 0;
  assert not exists(select 1 from auth.users where id = any(batch));
  assert (select count(*) from auth.users where id = any(unknown) or id = foreign_guest) = 4,
    'the four identities unknown to Lumen are all still there';

  assert not has_function_privilege('authenticated', 'lumen_commands.purge_inactive_guests(integer)', 'execute');
  assert not has_function_privilege('anon', 'lumen_commands.purge_inactive_guests(integer)', 'execute');
  assert not has_function_privilege('service_role', 'lumen_commands.purge_inactive_guests(integer)', 'execute');
  assert not has_function_privilege('authenticated', 'lumen_commands.guest_identity_known(uuid)', 'execute');
  assert not has_function_privilege('anon', 'lumen_commands.guest_identity_known(uuid)', 'execute');
end $$;
rollback;
