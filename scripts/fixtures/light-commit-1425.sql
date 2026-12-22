-- Disposable PostgreSQL only; invented accounts, rolled back. #1425: the light commands run
-- the same command and answer without the profile: receipt, digest of the stored profile,
-- and the changed entries only when the client proved its base.
begin;
create function pg_temp.apply_patch(base jsonb,patch jsonb) returns jsonb language plpgsql as $$
declare step jsonb; out jsonb:=base;
begin
 for step in select * from jsonb_array_elements(patch) loop
  if jsonb_array_length(step->'path')=1 then
   out:=case when step->>'op'='remove' then out-(step->'path'->>0) else jsonb_set(out,array[step->'path'->>0],step->'value',true) end;
  else
   if jsonb_typeof(out->(step->'path'->>0)) is distinct from 'object' then out:=jsonb_set(out,array[step->'path'->>0],'{}',true);end if;
   out:=case when step->>'op'='remove' then out#-array[step->'path'->>0,step->'path'->>1]
        else jsonb_set(out,array[step->'path'->>0,step->'path'->>1],step->'value',true) end;
  end if;
 end loop;
 return out;
end $$;
create function pg_temp.sha(p jsonb) returns text language sql as $$ select encode(sha256(convert_to(p::text,'UTF8')),'hex') $$;
do $test$
declare u uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); q text; ql text; f jsonb; r jsonb; r1 jsonb; before jsonb; after jsonb; denied boolean;
begin
 insert into auth.users values(u),(other);
 select quest_id into q from lumen_commands.quest_rules where grid_revision=0 and legacy_index is null order by quest_id limit 1;
 select quest_id into ql from lumen_commands.quest_rules where grid_revision=0 and legacy_index is not null order by quest_id limit 1;
 assert q is not null and ql is not null;
 insert into lumen.profile_snapshots(user_id,payload) values(u,'{"solved":{},"badges":{},"stars":{},"performances":{},"challenges":{},"canonicalQuestState":{},"xp":0,"shards":7,"future":true}');
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.lumen_commit_wallet_command('wallet-establish-v1',u,'{"kind":"establish"}');
 f:=jsonb_build_object('seconds',150,'assistanceUsed',false,'hintUsed',false,'mistakeCommitted',false,'qualifying',false,'challengeFailed',true,'qualifiedDay','2026-12-22','qualifiedAt','2026-12-22T10:00:00Z');

 -- Proved base: one small answer, the patch rebuilds exactly the stored profile.
 select payload into before from lumen.profile_snapshots where user_id=u;
 r:=public.lumen_commit_quest_command('light-1425',u,q,f,pg_temp.sha(before));
 select payload into after from lumen.profile_snapshots where user_id=u;
 assert r->>'version'='2' and not r ? 'profile',r::text;
 assert r->>'sha256'=pg_temp.sha(after),'digest of the stored profile';
 assert pg_temp.apply_patch(before,r->'patch')=after,'patch rebuilds the stored profile: '||(r->'patch')::text;
 assert jsonb_array_length(r->'patch')>0 and octet_length(r::text)<octet_length(after::text)+4000,'small answer';
 -- Same receipt as the v1 command for the same operation (idempotent replay).
 r1:=public.lumen_commit_quest_command('light-1425',u,q,f);
 assert r1->'request'=r->'request' and r1->'outcome'=r->'outcome' and r1->'recordedAt'=r->'recordedAt','same receipt';
 assert r1->'profile'=after,'v1 still answers with the profile';
 -- A light replay of the same operation changes nothing: empty patch.
 r:=public.lumen_commit_quest_command('light-1425',u,q,f,pg_temp.sha(after));
 assert r->'patch'='[]'::jsonb and r->>'sha256'=pg_temp.sha(after),r::text;
 -- Unproved or absent base: no patch, the client reads as before.
 r:=public.lumen_commit_quest_command('light-1425',u,q,f,repeat('0',64));
 assert r->'patch'='null'::jsonb and r->>'sha256'=pg_temp.sha(after),r::text;
 r:=public.lumen_commit_quest_command('light-1425',u,q,f,null);
 assert r->'patch'='null'::jsonb,r::text;
 -- The historical command too.
 select payload into before from lumen.profile_snapshots where user_id=u;
 r:=public.lumen_commit_legacy_command('light-legacy-1425',u,ql,f,pg_temp.sha(before));
 select payload into after from lumen.profile_snapshots where user_id=u;
 assert r->>'version'='2' and r->'request'->>'questId'=ql and pg_temp.apply_patch(before,r->'patch')=after,r::text;
 -- Refusals keep their codes.
 denied:=false;begin perform public.lumen_commit_quest_command('light-x',other,q,f,null);exception when insufficient_privilege then denied:=true;end;
 assert denied,'other account';
 denied:=false;begin perform public.lumen_commit_quest_command('light-y',u,q,f,'not-a-digest');exception when invalid_parameter_value then denied:=true;end;
 assert denied,'malformed digest';
 denied:=false;begin perform public.lumen_commit_quest_command('light-1425',u,q,jsonb_set(f,'{seconds}','99'),null);exception when invalid_parameter_value then denied:=true;end;
 assert denied,'changed facts for the same operation are refused as before';
end $test$;
do $$begin
 assert has_function_privilege('authenticated','public.lumen_commit_quest_command(text,uuid,text,jsonb,text)','execute');
 assert not has_function_privilege('anon','public.lumen_commit_quest_command(text,uuid,text,jsonb,text)','execute');
 assert not has_function_privilege('anon','public.lumen_commit_legacy_command(text,uuid,text,jsonb,text)','execute');
end $$;
rollback;
