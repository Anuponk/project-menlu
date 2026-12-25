-- #1494 · Joueurs 360° : « Dernière tentative » compte aussi les défis. Se rejoue après
-- scripts/fixtures/cockpit-players-max-quest.sql et deux applications de
-- supabase/migrations/20261225070000_cockpit_players_last_attempt_1494.sql. Données synthétiques.
reset role;
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  midnight timestamptz:=today::timestamp at time zone 'Europe/Paris';
  p uuid; i integer;
begin
  -- 01 daily after quest, 02 quest after daily, 03 daily only, 04 daily by a merged guest (05),
  -- 06 never played, 07 daily older than the reading window.
  foreach i in array array[1,2,3,4,6,7] loop
    p:=('00000000-0000-0000-0000-00000014940'||i)::uuid;
    insert into auth.users(id,email,created_at,is_anonymous) values (p,'last-'||i||'@example.test',midnight-interval '60 days',false);
    insert into lumen.users(user_id,first_seen_at,last_seen_at) values (p,midnight,midnight);
  end loop;
  insert into auth.users(id,email,created_at,is_anonymous) values ('00000000-0000-0000-0000-000000149405',null,midnight-interval '9 days',true);
  insert into lumen_commands.guest_merges(guest,account,merged_at)
    values ('00000000-0000-0000-0000-000000149405','00000000-0000-0000-0000-000000149404',midnight);
  insert into lumen_commands.ranking_runs values
    ('00000000-0000-0000-0000-000000149401','last-1','q1',midnight-interval '5 days'),
    ('00000000-0000-0000-0000-000000149402','last-2','q1',midnight-interval '2 days'),
    ('00000000-0000-0000-0000-000000149404','last-4','q1',midnight-interval '6 days');
  insert into lumen_commands.daily_runs(user_id,day,status,started_at) values
    ('00000000-0000-0000-0000-000000149401',today-3,'started',midnight-interval '3 days'),
    ('00000000-0000-0000-0000-000000149402',today-4,'abandoned',midnight-interval '4 days'),
    ('00000000-0000-0000-0000-000000149403',today-3,'started',midnight-interval '3 days'),
    ('00000000-0000-0000-0000-000000149405',today-3,'started',midnight-interval '3 days'),
    ('00000000-0000-0000-0000-000000149407',today-50,'started',midnight-interval '50 days');
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  midnight timestamptz:=today::timestamp at time zone 'Europe/Paris';
  t record; r jsonb;
begin
  for t in select * from (values
    (1,3,'daily',1),(2,2,'quest',1),(3,3,'daily',0),(4,3,'daily',1),(6,null,null,0),(7,null,null,0)
  ) v(i,days,kind,played) loop
    r:=public.lumen_admin_cockpit_players(auth.uid(),today-10,today,
      p_target=>('00000000-0000-0000-0000-00000014940'||t.i)::uuid)#>'{rows,0}';
    assert (r#>>'{activity,last}')::timestamptz is not distinct from midnight-make_interval(days=>t.days),
      'last attempt of case '||t.i||': '||coalesce(r#>>'{activity,last}','null');
    assert r#>>'{activity,lastKind}' is not distinct from t.kind, 'kind of case '||t.i;
    -- Counts and the last quest stay campaign only.
    assert (r#>>'{activity,played}')::integer=t.played, 'campaign attempts of case '||t.i;
    assert (r#>>'{detail,lastQuest}') is not distinct from case when t.played=1 then 'q1' end, 'last quest of case '||t.i;
  end loop;
  -- A period reaching further back reads the older challenge.
  r:=public.lumen_admin_cockpit_players(auth.uid(),today-60,today,p_target=>'00000000-0000-0000-0000-000000149407')#>'{rows,0}';
  assert r#>>'{activity,lastKind}'='daily', 'older challenge inside a longer period';
end $$;
reset role;
