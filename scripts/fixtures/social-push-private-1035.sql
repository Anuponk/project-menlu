-- #1035, private commissioning: the public switch stays closed, only an account holding
-- the private capability `social_push_preview` is served, the job calls a sender only
-- when a message is due and its token never leaves the vault. Synthetic accounts and
-- subscriptions, an injected clock, a recorded transport. Rolled back at the end.
begin;
-- Without a vault (this test database), no token can match.
do $novault$
begin
 assert to_regnamespace('vault') is null and to_regnamespace('net') is null,'this fixture brings its own vault and transport';
 assert not lumen_commands.social_push_job_authorized(repeat('0123456789abcdef',4)),'no vault: no token is accepted';
end
$novault$;
create schema vault;
create schema net;
create table vault.decrypted_secrets(name text,decrypted_secret text);
create table net.fixture_requests(url text,headers jsonb,body jsonb,timeout_milliseconds integer);
create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer)
returns bigint language sql as $$
 insert into net.fixture_requests values(url,headers,body,timeout_milliseconds) returning 1::bigint
$$;
do $test$
declare
 a constant uuid:='00000000-0000-4000-8000-000000010551'; -- tester: receives the private capability
 b constant uuid:='00000000-0000-4000-8000-000000010552'; -- friend of both, not a tester
 n constant uuid:='00000000-0000-4000-8000-000000010553'; -- player with accords, not a tester
 sa constant uuid:='00000000-0000-4000-8000-000000010561';
 sn constant uuid:='00000000-0000-4000-8000-000000010563';
 a1 constant uuid:='00000000-0000-4000-8000-000000010571';
 n1 constant uuid:='00000000-0000-4000-8000-000000010573';
 key constant text:='B'||repeat('A',86);
 sub1 constant jsonb:=jsonb_build_object('endpoint','https://fcm.googleapis.com/fcm/send/synthetic-1035p-a1',
  'keys',jsonb_build_object('p256dh',key,'auth',repeat('A',22)));
 token constant text:=repeat('0123456789abcdef',4);
 -- 14:00 in Paris (summer time); 03:00 UTC is 05:00 in Paris.
 noon constant timestamptz:='2027-06-15 12:00:00+00';
 night constant timestamptz:='2027-06-15 03:00:00+00';
 friend_sender constant text:='https://tjdjlavmusmncuszhsuw.supabase.co/functions/v1/lumen-friend-challenge-push';
 last_monday date;
 frozen_before boolean;
 result jsonb;
 signature text;
 daily_before text;
 ch1 uuid; ch2 uuid;
 t1 uuid;
