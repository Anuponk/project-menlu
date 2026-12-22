-- #1413: podium moves on the adventure and the chapter: entering and moving up (the player
-- who has just played included), moving down and leaving, ties sharing a place, nothing
-- for a refusal or a guest, nothing from a read. Real ranking_finish; rolled back.
begin;
create function pg_temp.podium_user(uid uuid,guest boolean default false) returns void language sql as $$
 select set_config('request.jwt.claim.sub',uid::text,true),
        set_config('request.jwt.claims',json_build_object('sub',uid,'role','authenticated','is_anonymous',guest)::text,true)
$$;
create function pg_temp.podium_win(uid uuid,op text,q text,rev integer,raw integer) returns jsonb language plpgsql as $$
declare stamp timestamptz:=clock_timestamp()-interval '1 minute';
begin
 perform pg_temp.podium_user(uid);
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,eligible)
 values(uid,op,q,rev,stamp,true);
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome)
 values(uid,op,jsonb_build_object('questId',q,'facts',jsonb_build_object(
   'qualifiedAt',stamp,'qualifying',true,'seconds',raw,'hintUsed',false,'assistanceUsed',false)),'{}');
 return public.lumen_ranking_finish(op,0,0);
end $$;
create function pg_temp.moves(uid uuid,s text) returns text language sql as $$
 select coalesce(string_agg(group_id||':'||old_tier||'>'||new_tier,',' order by id),'')
 from lumen_commands.podium_moves where user_id=uid and scope=s
  and id>coalesce(nullif(current_setting('fixture.mark',true),'')::bigint,0)
$$;
create function pg_temp.mark() returns void language sql as $$
 select set_config('fixture.mark',coalesce((select max(id) from lumen_commands.podium_moves),0)::text,true)
$$;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000000141301';
 b constant uuid:='00000000-0000-4000-8000-000000141302';
 c constant uuid:='00000000-0000-4000-8000-000000141303';
 d constant uuid:='00000000-0000-4000-8000-000000141304';
 e constant uuid:='00000000-0000-4000-8000-000000141305';
 q1 constant text:='base-q001'; q2 constant text:='base-q002';
 v1 integer; v2 integer; r jsonb; n bigint;
