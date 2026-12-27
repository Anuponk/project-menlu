-- #1516: a silent device no longer holds a cloud save alert open; it stays listed apart,
-- a new case warns again, a returning device counts again. Rolled back.
begin;
insert into auth.users(id,created_at,email_confirmed_at,raw_app_meta_data)
select md5('silent'||i)::uuid,now(),now(),'{"provider":"google"}'::jsonb from generate_series(1,6) i;
insert into auth.users(id,created_at,email_confirmed_at,raw_app_meta_data)
values ('00000000-0000-0000-0000-000000000001',now(),now(),'{"provider":"google"}') on conflict do nothing;
delete from lumen_commands.outbox_health;
delete from public.lumen_sync_health;
delete from lumen_commands.activity_mail;
update lumen_ops.critical_incidents set sample=0,streak=0,affected=0,opened_at=null,resolved_at=null,acknowledged_at=null;
create function pg_temp.look(n integer) returns void language plpgsql as $$ begin
 if not public.lumen_observe_critical_incidents(n,true) then raise exception 'observation busy';end if;end $$;
do $$
declare i lumen_ops.critical_incidents;q record;ep integer;s jsonb;before_rows text;
begin
 assert (select outbox_active_hours from lumen_ops.monitor_settings where id)=72;
 -- A recent blocked save opens the incident.
 insert into lumen_commands.outbox_health(user_id,oldest_pending_at,updated_at,state,failures,pending)
 values(md5('silent1')::uuid,now()-interval '1 day',now()-interval '1 day','review',0,1);
 perform pg_temp.look(1);
 select * into i from lumen_ops.critical_incidents where signature='outbox';
 assert i.affected=1 and i.opened_at is not null and i.resolved_at is null;
 ep:=i.episode;
 assert not exists(select 1 from lumen_ops.silent_accounts()),'an active account is not silent';
 -- The device goes quiet: closed after two samples, still listed, and the notice says so.
 update lumen_commands.outbox_health set updated_at=now()-interval '33 days',oldest_pending_at=now()-interval '35 days';
 select md5(string_agg(o::text,',')) into before_rows from lumen_commands.outbox_health o;
 perform pg_temp.look(2);perform pg_temp.look(3);
 select * into i from lumen_ops.critical_incidents where signature='outbox';
 assert i.affected=0 and i.resolved_at is not null,'a silent device still holds the alert';
 select * into q from lumen_ops.silent_accounts() where signature='outbox';
 assert q.affected=1 and q.severity='P1' and q.latest_at=now()-interval '33 days',q::text;
 assert (select payload->>'silent' from lumen_commands.activity_mail where kind='incident_resolved' and source_id='outbox:'||ep)='1','the closing notice hides the silence';
 assert before_rows=(select md5(string_agg(o::text,',')) from lumen_commands.outbox_health o),'player rows changed';
 -- Another player: a new episode and a new notice, the first one still apart.
 insert into lumen_commands.outbox_health(user_id,oldest_pending_at,updated_at,state,failures,pending)
 values(md5('silent2')::uuid,now()-interval '1 hour',now()-interval '20 minutes','critical',3,2);
 perform pg_temp.look(4);
 select * into i from lumen_ops.critical_incidents where signature='outbox';
 assert i.episode=ep+1 and i.affected=1 and i.resolved_at is null;
 assert (select count(*) from lumen_commands.activity_mail where kind='incident_open' and source_id='outbox:'||ep+1)=1,'the new case is not notified';
 assert (select affected from lumen_ops.silent_accounts() where signature='outbox')=1;
 -- The first device comes back with the same blocked operation: active again.
 update lumen_commands.outbox_health set updated_at=now()-interval '5 minutes' where user_id=md5('silent1')::uuid;
 perform pg_temp.look(5);
 assert (select affected from lumen_ops.critical_incidents where signature='outbox')=2;
 assert not exists(select 1 from lumen_ops.silent_accounts() where signature='outbox');
 -- Both confirmed: a true recovery carries no silent count.
 update lumen_commands.outbox_health set state='confirmed',pending=0;
 perform pg_temp.look(6);perform pg_temp.look(7);
 assert not (select payload ? 'silent' from lumen_commands.activity_mail where kind='incident_resolved' and source_id='outbox:'||ep+1);

 -- The same for a restoration: never back after 24 h, still listed; a success clears it.
 insert into public.lumen_sync_health(user_id,recorded_at,event,reason) values
  (md5('silent3')::uuid,now()-interval '3 days','hydration_failed','unknown'),
  (md5('silent3')::uuid,now()-interval '2 days','hydration_failed','unknown'),
  (md5('silent4')::uuid,now()-interval '2 days','hydration_failed','network'),
  (md5('silent5')::uuid,now()-interval '2 hours','hydration_failed','unknown');
 perform pg_temp.look(8);
 assert (select affected from lumen_ops.critical_incidents where signature='hydration')=1,'only the recent failure is active';
 select * into q from lumen_ops.silent_accounts() where signature='hydration';
 assert q.affected=1 and q.latest_at=now()-interval '2 days',q::text;
 s:=lumen_ops.health_snapshot(now()-interval '7 days',now());
 assert s->'silent'->0->>'signature'='hydration' and s#>>'{silent,0,affected}'='1' and s::text not like '%'||md5('silent3')||'%',(s->'silent')::text;
 insert into public.lumen_sync_health(user_id,recorded_at,event) values(md5('silent3')::uuid,now(),'hydration_ready');
 assert not exists(select 1 from lumen_ops.silent_accounts());
 assert lumen_ops.health_snapshot(now()-interval '7 days',now())->'silent'='[]'::jsonb;

 -- Threshold: admin only, bounded, the other settings untouched.
 perform set_config('request.jwt.claim.sub',md5('silent1')::uuid::text,true);
 begin perform public.lumen_admin_set_monitor_settings(p_outbox_active_hours=>24);raise exception 'non-admin changed the window';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 s:=public.lumen_admin_set_monitor_settings(p_outbox_active_hours=>24);
 assert (s->>'outbox_active_hours')::integer=24 and (s->>'hydration_active_hours')::integer=24;
 begin perform public.lumen_admin_set_monitor_settings(p_outbox_active_hours=>0);raise exception 'unbounded window';
 exception when check_violation then null;end;
 assert not has_function_privilege('anon','public.lumen_admin_set_monitor_settings(integer,integer,numeric,integer,integer)','execute')
  and not has_function_privilege('authenticated','lumen_ops.silent_accounts()','execute')
  and not has_function_privilege('service_role','lumen_ops.silent_accounts()','execute')
  and not has_function_privilege('authenticated','public.lumen_observe_critical_incidents(bigint,boolean,integer,integer,integer,integer)','execute');
 raise notice '#1516 silent device incidents verified';
end $$;
rollback;
