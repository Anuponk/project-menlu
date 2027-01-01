-- The cockpit's separate minimal source-contract database. The real writer is
-- tested independently by cockpit-devices-1574.sql in lumen_test.
begin;
do $$
declare
 player uuid:='00000000-0000-0000-0000-000000149401';
 historic uuid:='00000000-0000-0000-0000-000000149402';
 admin uuid:='00000000-0000-0000-0000-000000000001';
 computer uuid:=gen_random_uuid(); mobile uuid:=gen_random_uuid();
 today date:=(now() at time zone 'Europe/Paris')::date;
 r jsonb;
begin
 assert current_database()='cockpit_1209_test';
 insert into lumen_commands.outbox_health(user_id,client_id,observed_device,device_observed_at,computer_seen_at)
 values(player,computer,'computer',now()-interval '1 hour',now()-interval '1 hour');
 insert into lumen_commands.outbox_health(user_id,client_id,observed_device,device_observed_at,mobile_seen_at)
 values(player,mobile,'mobile',now(),now());
 insert into lumen_commands.outbox_health(user_id,client_id) values(historic,computer);
 insert into lumen_commands.acquisition_sources(identity,platform,arrived_at) values(historic,'desktop',now()-interval '10 days');
 r:=lumen_cockpit.device_summary(player);
 assert (r->>'computer')::boolean and (r->>'mobile')::boolean and r->>'last'='mobile','multi-device proof';
 assert lumen_cockpit.device_summary(historic)->>'at' is null and lumen_cockpit.device_summary(historic)#>>'{firstArrival,platform}'='desktop','historic first arrival is separate and not proof';
 perform set_config('request.jwt.claim.sub',historic::text,true);
 begin
  perform public.lumen_admin_cockpit_players(historic,today-10,today,p_plan=>'computer');
  raise exception 'non-admin read accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',admin::text,true);
 r:=public.lumen_admin_cockpit_players(admin,today-10,today,p_plan=>'computer');
 assert exists(select 1 from jsonb_array_elements(r->'rows') p where p->>'user_id'=player::text and p#>>'{device,last}'='mobile'),'computer filter includes multi-device';
 assert not exists(select 1 from jsonb_array_elements(r->'rows') p where p->>'user_id'=historic::text),'computer filter excludes historic';
 update lumen_commands.outbox_health set computer_seen_at=now()-interval '31 days' where user_id=player;
 assert not (lumen_cockpit.device_summary(player)->>'computer')::boolean and lumen_cockpit.device_summary(player)->>'computerAt' is not null,'old observation distinguished';
 assert not has_function_privilege('authenticated','lumen_cockpit.device_summary(uuid)','execute');
end $$;
rollback;
