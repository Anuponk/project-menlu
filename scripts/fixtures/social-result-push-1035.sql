-- #1035 lot 2: consent per category, quiet hours, read state and grouping of the pushes
-- « duel result », « Défi du jour result » and « weekly recap ». Synthetic accounts and
-- subscriptions, an injected clock, nothing sent to a provider. Rolled back at the end.
begin;
do $test$
declare
 a constant uuid:='00000000-0000-4000-8000-000000010451'; -- consents, sends challenges, plays the daily
 b constant uuid:='00000000-0000-4000-8000-000000010452'; -- friend
 c constant uuid:='00000000-0000-4000-8000-000000010453'; -- second friend, consents but never plays the daily
 n constant uuid:='00000000-0000-4000-8000-000000010454'; -- never consented
 x constant uuid:='00000000-0000-4000-8000-000000010455'; -- not a friend
 sa constant uuid:='00000000-0000-4000-8000-000000010461';
 a1 constant uuid:='00000000-0000-4000-8000-000000010471'; -- Paris
 a2 constant uuid:='00000000-0000-4000-8000-000000010472'; -- Chicago
 c1 constant uuid:='00000000-0000-4000-8000-000000010473';
 n1 constant uuid:='00000000-0000-4000-8000-000000010474';
 key constant text:='B'||repeat('A',86);
 sub1 constant jsonb:=jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/synthetic-1035b-a1',
  'keys',jsonb_build_object('p256dh',key,'auth',repeat('A',22)));
 sub2 constant jsonb:=jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/synthetic-1035b-a2',
  'keys',jsonb_build_object('p256dh',key,'auth',repeat('A',22)));
 -- Tuesday, 13:00 in Paris (winter time), 06:00 in Chicago.
 noon constant timestamptz:='2026-12-15 12:00:00+00';
 d_mon constant date:='2026-12-14';
 d_sun constant date:='2026-12-20';
 -- Monday 21 December, 13:00 in Paris: the week is closed, its Sunday is final.
 next_noon constant timestamptz:='2026-12-21 12:00:00+00';
 result jsonb;
 signature text;
 untouched_before text;
 finalized_before bigint;
 ch1 uuid; ch2 uuid; ch3 uuid; ch4 uuid; chread uuid; chold uuid; chx uuid; chstarted uuid; chn uuid;
 p1 uuid;
 t1 uuid; t2 uuid; t3 uuid;
