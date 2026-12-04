-- #1194 (owner's recette of 4 December 2026): the three answers of the invitation —
-- install, open the application, continue on the Web — pause it for three days, for the
-- account and not only for the device that answered. A tap is still not a proof of
-- migration: only a native session ends the invitations, and only an administrator's
-- new activation starts them again, from a clean state (pause included).
--
-- * Additive: one nullable column, three functions replaced with the same signatures.
-- * `since` (the activation instant) lets a device forget a pause it kept from an
--   earlier activation. It is the account's own invitation state, returned to that
--   account only, and only with an invitation: every other answer is unchanged.
-- * No individual targeting is touched: `active` is never written here.
-- * Re-applying this migration is safe.
begin;

alter table lumen_commands.play_invitations add column if not exists paused_at timestamptz;
comment on column lumen_commands.play_invitations.paused_at is
 '#1194 latest answer to the invitation (install, open_app or later). Pauses the invitation for three days; cleared by a new activation.';
-- Answers given before this migration pause too, from their own date.
update lumen_commands.play_invitations set
  paused_at=greatest(install_clicked_at,open_clicked_at,later_at)
 where paused_at is null and coalesce(install_clicked_at,open_clicked_at,later_at) is not null;

create or replace function lumen_commands.play_invitation_pause()
returns interval language sql immutable set search_path='' as $$ select interval '3 days' $$;
revoke all on function lumen_commands.play_invitation_pause() from public,anon,authenticated;

-- The player's own answer. Unchanged for a native session and for an account that is
-- not invited; an invited account is no longer invited during the pause.
create or replace function public.lumen_play_invitation(p_native boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); row_ lumen_commands.play_invitations;
begin
 if me is null then raise exception using errcode='42501',message='authentication_required';end if;
 select * into row_ from lumen_commands.play_invitations i where i.user_id=me;
 if not found or not row_.active then return jsonb_build_object('invite',false);end if;
 if coalesce(p_native,false) then
  if row_.native_seen_at is null then
   update lumen_commands.play_invitations set native_seen_at=clock_timestamp() where user_id=me and native_seen_at is null;
  end if;
  return jsonb_build_object('invite',false);
 end if;
 if row_.native_seen_at is not null
  or row_.paused_at>clock_timestamp()-lumen_commands.play_invitation_pause()
  or not coalesce((select f.enabled from lumen_commands.feature_flags f where f.name='play_invitation'),false)
 then return jsonb_build_object('invite',false);end if;
 return jsonb_build_object('invite',true,'since',row_.updated_at);
end $$;
revoke all on function public.lumen_play_invitation(boolean) from public,anon;
grant execute on function public.lumen_play_invitation(boolean) to authenticated;

