-- Joueurs 360° : colonne « Quête max atteinte ». Se rejoue après
-- scripts/fixtures/cockpit-players-guests-1378.sql et deux applications de
-- supabase/migrations/20261223190000_cockpit_players_max_quest.sql. Données synthétiques.
reset role;
-- The cockpit bootstrap stubs quest_rules without its rules; production has them.
alter table lumen_commands.quest_rules add column if not exists rules jsonb;
do $$
declare
  account uuid:='00000000-0000-0000-0000-000000137805';  -- account of the #1378 fixture
  merged uuid:='00000000-0000-0000-0000-000000137806';   -- its merged guest
  temp uuid:='00000000-0000-0000-0000-000000137807';     -- temporary account
  fresh uuid:='00000000-0000-0000-0000-000000199901';    -- registered, never played
  noon timestamptz:=((now() at time zone 'Europe/Paris')::date-1)::timestamp at time zone 'Europe/Paris';
begin
  update lumen_commands.quest_rules set rules=jsonb_build_object('ordinal',1) where quest_id='q1';
  insert into lumen_commands.quest_rules(quest_id,legacy_index,rules) values
    ('qmax-12',null,'{"ordinal":12}'),('qmax-40',null,'{"ordinal":40}'),('qmax-7',null,'{"ordinal":7}');
  -- The account solved quest 12 itself; its merged guest started quest 40 without solving it.
  insert into lumen_commands.quest_run_authority values (account,'qmax-12','{"solved":true}'),(account,'qmax-7','{"solved":false}');
  insert into lumen_commands.ranking_runs values (merged,'max-run','qmax-40',noon);
  insert into auth.users(id,email,created_at,is_anonymous) values (fresh,'fresh-player@example.test',noon,false);
  insert into lumen.users(user_id,first_seen_at,last_seen_at) values (fresh,noon,noon);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
  rows jsonb; r jsonb;
begin
  rows:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'everyone')->'rows';
  select x into r from jsonb_array_elements(rows) x where x->>'user_id'='00000000-0000-0000-0000-000000137805';
  assert r->>'max_quest'='40', 'highest quest reached, merged guest included: '||coalesce(r->>'max_quest','null');
  select x into r from jsonb_array_elements(rows) x where x->>'user_id'='00000000-0000-0000-0000-000000137807';
  assert r->>'max_quest'='1', 'temporary account: legacy progress and runs on quest 1: '||coalesce(r->>'max_quest','null');
  select x into r from jsonb_array_elements(rows) x where x->>'user_id'='00000000-0000-0000-0000-000000199901';
  assert r is not null and r->'max_quest'='null'::jsonb, 'a player who never played has no highest quest';
  -- All-time: a window without any play still reports it.
  rows:=public.lumen_admin_cockpit_players(auth.uid(),today-400,today-399,p_plan=>'everyone')->'rows';
  select x into r from jsonb_array_elements(rows) x where x->>'user_id'='00000000-0000-0000-0000-000000137805';
  assert r->>'max_quest'='40', 'not bound to the window';
end $$;
reset role;
