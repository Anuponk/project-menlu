-- #1548 : horloge simulée, comptes et abonnements fictifs, aucun envoi. Tout est annulé.
begin;
create or replace function pg_temp.act(p_user uuid) returns void language sql as $$
 select set_config('request.jwt.claim.sub',p_user::text,true),
  set_config('request.jwt.claims',json_build_object('sub',p_user,'role','authenticated','is_anonymous',false)::text,true)
$$;
-- Un passage du service à cet instant : préparer, réserver, autoriser, terminer « sent ».
create or replace function pg_temp.pass(p_now timestamptz) returns jsonb language plpgsql as $$
declare x jsonb; ticket jsonb; result jsonb:='[]';
begin
 perform lumen_commands.prepare_virtual_comeback(p_now);
 for x in select * from jsonb_array_elements(lumen_commands.reserve_social_result_push(p_now,50)) loop
  ticket:=lumen_commands.authorize_social_result_push(p_now,(x->>'reservationId')::uuid);
  if ticket is null then continue; end if;
  result:=result||jsonb_build_array(ticket);
  assert lumen_commands.finish_social_result_push((x->>'reservationId')::uuid,'sent')='sent';
 end loop;
 return result;
end $$;
-- Un passage toutes les 30 minutes entre deux instants : quand part un message, et combien.
create or replace function pg_temp.play(p_from timestamptz,p_to timestamptz) returns timestamptz[] language plpgsql as $$
declare t timestamptz:=p_from; sent timestamptz[]:=array[]::timestamptz[]; n integer;
begin
 while t<=p_to loop
  n:=jsonb_array_length(pg_temp.pass(t));
  for i in 1..n loop sent:=sent||t; end loop;
  t:=t+interval '30 minutes';
 end loop;
 return sent;
