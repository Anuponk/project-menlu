-- #1192 (owner decision of 03/12/2026): two minimal measurements for the closed-test
-- campaign, because the optional analytics events are empty and the application was
-- only known by its LAST observation per device.
--
-- 1. Days of use of the Android application: one row per account and Europe/Paris day
--    on which the application declared its package version. No time of day, no session,
--    no count. Fed by a trigger on the existing observation (outbox_health), so the
--    client sends nothing new. Self-purging (90 days). Erased with the account.
--    « Application observed » is what the application says about itself; it is not a
--    proof of a Google Play installation or of an enrolment in the closed test.
-- 2. Invitation funnel (#1194), for INVITED accounts only: first and last display,
--    number of displays, first tap on « install », « open the application » and
--    « continue on the Web ». An account that is not invited leaves no trace.
-- 3. One aggregated read for the administration: daily accounts seen in the
--    application (external / internal) and the funnel totals. No account identifier.
-- Re-applying this migration is safe.
begin;

create table if not exists lumen_commands.native_days(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 native_version text not null check (native_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,3}\+[0-9]{1,9}$'),
 primary key(user_id,day)
);
create index if not exists native_days_day_idx on lumen_commands.native_days(day);
alter table lumen_commands.native_days enable row level security;
revoke all on lumen_commands.native_days from public,anon,authenticated;
comment on table lumen_commands.native_days is
 '#1192 days on which the Android application declared its version for an account. Self-reported, not a Google Play proof. 90 days, erased with the account.';

create or replace function lumen_commands.native_day_observed()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_day date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
begin
 if new.native_version is null or new.native_observed_at is null then return new;end if;
 insert into lumen_commands.native_days(user_id,day,native_version) values(new.user_id,v_day,new.native_version)
  on conflict(user_id,day) do update set native_version=excluded.native_version
  where lumen_commands.native_days.native_version is distinct from excluded.native_version;
 delete from lumen_commands.native_days where user_id=new.user_id and day<v_day-90;
 return new;
exception when others then
 -- The measurement never refuses the health report it rides on.
 return new;
end $$;
revoke all on function lumen_commands.native_day_observed() from public,anon,authenticated;
drop trigger if exists native_day_observed on lumen_commands.outbox_health;
create trigger native_day_observed after insert or update of native_observed_at on lumen_commands.outbox_health
 for each row execute function lumen_commands.native_day_observed();

alter table lumen_commands.play_invitations
 add column if not exists first_shown_at timestamptz,
 add column if not exists last_shown_at timestamptz,
 add column if not exists shown_count integer not null default 0 check (shown_count between 0 and 100000),
 add column if not exists install_clicked_at timestamptz,
 add column if not exists open_clicked_at timestamptz,
 add column if not exists later_at timestamptz;

-- The player's own invitation reports what happened to it. Nothing for an account
-- that is not invited; an unknown action is refused.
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
   later_at=case when p_action='later' then clock_timestamp() else later_at end
  where user_id=me and active;
 get diagnostics n=row_count;
 return jsonb_build_object('recorded',n>0);
end $$;
revoke all on function public.lumen_play_invitation_event(text) from public,anon;
grant execute on function public.lumen_play_invitation_event(text) to authenticated;

-- A new invitation starts from a clean funnel, like its native observation (#1194).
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
     later_at=case when excluded.active then null else lumen_commands.play_invitations.later_at end;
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
  'native_days_14',(select count(*) from lumen_commands.native_days d where d.user_id=p_target_user_id
    and d.day>(clock_timestamp() at time zone 'Europe/Paris')::date-14),
  'history',coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'occurred_at',h.occurred_at)
    order by h.occurred_at desc,h.id desc)
   from (select * from lumen_commands.play_invitation_audit a where a.user_id=p_target_user_id
    order by a.occurred_at desc,a.id desc limit 20) h),'[]'::jsonb));
end $$;
revoke all on function lumen_commands.admin_play_invitation(uuid,text,uuid) from public,anon,authenticated;
grant execute on function lumen_commands.admin_play_invitation(uuid,text,uuid) to authenticated;

-- Aggregated campaign follow-up: no account identifier leaves the server.
create or replace function public.lumen_admin_play_campaign(p_expected_user_id uuid,p_days integer default 14)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date; v_from date; v_first date;
begin
 if u is null or u is distinct from p_expected_user_id then
  raise exception using errcode='42501',message='admin account mismatch';end if;
 if not exists(select 1 from lumen.internal_capabilities x where x.user_id=u and x.capability='analytics_cockpit'
  and (x.expires_at is null or x.expires_at>clock_timestamp())) then
  raise exception using errcode='42501',message='play campaign capability required';end if;
 if p_days is null or p_days<1 or p_days>90 then
  raise exception using errcode='22023',message='invalid play campaign period';end if;
 v_from:=v_today-(p_days-1);
 select min(day) into v_first from lumen_commands.native_days;
 return jsonb_build_object(
  'days',p_days,'today',v_today,'measured_since',v_first,
  'daily',(select jsonb_agg(jsonb_build_object('day',dd::date,
     'covered',v_first is not null and dd::date>=v_first,
     'external',case when v_first is not null and dd::date>=v_first then (select count(*) from lumen_commands.native_days n
       where n.day=dd::date and not exists(select 1 from lumen.internal_capabilities c where c.user_id=n.user_id)) end,
     'internal',case when v_first is not null and dd::date>=v_first then (select count(*) from lumen_commands.native_days n
       where n.day=dd::date and exists(select 1 from lumen.internal_capabilities c where c.user_id=n.user_id)) end) order by dd)
    from generate_series(v_from,v_today,interval '1 day') dd),
  'external_accounts',(select count(distinct n.user_id) from lumen_commands.native_days n where n.day>=v_from
    and not exists(select 1 from lumen.internal_capabilities c where c.user_id=n.user_id)),
  'external_three_days',(select count(*) from (select n.user_id from lumen_commands.native_days n where n.day>=v_from
    and not exists(select 1 from lumen.internal_capabilities c where c.user_id=n.user_id)
    group by n.user_id having count(*)>=3) x),
  'invitation',(select jsonb_build_object(
     'invited',count(*) filter(where i.active),
     'shown',count(*) filter(where i.active and i.first_shown_at is not null),
     'install_clicked',count(*) filter(where i.active and i.install_clicked_at is not null),
     'open_clicked',count(*) filter(where i.active and i.open_clicked_at is not null),
     'later',count(*) filter(where i.active and i.later_at is not null),
     'native_seen',count(*) filter(where i.active and i.native_seen_at is not null))
    from lumen_commands.play_invitations i));
end $$;
revoke all on function public.lumen_admin_play_campaign(uuid,integer) from public,anon;
grant execute on function public.lumen_admin_play_campaign(uuid,integer) to authenticated;

-- Privacy: the days of use are erased with the account (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_play_campaign_1192()') is null then
  alter function lumen_privacy.policy() rename to policy_before_play_campaign_1192;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_play_campaign_1192()
 union all values ('lumen_commands','native_days','user_id',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_play_campaign_1192() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

notify pgrst, 'reload schema';
commit;
