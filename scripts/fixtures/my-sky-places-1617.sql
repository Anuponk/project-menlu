-- #1617: the grouped places are those of the rankings they announce. Synthetic players, rolled back.
begin;
do $$
declare
 ids uuid[]:=array(select ('00000000-0000-4000-8000-0000016170'||lpad(g::text,2,'0'))::uuid from generate_series(1,4) g);
 r jsonb; one record; direct jsonb; checked integer:=0;
begin
 insert into auth.users(id) select unnest(ids);
 insert into lumen.profiles(user_id,nickname) select ids[g],'Ciel1617_'||g from generate_series(1,4) g on conflict(user_id) do update set nickname=excluded.nickname;
 insert into lumen_commands.ranking_groups(quest_id,constellation_id,adventure_id) values
  ('expansion-c09-p01-q1617a','c1617a','expansion-c09-p01'),('expansion-c09-p02-q1617b','c1617b','expansion-c09-p02') on conflict(quest_id) do nothing;
 delete from lumen_commands.ranking_adventure_totals where lumen_commands.chapter_of_adventure(adventure_id)='chapter-09';
 insert into lumen_commands.ranking_adventure_totals(adventure_id,user_id,points,quests) values
  ('expansion-c09-p01',ids[1],300,3),('expansion-c09-p01',ids[2],100,1),('expansion-c09-p02',ids[2],200,2),('expansion-c09-p02',ids[3],250,3);
 insert into lumen_commands.ranking_constellation_totals(constellation_id,user_id,points,quests) values
  ('c1617a',ids[1],300,3),('c1617a',ids[2],100,1),('c1617b',ids[3],250,3);
 perform set_config('request.jwt.claim.sub',ids[2]::text,true),set_config('request.jwt.claims',json_build_object('sub',ids[2],'role','authenticated')::text,true);
 r:=public.lumen_my_sky_places();
 assert r->>'v'='1' and r->'places'->'expansion-c09-p01'='[2,2]' and r->'places'->'expansion-c09-p02'='[2,2]',r::text;
 assert r->'places'->'chapter-09'='[1,3]','equal points, equal place: '||(r->'places'->'chapter-09')::text;
 assert r->'places'->'c1617a'='[2,2]' and r->'places'->'c1617b'='[null,1]',r::text;
 -- The same numbers as each ranking, for every line of the answer.
 for one in select key id,value v from jsonb_each(r->'places') loop
  direct:=public.lumen_group_ranking(case when one.id ~ '^chapter-' then 'chapter' when lumen_commands.chapter_of_adventure(one.id) is not null then 'adventure' else 'constellation' end,one.id);
  assert (one.v->>0) is not distinct from (direct->'personal'->>'place') and one.v->>1=direct->>'participants',one.id||' '||one.v::text||' '||direct::text;
  checked:=checked+1;
 end loop;
 assert checked>=5;
 perform set_config('request.jwt.claim.sub',ids[4]::text,true),set_config('request.jwt.claims',json_build_object('sub',ids[4],'role','authenticated')::text,true);
 assert public.lumen_my_sky_places()->'places'->'chapter-09'='[null,3]','a player without a place';
 assert public.lumen_my_sky_places()::text !~ '0000016170|Ciel1617','no player in the answer';
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 begin perform public.lumen_my_sky_places(); assert false,'signed out'; exception when insufficient_privilege then null; end;
 assert has_function_privilege('authenticated','public.lumen_my_sky_places()','EXECUTE') and not has_function_privilege('anon','public.lumen_my_sky_places()','EXECUTE');
end $$;
rollback;
\echo 'my sky places 1617: ok'
