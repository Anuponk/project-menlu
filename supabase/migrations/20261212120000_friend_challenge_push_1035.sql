-- #1035, lot 1: an optional push when a friend sends a challenge.
-- Prepared only. The `social_push` switch ships closed, and this migration installs
-- neither a sender nor a scheduler: no player can give this consent and nothing can be
-- sent until the owner opens the switch. The daily reminder (#1032/#1034) is untouched:
-- its tables, functions, consent and device registrations are not read or written here.
--
-- * One consent per category, absent by default, dated, revocable on its own. Only
--   `friend_challenge` can be given in this lot; the three other categories are named
--   so the next lots add a sender, not a schema.
-- * Quiet hours: nothing between 21:00 and 09:00, local time of the device.
-- * No duplicate with Lumen: a challenge already seen in the inbox (`seen_at`) or
--   already opened/played by its recipient is never announced; a challenge is announced
--   at most once per device, and one message per sender and per hour groups the rest.
-- Rollback: `update lumen_commands.feature_flags set enabled=false where name='social_push'`
-- (already the shipped state). Nothing here needs to be dropped to switch it off.
begin;

insert into lumen_commands.feature_flags(name,enabled)
 values('social_push',false) on conflict(name) do nothing;

create table if not exists lumen_commands.push_social_consents (
 user_id uuid not null references auth.users(id) on delete cascade,
 category text not null check (category in ('friend_challenge','duel_result','daily_result','weekly_recap')),
 consented_at timestamptz not null,
 primary key(user_id,category)
);
-- A registration of its own (own service worker scope, own subscription): the daily
-- reminder never reads it, and turning the reminder off never removes it.
create table if not exists lumen_commands.push_social_devices (
 user_id uuid not null references auth.users(id) on delete cascade,
 device_id uuid not null,
 endpoint text not null unique,
 p256dh text not null,
 auth_secret text not null,
 timezone text not null,
 locale text not null check (locale in ('fr','en','es')),
 updated_at timestamptz not null,
 primary key (user_id,device_id)
);
-- Read state of a received challenge, set when its recipient sees the inbox.
alter table lumen.social_challenge_invites add column if not exists seen_at timestamptz;

-- One row per challenge received and per device: a challenge is announced at most
-- once per device and per subscription. Rows of one message share `reservation_id`.
-- `invite_id` is the id of the received challenge (lumen.social_challenge_invites); it
-- is deliberately not a foreign key, as the erasure guard reviews every key that
-- points into a player's table. The rows follow their own account and are short-lived.
create table if not exists lumen_commands.push_friend_challenge_dispatches (
 invite_id uuid not null,
 device_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 reservation_id uuid not null,
 endpoint_fingerprint text not null,
 subscription_fingerprint text not null,
 device_updated_at timestamptz not null,
 consented_at timestamptz not null,
 reserved_at timestamptz not null,
 reserved_until timestamptz not null,
 expires_at timestamptz not null,
 state text not null default 'reserved'
  check (state in ('reserved','dispatching','skipped','sent','expired','rejected','ambiguous')),
 primary key(invite_id,device_id),
 unique(invite_id,endpoint_fingerprint)
);
alter table lumen_commands.push_social_consents enable row level security;
alter table lumen_commands.push_social_devices enable row level security;
alter table lumen_commands.push_friend_challenge_dispatches enable row level security;
revoke all on lumen_commands.push_social_consents,lumen_commands.push_social_devices,
 lumen_commands.push_friend_challenge_dispatches from public,anon,authenticated,service_role;
create index if not exists push_friend_challenge_dispatches_owner_idx
 on lumen_commands.push_friend_challenge_dispatches(user_id);
create index if not exists push_friend_challenge_dispatches_reservation_idx
 on lumen_commands.push_friend_challenge_dispatches(reservation_id);
create index if not exists push_friend_challenge_dispatches_device_idx
 on lumen_commands.push_friend_challenge_dispatches(device_id,reserved_at);
create index if not exists push_social_devices_activity_idx on lumen_commands.push_social_devices(updated_at);

-- Erasure and export: the three tables follow their account.
do $privacy$
declare v_oid oid; v_def text;
begin
 if to_regprocedure('lumen_privacy.policy_before_social_push_1035()') is null then
  alter function lumen_privacy.policy() rename to policy_before_social_push_1035;
  execute $policy$create function lumen_privacy.policy()
   returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
   language sql stable security definer set search_path='' as $body$
    select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
    from lumen_privacy.policy_before_social_push_1035() p
    union all values ('lumen_commands','push_social_consents','user_id',null::text,null::text,'delete'),
                     ('lumen_commands','push_social_devices','user_id',null,null,'delete'),
                     ('lumen_commands','push_friend_challenge_dispatches','user_id',null,null,'delete')
   $body$
  $policy$;
  revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_social_push_1035()
   from public,anon,authenticated,service_role;
 end if;
 perform lumen_privacy.install_guards();
 -- The account export leaves out the delivery secrets of this second registration,
 -- exactly as it does for the reminder's. The export functions are otherwise kept
 -- byte for byte (idempotent: a patched function no longer holds the marker).
 for v_oid in
  select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='lumen_privacy' and p.prosrc like '%r.rel=''push_devices''%'
 loop
  v_def:=pg_catalog.pg_get_functiondef(v_oid);
  v_def:=replace(v_def,'r.rel=''push_devices''','r.rel in (''push_devices'',''push_social_devices'')');
  v_def:=replace(v_def,'''push_devices.auth_secret''',
   '''push_devices.auth_secret'',''push_social_devices.endpoint'',''push_social_devices.p256dh'',''push_social_devices.auth_secret''');
  execute v_def;
 end loop;
 if not exists(
  select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='lumen_privacy' and p.prosrc like '%''push_social_devices''%' and p.proname like 'export%'
 ) then
  raise exception 'social push: the account export does not redact push_social_devices';
 end if;
end
$privacy$;

-- Consent and device enrollment of the social push, one category at a time.
create or replace function lumen_commands.social_push_v1(
 p_expected_user_id uuid,
 p_action text,
 p_category text,
 p_device_id uuid,
 p_confirm boolean,
 p_subscription jsonb,
 p_timezone text,
 p_locale text
) returns jsonb
language plpgsql volatile security definer set search_path='' as $body$
declare
 v_user uuid:=auth.uid();
 v_session_id text:=auth.jwt()->>'session_id';
 v_public_key text;
 v_available boolean;
 v_endpoint text;
 v_p256dh text;
 v_auth text;
 v_now timestamptz:=statement_timestamp();
 -- The categories a player can accept today. The others are refused until their lot.
 v_offered constant text[]:=array['friend_challenge'];
begin
 if v_user is null or v_user is distinct from p_expected_user_id
    or auth.jwt()->>'is_anonymous'='true'
    or coalesce(v_session_id,'') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
  raise exception using errcode='42501',message='push_account_required';
 end if;
 if not exists(select 1 from auth.sessions as s where s.id=v_session_id::uuid
                 and s.user_id=v_user and (s.not_after is null or s.not_after>v_now))
    or not exists(select 1 from lumen.profiles as p where p.user_id=v_user) then
  raise exception using errcode='42501',message='push_account_required';
 end if;
 if p_action is null or p_action not in ('read','enable','disable','refresh','unlink')
    or (p_action in ('enable','refresh','unlink') and p_device_id is null)
    or (p_action in ('enable','disable') and (p_category is null
        or p_category not in ('friend_challenge','duel_result','daily_result','weekly_recap')))
    or (p_action<>'enable' and p_subscription is not null) then
  raise exception using errcode='22023',message='push_invalid_request';
 end if;

 select c.vapid_public_key into v_public_key
 from lumen_commands.push_configuration as c
 join lumen_commands.feature_flags as f on f.name='social_push' and f.enabled
 where c.singleton;
 v_available:=v_public_key is not null;

 if p_action in ('enable','refresh') then
  if not v_available then raise exception using errcode='42501',message='push_disabled'; end if;
  if p_action='enable' and not (p_category=any(v_offered)) then
   raise exception using errcode='22023',message='push_category_unavailable';
  end if;
  -- An explicit accord for this category alone: nothing is inferred from the reminder.
  if p_action='enable' and p_confirm is distinct from true then
   raise exception using errcode='22023',message='push_consent_required';
  end if;
  if coalesce(p_locale,'') not in ('fr','en','es')
     or coalesce(length(p_timezone),0) not between 1 and 80
     or not exists(select 1 from pg_catalog.pg_timezone_names as tz where tz.name=p_timezone) then
   raise exception using errcode='22023',message='push_invalid_device';
  end if;
 end if;

 -- One writer at a time per account: consent, device and authorization of a send
 -- all take this lock first.
 if p_action<>'read' then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumen_social_push:'||v_user::text,0));
 end if;

 if p_action='enable' then
  v_endpoint:=p_subscription->>'endpoint';
  v_p256dh:=p_subscription#>>'{keys,p256dh}';
  v_auth:=p_subscription#>>'{keys,auth}';
  if coalesce(length(v_endpoint),0) not between 25 and 2048
     or v_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/[A-Za-z0-9._~%/?=&+:-]+$'
     or coalesce(v_p256dh,'') !~ '^B[A-Za-z0-9_-]{86}$'
     or coalesce(v_auth,'') !~ '^[A-Za-z0-9_-]{22}$' then
   raise exception using errcode='22023',message='push_invalid_device';
  end if;
  if not exists(select 1 from lumen_commands.push_social_devices as d where d.user_id=v_user and d.device_id=p_device_id)
     and (select count(*) from lumen_commands.push_social_devices as d where d.user_id=v_user)>=10 then
   raise exception using errcode='22023',message='push_device_limit';
  end if;
  begin
   insert into lumen_commands.push_social_devices(user_id,device_id,endpoint,p256dh,auth_secret,timezone,locale,updated_at)
    values(v_user,p_device_id,v_endpoint,v_p256dh,v_auth,p_timezone,p_locale,v_now)
    on conflict(user_id,device_id) do update set endpoint=excluded.endpoint,p256dh=excluded.p256dh,
     auth_secret=excluded.auth_secret,timezone=excluded.timezone,locale=excluded.locale,updated_at=excluded.updated_at;
  exception when unique_violation then
   raise exception using errcode='22023',message='push_device_conflict';
  end;
  -- The date of the accord: nothing received before it is ever announced.
  insert into lumen_commands.push_social_consents(user_id,category,consented_at)
   values(v_user,p_category,v_now) on conflict(user_id,category) do nothing;
 elsif p_action='refresh' then
  update lumen_commands.push_social_devices as d
  set timezone=p_timezone,locale=p_locale,updated_at=v_now
  where d.user_id=v_user and d.device_id=p_device_id and d.updated_at>=v_now-interval '90 days'
    and exists(select 1 from lumen_commands.push_social_consents as c where c.user_id=v_user);
  if not found then raise exception using errcode='22023',message='push_device_unavailable'; end if;
 elsif p_action='disable' then
  -- Revocation is always possible, switch open or closed, and takes effect before the
  -- next send: a reserved message is authorized only after re-reading this table.
  delete from lumen_commands.push_social_consents as c where c.user_id=v_user and c.category=p_category;
  if not exists(select 1 from lumen_commands.push_social_consents as c where c.user_id=v_user) then
   delete from lumen_commands.push_social_devices as d where d.user_id=v_user;
  end if;
 elsif p_action='unlink' then
  delete from lumen_commands.push_social_devices as d where d.user_id=v_user and d.device_id=p_device_id;
 end if;

 return jsonb_build_object(
  'version',1,'available',v_available,
  'offered',to_jsonb(v_offered),
  'categories',(select coalesce(jsonb_object_agg(c.category,true),'{}'::jsonb)
                from lumen_commands.push_social_consents as c where c.user_id=v_user),
  'quietHours',jsonb_build_object('from',21,'until',9),
  'vapidPublicKey',v_public_key,
  'deviceRegistered',p_device_id is not null and exists(select 1 from lumen_commands.push_social_devices as d
                             where d.user_id=v_user and d.device_id=p_device_id)
 );
end
$body$;

create or replace function public.lumen_social_push_v1(
 p_expected_user_id uuid,
 p_action text,
 p_category text default null,
 p_device_id uuid default null,
 p_confirm boolean default null,
 p_subscription jsonb default null,
 p_timezone text default null,
 p_locale text default null
) returns jsonb
language sql volatile security invoker set search_path='' as $body$
 select lumen_commands.social_push_v1(p_expected_user_id,p_action,p_category,p_device_id,
  p_confirm,p_subscription,p_timezone,p_locale);
$body$;

-- The recipient saw their inbox: its received challenges are read, in Lumen and for
-- the push (no announcement of something already seen).
create or replace function public.lumen_challenge_inbox_seen() returns integer
language plpgsql volatile security definer set search_path='' as $body$
declare me uuid:=lumen.social_caller(); v_count integer;
begin
 update lumen.social_challenge_invites as i set seen_at=statement_timestamp()
 where i.recipient_user_id=me and i.seen_at is null;
 get diagnostics v_count=row_count;
 return v_count;
end
$body$;

-- Private building block, parameterized in time so that quiet hours and time zones are
-- reproducible in local tests. One row per challenge received and per device.
create or replace function lumen_commands.eligible_friend_challenge_push(
 p_now timestamptz,p_user_id uuid default null,p_device_id uuid default null
) returns table(
 invite_id uuid,challenge_id uuid,sender_user_id uuid,sender_name text,invited_at timestamptz,
 user_id uuid,device_id uuid,device_updated_at timestamptz,consented_at timestamptz,end_at timestamptz,
 endpoint_fingerprint text,subscription_fingerprint text,
 endpoint text,p256dh text,auth_secret text,locale text,vapid_public_key text
)
language sql stable set search_path='' as $body$
 select i.id,c.id,c.sender_user_id,coalesce(nullif(btrim(sp.nickname),''),c.sender_display_name),i.created_at,
  d.user_id,d.device_id,d.updated_at,consent.consented_at,
  -- A message never outlives the evening nor the day after the challenge.
  least(i.created_at+interval '24 hours',
        (date_trunc('day',z.local_now)+interval '21 hours') at time zone d.timezone),
  lumen_privacy.fingerprint(d.endpoint),lumen_privacy.fingerprint(concat_ws('|',d.endpoint,d.p256dh,d.auth_secret)),
  d.endpoint,d.p256dh,d.auth_secret,d.locale,conf.vapid_public_key
 from lumen_commands.push_configuration as conf
 join lumen_commands.push_social_consents as consent on consent.category='friend_challenge'
 join lumen_commands.push_social_devices as d on d.user_id=consent.user_id
 join lumen.profiles as profile on profile.user_id=d.user_id
 join lumen.social_challenge_invites as i on i.recipient_user_id=d.user_id
 join lumen.social_challenges as c on c.id=i.challenge_id
 left join lumen.profiles as sp on sp.user_id=c.sender_user_id and sp.nickname_ready
 cross join lateral (select p_now at time zone d.timezone as local_now) as z
 where conf.singleton
   and (p_user_id is null or d.user_id=p_user_id)
   and (p_device_id is null or d.device_id=p_device_id)
   and exists(select 1 from lumen_commands.feature_flags as f where f.name='social_push' and f.enabled)
   and d.updated_at>=p_now-interval '90 days'
   -- Quiet hours: 21:00 to 09:00 on the device. A challenge of the night waits for the
   -- morning; it is dropped once a day old.
   and z.local_now::time>=time '09:00' and z.local_now::time<time '21:00'
   and i.created_at>=consent.consented_at
   and i.created_at<=p_now and i.created_at>p_now-interval '24 hours'
   -- Already seen in Lumen, or already opened: nothing to announce.
   and i.seen_at is null
   and not exists(select 1 from lumen.social_challenge_participations as pp
    where pp.challenge_id=c.id and pp.participant_key='u:'||d.user_id::text)
   -- Still from a friend.
   and c.sender_user_id is not null
   and exists(select 1 from lumen.social_friend_edges as e
    where e.user_id=d.user_id and e.friend_user_id=c.sender_user_id and e.state='friends')
   and not exists(select 1 from lumen_privacy.erased_identifiers as erased
    where erased.kind='user' and erased.digest=lumen_privacy.fingerprint(d.user_id::text));
$body$;

-- Reserves up to p_limit messages. One message per device and per sender; a sender
-- already announced on a device within the hour waits, and the challenges that
-- gather meanwhile leave as one grouped message.
create or replace function lumen_commands.reserve_friend_challenge_push(p_now timestamptz,p_limit integer)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare v_reserved jsonb;
begin
 if p_limit is null or p_limit not between 1 and 50 then
  raise exception using errcode='22023',message='push_invalid_batch';
 end if;
 with candidates as (
  select e.* from lumen_commands.eligible_friend_challenge_push(p_now) as e
  where not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
         where x.invite_id=e.invite_id and x.device_id=e.device_id)
    and not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
         where x.invite_id=e.invite_id and x.endpoint_fingerprint=e.endpoint_fingerprint)
    and not exists(select 1 from lumen_commands.push_friend_challenge_dispatches as x
         join lumen.social_challenge_invites as xi on xi.id=x.invite_id
         join lumen.social_challenges as xc on xc.id=xi.challenge_id
         where x.device_id=e.device_id and xc.sender_user_id=e.sender_user_id
           and x.state in ('reserved','dispatching','sent','ambiguous')
           and x.reserved_at>p_now-interval '1 hour')
 ),
 messages as (
  select g.device_id,g.sender_user_id,gen_random_uuid() as reservation_id
  from (select c.device_id,c.sender_user_id,min(c.invited_at) as first_at
        from candidates as c group by c.device_id,c.sender_user_id
        order by min(c.invited_at),c.device_id,c.sender_user_id limit p_limit) as g
 ),
 reserved as (
  insert into lumen_commands.push_friend_challenge_dispatches(
   invite_id,device_id,user_id,reservation_id,endpoint_fingerprint,subscription_fingerprint,
   device_updated_at,consented_at,reserved_at,reserved_until,expires_at
  )
  select c.invite_id,c.device_id,c.user_id,m.reservation_id,c.endpoint_fingerprint,c.subscription_fingerprint,
   c.device_updated_at,c.consented_at,p_now,least(p_now+interval '90 seconds',c.end_at),c.end_at
  from candidates as c join messages as m on m.device_id=c.device_id and m.sender_user_id=c.sender_user_id
  on conflict do nothing
  returning reservation_id
 )
 select coalesce(jsonb_agg(jsonb_build_object('reservationId',r.reservation_id)),'[]'::jsonb)
 into v_reserved from (select distinct reservation_id from reserved) as r;
 return v_reserved;
