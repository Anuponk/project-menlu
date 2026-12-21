-- Début d'une quête classée : un joueur déjà inscrit ne relance plus l'import et le
-- recalcul de tout son classement. Identités jetables ; tout est annulé à la fin.
begin;
create temp table member_writes(user_id uuid);
grant all on member_writes to public;
create function pg_temp.note_member_write() returns trigger language plpgsql as $$
begin insert into pg_temp.member_writes values(new.user_id);return null;end $$;
create trigger zz_note_member_write after insert or update on lumen_commands.ranking_members
 for each row execute function pg_temp.note_member_write();
create function pg_temp.act(p_user uuid,p_anonymous boolean default false) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',p_anonymous)::text,true)
$$;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-0000000bf901'; -- déjà classé
 b constant uuid:='00000000-0000-4000-8000-0000000bf902'; -- jamais inscrit
 c constant uuid:='00000000-0000-4000-8000-0000000bf903'; -- désinscrit du classement
 d constant uuid:='00000000-0000-4000-8000-0000000bf904'; -- pseudo changé depuis
 g constant uuid:='00000000-0000-4000-8000-0000000bf905'; -- invité, classement des invités fermé
 q text;rev integer;q2 text;t timestamptz:=clock_timestamp()-interval '10 minutes';before_points integer;
begin
 insert into auth.users(id) values(a),(b),(c),(d),(g);
 insert into lumen.profiles(user_id,nickname) values(a,'AnaRun'),(b,'BoRun'),(c,'CyRun'),(d,'DeeRun');
 update lumen.profiles set ranking_opted_out=true where user_id=c;
 insert into lumen_commands.ranking_control(singleton,activated_at,automatic_after)
  values(true,now()-interval '1 day',now()-interval '1 day')
  on conflict(singleton) do update set activated_at=excluded.activated_at,automatic_after=excluded.automatic_after;
 update lumen_commands.feature_flags set enabled=false where name='guest_rankings';
 select r.quest_id,r.grid_revision into q,rev from lumen_commands.quest_rules r join lumen_commands.ranking_groups x using(quest_id)
  where r.legacy_index is null order by r.quest_id limit 1;
 select r.quest_id into q2 from lumen_commands.quest_rules r join lumen_commands.ranking_groups x using(quest_id)
  where r.legacy_index is null and r.quest_id<>q order by r.quest_id limit 1;
 assert q is not null and q2 is not null,'two ranked canonical quests';
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  values(a,'AnaRun',true),(c,'CyRun',false),(d,'OldRun',true);
 delete from pg_temp.member_writes;

 -- Déjà inscrit : essai ouvert, renvoi identique et délai de 15 minutes, sans réécriture.
 perform pg_temp.act(a);
 assert public.lumen_ranking_begin('run-a1',q,rev,t)->'eligible'='true','the ranked run starts';
 assert public.lumen_ranking_begin('run-a1',q,rev,t)->'eligible'='true','a replay gives the same answer';
 assert public.lumen_ranking_begin('run-a2',q,rev,t+interval '1 minute')->'eligible'='false','the 15-minute window stands';
 assert not exists(select 1 from pg_temp.member_writes),'an enrolled player rewrites nothing, so nothing is recomputed';

 -- Sans ce recalcul, les points suivent toujours les quêtes du joueur.
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(a,q,rev,45,0);
 assert exists(select 1 from lumen_commands.ranking_quest_points where user_id=a and quest_id=q and place is not null),'a new time is ranked at once';
 insert into lumen_commands.quest_run_authority(user_id,quest_id,projection) values(a,q2,'{"solved":true,"badges":{}}');
 select points into before_points from lumen_commands.ranking_quest_points where user_id=a and quest_id=q2 and place is null;
 assert before_points>0,'a quest solved without an official time still counts';
 update lumen_commands.quest_run_authority set projection='{"solved":true,"badges":{"autonomy":true}}' where user_id=a and quest_id=q2;
 assert (select points from lumen_commands.ranking_quest_points where user_id=a and quest_id=q2)>before_points,'a new badge still adds its points';
 assert (select points from lumen_commands.ranking_adventure_totals x join lumen_commands.ranking_groups y using(adventure_id) where x.user_id=a and y.quest_id=q2)
  >=(select points from lumen_commands.ranking_quest_points where user_id=a and quest_id=q2),'the adventure total follows';

 perform pg_temp.act(b);
 perform public.lumen_ranking_begin('run-b',q,rev,t);
 assert exists(select 1 from lumen_commands.ranking_members where user_id=b and participating and nickname='BoRun'),'a first run still enrols';
 perform pg_temp.act(c);
 perform public.lumen_ranking_begin('run-c',q,rev,t);
 assert exists(select 1 from lumen_commands.ranking_members where user_id=c and not participating),'an opted-out player stays out';
 perform pg_temp.act(d);
 perform public.lumen_ranking_begin('run-d',q,rev,t);
 assert exists(select 1 from lumen_commands.ranking_members where user_id=d and participating and nickname='DeeRun'),'a new nickname is still published';
 perform pg_temp.act(g,true);
 perform public.lumen_ranking_begin('run-g',q,rev,t);
 assert not exists(select 1 from lumen_commands.ranking_members where user_id=g),'a guest does not join while guest rankings are closed';

 assert has_function_privilege('authenticated','public.lumen_ranking_begin(text,text,integer,timestamptz)','execute')
  and not has_function_privilege('anon','public.lumen_ranking_begin(text,text,integer,timestamptz)','execute'),'public rights unchanged';
end $$;
rollback;
