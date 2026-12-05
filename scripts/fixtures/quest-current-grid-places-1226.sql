-- Disposable DB only: legacy projection may still include a previous grid.
begin;
do $$
declare
 a constant uuid := '00000000-0000-4000-8000-000012260601';
 b constant uuid := '00000000-0000-4000-8000-000012260602';
 c constant uuid := '00000000-0000-4000-8000-000012260603';
 d constant uuid := '00000000-0000-4000-8000-000012260604';
 constellation text; old_only text; ranked text; rev1 integer; rev2 integer; places jsonb; board jsonb;
 score_before jsonb; points_before jsonb;
begin
 select g.constellation_id into constellation
 from lumen_commands.ranking_groups g join lumen_commands.quest_rules q using (quest_id)
 where not exists (select 1 from lumen_commands.ranking_scores s where s.quest_id=g.quest_id)
 group by g.constellation_id having count(*)>=2 order by g.constellation_id limit 1;
 select min(quest_id),max(quest_id) into old_only,ranked from
 (select g.quest_id from lumen_commands.ranking_groups g join lumen_commands.quest_rules q using (quest_id)
   where g.constellation_id=constellation
     and not exists (select 1 from lumen_commands.ranking_scores s where s.quest_id=g.quest_id)
   order by g.quest_id limit 2) q;
 assert old_only is not null and old_only<>ranked, 'two untouched fixture quests';
 select grid_revision into rev1 from lumen_commands.quest_rules where quest_id=old_only;
 select grid_revision into rev2 from lumen_commands.quest_rules where quest_id=ranked;
 insert into auth.users(id) values(a),(b),(c),(d);
 insert into lumen.profiles(user_id,nickname,nickname_ready,ranking_opted_out)
 values(a,'R1226_a',true,false),(b,'R1226_b',true,false),(c,'R1226_c',true,false),(d,'R1226_d',true,true);
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
 values(a,'R1226_a',true),(b,'R1226_b',true),(c,'R1226_c',true),(d,'R1226_d',true)
 on conflict (user_id) do update set participating=true;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
 (a,old_only,case when rev1>0 then rev1-1 else rev1+1 end,33,0),
 (a,ranked,rev2,40,5),(b,ranked,rev2,44,0),(c,ranked,rev2,45,0),(d,ranked,rev2,20,0);
 -- Simulate a stale points projection left by a catalogue change.
 insert into lumen_commands.ranking_quest_points(quest_id,user_id,place,points)
 values (old_only,a,1,1),(ranked,a,1,1)
 on conflict (quest_id,user_id) do update set place=excluded.place,points=excluded.points;
 select jsonb_agg(to_jsonb(s) order by quest_id,user_id,grid_revision) into score_before
 from lumen_commands.ranking_scores s where s.quest_id in (old_only,ranked);
 select jsonb_agg(to_jsonb(s) order by quest_id,user_id) into points_before
 from lumen_commands.ranking_quest_points s where s.quest_id in (old_only,ranked);
 perform set_config('request.jwt.claim.sub',a::text,true);
 places:=public.lumen_my_quest_places(constellation);
 assert not places ? old_only, 'historical-only score must not have a place on the current grid';
 assert places->ranked='2'::jsonb, 'penalty, competing players, tie and opted-out player use the board rules';
 board:=public.lumen_competition_ranking('quest',ranked,rev2,null,'general',0,13);
 assert board#>'{personal,place}'=places->ranked, 'Mon ciel and the quest board agree';
 perform set_config('request.jwt.claim.sub',c::text,true);
 assert public.lumen_my_quest_places(constellation)->ranked='2'::jsonb, 'ties share a place';
 perform set_config('request.jwt.claim.sub',d::text,true);
 assert public.lumen_my_quest_places(constellation)='{}'::jsonb, 'opted-out caller gets no place';
 assert (select jsonb_agg(to_jsonb(s) order by quest_id,user_id,grid_revision)
         from lumen_commands.ranking_scores s where s.quest_id in (old_only,ranked))=score_before,'scores unchanged';
 assert (select jsonb_agg(to_jsonb(s) order by quest_id,user_id)
         from lumen_commands.ranking_quest_points s where s.quest_id in (old_only,ranked))=points_before,'historical points unchanged';
end $$;
rollback;
