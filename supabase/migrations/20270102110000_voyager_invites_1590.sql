-- #1590 « Voyageur céleste »: invitations wait for the opening to all.
-- During the pilot, a new player arriving with the pilot's code was recorded as invited. From now
-- on, unless the mode is « all »: no code is given, no arrival is recorded, nothing is qualified and
-- nothing follows a guest who signs up. Levels and rows already there are kept as they are.
-- The four functions are those of 20270101100000 with that single condition added; lumen_voyager
-- also says whether invitations are open. Mode, catalogue and rights unchanged. Idempotent.
-- Rollback: run the same four functions of 20270101100000 again.
begin;
set local lock_timeout='5s';

create or replace function lumen_commands.voyager_invites_open() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select c.mode='all' from lumen_commands.voyager_control c),false)
$$;
revoke all on function lumen_commands.voyager_invites_open() from public,anon,authenticated,service_role;

create or replace function public.lumen_voyager(p_expected_user_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();m jsonb;v_xp bigint;v_first boolean;v_fresh jsonb;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not lumen_commands.voyager_active(me) then return jsonb_build_object('v',1,'active',false);end if;
 insert into lumen_commands.voyager_looks(user_id) values(me) on conflict do nothing;
 v_first:=found;
 -- A referral counts once the new player has an account and has won the first quest.
 update lumen_commands.voyager_referrals r set qualified_at=clock_timestamp()
  where lumen_commands.voyager_invites_open() and r.sponsor=me and r.qualified_at is null and lumen_commands.voyager_human(r.invitee)
   and exists(select 1 from lumen_commands.legacy_authority l where l.user_id=r.invitee
    and coalesce(l.projection->'solved'->'0','null'::jsonb) not in ('null'::jsonb,'false'::jsonb,'0'::jsonb));
 m:=lumen_commands.voyager_metrics(me);
 -- Older balances may miss early wins: at least what the proven quests gave. Read only.
 select case when jsonb_typeof(s.payload->'xp')='number' then floor((s.payload->>'xp')::numeric)::bigint end into v_xp
  from lumen.profile_snapshots s where s.user_id=me;
 v_xp:=greatest(coalesce(v_xp,0),10*(m->>'quests')::bigint);
 with reached as (
  select s.* from lumen_commands.voyager_steps s where (m->>s.metric)::integer>=s.target and v_xp>=s.xp
 ), granted as (
  insert into lumen_commands.voyager_grants(user_id,step_id)
  select me,s.step_id from lumen_commands.voyager_steps s
   where s.kind='title' and s.step_id in (select r.step_id from reached r)
    or s.kind='grade' and s.position<=(select max(r.position) from reached r where r.kind='grade')
  on conflict do nothing returning step_id)
 select coalesce(jsonb_agg(g.step_id),'[]') into v_fresh from granted g;
 return jsonb_build_object('v',1,'active',true,'invites',lumen_commands.voyager_invites_open(),'xp',v_xp,'metrics',m-'currentStreak',
  'streak',jsonb_build_object('current',(m->>'currentStreak')::integer),
  'steps',(select jsonb_agg(jsonb_build_object('id',g.step_id,'at',g.earned_at)) from lumen_commands.voyager_grants g where g.user_id=me),
  'fresh',case when v_first then '[]'::jsonb else v_fresh end,
  'look',(select jsonb_build_object('guardian',l.guardian,'frame',l.frame,'halo',l.halo,'title',l.title) from lumen_commands.voyager_looks l where l.user_id=me));
end $$;

create or replace function public.lumen_voyager_invite(p_expected_user_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not (lumen_commands.voyager_active(me) and lumen_commands.voyager_invites_open()) then raise exception using errcode='42501',message='voyager_unavailable';end if;
 insert into lumen_commands.voyager_invites(user_id,code) values(me,substr(replace(gen_random_uuid()::text,'-',''),1,12)) on conflict(user_id) do nothing;
 return (select i.code from lumen_commands.voyager_invites i where i.user_id=me);
end $$;

create or replace function public.lumen_voyager_referral(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();v_sponsor uuid;
begin
 if not lumen_commands.voyager_invites_open() or me is null or p_code is null or p_code !~ '^[a-z0-9]{12}$' then return;end if;
 select i.user_id into v_sponsor from lumen_commands.voyager_invites i where i.code=p_code;
 if v_sponsor is null or v_sponsor=me or not lumen_commands.voyager_active(v_sponsor) then return;end if;
 if not exists(select 1 from auth.users u where u.id=me and u.created_at>clock_timestamp()-interval '48 hours')
  or exists(select 1 from lumen.internal_capabilities c where c.user_id=me)
  or exists(select 1 from lumen_commands.guest_merges g where g.guest=me or g.account=me and g.guest=v_sponsor)
  or (select count(*) from lumen_commands.voyager_referrals r where r.sponsor=v_sponsor)>=100 then return;end if;
 insert into lumen_commands.voyager_referrals(invitee,sponsor) values(me,v_sponsor) on conflict do nothing;
end $$;

create or replace function lumen_commands.voyager_follow_merge() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not lumen_commands.voyager_invites_open() then return null;end if;
 begin
  insert into lumen_commands.voyager_referrals(invitee,sponsor,received_at)
   select new.account,r.sponsor,r.received_at from lumen_commands.voyager_referrals r join auth.users g on g.id=new.guest join auth.users a on a.id=new.account
   where r.invitee=new.guest and r.sponsor<>new.account and a.created_at>=g.created_at on conflict do nothing;
  delete from lumen_commands.voyager_referrals r where r.invitee=new.guest;
 exception when others then raise warning 'voyager_follow_merge: %',sqlstate;
 end;
 return null;
end $$;

notify pgrst,'reload schema';
commit;
