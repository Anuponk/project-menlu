-- #1035, lot 2: the three other optional pushes of the friends' notifications.
--   duel_result   a friend finished a challenge I sent;
--   daily_result  the final ranking of a Défi du jour I took part in;
--   weekly_recap  the closure of a week I took part in.
-- Prepared only, exactly as lot 1: the `social_push` switch stays closed, no sender is
-- deployed and no job is scheduled, so no player can give these accords and nothing
-- can be sent. The daily reminder (#1032/#1034) is neither read nor written.
--
-- * One accord per category (lot 1 table), absent by default, dated, revocable alone.
-- * Quiet hours: nothing between 21:00 and 09:00, local time of the device.
-- * No duplicate with Lumen, by reusing the existing read states:
--     duel_result   `sender_read_at` of the participation (#35/#896);
--     daily_result  `daily_recap_seen.day` (#1015): the player came back after the final;
--     weekly_recap  `daily_recap_seen.closure_monday` (#1101).
--   An event is announced at most once per device; one message per device, per category
--   and per hour groups the duels that end meanwhile.
-- * Nothing older than the accord, nothing older than a day.
-- Rollback: `update lumen_commands.feature_flags set enabled=false where name='social_push'`
-- (already the shipped state). Nothing here needs to be dropped to switch it off.
begin;

-- One row per announced event and per device. `event_key` is the participation id
-- (duel), the day (daily result) or the Monday (weekly recap). Deliberately no foreign
-- key into a player's table: the erasure guard reviews every such key. The rows follow
-- their own account and are short-lived.
create table if not exists lumen_commands.push_social_result_dispatches (
 category text not null check (category in ('duel_result','daily_result','weekly_recap')),
 event_key text not null check (length(event_key) between 1 and 40),
 user_id uuid not null references auth.users(id) on delete cascade,
 device_id uuid not null,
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
 primary key(category,event_key,user_id,device_id),
 unique(category,event_key,user_id,endpoint_fingerprint)
);
alter table lumen_commands.push_social_result_dispatches enable row level security;
revoke all on lumen_commands.push_social_result_dispatches from public,anon,authenticated,service_role;
create index if not exists push_social_result_dispatches_owner_idx
 on lumen_commands.push_social_result_dispatches(user_id);
create index if not exists push_social_result_dispatches_reservation_idx
 on lumen_commands.push_social_result_dispatches(reservation_id);
create index if not exists push_social_result_dispatches_device_idx
 on lumen_commands.push_social_result_dispatches(device_id,category,reserved_at);

-- Erasure and export: the table follows its account.
do $privacy$
begin
 if to_regprocedure('lumen_privacy.policy_before_social_push_results_1035()') is null then
  alter function lumen_privacy.policy() rename to policy_before_social_push_results_1035;
  execute $policy$create function lumen_privacy.policy()
   returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
   language sql stable security definer set search_path='' as $body$
    select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
    from lumen_privacy.policy_before_social_push_results_1035() p
    union all values ('lumen_commands','push_social_result_dispatches','user_id',null::text,null::text,'delete')
   $body$
  $policy$;
  revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_social_push_results_1035()
   from public,anon,authenticated,service_role;
 end if;
 perform lumen_privacy.install_guards();
end
$privacy$;

-- The four categories can now be accepted (still only while the switch is open). The
-- consent function of lot 1 is otherwise kept byte for byte (idempotent: a patched
-- function no longer holds the marker).
do $offer$
declare
 v_signature constant text:='lumen_commands.social_push_v1(uuid,text,text,uuid,boolean,jsonb,text,text)';
 v_def text:=pg_catalog.pg_get_functiondef(v_signature::regprocedure);
begin
 if position('array[''friend_challenge''];' in v_def)>0 then
  execute replace(v_def,'array[''friend_challenge''];',
   'array[''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap''];');
 end if;
 if position('array[''friend_challenge'',''duel_result'',''daily_result'',''weekly_recap''];'
     in pg_catalog.pg_get_functiondef(v_signature::regprocedure))=0 then
  raise exception 'social push: the four categories are not offered';
 end if;
end
$offer$;

-- Private building block: the devices that may receive a message of one category now.
-- Switch open, accord given, registration fresh, account not erased, and daytime on the
-- device (09:00 to 21:00). Parameterized in time so quiet hours are reproducible.
create or replace function lumen_commands.social_push_ready_devices(
 p_now timestamptz,p_category text,p_user_id uuid default null,p_device_id uuid default null
) returns table(
 user_id uuid,device_id uuid,device_updated_at timestamptz,consented_at timestamptz,evening_at timestamptz,
 endpoint_fingerprint text,subscription_fingerprint text,
 endpoint text,p256dh text,auth_secret text,locale text,vapid_public_key text
)
language sql stable set search_path='' as $body$
 select d.user_id,d.device_id,d.updated_at,consent.consented_at,
  (date_trunc('day',z.local_now)+interval '21 hours') at time zone d.timezone,
  lumen_privacy.fingerprint(d.endpoint),lumen_privacy.fingerprint(concat_ws('|',d.endpoint,d.p256dh,d.auth_secret)),
  d.endpoint,d.p256dh,d.auth_secret,d.locale,conf.vapid_public_key
 from lumen_commands.push_configuration as conf
 join lumen_commands.push_social_consents as consent on consent.category=p_category
 join lumen_commands.push_social_devices as d on d.user_id=consent.user_id
 join lumen.profiles as profile on profile.user_id=d.user_id
 cross join lateral (select p_now at time zone d.timezone as local_now) as z
 where conf.singleton
   and (p_user_id is null or d.user_id=p_user_id)
   and (p_device_id is null or d.device_id=p_device_id)
   and exists(select 1 from lumen_commands.feature_flags as f where f.name='social_push' and f.enabled)
   and d.updated_at>=p_now-interval '90 days'
   and z.local_now::time>=time '09:00' and z.local_now::time<time '21:00'
   and not exists(select 1 from lumen_privacy.erased_identifiers as erased
    where erased.kind='user' and erased.digest=lumen_privacy.fingerprint(d.user_id::text));
$body$;

-- One row per event to announce and per device. `detail` only holds what the message
-- needs: an identifier checked by the sender, a public nickname, a rank.
create or replace function lumen_commands.eligible_social_result_push(
 p_now timestamptz,p_user_id uuid default null,p_device_id uuid default null
) returns table(
 category text,event_key text,event_at timestamptz,detail jsonb,
 user_id uuid,device_id uuid,device_updated_at timestamptz,consented_at timestamptz,end_at timestamptz,
 endpoint_fingerprint text,subscription_fingerprint text,
 endpoint text,p256dh text,auth_secret text,locale text,vapid_public_key text
)
language sql stable set search_path='' as $body$
 -- A friend finished (or gave up) a challenge I sent, and I have not read the result.
 -- Only friends, named by their public nickname: no free text of a stranger in a push.
 select 'duel_result',pp.id::text,pp.completed_at,
  jsonb_build_object('challengeId',c.id,'opponent',btrim(op.nickname)),
  r.user_id,r.device_id,r.device_updated_at,r.consented_at,
  least(pp.completed_at+interval '24 hours',r.evening_at),
  r.endpoint_fingerprint,r.subscription_fingerprint,r.endpoint,r.p256dh,r.auth_secret,r.locale,r.vapid_public_key
 from lumen_commands.social_push_ready_devices(p_now,'duel_result',p_user_id,p_device_id) as r
 join lumen.social_challenges as c on c.sender_user_id=r.user_id
 join lumen.social_challenge_participations as pp on pp.challenge_id=c.id
 join lumen.profiles as op on op.user_id=pp.participant_user_id and op.nickname_ready
 where pp.status in ('completed','abandoned') and pp.completed_at is not null
   and pp.completed_at>=r.consented_at
   and pp.completed_at<=p_now and pp.completed_at>p_now-interval '24 hours'
   -- Already consulted in Lumen: nothing to announce.
   and pp.sender_read_at is null
   and pp.participant_user_id<>r.user_id
   and exists(select 1 from lumen.social_friend_edges as e
    where e.user_id=r.user_id and e.friend_user_id=pp.participant_user_id and e.state='friends')
 union all
 -- The ranking of a Défi du jour I took part in is final (closing time + 6 h, #882).
 select 'daily_result',s.day::text,k.final_at,
  jsonb_build_object('day',s.day,'rank',s.general_rank,'total',s.general_total),
  r.user_id,r.device_id,r.device_updated_at,r.consented_at,
  least(k.final_at+interval '24 hours',r.evening_at),
  r.endpoint_fingerprint,r.subscription_fingerprint,r.endpoint,r.p256dh,r.auth_secret,r.locale,r.vapid_public_key
 from lumen_commands.social_push_ready_devices(p_now,'daily_result',p_user_id,p_device_id) as r
 -- A frozen standing exists for the participants of the day only (official attempt).
 join lumen_commands.daily_standings as s on s.user_id=r.user_id
 join lumen_commands.daily_finalized as f on f.day=s.day
 cross join lateral (select lumen_commands.daily_closes_at(s.day)+interval '6 hours' as final_at) as k
 left join lumen_commands.daily_recap_seen as seen on seen.user_id=r.user_id
 where exists(select 1 from lumen_commands.feature_flags as flag where flag.name='daily_challenge' and flag.enabled)
   and k.final_at>=r.consented_at
   and k.final_at<=p_now and k.final_at>p_now-interval '24 hours'
   -- The player already came back to Lumen after the final: nothing to announce.
   and (seen.day is null or seen.day<s.day)
   -- As in Lumen (#1101), the closure of the week stands for its Sunday.
   and not (extract(isodow from s.day)=7 and s.day-6>=lumen_commands.daily_week_chrono_start()
    and exists(select 1 from lumen_commands.push_social_consents as weekly
     where weekly.user_id=r.user_id and weekly.category='weekly_recap'
       and weekly.consented_at<=lumen_commands.daily_closes_at(s.day)))
 union all
 -- A week I took part in is closed (Monday 0:00, Paris) and frozen (#1101).
 select 'weekly_recap',w.monday::text,k.closed_at,
  jsonb_build_object('monday',w.monday,'rank',st.general_rank,'total',st.general_total),
  r.user_id,r.device_id,r.device_updated_at,r.consented_at,
  least(k.closed_at+interval '24 hours',r.evening_at),
  r.endpoint_fingerprint,r.subscription_fingerprint,r.endpoint,r.p256dh,r.auth_secret,r.locale,r.vapid_public_key
 from lumen_commands.social_push_ready_devices(p_now,'weekly_recap',p_user_id,p_device_id) as r
 cross join lumen_commands.daily_week_chrono_finalized as w
 cross join lateral (select lumen_commands.daily_week_closes_at(w.monday) as closed_at) as k
 left join lumen_commands.daily_week_chrono_standings as st on st.monday=w.monday and st.user_id=r.user_id
 left join lumen_commands.daily_recap_seen as seen on seen.user_id=r.user_id
 where exists(select 1 from lumen_commands.feature_flags as flag where flag.name='daily_challenge' and flag.enabled)
   and k.closed_at>=r.consented_at
   and k.closed_at<=p_now and k.closed_at>p_now-interval '24 hours'
   -- Only for a player who took part in that week (same rule as the pop-up of #1101).
   and exists(select 1 from lumen_commands.daily_runs as run
    where run.user_id=r.user_id and run.status='completed' and run.day between w.monday and w.monday+6)
   -- The closure was already shown in Lumen: nothing to announce.
   and (seen.closure_monday is null or seen.closure_monday<w.monday);
$body$;

-- Reserves up to p_limit messages. One message per device and per category; a category
-- already announced on a device within the hour waits, and the duels that end meanwhile
-- leave as one grouped message.
create or replace function lumen_commands.reserve_social_result_push(p_now timestamptz,p_limit integer)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare v_reserved jsonb;
begin
 if p_limit is null or p_limit not between 1 and 50 then
  raise exception using errcode='22023',message='push_invalid_batch';
 end if;
 with candidates as (
  select e.* from lumen_commands.eligible_social_result_push(p_now) as e
  where not exists(select 1 from lumen_commands.push_social_result_dispatches as x
         where x.category=e.category and x.event_key=e.event_key and x.user_id=e.user_id
           and (x.device_id=e.device_id or x.endpoint_fingerprint=e.endpoint_fingerprint))
    and not exists(select 1 from lumen_commands.push_social_result_dispatches as x
         where x.category=e.category and x.user_id=e.user_id and x.device_id=e.device_id
           and x.state in ('reserved','dispatching','sent','ambiguous')
           and x.reserved_at>p_now-interval '1 hour')
 ),
 messages as (
  select g.user_id,g.device_id,g.category,gen_random_uuid() as reservation_id
  from (select c.user_id,c.device_id,c.category
        from candidates as c group by c.user_id,c.device_id,c.category
        order by min(c.event_at),c.device_id,c.category limit p_limit) as g
 ),
 reserved as (
  insert into lumen_commands.push_social_result_dispatches(
   category,event_key,user_id,device_id,reservation_id,endpoint_fingerprint,subscription_fingerprint,
   device_updated_at,consented_at,reserved_at,reserved_until,expires_at
  )
  select c.category,c.event_key,c.user_id,c.device_id,m.reservation_id,c.endpoint_fingerprint,c.subscription_fingerprint,
   c.device_updated_at,c.consented_at,p_now,least(p_now+interval '90 seconds',c.end_at),c.end_at
  from candidates as c
  join messages as m on m.user_id=c.user_id and m.device_id=c.device_id and m.category=c.category
  on conflict do nothing
  returning reservation_id
 )
 select coalesce(jsonb_agg(jsonb_build_object('reservationId',r.reservation_id)),'[]'::jsonb)
 into v_reserved from (select distinct reservation_id from reserved) as r;
 return v_reserved;
end
$body$;

create or replace function lumen_commands.authorize_social_result_push(p_now timestamptz,p_reservation_id uuid)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare
 v_user uuid; v_device_id uuid; v_category text; v_until timestamptz;
 v_count integer; v_lead record;
begin
 select r.user_id,r.device_id,r.category,min(r.reserved_until) into v_user,v_device_id,v_category,v_until
 from lumen_commands.push_social_result_dispatches as r
 where r.reservation_id=p_reservation_id and r.state='reserved'
 group by r.user_id,r.device_id,r.category;
 if not found then return null; end if;
 -- Serialize with consent, revocation and unlink of this account (same lock as lot 1),
 -- then re-read every delivery rule: consent, quiet hours, read state, subscription.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lumen_social_push:'||v_user::text,0));
 perform 1 from lumen_commands.push_social_result_dispatches as r
 where r.reservation_id=p_reservation_id for update;

 update lumen_commands.push_social_result_dispatches as r set state='skipped'
 where r.reservation_id=p_reservation_id and r.state='reserved'
   and (v_until<=p_now or not exists(
    select 1 from lumen_commands.eligible_social_result_push(p_now,v_user,v_device_id) as e
    where e.category=r.category and e.event_key=r.event_key and e.consented_at=r.consented_at
      and e.device_updated_at=r.device_updated_at and e.subscription_fingerprint=r.subscription_fingerprint));

 select e.detail,e.locale,e.vapid_public_key,e.endpoint,e.p256dh,e.auth_secret
 into v_lead
 from lumen_commands.push_social_result_dispatches as r
 join lumen_commands.eligible_social_result_push(p_now,v_user,v_device_id) as e
  on e.category=r.category and e.event_key=r.event_key
 where r.reservation_id=p_reservation_id and r.state='reserved'
 order by e.event_at desc,e.event_key limit 1;
 if not found then return null; end if;

 -- Starting a send is a one-way transition: a lost answer cannot lead to a second call.
 update lumen_commands.push_social_result_dispatches as r set state='dispatching'
 where r.reservation_id=p_reservation_id and r.state='reserved';
 get diagnostics v_count=row_count;
 return jsonb_build_object(
  'reservationId',p_reservation_id,'category',v_category,'count',v_count,
  -- One event: the message names it and opens it. Several duels: it opens the list.
  'detail',case when v_count=1 then v_lead.detail end,
  'expiresAt',(select min(r.expires_at) from lumen_commands.push_social_result_dispatches as r
               where r.reservation_id=p_reservation_id and r.state='dispatching'),
  'locale',v_lead.locale,'vapidPublicKey',v_lead.vapid_public_key,
  'subscription',jsonb_build_object('endpoint',v_lead.endpoint,
   'keys',jsonb_build_object('p256dh',v_lead.p256dh,'auth',v_lead.auth_secret))
 );
end
$body$;

create or replace function lumen_commands.finish_social_result_push(p_reservation_id uuid,p_outcome text)
returns text language plpgsql volatile set search_path='' as $body$
declare v_ticket lumen_commands.push_social_result_dispatches%rowtype;
begin
 if p_outcome is null or p_outcome not in ('sent','expired','rejected','ambiguous') then
  raise exception using errcode='22023',message='push_invalid_outcome';
 end if;
 select r.* into v_ticket from lumen_commands.push_social_result_dispatches as r
 where r.reservation_id=p_reservation_id order by (r.state='dispatching') desc limit 1 for update;
 if not found then return null; end if;
 if v_ticket.state<>'dispatching' then return v_ticket.state; end if;
 update lumen_commands.push_social_result_dispatches as r set state=p_outcome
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

create or replace function lumen_commands.cleanup_social_result_push(p_now timestamptz)
returns jsonb language plpgsql volatile set search_path='' as $body$
declare v_skipped integer; v_ambiguous integer; v_old integer; v_devices integer;
begin
 update lumen_commands.push_social_result_dispatches set state='skipped'
 where state='reserved' and reserved_until<=p_now;
 get diagnostics v_skipped=row_count;
 update lumen_commands.push_social_result_dispatches set state='ambiguous'
 where state='dispatching' and expires_at<=p_now;
 get diagnostics v_ambiguous=row_count;
 -- An event is announced within a day of its date: a week later its row guards nothing.
 delete from lumen_commands.push_social_result_dispatches where reserved_at<p_now-interval '7 days';
 get diagnostics v_old=row_count;
 delete from lumen_commands.push_social_devices where updated_at<p_now-interval '90 days';
 get diagnostics v_devices=row_count;
 return jsonb_build_object('skipped',v_skipped,'ambiguous',v_ambiguous,'oldReservations',v_old,'inactiveDevices',v_devices);
end
$body$;

-- The rankings of the Défi du jour are frozen by their first reader after the closing
-- time (#882, #1101). With the switch open and an accord given, the sender is that
-- reader: same functions, same frozen result, nothing new computed. With the switch
-- closed, or without any accord, this does nothing at all.
create or replace function lumen_commands.prepare_social_result_push() returns void
language plpgsql volatile set search_path='' as $body$
declare v_today date:=lumen_commands.daily_today();
begin
 if not exists(select 1 from lumen_commands.feature_flags as f where f.name='social_push' and f.enabled)
    or not exists(select 1 from lumen_commands.feature_flags as f where f.name='daily_challenge' and f.enabled) then
  return;
 end if;
 if exists(select 1 from lumen_commands.push_social_consents as c where c.category='daily_result')
    and exists(select 1 from lumen_commands.daily_puzzles as p where p.day=v_today-1) then
  perform lumen_commands.daily_finalize(v_today-1);
 end if;
 if exists(select 1 from lumen_commands.push_social_consents as c where c.category='weekly_recap') then
  perform lumen_commands.daily_week_chrono_finalize(lumen_commands.daily_monday(v_today)-7);
 end if;
end
$body$;

create or replace function public.lumen_reserve_social_result_push_v1(p_limit integer default 20)
returns jsonb language plpgsql volatile security definer set search_path='' as $body$
begin
 perform lumen_commands.prepare_social_result_push();
 return lumen_commands.reserve_social_result_push(statement_timestamp(),p_limit);
end
$body$;
create or replace function public.lumen_authorize_social_result_push_v1(p_reservation_id uuid)
returns jsonb language sql volatile security definer set search_path='' as $body$
 select lumen_commands.authorize_social_result_push(statement_timestamp(),p_reservation_id)
$body$;
create or replace function public.lumen_finish_social_result_push_v1(p_reservation_id uuid,p_outcome text)
returns text language sql volatile security definer set search_path='' as $body$
 select lumen_commands.finish_social_result_push(p_reservation_id,p_outcome)
$body$;
create or replace function public.lumen_cleanup_social_result_push_v1()
returns jsonb language sql volatile security definer set search_path='' as $body$
 select lumen_commands.cleanup_social_result_push(statement_timestamp())
$body$;

revoke all on function lumen_commands.social_push_ready_devices(timestamptz,text,uuid,uuid),
 lumen_commands.eligible_social_result_push(timestamptz,uuid,uuid),
 lumen_commands.reserve_social_result_push(timestamptz,integer),
 lumen_commands.authorize_social_result_push(timestamptz,uuid),
 lumen_commands.finish_social_result_push(uuid,text),lumen_commands.cleanup_social_result_push(timestamptz),
 lumen_commands.prepare_social_result_push()
 from public,anon,authenticated,service_role;
revoke all on function public.lumen_reserve_social_result_push_v1(integer),
 public.lumen_authorize_social_result_push_v1(uuid),
 public.lumen_finish_social_result_push_v1(uuid,text),public.lumen_cleanup_social_result_push_v1()
 from public,anon,authenticated,service_role;
grant execute on function public.lumen_reserve_social_result_push_v1(integer),
 public.lumen_authorize_social_result_push_v1(uuid),
 public.lumen_finish_social_result_push_v1(uuid,text),public.lumen_cleanup_social_result_push_v1()
 to service_role;

notify pgrst,'reload schema';
commit;
