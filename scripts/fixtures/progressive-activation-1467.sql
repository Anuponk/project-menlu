-- #1467: disposable database only. Stable groups, one step at a time, a regression limited to
-- the pilots, low traffic, and a return to off which changes nothing the players own.
\set ON_ERROR_STOP on
begin;
create temp table people as select gen_random_uuid() as id,g as n from generate_series(1,1000) g;
insert into auth.users(id,email_confirmed_at) select id,now() from people;
delete from public.lumen_sync_health; -- other fixtures; rolled back
create function pg_temp.refused(q text,expected text) returns void language plpgsql as $$
begin execute q;raise exception 'accepted: %',q;
exception when others then if sqlerrm not like '%'||expected||'%' then raise exception '% instead of %',sqlerrm,expected;end if;end $$;
create function pg_temp.members(p text) returns uuid[] language sql as $$ select coalesce(array_agg(id order by id),'{}') from people where lumen_commands.feature_active(p,id) $$;
do $$
declare small uuid[];large uuid[];r jsonb;t0 timestamptz:=now()-interval '6 days';before bigint;
begin
 assert not lumen_commands.feature_active('nouvelle_fonction',(select id from people limit 1)),'unknown name is closed';
 perform pg_temp.refused($q$select lumen_commands.set_feature_stage('nouvelle_fonction','pilot','trop vite')$q$,'one step at a time');
 perform pg_temp.refused($q$select lumen_commands.set_feature_stage('nouvelle_fonction','team','')$q$,'reason');
 perform lumen_commands.set_feature_stage('nouvelle_fonction','team','essai équipe',10,null,t0);
 insert into lumen.internal_capabilities(user_id,capability) select id,'nouvelle_fonction_preview' from people where n=1;
 assert pg_temp.members('nouvelle_fonction')=(select array_agg(id) from people where n=1),'team only';
 perform lumen_commands.set_feature_stage('nouvelle_fonction','pilot','petit groupe',10,null,t0);
 small:=pg_temp.members('nouvelle_fonction');
 assert cardinality(small) between 60 and 150,'about one account in ten: '||cardinality(small);
 assert small=pg_temp.members('nouvelle_fonction'),'same group at each reading';
 assert not lumen_commands.feature_active('nouvelle_fonction',null),'no account, no pilot';
 assert (select count(*) from people where lumen_commands.pilot_member('autre_fonction',id,10) and id=any(small))<40,'another function has another group';
 assert (lumen_commands.feature_report('nouvelle_fonction',now())->>'verdict')='insufficient','nobody seen yet';
 perform pg_temp.refused($q$select lumen_commands.set_feature_stage('nouvelle_fonction','all','tout le monde')$q$,'written test reference');
 -- A healthy pilot: everybody starts.
 insert into public.lumen_sync_health(user_id,event,outcome,app_version,recorded_at)
  select id,'hydration_ready','ok','1.11.1+2000 · abcdef0',at from people,unnest(array[now()-interval '5 days',now()-interval '1 day']) at;
 r:=lumen_commands.feature_report('nouvelle_fonction',now());
 assert r->>'verdict'='ok' and (r->>'pilots')::integer=cardinality(small),r::text;
 assert lumen_commands.feature_report('nouvelle_fonction',t0+interval '2 days')->>'verdict'='wait','three days at least';
 -- Growing keeps the first members.
 perform lumen_commands.set_feature_stage('nouvelle_fonction','pilot','plus large',30,null,now()-interval '60 hours');
 large:=pg_temp.members('nouvelle_fonction');
 assert small<@large and cardinality(large)>cardinality(small),'growing never removes anybody';
 -- A regression limited to the pilots.
 insert into public.lumen_sync_health(user_id,event,outcome,reason,app_version,recorded_at)
  select id,'hydration_failed','failed','integrity','1.11.1+2000 · abcdef0',now()-interval '1 hour' from people where id=any(large) and n%5=0;
 r:=lumen_commands.feature_report('nouvelle_fonction',now());
 assert r->>'verdict'='stop' and (r->>'others_affected')::integer=0,r::text;
 perform pg_temp.refused($q$select lumen_commands.set_feature_stage('nouvelle_fonction','all','quand même',null,'recette 12')$q$,'go back to off');
 -- Off at once; what the players own has not moved.
 select count(*) into before from lumen_commands.canonical_receipts;
 create temp table owned as select (select md5(coalesce(string_agg(s::text,'' order by user_id),'')) from lumen.profile_snapshots s) as profiles,
  (select md5(coalesce(string_agg(e::text,'' order by user_id,entitlement),'')) from lumen.entitlements e) as rights,
  (select md5(coalesce(string_agg(s::text,'' order by user_id,quest_id,grid_revision),'')) from lumen_commands.ranking_scores s) as scores;
 perform lumen_commands.set_feature_stage('nouvelle_fonction','off','régression du groupe pilote');
 assert cardinality(pg_temp.members('nouvelle_fonction'))=0,'off for everybody, team included';
 assert (select profiles from owned)=(select md5(coalesce(string_agg(s::text,'' order by user_id),'')) from lumen.profile_snapshots s)
  and (select rights from owned)=(select md5(coalesce(string_agg(e::text,'' order by user_id,entitlement),'')) from lumen.entitlements e)
  and (select scores from owned)=(select md5(coalesce(string_agg(s::text,'' order by user_id,quest_id,grid_revision),'')) from lumen_commands.ranking_scores s),'nothing owned changed';
 assert (select array_agg(stage order by id) from lumen_commands.progressive_feature_audit where name='nouvelle_fonction')=array['team','pilot','pilot','off'],'history';
 -- Low traffic: a written human test opens the last step.
 perform lumen_commands.set_feature_stage('petite_fonction','team','essai équipe');
 perform lumen_commands.set_feature_stage('petite_fonction','pilot','petit groupe',5);
 perform lumen_commands.set_feature_stage('petite_fonction','all','trop peu de joueurs',null,'recette #1467');
 assert cardinality(pg_temp.members('petite_fonction'))=1000;
 assert not has_function_privilege('authenticated','lumen_commands.set_feature_stage(text,text,text,integer,text,timestamptz)','execute')
  and not has_function_privilege('anon','lumen_commands.feature_active(text,uuid)','execute'),'no direct call from a client';
end $$;
rollback;
select 'progressive activation 1467 ok';
