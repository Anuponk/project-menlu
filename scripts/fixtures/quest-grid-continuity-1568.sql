-- #1568 fixture, part 2, AFTER the migration (twice): quest 5 switches to revision 5 and
-- keeps its leaderboard. Everything below is rolled back; the seeded rows are removed at
-- the end. Needs quest-grid-continuity-1568-seed.sql before the migration.
begin;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000015680001';
 b constant uuid:='00000000-0000-4000-8000-000015680002';
 c constant uuid:='00000000-0000-4000-8000-000015680003';
 d constant uuid:='00000000-0000-4000-8000-000015680004';
 e constant uuid:='00000000-0000-4000-8000-000015680005';
 f constant uuid:='00000000-0000-4000-8000-000015680006';
 x constant uuid:='00000000-0000-4000-8000-000015680007';
 started timestamptz:=clock_timestamp()-interval '9 minutes';
 before jsonb; board jsonb; podium jsonb; res jsonb; line text; n integer; failed boolean;
 facts jsonb;
begin
 -- A. The switch: one value changed, nothing else.
 assert (select grid_revision from lumen_commands.quest_rules where quest_id='base-q005')=5,'quest 5 is on revision 5';
 assert (select count(*) from lumen_commands.quest_rules where quest_id in ('base-q004','base-q006') and grid_revision=1)=2,'quests 4 and 6 unchanged';
 assert (select jsonb_agg(to_jsonb(s) order by s.user_id,s.grid_revision) from lumen_commands.ranking_scores s where s.quest_id='base-q005')
   =(select value from public.fixture_1568_before where kind='scores'),'every exact score row kept, with its revision';
 assert (select jsonb_agg(to_jsonb(r) order by r.user_id,r.operation_id) from lumen_commands.legacy_receipts r
   where r.user_id::text like '00000000-0000-4000-8000-00001568%')=(select value from public.fixture_1568_before where kind='receipts'),
  'historical receipts byte for byte';
 assert coalesce((select jsonb_agg(jsonb_build_array(p.user_id,p.place,p.points) order by p.user_id)
   from lumen_commands.ranking_quest_points p where p.quest_id='base-q005'),'[]')=(select value from public.fixture_1568_before where kind='points'),
  'quest points unchanged by the switch';
 assert coalesce((select jsonb_agg(jsonb_build_array(t.adventure_id,t.user_id,t.points,t.quests) order by t.adventure_id,t.user_id)
   from lumen_commands.ranking_adventure_totals t where t.user_id::text like '00000000-0000-4000-8000-00001568%'),'[]')
   =(select value from public.fixture_1568_before where kind='totals'),'adventure totals unchanged by the switch';

 -- B. At the switch: same players, same times, same places, each marked « ancienne grille ».
 perform set_config('request.jwt.claim.sub',c::text,true);
 before:=(select value from public.fixture_1568_before where kind='board');
 board:=public.lumen_competition_ranking('quest','base-q005',5,null,'general',0,50);
 assert (select jsonb_agg(r-'previousGrid' order by (r->>'position')::integer) from jsonb_array_elements(board->'rows') r)
   =(select jsonb_agg(r order by (r->>'position')::integer) from jsonb_array_elements(before->'rows') r),'same rows as before the switch';
 assert board->'top'=(select jsonb_agg(r||'{"previousGrid":true}' order by (r->>'position')::integer) from jsonb_array_elements(before->'top') r),'same podium';
 assert (select bool_and(r->'previousGrid'='true'::jsonb) from jsonb_array_elements(board->'rows') r),'every kept time says where it comes from';
 assert board->'personal'=before->'personal'||'{"previousGrid":true}','the caller keeps their place and time';
 assert board->>'participants'=before->>'participants' and board->>'realParticipants'=before->>'realParticipants';
 podium:=public.lumen_ranking_board('base-q005',5);
 assert (select jsonb_agg(r->'nickname' order by (r->>'position')::integer) from jsonb_array_elements(podium->'top') r)
   ='["Q5_Alcor","Q5_Bellatrix","Q5_Capella"]','victory podium keeps the same three';
 assert (select bool_and(r->'previousGrid'='true'::jsonb) from jsonb_array_elements(podium->'top') r);
 assert public.lumen_my_quest_places('real-01')->'base-q005'='3','Mon ciel keeps the place';
 -- Other boards keep their bytes: no previousGrid key where it is false.
 n:=(select grid_revision from lumen_commands.quest_rules where quest_id='base-q004');
 assert not (public.lumen_competition_ranking('quest','base-q004',n,null,'general',0,50)::text like '%previousGrid%');
 assert not (public.lumen_ranking_board('base-q004',n)::text like '%previousGrid%');
 -- The replaced revision is not a leaderboard of its own any more.
 begin perform public.lumen_competition_ranking('quest','base-q005',1,null,'general',0,50); failed:=false;
 exception when invalid_parameter_value then failed:=true; end;
 assert failed,'revision 1 is read through the continuity leaderboard only';

 -- C. Personal records: read from both boards, never rewritten.
 assert public.lumen_get_official_records('base-q005',5)->'officialTimes'='{"1":50}','old save without officialTimes: its ranked revision-1 time';
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_get_official_records('base-q005',5)->'officialTimes'='{"1":30}','saved revision-1 record';
 assert (select payload#>'{performances,4,officialTimes}' from lumen.profile_snapshots where user_id=a)='{"1":30}','save untouched by the read';

 -- D. A ranked start authorised on revision 1 before the switch still finishes there.
 perform set_config('request.jwt.claim.sub',d::text,true);
 assert public.lumen_ranking_begin('q5-inflight','base-q005',1,
   (select started_at from lumen_commands.ranking_runs where operation_id='q5-inflight'))->'eligible'='true','idempotent old start';
 res:=public.lumen_ranking_finish('q5-inflight',0,0);
 assert res->>'status'='confirmed' and res->'improved'='true'::jsonb,'55 s on the old board improves 60 s: '||res::text;
 assert (select score from lumen_commands.ranking_scores where user_id=d and quest_id='base-q005' and grid_revision=1)=55;
 assert (select score from lumen_commands.ranking_scores where user_id=d and quest_id='base-q005' and grid_revision=0)=15,'revision 0 kept apart';

 -- E. An older client still online: a NEW start on revision 1 is kept, never ranked, never looping.
 res:=public.lumen_ranking_begin('q5-old-client','base-q005',1,started);
 assert res->'eligible'='false'::jsonb,'new old-board start is not eligible: '||res::text;
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome) values(d,'q5-old-client',
  jsonb_build_object('version',1,'operationId','q5-old-client','questId','base-q005','facts',jsonb_build_object('seconds',20,'assistanceUsed',false,
   'mistakeCommitted',false,'qualifying',true,'hintUsed',false,'challengeFailed',false,'qualifiedDay',to_char(started,'YYYY-MM-DD'),'qualifiedAt',started,
   'timing',jsonb_build_object('version',1,'gridRevision',1,'helpUses',jsonb_build_object('hint',0,'verify',0,'guided',0)))),'{}');
 res:=public.lumen_ranking_finish('q5-old-client',0,0);
 assert res->>'status'='ineligible','a terminal answer, so the client stops resending it';
 assert (select score from lumen_commands.ranking_scores where user_id=d and quest_id='base-q005' and grid_revision=1)=55,'no old-board time after the switch';
 begin perform public.lumen_ranking_begin('q5-unknown','base-q005',3,started); failed:=false;
 exception when invalid_parameter_value then failed:=true; end;
 assert failed,'an unknown revision is still refused';

 -- F. New results on revision 5 overtake naturally; one best time per player.
 for line in select unnest(array['5:q5-e:25','3:q5-c:35','2:q5-b:55','6:q5-f:70']) loop
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00001568000'||split_part(line,':',1),true);
  assert public.lumen_ranking_begin('gv5.'||split_part(line,':',2),'base-q005',5,started)->'eligible'='true'::jsonb;
  facts:=jsonb_build_object('seconds',split_part(line,':',3)::integer,'assistanceUsed',false,'mistakeCommitted',false,'qualifying',true,
   'hintUsed',false,'challengeFailed',false,'qualifiedDay',to_char(started,'YYYY-MM-DD'),'qualifiedAt',started,
   'timing',jsonb_build_object('version',1,'gridRevision',5,'helpUses',jsonb_build_object('hint',0,'verify',0,'guided',0)));
  insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome)
  values(auth.uid(),'gv5.'||split_part(line,':',2),jsonb_build_object('version',1,'operationId','gv5.'||split_part(line,':',2),'questId','base-q005','facts',facts),'{}');
  res:=public.lumen_ranking_finish('gv5.'||split_part(line,':',2),0,0);
  assert res->>'status'='confirmed',line||' '||res::text;
  if line like '2:%' then assert res->'improved'='false'::jsonb,'55 s does not beat the kept 40 s';
  else assert res->'improved'='true'::jsonb,line; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',c::text,true);
 board:=public.lumen_competition_ranking('quest','base-q005',5,null,'general',0,50);
 assert (select string_agg((r->>'nickname')||'='||(r->>'score')||'#'||(r->>'place')||case when r->'previousGrid'='true' then '*' else '' end,' '
   order by (r->>'position')::integer) from jsonb_array_elements(board->'rows') r)
   ='Q5_Enif=25#1 Q5_Alcor=30#2* Q5_Capella=35#3 Q5_Bellatrix=40#4* Q5_Deneb=55#5* Q5_Fomalhaut=70#6',
  'after new results (* = ancienne grille): '||(board->'rows')::text;
 assert (board->>'participants')::integer=6,'one row per player; the withdrawn player stays out';
 assert board#>'{personal,place}'='3' and not (board->'personal' ? 'previousGrid'),'the caller''s new time replaced the old one';
 assert public.lumen_my_quest_places('real-01')->'base-q005'='3';
 podium:=public.lumen_ranking_board('base-q005',5);
 assert (select string_agg((r->>'nickname')||case when r->'previousGrid'='true' then '*' else '' end,' ' order by (r->>'position')::integer)
   from jsonb_array_elements(podium->'top') r)='Q5_Enif Q5_Alcor* Q5_Capella','victory podium follows the same order';
 assert (select count(*) from lumen_commands.ranking_scores where quest_id='base-q005' and user_id in (b,c))=4,
  'exact records per revision stay distinguishable';

 -- G. Adventure and chapter points: the leaderboard place, one contribution per player.
 assert (select string_agg(p.user_id::text||'#'||p.place,' ' order by p.place,p.user_id)
   from lumen_commands.ranking_quest_points p where p.quest_id='base-q005' and p.user_id::text like '00000000-0000-4000-8000-00001568%')
   =e::text||'#1 '||a::text||'#2 '||c::text||'#3 '||b::text||'#4 '||d::text||'#5 '||f::text||'#6','points follow the continuity places';
 assert not exists(select 1 from lumen_commands.ranking_quest_points where quest_id='base-q005' and user_id=x);

 -- H. Legacy victory commands: each board with its own timing; old receipts replay unchanged.
 perform set_config('request.jwt.claim.sub',a::text,true);
 res:=lumen_commands.commit_legacy('q5-old-win',a,'base-q005',
  (select request->'facts' from lumen_commands.legacy_receipts where user_id=a and operation_id='q5-old-win'));
 assert res->'outcome'='{"firstCompletion":true,"stars":1}','an old receipt is returned as stored';
 facts:=jsonb_build_object('seconds',28,'assistanceUsed',false,'mistakeCommitted',false,'qualifying',true,'hintUsed',false,
  'challengeFailed',false,'qualifiedDay',to_char(started,'YYYY-MM-DD'),'qualifiedAt',started,
  'timing',jsonb_build_object('version',1,'gridRevision',1,'helpUses',jsonb_build_object('hint',0,'verify',0,'guided',0)));
 begin perform lumen_commands.commit_legacy('gv5.mislabelled',a,'base-q005',facts); failed:=false;
 exception when check_violation then failed:=true; end;
 assert failed,'a gv5 operation with revision-1 timing is refused';
 begin perform lumen_commands.commit_legacy('plain-new-timing',a,'base-q005',jsonb_set(facts,'{timing,gridRevision}','5')); failed:=false;
 exception when check_violation then failed:=true; end;
 assert failed,'revision-5 timing without its gv5 marker is refused';
