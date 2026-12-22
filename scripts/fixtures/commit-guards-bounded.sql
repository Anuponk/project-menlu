-- Validation de quête : les trois contrôles allégés répondent comme avant, cas par cas.
-- L'ancienne version de chaque contrôle est reconstruite à partir de la fonction installée.
-- Identités jetables ; tout est annulé à la fin.
begin;
set local track_functions='all';
do $$
declare d text;
begin
 -- protect_legacy_authority : ancienne lecture, ancienne comparaison, ancienne écriture.
 d:=replace(pg_get_functiondef('lumen_commands.protect_legacy_authority()'::regprocedure),E'\r','');
 assert position('commit-guards-bounded' in d)>0,'legacy guard reads each large value once';
 d:=replace(d,' -- commit-guards-bounded: each large value is read once.
 v_projection jsonb;v_authority jsonb;v_previous jsonb;
','');
 d:=replace(d,' if (new.payload->''legacyVictoryRevision'') is distinct from to_jsonb(v.revision)
 then raise exception using errcode=''22023'',message=''legacy victory command required; preserve pending data and update client'';end if;
 v_projection:=lumen_commands.legacy_projection(new.payload);
 v_authority:=v.projection->''performances'';
 if tg_op=''UPDATE'' then v_previous:=old.payload->''performances'';end if;
 if lumen_commands.legacy_reward_projection(v_projection) is distinct from lumen_commands.legacy_reward_projection(v.projection)',
' if (new.payload->''legacyVictoryRevision'') is distinct from to_jsonb(v.revision)
  or lumen_commands.legacy_reward_projection(new.payload) is distinct from lumen_commands.legacy_reward_projection(v.projection)');
 d:=replace(d,'v_authority#>array[v_entry.key,''attempts'']','v.projection#>array[''performances'',v_entry.key,''attempts'']');
 d:=replace(d,'v_previous#>array[v_entry.key,''attempts'']','old.payload#>array[''performances'',v_entry.key,''attempts'']');
 d:=replace(d,'set projection=v_projection
 where user_id=new.user_id and projection is distinct from v_projection;','set projection=lumen_commands.legacy_projection(new.payload)
 where user_id=new.user_id and projection is distinct from lumen_commands.legacy_projection(new.payload);');
 assert position('v_projection' in d)=0 and position('v_previous' in d)=0,'former legacy guard rebuilt';
 execute replace(d,'lumen_commands.protect_legacy_authority()','lumen_commands.protect_legacy_authority_reference()');
 -- protect_canonical_snapshot : sans le passage direct des quêtes identiques.
 d:=replace(pg_get_functiondef('lumen.protect_canonical_snapshot()'::regprocedure),E'\r','');
 assert position('if incoming is not distinct from quest.value then continue;end if;' in d)>0,'identical entries pass directly';
 d:=replace(d,'   -- commit-guards-bounded: an identical entry satisfies every check below.
   if incoming is not distinct from quest.value then continue;end if;
','');
 assert position('commit-guards-bounded' in d)=0,'former canonical guard rebuilt';
 execute replace(d,'lumen.protect_canonical_snapshot()','lumen.protect_canonical_snapshot_reference()');
end $$;
create temp table guard_new(user_id uuid,payload jsonb);
create temp table guard_old(user_id uuid,payload jsonb);
grant all on guard_new,guard_old to public;
create trigger legacy before insert or update on guard_new for each row execute function lumen_commands.protect_legacy_authority();
create trigger legacy before insert or update on guard_old for each row execute function lumen_commands.protect_legacy_authority_reference();
create trigger canonical before update on guard_new for each row execute function lumen.protect_canonical_snapshot();
create trigger canonical before update on guard_old for each row execute function lumen.protect_canonical_snapshot_reference();
-- Une réponse : acceptation et autorité historique obtenue, ou code et message du refus.
-- Chaque essai est annulé avant le suivant, autorité comprise.
create function pg_temp.answer(p_table text,p_user uuid,p_before jsonb,p_after jsonb) returns text language plpgsql as $$
declare result text;
begin
 begin
  execute format('alter table pg_temp.%I disable trigger user',p_table);
  execute format('delete from pg_temp.%I',p_table);
  if p_before is not null then execute format('insert into pg_temp.%I values($1,$2)',p_table) using p_user,p_before;end if;
  execute format('alter table pg_temp.%I enable trigger user',p_table);
  if p_before is null then execute format('insert into pg_temp.%I values($1,$2)',p_table) using p_user,p_after;
  else execute format('update pg_temp.%I set payload=$1',p_table) using p_after;end if;
  select 'accepted '||coalesce(md5(projection::text),'none')||' '||coalesce(revision::text,'-') into result
   from (select 1) one left join lumen_commands.legacy_authority a on a.user_id=p_user;
  raise exception using errcode='P0099',message=result;
 exception when sqlstate 'P0099' then return sqlerrm;
  when others then return sqlstate||' '||sqlerrm;
 end;
end $$;
do $$
declare
 u constant uuid:='00000000-0000-4000-8000-0000000bfe01';
 nobody constant uuid:='00000000-0000-4000-8000-0000000bfe02';
 q text[];good jsonb;c record;a_new text;a_old text;accepted integer:=0;refused integer:=0;
begin
 insert into auth.users(id) values(u),(nobody);
 select array_agg(quest_id order by quest_id) into q from (select quest_id from lumen_commands.quest_rules
  where legacy_index is null and grid_revision<=1 order by quest_id limit 3) x;
 good:=jsonb_build_object('xp',40,'shards',2,'legacyVictoryRevision',3,'autonomousWins',2,
  'solved','{"0":1,"1":1}'::jsonb,'stars','{"0":1}'::jsonb,'challenges','{}'::jsonb,'noHint','{"0":1}'::jsonb,'badges','{}'::jsonb,
  'performances','{"0":{"version":3,"attempts":4,"bestTime":50,"badges":{"speed":true},"lastQualifiedAt":"2026-12-01T00:00:00Z"},"1":{"version":3,"attempts":2,"badges":{}}}'::jsonb,
  'canonicalQuestState',jsonb_build_object(q[1],'{"solved":true,"stars":1,"badges":{"speed":true},"note":"first"}'::jsonb,q[2],'{"solved":true,"badges":{}}'::jsonb));
 insert into lumen_commands.legacy_authority(user_id,revision,projection) values(u,3,lumen_commands.legacy_projection(good));
 for c in select * from (values
  ('valid profile',u,good,true),
  ('unrelated field',u,good||'{"daily":{"dates":{}}}',true),
  ('attempt counter raised',u,jsonb_set(good,'{performances,0,attempts}','6'),true),
  ('qualification time only',u,jsonb_set(good,'{performances,0,lastQualifiedAt}','"2026-12-20T00:00:00Z"'),true),
  ('historical best time changed',u,jsonb_set(good,'{performances,0,bestTime}','40'),false),
  ('no authority yet',nobody,good,true),
  ('new canonical quest',u,jsonb_set(good,array['canonicalQuestState',q[3]],'{"solved":true}'),true),
  ('canonical badge gained',u,jsonb_set(good,array['canonicalQuestState',q[2],'badges'],'{"autonomy":true}'),true),
  ('wrong revision',u,good||'{"legacyVictoryRevision":4}',false),
  ('missing revision',u,good-'legacyVictoryRevision',false),
  ('historical quest added',u,jsonb_set(good,'{solved,2}','1'),false),
  ('historical star removed',u,good#-'{stars,0}',false),
  ('historical badge changed',u,jsonb_set(good,'{performances,0,badges}','{"speed":false}'),false),
  ('autonomous wins changed',u,good||'{"autonomousWins":3}',false),
  ('attempt counter lowered',u,jsonb_set(good,'{performances,0,attempts}','3'),false),
  ('attempt counter malformed',u,jsonb_set(good,'{performances,0,attempts}','"4"'),false),
  ('xp lowered',u,good||'{"xp":10}',false),
  ('xp malformed',u,good||'{"xp":"40"}',false),
  ('performances malformed',u,good||'{"performances":[]}',false),
  ('canonical quest removed',u,good#-array['canonicalQuestState',q[1]],false),
  ('canonical metadata changed',u,jsonb_set(good,array['canonicalQuestState',q[1],'note'],'"other"'),false),
  ('canonical badge removed',u,jsonb_set(good,array['canonicalQuestState',q[1],'badges'],'{}'),false),
  ('canonical map malformed',u,good||'{"canonicalQuestState":[]}',false)
 ) cases(label,owner,payload,expected) loop
  for i in 1..3 loop -- création, mise à jour depuis un profil valide, réécriture à l'identique
   a_new:=pg_temp.answer('guard_new',c.owner,case i when 2 then good when 3 then c.payload end,c.payload);
   a_old:=pg_temp.answer('guard_old',c.owner,case i when 2 then good when 3 then c.payload end,c.payload);
   assert a_new=a_old,format('%s (%s): %s instead of %s',c.label,i,a_new,a_old);
   if i=2 then assert (a_new like 'accepted%')=c.expected,format('%s: %s',c.label,a_new);end if;
   if a_new like 'accepted%' then accepted:=accepted+1;else refused:=refused+1;end if;
  end loop;
 end loop;
 assert accepted>=21 and refused>=33,format('%s accepted, %s refused',accepted,refused);
 raise notice 'commit guards: % accepted and % refused answers identical',accepted,refused;
end $$;
-- ranking_legacy_badges_changed : seule une résolution ou un badge historique relance le
-- calcul des points ; le reste de la projection ne le relance plus.
create function pg_temp.refreshes() returns bigint language sql as $$
 select coalesce((select calls from pg_stat_xact_user_functions where funcname='ranking_refresh_quest'),0)$$;
do $$
declare
 u constant uuid:='00000000-0000-4000-8000-0000000bfe03';
 base jsonb;q0 text;before_calls bigint;
begin
 insert into auth.users(id) values(u);
 select q.quest_id into q0 from lumen_commands.quest_rules q join lumen_commands.ranking_groups g using(quest_id) where q.legacy_index=0;
 assert q0 is not null,'first historical quest is ranked';
 base:='{"solved":{"0":1},"stars":{},"challenges":{},"noHint":{},"autonomousWins":0,"performances":{"0":{"badges":{"autonomy":false,"noError":false}}}}';
 insert into lumen_commands.legacy_authority(user_id,revision,projection) values(u,1,base);
 before_calls:=pg_temp.refreshes();
 update lumen_commands.legacy_authority set revision=2,projection=base||'{"autonomousWins":1,"stars":{"0":1}}' where user_id=u;
 assert pg_temp.refreshes()=before_calls,'stars, wins and revision recompute nothing';
 update lumen_commands.legacy_authority set projection=jsonb_set(projection,'{performances,0,attempts}','5') where user_id=u;
 assert pg_temp.refreshes()=before_calls,'an unrelated performance field recomputes nothing';
 update lumen_commands.legacy_authority set projection=jsonb_set(projection,'{performances,0,badges,autonomy}','true') where user_id=u;
 assert pg_temp.refreshes()=before_calls+1,'a new historical badge recomputes its quest';
 update lumen_commands.legacy_authority set projection=jsonb_set(projection,'{solved,0}','0') where user_id=u;
 assert pg_temp.refreshes()=before_calls+2,'a resolution change recomputes its quest';
end $$;
rollback;