begin
 -- Grants: the sender functions belong to the service role and take no clock from
 -- their caller; no account reaches them or the table.
 foreach signature in array array['public.lumen_reserve_social_result_push_v1(integer)',
  'public.lumen_authorize_social_result_push_v1(uuid)','public.lumen_finish_social_result_push_v1(uuid,text)',
  'public.lumen_cleanup_social_result_push_v1()'] loop
  assert has_function_privilege('service_role',signature,'execute');
  assert not has_function_privilege('anon',signature,'execute');
  assert not has_function_privilege('authenticated',signature,'execute');
 end loop;
 foreach signature in array array['lumen_commands.reserve_social_result_push(timestamptz,integer)',
  'lumen_commands.authorize_social_result_push(timestamptz,uuid)','lumen_commands.finish_social_result_push(uuid,text)',
  'lumen_commands.cleanup_social_result_push(timestamptz)','lumen_commands.prepare_social_result_push()',
  'lumen_commands.eligible_social_result_push(timestamptz,uuid,uuid)',
  'lumen_commands.social_push_ready_devices(timestamptz,text,uuid,uuid)'] loop
  assert not has_function_privilege('service_role',signature,'execute'),signature;
  assert not has_function_privilege('authenticated',signature,'execute'),signature;
  assert not has_function_privilege('anon',signature,'execute'),signature;
 end loop;
 assert not has_table_privilege('authenticated','lumen_commands.push_social_result_dispatches','SELECT');
 assert not has_table_privilege('service_role','lumen_commands.push_social_result_dispatches','SELECT');
 assert (select relrowsecurity from pg_class where oid='lumen_commands.push_social_result_dispatches'::regclass);
 assert (select count(*)=1 from lumen_privacy.policy() where ns='lumen_commands' and action='delete'
  and rel='push_social_result_dispatches'),'erasure and export cover the table';
 assert (select count(*)=3 from lumen_privacy.policy() where ns='lumen_commands'
  and rel in ('push_social_consents','push_social_devices','push_friend_challenge_dispatches')),'lot 1 is still covered';
 -- Shipped closed, with no scheduler.
 assert (select not enabled from lumen_commands.feature_flags where name='social_push'),'the switch ships closed';

 insert into auth.users(id) values(a),(b),(c),(n),(x);
 insert into lumen.profiles(user_id,nickname,nickname_ready)
  values(a,'Res1035A',true),(b,'Res1035B',true),(c,'Res1035C',true),(n,'Res1035N',true),(x,'Res1035X',true);
 insert into auth.sessions(id,user_id,not_after) values(sa,a,null);
 insert into lumen.social_friend_edges(user_id,friend_user_id,state)
  values(a,b,'friends'),(b,a,'friends'),(a,c,'friends'),(c,a,'friends'),(n,b,'friends'),(b,n,'friends');
 insert into lumen_commands.push_configuration(singleton,vapid_public_key) values(true,key)
  on conflict(singleton) do update set vapid_public_key=excluded.vapid_public_key;
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 -- The daily reminder and the lot 1 dispatches, as they stand: they must come out untouched.
 insert into lumen_commands.push_preferences(user_id,revision,daily_consented_at) values(a,1,noon-interval '30 days');
 select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) into untouched_before from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r
  union all select to_jsonb(f)::text from lumen_commands.push_friend_challenge_dispatches f) s;

 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',sa)::text,true);

 -- 1. Switch closed: no accord can be given for the new categories, nothing is reserved,
 --    and the sender freezes no ranking.
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read');
 assert result->>'available'='false' and result->'categories'='{}'::jsonb,result::text;
 foreach signature in array array['duel_result','daily_result','weekly_recap'] loop
  begin
   perform public.lumen_social_push_v1(a,'enable',signature,a1,true,sub1,'Europe/Paris','fr');
   raise exception 'closed switch accepted an accord';
  exception when insufficient_privilege then assert sqlerrm='push_disabled'; end;
 end loop;
 reset role;
 assert (select count(*)=0 from lumen_commands.push_social_consents where user_id=a);
 select count(*) into finalized_before from lumen_commands.daily_finalized;
 assert public.lumen_reserve_social_result_push_v1(20)='[]'::jsonb,'closed switch: nothing reserved';
 assert (select count(*)=finalized_before from lumen_commands.daily_finalized),'closed switch: no ranking frozen by the sender';

 -- 2. Switch open (in this transaction only): one explicit accord per category.
 update lumen_commands.feature_flags set enabled=true where name='social_push';
 -- Open but without any accord: the sender still freezes nothing.
 perform lumen_commands.prepare_social_result_push();
 assert (select count(*)=finalized_before from lumen_commands.daily_finalized),'no accord: no ranking frozen by the sender';
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read',null,a1);
 assert result->>'available'='true'
  and result->'offered'='["friend_challenge","duel_result","daily_result","weekly_recap"]'::jsonb,result::text;
 assert result->'categories'='{}'::jsonb,'the reminder activates no category';
 begin
  perform public.lumen_social_push_v1(a,'enable','duel_result',a1,null,sub1,'Europe/Paris','fr');
  raise exception 'implicit consent accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_consent_required'; end;
 result:=public.lumen_social_push_v1(a,'enable','duel_result',a1,true,sub1,'Europe/Paris','fr');
 assert result->'categories'=jsonb_build_object('duel_result',true),'one accord opens one category only: '||result::text;
 result:=public.lumen_social_push_v1(a,'enable','duel_result',a2,true,sub2,'America/Chicago','en');
 assert result->>'deviceRegistered'='true';
 reset role;
 -- Injected clock: the accord predates the scenario, both devices are fresh.
 update lumen_commands.push_social_consents set consented_at=noon-interval '2 days' where user_id=a;
 update lumen_commands.push_social_devices set updated_at=noon-interval '1 day' where user_id=a;
 -- A player who never consented, with a registration left by nothing; a friend who
 -- accepted the Défi du jour categories but never plays it.
 insert into lumen_commands.push_social_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at) values
  (n,n1,'https://fcm.googleapis.com/fcm/send/synthetic-1035b-n1',key,repeat('A',22),'Europe/Paris','fr',noon-interval '1 day'),
  (c,c1,'https://fcm.googleapis.com/fcm/send/synthetic-1035b-c1',key,repeat('A',22),'Europe/Paris','es',noon-interval '1 day');
 insert into lumen_commands.push_social_consents(user_id,category,consented_at) values
  (c,'daily_result',noon-interval '30 days'),(c,'weekly_recap',noon-interval '30 days');

 -- 3. Duels. a sent the challenges; b finishes ch1. Never announced: a result older
 --    than the accord (chold), one already read (chread), a stranger's (chx), an attempt
 --    still running (chstarted), and anything for n, who never consented (chn).
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(1,a,'Res1035A',60) returning id into ch1;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(2,a,'Res1035A',60) returning id into chold;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(3,a,'Res1035A',60) returning id into chread;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(4,a,'Res1035A',60) returning id into chx;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(5,a,'Res1035A',60) returning id into chstarted;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(6,n,'Res1035N',60) returning id into chn;
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,
  status,completed_at,duration_seconds)
  values(ch1,b,'u:'||b::text,'free text never used',  'completed',noon-interval '10 minutes',55) returning id into p1;
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,
  status,completed_at,duration_seconds,sender_read_at) values
  (chold,b,'u:'||b::text,'Res1035B','completed',noon-interval '3 days',55,null),
  (chread,b,'u:'||b::text,'Res1035B','abandoned',noon-interval '9 minutes',55,noon-interval '5 minutes'),
  (chx,x,'u:'||x::text,'Res1035X','completed',noon-interval '8 minutes',55,null),
  (chn,b,'u:'||b::text,'Res1035B','completed',noon-interval '7 minutes',55,null);
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status)
  values(chstarted,b,'u:'||b::text,'Res1035B','started');

 -- Eligibility at 13:00 Paris / 06:00 Chicago: only ch1, only on the Paris device.
 assert (select count(*)=1 from lumen_commands.eligible_social_result_push(noon)),
  (select string_agg(e.category||':'||e.device_id::text||':'||e.event_key,',') from lumen_commands.eligible_social_result_push(noon) e);
 assert (select e.category='duel_result' and e.device_id=a1 and e.event_key=p1::text
          and e.detail=jsonb_build_object('challengeId',ch1,'opponent','Res1035B')
          -- The message ends with the evening of the device: 21:00 in Paris.
          and e.end_at='2026-12-15 20:00:00+00'::timestamptz
         from lumen_commands.eligible_social_result_push(noon) e),'ch1 on the Paris device, public nickname, until the evening';
 -- Quiet hours, device by device. At 21:00 UTC it is 22:00 in Paris, 15:00 in Chicago.
 assert (select count(*)=1 and min(e.device_id::text)=a2::text
         from lumen_commands.eligible_social_result_push('2026-12-15 21:00:00+00') e),'evening in Paris, afternoon in Chicago';
 -- 20:59 local is allowed, 21:00 is not.
 assert (select count(*)=1 from lumen_commands.eligible_social_result_push('2026-12-15 19:59:00+00',a,a1));
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-15 20:00:00+00',a,a1));
 -- A result of the day before is dropped once a day old, whatever the hour.
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-16 12:00:00+00',a,a1)),'a day old: dropped';
 -- The Chicago device is unlinked by its owner: the accord stays, that device is forgotten.
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'unlink',null,a2);
 assert result->'categories'=jsonb_build_object('duel_result',true) and result->>'deviceRegistered'='false',result::text;
 reset role;
 assert (select count(*)=1 from lumen_commands.push_social_devices where user_id=a);
 -- Switch closed again: nothing is eligible, whatever the accords.
 update lumen_commands.feature_flags set enabled=false where name='social_push';
 assert lumen_commands.reserve_social_result_push(noon,50)='[]'::jsonb,'closed switch: nothing reserved';
 update lumen_commands.feature_flags set enabled=true where name='social_push';

 -- 4. One reservation, no secret in it; a second run reserves nothing.
 result:=lumen_commands.reserve_social_result_push(noon,50);
 assert jsonb_array_length(result)=1 and not(result::text like '%fcm%'),result::text;
 t1:=(result->0->>'reservationId')::uuid;
 assert lumen_commands.reserve_social_result_push(noon,50)='[]'::jsonb,'a result is reserved once';
 begin
  perform lumen_commands.reserve_social_result_push(noon,0);
  raise exception 'unbounded batch accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_batch'; end;
 result:=lumen_commands.authorize_social_result_push(noon,t1);
 assert result->>'category'='duel_result' and result->>'count'='1'
  and result->'detail'=jsonb_build_object('challengeId',ch1,'opponent','Res1035B')
  and result->>'locale'='fr' and result->>'vapidPublicKey'=key
  and (result->>'expiresAt')::timestamptz='2026-12-15 20:00:00+00'::timestamptz
  and result->'subscription'->>'endpoint'='https://fcm.googleapis.com/fcm/send/synthetic-1035b-a1',result::text;
 assert lumen_commands.authorize_social_result_push(noon,t1) is null,'a lost answer cannot lead to a second send';
 assert lumen_commands.finish_social_result_push(t1,'sent')='sent';
 assert lumen_commands.finish_social_result_push(t1,'rejected')='sent','a late outcome changes nothing';
 begin
  perform lumen_commands.finish_social_result_push(t1,'whatever');
  raise exception 'unknown outcome accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_outcome'; end;
 assert lumen_commands.finish_social_result_push('00000000-0000-4000-8000-000000000000','sent') is null;

 -- 5. Grouping: two more duels end within the hour. Nothing leaves before the hour is
 --    over; then one message announces them, towards the list.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(7,a,'Res1035A',60) returning id into ch2;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(8,a,'Res1035A',60) returning id into ch3;
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,
  status,completed_at,duration_seconds) values
  (ch2,c,'u:'||c::text,'Res1035C','completed',noon+interval '5 minutes',70),
  (ch3,b,'u:'||b::text,'Res1035B','abandoned',noon+interval '10 minutes',20);
 assert lumen_commands.reserve_social_result_push(noon+interval '20 minutes',50)='[]'::jsonb,'one message per category and per hour';
 result:=lumen_commands.reserve_social_result_push(noon+interval '61 minutes',50);
 assert jsonb_array_length(result)=1,result::text;
 t2:=(result->0->>'reservationId')::uuid;
 assert (select count(*)=2 from lumen_commands.push_social_result_dispatches where reservation_id=t2),'two duels, one message';
 -- 6. Read state: a opens « Mes défis » on ch2 before the send (the existing read call).
 set local role authenticated;
 assert public.lumen_mark_social_challenge_read(ch2)=1;
 reset role;
 result:=lumen_commands.authorize_social_result_push(noon+interval '61 minutes',t2);
 assert result->>'count'='1' and result->'detail'=jsonb_build_object('challengeId',ch3,'opponent','Res1035B'),result::text;
 assert (select count(*) filter(where state='dispatching')=1 and count(*) filter(where state='skipped')=1
         from lumen_commands.push_social_result_dispatches where reservation_id=t2);
 assert lumen_commands.finish_social_result_push(t2,'sent')='sent';
 -- Both unread again for the grouped wording, on a later reservation.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(9,a,'Res1035A',60) returning id into ch4;
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,
  status,completed_at,duration_seconds) values
  (ch4,b,'u:'||b::text,'Res1035B','completed',noon+interval '70 minutes',70),
  (ch4,c,'u:'||c::text,'Res1035C','completed',noon+interval '75 minutes',71);
 result:=lumen_commands.reserve_social_result_push(noon+interval '125 minutes',50);
 assert jsonb_array_length(result)=1,result::text;
 t3:=(result->0->>'reservationId')::uuid;
 result:=lumen_commands.authorize_social_result_push(noon+interval '125 minutes',t3);
 assert result->>'count'='2' and result->'detail'='null'::jsonb,'several duels: no name, no single target: '||result::text;
 -- Everything read before the send: the reserved message is dropped.
 update lumen_commands.push_social_result_dispatches set state='reserved' where reservation_id=t3;
 set local role authenticated;
 assert public.lumen_mark_social_challenge_read(ch4)=2;
 reset role;
 assert lumen_commands.authorize_social_result_push(noon+interval '126 minutes',t3) is null,'read in Lumen after the reservation: no push';
 assert (select bool_and(state='skipped') from lumen_commands.push_social_result_dispatches where reservation_id=t3);
 assert lumen_commands.reserve_social_result_push(noon+interval '4 hours',50)='[]'::jsonb,'nothing read is ever announced';

 -- 7. Result of the Défi du jour. Monday's ranking is final on Tuesday at 06:00, Paris.
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(noon) where category='daily_result');
 insert into lumen_commands.daily_finalized(day) values(d_mon);
 insert into lumen_commands.daily_standings(user_id,day,general_rank,general_total,friends_rank,friends_total)
  values(a,d_mon,3,42,1,2),(n,d_mon,1,42,1,2);
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(noon) where category='daily_result'),
  'the duel accord opens no other category';
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'enable','daily_result',a1,true,sub1,'Europe/Paris','fr');
 assert result->'categories'=jsonb_build_object('duel_result',true,'daily_result',true),result::text;
 reset role;
 update lumen_commands.push_social_devices set updated_at=noon-interval '1 day' where user_id=a;
 -- An accord given after the final announces nothing of that day.
 update lumen_commands.push_social_consents set consented_at=noon-interval '1 hour' where user_id=a and category='daily_result';
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(noon) where category='daily_result'),'final before the accord';
 update lumen_commands.push_social_consents set consented_at=noon-interval '2 days' where user_id=a and category='daily_result';
 -- Participants only (c accepted the category but has no standing), once final, on the
 -- daytime device, with the frozen rank.
 assert (select count(*)=1 and min(e.user_id::text)=a::text and min(e.device_id::text)=a1::text
          and min(e.event_key)=d_mon::text
          and bool_and(e.detail=jsonb_build_object('day',d_mon,'rank',3,'total',42))
          and bool_and(e.end_at='2026-12-15 20:00:00+00'::timestamptz)
         from lumen_commands.eligible_social_result_push(noon) e where e.category='daily_result'),
  (select coalesce(string_agg(e.user_id::text||':'||e.detail::text,','),'none') from lumen_commands.eligible_social_result_push(noon) e where e.category='daily_result');
 -- Not before the final (the day itself), not once a day old.
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-14 12:00:00+00') where category='daily_result');
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-16 08:00:00+00') where category='daily_result'),'a day old: dropped';
 -- The Défi du jour closed: nothing.
 update lumen_commands.feature_flags set enabled=false where name='daily_challenge';
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(noon) where category='daily_result');
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 -- Read state: the player came back to Lumen after the final.
 insert into lumen_commands.daily_recap_seen(user_id,day) values(a,d_mon);
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(noon) where category='daily_result'),'already seen in Lumen';
 update lumen_commands.daily_recap_seen set day=d_mon-1 where user_id=a;
 result:=lumen_commands.reserve_social_result_push(noon+interval '5 hours',50);
 assert jsonb_array_length(result)=1,result::text;
 t1:=(result->0->>'reservationId')::uuid;
 result:=lumen_commands.authorize_social_result_push(noon+interval '5 hours',t1);
 assert result->>'category'='daily_result' and result->>'count'='1'
  and result->'detail'=jsonb_build_object('day',d_mon,'rank',3,'total',42),result::text;
 assert lumen_commands.finish_social_result_push(t1,'sent')='sent';
 assert lumen_commands.reserve_social_result_push(noon+interval '7 hours',50)='[]'::jsonb,'a final ranking is announced once per device';

 -- 8. Weekly recap. The week of 14 December closes on Monday 21 at 0:00, Paris.
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,status,seconds,hint,verify,guided,score,finished_at)
  select a,p.day,'res1035-a',p.quest_id,p.grid_revision,'completed',100,0,0,0,100,'2026-12-20 12:00:00+00'
  from lumen_commands.daily_puzzles p where p.day=d_sun;
 assert found,'the schedule holds the Sunday of the scenario';
 insert into lumen_commands.daily_finalized(day) values(d_sun);
 insert into lumen_commands.daily_standings(user_id,day,general_rank,general_total,friends_rank,friends_total)
  values(a,d_sun,null,0,1,1);
 insert into lumen_commands.daily_week_chrono_finalized(monday) values(d_mon);
 -- Without the weekly accord, Sunday's result is announced like any other day; a player
 -- outside the public ranking gets a message without a rank.
 assert (select count(*)=1 and bool_and(e.detail=jsonb_build_object('day',d_sun,'rank',null,'total',0))
         from lumen_commands.eligible_social_result_push(next_noon) e where e.category='daily_result'),'Sunday, no weekly accord';
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(next_noon) where category='weekly_recap'),
  'c accepted the weekly recap but did not take part';
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'enable','weekly_recap',a1,true,sub1,'Europe/Paris','fr');
 assert result->'categories'=jsonb_build_object('duel_result',true,'daily_result',true,'weekly_recap',true),result::text;
 reset role;
 update lumen_commands.push_social_devices set updated_at=next_noon-interval '1 day' where user_id=a;
 -- An accord given after the closure: the recap of that week is not announced, and
 -- Sunday's result still is.
 update lumen_commands.push_social_consents set consented_at=next_noon-interval '1 hour' where user_id=a and category='weekly_recap';
 assert (select count(*) filter(where category='weekly_recap')=0 and count(*) filter(where category='daily_result')=1
         from lumen_commands.eligible_social_result_push(next_noon)),'closure before the weekly accord';
 -- An accord given before the closure: one message for the week, which stands for its Sunday.
 update lumen_commands.push_social_consents set consented_at=noon-interval '2 days' where user_id=a and category='weekly_recap';
 assert (select count(*) filter(where category='weekly_recap')=1 and count(*) filter(where category='daily_result')=0
         from lumen_commands.eligible_social_result_push(next_noon)),'the week stands for its Sunday';
 assert (select e.event_key=d_mon::text and e.device_id=a1
          and e.detail=jsonb_build_object('monday',d_mon,'rank',null,'total',null)
          and e.end_at='2026-12-21 20:00:00+00'::timestamptz
         from lumen_commands.eligible_social_result_push(next_noon) e where e.category='weekly_recap'),'a week without a full run: no rank';
 insert into lumen_commands.daily_week_chrono_standings(monday,user_id,seconds,general_rank,general_total) values(d_mon,a,700,2,10);
 assert (select e.detail=jsonb_build_object('monday',d_mon,'rank',2,'total',10)
         from lumen_commands.eligible_social_result_push(next_noon) e where e.category='weekly_recap');
 -- Not before the closure, not once a day old.
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-20 12:00:00+00') where category='weekly_recap');
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push('2026-12-22 12:00:00+00') where category='weekly_recap');
 -- Read state: the closure was already shown in Lumen.
 update lumen_commands.daily_recap_seen set closure_monday=d_mon where user_id=a;
 assert (select count(*)=0 from lumen_commands.eligible_social_result_push(next_noon) where category='weekly_recap'),'closure already shown';
 update lumen_commands.daily_recap_seen set closure_monday=null where user_id=a;
 result:=lumen_commands.reserve_social_result_push(next_noon,50);
 assert jsonb_array_length(result)=1,result::text;
 t1:=(result->0->>'reservationId')::uuid;

 -- 9. Revocation: one category at a time, effective before the next send.
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'disable','weekly_recap',a1);
 assert result->'categories'=jsonb_build_object('duel_result',true,'daily_result',true)
  and result->>'deviceRegistered'='true','the other accords and the registration stay: '||result::text;
 reset role;
 assert lumen_commands.authorize_social_result_push(next_noon+interval '30 seconds',t1) is null,'revoked after the reservation: nothing is authorized';
 assert (select state='skipped' from lumen_commands.push_social_result_dispatches where reservation_id=t1);
 -- Without the weekly accord, Sunday's result is announced again.
 assert (select count(*) filter(where category='daily_result')=1 and count(*) filter(where category='weekly_recap')=0
         from lumen_commands.eligible_social_result_push(next_noon));
 -- The provider says the subscription is gone: this device is forgotten, the accords stay.
 result:=lumen_commands.reserve_social_result_push(next_noon+interval '1 minute',50);
 assert jsonb_array_length(result)=1,result::text;
 t2:=(result->0->>'reservationId')::uuid;
 result:=lumen_commands.authorize_social_result_push(next_noon+interval '1 minute',t2);
 assert result->>'category'='daily_result' and result->'detail'->>'rank' is null,result::text;
 assert lumen_commands.finish_social_result_push(t2,'expired')='expired';
 assert not exists(select 1 from lumen_commands.push_social_devices where user_id=a and device_id=a1);
 assert (select count(*)=2 from lumen_commands.push_social_consents where user_id=a);
 -- Revocation stays possible with the switch closed; the last one removes the registrations.
 update lumen_commands.feature_flags set enabled=false where name='social_push';
 set local role authenticated;
 perform public.lumen_social_push_v1(a,'disable','daily_result');
 result:=public.lumen_social_push_v1(a,'disable','duel_result');
 assert result->>'available'='false' and result->'categories'='{}'::jsonb,result::text;
 reset role;
 update lumen_commands.feature_flags set enabled=true where name='social_push';
 assert (select count(*)=0 from lumen_commands.push_social_devices where user_id=a),'no accord left: no registration kept';
 assert lumen_commands.reserve_social_result_push(next_noon+interval '2 hours',50)='[]'::jsonb,'revoked: nothing reserved';

 -- 10. Never notified: no accord (n), a stranger's result, a result older than the
 --     accord, a result already read, an attempt still running, a non-participant (c).
 assert not exists(select 1 from lumen_commands.push_social_result_dispatches d
  where d.user_id in (n,c,b,x)),'only the consenting participant';
 assert not exists(select 1 from lumen_commands.push_social_result_dispatches d
  join lumen.social_challenge_participations pp on pp.id::text=d.event_key
  where d.category='duel_result' and pp.challenge_id in (chold,chread,chx,chstarted,chn)),
  'older than the accord, already read, not a friend, still running, no accord';

 -- 11. Cleanup: stale reservations, old rows, inactive registrations.
 result:=lumen_commands.cleanup_social_result_push(next_noon+interval '8 days');
 assert (result->>'oldReservations')::integer>=1 and (select count(*)=0 from lumen_commands.push_social_result_dispatches),result::text;
 update lumen_commands.push_social_devices set updated_at=noon-interval '91 days' where user_id=n;
 result:=lumen_commands.cleanup_social_result_push(noon);
 assert result->>'inactiveDevices'='1' and not exists(select 1 from lumen_commands.push_social_devices where user_id=n);

 -- 12. With the switch open and an accord given (c), the sender is the first reader of
 --     the rankings: it freezes yesterday once final, and last week, with the existing
 --     functions (real clock here: the day is final 6 h after its closing time).
 perform lumen_commands.prepare_social_result_push();
 assert exists(select 1 from lumen_commands.daily_finalized where day=lumen_commands.daily_today()-1)
  or not exists(select 1 from lumen_commands.daily_puzzles where day=lumen_commands.daily_today()-1)
  or clock_timestamp()<lumen_commands.daily_closes_at(lumen_commands.daily_today()-1)+interval '6 hours 1 minute',
  'yesterday is frozen once final';
 assert exists(select 1 from lumen_commands.daily_week_chrono_finalized
  where monday=lumen_commands.daily_monday(lumen_commands.daily_today())-7),'last week is frozen';

 -- 13. The daily reminder and the lot 1 dispatches were neither read nor written.
 assert untouched_before=(select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r
  union all select to_jsonb(f)::text from lumen_commands.push_friend_challenge_dispatches f) s),'the daily reminder is untouched';
 raise notice 'social-result-push-1035: ok';
end
$test$;
rollback;
