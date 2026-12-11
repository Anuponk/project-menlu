-- #1035 lot 1: consent per category, quiet hours, read state and grouping of the push
-- for a challenge received from a friend. Synthetic accounts and subscriptions, an
-- injected clock, nothing sent to a provider. Rolled back at the end.
begin;
do $test$
declare
 a constant uuid:='00000000-0000-4000-8000-000000010351'; -- recipient
 b constant uuid:='00000000-0000-4000-8000-000000010352'; -- friend who sends
 c constant uuid:='00000000-0000-4000-8000-000000010353'; -- second friend
 n constant uuid:='00000000-0000-4000-8000-000000010354'; -- never consented
 x constant uuid:='00000000-0000-4000-8000-000000010355'; -- no longer a friend
 sa constant uuid:='00000000-0000-4000-8000-000000010361';
 sn constant uuid:='00000000-0000-4000-8000-000000010364';
 a1 constant uuid:='00000000-0000-4000-8000-000000010371'; -- Paris
 a2 constant uuid:='00000000-0000-4000-8000-000000010372'; -- Chicago
 n1 constant uuid:='00000000-0000-4000-8000-000000010373';
 key constant text:='B'||repeat('A',86);
 account_rpc constant text:='public.lumen_social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)';
 sub1 constant jsonb:=jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/synthetic-1035-a1',
  'keys',jsonb_build_object('p256dh',key,'auth',repeat('A',22)),'extra','ignored');
 sub2 constant jsonb:=jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/synthetic-1035-a2',
  'keys',jsonb_build_object('p256dh',key,'auth',repeat('A',22)));
 -- 14:00 in Paris (summer time), 07:00 in Chicago.
 noon constant timestamptz:='2027-06-15 12:00:00+00';
 result jsonb;
 signature text;
 daily_before text;
 ch1 uuid; ch2 uuid; ch3 uuid; ch4 uuid; ch5 uuid; ch6 uuid; ch7 uuid; chx uuid; chold uuid;
 t1 uuid; t2 uuid; t3 uuid;
 consent_at timestamptz;