begin
 -- Grants: nothing new for an account; the senders may only ask whether a token matches.
 foreach signature in array array['lumen_commands.social_push_available(uuid)',
  'lumen_commands.social_push_due(timestamptz)','lumen_commands.run_social_push_job(timestamptz)',
  'lumen_commands.social_push_job_authorized(text)','lumen_commands.prepare_social_result_push()'] loop
  assert not has_function_privilege('anon',signature,'execute')
   and not has_function_privilege('authenticated',signature,'execute')
   and not has_function_privilege('service_role',signature,'execute'),signature;
 end loop;
 assert has_function_privilege('service_role','public.lumen_social_push_job_v1(text)','execute');
 assert not has_function_privilege('anon','public.lumen_social_push_job_v1(text)','execute');
 assert not has_function_privilege('authenticated','public.lumen_social_push_job_v1(text)','execute');
 -- Shipped closed, and private for nobody.
 assert (select not enabled from lumen_commands.feature_flags where name='social_push'),'the public switch is closed';
 assert not exists(select 1 from lumen.internal_capabilities where capability='social_push_preview'),
  'the migration grants the private capability to nobody';

 insert into auth.users(id) values(a),(b),(n);
 insert into lumen.profiles(user_id,nickname,nickname_ready)
  values(a,'Priv1035A',true),(b,'Priv1035B',true),(n,'Priv1035N',true);
 insert into auth.sessions(id,user_id,not_after) values(sa,a,null),(sn,n,null);
 insert into lumen.social_friend_edges(user_id,friend_user_id,state)
  values(a,b,'friends'),(b,a,'friends'),(n,b,'friends'),(b,n,'friends');
 insert into lumen_commands.push_configuration(singleton,vapid_public_key) values(true,key)
  on conflict(singleton) do update set vapid_public_key=excluded.vapid_public_key;
 select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) into daily_before from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r) s;

 -- 1. Nobody is served: nothing offered, no accord possible.
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',sa)::text,true);
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read',null,a1);
 assert result->>'available'='false' and result->>'vapidPublicKey' is null,result::text;
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,sub1,'Europe/Paris','fr');
  raise exception 'an account that is not served gave an accord';
 exception when insufficient_privilege then assert sqlerrm='push_disabled'; end;
 reset role;

 -- 2. The private capability, for the tester only. The public switch does not move.
 insert into lumen.internal_capabilities(user_id,capability,expires_at)
  values(a,'social_push_preview',statement_timestamp()+interval '1 day');
 assert lumen_commands.social_push_available(a) and not lumen_commands.social_push_available(b)
  and not lumen_commands.social_push_available(n) and not lumen_commands.social_push_available(null);
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read',null,a1);
 assert result->>'available'='true' and result->>'vapidPublicKey'=key
  and jsonb_array_length(result->'offered')=4 and result->'categories'='{}'::jsonb,result::text;
 -- The accord stays explicit and per category.
 begin
  perform public.lumen_social_push_v1(a,'enable','friend_challenge',a1,null,sub1,'Europe/Paris','fr');
  raise exception 'implicit consent accepted';
 exception when invalid_parameter_value then assert sqlerrm='push_consent_required'; end;
 result:=public.lumen_social_push_v1(a,'enable','friend_challenge',a1,true,sub1,'Europe/Paris','fr');
 assert result->'categories'=jsonb_build_object('friend_challenge',true) and result->>'deviceRegistered'='true',result::text;
 reset role;
 -- Another player is still not served.
 perform set_config('request.jwt.claim.sub',n::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',sn)::text,true);
 set local role authenticated;
 result:=public.lumen_social_push_v1(n,'read',null,n1);
 assert result->>'available'='false' and result->>'vapidPublicKey' is null,result::text;
 begin
  perform public.lumen_social_push_v1(n,'enable','friend_challenge',n1,true,
   jsonb_set(sub1,'{endpoint}','"https://fcm.googleapis.com/fcm/send/synthetic-1035p-n1"'),'Europe/Paris','fr');
  raise exception 'a player who is not a tester gave an accord';
 exception when insufficient_privilege then assert sqlerrm='push_disabled'; end;
 reset role;
 assert (select not enabled from lumen_commands.feature_flags where name='social_push'),'the public switch is still closed';

 -- 3. A friend who is not a tester challenges both. Only the tester can be notified,
 --    even though the other player holds accords and a registration (as left by a
 --    public opening that was closed again).
 update lumen_commands.push_social_consents set consented_at=noon-interval '2 days' where user_id=a;
 update lumen_commands.push_social_devices set updated_at=noon-interval '1 day' where user_id=a;
 insert into lumen_commands.push_social_consents(user_id,category,consented_at)
  values(n,'friend_challenge',noon-interval '2 days'),(n,'weekly_recap',noon-interval '2 days');
 insert into lumen_commands.push_social_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at)
  values(n,n1,'https://fcm.googleapis.com/fcm/send/synthetic-1035p-n1',key,repeat('A',22),'Europe/Paris','fr',noon-interval '1 day');
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(1,b,'Priv1035B',60) returning id into ch1;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at)
  values(ch1,a,noon-interval '10 minutes'),(ch1,n,noon-interval '10 minutes');
 assert (select count(*)=1 and min(e.user_id::text)=a::text and min(e.device_id::text)=a1::text
         from lumen_commands.eligible_friend_challenge_push(noon) e),'only the tester is eligible';
 assert lumen_commands.social_push_due(noon)=array['lumen-friend-challenge-push'],lumen_commands.social_push_due(noon)::text;
 assert lumen_commands.social_push_due(night)='{}','quiet hours: nothing is due';

 -- 4. The job. Without its token it fails loudly and queues nothing.
 begin
  perform lumen_commands.run_social_push_job(noon);
  raise exception 'the job ran without a token';
 exception when object_not_in_prerequisite_state then assert sqlerrm='social push job token is missing'; end;
 assert (select count(*)=0 from net.fixture_requests);
 insert into vault.decrypted_secrets values('lumen_social_push_job_token',token);
 -- Nothing due: no call at all.
 assert lumen_commands.run_social_push_job(night)=0 and (select count(*)=0 from net.fixture_requests),'quiet hours: no call';
 -- One sender has work: one call, to that sender only, with the token of the vault.
 assert lumen_commands.run_social_push_job(noon)=1;
 assert (select count(*)=1 and min(r.url)=friend_sender and min(r.headers->>'Authorization')='Bearer '||token
          and min(r.body::text)='{}' from net.fixture_requests r),'one call to the friend-challenge sender';

 -- 5. The senders ask whether the token they received matches; nothing else is learnt.
 set local role service_role;
 assert public.lumen_social_push_job_v1(token);
 assert not public.lumen_social_push_job_v1(reverse(token));
 assert not public.lumen_social_push_job_v1(left(token,31));
 assert not public.lumen_social_push_job_v1(token||' ');
 assert not public.lumen_social_push_job_v1(null);
 reset role;
 update vault.decrypted_secrets set decrypted_secret='short' where name='lumen_social_push_job_token';
 assert not lumen_commands.social_push_job_authorized('short'),'a weak token is never accepted';
 update vault.decrypted_secrets set decrypted_secret=token where name='lumen_social_push_job_token';

 -- 6. The sender reserves and authorizes for the tester, once; then nothing is due.
 result:=lumen_commands.reserve_friend_challenge_push(noon,20);
 assert jsonb_array_length(result)=1,result::text;
 t1:=(result->0->>'reservationId')::uuid;
 result:=lumen_commands.authorize_friend_challenge_push(noon,t1);
 assert result->>'reservationId'=t1::text and result#>>'{subscription,endpoint}'=sub1->>'endpoint',result::text;
 assert (select count(*)=1 and min(x.user_id::text)=a::text from lumen_commands.push_friend_challenge_dispatches x
         where x.user_id in (a,b,n)),'one message, for the tester';
 assert lumen_commands.social_push_due(noon)='{}','already announced: nothing is due';
 assert lumen_commands.run_social_push_job(noon)=0 and (select count(*)=1 from net.fixture_requests),'no second call';

 -- 7. Rankings are frozen by the sender only for the accord of an account that is served.
 --    (The Défi du jour itself is in service, as in production.)
 update lumen_commands.feature_flags set enabled=true where name='daily_challenge';
 last_monday:=lumen_commands.daily_monday(lumen_commands.daily_today())-7;
 select exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=last_monday) into frozen_before;
 perform lumen_commands.prepare_social_result_push();
 assert frozen_before=exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=last_monday),
  'the accord of a player who is not served freezes nothing';
 insert into lumen_commands.push_social_consents(user_id,category,consented_at) values(a,'weekly_recap',noon);
 perform lumen_commands.prepare_social_result_push();
 assert exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=last_monday),
  'the accord of the tester makes the sender the first reader';

 -- 8. Capability expired: the tester is no longer served, their accords stay revocable.
 update lumen.internal_capabilities set expires_at=statement_timestamp()-interval '1 second'
 where user_id=a and capability='social_push_preview';
 insert into lumen.social_challenges(puzzle_id,sender_user_id,sender_display_name,source_duration_seconds)
  values(2,b,'Priv1035B',60) returning id into ch2;
 insert into lumen.social_challenge_invites(challenge_id,recipient_user_id,created_at)
  values(ch2,a,noon+interval '2 hours');
 assert (select count(*)=0 from lumen_commands.eligible_friend_challenge_push(noon+interval '3 hours')),'expired capability: nobody is eligible';
 assert lumen_commands.social_push_due(noon+interval '3 hours')='{}';
 assert lumen_commands.run_social_push_job(noon+interval '3 hours')=0 and (select count(*)=1 from net.fixture_requests);
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',sa)::text,true);
 set local role authenticated;
 result:=public.lumen_social_push_v1(a,'read',null,a1);
 assert result->>'available'='false' and result->'categories'->>'friend_challenge'='true',result::text;
 result:=public.lumen_social_push_v1(a,'disable','friend_challenge');
 result:=public.lumen_social_push_v1(a,'disable','weekly_recap');
 assert result->'categories'='{}'::jsonb,result::text;
 reset role;
 assert (select count(*)=0 from lumen_commands.push_social_consents where user_id=a)
  and (select count(*)=0 from lumen_commands.push_social_devices where user_id=a),'no accord left: the subscriptions are removed';

 -- 9. The public switch never moved and the daily reminder was neither read nor written.
 assert (select not enabled from lumen_commands.feature_flags where name='social_push');
 assert daily_before=(select md5(coalesce(string_agg(t::text,'|' order by t::text),'')) from (
  select to_jsonb(p)::text as t from lumen_commands.push_preferences p
  union all select to_jsonb(d)::text from lumen_commands.push_devices d
  union all select to_jsonb(r)::text from lumen_commands.push_daily_dispatches r) s),'the daily reminder is untouched';
 raise notice 'social-push-private-1035: ok';
end
$test$;
rollback;
