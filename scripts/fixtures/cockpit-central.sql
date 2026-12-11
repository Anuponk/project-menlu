insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000001','admin@example.test'),
 ('00000000-0000-0000-0000-000000000002','analytics@example.test'),
 ('00000000-0000-0000-0000-000000000003','player@example.test'),
 ('00000000-0000-0000-0000-000000000004','soldezen@example.test');
insert into lumen.users(user_id,first_seen_at,last_seen_at) select id,now()-interval '30 days',now() from auth.users
 where id<>'00000000-0000-0000-0000-000000000004';
insert into lumen.profiles values ('00000000-0000-0000-0000-000000000003','Lune');
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000000001','analytics_cockpit',null),
 ('00000000-0000-0000-0000-000000000001','premium_grants_write',null),
 ('00000000-0000-0000-0000-000000000002','analytics_cockpit',null);
insert into lumen_commands.ranking_groups values ('q1','orion','real-adventure-01');
insert into lumen_commands.ranking_runs values
 ('00000000-0000-0000-0000-000000000003','old','q1',((now() at time zone 'Europe/Paris')::date-10)::timestamp at time zone 'Europe/Paris'),
 ('00000000-0000-0000-0000-000000000003','run','q1',((now() at time zone 'Europe/Paris')::date-1)::timestamp at time zone 'Europe/Paris'),
 ('00000000-0000-0000-0000-000000000003','run-reset-1','q1',((now() at time zone 'Europe/Paris')::date-1)::timestamp at time zone 'Europe/Paris'+interval '1 minute'),
 ('00000000-0000-0000-0000-000000000001','qa-run','q1',((now() at time zone 'Europe/Paris')::date-1)::timestamp at time zone 'Europe/Paris');
insert into lumen_commands.canonical_receipts values
 ('00000000-0000-0000-0000-000000000003','run-reset-1','{"facts":{"seconds":120,"hintUsed":true,"mistakeCommitted":false}}','{"firstCompletion":false,"savedPerformance":{"badges":{"speed":true}},"priorBadges":{"speed":false}}');
insert into lumen_commands.legacy_receipts values
 ('00000000-0000-0000-0000-000000000003','run-reset-1','{"facts":{"seconds":900}}','{}');
insert into lumen_commands.commerce_events
select '00000000-0000-0000-0000-000000000003',v.event,
  (((now() at time zone 'Europe/Paris')::date-v.days)::timestamp at time zone 'Europe/Paris')+make_interval(hours=>v.hours),'web'
from (values('shop_open',15,1),('checkout_start',1,1),('shop_open',1,2),('cta_click',1,3)) v(event,days,hours);
set role service_role;
select public.lumen_observe_critical_incidents_v2((extract(epoch from now())*1000)::bigint,true,15,3,2,20,'o2switch');
reset role;

do $$
begin
  assert (select count(*)=1 from lumen_cockpit.probe_history);
  assert not has_function_privilege('anon','public.lumen_admin_cockpit_overview(uuid,date,date)','EXECUTE');
  assert not has_table_privilege('authenticated','lumen_cockpit.probe_history','SELECT');
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_overview(auth.uid(),current_date-2,current_date-1);
    raise exception 'non-admin advanced';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$
begin
  begin
    perform public.lumen_admin_cockpit_premium(auth.uid(),'00000000-0000-0000-0000-000000000003','grant','Unauthorized write',gen_random_uuid());
    raise exception 'read-only analytics granted Premium';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  p uuid:='00000000-0000-0000-0000-000000000003';
  a uuid:=gen_random_uuid();
  today date:=(now() at time zone 'Europe/Paris')::date;
  o jsonb; e jsonb; d jsonb;
begin
  o:=public.lumen_admin_cockpit_overview(auth.uid(),today-1,today);
  assert o#>>'{activity,current}'='1';
  assert o#>>'{availability,expected}'='288';
  assert public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'attempts','date')->>'total'='1';
  assert public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'minutes','date')->>'total' is not null;
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'attempts','heat',p_difficulty=>'{"q1":"Facile"}');
  assert e#>>'{rows,0,key}'=(today-1)::text||'|Facile';
  assert public.lumen_admin_cockpit_health(auth.uid())->'incidents'='[]'::jsonb;
  assert public.lumen_admin_cockpit_shop_funnel(auth.uid(),today-1,today,true)->'current'='[1,1,0,0]'::jsonb;
  e:=public.lumen_admin_cockpit_explore(auth.uid(),today-1,today,'minutes','constellation');
  assert (e->>'total')::numeric=2 and e#>>'{rows,0,key}'='orion';
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>p);
  assert d#>>'{rows,0,activity,knownReplay}'='1' and d#>>'{rows,0,activity,replays}'='1';
  assert (public.lumen_admin_cockpit_gameplay(auth.uid(),today-1,today)#>>'{0,median_seconds}')::numeric=120;
  assert (public.lumen_admin_cockpit_premium(auth.uid(),p,'grant','Test grant',a)->>'changed')::boolean;
  assert not (public.lumen_admin_cockpit_premium(auth.uid(),p,'grant','Test grant',a)->>'changed')::boolean;
  assert public.lumen_admin_cockpit_premium(auth.uid(),p,'read')#>>'{history,0,reason}'='Test grant';
  begin
    perform public.lumen_admin_cockpit_premium(auth.uid(),'00000000-0000-0000-0000-000000000004','grant','Cross-application',gen_random_uuid());
    raise exception 'the Cockpit targeted an account outside Lumen';
  exception when invalid_parameter_value then null;
  end;
  assert public.lumen_admin_cockpit_store_capacity(auth.uid(),'database','project',80,100,null,'MB',null,null)#>>'{0,metric}'='database';
  assert (public.lumen_admin_cockpit_store_capacity(auth.uid(),'egress','organization',40,100,14,'GB',today-7,today+10)#>>'{1,projected}')::numeric=60;
end $$;
reset role;
insert into lumen_commands.purchases values(1,'00000000-0000-0000-0000-000000000003','paid','lumen-premium',now(),'stripe','s1',499,'EUR',null,null);
set role authenticated;
do $$
declare a jsonb;
begin
  a:=public.lumen_admin_cockpit_premium(auth.uid(),'00000000-0000-0000-0000-000000000003','revoke','Test revoke',gen_random_uuid());
  assert a->>'granted'='false' and a#>>'{premium,active}'='true';
  assert a#>>'{premium,source}'='premium_purchase';
end $$;
reset role;

do $$begin
  assert not exists(select 1 from lumen_privacy.policy()
    where ns='lumen_commands' and rel='premium_grant_events' and actor_col is not null);
  assert exists(select 1 from lumen_commands.premium_grant_events where actor_id is not null);
  delete from lumen.users where user_id='00000000-0000-0000-0000-000000000001';
  assert not exists(select 1 from lumen_commands.premium_grant_events where actor_id is not null);
end $$;
