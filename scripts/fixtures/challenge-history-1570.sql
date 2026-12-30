-- #1570 : « Mes défis » rend au joueur les défis qu'il a relevés (lien ou invitation),
-- et garde parmi les 50 défis envoyés celui qui vient de recevoir un résultat.
-- Identités jetables ; tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
 select set_config('request.jwt.claim.sub',coalesce(p_user::text,''),true),
  set_config('request.jwt.claims',case when p_user is null then '' else json_build_object('sub',p_user,'role','authenticated')::text end,true)
$$;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000157000'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.c(n integer) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-000015701'||lpad(n::text,3,'0'))::uuid $$;

do $$
declare r jsonb; first jsonb; sent jsonb; n integer;
begin
 insert into auth.users(id) select pg_temp.p(x) from generate_series(1,3) x;
 insert into lumen.profiles(user_id,nickname,nickname_ready) select pg_temp.p(x),'H1570-'||x,true from generate_series(1,3) x;

 -- Le cas du 30/12 : un nouveau compte (1) partage un lien, le compte habituel (2) le relève
 -- et gagne. Aucune invitation ciblée.
 insert into lumen.social_challenges(id,puzzle_id,sender_user_id,sender_display_name,source_duration_seconds,source_autonomy,created_at)
  values(pg_temp.c(1),12,pg_temp.p(1),'Ancien-nom',98,true,now()-interval '1 hour');
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status,started_at,completed_at,duration_seconds,autonomy,speed,mastery,assistance_used)
  values(pg_temp.c(1),pg_temp.p(2),'u:'||pg_temp.p(2),'H1570-2','completed',now()-interval '40 minutes',now()-interval '30 minutes',84,true,false,false,false);
 -- Le compte habituel a déjà envoyé 55 défis, relevés un par heure ; le plus ancien vient
 -- de recevoir le dernier résultat.
 insert into lumen.social_challenges(id,puzzle_id,sender_user_id,sender_display_name,source_duration_seconds,source_autonomy,created_at)
  select pg_temp.c(100+x),12,pg_temp.p(2),'H1570-2',90,true,now()-(60+x)*interval '1 day' from generate_series(1,55) x;
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status,started_at,completed_at,duration_seconds,autonomy)
  select pg_temp.c(100+x),pg_temp.p(3),'u:'||pg_temp.p(3),'H1570-3','completed',now()-interval '5 minutes'-(55-x)*interval '1 hour',now()-interval '1 minute'-(55-x)*interval '1 hour',95,true
  from generate_series(1,55) x;
 -- Un défi relevé par le compte habituel, encore en cours, et une invitation ciblée.
 insert into lumen.social_challenges(id,puzzle_id,sender_user_id,sender_display_name,source_duration_seconds,source_autonomy,created_at)
  values(pg_temp.c(2),13,pg_temp.p(3),'H1570-3',61,true,now()-interval '2 hours');
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id) values(pg_temp.c(2),pg_temp.p(2));
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status,started_at)
  values(pg_temp.c(2),pg_temp.p(2),'u:'||pg_temp.p(2),'H1570-2','started',now()-interval '10 minutes');
 -- Sa propre grille rejouée par lui-même n'est pas un défi reçu.
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status,started_at,completed_at,duration_seconds)
  values(pg_temp.c(101),pg_temp.p(2),'u:'||pg_temp.p(2),'H1570-2','completed',now()-interval '2 minutes',now()-interval '1 minute',80);
 -- Un invité relève le lien du nouveau compte.
 insert into lumen.social_challenge_participations(challenge_id,participant_anonymous_id,participant_key,participant_display_name,status,started_at,completed_at,duration_seconds,autonomy)
  values(pg_temp.c(1),'anon-1570','a:anon-1570','Invité','completed',now()-interval '20 minutes',now()-interval '15 minutes',120,true);

 -- 1. Le gagnant retrouve son duel, avec les deux temps, la date du résultat et le bon nom.
 perform pg_temp.act(pg_temp.p(2));
 r:=public.lumen_list_played_challenges_v1(null,null);
 assert jsonb_array_length(r)=2,'deux défis relevés, ni doublon ni défi à soi : '||r;
 first:=r->0;
 assert first->>'challenge_id'=pg_temp.c(2)::text and first->>'participant_status'='started','le plus récent d''abord (tentative en cours)';
 assert first->'source_duration_seconds'='null'::jsonb and first->'source_autonomy'='null'::jsonb,'la référence reste cachée tant que la tentative n''est pas finie';
 assert (first->>'invited')::boolean,'invitation ciblée signalée';
 first:=r->1;
 assert first->>'challenge_id'=pg_temp.c(1)::text and first->>'participant_status'='completed';
 assert first->>'sender_display_name'='H1570-1','pseudo actuel de l''émetteur, pas l''instantané';
 assert first->>'source_duration_seconds'='98' and first->>'participant_duration_seconds'='84','les deux temps, jamais inventés';
 assert first->>'participant_completed_at' is not null and not (first->>'invited')::boolean,'date du résultat ; défi par lien';
 assert not r::text like '%'||pg_temp.p(1)::text||'%' and not r::text like '%'||pg_temp.p(2)::text||'%','aucun identifiant de compte';

 -- 2. L'émetteur voit le même duel une fois, chez lui.
 perform pg_temp.act(pg_temp.p(1));
 assert public.lumen_list_played_challenges_v1(null,null)='[]'::jsonb,'l''émetteur n''a rien relevé';
 sent:=public.lumen_list_quest_challenges_v2(null,null);
 assert jsonb_array_length(sent)=1 and jsonb_array_length(sent->0->'participants')=2,'une ligne par participant : '||sent;

 -- 3. Les 50 défis envoyés rendus sont les plus récemment actifs : le plus ancien, relevé
 -- aujourd'hui, y figure (avant #1570, il était le 55e par date de création et disparaissait).
 perform pg_temp.act(pg_temp.p(2));
 sent:=public.lumen_list_quest_challenges_v2(null,null);
 assert jsonb_array_length(sent)=50,'limite inchangée';
 assert exists(select 1 from jsonb_array_elements(sent) e where e->>'challenge_id'=pg_temp.c(155)::text),'le défi le plus ancien relevé aujourd''hui reste visible';
 assert exists(select 1 from jsonb_array_elements(sent) e where e->>'challenge_id'=pg_temp.c(101)::text),'celui qui vient d''être joué aussi';

 -- 4. Le joueur qui a relevé 55 défis en reçoit 50, les plus récents d'abord.
 perform pg_temp.act(pg_temp.p(3));
 r:=public.lumen_list_played_challenges_v1(null,null);
 assert jsonb_array_length(r)=50 and r->0->>'challenge_id'=pg_temp.c(155)::text,'50 au plus, par date de résultat';
 select count(*) into n from jsonb_array_elements(r) e where e->>'challenge_id'=pg_temp.c(101)::text;
 assert n=0,'le plus ancien résultat sort de la fenêtre';

 -- 5. Un invité retrouve le sien par son identifiant local ; sans identifiant, rien.
 perform pg_temp.act(null);
 r:=public.lumen_list_played_challenges_v1('anon-1570',null);
 assert jsonb_array_length(r)=1 and r->0->>'participant_display_name'='Invité' and r->0->>'source_duration_seconds'='98';
 assert public.lumen_list_played_challenges_v1(null,null)='[]'::jsonb and public.lumen_list_played_challenges_v1('',null)='[]'::jsonb;

 -- 6. Lecture seule : aucune ligne écrite ni marquée lue.
 assert not exists(select 1 from lumen.social_challenge_participations where sender_read_at is not null and challenge_id=pg_temp.c(1));
 -- 7. Ouvert aux joueurs et aux invités, comme la liste des défis envoyés.
 assert has_function_privilege('authenticated','public.lumen_list_played_challenges_v1(text,text)','execute');
 assert has_function_privilege('anon','public.lumen_list_played_challenges_v1(text,text)','execute');
 raise notice 'challenge history 1570: ok';
end $$;
rollback;
