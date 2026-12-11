-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1036: notifications and
-- retention in the cockpit. One aggregate read, admin only: accounts with the reminder
-- on, devices, what was sent, skipped or failed over the days kept, participation on
-- the day of a reminder, and J+1 / J+7 / J+30 returns by activation date next to a
-- reference group. Denominators only hold finished days; internal accounts are out by
-- default; no identifier is returned.
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001036001'; -- analytics_cockpit, reminder on
 a constant uuid:='00000000-0000-4000-8000-000001036002';      -- on since T-10, back at J+1 and J+7
 b constant uuid:='00000000-0000-4000-8000-000001036003';      -- on since T-10, never back
 c constant uuid:='00000000-0000-4000-8000-000001036004';      -- on since T-1: J+1 not over
 d constant uuid:='00000000-0000-4000-8000-000001036005';      -- turned it off
 e constant uuid:='00000000-0000-4000-8000-000001036006';      -- no reminder, played T-10 and T-9
 f constant uuid:='00000000-0000-4000-8000-000001036007';      -- no reminder, played T-10 only
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 noon constant interval:='12 hours'; r jsonb; s jsonb; q text; rev integer;
 fn constant text:='public.lumen_admin_push_retention(boolean)';
 at_ timestamptz;
begin
 delete from lumen_commands.push_daily_dispatches;delete from lumen_commands.push_devices;delete from lumen_commands.push_preferences;
 insert into auth.users(id,created_at) select u,now()-interval '90 days' from unnest(array[owner_,a,b,c,d,e,f]) u;
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit');

 -- Access.
 assert not has_function_privilege('anon',fn,'EXECUTE') and has_function_privilege('authenticated',fn,'EXECUTE');
 assert (select provolatile from pg_proc where oid=fn::regprocedure)='s','the read writes nothing';
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_push_retention();raise exception 'a player read the retention';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_push_retention(null);raise exception 'null scope';exception when invalid_parameter_value then null;end;

 -- Nothing yet: zeros for counts, empty denominators, no cohort.
 r:=public.lumen_admin_push_retention();
 assert (r#>>'{accounts,enabled}')::int=0 and (r#>>'{dispatch,sent}')::int=0 and r#>>'{dispatch,from}' is null;
 assert jsonb_array_length(r->'cohorts')=0 and (r#>>'{retention,0,eligible}')::int=0;

 at_:=((today-10)::timestamp+noon) at time zone 'Europe/Paris';
 insert into lumen_commands.push_preferences(user_id,revision,daily_consented_at) values
  (owner_,1,at_),(a,1,at_),(b,3,at_),(c,1,((today-1)::timestamp+noon) at time zone 'Europe/Paris'),(d,2,null);
 insert into lumen_commands.legacy_receipts(user_id,operation_id,request,outcome,recorded_at)
  select x.u,'op-1036-'||x.n,'{}','{}',((today-x.n)::timestamp+noon) at time zone 'Europe/Paris'
  from (values(owner_,9),(a,10),(a,9),(a,3),(e,10),(e,9),(f,10)) x(u,n);
 -- A device removed since leaves no trace: only today's devices can be counted.
 insert into lumen_commands.push_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at) values
  (a,'00000000-0000-4000-8000-0000010360a1','https://push.example/a1','k','s','Europe/Paris','fr',now()),
  (b,'00000000-0000-4000-8000-0000010360b1','https://push.example/b1','k','s','Europe/Paris','fr',now()),
  (b,'00000000-0000-4000-8000-0000010360b2','https://push.example/b2','k','s','Europe/Paris','fr',now()),
  (owner_,'00000000-0000-4000-8000-0000010360c1','https://push.example/o1','k','s','Europe/Paris','fr',now());
 insert into lumen_commands.push_daily_dispatches(challenge_day,device_id,user_id,endpoint_fingerprint,subscription_fingerprint,device_updated_at,consent_revision,reserved_until,expires_at,state) values
  (today-1,'00000000-0000-4000-8000-0000010360a1',a,'fa1','sa1',now(),1,now(),now(),'sent'),
  (today-1,'00000000-0000-4000-8000-0000010360b1',b,'fb1','sb1',now(),3,now(),now(),'sent'),
  (today-1,'00000000-0000-4000-8000-0000010360b2',b,'fb2','sb2',now(),3,now(),now(),'rejected'),
  (today-2,'00000000-0000-4000-8000-0000010360a1',a,'fa1','sa1',now(),1,now(),now(),'skipped'),
  (today-2,'00000000-0000-4000-8000-0000010360b1',b,'fb1','sb1',now(),3,now(),now(),'ambiguous'),
  (today,'00000000-0000-4000-8000-0000010360a1',a,'fa1','sa1',now(),1,now(),now(),'sent'),
  (today,'00000000-0000-4000-8000-0000010360b1',b,'fb1','sb1',now(),3,now()+interval '1 hour',now()+interval '1 hour','reserved'),
  (today-1,'00000000-0000-4000-8000-0000010360c1',owner_,'fo1','so1',now(),1,now(),now(),'sent');
 -- A started yesterday's challenge: the day of a reminder.
 select quest_id,grid_revision into q,rev from lumen_commands.daily_puzzles where day=today-1;
 if q is not null then
  insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,started_at)
   values(a,today-1,'run-1036-a',q,rev,((today-1)::timestamp+interval '19 hours') at time zone 'Europe/Paris');
 end if;

 -- Default scope: the internal account is out.
 r:=public.lumen_admin_push_retention();
 assert r->'accounts'=jsonb_build_object('enabled',3,'disabled',1,'devices',3,'withDevice',2),r->'accounts';
 s:=r->'dispatch';
 assert (s->>'sent')::int=3 and (s->>'skipped')::int=1 and (s->>'failed')::int=1 and (s->>'ambiguous')::int=1 and (s->>'pending')::int=1,s;
 assert (s->>'from')::date=today-2 and (s->>'to')::date=today and (s->>'keptDays')::int=7;
 -- Reminded: an account and a finished day, whatever the number of devices. Today is not over.
 assert (s->>'reminded')::int=2,s;
 assert (s->>'participated')::int=case when q is null then 0 else 1 end,s;
 -- J+1: a and b are due (c turned it on yesterday), a came back. Reference: e and f, e came back.
 assert r#>'{retention,0}'=jsonb_build_object('n',1,'eligible',2,'returned',1,'referenceEligible',2,'referenceReturned',1),r->'retention';
 assert r#>'{retention,1}'=jsonb_build_object('n',7,'eligible',2,'returned',1,'referenceEligible',2,'referenceReturned',0),r->'retention';
 -- J+30: nobody is due yet, which is not a zero rate.
 assert r#>'{retention,2}'=jsonb_build_object('n',30,'eligible',0,'returned',0,'referenceEligible',0,'referenceReturned',0),r->'retention';
 assert (select sum((w->>'accounts')::int) from jsonb_array_elements(r->'cohorts') w)=3;
 assert (select sum((w#>>'{steps,0,eligible}')::int) from jsonb_array_elements(r->'cohorts') w)=2;
 assert (select bool_and((w->>'week')::date=date_trunc('week',(w->>'week')::timestamp)::date) from jsonb_array_elements(r->'cohorts') w),'cohorts start on a Monday';
 -- No identifier leaves the read.
 assert r::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-' and r::text not like '%push.example%' and r::text not like '%fa1%';

 -- On request, internal accounts are counted too.
 r:=public.lumen_admin_push_retention(true);
 assert (r#>>'{accounts,enabled}')::int=4 and (r#>>'{accounts,devices}')::int=4 and (r#>>'{dispatch,sent}')::int=4 and (r#>>'{dispatch,reminded}')::int=3;
 assert (r#>>'{retention,0,eligible}')::int=3 and (r#>>'{retention,0,returned}')::int=2 and r->>'includeInternal'='true';
end $$;
rollback;
