-- #1459, #1460: before and after a publication, on synthetic accounts. Everything is rolled back.
begin;
delete from public.lumen_sync_health; delete from lumen_commands.outbox_health; delete from lumen_commands.performance_samples;
delete from lumen_commands.canonical_receipts; delete from lumen_commands.legacy_receipts;
update lumen_ops.critical_incidents set sample=0,streak=0,episode=0,affected=0,sampled_at=null,opened_at=null,resolved_at=null where signature='release';
delete from lumen_commands.activity_mail where source_id like 'release:%';
insert into auth.users(id) select ('00000000-0000-4000-8000-0000000145'||lpad(n::text,2,'0'))::uuid from generate_series(10,49) n;
create or replace function pg_temp.p(n integer) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000145'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.sync(n integer,p_event text,p_version text,p_at timestamptz,p_reason text default null,p_outcome text default null) returns void language sql as $$
 insert into public.lumen_sync_health(user_id,recorded_at,event,reason,outcome,app_version) values(pg_temp.p(n),p_at,p_event,p_reason,p_outcome,p_version) $$;
do $$
declare h jsonb; t constant timestamptz:=now(); old constant text:='Version 1.11.1+930 · aaaaaaa'; new constant text:='Version 1.11.1+931 · bbbbbbb';
 i lumen_ops.critical_incidents; mail jsonb; n integer;
