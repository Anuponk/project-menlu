-- #1324 : classé dès le premier défi officiel terminé, puis tri par nombre de défis
-- terminés et par temps cumulé. Horloge jetable de #1101 : daily_today() lit
-- test.today ; chaque jour se clôt à « maintenant + (jour - aujourd'hui + 1) j - 12 h ».
-- La semaine du 7 décembre suit la nouvelle règle, celle du 30 novembre l'ancienne.
begin;
-- La date installée par la migration est un lundi, celui qui suit son application.
do $$
declare installed date:=lumen_commands.daily_week_count_start();monday date:=lumen_commands.daily_monday(lumen_commands.daily_today());
begin
 assert extract(isodow from installed)=1,'the rule starts on a Monday';
 assert installed in (monday,monday+7),'the rule starts with the week after the migration: '||installed::text;
end $$;
delete from lumen_commands.daily_week_chrono_friends where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_standings where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_week_chrono_finalized where monday between date '2026-11-23' and date '2026-12-14';
delete from lumen_commands.daily_standings where day between date '2026-11-23' and date '2026-12-20';
delete from lumen_commands.daily_finalized where day between date '2026-11-23' and date '2026-12-20';
delete from lumen_commands.daily_runs where day between date '2026-11-23' and date '2026-12-20';
create or replace function lumen_commands.daily_today() returns date
language sql stable set search_path='' as $$select coalesce(nullif(current_setting('test.today',true),''),'2026-12-09')::date$$;
create or replace function lumen_commands.daily_closes_at(p_day date) returns timestamptz
language sql stable set search_path='' as $$select transaction_timestamp()+(p_day-lumen_commands.daily_today()+1)*interval '1 day'-interval '12 hours'$$;
create or replace function lumen_commands.daily_week_count_start() returns date
language sql immutable set search_path='' as $$select date '2026-12-07'$$;

do $$
declare
 a uuid:='00000000-0000-4000-8000-000000132401'; -- 7/7 · 12 min 40 s
 b uuid:='00000000-0000-4000-8000-000000132402'; -- 7/7 · 14 min 05 s
 c uuid:='00000000-0000-4000-8000-000000132403'; -- 6/7 · 9 min 30 s
 d uuid:='00000000-0000-4000-8000-000000132404'; -- un seul défi, puis un rattrapage
 e uuid:='00000000-0000-4000-8000-000000132405'; -- abandon et tentative en cours
 g uuid:='00000000-0000-4000-8000-000000132406'; -- égalité exacte avec A
 h uuid:='00000000-0000-4000-8000-000000132407'; -- dimanche terminé après la clôture
 o uuid:='00000000-0000-4000-8000-000000132408'; -- ancienne règle : 7/7
 n uuid:='00000000-0000-4000-8000-000000132409'; -- ancienne règle : 6/7
 w date:='2026-12-07';old date:='2026-11-30';
 q text;rev integer;result jsonb;page jsonb;before jsonb;filler uuid;places integer[];
begin
 perform set_config('test.today','2026-12-09',true);
 insert into auth.users(id) values(a),(b),(c),(d),(e),(g),(h),(o),(n);
 insert into lumen.profiles(user_id,nickname) values(a,'Ana1324'),(b,'Bo1324'),(c,'Cy1324'),(d,'Dee1324'),(e,'Eli1324'),
  (g,'Gus1324'),(h,'Hal1324'),(o,'Old1324'),(n,'Nae1324');
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select user_id,nickname,true from lumen.profiles where nickname like '%1324';
 insert into lumen.social_friend_edges(user_id,friend_user_id,state) values(c,d,'friends'),(d,c,'friends');
 insert into lumen.internal_capabilities(user_id,capability) values(d,'premium_preview');
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision)
  select date '2026-11-23'+i,q,rev from generate_series(0,27) i on conflict(day) do nothing;

 -- 0. Semaine historique (ancienne règle) : inchangée par la nouvelle fonction.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,old+i,'o-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '9 days',transaction_timestamp()-interval '9 days'
 from (values(o,100),(n,50)) u(id,s) cross join generate_series(0,6) i where not (u.id=n and i=6);
 assert (select count(*) from lumen_commands.daily_week_chrono_totals(old))=1,'the old rule keeps only the players with every challenge';
 result:=lumen_commands.daily_week_chrono_page(n,old,'general',0,13);
 assert result->>'rule'='all' and result->>'participants'='1' and result->'personal'='null'::jsonb,'6/7 stays unranked in a historical week: '||result::text;
 assert result#>>'{top,0,nickname}'='Old1324' and result#>>'{top,0,score}'='700' and result#>>'{top,0,completed}'='7';
 -- Une semaine déjà figée garde ses rangs, quels qu'ils soient.
 insert into lumen_commands.daily_week_chrono_standings(monday,user_id,seconds,general_rank,general_total) values(old,o,700,1,1);
 insert into lumen_commands.daily_week_chrono_finalized(monday) values(old);
 before:=lumen_commands.daily_week_chrono_page(o,old,'general',0,13);
 assert before->>'final'='true' and before#>>'{top,0,place}'='1' and before->>'participants'='1' and before->>'rule'='all';
 assert lumen_commands.daily_week_chrono_finalize(old),'a frozen week is not recomputed';
 assert (select count(*) from lumen_commands.daily_week_chrono_standings where monday=old)=1;
 perform set_config('request.jwt.claim.sub',n::text,true);
 assert public.lumen_daily_week(old)->>'ranking_rule'='all';

 -- 1. Mercredi (semaine partielle, 3 défis ouverts) : un défi suffit pour être classé.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,w+i,'w-'||i||'-'||u.id,q,rev,'completed',u.s[i+1],u.s[i+1],transaction_timestamp()-interval '3 days',transaction_timestamp()-interval '3 days'
 from (values(a,array[120,100,100]),(b,array[125,120,120]),(c,array[95,95,95]),(g,array[110,110,110]),(d,array[100]),(h,array[60,60,60])) u(id,s)
  cross join generate_series(0,2) i where i<array_length(u.s,1);
 -- Pénalité : le temps officiel (score) fait foi, pas le temps brut.
 update lumen_commands.daily_runs set seconds=90 where user_id=a and day=w;
 -- Abandon mardi, tentative en cours mercredi : rien n'est compté.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,started_at,finished_at)
  values(e,w+1,'w-1-'||e,q,rev,'abandoned',transaction_timestamp()-interval '1 day',transaction_timestamp()-interval '1 day'),
   (e,w+2,'w-2-'||e,q,rev,'started',transaction_timestamp()-interval '1 hour',null);
 result:=lumen_commands.daily_week_chrono_page(d,w,'general',0,13);
 assert result->>'rule'='count' and result->>'required'='3' and result->>'provisional'='true' and result->>'final'='false',result::text;
 assert result->>'participants'='6','every player with one official result is ranked: '||result::text;
 assert result#>>'{top,0,nickname}'='Hal1324' and result#>>'{top,0,completed}'='3' and result#>>'{top,0,required}'='3';
 assert result#>>'{personal,place}'='6' and result#>>'{personal,completed}'='1' and result#>>'{personal,score}'='100','one valid result gives a rank: '||result::text;
 assert lumen_commands.daily_week_chrono_page(e,w,'general',0,13)->'personal'='null'::jsonb,'abandoned and running attempts give no rank';
 assert lumen_commands.daily_week_chrono_page(a,w,'general',0,13)#>>'{personal,score}'='320','penalties are part of the cumulated time';
 perform set_config('request.jwt.claim.sub',d::text,true);
 result:=public.lumen_daily_week(w+2);
 assert result->>'ranking_rule'='count' and result->>'completed'='1' and result->>'required'='3',result::text;
 perform set_config('request.jwt.claim.sub',e::text,true);
 assert public.lumen_daily_week(w+2)->>'completed'='0';

 -- 2. Dimanche : 7/7 · 12:40 devant 7/7 · 14:05, tous deux devant 6/7 · 9:30.
 perform set_config('test.today','2026-12-13',true);
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,w+3+i,'w-'||(3+i)||'-'||u.id,q,rev,'completed',u.s[i+1],u.s[i+1],transaction_timestamp()-interval '1 day',transaction_timestamp()-interval '1 day'
 from (values(a,array[110,110,110,110]),(b,array[120,120,120,120]),(c,array[95,95,95]),(g,array[110,110,105,105]),(h,array[60,60,60,60])) u(id,s)
  cross join generate_series(0,3) i where i<array_length(u.s,1);
 -- Rattrapage Premium du mardi par D : un résultat officiel admissible de plus.
 perform set_config('request.jwt.claim.sub',d::text,true);
 perform public.lumen_daily_catchup_begin(w+1,'catch-d-1324');
 update lumen_commands.daily_runs set started_at=clock_timestamp()-interval '2 minutes' where user_id=d and day=w+1;
 assert public.lumen_daily_finish(w+1,'catch-d-1324','completed',80,0,0,0)->>'status'='completed';
 -- Horloge jetable : ce rattrapage a été terminé samedi, bien avant la clôture.
 update lumen_commands.daily_runs set finished_at=transaction_timestamp()-interval '1 day' where user_id=d and day=w+1;
 result:=lumen_commands.daily_week_chrono_page(c,w,'general',0,13);
 assert result->>'participants'='6' and result->>'required'='7',result::text;
 select array_agg((r->>'place')::integer order by (r->>'position')::integer) into places from jsonb_array_elements(result->'rows') r;
 -- H 7/7 · 420, A et G 7/7 · 760 (égalité exacte), B 7/7 · 845, C 6/7 · 570, D 2/7, puis personne à 0.
 assert places=array[1,2,2,4,5,6],'ranks follow the count, then the time; an exact tie shares its rank: '||places::text;
 assert result#>>'{rows,1,nickname}'='Ana1324' and result#>>'{rows,1,score}'='760' and result#>>'{rows,2,nickname}'='Gus1324' and result#>>'{rows,2,score}'='760';
 assert result#>>'{rows,3,nickname}'='Bo1324' and result#>>'{rows,3,score}'='845';
 assert result#>>'{rows,4,nickname}'='Cy1324' and result#>>'{rows,4,score}'='570' and result#>>'{rows,4,completed}'='6','6/7 · 9:30 is ranked behind every 7/7';
 assert result#>>'{personal,place}'='5' and result#>>'{personal,mine}'='true';
 assert result#>>'{rows,5,nickname}'='Dee1324' and result#>>'{rows,5,completed}'='2' and result#>>'{rows,5,score}'='180','a catch-up counts as one more official result';
 -- Mes amis : mêmes critères, limités au joueur et à ses amis.
 result:=lumen_commands.daily_week_chrono_page(c,w,'friends',0,13);
 assert result->>'participants'='2' and result#>>'{top,0,nickname}'='Cy1324' and result#>>'{top,1,nickname}'='Dee1324' and result#>>'{top,1,place}'='2',result::text;

 -- 3. Au-delà de la première page : même ordre que le rang.
 for i in 1..12 loop
  filler:=('00000000-0000-4000-8000-0000001325'||lpad(i::text,2,'0'))::uuid;
  insert into auth.users(id) values(filler);
  insert into lumen.profiles(user_id,nickname) values(filler,'Fil'||lpad(i::text,2,'0')||'1324');
  insert into lumen_commands.ranking_members(user_id,nickname,participating) values(filler,'Fil'||lpad(i::text,2,'0')||'1324',true);
  insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
   values(filler,w,'w-0-'||filler,q,rev,'completed',200+i,200+i,transaction_timestamp()-interval '5 days',transaction_timestamp()-interval '5 days');
 end loop;
 result:=lumen_commands.daily_week_chrono_page(c,w,'general',0,13);
 page:=lumen_commands.daily_week_chrono_page(c,w,'general',13,10);
 assert result->>'participants'='18' and result->>'more'='true' and jsonb_array_length(result->'rows')=13 and jsonb_array_length(page->'rows')=5 and page->>'more'='false';
 assert page#>>'{rows,0,position}'='14' and page#>>'{rows,4,position}'='18' and page#>>'{rows,4,place}'='18' and page#>>'{rows,4,nickname}'='Fil121324';
 assert (page#>>'{rows,0,place}')::integer>(result#>>'{rows,12,place}')::integer,'the second page continues the first';
 assert page#>>'{personal,place}'='5','the personal rank is the same on every page';

 -- 4. Clôture lundi 0 h (Paris) : même règle, classement figé une seule fois.
 -- Dimanche terminé après minuit : compté pour le jour, pas pour la semaine (H garde 6/7).
 update lumen_commands.daily_runs set finished_at=transaction_timestamp()-interval '6 hours' where user_id=h and day=w+6;
 perform set_config('test.today','2026-12-14',true);
 assert clock_timestamp()>=lumen_commands.daily_week_closes_at(w);
 perform set_config('request.jwt.claim.sub',c::text,true);
 result:=public.lumen_daily_week(w);
 assert result->>'closed'='true' and result->>'required'='7' and result->>'completed'='6' and result->>'ranking_rule'='count';
 assert exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=w),'reading the week freezes it';
 assert not exists(select 1 from lumen_commands.daily_week_chrono_standings where monday=w and user_id=e),'no result, no standing';
 assert (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=a)=1
  and (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=g)=1,'exact tie, same frozen rank';
 assert (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=b)=3;
 assert (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=h)=4
  and (select seconds from lumen_commands.daily_week_chrono_standings where monday=w and user_id=h)=360,'a Sunday finished after midnight is not counted';
 assert (select general_rank from lumen_commands.daily_week_chrono_standings where monday=w and user_id=c)=5
  and (select general_total from lumen_commands.daily_week_chrono_standings where monday=w and user_id=c)=18;
 result:=lumen_commands.daily_week_chrono_page(c,w,'general',0,13);
 assert result->>'final'='true' and result->>'provisional'='false' and result->>'rule'='count' and result->>'participants'='18',result::text;
 assert result#>>'{top,0,nickname}'='Ana1324' and result#>>'{top,0,completed}'='7' and result#>>'{top,2,nickname}'='Bo1324';
 assert result#>>'{rows,3,nickname}'='Hal1324' and result#>>'{rows,3,completed}'='6' and result#>>'{rows,3,score}'='360';
 assert result#>>'{personal,place}'='5' and result#>>'{personal,completed}'='6' and result#>>'{personal,required}'='7';
 result:=lumen_commands.daily_week_chrono_page(c,w,'friends',0,13);
 assert result->>'participants'='2' and result#>>'{top,0,place}'='1' and result#>>'{top,1,nickname}'='Dee1324' and result#>>'{top,1,place}'='2';
 before:=lumen_commands.daily_week_chrono_page(c,w,'general',0,13);
 assert lumen_commands.daily_week_chrono_finalize(w);
 assert lumen_commands.daily_week_chrono_page(c,w,'general',0,13)=before,'idempotent freeze';

 -- 5. Pop-up de clôture : podium et rang personnel selon la même règle.
 result:=public.lumen_daily_recap();
 assert result->>'kind'='week_closure' and result->>'day'=w::text,coalesce(result::text,'null');
 assert result#>>'{board,rule}'='count' and result#>>'{board,me,rank}'='5' and result#>>'{board,me,completed}'='6' and result#>>'{board,me,score}'='570';
 assert jsonb_array_length(result#>'{board,top}')=3 and result#>>'{board,top,0,completed}'='7' and result#>>'{board,top,0,score}'='760';
 assert public.lumen_daily_recap() is null,'shown once per account';
 -- Zéro résultat admissible : pas de rang, et pas de pop-up de clôture.
 perform set_config('request.jwt.claim.sub',e::text,true);
 assert public.lumen_daily_recap() is null,'no official result, no closure';

 -- 6. Droits et effacement (aucune table nouvelle).
 assert not has_function_privilege('authenticated','lumen_commands.daily_week_count_start()','execute');
 assert not has_function_privilege('authenticated','lumen_commands.daily_week_completed(uuid,date)','execute');
 assert not has_function_privilege('authenticated','lumen_commands.daily_week_chrono_page(uuid,date,text,integer,integer)','execute');
 assert has_function_privilege('authenticated','public.lumen_daily_week(date)','execute');
 assert not has_function_privilege('anon','public.lumen_daily_week(date)','execute');
 perform set_config('request.jwt.claim.sub','',true);
 perform lumen_privacy.review_erasure(d,array[]::text[]);
 perform lumen_privacy.erase_account(d,array[]::text[],'ERASE LUMEN '||d::text);
 assert not exists(select 1 from lumen_commands.daily_week_chrono_standings where user_id=d);
 assert exists(select 1 from lumen_commands.daily_week_chrono_standings where user_id=c and monday=w),'other players keep their rank';
end $$;
rollback;
