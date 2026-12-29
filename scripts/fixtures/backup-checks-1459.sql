-- #1459: last backup and last verified restore, on invented runs. Everything is rolled back.
begin;
delete from lumen_cockpit.backup_checks;
do $$
declare b jsonb; t constant timestamptz:=date_trunc('second',now()); s text;
begin
 -- Closed surface: the workflow entry for the service role only, the read for the operator.
 s:='public.lumen_cockpit_store_backup_check_v1(bigint,timestamptz,boolean,boolean)';
 assert has_function_privilege('service_role',s,'execute') and not has_function_privilege('anon',s,'execute')
  and not has_function_privilege('authenticated',s,'execute');
 s:='lumen_cockpit.store_backup_check(bigint,timestamptz,boolean,boolean)';
 assert not has_function_privilege('service_role',s,'execute') and not has_function_privilege('authenticated',s,'execute');
 assert not has_table_privilege('authenticated','lumen_cockpit.backup_checks','select')
  and not has_table_privilege('service_role','lumen_cockpit.backup_checks','select')
  and (select relrowsecurity from pg_class where oid='lumen_cockpit.backup_checks'::regclass);
 assert not has_function_privilege('anon','public.lumen_admin_backup_checks()','execute');

 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 -- No reading: said as such, never a date.
 b:=public.lumen_admin_backup_checks();
 assert (b->>'runs')::integer=0 and b->>'last_archive' is null and b->>'last_restore' is null and b->'latest'='null'::jsonb,b::text;

 -- A complete run, then the same again: nothing changes the second time.
 assert public.lumen_cockpit_store_backup_check_v1(100,t-interval '15 days',true,true);
 assert not public.lumen_cockpit_store_backup_check_v1(100,t-interval '15 days',true,true);
 -- A later run whose restore check failed: the archive date moves, the restore date does not.
 assert public.lumen_cockpit_store_backup_check_v1(200,t-interval '8 days',true,false);
 -- The last run failed entirely: neither date moves, and the last run says so.
 assert public.lumen_cockpit_store_backup_check_v1(300,t-interval '1 day',false,false);
 b:=public.lumen_admin_backup_checks();
 assert (b->>'runs')::integer=3,b::text;
 assert (b->>'last_archive')::timestamptz=t-interval '8 days',b::text;
 assert (b->>'last_restore')::timestamptz=t-interval '15 days',b::text;
 assert (b#>>'{latest,run_id}')::bigint=300 and not (b#>>'{latest,archive}')::boolean,b::text;
 -- A run read again with a corrected result replaces its own line only.
 assert public.lumen_cockpit_store_backup_check_v1(200,t-interval '8 days',true,true);
 assert (public.lumen_admin_backup_checks()->>'last_restore')::timestamptz=t-interval '8 days';
 assert (select count(*) from lumen_cockpit.backup_checks)=3;

 -- Refused: restore without archive, future, too old, missing value.
 begin perform public.lumen_cockpit_store_backup_check_v1(400,t,false,true); raise exception 'restauration sans archive acceptée';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_cockpit_store_backup_check_v1(400,t+interval '1 hour',true,true); raise exception 'date future acceptée';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_cockpit_store_backup_check_v1(400,t-interval '121 days',true,true); raise exception 'date trop ancienne acceptée';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_cockpit_store_backup_check_v1(0,t,true,true); raise exception 'numéro nul accepté';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_cockpit_store_backup_check_v1(400,t,null,true); raise exception 'valeur absente acceptée';
 exception when invalid_parameter_value then null; end;
 assert (select count(*) from lumen_cockpit.backup_checks)=3;

 -- Lines that prove nothing any more leave at the next reading.
 update lumen_cockpit.backup_checks set finished_at=t-interval '130 days' where run_id=100;
 perform public.lumen_cockpit_store_backup_check_v1(500,t,true,true);
 assert not exists(select 1 from lumen_cockpit.backup_checks where run_id=100);

 -- A player cannot read it.
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000145910',true);
 begin perform public.lumen_admin_backup_checks(); raise exception 'un joueur a lu la supervision';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'backup checks #1459: ok'
