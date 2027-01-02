-- #1606 · The invitations to review Lumen on Google Play, counted.
--
-- Daily totals without any account, device or identifier: day, place, action, version, guest or account.
-- Nothing here says that a review was written: Google Play never tells. Test journeys are not counted.
-- No history is made up: the first line is the first action received.
-- Rollback: revoke execute on lumen_store_review_signal; the totals may stay.
begin;
set local lock_timeout='5s';
create table if not exists lumen_commands.store_review_daily(
 day date not null,
 place text not null check(place in ('android-app','android-browser')),
 action text not null check(action in ('native_asked','web_shown','web_play','web_declined','open_error','manual','muted')),
 version text not null check(version ~ '^[A-Za-z0-9.+_-]{1,40}$'),
 guest boolean not null,
 total integer not null check(total between 1 and 10000),
 primary key(day,place,action,version,guest));
alter table lumen_commands.store_review_daily enable row level security;
revoke all on lumen_commands.store_review_daily from public,anon,authenticated,service_role;

create or replace function public.lumen_store_review_signal(p_action text,p_place text,p_version text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 v_day date:=(now() at time zone 'Europe/Paris')::date;
 v_version text:=case when p_version ~ '^[A-Za-z0-9.+_-]{1,40}$' then p_version else 'unknown' end;
begin
 if auth.uid() is null then raise exception using errcode='42501',message='authentication_required'; end if;
 if not coalesce((p_place='android-app' and p_action in ('native_asked','open_error','manual','muted'))
  or (p_place='android-browser' and p_action in ('web_shown','web_play','web_declined','open_error','manual','muted')),false) then
  raise exception using errcode='22023',message='invalid_parameter_value'; end if;
 -- QA never counts; an internal right does not count either, unless marked as a real player (#1600).
 if exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'lumen_qa'='true')
  or exists(select 1 from lumen_commands.internal_accounts() c where c.user_id=auth.uid()) then return false; end if;
 -- The version comes from the device: past 40 in a day, the others are counted together.
 if (select count(distinct d.version) from lumen_commands.store_review_daily d where d.day=v_day and d.version<>v_version)>=40 then v_version:='unknown'; end if;
 insert into lumen_commands.store_review_daily as d(day,place,action,version,guest,total)
  values(v_day,p_place,p_action,v_version,lumen_commands.session_is_anonymous(),1)
  on conflict(day,place,action,version,guest) do update set total=d.total+1 where d.total<10000;
 return true;
end $$;
revoke all on function public.lumen_store_review_signal(text,text,text) from public,anon,service_role;
grant execute on function public.lumen_store_review_signal(text,text,text) to authenticated;

-- Three windows in one read: 7 days, 30 days, and everything since the first line.
create or replace function public.lumen_admin_store_review_1606()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_day date:=(now() at time zone 'Europe/Paris')::date;
begin
 if not lumen_commands.has_capability(auth.uid(),'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required'; end if;
 return jsonb_build_object('v',1,'today',v_day,'since',(select min(day) from lumen_commands.store_review_daily),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('place',x.place,'action',x.action,'version',x.version,'guest',x.guest,'d7',x.d7,'d30',x.d30,'all',x.n)
    order by x.place,x.action,x.version,x.guest)
   from (select place,action,version,guest,coalesce(sum(total) filter(where day>v_day-7),0) d7,coalesce(sum(total) filter(where day>v_day-30),0) d30,sum(total) n
    from lumen_commands.store_review_daily group by 1,2,3,4) x),'[]'::jsonb));
end $$;
revoke all on function public.lumen_admin_store_review_1606() from public,anon,service_role;
grant execute on function public.lumen_admin_store_review_1606() to authenticated;

-- Erasure inventory: nothing here belongs to a player.
do $$
begin
 if to_regprocedure('lumen_privacy.policy_before_store_review_1606()') is null then
  alter function lumen_privacy.policy() rename to policy_before_store_review_1606;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_store_review_1606()
 union all values('lumen_commands','store_review_daily',null::text,null::text,null::text,'retain-rule')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_store_review_1606() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;