begin
 -- The three forms are one version; anything else is not a version.
 assert (select count(distinct (b.version,b.build)) from unnest(array['1.11.1+930','1.11.1+930 aaaaaaa','Version 1.11.1+930 · aaaaaaa']) x,lateral lumen_ops.app_build(x) b)=1;
 assert not exists(select 1 from unnest(array['unknown','','1.11.1','Version x','1.11.1+930 <b>']) x,lateral lumen_ops.app_build(x) b);

 -- Nothing measured: said, never zero.
 h:=lumen_ops.release_health(t);
 assert h->'release'='null'::jsonb and h->'after'='null'::jsonb and h->'waiting'='null'::jsonb and h#>'{wins,after}'='null'::jsonb, h::text;
 assert lumen_ops.release_affected(h,t) is null;

 -- Ten healthy players on the old version, one failure without a network.
 for n in 10..19 loop perform pg_temp.sync(n,'hydration_ready',old,t-interval '30 hours'); end loop;
 perform pg_temp.sync(19,'hydration_failed',old,t-interval '29 hours','network');
 -- The new version, three players only: an effect of one player is not a trend.
 for n in 10..12 loop perform pg_temp.sync(n,'hydration_failed',new,t-interval '2 hours','profile_shape'); end loop;
 insert into lumen_commands.canonical_receipts(user_id,operation_id,request,outcome,recorded_at)
  values(pg_temp.p(10),'before','{}','{}',t-interval '3 hours'),(pg_temp.p(10),'after','{}','{}',t-interval '1 hour');
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at)
  values(pg_temp.p(11),'too-old','{}','{}',t-interval '3 days');
 h:=lumen_ops.release_health(t);
 assert h#>>'{release,version}'='1.11.1+931' and h#>>'{release,revision}'='bbbbbbb' and h#>>'{previous,version}'='1.11.1+930', h::text;
 assert (h#>>'{after,players}')::int=3 and (h#>>'{after,affected}')::int=3 and (h#>>'{before,players}')::int=10 and (h#>>'{before,affected}')::int=0, h::text;
 assert (h#>>'{after,starts}')::int=0, 'measured zero stays zero';
 assert (h#>>'{wins,after}')::int=1 and (h#>>'{wins,before}')::int=1, h::text;
 assert h#>'{latency,after}'='null'::jsonb, 'no latency sample';
 assert lumen_ops.release_affected(h,t) is null, 'three players conclude nothing';

 -- Eight players, five blocked: a regression (symptom of #1410).
 for n in 13..14 loop perform pg_temp.sync(n,'hydration_reconciliation',new,t-interval '1 hour','conflict','blocked'); end loop;
 for n in 15..17 loop perform pg_temp.sync(n,'hydration_ready',new,t-interval '1 hour'); end loop;
 h:=lumen_ops.release_health(t);
 assert lumen_ops.release_affected(h,t)=5, h::text;
 perform lumen_ops.observe_release(t);
 assert not exists(select 1 from lumen_commands.activity_mail where source_id like 'release:%'), 'one observation is not enough';
 for n in 1..6 loop perform lumen_ops.observe_release(t+make_interval(secs=>n)); end loop;
 select count(*) into n from lumen_commands.activity_mail where kind='incident_open' and source_id='release:1';
 assert n=1 and (select count(*) from lumen_commands.activity_mail where source_id like 'release:%')=1, 'a lasting failure sends one notice';
 select payload into mail from lumen_commands.activity_mail where source_id='release:1';
 assert mail->>'version'='1.11.1+931' and mail->>'revision'='bbbbbbb' and mail->>'reference'='1.11.1+930'
  and (mail->>'affected')::int=5 and (mail->>'players')::int=8 and (mail->>'reference_players')::int=10, mail::text;

 -- Silence: no conclusion, the incident neither closes nor reopens.
 assert lumen_ops.release_affected(lumen_ops.release_health(t+interval '9 hours'),t+interval '9 hours') is null;
 perform lumen_ops.observe_release(t+interval '9 hours');
 select * into i from lumen_ops.critical_incidents where signature='release';
 assert i.opened_at is not null and i.resolved_at is null, 'silence is not a recovery';

 -- A corrected version, healthy players: one recovery notice.
 for n in 10..17 loop perform pg_temp.sync(n,'hydration_ready','Version 1.11.1+932 · ccccccc',t+interval '10 hours'); end loop;
 perform lumen_ops.observe_release(t+interval '10 hours 1 minute');
 assert not exists(select 1 from lumen_commands.activity_mail where kind='incident_resolved' and source_id='release:1');
 perform lumen_ops.observe_release(t+interval '10 hours 2 minutes');
 perform lumen_ops.observe_release(t+interval '10 hours 3 minutes');
 select payload into strict mail from lumen_commands.activity_mail where kind='incident_resolved' and source_id='release:1';
 assert mail->>'version'='1.11.1+932', mail::text;

 -- A loss of network is never blamed on a version.
 for n in 10..17 loop perform pg_temp.sync(n,'hydration_failed','Version 1.11.1+932 · ccccccc',t+interval '10 hours 5 minutes','network'); end loop;
 assert lumen_ops.release_affected(lumen_ops.release_health(t+interval '10 hours 6 minutes'),t+interval '10 hours 6 minutes')=0;

 -- Saves waiting for more than five minutes; latency with its number of players.
 insert into lumen_commands.outbox_health(user_id,state,pending,failures,oldest_pending_at,updated_at)
  values(pg_temp.p(20),'pending',2,1,t-interval '8 minutes',t),
   (pg_temp.p(21),'pending',1,0,t-interval '1 minute',t),
   (pg_temp.p(22),'confirmed',0,0,null,t);
 insert into lumen_commands.performance_samples(owner_id,sample_day,recorded_at,version,build,platform,browser,network,metrics)
  values(pg_temp.p(20),t::date,t-interval '1 hour','1.11.1+931',931,'other','other','4g','{"cloud_rpc":400}');
 h:=lumen_ops.release_health(t);
 assert (h#>>'{waiting,players}')::int=1 and (h#>>'{latency,after,p95}')::int=400 and (h#>>'{latency,after,players}')::int=1, h::text;
end $$;
-- The comparison of #948 now sees the label sent by the game.
do $$
declare r jsonb;
begin
 delete from public.lumen_sync_health;
 for n in 10..19 loop
  perform pg_temp.sync(n,'hydration_ready','Version 1.11.1+930 · aaaaaaa',now()-interval '10 days');
  perform pg_temp.sync(n,case when n<15 then 'hydration_failed' else 'hydration_ready' end,'Version 1.11.1+931 · bbbbbbb',now()-interval '1 hour');
 end loop;
 r:=lumen_ops.hydration_error_comparison();
 assert r->>'version'='1.11.1+931' and (r->>'rate')::int=5000, coalesce(r::text,'no comparison');
end $$;
-- Administrators only.
do $$
begin
 assert not has_function_privilege('anon','public.lumen_admin_release_health()','execute');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000014510',true);
 begin perform public.lumen_admin_release_health(); raise exception 'a player read the health';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'release health #1459 #1460: ok'
