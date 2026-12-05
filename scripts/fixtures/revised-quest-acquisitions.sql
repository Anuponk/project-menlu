-- Disposable DB only: score, points and saved badges must retain their bytes.
begin;
do $$
declare
 a constant uuid := '00000000-0000-4000-8000-000012260601';
 b constant uuid := '00000000-0000-4000-8000-000012260602';
 c constant uuid := '00000000-0000-4000-8000-000012260603';
 d constant uuid := '00000000-0000-4000-8000-000012260604';
 q text; active integer; previous integer; constellation text; n integer; tested integer:=0;
 places jsonb; board jsonb; finish_board jsonb; frozen_scores jsonb; frozen_points jsonb; result jsonb; started timestamptz:=clock_timestamp()-interval '2 minutes';
begin
 -- In CI the production activation has not necessarily been loaded; change
 -- only the revision metadata in this rolled-back fixture, not real data.
 update lumen_commands.quest_rules set grid_revision=case when quest_id ~ '^pack-real-adventure-09-q(07[1-9]|080)$' then 3 else 4 end
 where lumen_commands.petite_ourse_previous_grid(quest_id,3) is not null
    or lumen_commands.petite_ourse_previous_grid(quest_id,4) is not null;
 select count(*) into n from lumen_commands.quest_rules
 where lumen_commands.petite_ourse_previous_grid(quest_id,grid_revision) is not null;
 assert n=26, 'the two audited lots have 26 quests';
 insert into auth.users(id) values(a),(b),(c),(d);
 insert into lumen.profiles(user_id,nickname,nickname_ready,ranking_opted_out)
 values(a,'R1226_a',true,false),(b,'R1226_b',true,false),(c,'R1226_c',true,false),(d,'R1226_d',true,true);
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
 values(a,'R1226_a',true),(b,'R1226_b',true),(c,'R1226_c',true),(d,'R1226_d',true)
 on conflict (user_id) do update set participating=true;
 for q,active,previous,constellation in
  select r.quest_id,r.grid_revision,lumen_commands.petite_ourse_previous_grid(r.quest_id,r.grid_revision),g.constellation_id
  from lumen_commands.quest_rules r join lumen_commands.ranking_groups g using(quest_id)
  where r.quest_id in ('pack-real-adventure-09-q076','base-q022','pack-real-adventure-09-q031')
 loop
  tested:=tested+1;
  insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
   (a,q,previous,33,0),(b,q,active,35,0),(c,q,previous,28,5),(d,q,previous,10,0),
   (b,q,1,1,0); -- unrelated revision never migrates into this leaderboard
  insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,eligible)
  values(a,'acquisitions-slower-'||tested,q,active,started,true),
        (a,'acquisitions-faster-'||tested,q,active,started,true);
  insert into lumen_commands.canonical_receipts(user_id,operation_id,request,outcome)
  select a,'acquisitions-'||x.tag||'-'||tested,
    jsonb_build_object('questId',q,'facts',jsonb_build_object('qualifiedAt',started,'seconds',x.seconds,
     'qualifying',true,'assistanceUsed',false,'hintUsed',false)), '{}'::jsonb
  from (values('slower',60),('faster',31)) x(tag,seconds);
  perform set_config('request.jwt.claim.sub',a::text,true);
  result:=public.lumen_ranking_finish('acquisitions-slower-'||tested,0,0);
  assert result->>'status'='confirmed' and result->'improved'='false'::jsonb,
    'first replay is recorded on its own grid without claiming a slower result as an improvement';
  assert (select score from lumen_commands.ranking_scores where user_id=a and quest_id=q and grid_revision=active)=60;
  select jsonb_agg(to_jsonb(s) order by user_id,grid_revision) into frozen_scores
   from lumen_commands.ranking_scores s where s.quest_id=q;
  select jsonb_agg(to_jsonb(s) order by user_id) into frozen_points
   from lumen_commands.ranking_quest_points s where s.quest_id=q;
  perform set_config('request.jwt.claim.sub',a::text,true);
  board:=public.lumen_competition_ranking('quest',q,active,null,'general',0,13);
  finish_board:=public.lumen_ranking_board(q,active);
  places:=public.lumen_my_quest_places(constellation);
  assert board#>'{personal,score}'='33'::jsonb,'worse replay must not replace the old competitive score';
  assert (board->>'realParticipants')::integer=3,'one result per eligible player';
  assert public.lumen_get_official_records(q,active)#>array['officialTimes',previous::text]='33'::jsonb,
    'an audited historical score is visible even with no saved officialTimes';
  assert public.lumen_my_revised_quest_stats(constellation)#>array['records',q,previous::text]='33'::jsonb,
    'the same record is available on Mon ciel without redoing the quest';
  assert board#>'{personal,place}'='1'::jsonb and places->q='1'::jsonb
    and finish_board#>'{personal,place}'='1'::jsonb,'all three screens share the inherited rank';
  assert (select count(*)=2 from jsonb_array_elements(board->'rows') x where x->'place'='1'::jsonb),
    'ties use score including penalties';
  perform set_config('request.jwt.claim.sub',c::text,true);
  assert public.lumen_my_quest_places(constellation)->q='1'::jsonb,'a player with only an old result is ranked';
  perform set_config('request.jwt.claim.sub',d::text,true);
  assert public.lumen_my_quest_places(constellation)->q is null,'excluded account has no personal rank';
  assert (select jsonb_agg(to_jsonb(s) order by user_id,grid_revision)
    from lumen_commands.ranking_scores s where s.quest_id=q)=frozen_scores,'score rows unchanged';
  assert (select jsonb_agg(to_jsonb(s) order by user_id)
    from lumen_commands.ranking_quest_points s where s.quest_id=q) is not distinct from frozen_points,
    'historical points untouched by reads';
  -- A better replay is allowed to improve the same standing.
  perform set_config('request.jwt.claim.sub',a::text,true);
  result:=public.lumen_ranking_finish('acquisitions-faster-'||tested,0,0);
  assert result->>'status'='confirmed' and result->'improved'='true'::jsonb;
  assert public.lumen_competition_ranking('quest',q,active,null,'general',0,13)#>'{personal,score}'='31'::jsonb,
    'improvement on the new grid moves the same leaderboard entry';
  assert (select count(*) from lumen_commands.ranking_scores where user_id=a and quest_id=q)=2,
    'exact grid provenance is preserved';
 end loop;
 assert tested=3,'Petite Ourse, numeric legacy and revised canonical are all covered';
end $$;
rollback;
