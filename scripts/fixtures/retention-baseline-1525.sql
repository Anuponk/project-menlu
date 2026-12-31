-- #1525 : la requête de référence, sur des parcours fictifs. Tout est annulé.
begin;
alter table auth.users add column if not exists is_anonymous boolean not null default false;
alter table auth.users add column if not exists created_at timestamptz default now();
create or replace function pg_temp.noon(p_days integer) returns timestamptz language sql as $$
 select ((((now() at time zone 'Europe/Paris')::date+p_days)+time '12:00') at time zone 'Europe/Paris') $$;
create or replace function pg_temp.g(n integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000001525'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.play(n integer,p_quest text,p_won boolean,p_at timestamptz,p_kind text default 'new') returns void language sql as $$
 insert into lumen_commands.guest_attempts(guest,attempt_id,rev,quest_id,kind,started_at,outcome,last_signal,last_at,platform,version)
 values(pg_temp.g(n),'r1525-'||n||'-'||p_quest||'-'||p_kind,1,p_quest,p_kind,p_at,case when p_won then 'won' else 'open' end,case when p_won then 'end' else 'background' end,p_at,'web','1.2.3') $$;
delete from lumen_commands.guest_attempts; delete from lumen_commands.guest_journeys;
delete from auth.users where is_anonymous;
-- 1 à 12 : débutants d'il y a dix jours. 13 : arrivé ce matin. 14 : interne. 15 : joueur revenu,
-- déjà loin. 16 : retrouve un compte existant.
insert into auth.users(id,is_anonymous,created_at) select pg_temp.g(n),true,pg_temp.noon(case when n=13 then 0 else -10 end) from generate_series(1,16) n;
insert into auth.users(id,is_anonymous,created_at) values(pg_temp.g(90),false,pg_temp.noon(-9)),(pg_temp.g(91),false,pg_temp.noon(-9)),(pg_temp.g(92),false,pg_temp.noon(-60)) on conflict do nothing;
insert into lumen_commands.guest_merges(guest,account,merged_at) values(pg_temp.g(1),pg_temp.g(90),pg_temp.noon(-9)),(pg_temp.g(14),pg_temp.g(91),pg_temp.noon(-9)),(pg_temp.g(16),pg_temp.g(92),pg_temp.noon(-9));
insert into lumen.internal_capabilities(user_id,capability) values(pg_temp.g(91),'analytics_cockpit') on conflict do nothing;
insert into lumen_commands.guest_journeys(guest,rev,entry,shown_at,first_action_at,last_signal,last_at,platform,version,days)
 select pg_temp.g(n),1,'direct',u.created_at,case when n<>12 then u.created_at end,'background',u.created_at,'web','1.2.3',
  array[(u.created_at at time zone 'Europe/Paris')::date]||case when n in (1,2) then array[(u.created_at at time zone 'Europe/Paris')::date+1] else '{}' end
   ||case when n=1 then array[(u.created_at at time zone 'Europe/Paris')::date+7] else '{}' end
 from generate_series(1,16) n join auth.users u on u.id=pg_temp.g(n);
-- 12 ouvre et ne joue pas ; 11 commence sans gagner ; 10 gagne Q1 ; 1 à 9 gagnent Q2 ; 1 à 5 gagnent Q6 via journal, 6 via run sans date de victoire ; 1 et 2 passent réellement en Q7.
select pg_temp.play(n,'base-q001',n<=10,pg_temp.noon(-10)) from generate_series(1,11) n;
select pg_temp.play(n,'base-q002',true,pg_temp.noon(-10)) from generate_series(1,9) n;
select pg_temp.play(n,'base-q006',true,pg_temp.noon(-10)) from generate_series(1,5) n;
select pg_temp.play(1,'base-q007',false,pg_temp.noon(-10)+interval '1 minute');
-- Le second chemin positif a un reçu Q6 et un démarrage Q7 enregistré sans journal.
insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at)
 values(pg_temp.g(2),'r1525-2-base-q006-new',jsonb_build_object('questId','base-q006'),'{}',pg_temp.noon(-10));
insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
 values(pg_temp.g(2),'q7-run-start-1525','base-q007',0,pg_temp.noon(-10)+interval '1 minute',pg_temp.noon(-10)+interval '1 minute',true);
-- Q7 antérieure, simultanée, reçue sans démarrage attesté, ou Q6 sans date de victoire.
select pg_temp.play(3,'base-q007',false,pg_temp.noon(-10)-interval '1 minute');
select pg_temp.play(4,'base-q007',false,pg_temp.noon(-10));
insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at)
 values(pg_temp.g(5),'q7-receipt-only-1525',jsonb_build_object('questId','base-q007'),'{}',pg_temp.noon(-10)+interval '1 minute');
insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible,result)
 values(pg_temp.g(6),'q6-run-only-1525','base-q006',0,pg_temp.noon(-10),pg_temp.noon(-10),true,'{}');
select pg_temp.play(6,'base-q007',false,pg_temp.noon(-10)+interval '1 minute');
select pg_temp.play(3,'base-q003',true,pg_temp.noon(-10),'challenge');
select pg_temp.play(13,'base-q001',true,pg_temp.noon(0)),pg_temp.play(14,'base-q001',true,pg_temp.noon(-10)),
 pg_temp.play(15,'base-q040',true,pg_temp.noon(-10)),pg_temp.play(16,'base-q001',true,pg_temp.noon(-10));
\set requete `cat scripts/retention-baseline.sql`
create temp table bilan as :requete
do $$
declare b jsonb:=(select bilan::jsonb from bilan); t jsonb;
begin
 t:=b->'segments'->0;
 assert t @> '{"segment":"tous","profils":13,"q1_commencee":12,"q1_gagnee":11,"q2_gagnee":9,"q6_gagnee":6,"q6_victoire_datee":5,"q6_puis_q7":2,"compte":1,"defi":1}',t::text;
 -- Celui de ce matin n'est ni un retour ni une absence.
 assert t @> '{"j1_echu":12,"j1_revenu":2,"j7_echu":12,"j7_revenu":1,"revenu_un_jour":2}',t::text;
 assert b#>>'{ecartes,internes}'='1' and b->>'pas_debutants'='2',b::text;
 assert (select bool_and((s->>'profils')::integer>=10) from jsonb_array_elements(b->'segments') s) and (b->>'segments_trop_petits')::integer>=1;
 assert exists(select 1 from jsonb_array_elements(b->'arrets') a where a->>'quete'='aucune tentative');
 assert b::text !~ '00000000-0000-4000','aucune identité dans le bilan';
end $$;
rollback;
\echo 'retention baseline #1525: ok'