end $$;
do $$
declare
 a constant uuid:='00000000-0000-4000-8000-000000154801'; b constant uuid:='00000000-0000-4000-8000-000000154802';
 d1 constant uuid:='00000000-0000-4000-8000-000000154811'; d2 constant uuid:='00000000-0000-4000-8000-000000154812';
 key constant text:='B'||repeat('A',86);
 -- Mercredi 24 mars 2027, 14:00 à Paris (heure d'hiver) ; le 28 mars passe à l'heure d'été.
 t0 constant timestamptz:='2027-03-24 13:00:00+00';
 sent timestamptz[]; r jsonb; q record; ch uuid; n integer; local_times time[];
begin
 -- Livré fermé, et ouvert à personne.
 assert (select not enabled from lumen_commands.feature_flags where name='virtual_comeback');
 assert not exists(select 1 from lumen.internal_capabilities where capability='virtual_comeback_preview');
 insert into auth.users(id) values(a),(b);
 insert into lumen.profiles(user_id,nickname) values(a,'Retour1548'),(b,'Ami1548');
 insert into lumen_commands.ranking_members(user_id,nickname,participating) values(a,'Retour1548',true) on conflict(user_id) do update set participating=true;
 insert into lumen_commands.push_configuration(singleton,vapid_public_key) values(true,key) on conflict(singleton) do update set vapid_public_key=excluded.vapid_public_key;
 insert into lumen_commands.push_social_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at) values
  (a,d1,'https://fcm.googleapis.com/fcm/send/synthetic-1548-1',key,repeat('A',22),'Europe/Paris','fr',t0),
  (a,d2,'https://fcm.googleapis.com/fcm/send/synthetic-1548-2',key,repeat('B',22),'Europe/Paris','fr',t0-interval '1 day');
 insert into lumen_commands.push_social_consents(user_id,category,consented_at) values(a,'virtual_challenge',t0-interval '1 day');
 -- Dix grilles réussies, la plus récente pour situer sa constellation. Les gestes de garde
 -- du classement regardent l'heure réelle : l'historique est posé sans eux.
 set local session_replication_role=replica;
 insert into lumen_commands.ranking_scores(user_id,quest_id,grid_revision,seconds,penalty)
  select a,x.quest_id,x.grid_revision,(x.ranking_reference_seconds*(1.2+0.1*x.n))::integer,0
  from (select z.*,row_number() over(order by z.quest_id) as n from lumen_commands.quest_rules z join lumen_commands.ranking_groups g using(quest_id) order by z.quest_id limit 10) x;
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
  select a,'r1548',s.quest_id,s.grid_revision,t0-interval '5 minutes',t0,true from lumen_commands.ranking_scores s where s.user_id=a order by s.quest_id limit 1;
 set local session_replication_role=origin;
 assert lumen_commands.virtual_comeback_activity(a)=t0,'la dernière partie, pas l''accord ni la réception';

 -- 1. Fermé : rien. Un seul des deux interrupteurs : rien.
 assert pg_temp.play(t0,t0+interval '3 days')='{}';
 update lumen_commands.feature_flags set enabled=true where name='virtual_comeback';
 assert pg_temp.play(t0,t0+interval '3 days')='{}';
 update lumen_commands.feature_flags set enabled=true where name='social_push';
 update lumen_commands.feature_flags set enabled=false where name='virtual_comeback';
 assert pg_temp.play(t0,t0+interval '3 days')='{}';
 assert not exists(select 1 from lumen.virtual_duels where user_id=a),'rien n''est préparé en avance';
 update lumen_commands.feature_flags set enabled=true where name='virtual_comeback';

 -- 2. Soixante jours d'absence, deux appareils, passage à l'heure d'été : quatre messages.
 sent:=pg_temp.play(t0,t0+interval '60 days');
 assert sent=array[t0+interval '48 hours',t0+interval '120 hours',t0+interval '240 hours',t0+interval '480 hours'],sent::text;
 assert (select array_agg(step order by step)='{2,5,10,20}' and count(distinct quest_id)=4 from lumen_commands.virtual_comeback_invitations where user_id=a),'quatre échéances, quatre grilles';
 assert (select count(distinct device_id)=1 and bool_and(device_id=d1) from lumen_commands.push_social_result_dispatches where user_id=a),'un seul appareil';
 -- Le temps annoncé est celui du compagnon sur cette grille, et il est à sa portée.
 for q in select v.*,s.score as own,(lumen_commands.companions_read('quest',v.quest_id,v.grid_revision,null)->'companions') as list
   from lumen.virtual_duels v join lumen_commands.ranking_scores s on s.user_id=a and s.quest_id=v.quest_id
   cross join lateral (select pg_temp.act(a)) z where v.user_id=a loop
  assert q.target_seconds=(select (x->>'score')::integer from jsonb_array_elements(q.list) x where (x->>'id')::integer=q.companion),'temps modifié';
  assert q.target_seconds between q.own*1.1 and q.own*2;
 end loop;
 assert (select quest_id from lumen_commands.virtual_comeback_invitations where user_id=a and step=2)
  =(select s.quest_id from lumen_commands.ranking_scores s join lumen_commands.quest_rules z using(quest_id) where s.user_id=a order by z.ranking_reference_seconds,s.quest_id limit 1),'J+2 : la plus facile';

 -- 3. Il revient puis repart : un nouveau cycle commence.
 perform pg_temp.act(a);
 assert public.lumen_virtual_comeback_seen();
 update lumen_commands.virtual_comeback_seen set seen_at=t0+interval '70 days' where user_id=a; -- 2 juin, 15:00 à Paris
 update lumen_commands.push_social_devices set updated_at=t0+interval '70 days'+(case when device_id=d1 then interval '1 minute' else interval '0' end) where user_id=a;
 sent:=pg_temp.play(t0+interval '70 days',t0+interval '76 days');
 assert sent=array[t0+interval '72 days',t0+interval '75 days'],'nouvelle absence : '||sent::text;

 -- 4. Nuit : une échéance à 23:00 attend 9:00, sans rattrapage en rafale.
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 update lumen_commands.virtual_comeback_seen set seen_at='2027-06-10 21:00:00+00' where user_id=a; -- 23:00 à Paris
 sent:=pg_temp.play('2027-06-12 20:00:00+00','2027-06-17 12:00:00+00');
 assert sent=array['2027-06-13 07:00:00+00','2027-06-16 07:00:00+00']::timestamptz[],sent::text;
 -- Le service arrêté du 2e au 11e jour : un seul message, celui de J+10.
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 sent:=pg_temp.play('2027-06-21 10:00:00+00','2027-06-23 12:00:00+00');
 assert cardinality(sent)=1 and (select step=10 from lumen_commands.virtual_comeback_invitations where user_id=a),sent::text;

 -- 5. Entre la réservation et l'envoi : retour du joueur, puis retrait de l'accord.
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 assert lumen_commands.prepare_virtual_comeback('2027-06-13 10:00:00+00')=1;
 assert lumen_commands.prepare_virtual_comeback('2027-06-13 10:00:00+00')=0,'relancer ne double rien';
 r:=lumen_commands.reserve_social_result_push('2027-06-13 10:00:00+00',50);
 assert jsonb_array_length(r)=1 and lumen_commands.reserve_social_result_push('2027-06-13 10:00:30+00',50)='[]'::jsonb;
 update lumen_commands.virtual_comeback_seen set seen_at='2027-06-13 10:00:20+00' where user_id=a;
 assert lumen_commands.authorize_social_result_push('2027-06-13 10:00:40+00',(r->0->>'reservationId')::uuid) is null,'revenu juste avant l''envoi';
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 perform lumen_commands.prepare_virtual_comeback('2027-06-15 11:00:00+00');
 r:=lumen_commands.reserve_social_result_push('2027-06-15 11:00:00+00',50);
 assert jsonb_array_length(r)=1;
 delete from lumen_commands.push_social_consents where user_id=a and category='virtual_challenge';
 assert lumen_commands.authorize_social_result_push('2027-06-15 11:00:10+00',(r->0->>'reservationId')::uuid) is null,'accord retiré';
 assert (select accounts>=1 from lumen_commands.virtual_comeback_disabled where day=lumen_commands.daily_today()),'désactivation comptée, sans compte';
 insert into lumen_commands.push_social_consents values(a,'virtual_challenge',t0);

 -- 6. Un défi humain passe avant ; un autre message ou le rappel du soir aussi.
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds,source_autonomy,source_speed,source_mastery,source_assistance_used,source_first_play,grid_revision)
  values(1,b,'Ami1548',50,true,false,false,false,true,0) returning id into ch;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values(ch,a,'2027-06-15 08:00:00+00');
 assert pg_temp.pass('2027-06-15 11:00:00+00')='[]'::jsonb,'un défi humain attend';
 delete from lumen.social_challenge_invites where challenge_id=ch;
 insert into lumen_commands.push_preferences(user_id,revision,daily_consented_at) values(a,1,t0);
 insert into lumen_commands.push_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at)
  values(a,d1,'https://fcm.googleapis.com/fcm/send/synthetic-1548-d',key,repeat('C',22),'Europe/Paris','fr',t0);
 assert pg_temp.pass('2027-06-15 14:00:00+00')='[]'::jsonb,'le rappel de 18 h est proche';
 assert jsonb_array_length(pg_temp.pass('2027-06-15 11:00:00+00'))=1;

 -- 7. Ouverture depuis le message : mesurée, le duel reste, le joueur n'est plus inactif.
 select duel_id into ch from lumen_commands.virtual_comeback_invitations where user_id=a;
 update lumen_commands.virtual_comeback_invitations set sent_at=clock_timestamp(),expires_at=clock_timestamp()+interval '1 hour' where duel_id=ch;
 assert public.lumen_virtual_comeback_seen(ch);
 assert (select opened_at is not null and returned_at is not null and not cancelled from lumen_commands.virtual_comeback_invitations where duel_id=ch);
 assert public.lumen_virtual_duel('get',ch)->>'virtual'='true';
 assert public.lumen_virtual_duel('start',ch)->>'participant_status'='started';
 -- Préparée mais pas encore partie : annulée au retour, avec son duel.
 update lumen_commands.virtual_comeback_seen set seen_at=now()-interval '49 hours' where user_id=a;
 delete from lumen_commands.push_preferences where user_id=a;
 delete from lumen.virtual_duels where id=ch; delete from lumen_commands.virtual_comeback_invitations where user_id=a;
 delete from lumen_commands.ranking_runs where user_id=a;
 insert into lumen.virtual_duels(user_id,companion,quest_id,grid_revision,target_seconds) select a,1,s.quest_id,s.grid_revision,99 from lumen_commands.ranking_scores s where s.user_id=a limit 1 returning id into ch;
 insert into lumen_commands.virtual_comeback_invitations(duel_id,user_id,step,inactive_since,created_at,expires_at,quest_id) values(ch,a,2,now()-interval '49 hours',now(),now()+interval '3 hours','x');
 perform public.lumen_virtual_comeback_seen();
 assert (select cancelled from lumen_commands.virtual_comeback_invitations where duel_id=ch) and not exists(select 1 from lumen.virtual_duels where id=ch);

 -- 8. Aucune cible : le créneau est ignoré. Aucun accord : la page n'écrit rien.
 delete from lumen_commands.virtual_comeback_invitations where user_id=a; delete from lumen_commands.push_social_result_dispatches where user_id=a;
 delete from lumen_commands.ranking_scores where user_id=a;
 update lumen_commands.virtual_comeback_seen set seen_at='2027-06-13 10:00:20+00' where user_id=a;
 assert pg_temp.pass('2027-06-15 11:00:00+00')='[]'::jsonb and not exists(select 1 from lumen_commands.virtual_comeback_invitations where user_id=a);
 perform pg_temp.act(b);
 assert not public.lumen_virtual_comeback_seen() and not exists(select 1 from lumen_commands.virtual_comeback_seen where user_id=b);
 -- L'autre joueur n'a rien reçu ni gagné.
 assert not exists(select 1 from lumen.virtual_duels where user_id=b) and not exists(select 1 from lumen_commands.ranking_scores where user_id=b);
 perform lumen_commands.virtual_comeback_report(30);
end $$;
-- La catégorie n'est offerte que si le service l'est ; les quatre autres ne changent pas.
do $$ begin
 assert position('virtual_comeback_available(auth.uid())' in pg_get_functiondef('lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)'::regprocedure))>0;
 assert not has_function_privilege('service_role','lumen_commands.prepare_virtual_comeback(timestamptz)','execute')
  and not has_function_privilege('anon','public.lumen_virtual_comeback_seen(uuid)','execute')
  and not has_table_privilege('authenticated','lumen_commands.virtual_comeback_invitations','select');
end $$;
rollback;
\echo 'virtual comeback #1548: ok'
