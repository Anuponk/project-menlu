-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1194: each of the three
-- answers pauses the invitation for three days for the account, the pause expires, a
-- native session ends the invitations, and an administrator's new activation starts
-- again from a clean state. Other accounts are never affected.
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001194101'; -- analytics_cockpit
 a constant uuid:='00000000-0000-4000-8000-000001194102';
 b constant uuid:='00000000-0000-4000-8000-000001194103';
 c constant uuid:='00000000-0000-4000-8000-000001194104'; -- never invited
 r jsonb; since_ text; action_ text;
begin
 delete from lumen_commands.native_days;delete from lumen_commands.play_invitation_audit;delete from lumen_commands.play_invitations;
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),
  (b,now()-interval '30 days'),(c,now()-interval '30 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit');
 assert not has_function_privilege('authenticated','lumen_commands.play_invitation_pause()','EXECUTE');
 assert not has_function_privilege('anon','public.lumen_play_invitation(boolean)','EXECUTE')
  and has_function_privilege('authenticated','public.lumen_play_invitation(boolean)','EXECUTE');
 assert not has_function_privilege('anon','public.lumen_play_invitation_event(text)','EXECUTE');
 assert not has_function_privilege('anon','public.lumen_admin_play_invitation(uuid,text,uuid)','EXECUTE');

 perform set_config('request.jwt.claim.sub',owner_::text,true);
 perform public.lumen_admin_play_invitation(owner_,'enable',a);
 perform public.lumen_admin_play_invitation(owner_,'enable',b);

 -- An account that is not invited: same answer as before, no trace, no `since`.
 perform set_config('request.jwt.claim.sub',c::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false);
 assert public.lumen_play_invitation_event('later')=jsonb_build_object('recorded',false);
 assert not exists(select 1 from lumen_commands.play_invitations where user_id=c);

 -- Each of the three answers pauses A; showing the screen does not.
 foreach action_ in array array['install','open_app','later'] loop
  update lumen_commands.play_invitations set paused_at=null where user_id=a;
  perform set_config('request.jwt.claim.sub',a::text,true);
  r:=public.lumen_play_invitation();
  assert r->>'invite'='true' and r->>'since' is not null,action_||' before: '||r::text;
  perform public.lumen_play_invitation_event('shown');
  assert public.lumen_play_invitation()->>'invite'='true','seeing the screen is not an answer';
  perform public.lumen_play_invitation_event(action_);
  assert public.lumen_play_invitation()->>'invite'='false',action_||' pauses';
  -- A reconnection, another device: the answer belongs to the account.
  assert public.lumen_play_invitation()->>'invite'='false',action_||' still paused';
  -- Just before the end of the three days, then at the end.
  update lumen_commands.play_invitations set paused_at=clock_timestamp()-interval '3 days'+interval '5 seconds' where user_id=a;
  assert public.lumen_play_invitation()->>'invite'='false',action_||' paused until the third day';
  update lumen_commands.play_invitations set paused_at=clock_timestamp()-interval '3 days' where user_id=a;
  assert public.lumen_play_invitation()->>'invite'='true',action_||' invited again after three days';
  -- B was never paused by A's answers.
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert public.lumen_play_invitation()->>'invite'='true','another account is not paused';
 end loop;
 assert (select active from lumen_commands.play_invitations where user_id=b),'targeting untouched';

 -- The administrator reads the pause, and a new activation clears it.
 perform set_config('request.jwt.claim.sub',a::text,true);
 since_:=public.lumen_play_invitation()->>'since';
 perform public.lumen_play_invitation_event('open_app');
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'list',a);
 assert (r->>'paused_until')::timestamptz between clock_timestamp()+interval '2 days 23 hours' and clock_timestamp()+interval '3 days',r::text;
 assert public.lumen_admin_play_invitation(owner_,'list',b)->>'paused_until' is null;
 perform public.lumen_admin_play_invitation(owner_,'disable',a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()=jsonb_build_object('invite',false),'a removed invitation says nothing more';
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'paused_until' is null and r->>'open_clicked_at' is null,r::text;
 perform set_config('request.jwt.claim.sub',a::text,true);
 r:=public.lumen_play_invitation();
 assert r->>'invite'='true' and r->>'since' is distinct from since_,'a new activation is a new invitation: '||r::text;

 -- A native session ends the invitations, pause or not, until a new activation.
 assert public.lumen_play_invitation(true)=jsonb_build_object('invite',false);
 assert public.lumen_play_invitation()->>'invite'='false','native session observed';
 update lumen_commands.play_invitations set paused_at=clock_timestamp()-interval '10 days' where user_id=a;
 assert public.lumen_play_invitation()->>'invite'='false','an expired pause does not invite a migrated account';
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 perform public.lumen_admin_play_invitation(owner_,'disable',a);
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'native_seen_at' is null and r->>'paused_until' is null,r::text;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()->>'invite'='true','explicit new activation';

 -- The global switch still wins.
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 perform public.lumen_admin_play_invitation(owner_,'suspend',a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()->>'invite'='false';
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 perform public.lumen_admin_play_invitation(owner_,'resume',a);

 -- Answers recorded before this migration pause from their own date (backfill rule).
 update lumen_commands.play_invitations set paused_at=null,later_at=clock_timestamp()-interval '1 day',
  install_clicked_at=clock_timestamp()-interval '5 days' where user_id=a;
 update lumen_commands.play_invitations set paused_at=greatest(install_clicked_at,open_clicked_at,later_at)
  where paused_at is null and coalesce(install_clicked_at,open_clicked_at,later_at) is not null;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation()->>'invite'='false','the latest earlier answer counts';
 assert (select paused_at is null from lumen_commands.play_invitations where user_id=b);
end $$;
rollback;
