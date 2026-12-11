-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1251: audience
-- measurement exempt from consent. P1 attempt events (accounts only, closed list of
-- properties, once per attempt, bounded, purged), P2 attempt closures (idempotent,
-- verified client time, bounded, carried by lumen_track_screens), P3 platform on the
-- screen counters, legacy call of #1078, aggregated reading, erasure and export.
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001251001'; -- analytics_cockpit
 a constant uuid:='00000000-0000-4000-8000-000001251002';
 b constant uuid:='00000000-0000-4000-8000-000001251003';
 qa constant uuid:='00000000-0000-4000-8000-000001251004';     -- internal account
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 r jsonb; x jsonb; cl jsonb; n integer; rep jsonb;
 track constant text:='public.lumen_track_screens(text,jsonb,text,jsonb)';
 event constant text:='public.lumen_track_event(text,text,text,integer,jsonb)';
 report constant text:='public.lumen_admin_audience_1251(integer,boolean)';
 props jsonb:=jsonb_build_object('basis','audience','platform','web','traffic_type','human','attempt_id','att-0001',
  'attempt_mode','campaign','stable_quest_id','q-001','quest_ordinal',1,'app_version','1.2.3');
begin
 delete from lumen_commands.screen_views;delete from lumen_commands.screen_view_batches;delete from lumen_commands.attempt_closures;
 delete from lumen.analytics_events where properties->>'basis'='audience';
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),(b,now()-interval '30 days'),(qa,now()-interval '90 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit'),(qa,'premium_preview');

 -- Access and privacy.
 assert to_regprocedure('public.lumen_track_screens(text,jsonb)') is null,'one entry point only (no PostgREST ambiguity)';
 assert not has_function_privilege('anon',track,'EXECUTE') and has_function_privilege('authenticated',track,'EXECUTE');
 assert not has_function_privilege('anon',report,'EXECUTE') and has_function_privilege('authenticated',report,'EXECUTE');
 assert not has_table_privilege('authenticated','lumen_commands.attempt_closures','SELECT');
 assert exists(select 1 from lumen_privacy.policy() where rel='attempt_closures' and action='delete'),'closures erased and exported with the account';
 assert (select count(*) from lumen_privacy.policy() where rel in ('screen_views','screen_view_batches','analytics_events'))=3,'earlier policy entries are kept';

 -- P1 · a guest never writes an audience event.
 perform set_config('request.jwt.claim.sub','',true);
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props);
 assert not exists(select 1 from lumen.analytics_events where properties->>'basis'='audience'),'guest refused';
 -- The historical opt-in path is unchanged (not audience, still open to guests).
 perform public.lumen_track_event('guest-device-01','session_start','session-0001',null,'{"traffic_type":"human"}');
 assert exists(select 1 from lumen.analytics_events where anonymous_id='guest-device-01' and event_name='session_start'),'legacy path kept';

 -- P1 · signed in: one row, properties reduced.
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props||'{"email":"x@example.invalid","constellation_name":"Lyra"}');
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props);
 select count(*) into n from lumen.analytics_events where user_id=a and properties->>'basis'='audience';
 assert n=1,'once per attempt and event: '||n;
 select to_jsonb(e) into x from lumen.analytics_events e where user_id=a and properties->>'basis'='audience';
  assert not (x->'properties' ? 'email') and not (x->'properties' ? 'constellation_name') and x->'properties'->>'platform'='web',x::text;
 perform public.lumen_track_event('device-a-0001','attempt_abandoned','session-0001',1,props||'{"reason":"explicit"}');
 perform public.lumen_track_event('device-a-0001','hint_used','session-0001',1,props||'{"attempt_id":"att-0002"}');            -- not an audience event
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props||'{"platform":"tv","attempt_id":"att-0003"}'); -- unknown platform
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props||jsonb_build_object('attempt_id','att-0004','reason',repeat('x',3000))); -- oversized
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props||'{"attempt_id":"bad id!"}');      -- invalid attempt
 select count(*) into n from lumen.analytics_events where user_id=a and properties->>'basis'='audience';
 assert n=2,'started + abandoned only: '||n;
 -- Retention: an audience row older than 13 months goes with the next write; other history stays.
 insert into lumen.analytics_events(user_id,anonymous_id,event_name,session_id,occurred_at,properties)
 values(b,'device-b-0001','attempt_started','session-old1',now()-interval '14 months','{"basis":"audience","attempt_id":"att-old","platform":"web"}'),
  (b,'device-old-01','attempt_started','session-old1',now()-interval '14 months','{"attempt_id":"att-old"}');
 perform public.lumen_track_event('device-a-0001','attempt_started','session-0001',1,props||'{"attempt_id":"att-0005"}');
 assert not exists(select 1 from lumen.analytics_events where properties->>'attempt_id'='att-old' and properties->>'basis'='audience'),'purged at 13 months';
 assert exists(select 1 from lumen.analytics_events where anonymous_id='device-old-01'),'historical rows untouched';

 -- P2 · closures carried by the screen call, with P3 platform.
 cl:=jsonb_build_array(
  jsonb_build_object('attempt_id','att-0001','quest_id','q-001','kind','new','outcome','abandoned','active_seconds',95,'hints',2,'verifies',1,'guided',0,'mistake',true,'closed_at',now(),'platform','web','version','1.2.3'),
  jsonb_build_object('attempt_id','att-0006','quest_id','q-002','kind','replay','outcome','replaced','active_seconds',40,'hints',0,'closed_at',now()-interval '2 days','platform','android_app'),
  jsonb_build_object('attempt_id','att-0007','kind','new','outcome','replaced','closed_at',now()+interval '1 day','platform','web'),     -- future
  jsonb_build_object('attempt_id','att-0008','kind','new','outcome','replaced','closed_at',now()-interval '40 days','platform','web'),  -- too old
  jsonb_build_object('attempt_id','att-0009','kind','new','outcome','won','closed_at',now(),'platform','web'),                        -- a victory is never a closure
  jsonb_build_object('attempt_id','att-0010','kind','new','outcome','replaced','active_seconds',99999,'closed_at',now(),'platform','web')); -- beyond 6 h
 r:=public.lumen_track_screens('batch-a-1251-01',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','none','count',2)),'android_app',cl);
 assert (r->>'accepted')::int=1 and (r->>'closed')::int=2 and (r->>'closedSkipped')::int=4,r::text;
 select to_jsonb(c) into x from lumen_commands.attempt_closures c where attempt_id='att-0001';
 assert x->>'outcome'='abandoned' and (x->>'active_seconds')::int=95 and (x->>'hints')::int=2 and (x->>'mistake')::boolean and x->>'app_version'='1.2.3',x::text;
 assert exists(select 1 from lumen_commands.screen_views where user_id=a and platform='android_app' and views=2),'platform recorded';
 -- Resent (same batch, same closures, plus one): nothing counted twice, the new closure lands.
 r:=public.lumen_track_screens('batch-a-1251-01',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','none','count',2)),'android_app',
  cl||jsonb_build_array(jsonb_build_object('attempt_id','att-0011','kind','new','outcome','replaced','closed_at',now(),'platform','ios_pwa')));
 assert (r->>'duplicate')::boolean and (r->>'closed')::int=1,r::text;
 assert (select count(*) from lumen_commands.attempt_closures where user_id=a)=3 and (select views from lumen_commands.screen_views where user_id=a and platform='android_app')=2;
 -- Closures alone (no counter) are accepted.
 r:=public.lumen_track_screens('batch-a-1251-02','[]','web',jsonb_build_array(jsonb_build_object('attempt_id','att-0012','kind','new','outcome','replaced','closed_at',now(),'platform','web')));
 assert (r->>'closed')::int=1 and (r->>'accepted')::int=0,r::text;
 begin perform public.lumen_track_screens('batch-a-1251-03','[]','web',(select jsonb_agg(jsonb_build_object('attempt_id','att-x'||g,'kind','new','outcome','replaced','closed_at',now(),'platform','web')) from generate_series(1,11) g));
  raise exception 'unbounded closures';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_track_screens('batch-a-1251-04','[]','web','{"attempt_id":"x"}');
  raise exception 'closures must be an array';exception when invalid_parameter_value then null;end;

 -- P3 · the same screen on two platforms is two rows; an unknown platform is 'unknown'.
 r:=public.lumen_track_screens('batch-a-1251-05',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','none','count',1)),'web',null);
 r:=public.lumen_track_screens('batch-a-1251-06',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','none','count',1)),'windows-phone',null);
 assert (select count(*) from lumen_commands.screen_views where user_id=a and screen='play' and day=today)=3,'one row per platform';
 assert exists(select 1 from lumen_commands.screen_views where user_id=a and platform='unknown'),'unknown platform kept apart';
 -- The #1078 call (batch, views) still works.
 r:=public.lumen_track_screens('batch-a-1251-07',jsonb_build_array(jsonb_build_object('day',today,'screen','sky','previous','play','count',1)));
 assert (r->>'accepted')::int=1 and exists(select 1 from lumen_commands.screen_views where user_id=a and screen='sky' and platform='unknown'),r::text;
 -- Every account's old counters are purged, not only the caller's.
 insert into lumen_commands.screen_views(user_id,day,screen,previous,platform,views) values(b,today-120,'play','none','web',1);
 insert into lumen_commands.attempt_closures(user_id,attempt_id,kind,outcome,platform,closed_at) values(b,'att-old-b','new','replaced','web',now()-interval '14 months');
 r:=public.lumen_track_screens('batch-a-1251-08','[]','web',null);
 assert not exists(select 1 from lumen_commands.screen_views where user_id=b and day=today-120),'screen counters: 90 days';
 assert not exists(select 1 from lumen_commands.attempt_closures where attempt_id='att-old-b'),'closures: 13 months';

 -- Internal account data for the report.
 perform set_config('request.jwt.claim.sub',qa::text,true);
 r:=public.lumen_track_screens('batch-q-1251-01',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','none','count',4)),'ios_pwa',
  jsonb_build_array(jsonb_build_object('attempt_id','att-q-01','kind','new','outcome','abandoned','closed_at',now(),'platform','ios_pwa')));

 -- Aggregated reading.
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_audience_1251();raise exception 'a player read the report';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_audience_1251(365);raise exception 'unbounded period';exception when invalid_parameter_value then null;end;
 r:=public.lumen_admin_audience_1251(7);
 assert jsonb_array_length(r->'closures')>0 and not exists(select 1 from jsonb_array_elements(r->'closures') k where k->>'platform'='ios_pwa' and k->>'outcome'='abandoned'),'internal excluded: '||r::text;
 select k into x from jsonb_array_elements(r->'closures') k where k->>'outcome'='abandoned' and k->>'platform'='web';
 assert (x->>'attempts')::int=1 and (x->>'withHint')::int=1 and (x->>'withMistake')::int=1 and (x->>'medianActiveSeconds')::numeric=95,x::text;
 select k into x from jsonb_array_elements(r->'events') k where k->>'event'='attempt_started';
 assert (x->>'events')::int=2 and (x->>'players')::int=1,x::text;
 assert exists(select 1 from jsonb_array_elements(r->'screens') k where k->>'platform'='android_app' and (k->>'views')::int=2),r::text;
 r:=public.lumen_admin_audience_1251(7,true);
 assert exists(select 1 from jsonb_array_elements(r->'screens') k where k->>'platform'='ios_pwa' and (k->>'openers')::int=1),r::text;
 assert position('-4000-8000-' in r::text)=0 and position('att-' in r::text)=0,'aggregates only: '||r::text;

 -- Erasure and export follow the account.
 perform set_config('request.jwt.claim.sub','',true);
 rep:=lumen_privacy.review_erasure(a,array['device-a-0001']);
 assert (rep->'tables'->'lumen_commands.attempt_closures'->>'rows')::int=4,'closures in the erasure/export review: '||(rep->'tables')::text;
 delete from auth.users where id=a;
 assert not exists(select 1 from lumen_commands.attempt_closures where user_id=a) and not exists(select 1 from lumen_commands.screen_views where user_id=a);
end $$;
rollback;
