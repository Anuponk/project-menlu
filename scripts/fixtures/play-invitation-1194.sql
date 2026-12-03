-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1194: the Android
-- invitation is off for everyone, enabled and revoked for one account by an
-- administrator, suspended globally, ended by an observed native session, audited and
-- erased with the account.
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001194001'; -- analytics_cockpit
 a constant uuid:='00000000-0000-4000-8000-000001194002';
 b constant uuid:='00000000-0000-4000-8000-000001194003';
 r jsonb;
 admin_ constant text:='public.lumen_admin_play_invitation(uuid,text,uuid)';
 mine constant text:='public.lumen_play_invitation(boolean)';
begin
 delete from lumen_commands.play_invitation_audit;delete from lumen_commands.play_invitations;
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),(b,now()-interval '30 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit');

 -- Access and privacy.
 assert not has_function_privilege('anon',admin_,'EXECUTE') and has_function_privilege('authenticated',admin_,'EXECUTE');
 assert not has_function_privilege('anon',mine,'EXECUTE') and has_function_privilege('authenticated',mine,'EXECUTE');
 assert not has_table_privilege('authenticated','lumen_commands.play_invitations','SELECT');
 assert not has_table_privilege('authenticated','lumen_commands.play_invitation_audit','SELECT');
 assert (select count(*) from lumen_privacy.policy() where rel in ('play_invitations','play_invitation_audit') and action='delete')=2,'erased with the account';
 assert exists(select 1 from lumen_privacy.policy() where rel='screen_views'),'earlier policy entries are kept';
 assert (select enabled from lumen_commands.feature_flags where name='play_invitation'),'the campaign switch ships on';
 assert not exists(select 1 from lumen_commands.play_invitations),'no account is enabled by the migration';

 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_play_invitation();raise exception 'anonymous read';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_play_invitation(a,'enable',a);raise exception 'a player invited themselves';exception when insufficient_privilege then null;end;
 begin perform public.lumen_admin_play_invitation(owner_,'list',a);raise exception 'another administrator identity';exception when insufficient_privilege then null;end;

 -- Off by default; asking leaves no trace, even from a native session.
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false);
 assert public.lumen_play_invitation(true)=jsonb_build_object('invite',false);
 assert not exists(select 1 from lumen_commands.play_invitations),'an account that is not invited leaves no row';

 -- Administrator: validation.
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_play_invitation(owner_,'everyone',a);raise exception 'unknown action';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_play_invitation(owner_,'enable',null);raise exception 'no target';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_play_invitation(owner_,'enable','00000000-0000-4000-8000-000001194099');raise exception 'unknown target';exception when invalid_parameter_value then null;end;
 r:=public.lumen_admin_play_invitation(owner_,'list',a);
 assert r->>'active'='false' and r->>'campaign_active'='true' and r->>'changed'='false' and jsonb_array_length(r->'history')=0,r::text;

 -- Enable A: A is invited, B is not. A repeated action changes nothing.
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'active'='true' and r->>'changed'='true' and jsonb_array_length(r->'history')=1,r::text;
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'changed'='false' and jsonb_array_length(r->'history')=1,'no second audit line for a repeated action';
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',true);
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false),'enabling A never invites B';

 -- Global suspension: nobody is invited; the per-account state is kept.
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'suspend');
 assert r->>'campaign_active'='false' and r->>'changed'='true',r::text;
 assert (public.lumen_admin_play_invitation(owner_,'suspend',a))->>'changed'='false';
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false),'suspended campaign';
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'resume',a);
 assert r->>'campaign_active'='true' and r->>'active'='true',r::text;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',true);

 -- A native session of the invited account ends the invitations, on the Web too.
 assert public.lumen_play_invitation(true)=jsonb_build_object('invite',false);
 assert (select native_seen_at is not null from lumen_commands.play_invitations where user_id=a);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false),'no invitation after a native session';
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'list',a);
 assert r->>'active'='true' and r->>'native_seen_at' is not null,r::text;

 -- Revocation, then a new invitation starts from a clean observation.
 r:=public.lumen_admin_play_invitation(owner_,'disable',a);
 assert r->>'active'='false' and r->>'changed'='true' and r->>'native_seen_at' is not null and jsonb_array_length(r->'history')=2,r::text;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false);
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'active'='true' and r->>'native_seen_at' is null and jsonb_array_length(r->'history')=3,r::text;
 assert (r->'history'->0->>'action')='enable' and (r->'history'->1->>'action')='disable','newest first';
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',true);

 -- An expired capability no longer administers.
 update lumen.internal_capabilities set expires_at=clock_timestamp()-interval '1 minute' where user_id=owner_;
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 begin perform public.lumen_admin_play_invitation(owner_,'disable',a);raise exception 'expired capability';exception when insufficient_privilege then null;end;

 -- Erasure follows the account.
 delete from auth.users where id=a;
 assert not exists(select 1 from lumen_commands.play_invitations where user_id=a)
  and not exists(select 1 from lumen_commands.play_invitation_audit where user_id=a);
end $$;
rollback;
