-- #1217 isolated fixture: run in the database of cockpit-capacity-versions.sql, after it and
-- after 20261219100000_cockpit_release_proof_automatic_1217.sql (twice). Synthetic accounts only.
-- State on entry: a typed GitHub build proof (run 42) and two typed Play tracks.
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  signature text;
  p lumen_cockpit.release_proofs;
  r jsonb; x jsonb;
  head text := repeat('c',40);
  older text := repeat('b',40);
  newer text := repeat('d',40);
begin
  -- Closed surface: only the service role reaches the entry of the workflow reading.
  signature:='lumen_cockpit.store_main_build(text,bigint,text,integer,integer)';
  assert not has_function_privilege('anon',signature,'EXECUTE')
    and not has_function_privilege('authenticated',signature,'EXECUTE')
    and not has_function_privilege('service_role',signature,'EXECUTE');
  signature:='public.lumen_cockpit_store_main_build_v1(text,bigint,text,integer,integer)';
  assert has_function_privilege('service_role',signature,'EXECUTE');
  assert not has_function_privilege('anon',signature,'EXECUTE');
  assert not has_function_privilege('authenticated',signature,'EXECUTE');

  -- What was typed before stays, and is read as typed.
  r:=lumen_cockpit.releases_read(auth.uid());
  assert jsonb_array_length(r->'proofs')=3;
  assert not exists(select 1 from jsonb_array_elements(r->'proofs') e where e->>'origin'<>'manual');
  select e into strict x from jsonb_array_elements(r->'proofs') e where e->>'kind'='github_build';
  assert (x->>'run_id')::bigint=42;

  -- A finished build of main replaces the typed proof, whatever its run id was.
  assert public.lumen_cockpit_store_main_build_v1(head,500,'success',3,0);
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build' and channel='main';
  assert p.sha=head and p.run_id=500 and p.status='success' and p.version is null
    and p.note='Automatique · API GitHub · 3 contrôles de main',p.note;
  r:=lumen_cockpit.releases_read(auth.uid());
  select e into strict x from jsonb_array_elements(r->'proofs') e where e->>'kind'='github_build';
  assert x->>'origin'='automatic' and x->>'sha'=head;
  assert (select count(*)=2 from jsonb_array_elements(r->'proofs') e where e->>'kind'='play_track' and e->>'origin'='manual'),
    'the Play tracks are untouched';

  -- Two publications close together: the older reading arrives last and is not written.
  assert not public.lumen_cockpit_store_main_build_v1(older,400,'success',3,0);
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build';
  assert p.sha=head and p.run_id=500;
  -- The same run read again (a rerun keeps its id) and a later run are written.
  assert public.lumen_cockpit_store_main_build_v1(head,500,'failure',3,1);
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build';
  assert p.status='failure' and p.note='Automatique · API GitHub · 3 contrôles de main, 1 en échec',p.note;
  assert public.lumen_cockpit_store_main_build_v1(newer,600,'success',1,0);
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build';
  assert p.sha=newer and p.note='Automatique · API GitHub · 1 contrôle de main',p.note;

  -- Refused readings write nothing.
  declare
    bad record;
  begin
    for bad in select * from (values
      ('abc1234',700::bigint,'success',3,0),(upper(newer),700,'success',3,0),(null,700,'success',3,0),
      (newer,0,'success',3,0),(newer,null,'success',3,0),(newer,700,'cancelled',3,0),(newer,700,null,3,0),
      (newer,700,'success',3,1),(newer,700,'failure',3,0),(newer,700,'success',0,0),(newer,700,'success',51,0),
      (newer,700,'failure',3,4),(newer,700,'failure',3,-1),(newer,700,'success',null,0),(newer,700,'success',3,null)
    ) v(sha,run,status,checks,failed) loop
      begin
        perform public.lumen_cockpit_store_main_build_v1(bad.sha,bad.run,bad.status,bad.checks,bad.failed);
        raise exception 'accepted %',bad;
      exception when sqlstate '22023' then null;
      end;
    end loop;
  end;
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build';
  assert p.sha=newer and p.run_id=600;
  assert (select count(*)=3 from lumen_cockpit.release_proofs);
end $$;

-- The operator can still type a proof (the fallback), and it replaces the automatic one
-- until the next reading; a typed remark can never claim the automatic origin.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  r jsonb; x jsonb; remark text;
begin
  foreach remark in array array['Automatique · API GitHub · 3 contrôles de main','automatique','  Automatique'] loop
    begin
      perform public.lumen_admin_cockpit_store_release(auth.uid(),'github_build','main','success',null,null,repeat('e',40),9,remark);
      raise exception 'a typed proof claimed the automatic origin: %',remark;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  r:=public.lumen_admin_cockpit_store_release(auth.uid(),'github_build','main','success','1.11.1+921',null,repeat('e',40),9,'Lu sur la page Actions');
  select e into strict x from jsonb_array_elements(r->'proofs') e where e->>'kind'='github_build';
  assert x->>'origin'='manual' and x->>'sha'=repeat('e',40) and x->>'note'='Lu sur la page Actions';
  begin
    perform public.lumen_cockpit_store_main_build_v1(repeat('f',40),800,'success',3,0);
    raise exception 'an operator session wrote the workflow reading';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
declare
  p lumen_cockpit.release_proofs;
begin
  -- The next reading of the workflow takes over, even with a run id below the typed one.
  assert public.lumen_cockpit_store_main_build_v1(repeat('f',40),5,'success',3,0);
  select * into strict p from lumen_cockpit.release_proofs where kind='github_build';
  assert p.sha=repeat('f',40) and p.run_id=5 and p.note like 'Automatique · %';
end $$;
select 'cockpit release proof automatic fixture passed' as result;
