-- Contrôle des essais de quête (lumen_commands.protect_quest_runs) : la version qui lit la
-- carte une fois répond comme l'ancienne, cas par cas, et coûte nettement moins sur un gros
-- profil. L'ancienne version est reconstruite à partir de la fonction installée.
-- Identités jetables ; tout est annulé à la fin.
begin;
do $$
declare d text;
begin
 select pg_get_functiondef('lumen_commands.protect_quest_runs()'::regprocedure) into d;
 assert position('quest-runs-guard-bounded' in d)>0 and position('new_states->r.quest_id' in d)>0,'the map is read once';
 d:=replace(d,'incoming:=new_states->r.quest_id;','incoming:=new.payload->''canonicalQuestState''->r.quest_id;');
 assert position('new_states->r.quest_id' in d)=0;
 execute replace(d,'lumen_commands.protect_quest_runs()','lumen_commands.protect_quest_runs_reference()');
end $$;
-- Tables d'essai : seul le contrôle étudié s'y exécute.
create temp table guard_new(user_id uuid,payload jsonb);
create temp table guard_old(user_id uuid,payload jsonb);
create trigger guard before insert or update on guard_new for each row execute function lumen_commands.protect_quest_runs();
create trigger guard before insert or update on guard_old for each row execute function lumen_commands.protect_quest_runs_reference();
create function pg_temp.answer(p_table text,p_user uuid,p_before jsonb,p_after jsonb) returns text language plpgsql as $$
begin
 execute format('delete from pg_temp.%I',p_table);
 if p_before is null then execute format('insert into pg_temp.%I values($1,$2)',p_table) using p_user,p_after;
 else
  execute format('alter table pg_temp.%I disable trigger guard',p_table);
  execute format('insert into pg_temp.%I values($1,$2)',p_table) using p_user,p_before;
  execute format('alter table pg_temp.%I enable trigger guard',p_table);
  execute format('update pg_temp.%I set payload=$1',p_table) using p_after;
 end if;
 return 'accepted';
exception when others then return sqlstate||' '||sqlerrm;
end $$;
do $$
declare
 u constant uuid:='00000000-0000-4000-8000-0000000bfc01';
 q text[];revised text;revision integer;previous integer;good jsonb;c record;a_new text;a_old text;accepted integer:=0;refused integer:=0;
