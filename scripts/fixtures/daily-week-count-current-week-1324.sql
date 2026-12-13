-- #1324 : la règle « classé dès le premier défi » dès la semaine du 7 décembre 2026.
-- La date lue est celle que la migration a installée, sans la remplacer ici.
-- Horloge jetable de #1101 : daily_today() lit test.today ; chaque jour se clôt à
-- « maintenant + (jour - aujourd'hui + 1) j - 12 h ».
begin;
delete from lumen_commands.daily_week_chrono_friends where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_standings where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_finalized where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_standings where day between date '2026-11-23' and date '2026-12-20';
delete from lumen_commands.daily_finalized where day between date '2026-11-23' and date '2026-12-20';
delete from lumen_commands.daily_runs where day between date '2026-11-23' and date '2026-12-20';
create or replace function lumen_commands.daily_today() returns date
language sql stable set search_path='' as $$select coalesce(nullif(current_setting('test.today',true),''),'2026-12-13')::date$$;
create or replace function lumen_commands.daily_closes_at(p_day date) returns timestamptz
language sql stable set search_path='' as $$select transaction_timestamp()+(p_day-lumen_commands.daily_today()+1)*interval '1 day'-interval '12 hours'$$;

do $$
declare
 a uuid:='00000000-0000-4000-8000-000000132421'; -- 7/7 · 14 min
 b uuid:='00000000-0000-4000-8000-000000132422'; -- 6/7 · 6 min
 c uuid:='00000000-0000-4000-8000-000000132423'; -- 1/7 · 40 s
 z uuid:='00000000-0000-4000-8000-000000132424'; -- aucun résultat
 w date:='2026-12-07';old date:='2026-11-30';
 q text;rev integer;result jsonb;places integer[];names text[];
begin
 -- 0. Date installée : le lundi 7 décembre, ni avant ni après.
 assert lumen_commands.daily_week_count_start()=date '2026-12-07','installed start: '||lumen_commands.daily_week_count_start()::text;
 assert lumen_commands.daily_week_counted(w) and lumen_commands.daily_week_counted(w+7) and not lumen_commands.daily_week_counted(old);
 assert not has_function_privilege('anon','lumen_commands.daily_week_count_start()','execute')
  and not has_function_privilege('authenticated','lumen_commands.daily_week_count_start()','execute')
  and not has_function_privilege('authenticated','lumen_commands.daily_week_counted(date)','execute'),'internal functions stay private';

 perform set_config('test.today','2026-12-13',true);
 insert into auth.users(id) values(a),(b),(c),(z);
 insert into lumen.profiles(user_id,nickname) values(a,'Ana1324w'),(b,'Bo1324w'),(c,'Cy1324w'),(z,'Zed1324w');
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select user_id,nickname,true from lumen.profiles where nickname like '%1324w';
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision)
  select date '2026-11-23'+i,q,rev from generate_series(0,27) i on conflict(day) do nothing;

 -- 1. Dimanche 13 décembre, semaine en cours : 7/7 devant 6/7 devant 1/7 ; le 6/7 est classé.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,w+i,'cw-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '1 day',transaction_timestamp()-interval '1 day'
 from (values(a,120,7),(b,60,6),(c,40,1)) u(id,s,n) cross join generate_series(0,6) i where i<u.n;
 result:=lumen_commands.daily_week_chrono_page(b,w,'general',0,13);
 assert result->>'rule'='count' and result->>'provisional'='true' and result->>'required'='7' and result->>'participants'='3',result::text;
 select array_agg((r->>'place')::integer order by (r->>'position')::integer),array_agg(r->>'nickname' order by (r->>'position')::integer)
  into places,names from jsonb_array_elements(result->'rows') r;
 assert places=array[1,2,3] and names=array['Ana1324w','Bo1324w','Cy1324w'],'more challenges first, whatever the time: '||result::text;
 assert result#>>'{personal,place}'='2' and result#>>'{personal,completed}'='6' and result#>>'{personal,score}'='360','6/7 is ranked this week: '||result::text;
 assert lumen_commands.daily_week_chrono_page(z,w,'general',0,13)->'personal'='null'::jsonb,'no result, no rank';
 perform set_config('request.jwt.claim.sub',b::text,true);
 result:=public.lumen_daily_week(w+6);
 assert result->>'ranking_rule'='count' and result->>'completed'='6' and result->>'required'='7',result::text;

 -- 2. La semaine précédente garde l'ancienne règle : un 6/7 n'y est pas classé.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,old+i,'co-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '9 days',transaction_timestamp()-interval '9 days'
 from (values(a,100,7),(b,50,6)) u(id,s,n) cross join generate_series(0,6) i where i<u.n;
 result:=lumen_commands.daily_week_chrono_page(b,old,'general',0,13);
 assert result->>'rule'='all' and result->>'participants'='1' and result->'personal'='null'::jsonb,'the week of 30 November keeps the former rule: '||result::text;
 assert public.lumen_daily_week(old)->>'ranking_rule'='all';

 -- 3. Lundi 14 décembre 0 h : la semaine du 7 est figée selon la nouvelle règle, une seule fois.
 perform set_config('test.today','2026-12-14',true);
 assert lumen_commands.daily_week_chrono_finalize(w),'the week closes on Monday';
 assert (select array_agg(general_rank order by general_rank)=array[1,2,3] and count(*)=3 from lumen_commands.daily_week_chrono_standings where monday=w),'frozen ranks';
 assert (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=b)=2;
 assert lumen_commands.daily_week_chrono_finalize(w);
 assert (select count(*) from lumen_commands.daily_week_chrono_standings where monday=w)=3,'frozen once';
 result:=lumen_commands.daily_week_closure_board(b,w);
 assert result->>'rule'='count' and result#>>'{me,rank}'='2' and result#>>'{me,completed}'='6' and result#>>'{top,0,completed}'='7',result::text;
 result:=lumen_commands.daily_week_chrono_page(c,w,'general',0,13);
 assert result->>'final'='true' and result->>'rule'='count' and result#>>'{personal,place}'='3' and result#>>'{personal,completed}'='1',result::text;
end $$;
rollback;
