-- #1101 : classement hebdomadaire au chrono, rattrapage Premium, pop-up de clôture.
-- Horloge jetable : daily_today() lit test.today ; chaque jour se clôt à
-- « maintenant + (jour - aujourd'hui + 1) j - 12 h », donc hier est finalisé et la
-- semaine du jour reste ouverte jusqu'à ce que test.today passe au lundi suivant.
begin;
delete from lumen_commands.daily_week_chrono_friends where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_week_chrono_standings where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_week_chrono_finalized where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_week_friends where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_week_standings where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_week_finalized where monday between date '2026-11-23' and date '2026-12-07';
delete from lumen_commands.daily_standings where day between date '2026-11-23' and date '2026-12-13';
delete from lumen_commands.daily_finalized where day between date '2026-11-23' and date '2026-12-13';
delete from lumen_commands.daily_runs where day between date '2026-11-23' and date '2026-12-13';
create or replace function lumen_commands.daily_today() returns date
language sql stable set search_path='' as $$select coalesce(nullif(current_setting('test.today',true),''),'2026-12-02')::date$$;
create or replace function lumen_commands.daily_closes_at(p_day date) returns timestamptz
language sql stable set search_path='' as $$select transaction_timestamp()+(p_day-lumen_commands.daily_today()+1)*interval '1 day'-interval '12 hours'$$;
-- #1324 : ce fichier vérifie l'ancienne règle (tous les défis ouverts terminés). Une fois
-- la règle « dès le premier défi » installée, elle est repoussée loin pour ces semaines.
do $pin$
begin
 if to_regprocedure('lumen_commands.daily_week_count_start()') is not null then
  execute 'create or replace function lumen_commands.daily_week_count_start() returns date '
   'language sql immutable set search_path='''' as $body$select date ''2099-01-05''$body$';
 end if;
end $pin$;

do $$
declare
 a uuid:='00000000-0000-4000-8000-000000110101';
 b uuid:='00000000-0000-4000-8000-000000110102';
 c uuid:='00000000-0000-4000-8000-000000110103';
 p uuid:='00000000-0000-4000-8000-000000110104'; -- Premium
 f uuid:='00000000-0000-4000-8000-000000110105'; -- gratuit
 x uuid:='00000000-0000-4000-8000-000000110106'; -- Premium qui abandonne
 q text;rev integer;result jsonb;run jsonb;before_count bigint;failed boolean;
begin
 perform set_config('test.today','2026-12-02',true);
 insert into auth.users(id) values(a),(b),(c),(p),(f),(x);
 insert into lumen.profiles(user_id,nickname) values(a,'Ana1101'),(b,'Bo1101'),(c,'Cy1101'),(p,'Pia1101'),(f,'Fred1101'),(x,'Xan1101');
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select user_id,nickname,true from lumen.profiles where nickname like '%1101';
 insert into lumen.social_friend_edges(user_id,friend_user_id,state) values(a,c,'friends'),(c,a,'friends');
 insert into lumen.internal_capabilities(user_id,capability) values(p,'premium_preview'),(x,'premium_preview');
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 select quest_id,grid_revision into q,rev from lumen_commands.quest_rules order by quest_id limit 1;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision)
  select date '2026-11-23'+i,q,rev from generate_series(0,20) i on conflict(day) do nothing;
 -- Lundi→mercredi : A 60 s par jour, C 50 s, B sans mercredi, P sans mardi.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,date '2026-11-30'+i,'w-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '3 days',transaction_timestamp()-interval '3 days'
 from (values(a,60),(c,50),(b,40),(p,70)) u(id,s) cross join generate_series(0,2) i
 where not (u.id=b and i=2) and not (u.id=p and i=1);

 -- 1. Provisoire : seuls les joueurs à jour de tous les défis ouverts figurent.
 result:=lumen_commands.daily_week_chrono_page(a,'2026-11-30','general',0,13);
 assert result->>'provisional'='true' and result->>'final'='false','current week is provisional';
 assert result->>'participants'='2','only players with every opened challenge: '||result::text;
 assert result#>>'{top,0,nickname}'='Cy1101' and result#>>'{top,0,score}'='150','sum of official times, smallest first';
 assert result#>>'{top,1,score}'='180' and result#>>'{personal,place}'='2';
 assert lumen_commands.daily_week_chrono_page(b,'2026-11-30','general',0,13)->'personal'='null'::jsonb,'B is not ranked yet';
 result:=lumen_commands.daily_week_chrono_page(a,'2026-11-30','friends',0,13);
 assert result->>'participants'='2' and result#>>'{top,0,nickname}'='Cy1101','friends keep their filter';
 result:=lumen_commands.daily_week_chrono_page(f,'2026-11-30','friends',0,13);
 assert result->>'participants'='0' and result->'top'='[]'::jsonb,'an empty ranking is not an error';
 -- Pénalités comprises : la colonne score (temps officiel) fait foi.
 update lumen_commands.daily_runs set score=seconds+30 where user_id=c and day='2026-11-30';
 assert lumen_commands.daily_week_chrono_page(a,'2026-11-30','general',0,13)#>>'{top,0,nickname}'='Ana1101','penalties count';
 update lumen_commands.daily_runs set score=seconds where user_id=c and day='2026-11-30';

 -- 2. Ma semaine : coches, jours manqués rattrapables, statut Premium.
 perform set_config('request.jwt.claim.sub',p::text,true);
 result:=public.lumen_daily_week('2026-12-02');
 assert result->>'scoring'='chrono' and result->>'premium'='true' and result->>'required'='3' and result->>'completed'='2';
 assert result#>>'{days,1,state}'='missed' and result#>>'{days,1,catchup_open}'='true','Tuesday can be caught up';
 assert result#>>'{days,2,state}'='completed' and result#>>'{days,3,state}'='future';
 perform set_config('request.jwt.claim.sub',f::text,true);
 assert public.lumen_daily_week('2026-12-02')->>'premium'='false';

 -- 3. Rattrapage : gratuit refusé.
 failed:=false;begin perform public.lumen_daily_catchup('2026-12-01');exception when insufficient_privilege then failed:=sqlerrm='premium_required';end;
 assert failed,'free accounts cannot catch up';
 failed:=false;begin perform public.lumen_daily_catchup_begin('2026-12-01','free-op');exception when insufficient_privilege then failed:=sqlerrm='premium_required';end;
 assert failed and not exists(select 1 from lumen_commands.daily_runs where user_id=f),'no run for a free account';
 -- Premium : ouvrir ne consomme rien.
 perform set_config('request.jwt.claim.sub',p::text,true);
 result:=public.lumen_daily_catchup('2026-12-01');
 assert result->>'quest_id'=(select quest_id from lumen_commands.daily_puzzles where day='2026-12-01') and result->'run'='null'::jsonb;
 assert not exists(select 1 from lumen_commands.daily_runs where user_id=p and day='2026-12-01'),'opening is free';
 -- Aujourd'hui, une autre semaine ou un jour joué ne se rattrapent pas.
 failed:=false;begin perform public.lumen_daily_catchup('2026-12-02');exception when invalid_parameter_value then failed:=sqlerrm='catchup_unavailable';end;assert failed,'today is not a catch-up';
 failed:=false;begin perform public.lumen_daily_catchup('2026-11-29');exception when invalid_parameter_value then failed:=sqlerrm='catchup_unavailable';end;assert failed,'previous week is closed';
 failed:=false;begin perform public.lumen_daily_catchup('2026-11-30');exception when invalid_parameter_value then failed:=sqlerrm='catchup_unavailable';end;assert failed,'a played day is not catchable';
 -- Premier geste : l'unique tentative officielle, même ligne au second appel.
 run:=public.lumen_daily_catchup_begin('2026-12-01','catch-p-1');
 assert run->>'status'='started' and run->>'catchup'='true';
 assert public.lumen_daily_catchup_begin('2026-12-01','catch-p-2')->>'operation_id'='catch-p-1','unique attempt';
 assert (select count(*) from lumen_commands.daily_runs where user_id=p and day='2026-12-01')=1;
 update lumen_commands.daily_runs set started_at=clock_timestamp()-interval '2 minutes' where user_id=p and day='2026-12-01';
 run:=public.lumen_daily_finish('2026-12-01','catch-p-1','completed',65,0,0,0);
 assert run->>'status'='completed';
 -- Horloge jetable : ce rattrapage a été terminé mercredi, bien avant la clôture.
 update lumen_commands.daily_runs set finished_at=transaction_timestamp()-interval '1 day' where user_id=p and day='2026-12-01';
 -- Le chrono compte pour la semaine (date du défi rattrapé), pas pour le podium du jour.
 result:=lumen_commands.daily_week_chrono_page(a,'2026-11-30','general',0,13);
 assert result->>'participants'='3','catch-up updates the provisional ranking';
 assert (select general_total from lumen_commands.daily_ranks('2026-12-01',a))=3,'daily ranking ignores catch-ups';
 assert public.lumen_daily_board('2026-12-01')#>'{general,me}'='null'::jsonb,'no daily rank for a catch-up';
 -- Abandon : jamais rattrapable ensuite.
 perform set_config('request.jwt.claim.sub',x::text,true);
 run:=public.lumen_daily_catchup_begin('2026-12-01','catch-x-1');
 run:=public.lumen_daily_finish('2026-12-01','catch-x-1','abandoned',0,0,0,0);
 assert run->>'status'='abandoned';
 failed:=false;begin perform public.lumen_daily_catchup('2026-12-01');exception when invalid_parameter_value then failed:=true;end;assert failed,'abandon closes the catch-up';
 assert public.lumen_daily_catchup_begin('2026-12-01','catch-x-2')->>'status'='abandoned','no second attempt';
 -- La finalisation du jour ne clôt pas un rattrapage en cours.
 perform public.lumen_daily_catchup_begin('2026-11-30','catch-x-mon');
 delete from lumen_commands.daily_standings where day='2026-11-30';
 delete from lumen_commands.daily_finalized where day='2026-11-30';
 assert lumen_commands.daily_finalize('2026-11-30');
 assert (select status from lumen_commands.daily_runs where user_id=x and day='2026-11-30')='started';

 -- 4. Clôture lundi 0 h (Paris) : sept défis terminés avant la clôture.
 perform set_config('request.jwt.claim.sub','',true);
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 select u.id,date '2026-11-30'+i,'w-'||i||'-'||u.id,q,rev,'completed',u.s,u.s,transaction_timestamp()-interval '2 days',transaction_timestamp()-interval '2 days'
 from (values(a,60),(c,50),(p,70)) u(id,s) cross join generate_series(3,6) i on conflict do nothing;
 -- Défi du dimanche terminé après minuit (fenêtre de 6 h) : valable le jour, hors semaine.
 update lumen_commands.daily_runs set finished_at=transaction_timestamp()-interval '6 hours' where user_id=c and day='2026-12-06';
 perform set_config('test.today','2026-12-07',true);
 assert clock_timestamp()>=lumen_commands.daily_week_closes_at('2026-11-30');
 perform set_config('request.jwt.claim.sub',a::text,true);
 result:=public.lumen_daily_week('2026-12-02');
 assert result->>'closed'='true' and result->>'required'='7';
 assert exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday='2026-11-30'),'reading the week freezes it';
 assert (select status from lumen_commands.daily_runs where user_id=x and day='2026-11-30')='abandoned','unfinished catch-up closes with the week';
 assert not exists(select 1 from lumen_commands.daily_week_chrono_standings where user_id=c and monday='2026-11-30'),'a Sunday finished after midnight misses the week';
 result:=lumen_commands.daily_week_chrono_page(a,'2026-11-30','general',0,13);
 assert result->>'final'='true' and result->>'provisional'='false' and result->>'participants'='2',result::text;
 assert result#>>'{top,0,nickname}'='Ana1101' and result#>>'{top,0,score}'='420';
 assert result#>>'{top,1,nickname}'='Pia1101' and result#>>'{top,1,score}'='485','catch-up time counts';
 select count(*) into before_count from lumen_commands.daily_week_chrono_standings;
 assert lumen_commands.daily_week_chrono_finalize('2026-11-30');
 assert (select count(*) from lumen_commands.daily_week_chrono_standings)=before_count,'idempotent freeze';
 -- Rattrapage après clôture : refusé, et une fin tardive est close sans classement.
 perform set_config('request.jwt.claim.sub',p::text,true);
 failed:=false;begin perform public.lumen_daily_catchup('2026-12-05');exception when invalid_parameter_value then failed:=true;end;assert failed,'deadline passed';

 -- 5. Pop-up de clôture : une seule fois, podium et rang personnel.
 perform set_config('request.jwt.claim.sub',a::text,true);
 result:=public.lumen_daily_recap();
 assert result->>'kind'='week_closure' and result->>'day'='2026-11-30',coalesce(result::text,'null');
 assert result#>>'{board,me,rank}'='1' and result#>>'{board,top,0,score}'='420' and jsonb_array_length(result#>'{board,top}')=2;
 assert public.lumen_daily_recap() is null,'shown once per account';
 perform set_config('request.jwt.claim.sub',c::text,true);
 result:=public.lumen_daily_recap();
 assert result->>'kind'='week_closure' and result#>'{board,me}'='null'::jsonb,'an unranked player sees the podium without a rank';
 -- Semaine sans podium : rien d'inventé.
 assert lumen_commands.daily_week_closure_board(a,'2026-12-14')->'top'='[]'::jsonb;

 -- 6. Semaine historique (#1015, points) : la lecture fige les points sans erreur.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,score,started_at,finished_at)
 values(a,'2026-11-24','hist-a',q,rev,'completed',90,90,transaction_timestamp()-interval '9 days',transaction_timestamp()-interval '9 days');
 result:=public.lumen_daily_week('2026-11-24');
 assert result->>'scoring'='points';
 assert exists(select 1 from lumen_commands.daily_week_finalized where monday='2026-11-23'),'past points week becomes readable';
 assert not exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday='2026-11-23'),'historical week keeps its points';

 -- 7. Droits et effacement.
 assert not has_function_privilege('anon','public.lumen_daily_catchup_begin(date,text)','execute');
 assert has_function_privilege('authenticated','public.lumen_daily_catchup(date)','execute');
 assert not has_function_privilege('authenticated','lumen_commands.daily_week_chrono_finalize(date)','execute');
 assert not has_table_privilege('authenticated','lumen_commands.daily_week_chrono_standings','select');
 perform set_config('request.jwt.claim.sub','',true);
 perform lumen_privacy.review_erasure(p,array[]::text[]);
 perform lumen_privacy.erase_account(p,array[]::text[],'ERASE LUMEN '||p::text);
 assert not exists(select 1 from lumen_commands.daily_week_chrono_standings where user_id=p);
 assert not exists(select 1 from lumen_commands.daily_week_chrono_friends where user_id=p or member_id=p);
 assert exists(select 1 from lumen_commands.daily_week_chrono_standings where user_id=a),'other players keep their history';
end $$;
rollback;
