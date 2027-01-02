begin;
do $$
declare
 player uuid:=gen_random_uuid(); unknown_player uuid:=gen_random_uuid(); admin uuid:=gen_random_uuid(); guest uuid:=gen_random_uuid(); account uuid:=gen_random_uuid();
 today date:=(now() at time zone 'Europe/Paris')::date;
 touch jsonb:=jsonb_build_object('source','unknown','method','none','platform','desktop','entry','logic_page','destination','web','opened_platform','desktop','at',now()-interval '10 minutes');
 r jsonb;
begin
 assert current_database()='lumen_test';
 assert (select strpos(prosrc,'lumen_commands.test_journey(u.id)')>0 and strpos(prosrc,'internal_capabilities i')=0 from pg_proc where oid='public.lumen_admin_acquisition_1507(date,date,text,text,text,text,boolean)'::regprocedure),'#1582 is kept';
 insert into auth.users(id,created_at,is_anonymous) values(player,now(),false),(unknown_player,now(),false),(admin,now()-interval '10 days',false),(guest,now()-interval '1 hour',true),(account,now(),false);
 insert into lumen.internal_capabilities(user_id,capability) values(admin,'analytics_cockpit');
 perform set_config('request.jwt.claim.sub',player::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',player,'role','authenticated','is_anonymous',false)::text,true);
 begin
  perform public.lumen_acquisition_first_touch(touch||'{"logic_demo_started":"true","logic_cta_clicked":true}',now());
  raise exception 'malformed measurement accepted';
 exception when invalid_parameter_value then null; end;
 assert public.lumen_acquisition_first_touch(touch||'{"logic_demo_started":true,"logic_cta_clicked":true}',now());
 assert public.lumen_acquisition_first_touch(touch||'{"logic_demo_started":false,"logic_cta_clicked":false}',now());
 assert (select logic_demo_started and logic_cta_clicked from lumen_commands.acquisition_sources where identity=player),'first touch kept';
 perform set_config('request.jwt.claim.sub',unknown_player::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',unknown_player,'role','authenticated','is_anonymous',false)::text,true);
 assert public.lumen_acquisition_first_touch(touch,now()),'old client works';
 assert (select logic_demo_started is null from lumen_commands.acquisition_sources where identity=unknown_player),'missing not zero';
 insert into lumen_commands.ranking_runs(user_id,operation_id,quest_id,grid_revision,started_at,issued_at,eligible)
 values(player,'logic-1526-reset-0','base-q001',0,now(),now(),true);
 perform set_config('request.jwt.claim.sub',admin::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',admin,'role','authenticated','is_anonymous',false)::text,true);
 r:=public.lumen_admin_acquisition_1507(today-1,today)#>'{logicPage}';
 assert (r->>'arrivals')::integer=2 and (r->>'observed')::integer=1 and (r->>'demoStarted')::integer=1
  and (r->>'ctaClicked')::integer=1 and (r->>'gameStarted')::integer=1,'distinct measures';
 perform set_config('request.jwt.claim.sub',guest::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',guest,'role','authenticated','is_anonymous',true)::text,true);
 assert public.lumen_acquisition_first_touch(touch||'{"logic_demo_started":true,"logic_cta_clicked":false}',now());
 insert into lumen_commands.guest_merges(guest,account,merged_at,scores,kept) values(guest,account,now(),0,0);
 assert (select logic_demo_started and not logic_cta_clicked from lumen_commands.acquisition_sources where identity=account),'evidence follows conversion';
 assert not exists(select 1 from lumen_commands.acquisition_sources where identity=guest);
 assert not has_function_privilege('anon','public.lumen_acquisition_first_touch(jsonb,timestamptz)','execute');
end $$;
rollback;
