-- Début du Défi du jour : un joueur déjà classé ne relance plus le recalcul de tout son
-- classement de campagne. Données fictives, tout est annulé à la fin.
begin;
create temp table member_writes(user_id uuid);
grant all on member_writes to public;
create function pg_temp.note_member_write() returns trigger language plpgsql as $$
begin insert into pg_temp.member_writes values(new.user_id);return null;end $$;
create trigger zz_note_member_write after insert or update on lumen_commands.ranking_members
 for each row execute function pg_temp.note_member_write();
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-0000000be901'; -- déjà classé
 b constant uuid:='00000000-0000-4000-8000-0000000be902'; -- jamais inscrit
 c constant uuid:='00000000-0000-4000-8000-0000000be903'; -- désinscrit du classement
 d constant uuid:='00000000-0000-4000-8000-0000000be904'; -- pseudo changé depuis
 today date:=lumen_commands.daily_today();q text;rev integer;x jsonb;
begin
 insert into auth.users(id) values(a),(b),(c),(d);
 insert into lumen.profiles(user_id,nickname) values(a,'AnaFast'),(b,'BoFast'),(c,'CyFast'),(d,'DeeFast');
 update lumen.profiles set ranking_opted_out=true where user_id=c;
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 update lumen_commands.ranking_control set automatic_after=clock_timestamp()-interval '1 day';
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision) values(today,q,rev)
  on conflict(day) do update set quest_id=excluded.quest_id,grid_revision=excluded.grid_revision;
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  values(a,'AnaFast',true),(c,'CyFast',false),(d,'OldName',true);
 delete from pg_temp.member_writes;

 perform set_config('request.jwt.claim.sub',a::text,true);
 x:=public.lumen_daily_begin('fast-a');
 assert x->>'status'='started' and x->>'operation_id'='fast-a','the official attempt starts';
 assert not exists(select 1 from pg_temp.member_writes),'an enrolled player rewrites nothing, so nothing is recomputed';
 x:=public.lumen_daily_begin('fast-a2');
 assert x->>'operation_id'='fast-a','still one official attempt';

 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.lumen_daily_begin('fast-b');
 assert exists(select 1 from lumen_commands.ranking_members where user_id=b and participating and nickname='BoFast'),'a first start still enrols';

 perform set_config('request.jwt.claim.sub',c::text,true);
 x:=public.lumen_daily_begin('fast-c');
 assert x->>'status'='started','an opted-out player still plays';
 assert exists(select 1 from lumen_commands.ranking_members where user_id=c and not participating),'and stays out of the ranking';

 perform set_config('request.jwt.claim.sub',d::text,true);
 perform public.lumen_daily_begin('fast-d');
 assert exists(select 1 from lumen_commands.ranking_members where user_id=d and participating and nickname='DeeFast'),'a new nickname is still published';
 assert position('ranking_ensure_member' in pg_get_functiondef('public.lumen_daily_catchup_begin(date,text)'::regprocedure))>0,'same path for a catch-up';
 assert not has_function_privilege('authenticated','lumen_commands.ranking_ensure_member(timestamptz)','execute')
  and not has_function_privilege('anon','lumen_commands.ranking_ensure_member(timestamptz)','execute'),'internal function';
 assert has_function_privilege('authenticated','public.lumen_daily_begin(text)','execute')
  and not has_function_privilege('anon','public.lumen_daily_begin(text)','execute'),'public rights unchanged';
end $$;
rollback;