-- The funnel is unchanged (#1192); each of the three answers also starts the pause.
create or replace function public.lumen_play_invitation_event(p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); n integer;
begin
 if me is null then raise exception using errcode='42501',message='authentication_required';end if;
 if p_action is null or p_action not in ('shown','install','open_app','later') then
  raise exception using errcode='22023',message='invalid play invitation event';end if;
 update lumen_commands.play_invitations set
   first_shown_at=case when p_action='shown' then coalesce(first_shown_at,clock_timestamp()) else first_shown_at end,
   last_shown_at=case when p_action='shown' then clock_timestamp() else last_shown_at end,
   shown_count=case when p_action='shown' then least(shown_count+1,100000) else shown_count end,
   install_clicked_at=case when p_action='install' then coalesce(install_clicked_at,clock_timestamp()) else install_clicked_at end,
   open_clicked_at=case when p_action='open_app' then coalesce(open_clicked_at,clock_timestamp()) else open_clicked_at end,
   later_at=case when p_action='later' then clock_timestamp() else later_at end,
   paused_at=case when p_action in ('install','open_app','later') then clock_timestamp() else paused_at end
  where user_id=me and active;
 get diagnostics n=row_count;
 return jsonb_build_object('recorded',n>0);
end $$;
revoke all on function public.lumen_play_invitation_event(text) from public,anon;
grant execute on function public.lumen_play_invitation_event(text) to authenticated;

-- Administration: a new activation also clears the pause, and the panel reads it.
create or replace function lumen_commands.admin_play_invitation(
 p_expected_user_id uuid,p_action text,p_target_user_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); changed boolean:=false; was boolean; row_ lumen_commands.play_invitations;
begin
 if u is null or u is distinct from p_expected_user_id then
  raise exception using errcode='42501',message='admin account mismatch';end if;
 if not exists(select 1 from lumen.internal_capabilities x where x.user_id=u and x.capability='analytics_cockpit'
  and (x.expires_at is null or x.expires_at>clock_timestamp())) then
  raise exception using errcode='42501',message='play invitation capability required';end if;
 if p_action is null or p_action not in ('list','enable','disable','suspend','resume') then
  raise exception using errcode='22023',message='invalid play invitation action';end if;
 if p_action in ('suspend','resume') then
  perform pg_advisory_xact_lock(1194,0);
  select f.enabled into was from lumen_commands.feature_flags f where f.name='play_invitation';
  if coalesce(was,false) is distinct from (p_action='resume') then
   insert into lumen_commands.feature_flags(name,enabled) values('play_invitation',p_action='resume')
    on conflict(name) do update set enabled=excluded.enabled,updated_at=clock_timestamp();
   changed:=true;
  end if;
 end if;
 if p_action in ('list','enable','disable') or p_target_user_id is not null then
  if p_target_user_id is null or not exists(select 1 from auth.users a where a.id=p_target_user_id) then
   raise exception using errcode='22023',message='unknown player';end if;
 end if;
 if p_action in ('enable','disable') then
  perform pg_advisory_xact_lock(1194,hashtext(p_target_user_id::text));
  select i.active into was from lumen_commands.play_invitations i where i.user_id=p_target_user_id;
  if coalesce(was,false) is distinct from (p_action='enable') then
   insert into lumen_commands.play_invitations(user_id,active,native_seen_at,updated_at)
    values(p_target_user_id,p_action='enable',null,clock_timestamp())
    on conflict(user_id) do update set active=excluded.active,updated_at=excluded.updated_at,
     native_seen_at=case when excluded.active then null else lumen_commands.play_invitations.native_seen_at end,
     first_shown_at=case when excluded.active then null else lumen_commands.play_invitations.first_shown_at end,
     last_shown_at=case when excluded.active then null else lumen_commands.play_invitations.last_shown_at end,
     shown_count=case when excluded.active then 0 else lumen_commands.play_invitations.shown_count end,
     install_clicked_at=case when excluded.active then null else lumen_commands.play_invitations.install_clicked_at end,
     open_clicked_at=case when excluded.active then null else lumen_commands.play_invitations.open_clicked_at end,
     later_at=case when excluded.active then null else lumen_commands.play_invitations.later_at end,
     paused_at=case when excluded.active then null else lumen_commands.play_invitations.paused_at end;
   insert into lumen_commands.play_invitation_audit(user_id,actor,action) values(p_target_user_id,u,p_action);
   changed:=true;
  end if;
 end if;
 select * into row_ from lumen_commands.play_invitations i where i.user_id=p_target_user_id;
 return jsonb_build_object(
  'changed',changed,
  'campaign_active',coalesce((select f.enabled from lumen_commands.feature_flags f where f.name='play_invitation'),false),
  'active',coalesce(row_.active,false),
  'native_seen_at',row_.native_seen_at,
  'updated_at',row_.updated_at,
  'first_shown_at',row_.first_shown_at,
  'last_shown_at',row_.last_shown_at,
  'shown_count',coalesce(row_.shown_count,0),
  'install_clicked_at',row_.install_clicked_at,
  'open_clicked_at',row_.open_clicked_at,
  'later_at',row_.later_at,
  'paused_until',case when row_.paused_at>clock_timestamp()-lumen_commands.play_invitation_pause()
   then row_.paused_at+lumen_commands.play_invitation_pause() end,
  'native_days_14',(select count(*) from lumen_commands.native_days d where d.user_id=p_target_user_id
    and d.day>(clock_timestamp() at time zone 'Europe/Paris')::date-14),
  'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'occurred_at',h.occurred_at)
    order by h.occurred_at desc,h.id desc)
   from (select * from lumen_commands.play_invitation_audit a where a.user_id=p_target_user_id
    order by a.occurred_at desc,a.id desc limit 20) h),'[]'::jsonb));
end $$;
revoke all on function lumen_commands.admin_play_invitation(uuid,text,uuid) from public,anon,authenticated;
grant execute on function lumen_commands.admin_play_invitation(uuid,text,uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
