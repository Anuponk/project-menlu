-- #1393 : lire le bilan dû ne le consomme plus ; seul l'accusé, après affichage,
-- le marque vu. Horloge jetable de #1101 / #1324 : daily_today() lit test.today.
\ir ../../supabase/migrations/20261222140000_daily_recap_ack_1393.sql
\ir ../../supabase/migrations/20261222140000_daily_recap_ack_1393.sql
begin;
delete from lumen_commands.daily_week_chrono_friends where monday between date '2026-12-07' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_standings where monday between date '2026-12-07' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_finalized where monday between date '2026-12-07' and date '2026-12-14';
delete from lumen_commands.daily_standings where day between date '2026-12-07' and date '2026-12-20';
delete from lumen_commands.daily_finalized where day between date '2026-12-07' and date '2026-12-20';
delete from lumen_commands.daily_runs where day between date '2026-12-07' and date '2026-12-20';
create or replace function lumen_commands.daily_today() returns date
language sql stable set search_path='' as $$select coalesce(nullif(current_setting('test.today',true),''),'2026-12-14')::date$$;
create or replace function lumen_commands.daily_closes_at(p_day date) returns timestamptz
language sql stable set search_path='' as $$select transaction_timestamp()+(p_day-lumen_commands.daily_today()+1)*interval '1 day'-interval '12 hours'$$;

do $$
declare
 a uuid:='00000000-0000-4000-8000-000000139301'; -- nouvelle application : lecture, puis accusé
 b uuid:='00000000-0000-4000-8000-000000139302'; -- application installée : contrat historique
 n uuid:='00000000-0000-4000-8000-000000139303'; -- aucun défi joué
 w date:='2026-12-07';q text;rev integer;result jsonb;state jsonb;failed boolean;
begin
 perform set_config('test.today','2026-12-14',true);
 insert into auth.users(id) values(a),(b),(n);
 insert into lumen.profiles(user_id,nickname) values(a,'Ana1393'),(b,'Bo1393'),(n,'Ned1393');
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select user_id,nickname,true from lumen.profiles where nickname like '%1393';
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision)
  select w+i,q,rev from generate_series(0,13) i on conflict(day) do nothing;
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,w+i,'r1393-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '2 days',transaction_timestamp()-interval '2 days'
 from (values(a,100),(b,120)) u(id,s) cross join generate_series(0,6) i;
 assert clock_timestamp()>=lumen_commands.daily_week_closes_at(w),'the week of 7 December is closed';

 -- 1. Lire n'est pas voir : le même bilan revient tant qu'il n'est pas accusé.
 perform set_config('request.jwt.claim.sub',a::text,true);
 result:=public.lumen_daily_recap_peek();
 assert result->>'kind'='week_closure' and result->>'day'=w::text and result#>>'{board,final}'='true',coalesce(result::text,'null');
 assert result#>>'{board,me,rank}'='1' and jsonb_array_length(result#>'{board,top}')=2,result::text;
 assert not exists(select 1 from lumen_commands.daily_recap_seen where user_id=a and closure_monday is not null),'a read marks nothing';
 assert public.lumen_daily_recap_peek()=result,'a lost answer costs one more read, never the recap';

 -- 2. L'accusé ne marque que le bilan encore dû, du même type et du même jour.
 assert not public.lumen_daily_recap_seen('day',w+6),'another kind is not acknowledged';
 assert not public.lumen_daily_recap_seen('week_closure',w+7),'another week is not acknowledged';
 assert not public.lumen_daily_recap_seen('week_closure',w-7),'an older week is not acknowledged';
 assert public.lumen_daily_recap_peek()->>'kind'='week_closure','a refused acknowledgement leaves the recap due';
 assert public.lumen_daily_recap_seen('week_closure',w),'the recap shown is acknowledged';
 select to_jsonb(s) into state from lumen_commands.daily_recap_seen s where user_id=a;
 assert state->>'closure_monday'=w::text and state->>'monday'=w::text and state->>'day'=(w+6)::text,state::text;
 assert public.lumen_daily_recap_peek() is null,'once acknowledged, the closure never comes back';
 assert not public.lumen_daily_recap_seen('week_closure',w),'a second acknowledgement changes nothing';
 assert public.lumen_daily_recap() is null,'the historical call agrees';

 -- 3. Contrat historique inchangé : choisir et marquer vu d'un seul geste.
 perform set_config('request.jwt.claim.sub',b::text,true);
 result:=public.lumen_daily_recap();
 assert result->>'kind'='week_closure' and result->>'day'=w::text and result#>>'{board,me,rank}'='2',coalesce(result::text,'null');
 assert public.lumen_daily_recap() is null and public.lumen_daily_recap_peek() is null,'shown once per account';

 -- 4. Le bilan du jour suit la même règle (refusé par l'écran V2, puis accusé).
 perform set_config('test.today','2026-12-16',true);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
  values(a,w+7,'r1393-7-'||a,q,rev,'completed',90,90,transaction_timestamp()-interval '1 day',transaction_timestamp()-interval '1 day');
 result:=public.lumen_daily_recap_peek();
 assert result->>'kind'='day' and result->>'day'=(w+7)::text,coalesce(result::text,'null');
 assert (select day from lumen_commands.daily_recap_seen where user_id=a)=w+6,'reading the day recap marks nothing';
 assert public.lumen_daily_recap_seen('day',w+7) and public.lumen_daily_recap_peek() is null;

 -- 5. Aucun défi joué : rien à lire, rien à accuser.
 perform set_config('request.jwt.claim.sub',n::text,true);
 assert public.lumen_daily_recap_peek() is null and not public.lumen_daily_recap_seen('week_closure',w);

 -- 6. Entrées refusées et droits.
 failed:=false;begin perform public.lumen_daily_recap_seen('podium',w);exception when sqlstate '22023' then failed:=true;end;
 assert failed,'an unknown kind is refused';
 failed:=false;begin perform public.lumen_daily_recap_seen('week_closure',null);exception when sqlstate '22023' then failed:=true;end;
 assert failed,'a missing day is refused';
 perform set_config('request.jwt.claim.sub','',true);
 failed:=false;begin perform public.lumen_daily_recap_peek();exception when sqlstate '42501' then failed:=true;end;
 assert failed,'an account is required';
 assert not has_function_privilege('authenticated','lumen_commands.daily_recap_next(uuid,boolean,text,date)','execute');
 assert not has_function_privilege('anon','lumen_commands.daily_recap_next(uuid,boolean,text,date)','execute');
 assert has_function_privilege('authenticated','public.lumen_daily_recap_peek()','execute');
 assert has_function_privilege('authenticated','public.lumen_daily_recap_seen(text,date)','execute');
 assert has_function_privilege('authenticated','public.lumen_daily_recap()','execute');
 assert not has_function_privilege('anon','public.lumen_daily_recap_peek()','execute');
 assert not has_function_privilege('anon','public.lumen_daily_recap_seen(text,date)','execute');
 assert not has_function_privilege('anon','public.lumen_daily_recap()','execute');
 raise notice '#1393 daily recap acknowledged after display: ok';
end $$;
rollback;
