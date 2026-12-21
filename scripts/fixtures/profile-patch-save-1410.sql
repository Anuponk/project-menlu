-- #1410 : sauvegarde par différences. Identités jetables ; tout est annulé à la fin.
begin;
create function pg_temp.sha(p jsonb) returns text language sql as $$select encode(sha256(convert_to(p::text,'UTF8')),'hex')$$;
do $$
declare uid uuid:=gen_random_uuid();other uuid:=gen_random_uuid();base jsonb;next jsonb;r jsonb;patch jsonb;bad jsonb;
begin
 insert into auth.users(id) values(uid),(other);
 perform set_config('request.jwt.claim.sub',uid::text,true);
 insert into lumen.profile_snapshots(user_id,payload) values(uid,'{"xp":0,"shards":0,"solved":{},"badges":{},"stars":{"a":1,"b":1},"challenges":{},"performances":{},"canonicalQuestState":{},"old":1}');
 select payload into base from lumen.profile_snapshots where user_id=uid;
 next:=jsonb_set(jsonb_set(base-'old','{xp}','5'),'{stars}','{"a":2,"c":1}');
 patch:=lumen_commands.profile_delta(next,base);
 assert jsonb_array_length(patch)=5,'only the changed entries: '||patch::text;
 r:=public.lumen_cas_profile_patch(repeat('0',64),patch,pg_temp.sha(next),uid);
 assert r='{"version":1,"matched":false,"rebuilt":false,"applied":false}'::jsonb,'another server version is a mismatch';
 r:=public.lumen_cas_profile_patch(pg_temp.sha(base),patch,repeat('0',64),uid);
 assert r='{"version":1,"matched":true,"rebuilt":false,"applied":false}'::jsonb,'an unexpected result is never written';
 assert (select payload=base from lumen.profile_snapshots where user_id=uid),'nothing written so far';
 r:=public.lumen_cas_profile_patch(pg_temp.sha(base),patch,pg_temp.sha(next),uid);
 assert r='{"version":1,"matched":true,"rebuilt":true,"applied":true}'::jsonb,r::text;
 assert (select payload=next from lumen.profile_snapshots where user_id=uid),'exactly the wanted profile';
 r:=public.lumen_cas_profile_patch(pg_temp.sha(base),patch,pg_temp.sha(next),uid);
 assert r->>'matched'='false','a replay after the write changes nothing';
 for bad in select * from jsonb_array_elements('[{},[],[1],[{"op":"set","path":["xp"]}],[{"op":"move","path":["xp"],"value":1}],[{"op":"set","path":[],"value":1}],[{"op":"set","path":["a","b","c"],"value":1}],[{"op":"set","path":[1],"value":1}]]') loop
  begin
   perform public.lumen_cas_profile_patch(pg_temp.sha(next),bad,pg_temp.sha(next),uid);raise exception 'patch accepted: %',bad;
  exception when invalid_parameter_value then null;end;
 end loop;
 -- Les contrôles habituels s'appliquent au profil reconstruit.
 begin
  perform public.lumen_cas_profile_patch(pg_temp.sha(next),'[{"op":"set","path":["solved"],"value":1}]',pg_temp.sha(next||'{"solved":1}'),uid);
  raise exception 'invalid profile accepted';
 exception when raise_exception then if sqlerrm<>'invalid Lumen profile' then raise;end if;end;
 begin
  perform public.lumen_cas_profile_patch(pg_temp.sha(next),jsonb_build_array(jsonb_build_object('op','set','path','["canonicalQuestState","q"]'::jsonb,'value','{"runPerformance":{"bestTime":1}}'::jsonb)),
   pg_temp.sha(jsonb_set(next,'{canonicalQuestState,q}','{"runPerformance":{"bestTime":1}}')),uid);
  raise exception 'run without authority accepted';
 exception when check_violation then assert sqlerrm='quest run authority missing',sqlerrm;end;
 begin
  perform public.lumen_cas_profile_patch(pg_temp.sha(next),patch,pg_temp.sha(next),other);raise exception 'other account accepted';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform public.lumen_cas_profile_patch(pg_temp.sha(next),patch,pg_temp.sha(next),uid);raise exception 'anonymous accepted';
 exception when insufficient_privilege then null;end;
 assert not has_function_privilege('anon','public.lumen_cas_profile_patch(text,jsonb,text,uuid)','execute')
  and has_function_privilege('authenticated','public.lumen_cas_profile_patch(text,jsonb,text,uuid)','execute');
end $$;
-- Fuseaux : seul « Europe/Paris » évite la relecture du catalogue ; tout autre nom garde
-- la vérification complète.
do $$
declare f text;
begin
 foreach f in array array['lumen_commands.daily_push_v1(uuid,text,uuid,integer,boolean,jsonb,text,text)','lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)'] loop
  assert position('case when p_timezone=''Europe/Paris'' then false else not exists(select 1 from pg_catalog.pg_timezone_names' in pg_get_functiondef(f::regprocedure))>0,f;
 end loop;
end $$;
rollback;