begin
 insert into auth.users(id) values(u);
 select array_agg(quest_id order by quest_id) into q from (select quest_id from lumen_commands.quest_rules
  where legacy_index is null and grid_revision<=1 order by quest_id limit 4) x;
 assert array_length(q,1)=4,'four canonical quests';
 select quest_id,grid_revision,lumen_commands.petite_ourse_previous_grid(quest_id,grid_revision) into revised,revision,previous
  from lumen_commands.quest_rules where legacy_index is null and grid_revision>1
  order by (lumen_commands.petite_ourse_previous_grid(quest_id,grid_revision) is not null) desc,quest_id limit 1;
 good:=jsonb_build_object('canonicalQuestState',jsonb_build_object(
  q[1],'{"solved":true,"badges":{"speed":true},"runPerformance":{"bestTime":40}}'::jsonb,
  q[2],'{"solved":false,"resetRevision":1,"badges":{},"runPerformance":{}}'::jsonb));
 insert into lumen_commands.quest_run_authority(user_id,quest_id,projection) values
  (u,q[1],'{"badges":{"speed":true},"runPerformance":{"bestTime":40}}');
 insert into lumen_commands.quest_run_authority(user_id,quest_id,projection,reset_info) values
  (u,q[2],good->'canonicalQuestState'->q[2],'{"revision":1,"resetAt":"2026-12-01T00:00:00Z"}');
 if revised is not null then
  good:=jsonb_set(good,array['canonicalQuestState',revised],jsonb_build_object('solved',true,'gridRevision',revision,'badges','{}'::jsonb,'runPerformance','{"bestTime":50}'::jsonb));
  insert into lumen_commands.quest_run_authority(user_id,quest_id,projection) values
   (u,revised,jsonb_build_object('badges','{}'::jsonb,'runPerformance','{"bestTime":50}'::jsonb,'gridRevision',revision));
 end if;
 for c in select * from (values
  ('valid profile',good,true),
  ('unrelated field',good||'{"xp":12}',true),
  ('solved quest without a run',jsonb_set(good,array['canonicalQuestState',q[3]],'{"solved":true}'),true),
  ('changed run',jsonb_set(good,array['canonicalQuestState',q[1],'runPerformance','bestTime'],'39'),false),
  ('changed badges',jsonb_set(good,array['canonicalQuestState',q[1],'badges'],'{"speed":true,"mastery":true}'),false),
  ('missing quest',good#-array['canonicalQuestState',q[1]],false),
  ('missing map',good-'canonicalQuestState',false),
  ('null map',good||'{"canonicalQuestState":null}',false),
  ('list instead of a map',good||'{"canonicalQuestState":[]}',false),
  ('reset evidence without a reset',jsonb_set(good,array['canonicalQuestState',q[1],'resetRevision'],'1'),false),
  ('changed reset quest',jsonb_set(good,array['canonicalQuestState',q[2],'solved'],'true'),false),
  ('run without authority',jsonb_set(good,array['canonicalQuestState',q[4]],'{"runPerformance":{"bestTime":1}}'),false),
  ('older grid',case when revised is not null then jsonb_set(good,array['canonicalQuestState',revised,'gridRevision'],to_jsonb(coalesce(previous,1))) end,null)
 ) cases(label,payload,expected) loop
  if c.payload is null then continue;end if;
  for i in 1..3 loop -- création, mise à jour depuis un profil valide, réécriture à l'identique
   a_new:=pg_temp.answer('guard_new',u,case i when 2 then good when 3 then c.payload end,c.payload);
   a_old:=pg_temp.answer('guard_old',u,case i when 2 then good when 3 then c.payload end,c.payload);
   assert a_new=a_old,format('%s (%s): %s instead of %s',c.label,i,a_new,a_old);
   if c.expected is not null then assert (a_new='accepted')=c.expected,format('%s (%s): %s',c.label,i,a_new);end if;
   if a_new='accepted' then accepted:=accepted+1;else refused:=refused+1;end if;
  end loop;
 end loop;
 raise notice 'quest run guard: % accepted and % refused answers identical',accepted,refused;
end $$;
-- Coût : 1 500 quêtes, un profil de plus de 600 ko. Meilleur de cinq passages.
do $$
declare
 u constant uuid:='00000000-0000-4000-8000-0000000bfc02';p jsonb;t timestamptz;ms_new numeric:=1e9;ms_old numeric:=1e9;
begin
 insert into auth.users(id) values(u);
 insert into lumen_commands.quest_rules select (jsonb_populate_record(null::lumen_commands.quest_rules,to_jsonb(r)||jsonb_build_object('quest_id','guard-bench-'||g))).*
  from (select * from lumen_commands.quest_rules where legacy_index is null and grid_revision<=1 order by quest_id limit 1) r cross join generate_series(1,1500) g;
 select jsonb_build_object('canonicalQuestState',jsonb_object_agg('guard-bench-'||g,jsonb_build_object('solved',true,'badges','{"speed":true}'::jsonb,
  'runPerformance',jsonb_build_object('bestTime',g,'evidence',repeat(md5(g::text),12))))) into p from generate_series(1,1500) g;
 assert octet_length(p::text)>600*1024,'a large profile';
 insert into lumen_commands.quest_run_authority(user_id,quest_id,projection)
  select u,key,value-'solved' from jsonb_each(p->'canonicalQuestState');
 delete from pg_temp.guard_new;delete from pg_temp.guard_old;
 insert into pg_temp.guard_new values(u,p);insert into pg_temp.guard_old values(u,p);
 for i in 1..5 loop
  t:=clock_timestamp();update pg_temp.guard_new set payload=p;ms_new:=least(ms_new,extract(epoch from clock_timestamp()-t)*1000);
  t:=clock_timestamp();update pg_temp.guard_old set payload=p;ms_old:=least(ms_old,extract(epoch from clock_timestamp()-t)*1000);
 end loop;
 raise notice 'quest run guard, 1500 quests: % ms, formerly % ms',round(ms_new),round(ms_old);
 assert ms_new*1.5<ms_old,format('at least 1.5 times faster: %s ms against %s ms',round(ms_new),round(ms_old));
end $$;
rollback;
