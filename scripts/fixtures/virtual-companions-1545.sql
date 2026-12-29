-- #1545 : les 30 compagnons virtuels. Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid,p_anonymous boolean default false) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',p_anonymous)::text,true)
$$;
create or replace function pg_temp.player(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000154500'||lpad(n::text,2,'0'))::uuid
$$;
-- La médiane affichée d'une liste de temps.
create or replace function pg_temp.mid(p jsonb) returns numeric language sql immutable as $$
 select percentile_cont(0.5) within group(order by (x->>'score')::integer)::numeric from jsonb_array_elements(p) x
$$;

do $$
declare
 r integer[]:=array[53,53,61,61,61,61,89,90,89,104];
 m numeric[]:=array[46,22,51,37,95.5,36,54,49,60,124.5];
 want integer[]:=array[133,55,153,153,239,90,223,123,223,312];
 i integer; k numeric; got integer; q text; rev integer; theory integer; b jsonb; before jsonb; after jsonb; list jsonb; again jsonb;
 d date:=lumen_commands.daily_today()-1; opens timestamptz; closes timestamptz; n integer; third integer; seen jsonb;
begin
 -- 1. La règle, sur les dix premières quêtes relevées le 29/12. Q4 tombe exactement sur la
 --    borne haute (B = 74 = 2 x 37), incluse par la règle : la théorie est gardée (153). Le
 --    ticket annonçait 93, la valeur d'une borne exclue.
 for i in 1..10 loop
  k:=lumen_commands.companion_reference(r[i],10,m[i]);
  select percentile_disc(0.5) within group(order by score) into got from lumen_commands.companion_quest_times('q'||i,k);
  assert got=want[i],format('Q%s: %s attendu %s',i,got,want[i]);
 end loop;
 assert lumen_commands.companion_reference(53,9,22)=53,'9 joueurs : la théorie';
 assert lumen_commands.companion_reference(53,10,22)=22,'10 joueurs : l''étalonnage';
 assert lumen_commands.companion_reference(53,0,null)=53,'aucun joueur';
 -- Bornes incluses : B=ceil(1,2*50)=60, soit 1,2 M pour M=50 et 2 M pour M=30.
 assert lumen_commands.companion_reference(50,10,50)=50 and lumen_commands.companion_reference(50,10,30)=50,'bornes exactes';
 assert lumen_commands.companion_reference(50,10,50.5)=50.5 and lumen_commands.companion_reference(50,10,29.5)=29.5,'juste au-delà';

 -- 2. Chaque quête du catalogue : 30 compagnons distincts, un temps valide chacun.
 assert (select count(*) from lumen_commands.companions)=30;
 assert not exists(select 1 from lumen_commands.quest_rules g cross join lateral (
   select count(*) as c,count(distinct t.level) as ids,min(t.score) as lo,sum(t.score) as total
   from lumen_commands.companion_quest_times(g.quest_id,g.ranking_reference_seconds) t) z
  where z.c<>30 or z.ids<>30 or z.lo<>ceil(g.ranking_reference_seconds*1.2)),'un trou ou un doublon dans le catalogue';
 -- Niveau propre : le plus rapide des compagnons le reste nettement, sans être figé.
 assert (select avg(slot) from (select t.level,row_number() over(partition by g.quest_id order by t.score) as slot
   from (select quest_id from lumen_commands.quest_rules order by quest_id limit 60) g
   cross join lateral lumen_commands.companion_quest_times(g.quest_id,100) t) z where level=0)<8,'le niveau se retrouve d''une grille à l''autre';

 -- 3. Étalonnage sur des joueurs fictifs : 9 puis 10, compte interne et doublon exclus.
 insert into auth.users(id) select pg_temp.player(x) from generate_series(1,40) x;
 insert into lumen.profiles(user_id,nickname) select pg_temp.player(x),'P1545-'||x from generate_series(1,40) x;
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select pg_temp.player(x),'P1545-'||x,true from generate_series(1,40) x
  on conflict(user_id) do update set participating=true;
 select z.quest_id,z.grid_revision,z.ranking_reference_seconds into q,rev,theory from lumen_commands.quest_rules z
  where not exists(select 1 from lumen_commands.ranking_scores s where s.quest_id=z.quest_id)
   and lumen_commands.petite_ourse_previous_grid(z.quest_id,z.grid_revision) is null order by z.quest_id desc limit 1;
 perform pg_temp.act(pg_temp.player(1));
 before:=public.lumen_companions('quest',q,rev);
 assert jsonb_array_length(before->'companions')=30 and before->'virtual'='true','une aventure déserte est peuplée';
 assert not (before->'companions'->0) ?| array['user_id','key','mine','place','position'],'ni compte, ni rang';
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty)
  select pg_temp.player(x),q,rev,4+x,case when x=1 then 5 else 0 end from generate_series(1,9) x;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(10),q,rev,1,0);
 insert into lumen.internal_capabilities(user_id,capability) select pg_temp.player(10),capability
  from (select coalesce((select capability from lumen.internal_capabilities limit 1),'test_tools') as capability) c;
 perform lumen_commands.companion_calibrate(q);
 assert not exists(select 1 from lumen_commands.companion_calibration where quest_id=q),'9 joueurs et un compte interne : pas d''étalonnage';
 -- Une ancienne révision du même joueur ne compte pas deux fois.
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(2),q,rev+7,1,0);
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(11),q,rev,14,0);
 -- 6,7,8,9,10,10,11,12,13,14 : médiane 10.
 perform lumen_commands.companion_calibrate(q);
 assert (select players=10 and median_seconds=10 from lumen_commands.companion_calibration where quest_id=q),
  (select to_jsonb(c)::text from lumen_commands.companion_calibration c where quest_id=q);
 list:=public.lumen_companions('quest',q,rev);
 -- Figé : un nouveau joueur très rapide ne change rien sans recalcul demandé.
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(12),q,rev,2,0);
 perform pg_temp.act(pg_temp.player(30));
 assert public.lumen_companions('quest',q,rev)=list,'mêmes temps pour tous, stables entre deux recalculs';
 perform lumen_commands.companion_calibrate(q);
 assert (select players=11 and median_seconds=10 from lumen_commands.companion_calibration where quest_id=q);
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(13),q,rev,3,0);
 perform lumen_commands.companion_calibrate(q);
 assert (select median_seconds=9.5 from lumen_commands.companion_calibration where quest_id=q),'médiane à la demi-seconde';
 begin perform public.lumen_companions('quest',q,rev+1); raise exception 'revision inconnue acceptée'; exception when invalid_parameter_value then null; end;

 -- 4. Les classements officiels ne les voient pas : podium humain, effectif humain.
 b:=public.lumen_ranking_board(q,rev);
 assert (b->>'realParticipants')::integer=13 and not exists(select 1 from jsonb_array_elements(b->'rows') x where (x->>'virtual')::boolean),b::text;
 delete from lumen_commands.ranking_scores where quest_id=q and user_id<>pg_temp.player(1);
 perform pg_temp.act(pg_temp.player(1));
 b:=public.lumen_ranking_board(q,rev);
 assert jsonb_array_length(b->'top')=1 and b->'personal'->'place'='1',b::text;
 b:=public.lumen_competition_ranking('quest',q,rev);
 assert (b->>'participants')::integer=1 and jsonb_array_length(b->'rows')=1,b::text;

 -- 5. Un pseudo de compagnon ne se prend pas ; un joueur qui l'avait déjà le garde.
 begin update lumen.profiles set nickname=' orion75 ' where user_id=pg_temp.player(1); raise exception 'pseudo de compagnon accepté';
 exception when unique_violation then null; end;
 alter table lumen.profiles disable trigger companion_nickname_guard;
 update lumen.profiles set nickname='Orion75' where user_id=pg_temp.player(1);
 alter table lumen.profiles enable trigger companion_nickname_guard;
 list:=public.lumen_companions('quest',q,rev)->'companions';
 assert exists(select 1 from jsonb_array_elements(list) x where x->>'nickname'='Orion75 ✦')
  and not exists(select 1 from jsonb_array_elements(list) x where x->>'nickname'='Orion75'),'deux Orion75 à l''écran';
 update lumen.profiles set nickname='P1545-1' where user_id=pg_temp.player(1);

 -- 6. Défi du jour, journée terminée. h humains classés, un toutes les 10 minutes.
 opens:=(d::timestamp at time zone 'Europe/Paris'); closes:=lumen_commands.daily_closes_at(d);
 delete from lumen_commands.daily_runs where day=d;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision) values(d,q,rev)
  on conflict(day) do update set quest_id=excluded.quest_id,grid_revision=excluded.grid_revision;
 for i in 1..31 loop
  insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
   values(pg_temp.player(i),d,'c1545-'||i,q,rev,opens,'completed',100+i,0,0,0,100+i,opens+i*interval '10 minutes');
  select count(*),min(score) into n,got from lumen_commands.companion_daily_times(d,closes);
  assert n=case when i<3 then 0 when i<=5 then 15 when i<=10 then 12 when i<=20 then 8 when i<=30 then 4 else 0 end,format('%s humains : %s compagnons',i,n);
  select x.score into third from lumen_commands.daily_runs x where x.day=d order by x.score offset 2 limit 1;
  assert n=0 or got>third,format('%s humains : un compagnon passe le podium',i);
  -- Aucun sous 1,2 fois la médiane ; la plupart entre 2 et 5 fois.
  assert n=0 or (select bool_and(score>=1.2*102) and count(*) filter(where score between 2*102 and 5*(100+(i+1)/2.0)+1)*2>n
   from lumen_commands.companion_daily_times(d,closes)),format('%s humains : répartition',i);
 end loop;

 -- 7. Dans la journée : arrivées réparties, temps qui ne bougent plus.
 delete from lumen_commands.daily_runs where day=d and user_id in (select pg_temp.player(x) from generate_series(6,40) x);
 assert not exists(select 1 from lumen_commands.companion_daily_times(d,opens+interval '30 minutes')),'personne au moment du 3e humain';
 select jsonb_object_agg(level,score) into seen from lumen_commands.companion_daily_times(d,opens+interval '12 hours');
 select count(*) into n from jsonb_object_keys(seen);
 assert n between 6 and 9,format('%s arrivés à midi',n);
 -- Un humain très lent, plus tard : la médiane change, pas les temps déjà affichés.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
  values(pg_temp.player(6),d,'c1545-late',q,rev,opens,'completed',9000,0,0,0,9000,opens+interval '13 hours');
 select jsonb_object_agg(level,score) into after from lumen_commands.companion_daily_times(d,closes);
 assert not exists(select 1 from jsonb_each(seen) e where after ? e.key and after->e.key<>e.value),'un temps affiché a changé';
 -- Trois ex æquo puis un score du podium invalidé : les places 1 à 3 restent humaines.
 update lumen_commands.daily_runs set score=400,seconds=400 where day=d;
 select x.score into third from lumen_commands.daily_runs x where x.day=d order by x.score offset 2 limit 1;
 assert (select min(score) from lumen_commands.companion_daily_times(d,closes))>third,'ex æquo';
 delete from lumen_commands.daily_runs where day=d and user_id=pg_temp.player(1);
 assert (select min(score) from lumen_commands.companion_daily_times(d,closes))>third,'après retrait';
 delete from lumen_commands.daily_runs where day=d and user_id in (pg_temp.player(2),pg_temp.player(3),pg_temp.player(4));
 assert not exists(select 1 from lumen_commands.companion_daily_times(d,closes)),'moins de 3 humains : aucun compagnon, même après coup';

 -- 8. Accès et arrêt.
 begin perform public.lumen_companions('week',null,null,d); raise exception 'semaine acceptée'; exception when invalid_parameter_value then null; end;
 begin perform public.lumen_companions('daily',null,null,lumen_commands.daily_today()+1); raise exception 'jour futur accepté';
 exception when invalid_parameter_value or insufficient_privilege then null; end;
 update lumen_commands.companion_control set quests=false;
 assert public.lumen_companions('quest',q,rev)->'companions'='[]'::jsonb,'arrêt immédiat';
 update lumen_commands.companion_control set quests=true;
end $$;
-- Rien n'est lisible ni modifiable directement par un joueur.
do $$ begin
 assert not has_table_privilege('authenticated','lumen_commands.companion_calibration','select')
  and not has_function_privilege('authenticated','lumen_commands.companion_calibrate(text)','execute')
  and not has_function_privilege('authenticated','lumen_commands.companion_export()','execute')
  and not has_function_privilege('anon','public.lumen_companions(text,text,integer,date)','execute')
  and has_function_privilege('authenticated','public.lumen_companions(text,text,integer,date)','execute');
end $$;
set local role authenticated;
do $$ begin
 perform pg_temp.act(pg_temp.player(1));
 perform public.lumen_companions('quest',(select 'base-q001'),0);
exception when invalid_parameter_value then null; -- révision fictive : seul le droit d'appel compte ici
end $$;
rollback;
\echo 'virtual companions #1545: ok'
