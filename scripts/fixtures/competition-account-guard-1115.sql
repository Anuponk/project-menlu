-- #1115 lot 5 : interrupteurs V2 éteints, un compte connecté ordinaire lit les
-- classements ; un compte anonyme et une session sans compte restent refusés.
begin;
update lumen_commands.feature_flags set enabled=false where name in ('ux_v2_public','ux_preview');
do $$
declare u uuid:='00000000-0000-4000-8000-000000111501';
begin
 insert into auth.users(id) values(u) on conflict do nothing;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',u,'is_anonymous',false)::text,true);
 -- The scope is checked after the access guard: an invalid one proves admission.
 begin
  perform lumen_commands.competition_ranking('adventure','x',0,null,'nope',0,13);
  raise exception 'invalid scope accepted';
 exception when invalid_parameter_value then null;
 end;
 perform set_config('request.jwt.claims',json_build_object('sub',u,'is_anonymous',true)::text,true);
 begin
  perform lumen_commands.competition_ranking('adventure','x',0,null,'general',0,13);
  raise exception 'anonymous Auth session admitted';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
 begin
  perform lumen_commands.competition_ranking('adventure','x',0,null,'general',0,13);
  raise exception 'no account admitted';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
