-- #1217 isolated fixture: run after cockpit-central-bootstrap.sql, the #1213
-- migrations, 20261206150000_cockpit_capacity_versions_1217.sql and
-- 20261212130000_cockpit_capacity_sources_1217.sql (twice). Synthetic accounts only.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','admin@example.test'),
 ('00000000-0000-0000-0000-000000000003','player@example.test');
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000000001','analytics_cockpit',null);

do $$
declare c lumen_cockpit.capacity;
begin
  -- Closed surface: the collector and the writer are never reachable by a client.
  assert not has_function_privilege('authenticated','lumen_cockpit.collect_database_capacity()','EXECUTE');
  assert not has_function_privilege('service_role','lumen_cockpit.collect_database_capacity()','EXECUTE');
  assert not has_function_privilege('authenticated',
    'lumen_cockpit.write_capacity(text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text,text)','EXECUTE');
  assert not has_function_privilege('anon','public.lumen_admin_cockpit_refresh_capacity(uuid)','EXECUTE');
  assert not has_function_privilege('anon',
    'public.lumen_admin_cockpit_store_capacity_v2(uuid,text,text,numeric,numeric,numeric,text,date,date,boolean,numeric,text,text,text)','EXECUTE');
  -- The migration itself took a first automatic reading, replayed without duplicate rows.
  select * into strict c from lumen_cockpit.capacity where metric='database';
  assert c.origin='automatic' and c.source='Postgres · pg_database_size' and c.scope='project' and c.unit='MB';
  assert not c.unavailable and c.quota=500 and c.consumed>0 and c.cycle_from is null and c.projected is null;
  -- Megabytes of the whole cluster, as documented by Supabase (the size moves while the fixture writes).
  assert abs(c.consumed-(select sum(pg_database_size(d.oid)) from pg_database d)/1048576.0)<5;
  assert (select count(*) from lumen_cockpit.capacity where metric='database')=1;
  assert (select count(*) from lumen_cockpit.capacity_history where metric='database' and origin='automatic')=2;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_refresh_capacity(auth.uid());
    raise exception 'non-admin refreshed the automatic sources';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'egress','organization',1,5,null,'GB',null,null);
    raise exception 'non-admin stored a sourced reading';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  c jsonb; x jsonb;
begin
  -- On demand: the operator re-reads the automatic source; the previous reading feeds the trend.
  c:=public.lumen_admin_cockpit_refresh_capacity(auth.uid());
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='database';
  assert x->>'origin'='automatic' and x->>'source'='Postgres · pg_database_size';
  assert x#>>'{previous,scope}'='project' and x#>'{previous,cycle_from}'='null'::jsonb;

  -- Manual fallback: origin manual, named source, scope and cycle of the reading.
  c:=public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'egress','organization',1,5,null,'GB',today-7,today+20,
    false,null,null,null,'Console Supabase · Usage de l’organisation');
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='egress';
  assert x->>'origin'='manual' and x->>'source'='Console Supabase · Usage de l’organisation';
  -- A later reading on another cycle exposes the previous cycle, so that no trend is drawn.
  c:=public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'egress','organization',0.2,5,null,'GB',today,today+27,
    false,null,null,null,'Console Supabase · Usage de l’organisation');
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='egress';
  assert x#>>'{previous,cycle_from}'=(today-7)::text and x->>'cycle_from'=today::text;
  assert x#>>'{previous,scope}'='organization';

  -- The entry point of the earlier Web revision still writes a manual reading without a source.
  c:=public.lumen_admin_cockpit_store_capacity_reading(auth.uid(),'storage','organization',0.1,1,null,'GB',null,null);
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='storage';
  assert x->>'origin'='manual' and x->'source'='null'::jsonb;
  c:=public.lumen_admin_cockpit_store_capacity(auth.uid(),'auth','organization',84,50000,null,'accounts',null,null);
  assert exists(select 1 from jsonb_array_elements(c) e where e->>'metric'='auth' and e->>'origin'='manual');

  -- An unavailable source stays explicit and carries no value, whatever its source label.
  c:=public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions','account',null,null,null,'minutes',null,null,
    true,null,null,'Jeton sans le droit de lecture de la facturation','GitHub · facturation du compte');
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='actions';
  assert x->>'unavailable'='true' and x->'consumed'='null'::jsonb and x->>'source'='GitHub · facturation du compte';

  -- Job duration: repository scope, a window, no ceiling; never mixed with billed minutes.
  c:=public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions_jobs','repository',1234.5,null,null,'minutes',
    today-10,today+20,false,null,null,null,'API GitHub · durée des jobs des runs');
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='actions_jobs';
  assert x->>'scope'='repository' and x->'quota'='null'::jsonb and x->>'consumed'='1234.5';
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions_jobs','repository',10,2000,null,'minutes',
      today-10,today+20);
    raise exception 'a job duration was stored against a ceiling';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions_jobs','repository',10,null,null,'minutes',null,null);
    raise exception 'a job duration was stored without its window';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions_jobs','account',10,null,null,'minutes',
      today-10,today+20);
    raise exception 'a job duration was stored at the account scope';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'actions','repository',10,2000,null,'minutes',null,null);
    raise exception 'billed minutes were stored at the repository scope';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'egress','organization',1,5,null,'GB',null,null,
      false,null,null,null,repeat('s',121));
    raise exception 'an oversized source label was stored';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- A failed automatic read is an unavailable source, never a zero.
-- The collector swallows its own read error: simulate it by storing the state it writes.
select lumen_cockpit.write_capacity('database','project',null,null,null,'MB',null,null,true,null,null,
  'Lecture Postgres en échec','automatic','Postgres · pg_database_size');
do $$
declare c lumen_cockpit.capacity;
begin
  select * into strict c from lumen_cockpit.capacity where metric='database';
  assert c.unavailable and c.consumed is null and c.quota is null and c.origin='automatic';
  -- The next successful read replaces the unavailable state.
  perform lumen_cockpit.collect_database_capacity();
  select * into strict c from lumen_cockpit.capacity where metric='database';
  assert not c.unavailable and c.consumed>0;
  assert (select count(*) from lumen_cockpit.capacity_history where metric='database')<=12;
  if to_regclass('cron.job') is not null then
    assert (select count(*) from cron.job where jobname='lumen-cockpit-capacity-database')=1;
  end if;
end $$;
do $$begin raise notice 'cockpit-capacity-sources-1217: ok'; end $$;
