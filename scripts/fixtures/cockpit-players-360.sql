-- #1209 · Joueurs 360° : indicateurs par compte réutilisant les journaux existants.
-- Se rejoue après scripts/fixtures/cockpit-players-window.sql et deux applications de
-- supabase/migrations/20261206180000_cockpit_players_360_1209.sql. Données synthétiques.
reset role;
alter table lumen_commands.commerce_events add column if not exists kind text;
create table if not exists lumen_commands.native_days(user_id uuid,day date,native_version text,primary key(user_id,day));
create table if not exists lumen_commands.screen_views(user_id uuid,day date,screen text,previous text,views integer,
  primary key(user_id,day,screen,previous));
create table if not exists lumen_commands.quota_attempts(user_id uuid,attempt_id text,quest_id text,kind text,
  local_day date,started_at timestamptz,primary key(user_id,attempt_id));
grant usage on schema lumen_commands to authenticated;
do $$
declare p uuid:='00000000-0000-0000-0000-000000000003';
  y date:=(now() at time zone 'Europe/Paris')::date-1;
  noon timestamptz:=(y::timestamp at time zone 'Europe/Paris')+interval '12 hours';
begin
  insert into lumen_commands.native_days values (p,y,'1.11.1+921');
  insert into lumen_commands.screen_views values (p,y,'play','none',3),(p,y,'sky','play',2);
  insert into lumen_commands.quota_attempts values (p,'attempt-new-1','q1','new',y,noon),(p,'attempt-replay-1','q1','replay',y,noon);
  insert into lumen_commands.commerce_events(user_id,type,occurred_at,channel,kind) values (p,'limit_block',noon,'web','replay');
  insert into lumen_commands.daily_runs(user_id,day,status,started_at) values (p,y,'abandoned',noon);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
begin
  begin
    perform public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>auth.uid());
    raise exception 'a player read a 360 detail';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare p uuid:='00000000-0000-0000-0000-000000000003';
  today date:=(now() at time zone 'Europe/Paris')::date;
  d jsonb; r jsonb; l jsonb; m jsonb;
begin
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>p);
  r:=d#>'{rows,0}';
  assert d#>>'{sources,campaign}'=(today-10)::text, 'campaign coverage starts with the oldest run';
  -- The reset is the same attempt; the canonical receipt wins over the legacy one.
  assert r#>>'{activity,played}'='1' and r#>>'{activity,wins}'='1' and r#>>'{activity,unresolved}'='0';
  assert (r#>>'{activity,minutes}')::numeric=2, 'canonical seconds, not legacy';
  assert jsonb_array_length(r->'days')=7;
  assert (r#>>'{days,5,minutes}')::numeric=2 and (r#>>'{days,6,minutes}')::numeric=0, 'J-1 measured, J0 zero';
  assert (r#>>'{activity,minutes7}')::numeric=2;
  assert r#>'{activity,minutes30}'='null'::jsonb, 'thirty days before the source is not measured';
  assert r#>>'{daily,abandoned}'='1' and r#>>'{daily,started}'='1';
  assert r#>>'{commerce,limit_block_replay}'='1' and r#>>'{commerce,limit_block_new}'='0';
  assert r#>>'{commerce,checkout_start}'='1' and r#>>'{commerce,shop_open}'='1';
  assert r->>'android'='1.11.1+921';
  assert r#>>'{detail,screens,play}'='3' and r#>>'{detail,screens,sky}'='2';
  assert r#>>'{detail,quota,new}'='1' and r#>>'{detail,quota,replay}'='1';
  assert r#>>'{detail,quests,0,quest}'='q1' and r#>>'{detail,quests,0,first_win_attempt}'='1';
  assert r#>>'{detail,lastResolved}'='true';

  -- Thirty days: the older attempt has no receipt; it is unresolved, not abandoned.
  m:=public.lumen_admin_cockpit_players(auth.uid(),today-30,today,p_target=>p)#>'{rows,0}';
  assert m#>>'{activity,played}'='2' and m#>>'{activity,unresolved}'='1';
  assert m#>>'{detail,quests,0,attempts}'='2' and m#>>'{detail,quests,0,first_win_attempt}'='2';
  assert m#>'{detail}' ? 'quests' and not (m#>'{detail}' ? 'abandons');

  -- The list carries the row indicators, never the private detail.
  l:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_query=>'Lune');
  assert jsonb_array_length(l->'rows')=1;
  assert l#>'{rows,0,detail}'='null'::jsonb;
  assert l#>>'{rows,0,android}'='1.11.1+921' and l#>>'{rows,0,commerce,limit_block}'='1';
  assert l#>'{sources,screens}'='null'::jsonb, 'detail-only sources are not read for the list';
  -- Internal accounts stay out by default and in on request.
  assert not exists(select 1 from jsonb_array_elements(public.lumen_admin_cockpit_players(auth.uid(),today-1,today)->'rows') x
    where x->>'user_id'='00000000-0000-0000-0000-000000000002');
  assert exists(select 1 from jsonb_array_elements(public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_internal=>true)->'rows') x
    where x->>'user_id'='00000000-0000-0000-0000-000000000002');
end $$;
reset role;
