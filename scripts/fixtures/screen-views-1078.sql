-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1078: screens opened,
-- counted per account, Paris day, screen and previous screen (increments, idempotent
-- batches, bounds, validation, purge, privacy), and their aggregated adoption
-- (admin only, internal accounts, coverage versus zero, no identifier).
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001078001'; -- analytics_cockpit
 a constant uuid:='00000000-0000-4000-8000-000001078002';
 b constant uuid:='00000000-0000-4000-8000-000001078003';      -- grids only
 c constant uuid:='00000000-0000-4000-8000-000001078004';      -- opens, never plays
 qa constant uuid:='00000000-0000-4000-8000-000001078005';     -- internal account
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 d1 date; d2 date; r jsonb; s jsonb; x jsonb; q1 text;
 track constant text:='public.lumen_track_screens(text,jsonb)';
 adoption constant text:='public.lumen_admin_screen_adoption(integer,boolean)';
begin
 d1:=today-1;d2:=today-2;
 delete from lumen_commands.screen_views;delete from lumen_commands.screen_view_batches;delete from lumen_commands.ranking_runs;
 select quest_id into q1 from lumen_commands.quest_rules order by quest_id limit 1;
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),(b,now()-interval '30 days'),
  (c,now()-interval '30 days'),(qa,now()-interval '90 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit'),(qa,'premium_preview');

 -- Access and privacy.
 assert not has_function_privilege('anon',track,'EXECUTE') and has_function_privilege('authenticated',track,'EXECUTE');
 assert not has_function_privilege('anon',adoption,'EXECUTE');
 assert not has_table_privilege('authenticated','lumen_commands.screen_views','SELECT');
 assert not has_table_privilege('authenticated','lumen_commands.screen_view_batches','SELECT');
 assert (select count(*) from lumen_privacy.policy() where rel in ('screen_views','screen_view_batches') and action='delete')=2,'erased with the account';
 assert exists(select 1 from lumen_privacy.policy() where rel='commerce_events'),'earlier policy entries are kept';
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_track_screens('batch-anon-01','[]');raise exception 'anonymous write';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_screen_adoption();raise exception 'a player read the adoption';exception when insufficient_privilege then null;end;
 begin perform public.lumen_track_screens('short','[]');raise exception 'invalid batch id';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_track_screens('batch-a-0000',(select jsonb_agg(jsonb_build_object('day',today,'screen','sky','previous','none','count',1)) from generate_series(1,21)));
  raise exception 'unbounded batch';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_screen_adoption(365);raise exception 'unbounded period';exception when invalid_parameter_value then null;end;

 -- Nothing measured yet: no day is covered, nothing is a zero.
 r:=public.lumen_admin_screen_adoption(7);
 assert r->>'viewsStart' is null and (r->>'openers')::int=0 and r->>'players' is null and jsonb_array_length(r->'screens')=0,r::text;
 assert not exists(select 1 from jsonb_array_elements(r->'daily') k where (k->>'covered')::boolean or k->>'views' is not null),'not covered is never 0: '||r::text;

 -- Account a: counters add up; invalid items are skipped without refusing the batch.
 perform set_config('request.jwt.claim.sub',a::text,true);
 x:=jsonb_build_array(
  jsonb_build_object('day',d2,'screen','sky','previous','none','count',1),
  jsonb_build_object('day',d2,'screen','constellation','previous','sky','count',2),
  jsonb_build_object('day',d2,'screen','play','previous','constellation','count',2),
  jsonb_build_object('day',d2,'screen','shop','previous','sky','count',1),               -- not a counted screen
  jsonb_build_object('day',d2,'screen','sky','previous','elsewhere','count',1),          -- unknown origin
  jsonb_build_object('day',today+1,'screen','sky','previous','none','count',1),          -- future day
  jsonb_build_object('day',today-8,'screen','sky','previous','none','count',1),          -- too old
  jsonb_build_object('day',d2,'screen','sky','previous','none','count',0),               -- no opening
  jsonb_build_object('day','soon','screen','sky','previous','none','count',1));          -- not a date
 s:=public.lumen_track_screens('batch-a-0001',x);
 assert (s->>'accepted')::int=3 and (s->>'skipped')::int=6 and (s->>'duplicate')::boolean=false,s::text;
 -- The same batch sent again counts once.
 s:=public.lumen_track_screens('batch-a-0001',x);
 assert (s->>'accepted')::int=0 and (s->>'duplicate')::boolean,'resent batch: '||s::text;
 assert (select sum(views) from lumen_commands.screen_views where user_id=a)=5;
 -- A new batch increments the same counters.
 s:=public.lumen_track_screens('batch-a-0002',jsonb_build_array(
  jsonb_build_object('day',d2,'screen','constellation','previous','sky','count',1),
  jsonb_build_object('day',d1,'screen','challenges','previous','none','count',1),
  jsonb_build_object('day',d1,'screen','rankings','previous','challenges','count',1),
  jsonb_build_object('day',today,'screen','social','count',1),                           -- previous omitted = none
  jsonb_build_object('day',today,'screen','account','previous','social','count',1)));
 assert (s->>'accepted')::int=5,s::text;
 assert (select views from lumen_commands.screen_views where user_id=a and day=d2 and screen='constellation' and previous='sky')=3;
 assert (select previous from lumen_commands.screen_views where user_id=a and day=today and screen='social')='none';
 assert (select count(*) from lumen_commands.screen_views where user_id=a)=7,'one row per combination, not per opening';
 -- Bounded: 500 openings per account and day, whatever is sent.
 s:=public.lumen_track_screens('batch-a-0003',jsonb_build_array(
  jsonb_build_object('day',d1,'screen','play','previous','none','count',400),
  jsonb_build_object('day',d1,'screen','sky','previous','play','count',400),
  jsonb_build_object('day',d1,'screen','social','previous','sky','count',5)));
 assert (s->>'accepted')::int=2 and (s->>'skipped')::int=1,'the day budget stops the rest: '||s::text;
 assert (select sum(views) from lumen_commands.screen_views where user_id=a and day=d1)=500;
 -- Purge on write: counters older than 90 days and batch identifiers older than 8 days.
 insert into lumen_commands.screen_views(user_id,day,screen,previous,views) values(a,today-91,'sky','none',3);
 insert into lumen_commands.screen_view_batches(user_id,batch_id,recorded_at) values(a,'batch-a-old1',clock_timestamp()-interval '9 days');
 perform public.lumen_track_screens('batch-a-0004',jsonb_build_array(jsonb_build_object('day',today,'screen','play','previous','account','count',1)));
 assert not exists(select 1 from lumen_commands.screen_views where user_id=a and day<today-90);
 assert not exists(select 1 from lumen_commands.screen_view_batches where user_id=a and batch_id='batch-a-old1');
 -- Reset the heavy day so the adoption figures below stay readable.
 delete from lumen_commands.screen_views where user_id=a and day=d1 and screen in ('play','sky');

 -- Account b only plays grids; account c opens Lumen and never plays; qa is internal.
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.lumen_track_screens('batch-b-0001',jsonb_build_array(
  jsonb_build_object('day',d1,'screen','play','previous','none','count',3),jsonb_build_object('day',today,'screen','play','previous','none','count',1)));
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.lumen_track_screens('batch-c-0001',jsonb_build_array(
  jsonb_build_object('day',d1,'screen','sky','previous','none','count',1),jsonb_build_object('day',d1,'screen','constellation','previous','sky','count',1)));
 -- Another account may reuse a batch identifier: identifiers are per account.
 s:=public.lumen_track_screens('batch-a-0001',jsonb_build_array(jsonb_build_object('day',d1,'screen','social','previous','constellation','count',1)));
 assert (s->>'accepted')::int=1,s::text;
 perform set_config('request.jwt.claim.sub',qa::text,true);
 perform public.lumen_track_screens('batch-q-0001',jsonb_build_array(jsonb_build_object('day',d1,'screen','rankings','previous','none','count',9)));
 -- Quest attempts (players in game): a and b, plus the internal account; one before the measurement.
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible,result) values
  (a,'s1aaaaaa-reset-0',q1,0,now(),(d2+time '12:00') at time zone 'Europe/Paris',true,null),
  (b,'s1bbbbbb-reset-0',q1,0,now(),(d1+time '12:00') at time zone 'Europe/Paris',true,null),
  (qa,'s1qqqqqq-reset-0',q1,0,now(),(d1+time '12:00') at time zone 'Europe/Paris',true,null),
  (c,'s0cccccc-reset-0',q1,0,now(),(today-5+time '12:00') at time zone 'Europe/Paris',true,null);

 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_screen_adoption(7);
 assert (r->>'viewsStart')::date=d2 and (r->>'today')::date=today and r->>'timeZone'='Europe/Paris',r::text;
 assert (r->>'openers')::int=3,'a, b and c opened Lumen: '||r::text;
 assert (r->>'players')::int=2,'a and b played since the measurement started; c played before it: '||r::text;
 assert (r->>'playOnly')::int=1,'only b never left the grids: '||r::text;
 -- Per screen: distinct visitors, openings, visitor-days.
 select k into x from jsonb_array_elements(r->'screens') k where k->>'screen'='constellation';
 assert (x->>'visitors')::int=2 and (x->>'views')::int=4 and (x->>'visitorDays')::int=2,x::text;
 select k into x from jsonb_array_elements(r->'screens') k where k->>'screen'='play';
 assert (x->>'visitors')::int=2 and (x->>'views')::int=7 and (x->>'visitorDays')::int=4,x::text;
 select k into x from jsonb_array_elements(r->'screens') k where k->>'screen'='rankings';
 assert (x->>'visitors')::int=1 and (x->>'views')::int=1,'the internal account is excluded by default: '||x::text;
 assert r->'screens'->0->>'screen' in ('play','constellation','sky','social'),'sorted by visitors';
 -- Transitions never include the first screen of a visit.
 assert not exists(select 1 from jsonb_array_elements(r->'transitions') k where k->>'from'='none'),r::text;
 select k into x from jsonb_array_elements(r->'transitions') k where k->>'from'='sky' and k->>'to'='constellation';
 assert (x->>'views')::int=4 and (x->>'visitors')::int=2,x::text;
 assert r->'transitions'->0->>'from'='sky' and r->'transitions'->0->>'to'='constellation','sorted by openings: '||(r->'transitions')::text;
 -- Coverage: days before the first counter are not zeros; covered days without opening are.
 assert jsonb_array_length(r->'daily')=7 and (r->'daily'->3->>'covered')::boolean=false and r->'daily'->3->>'views' is null,(r->'daily')::text;
 assert (r->'daily'->4->>'covered')::boolean and (r->'daily'->4->>'openers')::int=1 and (r->'daily'->4->>'views')::int=6,(r->'daily'->4)::text;
 assert (r->'daily'->6->>'current')::boolean and (r->'daily'->6->>'openers')::int=2,(r->'daily'->6)::text;
 -- Internal accounts on request.
 s:=public.lumen_admin_screen_adoption(7,true);
 assert (s->>'openers')::int=4 and (s->>'players')::int=3,s::text;
 select k into x from jsonb_array_elements(s->'screens') k where k->>'screen'='rankings';
 assert (x->>'visitors')::int=2 and (x->>'views')::int=10,x::text;
 -- A shorter period changes the perimeter only.
 s:=public.lumen_admin_screen_adoption(1);
 assert (s->>'openers')::int=2 and jsonb_array_length(s->'daily')=1,s::text;
 -- Minimisation: aggregates only.
 assert position('-4000-8000-' in s::text||r::text)=0 and position('user' in lower(r::text))=0 and position('batch' in lower(r::text))=0,'no identifier: '||r::text;

 -- Erasure follows the account.
 delete from auth.users where id=c;
 assert not exists(select 1 from lumen_commands.screen_views where user_id=c) and not exists(select 1 from lumen_commands.screen_view_batches where user_id=c);
end $$;
rollback;
