-- Disposable PostgreSQL only; synthetic accounts, rolled back. #1192: days of use of
-- the Android application (one per account and Paris day, from the existing health
-- observation), the invitation funnel of invited accounts only, and the aggregated
-- campaign read (admin only, no identifier).
begin;
do $$
declare
 owner_ constant uuid:='00000000-0000-4000-8000-000001192001'; -- analytics_cockpit (internal)
 a constant uuid:='00000000-0000-4000-8000-000001192002';
 b constant uuid:='00000000-0000-4000-8000-000001192003';
 c1 constant uuid:='00000000-0000-4000-8000-0000011920c1';
 c2 constant uuid:='00000000-0000-4000-8000-0000011920c2';
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 r jsonb; d jsonb;
 event_ constant text:='public.lumen_play_invitation_event(text)';
 campaign constant text:='public.lumen_admin_play_campaign(uuid,integer)';
begin
 delete from lumen_commands.native_days;delete from lumen_commands.play_invitation_audit;delete from lumen_commands.play_invitations;
 insert into auth.users(id,created_at) values(owner_,now()-interval '60 days'),(a,now()-interval '30 days'),(b,now()-interval '30 days');
 insert into lumen.internal_capabilities(user_id,capability) values(owner_,'analytics_cockpit');

 -- Access and privacy.
 assert not has_function_privilege('anon',event_,'EXECUTE') and has_function_privilege('authenticated',event_,'EXECUTE');
 assert not has_function_privilege('anon',campaign,'EXECUTE');
 assert not has_table_privilege('authenticated','lumen_commands.native_days','SELECT');
 assert exists(select 1 from lumen_privacy.policy() where rel='native_days' and action='delete'),'erased with the account';
 assert exists(select 1 from lumen_privacy.policy() where rel='play_invitations'),'earlier policy entries are kept';

 -- Days of use: a health report without a native version leaves nothing.
 insert into lumen_commands.outbox_health(user_id,client_id,session_id,session_started,sequence,platform,state,pending,failures)
  values(a,c1,c1,now(),1,'android-web','confirmed',0,0),(owner_,c2,c2,now(),1,'android-pwa','confirmed',0,0);
 assert not exists(select 1 from lumen_commands.native_days),'a Web session is not a day in the application';
 -- The application declares its version: one row for today, whatever the repetitions.
 update lumen_commands.outbox_health set native_version='1.0.9+11',native_observed_at=now() where user_id=a;
 update lumen_commands.outbox_health set native_version='1.0.9+11',native_observed_at=now()+interval '1 second' where user_id=a;
 assert (select count(*) from lumen_commands.native_days where user_id=a)=1;
 assert (select day=today and native_version='1.0.9+11' from lumen_commands.native_days where user_id=a);
 update lumen_commands.outbox_health set native_version='1.0.10+12',native_observed_at=now()+interval '2 seconds' where user_id=a;
 assert (select native_version from lumen_commands.native_days where user_id=a)='1.0.10+12','the latest version of the day';
 update lumen_commands.outbox_health set native_version='1.0.9+11',native_observed_at=now() where user_id=owner_;
 -- Older days; anything beyond 90 days is purged at the next observation.
 insert into lumen_commands.native_days(user_id,day,native_version) values(a,today-1,'1.0.9+11'),(a,today-2,'1.0.9+11'),(a,today-120,'1.0.8+9');
 update lumen_commands.outbox_health set native_observed_at=now()+interval '3 seconds' where user_id=a;
 assert not exists(select 1 from lumen_commands.native_days where user_id=a and day<today-90),'self-purging';

 -- Funnel: nothing for an account that is not invited.
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.lumen_play_invitation_event('shown');raise exception 'anonymous event';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert public.lumen_play_invitation_event('shown')=jsonb_build_object('recorded',false);
 assert not exists(select 1 from lumen_commands.play_invitations),'no trace for an account that is not invited';
 begin perform public.lumen_play_invitation_event('everything');raise exception 'unknown event';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_admin_play_campaign(b);raise exception 'a player read the campaign';exception when insufficient_privilege then null;end;

 perform set_config('request.jwt.claim.sub',owner_::text,true);
 perform public.lumen_admin_play_invitation(owner_,'enable',a);
 begin perform public.lumen_admin_play_campaign(owner_,365);raise exception 'unbounded period';exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.lumen_play_invitation_event('shown')=jsonb_build_object('recorded',true);
 perform public.lumen_play_invitation_event('shown');
 perform public.lumen_play_invitation_event('later');
 perform public.lumen_play_invitation_event('install');
 perform set_config('request.jwt.claim.sub',owner_::text,true);
 r:=public.lumen_admin_play_invitation(owner_,'list',a);
 assert r->>'shown_count'='2' and r->>'first_shown_at' is not null and r->>'install_clicked_at' is not null
  and r->>'later_at' is not null and r->>'open_clicked_at' is null and r->>'native_days_14'='3',r::text;

 -- Aggregated campaign: external and internal apart, coverage versus zero, no identifier.
 r:=public.lumen_admin_play_campaign(owner_,7);
 assert jsonb_array_length(r->'daily')=7 and r->>'external_accounts'='1' and r->>'external_three_days'='1',r::text;
 d:=r->'daily'->6;
 assert d->>'day'=today::text and d->>'external'='1' and d->>'internal'='1' and d->>'covered'='true',d::text;
 d:=r->'daily'->0;
 assert d->>'covered'='false' and d->>'external' is null,'before the first measured day is unknown, not zero: '||d::text;
 assert r->'invitation'=jsonb_build_object('invited',1,'shown',1,'install_clicked',1,'open_clicked',0,'later',1,'native_seen',0),(r->'invitation')::text;
 assert r::text !~ '00000000-0000-4000-8000','no account identifier';

 -- A new invitation starts from a clean funnel.
 perform public.lumen_admin_play_invitation(owner_,'disable',a);
 r:=public.lumen_admin_play_invitation(owner_,'enable',a);
 assert r->>'shown_count'='0' and r->>'first_shown_at' is null and r->>'install_clicked_at' is null,r::text;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.lumen_admin_play_invitation(owner_,'list',a);raise exception 'a player read the administration';exception when insufficient_privilege then null;end;

 -- Erasure follows the account.
 delete from auth.users where id=a;
 assert not exists(select 1 from lumen_commands.native_days where user_id=a)
  and not exists(select 1 from lumen_commands.play_invitations where user_id=a);
end $$;
rollback;