end
$body$;

create or replace function lumen_commands.authorize_friend_challenge_push(p_now timestamptz,p_reservation_id uuid)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare
 v_user uuid; v_device_id uuid; v_until timestamptz;
 v_count integer; v_lead record;
begin
 select r.user_id,r.device_id,min(r.reserved_until) into v_user,v_device_id,v_until
 from lumen_commands.push_friend_challenge_dispatches as r
 where r.reservation_id=p_reservation_id and r.state='reserved'
 group by r.user_id,r.device_id;
 if not found then return null; end if;
 -- Serialize with consent, revocation and unlink of this account, then re-read every
 -- delivery rule: consent, quiet hours, read state, friendship, subscription.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumen_social_push:'||v_user::text,0));
 perform 1 from lumen_commands.push_friend_challenge_dispatches as r
 where r.reservation_id=p_reservation_id for update;

 update lumen_commands.push_friend_challenge_dispatches as r set state='skipped'
 where r.reservation_id=p_reservation_id and r.state='reserved'
   and (v_until<=p_now or not exists(
    select 1 from lumen_commands.eligible_friend_challenge_push(p_now,v_user,v_device_id) as e
    where e.invite_id=r.invite_id and e.consented_at=r.consented_at
      and e.device_updated_at=r.device_updated_at and e.subscription_fingerprint=r.subscription_fingerprint));

 select e.challenge_id,e.sender_name,e.locale,e.vapid_public_key,e.endpoint,e.p256dh,e.auth_secret,e.end_at
 into v_lead
 from lumen_commands.push_friend_challenge_dispatches as r
 join lumen_commands.eligible_friend_challenge_push(p_now,v_user,v_device_id) as e on e.invite_id=r.invite_id
 where r.reservation_id=p_reservation_id and r.state='reserved'
 order by e.invited_at desc,e.invite_id limit 1;
 if not found then return null; end if;

 -- Starting a send is a one-way transition: a lost answer cannot lead to a second call.
 update lumen_commands.push_friend_challenge_dispatches as r set state='dispatching'
 where r.reservation_id=p_reservation_id and r.state='reserved';
 get diagnostics v_count=row_count;
 return jsonb_build_object(
  'reservationId',p_reservation_id,'category','friend_challenge',
  'count',v_count,'sender',v_lead.sender_name,
  -- One challenge: the message opens it. Several: it opens the inbox.
  'challengeId',case when v_count=1 then v_lead.challenge_id end,
  'expiresAt',(select min(r.expires_at) from lumen_commands.push_friend_challenge_dispatches as r
               where r.reservation_id=p_reservation_id and r.state='dispatching'),
  'locale',v_lead.locale,'vapidPublicKey',v_lead.vapid_public_key,
  'subscription',jsonb_build_object('endpoint',v_lead.endpoint,
   'keys',jsonb_build_object('p256dh',v_lead.p256dh,'auth',v_lead.auth_secret))
 );
