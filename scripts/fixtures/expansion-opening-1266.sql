-- Disposable PostgreSQL only; never execute against player data.
-- #1266 opening: profiles up to 8 MiB are accepted by the functions AND by the table;
-- above it the existing refusal remains. A new profile belongs to catalogue origin 6;
-- origins 1 to 5 stay valid and are never rewritten.
do $$
declare uid uuid:=gen_random_uuid();other uuid:=gen_random_uuid();old uuid:=gen_random_uuid();
 base jsonb;big jsonb;huge jsonb;current jsonb;
begin
 assert not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f'
   and (p.prosrc like '%2097152%' or p.prosrc like '%1048576%' or p.prosrc like '%524288%')
   and p.proname not in ('validate_support','record_outbox_health')),'no lower profile ceiling remains in a function';
 assert (select count(*)=1 and bool_and(pg_get_constraintdef(c.oid) like '%8388608%' and c.convalidated)
  from pg_constraint c where c.conrelid='lumen.profile_snapshots'::regclass and c.contype='c'
   and pg_get_constraintdef(c.oid) like '%octet_length%'),'the table accepts 8 MiB, by one validated constraint';
 assert (select prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='lumen_cas_profile' and pronargs=2),'SECURITY DEFINER preserved';
 assert has_function_privilege('authenticated','public.lumen_cas_profile(jsonb,jsonb)','execute'),'grants preserved';
 assert not has_function_privilege('anon','public.lumen_cas_profile(jsonb,jsonb)','execute'),'no new grant';
 assert not has_function_privilege('authenticated','lumen.protect_catalogue_origin()','execute'),'the origin guard stays private';

 -- A new empty profile belongs to origin 6.
 insert into auth.users values(uid);
 perform set_config('request.jwt.claim.sub',uid::text,true);
 base:='{"xp":0,"shards":0,"solved":{},"badges":{},"stars":{},"challenges":{},"performances":{},"canonicalQuestState":{}}';
 insert into lumen.profile_snapshots(user_id,payload) values(uid,base);
 select payload into base from lumen.profile_snapshots where user_id=uid;
 assert base->'catalogueOrigin'='6'::jsonb,'a new profile belongs to origin 6: '||coalesce(base->>'catalogueOrigin','null');

 -- 7.5 MB is accepted, 8.6 MB is refused, and a refused write changes nothing.
 big:=base||jsonb_build_object('future',repeat('x',7500000));
 assert public.lumen_cas_profile(base,big),'a 7.5 MB profile is accepted';
 select payload into current from lumen.profile_snapshots where user_id=uid;
 assert length(current->>'future')=7500000,'the large profile is stored';
 huge:=base||jsonb_build_object('future',repeat('x',8600000));
 begin
  perform public.lumen_cas_profile(current,huge);raise exception 'oversized profile accepted';
 exception when raise_exception then if sqlerrm<>'invalid Lumen profile' then raise;end if;end;
 assert (select payload=current from lumen.profile_snapshots where user_id=uid),'a refused write changes nothing';
 begin
  update lumen.profile_snapshots set payload=huge where user_id=uid;raise exception 'oversized row stored';
 exception when check_violation then null;end;

 -- Earlier origins stay valid and cannot be rewritten; an unknown origin is refused.
 insert into auth.users values(other);
 insert into lumen.profile_snapshots(user_id,payload) values(other,'{"solved":{},"badges":{},"catalogueOrigin":5}');
 assert (select payload->'catalogueOrigin'='5'::jsonb from lumen.profile_snapshots where user_id=other),'origin 5 kept';
 begin
  update lumen.profile_snapshots set payload=jsonb_set(payload,'{catalogueOrigin}','6') where user_id=other;
  raise exception 'origin rewritten';
 exception when check_violation then null;end;
 insert into auth.users values(old);
 begin
  insert into lumen.profile_snapshots(user_id,payload) values(old,'{"solved":{},"badges":{},"catalogueOrigin":7}');
  raise exception 'unknown origin accepted';
 exception when invalid_parameter_value then null;end;
 -- Support captures: 30,000 facts per copy and 6 MiB, on the function and the table.
 perform lumen_commands.validate_support(jsonb_build_object('code','manual','events','[]'::jsonb,'format',1,'version','unknown',
  'copies',jsonb_build_array(jsonb_build_object('source','local','facts',
   (select jsonb_agg(jsonb_build_object('quest',g,'metric','solved','value',true)) from generate_series(1,30000) g)))));
 begin
  perform lumen_commands.validate_support(jsonb_build_object('code','manual','events','[]'::jsonb,'format',1,'version','unknown',
   'copies',jsonb_build_array(jsonb_build_object('source','local','facts',
    (select jsonb_agg(jsonb_build_object('quest',g,'metric','solved','value',true)) from generate_series(1,30001) g)))));
  raise exception 'too many support facts accepted';
 exception when invalid_parameter_value then if sqlerrm<>'too many facts' then raise;end if;end;
 assert (select pg_get_constraintdef(c.oid) like '%6291456%' from pg_constraint c
  where c.conrelid='lumen_commands.support_captures'::regclass and c.conname='support_captures_bytes_check'),'support captures up to 6 MiB';
 -- A historical profile with a solved quest and no origin keeps the historical cohort.
 insert into lumen.profile_snapshots(user_id,payload) values(old,'{"solved":{"0":1},"badges":{}}');
 assert (select not (payload ? 'catalogueOrigin') from lumen.profile_snapshots where user_id=old),'no origin stamped on a played profile';
end $$;