begin
 select grid_revision into strict v1 from lumen_commands.quest_rules where quest_id=q1;
 select grid_revision into strict v2 from lumen_commands.quest_rules where quest_id=q2;
 -- Two adventures of one chapter that no other fixture uses.
 update lumen_commands.ranking_groups set adventure_id='expansion-c09-p05' where quest_id=q1;
 update lumen_commands.ranking_groups set adventure_id='expansion-c09-p06' where quest_id=q2;
 delete from lumen_commands.ranking_scores where quest_id in (q1,q2);
 delete from lumen_commands.ranking_adventure_totals where lumen_commands.chapter_of_adventure(adventure_id)='chapter-09';
 delete from lumen_commands.podium_moves;
 insert into auth.users(id) values(a),(b),(c),(d),(e) on conflict do nothing;
 insert into lumen.profiles(user_id,nickname) values(a,'Lierre1413'),(b,'Aster1413'),(c,'Ronce1413'),(d,'Ciel1413'),(e,'Off1413')
 on conflict(user_id) do update set nickname=excluded.nickname;
 insert into lumen_commands.ranking_members(user_id,nickname,participating) values
 (a,'Lierre1413',true),(b,'Aster1413',true),(c,'Ronce1413',true),(d,'Ciel1413',true),(e,'Off1413',true)
 on conflict(user_id) do update set nickname=excluded.nickname,participating=true;
 -- e has turned the alerts off: it never receives a move.
 insert into lumen_commands.adventure_podium_preferences(user_id,enabled) values(e,false)
 on conflict(user_id) do update set enabled=false;
 -- Podium of q1: a 1st, b 2nd, c 3rd; e 4th.
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
 (a,q1,v1,10,0),(b,q1,v1,20,0),(c,q1,v1,30,0),(e,q1,v1,40,0);
 perform lumen_commands.ranking_refresh_quest(q1);
 assert not exists(select 1 from lumen_commands.podium_moves),'a refresh outside a command is silent';

 -- d enters first: d 4>1 (the player who played), a 1>2, b 2>3, c 3>4, on both scopes.
 assert pg_temp.podium_win(d,'1413-enter',q1,v1,5)->>'status'='confirmed';
 assert pg_temp.moves(d,'adventure')='expansion-c09-p05:4>1',pg_temp.moves(d,'adventure');
 assert pg_temp.moves(a,'adventure')='expansion-c09-p05:1>2',pg_temp.moves(a,'adventure');
 assert pg_temp.moves(b,'adventure')='expansion-c09-p05:2>3';
 assert pg_temp.moves(c,'adventure')='expansion-c09-p05:3>4';
 assert pg_temp.moves(d,'chapter')='chapter-09:4>1' and pg_temp.moves(a,'chapter')='chapter-09:1>2'
    and pg_temp.moves(c,'chapter')='chapter-09:3>4','chapter: '||pg_temp.moves(c,'chapter');
 assert not exists(select 1 from lumen_commands.podium_moves where user_id=e),'off: nothing';
 -- Replaying the same command adds nothing.
 select count(*) into n from lumen_commands.podium_moves;
 perform public.lumen_ranking_finish('1413-enter',0,0);
 assert (select count(*) from lumen_commands.podium_moves)=n,'no replay';

 -- c wins the other adventure alone: enters its podium, and moves on the chapter only
 -- if its chapter total now beats someone (no adventure move for the others there).
 perform pg_temp.mark();
 assert pg_temp.podium_win(c,'1413-other',q2,v2,8)->>'status'='confirmed';
 assert pg_temp.moves(c,'adventure')='expansion-c09-p06:4>1',pg_temp.moves(c,'adventure');
 assert pg_temp.moves(a,'adventure')='' and pg_temp.moves(d,'adventure')='','no move on an untouched adventure';
 r:=lumen_commands.podium_board('chapter','chapter-09');
 assert pg_temp.moves(c,'chapter')=case when (select place from jsonb_to_recordset(r) x(uid uuid,place integer) where uid=c)<=3
   then 'chapter-09:4>'||(select place from jsonb_to_recordset(r) x(uid uuid,place integer) where uid=c) else '' end,
   'chapter move follows the chapter totals: '||pg_temp.moves(c,'chapter')||' '||r::text;

 -- Ties share a place: someone tying the leader moves up to 1st, the leader does not move.
 perform pg_temp.mark();
 perform lumen_commands.adventure_podium_begin(q1);
 update lumen_commands.ranking_scores set seconds=5 where user_id=a and quest_id=q1;
 perform lumen_commands.adventure_podium_finish(true);
 assert pg_temp.moves(a,'adventure')='expansion-c09-p05:2>1',pg_temp.moves(a,'adventure');
 assert pg_temp.moves(d,'adventure')='','a tie keeps the leader in place';

 -- The read: newest first, both scopes, places 1 to 3 or null outside, no identifiers.
 perform pg_temp.podium_user(c);
 r:=public.lumen_adventure_podium_v1(c);
 assert (r->>'enabled')::boolean and jsonb_array_length(r->'events')>=1,r::text;
 assert r#>>'{events,0,id}' like 'm%' and r#>>'{events,0,scope}' in ('adventure','chapter'),r::text;
 assert exists(select 1 from jsonb_array_elements(r->'events') x where x->>'scope'='chapter' or x->>'adventureId'='expansion-c09-p06'),r::text;
 assert r::text not like '%00000000-%','no account identifier exposed';
 perform pg_temp.podium_user(d);
 r:=public.lumen_adventure_podium_v1(d);
 assert exists(select 1 from jsonb_array_elements(r->'events') x where x->>'chapterId'='chapter-09' and x->>'newPlace'='1' and x->'oldPlace'='null'::jsonb),r::text;
 select count(*) into n from lumen_commands.podium_moves;
 perform public.lumen_adventure_podium_v1(d);
 assert (select count(*) from lumen_commands.podium_moves)=n,'a read writes nothing';
 -- Turning alerts off clears the moves too.
 perform public.lumen_adventure_podium_v1(d,false);
 assert not exists(select 1 from lumen_commands.podium_moves where user_id=d);
 assert public.lumen_adventure_podium_v1(d)='{"enabled":false,"events":[]}';
 -- A guest receives nothing.
 update auth.users set is_anonymous=true where id=b;
 perform pg_temp.mark();
 assert pg_temp.podium_win(c,'1413-guest',q1,v1,1)->>'status'='confirmed';
 assert not exists(select 1 from lumen_commands.podium_moves where user_id in (b,d,e) and id>current_setting('fixture.mark')::bigint),'no move for a guest or a refusal';
 assert exists(select 1 from lumen_commands.podium_moves where user_id=c and scope='adventure' and new_tier=1 and id>current_setting('fixture.mark')::bigint),'the winner still hears it: '||pg_temp.moves(c,'adventure');
 -- Bounded: 20 moves per player at most.
 for i in 1..25 loop
  insert into lumen_commands.podium_moves(user_id,scope,group_id,old_tier,new_tier) values(a,'adventure','x',2,1);
 end loop;
 perform lumen_commands.podium_record_moves('adventure','expansion-c09-p05','[{"uid":"00000000-0000-4000-8000-000000141301","place":3}]');
 assert (select count(*) from lumen_commands.podium_moves where user_id=a)<=20,'bounded per player';
 assert not has_table_privilege('authenticated','lumen_commands.podium_moves','select');
 assert not has_function_privilege('authenticated','lumen_commands.podium_record_moves(text,text,jsonb)','execute');
 assert not has_function_privilege('authenticated','lumen_commands.podium_board(text,text)','execute');
 assert exists(select 1 from lumen_privacy.policy() where rel='podium_moves' and action='delete'),'erasure covers the moves';
end $$;
rollback;