end
$body$;

create or replace function lumen_commands.finish_friend_challenge_push(p_reservation_id uuid,p_outcome text)
returns text language plpgsql volatile set search_path='' as $body$
declare v_ticket lumen_commands.push_friend_challenge_dispatches%rowtype;
begin
 if p_outcome is null or p_outcome not in ('sent','expired','rejected','ambiguous') then
  raise exception using errcode='22023',message='push_invalid_outcome';
 end if;
 select r.* into v_ticket from lumen_commands.push_friend_challenge_dispatches as r
 where r.reservation_id=p_reservation_id order by (r.state='dispatching') desc limit 1 for update;
 if not found then return null; end if;
 if v_ticket.state<>'dispatching' then return v_ticket.state; end if;
 update lumen_commands.push_friend_challenge_dispatches as r set state=p_outcome
 where r.reservation_id=p_reservation_id and r.state='dispatching';
 if p_outcome='expired' then
  delete from lumen_commands.push_social_devices as d
  where d.user_id=v_ticket.user_id and d.device_id=v_ticket.device_id
   and d.updated_at=v_ticket.device_updated_at
   and lumen_privacy.fingerprint(concat_ws('|',d.endpoint,d.p256dh,d.auth_secret))=v_ticket.subscription_fingerprint;
 end if;
 return p_outcome;
