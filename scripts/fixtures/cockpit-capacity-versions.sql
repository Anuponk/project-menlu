-- #1217 isolated fixture: run after cockpit-central-bootstrap.sql, the #1213
-- migrations and 20261206150000_cockpit_capacity_versions_1217.sql (twice).
-- Synthetic accounts only.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','admin@example.test'),
 ('00000000-0000-0000-0000-000000000003','player@example.test'),
 ('00000000-0000-0000-0000-000000000005','tester@example.test');
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000000001','analytics_cockpit',null);
create table if not exists lumen_commands.native_days(user_id uuid,day date,native_version text,primary key(user_id,day));
insert into lumen_commands.native_days values
 ('00000000-0000-0000-0000-000000000003',(now() at time zone 'Europe/Paris')::date-1,'1.11.1+921'),
 ('00000000-0000-0000-0000-000000000005',(now() at time zone 'Europe/Paris')::date,'1.11.1+921'),
 ('00000000-0000-0000-0000-000000000005',(now() at time zone 'Europe/Paris')::date-20,'1.10.0+900'),
 ('00000000-0000-0000-0000-000000000001',(now() at time zone 'Europe/Paris')::date,'1.12.0+930');

do $$
begin
  assert not has_table_privilege('authenticated','lumen_cockpit.release_proofs','SELECT');
  assert not has_table_privilege('authenticated','lumen_cockpit.capacity_history','SELECT');
  assert not has_function_privilege('anon','public.lumen_admin_cockpit_releases(uuid)','EXECUTE');
  assert not has_function_privilege('anon',
    'public.lumen_admin_cockpit_store_capacity_reading(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text)','EXECUTE');
  assert exists(select 1 from lumen_privacy.policy() where rel='release_proofs' and action='retain-rule');
  assert exists(select 1 from lumen_privacy.policy() where rel='capacity_history' and action='retain-rule');
  assert exists(select 1 from lumen_privacy.policy() where rel='capacity' and action='retain-rule');
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_releases(auth.uid());
    raise exception 'non-admin read release proofs';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'egress','project',1,5,null,'GB',null,null);
    raise exception 'non-admin stored a capacity reading';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  c jsonb; r jsonb; e jsonb;
  bad_sha text:=repeat('A',40);
  good_sha text:=repeat('a',40);
begin
  -- Legacy #1213 entry point still works and writes history.
  c:=public.lumen_admin_cockpit_store_capacity(auth.uid(),'egress','project',1,5,null,'GB',today-7,today+20);
  assert c#>>'{0,unavailable}'='false';
  -- Second reading: real and projection, previous reading exposed for the trend.
  c:=public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'egress','project',2,5,1,'GB',today-7,today+21);
  assert (c#>>'{0,projected}')::numeric=5 and c#>>'{0,previous,consumed}'='1';
  -- Unavailable source: no value, explicit state.
  c:=public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'edge','project',null,null,null,'requests',null,null,
    true,null,null,'Usage Edge non affiché');
  assert c#>>'{0,metric}'='edge' and c#>>'{0,unavailable}'='true' and c#>'{0,consumed}'='null'::jsonb;
  begin
    perform public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'edge','project',1,null,null,'requests',null,null,true);
    raise exception 'an unavailable source kept a value';
  exception when invalid_parameter_value then null;
  end;
  -- GitHub Actions minutes: account scope and minutes only; cost needs currency and cycle.
  c:=public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'actions','account',1200,2000,null,'minutes',
    today-3,today+25,false,0,'USD',null);
  assert exists(select 1 from jsonb_array_elements(c) x where x->>'metric'='actions' and x->>'currency'='USD');
  begin
    perform public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'actions','project',1,2000,null,'minutes',null,null);
    raise exception 'GitHub minutes accepted a Supabase scope';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'database','project',1,500,null,'MB',null,null,false,0,'USD');
    raise exception 'a cost was stored without its cycle';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'database','project',1,500,null,'MB',
      today-1,today+20,false,3,null);
    raise exception 'a cost was stored without its currency';
  exception when invalid_parameter_value then null;
  end;
  -- Release proofs.
  r:=public.lumen_admin_cockpit_releases(auth.uid());
  assert r->'proofs'='[]'::jsonb;
  -- Self-declared Android versions: seven days, external accounts only.
  assert jsonb_array_length(r->'native')=1 and r#>>'{native,0,version}'='1.11.1+921'
    and r#>>'{native,0,accounts}'='2';
  r:=public.lumen_admin_cockpit_store_release(auth.uid(),'github_build','main','success','1.11.1+921',null,bad_sha,42);
  assert r#>>'{proofs,0,sha}'=good_sha;
  begin
    perform public.lumen_admin_cockpit_store_release(auth.uid(),'github_build','main','success','1.11.1+921',null,'abc1234',42);
    raise exception 'a short SHA was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_release(auth.uid(),'play_track','closed','available','1.11.1',null);
    raise exception 'a Play track was stored without its version code';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_release(auth.uid(),'play_track','beta','available','1.11.1',921);
    raise exception 'an unknown Play track was accepted';
  exception when invalid_parameter_value then null;
  end;
  r:=public.lumen_admin_cockpit_store_release(auth.uid(),'play_track','closed','available','1.11.1',921);
  r:=public.lumen_admin_cockpit_store_release(auth.uid(),'play_track','production','unavailable',p_note=>'Accès production refusé');
  assert jsonb_array_length(r->'proofs')=3;
end $$;
reset role;

do $$begin
  assert (select count(*) from lumen_cockpit.capacity_history where metric='egress')=2;
  for i in 1..14 loop
    insert into lumen_cockpit.capacity_history(metric,scope,consumed,quota,unit,unavailable,read_at)
    values('auth','project',i,50000,'accounts',false,now()-make_interval(days=>i));
  end loop;
end $$;
set role authenticated;
select public.lumen_admin_cockpit_store_capacity_reading('00000000-0000-0000-0000-000000000001','auth','project',
  15,50000,null,'accounts',null,null) is not null;
reset role;
do $$begin
  assert (select count(*) from lumen_cockpit.capacity_history where metric='auth')=12;
end $$;
