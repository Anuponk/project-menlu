-- #1194 (parent #1192): an internal administrator invites ONE account, by hand, to move
-- from the Web/PWA to the Android application distributed by Google Play.
--
-- * Off for every account by default. No automatic targeting, no collective action:
--   the only writes are « enable » and « disable » for one named account.
-- * Global safety switch: feature flag `play_invitation`. While it is off nobody is
--   invited, whatever the per-account state. It ships on, which invites nobody because
--   no account is enabled by this migration.
-- * Minimal state per account: enabled or not, and the first time a native session of
--   that account was observed. « Native session observed » is what the application
--   reports about itself; it is NOT a proof that the account joined the closed test
--   or installed from Google Play.
-- * The invitation never blocks the Web: the server only answers « invite or not ».
-- * Server-authoritative: capability, administrator and target are checked here.
-- * Erased with the account. Re-applying this migration is safe.
begin;

insert into lumen_commands.feature_flags(name,enabled) values('play_invitation',true) on conflict(name) do nothing;

create table if not exists lumen_commands.play_invitations(
 user_id uuid primary key references auth.users(id) on delete cascade,
 active boolean not null default false,
 native_seen_at timestamptz,
 updated_at timestamptz not null default clock_timestamp()
);
alter table lumen_commands.play_invitations enable row level security;
revoke all on lumen_commands.play_invitations from public,anon,authenticated;
comment on table lumen_commands.play_invitations is
 '#1194 one row per account an administrator invited to the Android application. native_seen_at is self-reported by the application, not a Google Play proof.';

create table if not exists lumen_commands.play_invitation_audit(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 actor uuid references auth.users(id) on delete set null,
 action text not null check (action in ('enable','disable')),
 occurred_at timestamptz not null default clock_timestamp()
);
create index if not exists play_invitation_audit_user_idx on lumen_commands.play_invitation_audit(user_id,occurred_at desc);
alter table lumen_commands.play_invitation_audit enable row level security;
revoke all on lumen_commands.play_invitation_audit from public,anon,authenticated;
comment on table lumen_commands.play_invitation_audit is
 '#1194 operator accountability for Android invitations. Deleted with the player on Lumen erasure; actor is an internal administrator.';

-- Administration: list / enable / disable for one account, suspend / resume for the
-- whole campaign. A repeated action changes nothing and is not audited twice.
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
   -- A new invitation starts from a clean observation: the administrator decided to
   -- invite again, whatever was observed before.
   insert into lumen_commands.play_invitations(user_id,active,native_seen_at,updated_at)
    values(p_target_user_id,p_action='enable',null,clock_timestamp())
    on conflict(user_id) do update set active=excluded.active,updated_at=excluded.updated_at,
     native_seen_at=case when excluded.active then null else lumen_commands.play_invitations.native_seen_at end;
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
  'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'occurred_at',h.occurred_at)
    order by h.occurred_at desc,h.id desc)
   from (select * from lumen_commands.play_invitation_audit a where a.user_id=p_target_user_id
    order by a.occurred_at desc,a.id desc limit 20) h),'[]'::jsonb));
end $$;
revoke all on function lumen_commands.admin_play_invitation(uuid,text,uuid) from public,anon,authenticated;
grant execute on function lumen_commands.admin_play_invitation(uuid,text,uuid) to authenticated;

create or replace function public.lumen_admin_play_invitation(
 p_expected_user_id uuid,p_action text,p_target_user_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.admin_play_invitation(p_expected_user_id,p_action,p_target_user_id);
$$;
revoke all on function public.lumen_admin_play_invitation(uuid,text,uuid) from public,anon;
grant execute on function public.lumen_admin_play_invitation(uuid,text,uuid) to authenticated;

-- The player's own answer. p_native: this session runs inside the Android application.
-- A native session of an invited account is recorded once and ends the invitations;
-- an account that is not invited leaves no trace at all.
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
 return jsonb_build_object('invite',row_.native_seen_at is null
  and coalesce((select f.enabled from lumen_commands.feature_flags f where f.name='play_invitation'),false));
end $$;
revoke all on function public.lumen_play_invitation(boolean) from public,anon;
grant execute on function public.lumen_play_invitation(boolean) to authenticated;

-- Privacy: both tables are erased with the account (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_play_invitation_1194()') is null then
  alter function lumen_privacy.policy() rename to policy_before_play_invitation_1194;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_play_invitation_1194()
 union all values ('lumen_commands','play_invitations','user_id',null::text,null::text,'delete'),
  ('lumen_commands','play_invitation_audit','user_id',null,null,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_play_invitation_1194() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

notify pgrst, 'reload schema';
commit;