end
$body$;

create or replace function lumen_commands.cleanup_friend_challenge_push(p_now timestamptz)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare v_skipped integer; v_ambiguous integer; v_old integer; v_devices integer;
begin
 update lumen_commands.push_friend_challenge_dispatches set state='skipped'
 where state='reserved' and reserved_until<=p_now;
 get diagnostics v_skipped=row_count;
 update lumen_commands.push_friend_challenge_dispatches set state='ambiguous'
 where state='dispatching' and expires_at<=p_now;
 get diagnostics v_ambiguous=row_count;
 delete from lumen_commands.push_friend_challenge_dispatches where reserved_at<p_now-interval '7 days';
 get diagnostics v_old=row_count;
 delete from lumen_commands.push_social_devices where updated_at<p_now-interval '90 days';
 get diagnostics v_devices=row_count;
 return jsonb_build_object('skipped',v_skipped,'ambiguous',v_ambiguous,'oldReservations',v_old,'inactiveDevices',v_devices);
end
$body$;

create or replace function public.lumen_reserve_friend_challenge_push_v1(p_limit integer default 20)
returns jsonb language sql volatile security definer set search_path='' as $body$
 select lumen_commands.reserve_friend_challenge_push(statement_timestamp(),p_limit)
$body$;
create or replace function public.lumen_authorize_friend_challenge_push_v1(p_reservation_id uuid)
returns jsonb language sql volatile security definer set search_path='' as $body$
 select lumen_commands.authorize_friend_challenge_push(statement_timestamp(),p_reservation_id)
