-- #1252 · Explorateur : croisements multi-filtres, séries, écrans (#1078), rappels (#1036)
-- et favoris côté serveur. Se rejoue après scripts/fixtures/cockpit-explorer-1216.sql et
-- deux applications de supabase/migrations/20261206210000_cockpit_explorer_suite_1252.sql.
-- Données synthétiques.
reset role;
alter table lumen_commands.daily_runs add column if not exists catchup boolean not null default false;
create table if not exists lumen_commands.push_daily_dispatches(challenge_day date,device_id uuid,user_id uuid,state text,
  primary key(challenge_day,device_id));
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000016','visitor@example.test');
do $$
declare p uuid:='00000000-0000-0000-0000-000000000003';
  v uuid:='00000000-0000-0000-0000-000000000016';
  y date:=(now() at time zone 'Europe/Paris')::date-1;
begin
  -- Two accounts open screens yesterday; the QA account is excluded.
  insert into lumen_commands.screen_views values (v,y,'play','none',4),(v,y-1,'sky','none',1),
    ('00000000-0000-0000-0000-000000000001',y,'play','none',9);
  -- Reminders: sent to the player (who started the challenge) and to the visitor (who did not).
  insert into lumen_commands.push_daily_dispatches values
    (y,gen_random_uuid(),p,'sent'),(y,gen_random_uuid(),p,'sent'),(y,gen_random_uuid(),v,'sent'),
    (y,gen_random_uuid(),v,'expired'),(y,gen_random_uuid(),'00000000-0000-0000-0000-000000000001','sent');
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
begin
  begin
    perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','date',
      p_filters=>'{"platform":"android"}');
    raise exception 'a player explored';
  exception when insufficient_privilege then null; end;
  begin
    perform public.lumen_admin_cockpit_favorites(auth.uid());
    raise exception 'a player read favourites';
  exception when insufficient_privilege then null; end;
  begin
    perform public.lumen_admin_cockpit_favorites('00000000-0000-0000-0000-000000000001');
    raise exception 'another identity was accepted';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date; e jsonb; f jsonb; first_id text;
  base jsonb:='{"days":7,"from":"","to":"","compare":true,"metric":"players","axis":"adventure","graphics":"auto","segment":"all"}';