begin
 -- Grants: accounts reach consent and read state only; the sender functions belong to
 -- the service role and take no clock from their caller.
 assert has_function_privilege('authenticated',account_rpc,'execute');
 assert not has_function_privilege('anon',account_rpc,'execute');
 assert not has_function_privilege('service_role',account_rpc,'execute'),'the operator is not an account';
 assert has_function_privilege('authenticated','public.lumen_challenge_inbox_seen()','execute');
 assert not has_function_privilege('anon','public.lumen_challenge_inbox_seen()','execute');
 foreach signature in array array['public.lumen_reserve_friend_challenge_push_v1(integer)',
  'public.lumen_authorize_friend_challenge_push_v1(uuid)','public.lumen_finish_friend_challenge_push_v1(uuid,text)',
  'public.lumen_cleanup_friend_challenge_push_v1()'] loop
  assert has_function_privilege('service_role',signature,'execute');
  assert not has_function_privilege('anon',signature,'execute');
  assert not has_function_privilege('authenticated',signature,'execute');
 end loop;
 assert not has_function_privilege('service_role','lumen_commands.reserve_friend_challenge_push(timestamptz,integer)','execute');
 foreach signature in array array['lumen_commands.push_social_consents','lumen_commands.push_social_devices',
  'lumen_commands.push_friend_challenge_dispatches'] loop
  assert not has_table_privilege('authenticated',signature,'SELECT');
  assert not has_table_privilege('service_role',signature,'SELECT');
  assert (select relrowsecurity from pg_class where oid=signature::regclass);
 end loop;
 assert (select count(*)=3 from lumen_privacy.policy() where ns='lumen_commands' and action='delete'
  and rel in ('push_social_consents','push_social_devices','push_friend_challenge_dispatches')),'erasure and export cover the three tables';
 assert (select count(*)=2 from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where s.nspname='lumen_privacy' and p.proname like 'export%' and p.prosrc like '%''push_social_devices''%'),
  'both account exports redact the delivery secrets';
 -- Shipped closed.
 assert (select not enabled from lumen_commands.feature_flags where name='social_push'),'the switch ships closed';

 insert into auth.users(id) values(a),(b),(c),(n),(x);
 insert into lumen.profiles(user_id,nickname,nickname_ready)
  values(a,'Push1035A',true),(b,'Push1035B',true),(c,'Push1035C',true),(n,'Push1035N',true),(x,'Push1035X',true);
 insert into auth.sessions(id,user_id,not_after) values(sa,a,null),(sn,n,null);
 insert into lumen.social_friend_edges(user_id,friend_user_id,state)
  values(a,b,'friends'),(b,a,'friends'),(a,c,'friends'),(c,a,'friends'),(n,b,'friends'),(b,n,'friends');
 insert into lumen_commands.push_configuration(singleton,vapid_public_key) values(true,key)
  on conflict(singleton) do update set vapid_public_key=excluded.vapid_public_key;
 -- The daily reminder of the recipient, as it stands: it must come out untouched.
 insert into lumen_commands.push_preferences(user_id,revision,daily_consented_at) values(a,1,noon-interval '30 days');
 select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) into daily_before from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r) s;

 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',sa)::text,true);

 -- 1. Switch closed: nothing is offered, no accord can be given, nothing can be sent.
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read');
 assert result->>'version'='1' and result->>'available'='false' and result->'categories'='{}'::jsonb
  and result->>'vapidPublicKey' is null and result->>'deviceRegistered'='false',result::text;
 assert result->'quietHours'=jsonb_build_object('from',21,'until',9);
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,sub1,'Europe/Paris','fr');
  raise exception 'closed switch accepted an accord';
 exception when insufficient_privilege then assert sqlerrm='push_disabled'; end;
 reset role;
 assert (select count(*)=0 from lumen_commands.push_social_consents) and (select count(*)=0 from lumen_commands.push_social_devices);

 -- 2. Switch open (in this transaction only): consent is explicit, per category.
 update lumen_commands.feature_flags set enabled=true where name='social_push';
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read',null,a1);
 assert result->>'available'='true' and result->>'vapidPublicKey'=key and result->'offered' ? 'friend_challenge';
 -- Having accepted the daily reminder gives no accord here.
 assert result->'categories'='{}'::jsonb,'the reminder activates no other category';
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,null,sub1,'Europe/Paris','fr');
  raise exception 'implicit consent accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_consent_required'; end;
 -- Until lot 2 is installed (20261212140000), the three other categories are refused.
 if jsonb_array_length(result->'offered')=1 then
  begin
   perform public.lumen_social_push_v1(a,'enable','duel_result',a1,true,sub1,'Europe/Paris','fr');
   raise exception 'a category of a later lot was accepted';
  exception when invalid_parameter_value then assert sqlerrm='push_category_unavailable'; end;
 end if;
 begin
  perform public.lumen_social_push_v1(a,'enable','everything',a1,true,sub1,'Europe/Paris','fr');
  raise exception 'unknown category accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_request'; end;
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,
   jsonb_set(sub1,'{endpoint}','"https://example.org/push/1"'),'Europe/Paris','fr');
  raise exception 'unknown provider accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_device'; end;
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,sub1,'Mars/Olympus','fr');
  raise exception 'unknown time zone accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_device'; end;
 begin
  perform public.lumen_social_push_v1(b,'read');
  raise exception 'another account was read';
 exception when insufficient_privilege then assert sqlerrm='push_account_required'; end;
 result:=public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,sub1,'Europe/Paris','fr');
 assert result->'categories'=jsonb_build_object('friend_challenge',true) and result->>'deviceRegistered'='true',result::text;
 result:=public.lumen_social_push_v1(a,'enable','friend_challenge',a2,true,sub2,'America/Chicago','en');
 assert result->>'deviceRegistered'='true';
 reset role;
 select consented_at into strict consent_at from lumen_commands.push_social_consents where user_id=a and category='friend_challenge';
 assert (select count(*)=1 from lumen_commands.push_social_consents where user_id=a),'one accord, one category';
 assert (select count(*)=2 from lumen_commands.push_social_devices where user_id=a);
 assert not exists(select 1 from lumen_commands.push_social_devices where to_jsonb(push_social_devices)::text like '%ignored%'),
  'no extra subscription field is kept';
 -- Injected clock: the accord predates the scenario, both devices are fresh.
 update lumen_commands.push_social_consents set consented_at=noon-interval '2 days' where user_id=a;
 update lumen_commands.push_social_devices set updated_at=noon-interval '1 day' where user_id=a;
 -- A player who never consented, with a registration left by nothing: never notified.
 insert into lumen_commands.push_social_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at)
  values(n,n1,'https://fcm.googleapis.com/fcm/send/synthetic-1035-n1',key,repeat('A',22),'Europe/Paris','fr',noon-interval '1 day');

 -- 3. Challenges. b sends three to a (one before a's accord, one already opened by a,
 --    one plain), one to n; x, no longer a friend, sends one to a.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(1,b,'Push1035B',60) returning id into ch1;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(2,b,'Push1035B',60) returning id into chold;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(3,b,'Push1035B',60) returning id into ch2;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(4,x,'Push1035X',60) returning id into chx;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values
  (ch1,a,noon-interval '10 minutes'),(chold,a,noon-interval '3 days'),(ch2,a,noon-interval '9 minutes'),
  (chx,a,noon-interval '8 minutes'),(ch1,n,noon-interval '10 minutes');
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status)
  values(ch2,a,'u:'||a::text,'Push1035A','started');

 -- Switch closed again: nothing is eligible, whatever the consents.
 update lumen_commands.feature_flags set enabled=false where name='social_push';
 assert lumen_commands.reserve_friend_challenge_push(noon,50)='[]'::jsonb,'closed switch: nothing reserved';
 update lumen_commands.feature_flags set enabled=true where name='social_push';

 -- 4. Eligibility at 14:00 Paris / 07:00 Chicago: only ch1, only on the Paris device.
 assert (select count(*)=1 from lumen_commands.eligible_friend_challenge_push(noon)),
  (select string_agg(e.device_id::text||':'||e.challenge_id::text,',') from lumen_commands.eligible_friend_challenge_push(noon) e);
 assert (select e.device_id=a1 and e.challenge_id=ch1 and e.sender_name='Push1035B'
          -- The message ends with the evening of the device: 21:00 in Paris.
          and e.end_at='2027-06-15 19:00:00+00'::timestamptz
         from lumen_commands.eligible_friend_challenge_push(noon) e),'ch1 on the Paris device, until the evening';
 -- Quiet hours, device by device: at 03:00 UTC it is 05:00 in Paris and 22:00 in Chicago.
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push('2027-06-15 03:00:00+00')),'night on both devices';
 -- At 20:00 UTC it is 22:00 in Paris (quiet) and 15:00 in Chicago (allowed).
 assert (select count(*)=1 and min(e.device_id::text)=a2::text
         from lumen_commands.eligible_friend_challenge_push('2027-06-15 20:00:00+00') e),'evening in Paris, afternoon in Chicago';
 -- 20:59 local is allowed, 21:00 is not; 08:59 is not, 09:00 is.
 assert (select count(*)=1 from lumen_commands.eligible_friend_challenge_push('2027-06-15 18:59:00+00',a,a1));
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push('2027-06-15 19:00:00+00',a,a1));
 -- A challenge of the night waits for the morning, then is dropped once a day old.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(5,c,'Push1035C',60) returning id into ch3;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values(ch3,a,'2027-06-15 22:30:00+00');
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push('2027-06-15 22:31:00+00',a,a1)),'00:31 in Paris';
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push('2027-06-16 06:59:00+00',a,a1)),'08:59 in Paris';
 assert (select count(*)=1 from lumen_commands.eligible_friend_challenge_push('2027-06-16 07:00:00+00',a,a1) e
         where e.challenge_id=ch3),'09:00 in Paris: the night''s challenge';
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push('2027-06-16 22:31:00+00',a,a2) e
         where e.challenge_id=ch3),'a day old: dropped';
 delete from lumen.social_challenge_invites where challenge_id=ch3;

 -- 5. One reservation, no secret in it; a second run reserves nothing.
 result:=lumen_commands.reserve_friend_challenge_push(noon,50);
 assert jsonb_array_length(result)=1 and not(result->0 ? 'endpoint') and not(result::text like '%fcm%'),result::text;
 t1:=(result->0->>'reservationId')::uuid;
 assert lumen_commands.reserve_friend_challenge_push(noon,50)='[]'::jsonb,'a challenge is reserved once';
 begin
  perform lumen_commands.reserve_friend_challenge_push(noon,0);
  raise exception 'unbounded batch accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_batch'; end;
 result:=lumen_commands.authorize_friend_challenge_push(noon,t1);
 assert result->>'category'='friend_challenge' and result->>'count'='1' and result->>'sender'='Push1035B'
  and result->>'challengeId'=ch1::text and result->>'locale'='fr' and result->>'vapidPublicKey'=key
  and (result->>'expiresAt')::timestamptz='2027-06-15 19:00:00+00'::timestamptz
  and result->'subscription'->>'endpoint'='https://fcm.googleapis.com/fcm/send/synthetic-1035-a1',result::text;
 assert lumen_commands.authorize_friend_challenge_push(noon,t1) is null,'a lost answer cannot lead to a second send';
 assert lumen_commands.finish_friend_challenge_push(t1,'sent')='sent';
 assert lumen_commands.finish_friend_challenge_push(t1,'rejected')='sent','a late outcome changes nothing';
 begin
  perform lumen_commands.finish_friend_challenge_push(t1,'whatever');
  raise exception 'unknown outcome accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_invalid_outcome'; end;
 assert lumen_commands.finish_friend_challenge_push('00000000-0000-4000-8000-000000000000','sent') is null;

 -- 6. Grouping: b sends three more within the hour. Nothing leaves before the hour is
 --    over; then one message announces the three, towards the inbox.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(6,b,'Push1035B',60) returning id into ch4;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(7,b,'Push1035B',60) returning id into ch5;
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(8,b,'Push1035B',60) returning id into ch6;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values
  (ch4,a,noon+interval '5 minutes'),(ch5,a,noon+interval '10 minutes'),(ch6,a,noon+interval '15 minutes');
 assert lumen_commands.reserve_friend_challenge_push(noon+interval '20 minutes',50)='[]'::jsonb,'one message per sender and per hour';
 -- Another friend is not held back by b's hour.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(9,c,'Push1035C',60) returning id into ch7;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values(ch7,a,noon+interval '16 minutes');
 result:=lumen_commands.reserve_friend_challenge_push(noon+interval '20 minutes',50);
 assert jsonb_array_length(result)=1,result::text;
 t2:=(result->0->>'reservationId')::uuid;
 -- 7. Read state: a opens the inbox before the send. The reserved message is dropped.
 set local role authenticated;
 assert public.lumen_challenge_inbox_seen()>=4,'the received challenges are marked read';
 assert public.lumen_challenge_inbox_seen()=0,'idempotent';
 reset role;
 assert (select count(*)=0 from lumen.social_challenge_invites where recipient_user_id=a and seen_at is null);
 assert (select count(*)=1 from lumen.social_challenge_invites where recipient_user_id=n and seen_at is null),'only the caller''s inbox';
 assert lumen_commands.authorize_friend_challenge_push(noon+interval '21 minutes',t2) is null,'read in Lumen after the reservation: no push';
 assert (select state='skipped' from lumen_commands.push_friend_challenge_dispatches where reservation_id=t2);
 assert lumen_commands.reserve_friend_challenge_push(noon+interval '2 hours',50)='[]'::jsonb,'nothing read is ever announced';

 -- The three of b, unread again for the grouping case, once b's hour is over.
 update lumen.social_challenge_invites set seen_at=null where recipient_user_id=a and challenge_id in (ch4,ch5,ch6);
 result:=lumen_commands.reserve_friend_challenge_push(noon+interval '61 minutes',50);
 assert jsonb_array_length(result)=1,result::text;
 t3:=(result->0->>'reservationId')::uuid;
 assert (select count(*)=3 from lumen_commands.push_friend_challenge_dispatches where reservation_id=t3),'three challenges, one message';
 -- One of the three is opened before the send: the message announces the two left.
 insert into lumen.social_challenge_participations(challenge_id,participant_user_id,participant_key,participant_display_name,status)
  values(ch6,a,'u:'||a::text,'Push1035A','completed');
 result:=lumen_commands.authorize_friend_challenge_push(noon+interval '61 minutes',t3);
 assert result->>'count'='2' and result->>'sender'='Push1035B' and result->>'challengeId' is null,result::text;
 assert (select count(*) filter(where state='dispatching')=2 and count(*) filter(where state='skipped')=1
         from lumen_commands.push_friend_challenge_dispatches where reservation_id=t3);
 -- The provider says the subscription is gone: this device is forgotten, the accord stays.
 assert lumen_commands.finish_friend_challenge_push(t3,'expired')='expired';
 assert not exists(select 1 from lumen_commands.push_social_devices where user_id=a and device_id=a1);
 assert exists(select 1 from lumen_commands.push_social_consents where user_id=a and category='friend_challenge');

 -- 8. Revocation: effective before the next send, even with a message reserved.
 --    15:00 UTC = 10:00 in Chicago, the remaining device of a.
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(10,c,'Push1035C',60) returning id into ch3;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at) values(ch3,a,'2027-06-15 14:50:00+00');
 result:=lumen_commands.reserve_friend_challenge_push('2027-06-15 15:00:00+00',50);
 assert jsonb_array_length(result)>=1,result::text;
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'disable','friend_challenge');
 assert result->'categories'='{}'::jsonb and result->>'deviceRegistered'='false',result::text;
 reset role;
 assert (select count(*)=0 from lumen_commands.push_social_consents where user_id=a);
 assert (select count(*)=0 from lumen_commands.push_social_devices where user_id=a),'no accord left: no registration kept';
 assert (select bool_and(lumen_commands.authorize_friend_challenge_push('2027-06-15 15:00:30+00',r.reservation_id) is null)
         from (select distinct reservation_id from lumen_commands.push_friend_challenge_dispatches where state='reserved') r),
  'revoked after the reservation: nothing is authorized';
 assert lumen_commands.reserve_friend_challenge_push('2027-06-15 15:10:00+00',50)='[]'::jsonb,'revoked: nothing reserved';
 -- Revocation stays possible with the switch closed.
 update lumen_commands.feature_flags set enabled=false where name='social_push';
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'disable','friend_challenge');
 assert result->>'available'='false';
 reset role;
 update lumen_commands.feature_flags set enabled=true where name='social_push';

 -- 9. Never notified: no accord (n), no longer a friend (x), before the accord (chold).
 assert not exists(select 1 from lumen_commands.push_friend_challenge_dispatches d
  join lumen.social_challenge_invites i on i.id=d.invite_id
  where d.user_id=n or i.challenge_id in (chx,chold,ch2)),'no accord, not a friend, older than the accord, already opened';

 -- 10. Cleanup: stale reservations, old rows, inactive registrations.
 result:=lumen_commands.cleanup_friend_challenge_push(noon+interval '8 days');
 assert (result->>'oldReservations')::integer>=1 and (select count(*)=0 from lumen_commands.push_friend_challenge_dispatches),result::text;
 update lumen_commands.push_social_devices set updated_at=noon-interval '91 days' where user_id=n;
 result:=lumen_commands.cleanup_friend_challenge_push(noon);
 assert result->>'inactiveDevices'='1' and not exists(select 1 from lumen_commands.push_social_devices where user_id=n);

 -- 11. The daily reminder was neither read nor written.
 assert daily_before=(select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r) s),'the daily reminder is untouched';
 raise notice 'friend-challenge-push-1035: ok';
end
$test$;
rollback;
