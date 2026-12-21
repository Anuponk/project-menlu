-- #1388, default on: same confirmed transitions without any prior choice, a refusal that
-- holds, and nothing stored for a guest. Real ranking_finish only; rollback all fixtures.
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
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000000138801';
 b constant uuid:='00000000-0000-4000-8000-000000138802';
 c constant uuid:='00000000-0000-4000-8000-000000138803';
 d constant uuid:='00000000-0000-4000-8000-000000138804';
 q constant text:='base-q001';
 v integer;
 opt jsonb;
 denied boolean;
begin
 select grid_revision into strict v from lumen_commands.quest_rules where quest_id=q;
 update lumen_commands.ranking_groups set adventure_id='fixture-1388' where quest_id=q;
 insert into auth.users(id) values(a),(b),(c),(d);
 insert into lumen.profiles(user_id,nickname) values(a,'Lierre1388'),(b,'Aster1388'),(c,'Ronce1388'),(d,'Ciel1388')
 on conflict(user_id) do update set nickname=excluded.nickname;
 insert into lumen_commands.ranking_members(user_id,nickname,participating) values
 (a,'Lierre1388',true),(b,'Aster1388',true),(c,'Ronce1388',true),(d,'Ciel1388',true)
 on conflict(user_id) do update set nickname=excluded.nickname,participating=true;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
 (a,q,v,10,0),(b,q,v,20,0),(c,q,v,30,0),(d,q,v,40,0);
 perform pg_temp.podium_user(c);
 assert public.lumen_adventure_podium_v1(c)='{"enabled":true,"events":[]}', 'on by default';
 assert not exists(select 1 from lumen_commands.adventure_podium_preferences where user_id in (a,b,c,d)),
  'the default needs no row and a read writes none';
 -- Ties share 3rd place. An identical read/refresh cannot replay an event.
 assert pg_temp.podium_win(d,'1388-tie',q,v,30)->>'status'='confirmed';
 assert not exists(select 1 from lumen_commands.adventure_podium_alerts);
 assert pg_temp.podium_win(d,'1388-exit',q,v,5)->>'status'='confirmed';
 perform public.lumen_ranking_finish('1388-exit',0,0);
 perform lumen_commands.ranking_refresh_quest(q);
 assert (select count(*) from lumen_commands.adventure_podium_alerts where user_id=c)=1,'3rd to 4th, exactly once';
 assert (select new_tier from lumen_commands.adventure_podium_alerts where user_id=a)=2,'1st to 2nd';
 assert (select new_tier from lumen_commands.adventure_podium_alerts where user_id=b)=3,'2nd to 3rd';
 assert (select new_tier from lumen_commands.adventure_podium_alerts where user_id=c)=4,'off podium';
 denied:=false;
 begin perform public.lumen_adventure_podium_v1(c); exception when insufficient_privilege then denied:=true;end;
 assert denied,'no cross-account read or change';
 -- A recalculation/import creates no message. After getting back on the podium,
 -- a fresh confirmed result can displace the player again.
 update lumen_commands.ranking_scores set seconds=40 where user_id=d and quest_id=q;
 assert (select count(*) from lumen_commands.adventure_podium_alerts)=3;
 update lumen_commands.ranking_scores set seconds=6 where user_id=d and quest_id=q;
 assert (select count(*) from lumen_commands.adventure_podium_alerts)=3,'an administrative demotion is silent';
 update lumen_commands.ranking_scores set seconds=40 where user_id=d and quest_id=q;
 -- Two updates in the confirmed command must compare its final result with its
 -- initial rank. No intermediate 1 -> 2 notice for a direct 1 -> 3.
 perform lumen_commands.adventure_podium_begin(q);
 update lumen_commands.ranking_scores set seconds=5 where user_id=b and quest_id=q;
 update lumen_commands.ranking_scores set seconds=7 where user_id=d and quest_id=q;
 perform lumen_commands.adventure_podium_finish(true);
 assert (select array_agg(new_tier order by id) from lumen_commands.adventure_podium_alerts where user_id=a)
        =array[2,3]::smallint[],'direct first to third adds exactly one notice';
 assert (select count(*) from lumen_commands.adventure_podium_alerts where user_id=b)=1,'a promotion is silent';
 update lumen_commands.ranking_scores set seconds=case when user_id=b then 20 else 40 end where user_id in (b,d) and quest_id=q;
 assert pg_temp.podium_win(d,'1388-again',q,v,4)->>'status'='confirmed';
 perform pg_temp.podium_user(c);
 opt:=public.lumen_adventure_podium_v1(c);
 assert jsonb_array_length(opt->'events')=3,'repeated exits after genuine returns';
 assert opt#>'{events,0,newPlace}'='null'::jsonb,'outside podium is not reported as precisely fourth';
 assert opt#>>'{events,0,adventureId}'='fixture-1388','exact destination';
 assert opt::text not like '%00000000-%','no actor or account identifier exposed';
 -- A direct first-to-off exit emits one notification, and needs no exact
 -- below-podium rank (the payload says the player is out instead).
 update lumen_commands.ranking_scores set seconds=40 where user_id=d and quest_id=q;
 perform lumen_commands.adventure_podium_begin(q);
 update lumen_commands.ranking_scores set seconds=case when user_id=b then 5 when user_id=c then 6 else 7 end
  where user_id in (b,c,d) and quest_id=q;
 perform lumen_commands.adventure_podium_finish(true);
 assert (select array_agg(new_tier order by id) from lumen_commands.adventure_podium_alerts where user_id=a)
        =array[2,3,2,4]::smallint[],'first to off-podium adds a single exit';
 update lumen_commands.ranking_scores set seconds=case when user_id=b then 20 when user_id=c then 30 else 40 end
  where user_id in (b,c,d) and quest_id=q;

 perform public.lumen_adventure_podium_v1(c,false);
 perform pg_temp.podium_user(a);
 perform public.lumen_adventure_podium_v1(a,false);
 perform pg_temp.podium_user(b);
 perform public.lumen_adventure_podium_v1(b,false);
 update lumen_commands.ranking_scores set seconds=40 where user_id=d and quest_id=q;
 assert pg_temp.podium_win(d,'1388-disabled',q,v,3)->>'status'='confirmed';
 assert not exists(select 1 from lumen_commands.adventure_podium_alerts), 'off cancels and prevents notices';
 -- The refusal is kept; an alert left by a concurrent victory is never shown, on or off.
 perform pg_temp.podium_user(c);
 assert public.lumen_adventure_podium_v1(c)='{"enabled":false,"events":[]}', 'the refusal holds';
 insert into lumen_commands.adventure_podium_alerts(user_id,adventure_id,new_tier) values(c,'fixture-1388',4);
 assert public.lumen_adventure_podium_v1(c)='{"enabled":false,"events":[]}', 'nothing shown while off';
 assert public.lumen_adventure_podium_v1(c,true)='{"enabled":true,"events":[]}', 'back on with a clean list';
 insert into lumen_commands.adventure_podium_alerts(user_id,adventure_id,new_tier) values(c,'fixture-1388',4);
 assert jsonb_array_length(public.lumen_adventure_podium_v1(c,true)->'events')=1, 'repeating « on » loses nothing';
 perform public.lumen_adventure_podium_v1(c,false);
 -- A guest holds a podium place but cannot read the bell: nothing is stored for them.
 update auth.users set is_anonymous=true where id=d;
 update lumen_commands.ranking_scores set seconds=2 where user_id=d and quest_id=q;
 assert pg_temp.podium_win(a,'1388-over-guest',q,v,1)->>'status'='confirmed';
 assert not exists(select 1 from lumen_commands.adventure_podium_alerts), 'no alert for a guest or a refusal';
 perform pg_temp.podium_user(c,true);
 denied:=false;
 begin perform public.lumen_adventure_podium_v1(c,true); exception when insufficient_privilege then denied:=true;end;
 assert denied,'guest cannot change it';
 assert not has_table_privilege('authenticated','lumen_commands.adventure_podium_alerts','select');
 assert not has_function_privilege('authenticated','lumen_commands.adventure_podium_enabled(uuid)','execute');
 assert not has_function_privilege('anon','public.lumen_adventure_podium_v1(uuid,boolean)','execute');
end $$;
rollback;