end $$;
\echo '#1568 after the switch and four new results:'
select r->>'position' as position,r->>'place' as place,r->>'nickname' as player,r->>'score' as seconds,
 coalesce(r->>'previousGrid','false') as previous_grid
 from jsonb_array_elements(public.lumen_competition_ranking('quest','base-q005',5,null,'general',0,50)->'rows') r order by (r->>'position')::integer;
rollback;

-- I. Rollback rehearsal: the documented SQL puts revision 1 back, nothing is lost.
begin;
-- docs/GRID_CATALOG.md#quête-5-continuité-du-classement-1568 (rollback), verbatim:
update lumen_commands.quest_rules set grid_revision=1 where quest_id='base-q005' and grid_revision=5;
select lumen_commands.ranking_refresh_quest('base-q005');
do $$
declare board jsonb; before jsonb:=(select value from public.fixture_1568_before where kind='board');
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000015680003',true);
 board:=public.lumen_competition_ranking('quest','base-q005',1,null,'general',0,50);
 assert board->'rows'=before->'rows','after the rollback, the revision-1 leaderboard is the original one';
 assert not (board::text like '%previousGrid%');
 assert (select jsonb_agg(to_jsonb(s) order by s.user_id,s.grid_revision) from lumen_commands.ranking_scores s where s.quest_id='base-q005')
   =(select value from public.fixture_1568_before where kind='scores'),'no score row touched';
 assert coalesce((select jsonb_agg(jsonb_build_array(p.user_id,p.place,p.points) order by p.user_id)
   from lumen_commands.ranking_quest_points p where p.quest_id='base-q005'),'[]')=(select value from public.fixture_1568_before where kind='points'),
  'points back to their original values';
end $$;
commit;
-- Applying the migration again re-activates the same continuity (idempotent switch).
\i supabase/migrations/20261230120000_quest5_grid_continuity_1568.sql
do $$ begin
 assert (select grid_revision from lumen_commands.quest_rules where quest_id='base-q005')=5,'re-activation after a rollback';
end $$;
-- Remove the seeded rows and the snapshot table.
begin;
delete from lumen.profile_snapshots where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from lumen_commands.legacy_receipts where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from lumen_commands.ranking_runs where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from lumen_commands.ranking_scores where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from lumen_commands.ranking_members where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from lumen.profiles where user_id::text like '00000000-0000-4000-8000-00001568%';
delete from auth.users where id::text like '00000000-0000-4000-8000-00001568%';
drop table public.fixture_1568_before;
commit;
\echo 'quest grid continuity #1568: ok'
