-- #1378 · Joueurs 360° : le jeu d'un invité fusionné compte pour son compte, et les
-- comptes temporaires sont listés. Se rejoue après scripts/fixtures/cockpit-players-360.sql
-- et deux applications de supabase/migrations/20261221120000_cockpit_players_guests_1378.sql.
-- Données synthétiques.
reset role;
alter table auth.users add column if not exists is_anonymous boolean not null default false;
alter table auth.users add column if not exists last_sign_in_at timestamptz;
create table if not exists lumen_commands.guest_merges(guest uuid primary key,account uuid not null,
  merged_at timestamptz not null default clock_timestamp(),scores integer not null default 0,kept integer not null default 0);
do $$
declare
  account uuid:='00000000-0000-0000-0000-000000137805';  -- signed up from a guest
  merged uuid:='00000000-0000-0000-0000-000000137806';   -- the guest merged into it
  temp uuid:='00000000-0000-0000-0000-000000137807';     -- temporary account, never merged
  stray uuid:='00000000-0000-0000-0000-000000137808';    -- anonymous, no Lumen footprint
  y date:=(now() at time zone 'Europe/Paris')::date-1;
  noon timestamptz:=(y::timestamp at time zone 'Europe/Paris')+interval '12 hours';
begin
  insert into auth.users(id,email,created_at,is_anonymous,last_sign_in_at) values
    (account,'merged-player@example.test',noon,false,noon),
    (merged,null,noon-interval '2 hours',true,noon-interval '2 hours'),
    (temp,null,noon-interval '3 hours',true,noon-interval '3 hours'),
    (stray,null,noon,true,noon);
  insert into lumen.users(user_id,first_seen_at,last_seen_at) values (account,noon,noon);
  insert into lumen.profiles values (account,'Comète'),(merged,'Comète'),(temp,'Nébuleuse');
  insert into lumen_commands.guest_merges(guest,account,merged_at,kept) values (merged,account,noon,1);
  -- Played as a guest before signing up: one attempt, resolved through its legacy receipt.
  insert into lumen_commands.ranking_runs values (merged,'guest-run','q1',noon-interval '1 hour');
  insert into lumen_commands.legacy_receipts values (merged,'guest-run','{"facts":{"seconds":180}}','{}');
  insert into lumen_commands.quest_rules values ('q1',0) on conflict do nothing;
  insert into lumen.progress values (account,0);
  -- The temporary account played twice, one resolved.
  insert into lumen_commands.ranking_runs values (temp,'temp-run','q1',noon-interval '2 hours'),(temp,'temp-open','q1',noon-interval '90 minutes');
  insert into lumen_commands.legacy_receipts values (temp,'temp-run','{"facts":{"seconds":240}}','{}');
  insert into lumen.progress values (temp,0);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
  account text:='00000000-0000-0000-0000-000000137805';
  merged text:='00000000-0000-0000-0000-000000137806';
  temp text:='00000000-0000-0000-0000-000000137807';
  stray text:='00000000-0000-0000-0000-000000137808';
  everyone jsonb; registered jsonb; temporaries jsonb; free_rows jsonb; active jsonb; r jsonb; t jsonb; d jsonb;
begin
  everyone:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'everyone')->'rows';
  registered:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today)->'rows';
  temporaries:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'temporary')->'rows';
  free_rows:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'free')->'rows';

  -- The account counts the attempt its guest played before signing up.
  select x into r from jsonb_array_elements(everyone) x where x->>'user_id'=account;
  assert r#>>'{activity,played}'='1' and r#>>'{activity,wins}'='1', 'merged guest play counts for the account: '||r::text;
  assert (r#>>'{activity,minutes}')::numeric=3, 'merged guest minutes';
  assert r->>'temporary'='false';
  -- The merged guest is never a row of its own; neither is an anonymous user without Lumen data.
  assert not exists(select 1 from jsonb_array_elements(everyone) x where x->>'user_id' in (merged,stray)), 'merged guest or stray listed';

  -- The temporary account is listed in the directory and on its own, never as a registered account.
  select x into t from jsonb_array_elements(everyone) x where x->>'user_id'=temp;
  assert t is not null, 'temporary account in « everyone »';
  assert t->>'temporary'='true' and t->'email'='null'::jsonb and t#>>'{premium,active}'='false';
  assert t->>'nickname'='Nébuleuse' and t#>>'{activity,played}'='2' and t#>>'{activity,wins}'='1' and t#>>'{activity,unresolved}'='1';
  assert jsonb_array_length(temporaries)=1 and temporaries#>>'{0,user_id}'=temp, 'only the temporary account under « temporary »';
  assert not exists(select 1 from jsonb_array_elements(registered) x where x->>'temporary'='true'), '« all » keeps registered accounts';
  assert not exists(select 1 from jsonb_array_elements(free_rows) x where x->>'temporary'='true'), '« free » keeps registered accounts';
  assert exists(select 1 from jsonb_array_elements(registered) x where x->>'user_id'=account);

  -- « Actifs sur la période »: the guest's attempt makes the account active; the temporary account is active.
  active:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'everyone',p_active=>true)->'rows';
  assert exists(select 1 from jsonb_array_elements(active) x where x->>'user_id'=account), 'account active through its merged guest';
  assert exists(select 1 from jsonb_array_elements(active) x where x->>'user_id'=temp), 'temporary account active';

  -- Search by nickname or id finds the temporary account.
  assert public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_query=>'nébuleuse',p_plan=>'everyone')#>>'{rows,0,user_id}'=temp;
  assert public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_query=>temp,p_plan=>'everyone')#>>'{rows,0,user_id}'=temp;

  -- Details: the account's quests include the guest's; a temporary account opens too.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>account::uuid)#>'{rows,0}';
  assert d#>>'{detail,progression}'='1' and d#>>'{detail,quests,0,quest}'='q1' and d#>>'{detail,lastResolved}'='true';
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>temp::uuid)#>'{rows,0}';
  assert d->>'temporary'='true' and d#>>'{detail,progression}'='1' and d#>>'{detail,quests,0,attempts}'='2';
  assert public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>stray::uuid)->'rows'='[]'::jsonb;

  -- An unknown plan is still refused.
  begin
    perform public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_plan=>'guests');
    raise exception 'unknown plan accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
