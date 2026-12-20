-- #1388: in-app, account opt-in. No backfill, push, email or scheduled processing.
-- The live general adventure ranking remains authoritative.
begin;
set local lock_timeout='5s';

create table lumen_commands.adventure_podium_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table lumen_commands.adventure_podium_alerts (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 adventure_id text not null,
 -- 4 means outside the podium, not necessarily exactly fourth.
 new_tier smallint not null check(new_tier between 2 and 4),
 created_at timestamptz not null default clock_timestamp()
);
create index adventure_podium_alerts_recent on lumen_commands.adventure_podium_alerts(user_id,id desc);
alter table lumen_commands.adventure_podium_preferences enable row level security;
alter table lumen_commands.adventure_podium_alerts enable row level security;
revoke all on lumen_commands.adventure_podium_preferences,lumen_commands.adventure_podium_alerts
 from public,anon,authenticated,service_role;

alter function lumen_privacy.policy() rename to policy_before_adventure_podium_1388;
create function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_adventure_podium_1388()
 union all values
 ('lumen_commands','adventure_podium_preferences','user_id',null::text,null::text,'delete'),
 ('lumen_commands','adventure_podium_alerts','user_id',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_adventure_podium_1388()
 from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

-- One small owner-only endpoint, used by Preferences and the existing bell refresh.
create function lumen_commands.adventure_podium_v1(p_expected_user_id uuid,p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); enabled boolean;
begin
 if u is null or u is distinct from p_expected_user_id or lumen_commands.session_is_anonymous() then
  raise insufficient_privilege;
 end if;
 if p_enabled is not null then
  -- Same order as generation's FOR KEY SHARE; a disable cannot leave an alert behind.
  if p_enabled then
   insert into lumen_commands.adventure_podium_preferences values(u) on conflict do nothing;
  else
   delete from lumen_commands.adventure_podium_preferences where user_id=u;
   delete from lumen_commands.adventure_podium_alerts where user_id=u;
  end if;
 end if;
 select exists(select 1 from lumen_commands.adventure_podium_preferences where user_id=u) into enabled;
 return jsonb_build_object('enabled',enabled,'events',coalesce((
  select jsonb_agg(jsonb_build_object('id',r.id::text,'adventureId',r.adventure_id,'at',r.created_at,
    'newPlace',case when r.new_tier<=3 then r.new_tier end) order by r.id desc)
  from (select id,adventure_id,created_at,new_tier from lumen_commands.adventure_podium_alerts
    where enabled and user_id=u and created_at>=clock_timestamp()-interval '30 days'
    order by id desc limit 20) r),'[]'::jsonb));
end $$;
create function public.lumen_adventure_podium_v1(p_expected_user_id uuid,p_enabled boolean default null)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.adventure_podium_v1(p_expected_user_id,p_enabled);
$$;
revoke all on function public.lumen_adventure_podium_v1(uuid,boolean),lumen_commands.adventure_podium_v1(uuid,boolean)
 from public,anon,authenticated,service_role;
grant execute on function public.lumen_adventure_podium_v1(uuid,boolean),lumen_commands.adventure_podium_v1(uuid,boolean)
 to authenticated;

-- Only the existing game command boundaries below install a context. Per-adventure
-- writer locks already held by ranking_refresh_quest serialize before/after reads.
-- Administrative rebuilds, profile/membership changes and imports do not arm it.
create function lumen_commands.adventure_podium_begin(p_quest text)
returns void language plpgsql set search_path='' as $$
declare adventure text;
begin
 perform set_config('lumen.podium_before','',true);
 if auth.uid() is not null and exists(select 1 from lumen_commands.adventure_podium_preferences) then
  select adventure_id into adventure from lumen_commands.ranking_groups where quest_id=p_quest;
 end if;
 perform set_config('lumen.podium_adventure',coalesce(adventure,''),true);
end $$;

alter function lumen_commands.ranking_retotal(text,text,uuid[]) rename to ranking_retotal_before_podium_1388;
create function lumen_commands.ranking_retotal(p_constellation text,p_adventure text,p_users uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare baseline jsonb;
begin
 if p_adventure=current_setting('lumen.podium_adventure',true)
    and current_setting('lumen.podium_before',true)='' then
  begin
   -- SQL rank semantics: all ties at a podium place are on the podium.
   select coalesce(jsonb_agg(jsonb_build_object('uid',t.user_id,'place',t.place)),'[]'::jsonb)
   into baseline from (
    select podium.user_id,rank() over(order by podium.points desc)::integer as place
    from (
     select a.user_id,a.points from lumen_commands.ranking_adventure_totals a
     join lumen.profiles p using(user_id) join lumen_commands.ranking_members m using(user_id)
     where a.adventure_id=p_adventure and m.participating and p.nickname_ready and not p.ranking_opted_out
     order by a.points desc fetch first 3 rows with ties
    ) podium
   ) t join lumen_commands.adventure_podium_preferences n using(user_id);
   perform set_config('lumen.podium_before',baseline::text,true);
  exception when others then
   perform set_config('lumen.podium_before','[]',true);
   raise warning 'Lumen podium baseline unavailable (%).',sqlstate;
  end;
 end if;
 perform lumen_commands.ranking_retotal_before_podium_1388(p_constellation,p_adventure,p_users);
end $$;

create function lumen_commands.adventure_podium_finish(p_confirmed boolean)
returns void language plpgsql set search_path='' as $$
declare adventure text:=current_setting('lumen.podium_adventure',true);
 baseline jsonb:=coalesce(nullif(current_setting('lumen.podium_before',true),''),'[]')::jsonb;
 recipient record;
begin
 perform set_config('lumen.podium_adventure','',true);
 perform set_config('lumen.podium_before','',true);
 if p_confirmed is not true or coalesce(adventure,'')='' or baseline='[]' then return;end if;
 begin
  -- Three strictly higher scores are sufficient to know they're off the podium.
  -- Keep real within-podium ranks, not display slots, and compare the entire
  -- command's final state, so a jump spanning multiple places emits one alert.
  for recipient in
   select n.user_id, next_rank.tier
   from jsonb_to_recordset(baseline) old(uid uuid,place integer)
   join lumen_commands.adventure_podium_preferences n on n.user_id=old.uid
   join lumen_commands.ranking_adventure_totals a on a.user_id=n.user_id and a.adventure_id=adventure
   join lumen.profiles p on p.user_id=n.user_id
   join lumen_commands.ranking_members m on m.user_id=n.user_id
   cross join lateral (
    select 1+count(*)::integer as tier from (
     select h.user_id from lumen_commands.ranking_adventure_totals h
     join lumen.profiles hp using(user_id) join lumen_commands.ranking_members hm using(user_id)
     where h.adventure_id=adventure and h.points>a.points and hm.participating
       and hp.nickname_ready and not hp.ranking_opted_out limit 3
    ) better
   ) next_rank
   where m.participating and p.nickname_ready and not p.ranking_opted_out
     and next_rank.tier>old.place
   order by n.user_id for key share of n
  loop
   insert into lumen_commands.adventure_podium_alerts(user_id,adventure_id,new_tier)
    values(recipient.user_id,adventure,recipient.tier);
   delete from lumen_commands.adventure_podium_alerts a where a.user_id=recipient.user_id and
    (a.created_at<clock_timestamp()-interval '30 days' or a.id <
      (select b.id from lumen_commands.adventure_podium_alerts b where b.user_id=recipient.user_id
       order by b.id desc offset 19 limit 1));
  end loop;
 exception when others then
  -- Never roll back progress or a ranking update because an alert is unavailable.
  raise warning 'Lumen podium alert unavailable (%).',sqlstate;
 end;
end $$;

revoke all on function lumen_commands.ranking_retotal(text,text,uuid[]),
 lumen_commands.ranking_retotal_before_podium_1388(text,text,uuid[]),
 lumen_commands.adventure_podium_begin(text),lumen_commands.adventure_podium_finish(boolean)
 from public,anon,authenticated,service_role;

-- The existing functions still authorize/validate and fully own the result;
-- only their public command boundaries opt the transaction into notification capture.
create function lumen_commands.podium_commit_legacy(p_operation_id text,p_expected_user_id uuid,p_quest_id text,p_facts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare response jsonb;
begin
 perform lumen_commands.adventure_podium_begin(p_quest_id);
 response:=lumen_commands.commit_legacy(p_operation_id,p_expected_user_id,p_quest_id,p_facts);
 perform lumen_commands.adventure_podium_finish(response ? 'recordedAt');
 return response;
end $$;
create or replace function public.lumen_commit_legacy_command(p_operation_id text,p_expected_user_id uuid,p_quest_id text,p_facts jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.podium_commit_legacy(p_operation_id,p_expected_user_id,p_quest_id,p_facts);
$$;
revoke all on function lumen_commands.podium_commit_legacy(text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.podium_commit_legacy(text,uuid,text,jsonb) to authenticated;
create function lumen_commands.podium_commit_quest(p_operation_id text,p_expected_user_id uuid,p_quest_id text,p_facts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare response jsonb;
begin
 perform lumen_commands.adventure_podium_begin(p_quest_id);
 response:=lumen_commands.commit_quest(p_operation_id,p_expected_user_id,p_quest_id,p_facts);
 perform lumen_commands.adventure_podium_finish(response ? 'recordedAt');
 return response;
end $$;
create or replace function public.lumen_commit_quest_command(p_operation_id text,p_expected_user_id uuid,p_quest_id text,p_facts jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.podium_commit_quest(p_operation_id,p_expected_user_id,p_quest_id,p_facts);
$$;
revoke all on function lumen_commands.podium_commit_quest(text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.podium_commit_quest(text,uuid,text,jsonb) to authenticated;
create function lumen_commands.podium_ranking_finish(p_operation_id text,p_hint_uses integer,p_verify_uses integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare response jsonb; quest text;
begin
 select r.quest_id into quest from lumen_commands.ranking_runs r
  where r.user_id=auth.uid() and r.operation_id=p_operation_id;
 perform lumen_commands.adventure_podium_begin(quest);
 response:=lumen_commands.ranking_finish(p_operation_id,p_hint_uses,p_verify_uses);
 perform lumen_commands.adventure_podium_finish(response->>'status'='confirmed');
 return response;
end $$;
create or replace function public.lumen_ranking_finish(p_operation_id text,p_hint_uses integer,p_verify_uses integer)
returns jsonb language sql security invoker set search_path='' as $$
 select lumen_commands.podium_ranking_finish(p_operation_id,p_hint_uses,p_verify_uses);
$$;
revoke all on function lumen_commands.podium_ranking_finish(text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.podium_ranking_finish(text,integer,integer) to authenticated;
revoke all on function public.lumen_commit_legacy_command(text,uuid,text,jsonb),
 public.lumen_commit_quest_command(text,uuid,text,jsonb),public.lumen_ranking_finish(text,integer,integer)
 from public,anon;
grant execute on function public.lumen_commit_legacy_command(text,uuid,text,jsonb),
 public.lumen_commit_quest_command(text,uuid,text,jsonb),public.lumen_ranking_finish(text,integer,integer)
 to authenticated;

notify pgrst,'reload schema';
commit;
