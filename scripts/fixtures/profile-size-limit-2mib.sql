-- Disposable PostgreSQL only; never execute against player data.
-- Profiles up to 2 MiB are accepted by the functions AND by the table; above it the
-- existing refusal remains.
do $$
declare uid uuid:=gen_random_uuid();base jsonb;big jsonb;huge jsonb;current jsonb;
begin
 assert not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f'
   and (p.prosrc like '%1048576%' or p.prosrc like '%524288%')
   and p.proname not in ('validate_support','record_outbox_health')),'no lower profile ceiling remains in a function';
 assert (select count(*)=1 and bool_and(pg_get_constraintdef(c.oid) like '%2097152%' and c.convalidated)
  from pg_constraint c where c.conrelid='lumen.profile_snapshots'::regclass and c.contype='c'
   and pg_get_constraintdef(c.oid) like '%octet_length%'),'the table accepts 2 MiB, by one validated constraint';
 assert (select prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='lumen_cas_profile' and pronargs=2),'SECURITY DEFINER preserved';
 assert has_function_privilege('authenticated','public.lumen_cas_profile(jsonb,jsonb)','execute'),'grants preserved';
 assert not has_function_privilege('anon','public.lumen_cas_profile(jsonb,jsonb)','execute'),'no new grant';
 insert into auth.users values(uid);
 perform set_config('request.jwt.claim.sub',uid::text,true);
 base:='{"xp":0,"shards":0,"solved":{},"badges":{},"stars":{},"challenges":{},"performances":{},"canonicalQuestState":{}}';
 insert into lumen.profile_snapshots(user_id,payload) values(uid,base);
 select payload into base from lumen.profile_snapshots where user_id=uid;
 big:=base||jsonb_build_object('future',repeat('x',1500000));
 assert public.lumen_cas_profile(base,big),'a 1.5 MB profile is accepted';
 select payload into current from lumen.profile_snapshots where user_id=uid;
 assert length(current->>'future')=1500000,'the large profile is stored';
 huge:=base||jsonb_build_object('future',repeat('x',2200000));
 begin
  perform public.lumen_cas_profile(current,huge);raise exception 'oversized profile accepted';
 exception when raise_exception then if sqlerrm<>'invalid Lumen profile' then raise;end if;end;
 assert (select payload=current from lumen.profile_snapshots where user_id=uid),'a refused write changes nothing';
 -- The table itself refuses what no function would send.
 begin
  update lumen.profile_snapshots set payload=huge where user_id=uid;raise exception 'oversized row stored';
 exception when check_violation then null;end;
end $$;
