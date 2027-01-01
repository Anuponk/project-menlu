-- #1582 : un invité de test, rattaché ou non, ne compte dans aucune statistique d'invités.
-- Identités fictives ; tout est annulé.
begin;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000001582'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.noon(p_days integer) returns timestamptz language sql as $$
 select ((((now() at time zone 'Europe/Paris')::date+p_days)+time '12:00') at time zone 'Europe/Paris') $$;
-- Une identité invitée complète : Q1 à Q7, invitation de compte, provenance, retour à J+1.
create or replace function pg_temp.play(n integer) returns void language plpgsql as $$
begin
 insert into auth.users(id,is_anonymous,created_at) values(pg_temp.p(n),true,pg_temp.noon(-10));
 insert into lumen_commands.guest_journeys(guest,rev,entry,shown_at,first_action_at,last_signal,last_at,platform,version,days)
  values(pg_temp.p(n),1,'direct',pg_temp.noon(-10),pg_temp.noon(-10),'background',pg_temp.noon(-10),'web','1.2.3',
   array[(pg_temp.noon(-10) at time zone 'Europe/Paris')::date,(pg_temp.noon(-9) at time zone 'Europe/Paris')::date]);
 insert into lumen_commands.guest_attempts(guest,attempt_id,rev,quest_id,kind,started_at,outcome,last_signal,last_at,platform,version)
  values(pg_temp.p(n),'r1582-'||n,1,'base-q001','new',pg_temp.noon(-10),'won','end',pg_temp.noon(-10),'web','1.2.3');
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at)
  values(pg_temp.p(n),'r1582-q6-'||n,'{"questId":"base-q006"}','{}',pg_temp.noon(-10));
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
  values(pg_temp.p(n),'r1582-q7-'||n,'planned-real-01-q07',0,pg_temp.noon(-9),pg_temp.noon(-9),true);
 insert into lumen_commands.signup_funnel(journey,step,detail,first_at,last_at)
  values(pg_temp.p(n),'invite_shown','quest_milestone',pg_temp.noon(-10),pg_temp.noon(-10));
 insert into lumen_commands.acquisition_sources(identity,source,method,arrived_at,opened_at,platform,entry,destination)
  values(pg_temp.p(n),'linkedin','tagged_link',pg_temp.noon(-10),pg_temp.noon(-10),'desktop','game','web');
end $$;
create or replace function pg_temp.readings(p_internal boolean) returns jsonb language sql as $$
 select jsonb_build_object(
  'journeys',public.lumen_admin_guest_journeys_1504(14,p_internal,true)-'list'-'hiddenInternal'-'hiddenSuspect'-'includeInternal',
  'funnel',public.lumen_admin_signup_funnel_1360(14,168,p_internal)-'includeInternal',
  'voluntary',public.lumen_admin_voluntary_signup_1365(14,p_internal)-'includeInternal'-'split'-'beforeFrom'-'afterFrom',
  'acquisition',(select count(*) from lumen_commands.acquisition_players(pg_temp.noon(-12),now()) a where p_internal or not a.internal))
$$;
delete from lumen_commands.signup_funnel; delete from lumen_commands.guest_attempts; delete from lumen_commands.guest_journeys;
delete from lumen_commands.acquisition_sources; delete from lumen_commands.ranking_runs;
delete from lumen_commands.legacy_receipts where request->>'questId'='base-q006';
update auth.users set created_at=now()-interval '400 days' where is_anonymous;
insert into auth.users(id,is_anonymous,created_at) values(pg_temp.p(90),false,now()-interval '400 days'),
 (pg_temp.p(91),false,now()-interval '90 days'),(pg_temp.p(92),false,now()-interval '90 days') on conflict do nothing;
insert into lumen.internal_capabilities(user_id,capability) values(pg_temp.p(90),'analytics_cockpit'),(pg_temp.p(92),'analytics_test_account');
select set_config('request.jwt.claim.sub',pg_temp.p(90)::text,true),
 set_config('request.jwt.claims',json_build_object('sub',pg_temp.p(90),'role','authenticated','is_anonymous',false)::text,true);

-- Deux vrais invités, l'un rattaché au vrai compte 91, qui joue aussi de son côté.
select pg_temp.play(1),pg_temp.play(2);
insert into lumen_commands.guest_merges(guest,account,merged_at) values(pg_temp.p(2),pg_temp.p(91),pg_temp.noon(-9));
insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
 values(pg_temp.p(91),'r1582-account','planned-real-01-q08',0,pg_temp.noon(-2),pg_temp.noon(-2),true);
create temp table before_tests as select pg_temp.readings(false) as r;

-- Quatre invités de test : chacun des deux marqueurs sans compte ; un marqué puis rattaché au vrai
-- compte 91 ; un non marqué rattaché à un compte interne.
select pg_temp.play(n) from generate_series(3,6) n;
insert into lumen.internal_capabilities(user_id,capability) values(pg_temp.p(3),'analytics_test_account'),(pg_temp.p(5),'analytics_test_account');
update auth.users set raw_app_meta_data='{"lumen_qa":true}' where id=pg_temp.p(4);
insert into lumen_commands.guest_merges(guest,account,merged_at) values(pg_temp.p(5),pg_temp.p(91),pg_temp.noon(-9)),(pg_temp.p(6),pg_temp.p(92),pg_temp.noon(-9));
do $$
declare before_ jsonb:=(select r from before_tests); now_ jsonb:=pg_temp.readings(false); every_ jsonb:=pg_temp.readings(true); k text; kept text;
begin
 assert (before_#>>'{journeys,profiles}')::integer=2 and (before_#>>'{funnel,cohort}')::integer=2
  and (before_->>'acquisition')::integer=2 and (before_#>>'{voluntary,active,total}')::integer=2,before_::text;
 foreach k in array array['journeys','funnel','voluntary','acquisition'] loop
  assert now_->k=before_->k,format('%s change avec les invités de test : %s au lieu de %s',k,now_->k,before_->k);
 end loop;
 assert pg_temp.readings(false)=now_,'même résultat après actualisation';
 -- Le vrai compte reste compté une fois, pour sa propre activité.
 assert (now_#>>'{voluntary,active,accounts}')::integer=1,now_::text;
 -- À la demande, tout le monde est montré ; les exclus sont comptés à part.
 assert (every_#>>'{journeys,profiles}')::integer=6 and (every_#>>'{funnel,cohort}')::integer=6 and (every_->>'acquisition')::integer=6,every_::text;
 assert (public.lumen_admin_guest_journeys_1504(14,false,true)->>'hiddenInternal')::integer=4;
 select string_agg(right(guest::text,2),',' order by guest) into kept from lumen_commands.guest_journey_rows(pg_temp.noon(-12)) where not internal;
 assert kept='01,02',kept;
 -- Un compte absent n'est pas un signe de test, un marqueur faux non plus.
 update auth.users set raw_app_meta_data='{"lumen_qa":false}' where id=pg_temp.p(1);
 assert not lumen_commands.test_journey(pg_temp.p(1)) and not lumen_commands.test_journey(pg_temp.p(2),pg_temp.p(91));
 assert not has_function_privilege('authenticated','lumen_commands.test_journey(uuid,uuid)','execute');
end $$;
\set requete `cat scripts/retention-baseline.sql`
create temp table bilan as :requete
do $$
declare b jsonb:=(select bilan::jsonb from bilan);
begin
 assert b#>>'{ecartes,internes}'='4' and (b->'segments'->0->>'profils')::integer=1 and b->>'pas_debutants'='1',b::text;
end $$;
rollback;
\echo 'guest test journeys #1582: ok'