$body$;
create or replace function public.lumen_finish_friend_challenge_push_v1(p_reservation_id uuid,p_outcome text)
returns text language sql volatile security definer set search_path='' as $body$
 select lumen_commands.finish_friend_challenge_push(p_reservation_id,p_outcome)
$body$;
create or replace function public.lumen_cleanup_friend_challenge_push_v1()
returns jsonb language sql volatile security definer set search_path='' as $body$
 select lumen_commands.cleanup_friend_challenge_push(statement_timestamp())
$body$;

revoke all on function lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text),
 public.lumen_social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text),
 public.lumen_challenge_inbox_seen() from public,anon,authenticated,service_role;
grant execute on function lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text),
 public.lumen_social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text),
 public.lumen_challenge_inbox_seen() to authenticated;
revoke all on function lumen_commands.eligible_friend_challenge_push(timestamptz,uuid,uuid),
 lumen_commands.reserve_friend_challenge_push(timestamptz,integer),
 lumen_commands.authorize_friend_challenge_push(timestamptz,uuid),
 lumen_commands.finish_friend_challenge_push(uuid,text),lumen_commands.cleanup_friend_challenge_push(timestamptz)
 from public,anon,authenticated,service_role;
revoke all on function public.lumen_reserve_friend_challenge_push_v1(integer),
 public.lumen_authorize_friend_challenge_push_v1(uuid),
 public.lumen_finish_friend_challenge_push_v1(uuid,text),public.lumen_cleanup_friend_challenge_push_v1()
 from public,anon,authenticated,service_role;
grant execute on function public.lumen_reserve_friend_challenge_push_v1(integer),
 public.lumen_authorize_friend_challenge_push_v1(uuid),
 public.lumen_finish_friend_challenge_push_v1(uuid,text),public.lumen_cleanup_friend_challenge_push_v1()
 to service_role;

notify pgrst,'reload schema';
commit;
