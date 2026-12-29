-- #1216 · Explorateur : axes Premium/Gratuit, plateforme et version observées, couverture.
-- Se rejoue après scripts/fixtures/cockpit-players-360.sql et deux applications de
-- supabase/migrations/20261206190000_cockpit_explorer_1216.sql. Données synthétiques.
reset role;
-- #1535: cockpit-players-window dates its runs two or three hours ago, which is yesterday until
-- 03:00 in Paris. They belong to today here, whatever the hour of the check.
update lumen_commands.ranking_runs r
 set issued_at=greatest(r.issued_at,((now() at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris')
 where r.operation_id in ('recent-run','internal-run','marked-run');
insert into lumen_commands.ranking_runs values
 ('00000000-0000-0000-0000-000000000005','web-run','q1',
  (((now() at time zone 'Europe/Paris')::date-1)::timestamp at time zone 'Europe/Paris')+interval '13 hours');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
begin
  begin
    perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'attempts','plan');
    raise exception 'a player explored';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date; e jsonb;
begin
  -- Right held when the attempt began: both accounts were free yesterday.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','plan',p_compare=>false);
  assert e#>>'{rows,0,key}'='free' and e#>>'{rows,0,current_value}'='2' and jsonb_array_length(e->'rows')=1;
  assert (e->>'coverage')::numeric=1;
  -- Only one account declared the Android app; the other is unknown, not Web.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','platform',p_compare=>false);
  assert (e->>'coverage')::numeric=0.5, 'half of the players have an observed platform';
  assert exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='android' and r->>'current_value'='1');
  assert exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='unknown' and r->>'current_value'='1');
  assert not exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='web');
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'attempts','version',p_compare=>false,p_focus=>'1.11.1+921');
  assert e->>'total'='1' and e#>>'{rows,0,key}'='1.11.1+921';
  -- Unique players of the period are counted once, not summed per group.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','date',p_compare=>false);
  assert e->>'total'='2' and e->'coverage'='null'::jsonb;
  begin
    perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'signups','plan');
    raise exception 'an incompatible crossing was accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
