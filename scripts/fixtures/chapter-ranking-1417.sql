-- Disposable PostgreSQL only; synthetic players, rolled back. #1417: the ranking of a
-- chapter is the sum of the adventure totals of that chapter, read on demand, with the
-- places, ties, pages and response shape of the adventure ranking.
begin;
do $$
declare
 ids uuid[]:=array(select ('00000000-0000-4000-8000-0000014170'||lpad(g::text,2,'0'))::uuid from generate_series(1,6) g);
 r jsonb; page jsonb; before_rows bigint; before_groups bigint;
begin
 -- The rule of the catalogue ids.
 assert lumen_commands.chapter_of_adventure('base-real-sky')='chapter-01';
 assert lumen_commands.chapter_of_adventure('real-adventure-09')='chapter-01';
 assert lumen_commands.chapter_of_adventure('imaginary-adventure-10')='chapter-02';
 assert lumen_commands.chapter_of_adventure('expansion-c07-p03')='chapter-07';
 assert lumen_commands.chapter_of_adventure('adventure-unknown') is null;
 -- Every adventure the server ranks belongs to a chapter.
 assert not exists(select 1 from lumen_commands.ranking_groups where lumen_commands.chapter_of_adventure(adventure_id) is null and adventure_id !~ '974|1417|fixture|test|page'),
  'adventure with no chapter: '||(select string_agg(distinct adventure_id,',') from lumen_commands.ranking_groups where lumen_commands.chapter_of_adventure(adventure_id) is null);

 insert into auth.users(id) select unnest(ids);
 insert into lumen.profiles(user_id,nickname) select ids[g],'Chap1417_'||g from generate_series(1,6) g;
 insert into lumen_commands.ranking_groups(quest_id,constellation_id,adventure_id) values
  ('expansion-c09-p01-q1417a','c1417a','expansion-c09-p01'),('expansion-c09-p02-q1417b','c1417b','expansion-c09-p02'),
  ('expansion-c10-p01-q1417c','c1417c','expansion-c10-p01')
  on conflict (quest_id) do nothing;
 select count(*) into before_groups from lumen_commands.ranking_groups where lumen_commands.chapter_of_adventure(adventure_id)='chapter-09';
 delete from lumen_commands.ranking_adventure_totals where lumen_commands.chapter_of_adventure(adventure_id) in ('chapter-09','chapter-10');
 -- Player 1: 300+0, player 2: 100+200 (tie with 1), player 3: 250, player 4: 50+50,
 -- player 5: 10; player 6 only plays chapter X (not in chapter IX).
 insert into lumen_commands.ranking_adventure_totals(adventure_id,user_id,points,quests) values
  ('expansion-c09-p01',ids[1],300,3),
  ('expansion-c09-p01',ids[2],100,1),('expansion-c09-p02',ids[2],200,2),
  ('expansion-c09-p02',ids[3],250,3),
  ('expansion-c09-p01',ids[4],50,1),('expansion-c09-p02',ids[4],50,1),
  ('expansion-c09-p01',ids[5],10,1),
  ('expansion-c10-p01',ids[6],999,9);
 select count(*) into before_rows from lumen_commands.ranking_adventure_totals;

 perform set_config('request.jwt.claim.sub',ids[4]::text,true);
 r:=public.lumen_group_ranking('chapter','chapter-09');
 assert r->>'kind'='chapter' and (r->>'scoringVersion')::int=2,r::text;
 assert (r->>'participants')::int=5,'player 6 is not in chapter IX: '||r::text;
 assert (r->>'questTotal')::int=before_groups and (r->>'maxPoints')::int=before_groups*100,r::text;
 assert (r->'personal'->>'place')::int=4 and (r->'personal'->>'points')::int=100 and (r->'personal'->>'quests')::int=2,'sum of two adventures: '||r::text;
 assert jsonb_array_length(r->'top')=3,r::text;
 assert (r->'top'->0->>'place')::int=1 and (r->'top'->1->>'place')::int=1 and (r->'top'->2->>'place')::int=3,'ties share a rank: '||r::text;
 assert (r->'top'->0->>'points')::int=300 and (r->'top'->2->>'nickname')='Chap1417_3',r::text;
 assert jsonb_array_length(r->'rows')=0 and not (r->>'more')::boolean,r::text;

 page:=public.lumen_group_ranking('chapter','chapter-09',3,1);
 assert jsonb_array_length(page->'rows')=1 and (page->'rows'->0->>'mine')::boolean and (page->'rows'->0->>'place')::int=4,page::text;
 assert page->'personal'='null'::jsonb and jsonb_array_length(page->'top')=0 and (page->>'more')::boolean,page::text;
 page:=public.lumen_group_ranking('chapter','chapter-09',4,10);
 assert jsonb_array_length(page->'rows')=1 and not (page->>'more')::boolean and (page->'rows'->0->>'place')::int=5,page::text;

 -- A player with no points in the chapter has no place, never a fictitious one.
 perform set_config('request.jwt.claim.sub',ids[6]::text,true);
 r:=public.lumen_group_ranking('chapter','chapter-09');
 assert r->'personal'='null'::jsonb,'no rank without points: '||r::text;
 r:=public.lumen_group_ranking('chapter','chapter-10');
 assert (r->'personal'->>'place')::int=1 and (r->>'participants')::int=1,r::text;

 -- Adventure rankings unchanged, nothing written by a read.
 perform set_config('request.jwt.claim.sub',ids[2]::text,true);
 r:=public.lumen_group_ranking('adventure','expansion-c09-p02');
 assert (r->'personal'->>'place')::int=2 and (r->'personal'->>'points')::int=200,r::text;
 assert (select count(*) from lumen_commands.ranking_adventure_totals)=before_rows,'the read writes nothing';

 -- Unknown or malformed chapter: invalid parameter, like an unknown adventure.
 begin perform public.lumen_group_ranking('chapter','chapter-99'); assert false,'unknown chapter';
 exception when invalid_parameter_value then null; end;
 begin perform public.lumen_group_ranking('chapter','x'' or 1=1'); assert false,'malformed chapter';
 exception when invalid_parameter_value then null; end;
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_group_ranking('chapter','chapter-09'); assert false,'anonymous';
 exception when insufficient_privilege then null; end;
end $$;
-- Only signed-in sessions (including guest sessions) call it.
do $$begin
 assert not has_function_privilege('anon','public.lumen_group_ranking(text,text,integer,integer)','execute');
 assert has_function_privilege('authenticated','public.lumen_group_ranking(text,text,integer,integer)','execute');
 assert not has_function_privilege('authenticated','lumen_commands.chapter_of_adventure(text)','execute');
end $$;
rollback;
