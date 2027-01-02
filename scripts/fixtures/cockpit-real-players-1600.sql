-- #1600 : un porteur de droit interne marqué `real_player` compte comme un joueur dans chaque indicateur ;
-- sans marqueur il reste interne ; retirer le marqueur rend l'état d'avant. Se rejoue sur la base du
-- cockpit, sur celle des versions et sur la base complète. Identités fictives ; tout est annulé.
begin;
-- Aucune lecture du cockpit ne demande plus « une capacité, n'importe laquelle ? » à la table.
do $$
declare f text;
begin
 select string_agg(p.oid::regprocedure::text,', ') into f from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where (s.nspname='lumen_cockpit' and p.proname<>'players' or s.nspname='public' and p.proname like 'lumen\_admin\_%' or p.proname='test_journey')
   and (p.prosrc ~ 'from lumen\.internal_capabilities (\w) where \1\.user_id\s*=\s*\w+\.\w+\s*\)' or p.prosrc like '%(select distinct user_id from lumen.internal_capabilities)%');
 assert f is null,'still reads any capability: '||f;
 assert not has_function_privilege('authenticated','lumen_commands.internal_accounts()','EXECUTE'),'private';
 assert not has_function_privilege('anon','lumen_commands.internal_accounts()','EXECUTE'),'private';
end $$;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000001600'||lpad(n::text,2,'0'))::uuid $$;
insert into auth.users(id) select pg_temp.p(n) from unnest(array[1,2,3]) n;
insert into lumen.internal_capabilities(user_id,capability) values
 (pg_temp.p(1),'analytics_cockpit'),(pg_temp.p(2),'ux_v2_preview'),(pg_temp.p(2),'daily_preview'),(pg_temp.p(3),'analytics_test_account');
select set_config('request.jwt.claim.sub',pg_temp.p(1)::text,true),
 set_config('request.jwt.claims',json_build_object('sub',pg_temp.p(1),'role','authenticated','is_anonymous',false)::text,true);
do $$
declare
 today date:=(now() at time zone 'Europe/Paris')::date;
 noon timestamptz:=((today-1)+time '12:00') at time zone 'Europe/Paris';
 central boolean:=to_regprocedure('lumen_cockpit.campaign(date,date,uuid,boolean)') is not null and to_regprocedure('lumen_cockpit.shop_funnel(uuid,date,date,boolean)') is not null;
 full_db boolean:=to_regprocedure('public.lumen_admin_activity(integer,boolean,text,text[])') is not null;
 o0 jsonb; o1 jsonb; a0 jsonb; a1 jsonb; n integer;
begin
 if full_db then
  insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
   select pg_temp.p(x),'r1600-'||x,(select quest_id from lumen_commands.ranking_groups limit 1),0,noon,noon,true from unnest(array[1,2,3]) x;
 elsif central then
  insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,issued_at)
   select pg_temp.p(x),'r1600-'||x,(select quest_id from lumen_commands.ranking_groups limit 1),noon from unnest(array[1,2,3]) x;
 end if;
 if central then
  select count(*) into n from lumen_cockpit.campaign(today-1,today) where player in (pg_temp.p(1),pg_temp.p(2),pg_temp.p(3));
  assert n=0,'internal accounts stay out';
  o0:=lumen_cockpit.overview(pg_temp.p(1),today-1,today);
 end if;
 if full_db then a0:=public.lumen_admin_activity(7,false,'all'); end if;

 insert into lumen.internal_capabilities(user_id,capability) values (pg_temp.p(1),'real_player'),(pg_temp.p(2),'real_player');
 assert (select count(*)=1 from lumen_commands.internal_accounts() v where v.user_id in (pg_temp.p(1),pg_temp.p(2),pg_temp.p(3))),'only the test account stays internal';
 assert (select count(*)=2 from lumen.internal_capabilities where user_id=pg_temp.p(2) and capability<>'real_player'),'rights untouched';
 if central then
  select count(*) into n from lumen_cockpit.campaign(today-1,today) where player in (pg_temp.p(1),pg_temp.p(2),pg_temp.p(3));
  assert n=2,'each real player once, the test account never: '||n;
  o1:=lumen_cockpit.overview(pg_temp.p(1),today-1,today);
  assert o1-'asOf'<>o0-'asOf','the overview counts them';
 end if;
 if full_db then
  a1:=public.lumen_admin_activity(7,false,'all');
  assert a1-'asOf'-'generatedAt'<>a0-'asOf'-'generatedAt','the activity reading counts them';
  assert not lumen_commands.test_journey(pg_temp.p(2)) and lumen_commands.test_journey(pg_temp.p(3)),'guest readings use the same rule';
  update auth.users set raw_app_meta_data='{"lumen_qa":"true"}' where id=pg_temp.p(2);
  assert lumen_commands.test_journey(pg_temp.p(2)),'an explicit QA profile stays a test journey';
 end if;

 delete from lumen.internal_capabilities where capability='real_player' and user_id in (pg_temp.p(1),pg_temp.p(2));
 if central then assert lumen_cockpit.overview(pg_temp.p(1),today-1,today)-'asOf'=o0-'asOf','reversible'; end if;
 if full_db then assert public.lumen_admin_activity(7,false,'all')-'asOf'-'generatedAt'=a0-'asOf'-'generatedAt','reversible'; end if;
 raise notice 'real players 1600: cockpit %, full database %',central,full_db;
end $$;
rollback;
