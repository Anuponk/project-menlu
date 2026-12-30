-- #1564 : les compagnons complètent une liste jusqu'à 10 puis s'effacent. Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',false)::text,true)
$$;
create or replace function pg_temp.player(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000156400'||lpad(n::text,2,'0'))::uuid
$$;
do $$
declare
 q text; rev integer; i integer; n integer; got integer; third integer; list jsonb; previous jsonb; b jsonb; full_list jsonb;
 d date:=lumen_commands.daily_today()-1; opens timestamptz; closes timestamptz; seen jsonb; after jsonb;
begin
 assert (select fill_to=10 and quests and daily from lumen_commands.companion_control),'réglage par défaut : 10, sans toucher aux interrupteurs';
 insert into auth.users(id) select pg_temp.player(x) from generate_series(1,40) x;
 insert into lumen.profiles(user_id,nickname) select pg_temp.player(x),'P1564-'||x from generate_series(1,40) x;
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select pg_temp.player(x),'P1564-'||x,true from generate_series(1,40) x
  on conflict(user_id) do update set participating=true;
 select z.quest_id,z.grid_revision into q,rev from lumen_commands.quest_rules z
  where not exists(select 1 from lumen_commands.ranking_scores s where s.quest_id=z.quest_id)
   and lumen_commands.petite_ourse_previous_grid(z.quest_id,z.grid_revision) is null order by z.quest_id desc limit 1;
 perform pg_temp.act(pg_temp.player(40));

 -- 1. Quête déserte : 10 repères, répartis sur les 30 temps (places 2, 5, 8… 29).
 list:=public.lumen_companions('quest',q,rev)->'companions';
 assert jsonb_array_length(list)=10,list::text;
 assert not (list->0) ?| array['user_id','key','mine','place','position'],'ni compte, ni rang';
 assert (select array_agg(p.place order by p.place) from (
   select t.level,row_number() over(order by t.score,t.level)::integer as place
   from lumen_commands.companion_quest_times(q,(select ranking_reference_seconds from lumen_commands.quest_rules where quest_id=q and grid_revision=rev)) t) p
  where exists(select 1 from jsonb_array_elements(list) x where (x->>'id')::integer=p.level))=array[2,5,8,11,14,17,20,23,26,29],'répartition';

 -- 2. Chaque joueur classé en retire un ; ceux qui restent gardent nom et temps.
 previous:=list;
 for i in 1..12 loop
  insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(i),q,rev,3+i,0);
  list:=public.lumen_companions('quest',q,rev)->'companions';
  assert jsonb_array_length(list)=greatest(10-i,0),format('%s joueurs : %s compagnons',i,jsonb_array_length(list));
  assert not exists(select 1 from jsonb_array_elements(list) x where not previous @> jsonb_build_array(x)),format('%s joueurs : un compagnon a changé',i);
  previous:=list;
 end loop;
 -- Un joueur retiré du classement ou sans pseudo prêt n'est pas affiché : il ne compte pas.
 delete from lumen_commands.ranking_scores where quest_id=q and user_id in (select pg_temp.player(x) from generate_series(5,12) x);
 assert jsonb_array_length(public.lumen_companions('quest',q,rev)->'companions')=6;
 update lumen.profiles set ranking_opted_out=true where user_id=pg_temp.player(1);
 update lumen_commands.ranking_members set participating=false where user_id=pg_temp.player(2);
 assert jsonb_array_length(public.lumen_companions('quest',q,rev)->'companions')=8,'retiré et non inscrit ne comptent pas';
 update lumen.profiles set ranking_opted_out=false where user_id=pg_temp.player(1);
 update lumen_commands.ranking_members set participating=true where user_id=pg_temp.player(2);
 -- Une ancienne révision du même joueur ne le compte pas deux fois.
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(3),q,rev+7,1,0);
 assert jsonb_array_length(public.lumen_companions('quest',q,rev)->'companions')=6;

 -- 3. Les classements officiels ne les voient toujours pas.
 b:=public.lumen_competition_ranking('quest',q,rev);
 assert (b->>'participants')::integer=4 and jsonb_array_length(b->'rows')=4
  and not exists(select 1 from jsonb_array_elements(b->'rows') x where (x->>'virtual')::boolean),b::text;
 b:=public.lumen_ranking_board(q,rev);
 assert (b->>'realParticipants')::integer=4 and not exists(select 1 from jsonb_array_elements(b->'rows') x where (x->>'virtual')::boolean),b::text;

 -- 4. Le nombre visé se règle sans publication ; zéro ou l'arrêt : plus personne.
 update lumen_commands.companion_control set fill_to=6;
 assert jsonb_array_length(public.lumen_companions('quest',q,rev)->'companions')=2;
 update lumen_commands.companion_control set fill_to=0;
 assert public.lumen_companions('quest',q,rev)->'companions'='[]'::jsonb;
 begin update lumen_commands.companion_control set fill_to=16; raise exception 'nombre visé hors bornes accepté';
 exception when check_violation then null; end;
 update lumen_commands.companion_control set fill_to=10,quests=false;
 assert public.lumen_companions('quest',q,rev)->'companions'='[]'::jsonb,'arrêt immédiat';
 update lumen_commands.companion_control set quests=true;

 -- 5. Défi du jour, journée terminée : rien avant le 3e joueur, puis jamais plus de 10 lignes.
 opens:=(d::timestamp at time zone 'Europe/Paris'); closes:=lumen_commands.daily_closes_at(d);
 delete from lumen_commands.daily_runs where day=d;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision) values(d,q,rev)
  on conflict(day) do update set quest_id=excluded.quest_id,grid_revision=excluded.grid_revision;
 for i in 1..12 loop
  insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
   values(pg_temp.player(i),d,'c1564-'||i,q,rev,opens,'completed',100+i,0,0,0,100+i,opens+i*interval '10 minutes');
  select count(*),min(score) into n,got from lumen_commands.companion_daily_times(d,closes);
  assert n=case when i<3 then 0 else greatest(10-i,0) end,format('%s humains : %s compagnons',i,n);
  select x.score into third from lumen_commands.daily_runs x where x.day=d order by x.score offset 2 limit 1;
  assert n=0 or got>third,format('%s humains : un compagnon passe le podium',i);
 end loop;

 -- 6. Dans la journée : arrivées réparties, temps figés, le dernier arrivé s'efface.
 delete from lumen_commands.daily_runs where day=d and user_id in (select pg_temp.player(x) from generate_series(4,40) x);
 assert not exists(select 1 from lumen_commands.companion_daily_times(d,opens+interval '30 minutes')),'personne au moment du 3e humain';
 select jsonb_object_agg(level,score) into seen from lumen_commands.companion_daily_times(d,opens+interval '12 hours');
 select count(*) into n from jsonb_object_keys(seen);
 assert n between 2 and 5,format('%s arrivés à midi',n);
 select count(*) into n from lumen_commands.companion_daily_times(d,closes);
 assert n=7,format('%s en fin de journée pour 3 humains',n);
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
  values(pg_temp.player(6),d,'c1564-late',q,rev,opens,'completed',9000,0,0,0,9000,opens+interval '13 hours');
 select jsonb_object_agg(level,score) into after from lumen_commands.companion_daily_times(d,closes);
 assert (select count(*) from jsonb_object_keys(after))=6,'un joueur de plus : un compagnon de moins';
 assert not exists(select 1 from jsonb_each(seen) e where after ? e.key and after->e.key<>e.value),'un temps affiché a changé';
 assert not exists(select 1 from jsonb_object_keys(seen) k where not after ? k),'un compagnon déjà arrivé a disparu avant les derniers';
 -- Le nombre visé vaut aussi pour le Défi (la lecture publique du Défi exige le module ouvert : hors de cette base).
 update lumen_commands.companion_control set fill_to=5;
 assert (select count(*) from lumen_commands.companion_daily_times(d,closes))=1,'5 visés, 4 humains : un seul';
 update lumen_commands.companion_control set fill_to=10;
 delete from lumen_commands.daily_runs where day=d and user_id in (pg_temp.player(2),pg_temp.player(3));
 assert not exists(select 1 from lumen_commands.companion_daily_times(d,closes)),'moins de 3 humains : aucun compagnon';
end $$;
do $$ begin
 assert not has_function_privilege('authenticated','lumen_commands.companion_quest_fill(text,numeric,integer,integer)','execute')
  and not has_table_privilege('authenticated','lumen_commands.companion_control','select')
  and not has_function_privilege('anon','public.lumen_companions(text,text,integer,date)','execute')
  and has_function_privilege('authenticated','public.lumen_companions(text,text,integer,date)','execute')
  and has_function_privilege('authenticated','lumen_commands.companions_read(text,text,integer,date)','execute');
end $$;
rollback;
\echo 'companions fill #1564: ok'