begin
  -- Crossing adventure × platform on the server: only the Android account remains.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','adventure',p_compare=>false,
    p_filters=>'{"platform":"android"}');
  assert e->>'total'='1' and e#>>'{rows,0,key}'='real-adventure-01', e::text;
  assert e->'filters'='{"platform":"android"}'::jsonb;
  -- Two filters at once; the unknown platform is an explicit value, not Web.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'attempts','date',p_compare=>false,
    p_filters=>'{"platform":"unknown","plan":"free"}');
  assert e->>'total'='1', e::text;
  -- Series: unique players per platform and day, totals counted per series.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','date',p_compare=>false,
    p_series=>'platform');
  assert e->>'total'='2' and e->>'seriesCount'='2', e::text;
  assert jsonb_array_length(e->'rows')=2 and e#>>'{rows,0,series}' is not null;
  assert (select sum((s->>'total')::int) from jsonb_array_elements(e->'series') s)=2;
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','date',p_compare=>false);
  assert not (e#>'{rows,0}' ? 'series') and e->'series'='null'::jsonb;
  -- Bounded and explicit: unsupported crossings are refused.
  foreach f in array array['{"adventure":"x"}','{"player":"x"}','{"date":"x"}',
    '{"plan":"free","platform":"android","version":"1","quest":"q1"}','{"plan":1}','{"channel":"web"}']::jsonb[] loop
    begin
      perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','adventure',p_filters=>f);
      raise exception 'filter accepted: %',f;
    exception when invalid_parameter_value then null; end;
  end loop;
  foreach f in array array['["player","date"]','["plan","plan"]','["heat","plan"]','["date","channel"]']::jsonb[] loop
    begin
      perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players',f->>0,p_series=>f->>1,
        p_difficulty=>'{}');
      raise exception 'series accepted: %',f;
    exception when invalid_parameter_value then null; end;
  end loop;
  begin
    perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'players','date',
      p_filters=>'{"difficulty":"Facile"}');
    raise exception 'difficulty without catalogue';
  exception when invalid_parameter_value then null; end;
  -- #1078 screens: openings summed, visitors distinct, QA excluded.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'screens','screen',p_compare=>false);
  assert e->>'total'='9', e::text;
  assert exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='play' and r->>'current_value'='7');
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'screen_visitors','date',p_compare=>false,
    p_series=>'screen');
  assert e->>'total'='2', e::text;
  assert exists(select 1 from jsonb_array_elements(e->'series') s where s->>'key'='play' and s->>'total'='2');
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-2,today,'screen_visitors','date',p_compare=>false,
    p_filters=>'{"previous":"none"}');
  assert e->>'total'='2', 'visitors of the period are not summed per day';
  -- #1036 reminders: outcome per dispatch, participation per account-day.
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'reminders','outcome',p_compare=>false);
  assert e->>'total'='4' and exists(select 1 from jsonb_array_elements(e->'rows') r
    where r->>'key'='failed' and r->>'current_value'='1'), e::text;
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'reminded','participation',p_compare=>false);
  assert e->>'total'='2', e::text;
  assert exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='participated' and r->>'current_value'='1');
  assert exists(select 1 from jsonb_array_elements(e->'rows') r where r->>'key'='not_participated' and r->>'current_value'='1');
  begin
    perform public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'reminders','player');
    raise exception 'reminders by player accepted';
  exception when invalid_parameter_value then null; end;

  -- Favourites: configuration only, canonical, deduplicated, twelve at most.
  f:=public.lumen_admin_cockpit_favorites(auth.uid(),'save','Joueurs · Aventure',
    base||'{"series":"platform","filters":{"plan":"free"}}');
  assert f->>'added'='1' and jsonb_array_length(f->'favorites')=1, f::text;
  assert f#>'{favorites,0,values,filters}'='{"plan":"free"}'::jsonb;
  first_id:=f#>>'{favorites,0,id}';
  f:=public.lumen_admin_cockpit_favorites(auth.uid(),'save','Doublon',
    base||'{"series":"platform","filters":{"plan":"free"}}');
  assert f->>'added'='0' and jsonb_array_length(f->'favorites')=1;
  foreach e in array array[base||'{"focus":"android"}',base||'{"query":"lune"}',
    base||'{"filters":{"plan":"00000000-0000-0000-0000-000000000003"}}',base||'{"filters":{"player":"x"}}',
    base||'{"axis":"channel"}',base||'{"days":400}',base||'{"from":"2026-02-30"}',
    base||'{"metric":"signups","axis":"date","segment":"premium"}']::jsonb[] loop
    begin
      perform public.lumen_admin_cockpit_favorites(auth.uid(),'save','Refusé',e);
      raise exception 'favourite accepted: %',e;
    exception when invalid_parameter_value then null; end;
  end loop;
  -- Import of the former browser favourites in one call; invalid entries skipped.
  f:=public.lumen_admin_cockpit_favorites(auth.uid(),'import',p_config=>
    (select jsonb_agg(jsonb_build_object('name','F'||i,'values',base||jsonb_build_object('days',case when i%2=0 then 30 else 90 end,
      'axis',case when i<6 then 'quest' else 'platform' end,'segment',case when i%3=0 then 'free' else 'all' end)))
     from generate_series(1,8) i)||'[{"name":"bad","values":{"focus":"x"}},{"values":{}}]'::jsonb);
  assert jsonb_array_length(f->'favorites')=7 and f->>'added'='6', f::text;
  begin
    for i in 1..10 loop
      perform public.lumen_admin_cockpit_favorites(auth.uid(),'save','Limite '||i,base||jsonb_build_object('metric','minutes','days',case when i%2=0 then 7 else 1 end,
        'axis',(array['date','adventure','constellation','quest','plan'])[1+i%5]));
    end loop;
    raise exception 'thirteen favourites';
  exception when invalid_parameter_value then null; end;
  f:=public.lumen_admin_cockpit_favorites(auth.uid(),'remove',p_id=>first_id::uuid);
  assert jsonb_array_length(f->'favorites')=6 and not (f::text like '%'||first_id||'%');
  assert not (f::text ~ '00000000-0000-0000-0000-0000000000(03|16)');
end $$;

-- Another administrator does not see these favourites.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
  assert jsonb_array_length(public.lumen_admin_cockpit_favorites(auth.uid())->'favorites')=0;
end $$;
reset role;

do $$begin
  assert exists(select 1 from lumen_privacy.policy() where ns='lumen_cockpit' and rel='favorites'
    and uid_col='owner_id' and action='delete');
  assert (select count(*) from lumen_privacy.policy() where ns='lumen_cockpit' and rel='favorites')=1;
  assert not has_table_privilege('authenticated','lumen_cockpit.favorites','select');
  assert not has_function_privilege('anon','public.lumen_admin_cockpit_favorites(uuid,text,text,jsonb,uuid)','execute');
  delete from auth.users where id='00000000-0000-0000-0000-000000000001';
  assert not exists(select 1 from lumen_cockpit.favorites);
end $$;
