-- #1574 real writer fixture, in the canonical ledger database.
begin;
do $$
declare
 player uuid:=gen_random_uuid(); historic uuid:=gen_random_uuid();
 computer uuid:=gen_random_uuid(); mobile uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid();
 started timestamptz:=now()-interval '1 minute';
begin
 assert current_database()='lumen_test';
 insert into auth.users(id) values(player),(historic);
 perform set_config('request.jwt.claim.sub',player::text,true);
 perform public.lumen_record_outbox_health_device(player,computer,sid,started,1,'desktop','confirmed',0,0,null,'unknown','computer');
 perform public.lumen_record_outbox_health_device(player,mobile,sid,started,1,'android-web','confirmed',0,0,null,'unknown','mobile');
 assert (select computer_seen_at is not null from lumen_commands.outbox_health where user_id=player and client_id=computer);
 assert (select mobile_seen_at is not null from lumen_commands.outbox_health where user_id=player and client_id=mobile);
 perform public.lumen_record_outbox_health_device(player,computer,sid,started,2,'desktop','confirmed',0,0,null,'unknown','off');
 assert (select computer_seen_at is null and device_observed_at is null from lumen_commands.outbox_health where user_id=player and client_id=computer);
 perform public.lumen_record_outbox_health_device(player,computer,sid,started,1,'desktop','confirmed',0,0,null,'unknown','computer');
 perform public.lumen_record_outbox_health_device(player,computer,sid,started,2,'desktop','confirmed',0,0,null,'unknown','computer');
 assert (select computer_seen_at is null from lumen_commands.outbox_health where user_id=player and client_id=computer),'old or duplicate report cannot restore opposition';
 perform set_config('request.jwt.claim.sub',historic::text,true);
 perform public.lumen_record_outbox_health(historic,computer,sid,started,1,'desktop','confirmed',0,0,null,'unknown');
 assert (select device_observed_at is null from lumen_commands.outbox_health where user_id=historic),'historic platform not proof';
 begin
  perform public.lumen_record_outbox_health_device(player,computer,sid,started,4,'desktop','confirmed',0,0,null,'unknown','computer');
  raise exception 'wrong account accepted';
 exception when insufficient_privilege then null; end;
 assert not has_function_privilege('anon','public.lumen_record_outbox_health_device(uuid,uuid,uuid,timestamptz,integer,text,text,integer,integer,timestamptz,text,text,integer,integer,text,jsonb,text)','execute');
end $$;
rollback;
