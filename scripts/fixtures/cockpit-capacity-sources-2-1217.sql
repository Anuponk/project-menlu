-- #1217 isolated fixture: run after cockpit-central-bootstrap.sql, the #1213 migrations,
-- 20261206150000_cockpit_capacity_versions_1217.sql, 20261212130000_cockpit_capacity_sources_1217.sql
-- and 20261212160000_cockpit_capacity_sources_2_1217.sql (twice). Synthetic accounts only.
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','admin@example.test'),
 ('00000000-0000-0000-0000-000000000003','player@example.test');
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000000001','analytics_cockpit',null);

do $$
declare
  c lumen_cockpit.capacity;
  signature text;
begin
  -- Closed surface: collectors and the writer of the workflow reading are internal;
  -- only the service role reaches the public entry of the workflow reading.
  foreach signature in array array['lumen_cockpit.collect_storage_capacity()',
    'lumen_cockpit.collect_automatic_capacity()','lumen_cockpit.store_actions_jobs(date,numeric,integer,integer)'] loop
    assert not has_function_privilege('anon',signature,'EXECUTE')
      and not has_function_privilege('authenticated',signature,'EXECUTE')
      and not has_function_privilege('service_role',signature,'EXECUTE'),signature;
  end loop;
  signature:='public.lumen_cockpit_store_actions_jobs_v1(date,numeric,integer,integer)';
  assert has_function_privilege('service_role',signature,'EXECUTE');
  assert not has_function_privilege('anon',signature,'EXECUTE');
  assert not has_function_privilege('authenticated',signature,'EXECUTE');

  -- This test database has no Storage: the migration recorded an unavailable source,
  -- never a zero, and kept reading the database size.
  assert to_regclass('storage.objects') is null;
  select * into strict c from lumen_cockpit.capacity where metric='storage';
  assert c.unavailable and c.consumed is null and c.quota is null and c.origin='automatic'
    and c.source='Postgres · storage.objects' and c.scope='project';
  select * into strict c from lumen_cockpit.capacity where metric='database';
  assert not c.unavailable and c.consumed>0 and c.origin='automatic';
  if to_regclass('cron.job') is not null then
    assert (select count(*)=1 and min(command)='select lumen_cockpit.collect_automatic_capacity();'
            from cron.job where jobname='lumen-cockpit-capacity-database');
  end if;
end $$;

-- Storage as Supabase shapes it: one row per object, its size in the metadata.
create schema storage;
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);
insert into storage.objects(bucket_id,name,metadata) values
 ('fixture','a.png','{"size":1048576}'),('fixture','b.png','{"size":524288}'),('fixture','folder/.emptyFolderPlaceholder',null);

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_refresh_capacity(auth.uid());
    raise exception 'non-admin refreshed the automatic sources';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  c jsonb; x jsonb;
begin
  -- On demand, the operator re-reads both automatic sources.
  c:=public.lumen_admin_cockpit_refresh_capacity(auth.uid());
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='storage';
  assert x->>'origin'='automatic' and x->>'source'='Postgres · storage.objects' and x->>'scope'='project'
    and (x->>'consumed')::numeric=1.5 and (x->>'quota')::numeric=1024 and x->>'unit'='MB'
    and x->>'unavailable'='false' and x->'projected'='null'::jsonb,x::text;
  assert x->>'note' like '%organisation%','the reading says the ceiling is counted for the organization';
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='database';
  assert x->>'origin'='automatic' and (x->>'consumed')::numeric>0;

  -- A manual reading of the whole organization is more complete: while it is fresh,
  -- the automatic share of the project does not replace it.
  c:=public.lumen_admin_cockpit_store_capacity_v2(auth.uid(),'storage','organization',0.25,1,null,'GB',null,null,
    false,null,null,null,'Console Supabase · Usage de l’organisation');
  c:=public.lumen_admin_cockpit_refresh_capacity(auth.uid());
  select e into strict x from jsonb_array_elements(c) e where e->>'metric'='storage';
  assert x->>'origin'='manual' and x->>'scope'='organization' and (x->>'consumed')::numeric=0.25,x::text;
end $$;
reset role;

-- Once that manual reading is more than a day old, the automatic one takes over again.
update lumen_cockpit.capacity set read_at=read_at-interval '25 hours' where metric='storage';
select lumen_cockpit.collect_automatic_capacity();
do $$
declare c lumen_cockpit.capacity;
begin
  select * into strict c from lumen_cockpit.capacity where metric='storage';
  assert c.origin='automatic' and c.scope='project' and c.consumed=1.5 and c.quota=1024;
  assert (select count(*) from lumen_cockpit.capacity_history where metric='storage')<=12;
end $$;

-- The reading of the workflow: one closed UTC day, informative, no ceiling.
set role service_role;
do $$
declare
  today date:=(clock_timestamp() at time zone 'UTC')::date;
  bad record;
begin
  perform public.lumen_cockpit_store_actions_jobs_v1(today-1,788.784,145,316);
  -- Sent twice (a re-run of the workflow): still one line.
  perform public.lumen_cockpit_store_actions_jobs_v1(today-1,788.784,145,316);
  for bad in select * from (values (today,1::numeric,1,1),(today-8,1,1,1),(today-1,-1,1,1),
    (today-1,1000001,1,1),(today-1,1,-1,1),(today-1,1,1,-1),(null::date,1,1,1),(today-1,null,1,1)) as t(d,m,r,j) loop
    begin
      perform public.lumen_cockpit_store_actions_jobs_v1(bad.d,bad.m,bad.r,bad.j);
      raise exception 'an invalid workflow reading was stored: %',bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end $$;
reset role;
do $$
declare
  today date:=(clock_timestamp() at time zone 'UTC')::date;
  c lumen_cockpit.capacity;
begin
  assert (select count(*) from lumen_cockpit.capacity where metric='actions_jobs')=1;
  select * into strict c from lumen_cockpit.capacity where metric='actions_jobs';
  assert c.origin='automatic' and c.source='API GitHub · durée des jobs des runs' and c.scope='repository'
    and c.unit='minutes' and c.consumed=788.78 and c.quota is null and c.projected is null and c.cost is null
    and c.cycle_from=today-1 and c.cycle_until=today and not c.unavailable;
  assert c.note='145 runs, 316 jobs · journée UTC du '||to_char(today-1,'DD/MM/YYYY'),c.note;
  -- The billed minutes of the account are a different line, untouched: still never read.
  assert not exists(select 1 from lumen_cockpit.capacity where metric='actions');
end $$;
do $$begin raise notice 'cockpit-capacity-sources-2-1217: ok'; end $$;
