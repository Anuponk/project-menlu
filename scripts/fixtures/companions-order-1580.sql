-- #1580 : un temps simulé se range selon son chrono, podium compris. Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',false)::text,true)
$$;
create or replace function pg_temp.player(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000158100'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.marks(q text,rev integer) returns jsonb language sql as $$
 select coalesce(jsonb_object_agg(x->>'id',(x->>'score')::integer),'{}') from jsonb_array_elements(public.lumen_companions('quest',q,rev)->'companions') x $$;
do $$
declare
 q text; rev integer; i integer; n integer; r integer; base jsonb; list jsonb; official jsonb; d jsonb; picked integer; fastest integer;
 jour date:=lumen_commands.daily_today()-1; opens timestamptz; closes timestamptz; seen jsonb; after jsonb;
begin
 insert into auth.users(id) select pg_temp.player(x) from generate_series(1,20) x;
 insert into lumen.profiles(user_id,nickname) select pg_temp.player(x),'P1581-'||x from generate_series(1,20) x;
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select pg_temp.player(x),'P1581-'||x,true from generate_series(1,20) x on conflict(user_id) do update set participating=true;
 update lumen_commands.companion_control set quests=true,daily=true,fill_to=10;
 select z.quest_id,z.grid_revision,z.ranking_reference_seconds into q,rev,r from lumen_commands.quest_rules z
  where not exists(select 1 from lumen_commands.ranking_scores s where s.quest_id=z.quest_id)
   and lumen_commands.petite_ourse_previous_grid(z.quest_id,z.grid_revision) is null order by z.quest_id desc limit 1;
 perform pg_temp.act(pg_temp.player(20));
 base:=pg_temp.marks(q,rev);
 select min(value::integer) into fastest from jsonb_each_text(base);
 assert (select count(*) from jsonb_object_keys(base))=10 and fastest>=ceil(r*1.2),'quête déserte : dix temps, au moins 120 % de la référence';

 -- 1. Joueurs très lents, un ex æquo avec le meilleur temps simulé, puis des joueurs rapides :
 --    aucun temps simulé ne bouge, même quand il occupe les trois premières places.
 for i in 1..11 loop
  insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty)
   values(pg_temp.player(i),q,rev,case when i<=3 then 20000+i when i=4 then fastest-10 else i end,case when i=4 then 10 else 0 end);
  list:=pg_temp.marks(q,rev);
  select count(*) into n from jsonb_object_keys(list);
  assert n=greatest(10-i,0),format('%s joueurs : %s compagnons',i,n);
  assert base @> list,format('%s joueurs : un temps simulé a changé',i);
  assert pg_temp.marks(q,rev)=list,'un rafraîchissement change un temps';
  if i=3 then
   assert (select max(value::integer) from jsonb_each_text(list))<20001,'les temps simulés plus rapides passent devant';
  end if;
 end loop;

 -- 2. L'officiel ne les voit pas.
 delete from lumen_commands.ranking_scores where quest_id=q and user_id in (select pg_temp.player(x) from generate_series(4,11) x);
 official:=public.lumen_competition_ranking('quest',q,rev);
 assert (official->>'participants')::integer=3 and (official->'top'->0->>'score')::integer=20001 and (official->'top'->0->>'place')::integer=1
  and jsonb_array_length(official->'rows')=3,official::text;
 assert (public.lumen_ranking_board(q,rev)->>'realParticipants')::integer=3;

 -- 3. Le duel d'entraînement part du temps affiché.
 list:=pg_temp.marks(q,rev);
 select key::integer into picked from jsonb_each_text(list) order by value::integer limit 1;
 d:=public.lumen_virtual_duel('create',null,picked,q,rev);
 assert (d->>'source_duration_seconds')::integer=(list->>picked::text)::integer,d::text;

 -- 4. Défi du jour : un 3e joueur très lent n'écarte plus personne ; les bornes viennent de la médiane.
 opens:=(jour::timestamp at time zone 'Europe/Paris'); closes:=lumen_commands.daily_closes_at(jour);
 delete from lumen_commands.daily_runs where day=jour;
 insert into lumen_commands.daily_puzzles(day,quest_id,grid_revision) values(jour,q,rev)
  on conflict(day) do update set quest_id=excluded.quest_id,grid_revision=excluded.grid_revision;
 for i in 1..3 loop
  insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
   values(pg_temp.player(i),jour,'c1581-'||i,q,rev,opens,'completed',(array[90,100,5000])[i],0,0,0,(array[90,100,5000])[i],opens+i*interval '10 minutes');
  select count(*) into n from lumen_commands.companion_daily_times(jour,closes);
  assert n=case when i<3 then 0 else 7 end,format('Défi, %s joueurs : %s compagnons',i,n);
 end loop;
 select jsonb_object_agg(level,score) into seen from lumen_commands.companion_daily_times(jour,closes);
 assert not exists(select 1 from jsonb_each_text(seen) x where x.value::integer not between 120 and 500),seen::text;
 assert (select count(*) from jsonb_each_text(seen) x where x.value::integer between 200 and 500)>(select count(*)/2 from jsonb_object_keys(seen)),'majorité entre 2 et 5 fois la médiane';
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at,status,seconds,hint,verify,guided,score,finished_at)
  values(pg_temp.player(4),jour,'c1581-4',q,rev,opens,'completed',50,0,0,0,50,closes-interval '1 minute');
 select jsonb_object_agg(level,score) into after from lumen_commands.companion_daily_times(jour,closes);
 assert seen @> after and (select count(*) from jsonb_object_keys(after))=6,'un joueur de plus retire un compagnon et ne change aucun temps';

 -- 5. L'arrêt reste immédiat.
 update lumen_commands.companion_control set quests=false;
 assert pg_temp.marks(q,rev)='{}'::jsonb;
end $$;
do $$ begin
 assert not has_function_privilege('authenticated','lumen_commands.companion_quest_fill(text,numeric,integer,integer)','execute')
  and not has_function_privilege('authenticated','lumen_commands.companion_daily_times(date,timestamptz)','execute')
  and to_regprocedure('lumen_commands.companion_quest_fill(text,numeric,integer,integer,integer)') is null
  and has_function_privilege('authenticated','lumen_commands.companions_read(text,text,integer,date)','execute')
  and not has_function_privilege('anon','public.lumen_companions(text,text,integer,date)','execute');
end $$;
rollback;
\echo 'companions order #1580: ok'
