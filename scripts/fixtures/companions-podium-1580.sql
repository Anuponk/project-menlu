-- #1580 : les temps simulés d'une quête restent derrière les premiers joueurs. Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',false)::text,true)
$$;
create or replace function pg_temp.player(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000158000'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.marks(q text,rev integer) returns jsonb language sql as $$
 select coalesce(jsonb_object_agg(x->>'id',(x->>'score')::integer),'{}') from jsonb_array_elements(public.lumen_companions('quest',q,rev)->'companions') x $$;
do $$
declare
 q text; rev integer; i integer; n integer; list jsonb; base jsonb; again jsonb; threshold integer; official jsonb; d jsonb; picked integer;
 scores integer[]:=array[40,55,70,90,70,300,45,2000,61,62,63];
begin
 insert into auth.users(id) select pg_temp.player(x) from generate_series(1,20) x;
 insert into lumen.profiles(user_id,nickname) select pg_temp.player(x),'P1580-'||x from generate_series(1,20) x;
 insert into lumen_commands.ranking_members(user_id,nickname,participating)
  select pg_temp.player(x),'P1580-'||x,true from generate_series(1,20) x on conflict(user_id) do update set participating=true;
 update lumen_commands.companion_control set quests=true,daily=true,fill_to=10;
 select z.quest_id,z.grid_revision into q,rev from lumen_commands.quest_rules z
  where not exists(select 1 from lumen_commands.ranking_scores s where s.quest_id=z.quest_id)
   and lumen_commands.petite_ourse_previous_grid(z.quest_id,z.grid_revision) is null order by z.quest_id desc limit 1;
 perform pg_temp.act(pg_temp.player(20));
 base:=pg_temp.marks(q,rev);
 assert (select count(*) from jsonb_object_keys(base))=10 and not exists(
  select 1 from jsonb_each_text(base) b join lumen_commands.companion_quest_times(q,(select ranking_reference_seconds from lumen_commands.quest_rules where quest_id=q)) t
   on t.level=b.key::integer where t.score<>b.value::integer),'sans joueur : les temps de #1545';

 -- 0 à 11 joueurs, avec égalités et un temps très lent.
 for i in 1..11 loop
  insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(i),q,rev,scores[i]-10,10);
  list:=pg_temp.marks(q,rev);
  select count(*) into n from jsonb_object_keys(list);
  assert n=greatest(10-i,0),format('%s joueurs : %s compagnons',i,n);
  select x into threshold from unnest(scores[1:i]) x order by x offset least(i,3)-1 limit 1;
  assert not exists(select 1 from jsonb_each_text(list) x where x.value::integer<=threshold),format('%s joueurs : un temps simulé atteint le podium (%s) : %s',i,threshold,list);
  assert (select count(distinct value) from jsonb_each_text(list))=n,'deux temps simulés égaux';
  assert not exists(select 1 from jsonb_each_text(list) x where (base->>x.key)::integer>x.value::integer),'un temps simulé raccourci';
  assert pg_temp.marks(q,rev)=list,'un rafraîchissement change un temps';
  -- L'ordre des compagnons ne change pas.
  assert (select array_agg(key order by value::integer) from jsonb_each_text(list)) is not distinct from (select array_agg(key order by (base->>key)::integer) from jsonb_object_keys(list) key),'ordre';
 end loop;
 official:=public.lumen_competition_ranking('quest',q,rev);
 assert (official->>'participants')::integer=11 and (official->'top'->0->>'score')::integer=40,official::text;

 -- Trois joueurs lents : tout le monde passe derrière le 3e, puis revient quand il s'améliore.
 delete from lumen_commands.ranking_scores where quest_id=q;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values
  (pg_temp.player(1),q,rev,50,0),(pg_temp.player(2),q,rev,60,0),(pg_temp.player(3),q,rev,3000,30);
 list:=pg_temp.marks(q,rev);
 assert (select min(value::integer) from jsonb_each_text(list))>3030 and (select count(*) from jsonb_object_keys(list))=7,list::text;
 official:=public.lumen_competition_ranking('quest',q,rev);
 assert (official->>'participants')::integer=3 and (official->'top'->2->>'score')::integer=3030,'le 3e joueur garde sa place et son temps';
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty) values(pg_temp.player(4),q,rev,65,0);
 again:=pg_temp.marks(q,rev);
 assert not exists(select 1 from jsonb_each_text(again) x where x.value::integer<=65 or x.value::integer>(list->>x.key)::integer),'le seuil suit le nouveau 3e';
 -- Retrait d'un des trois premiers : le joueur lent redevient 3e et reste protégé.
 update lumen.profiles set ranking_opted_out=true where user_id=pg_temp.player(4);
 assert pg_temp.marks(q,rev)=list,'retrait';

 -- Le duel d'entraînement part du temps affiché.
 select key::integer into picked from jsonb_each_text(list) order by value::integer limit 1;
 d:=public.lumen_virtual_duel('create',null,picked,q,rev);
 assert (d->>'source_duration_seconds')::integer=(list->>picked::text)::integer,d::text;

 -- L'arrêt reste immédiat.
 update lumen_commands.companion_control set quests=false;
 assert pg_temp.marks(q,rev)='{}'::jsonb;
end $$;
do $$ begin
 assert not has_function_privilege('authenticated','lumen_commands.companion_quest_fill(text,numeric,integer,integer,integer)','execute')
  and to_regprocedure('lumen_commands.companion_quest_fill(text,numeric,integer,integer)') is null
  and has_function_privilege('authenticated','lumen_commands.companions_read(text,text,integer,date)','execute')
  and not has_function_privilege('anon','public.lumen_companions(text,text,integer,date)','execute');
end $$;
rollback;
\echo 'companions podium #1580: ok'
