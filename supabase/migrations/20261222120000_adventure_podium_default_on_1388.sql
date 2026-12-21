-- #1388 (owner decision, 21/12/2026): the bell's « Recul au classement » is on by default
-- for every Lumen account. A missing row now means on; only a refusal needs a row.
-- Rows written by the opt-in version mean on and stay on. A player who had tried it then
-- turned it off left no trace (the row was deleted) and starts on like everyone else.
-- In-app bell only: no push, no email, no backfill of past ranking changes.
begin;
set local lock_timeout='5s';

alter table lumen_commands.adventure_podium_preferences add column enabled boolean not null default true;

-- Guests cannot read the bell: nothing is stored for them.
create function lumen_commands.adventure_podium_enabled(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select n.enabled from lumen_commands.adventure_podium_preferences n where n.user_id=p_user),true)
  and exists(select 1 from auth.users x where x.id=p_user and x.is_anonymous is not true);
$$;
revoke all on function lumen_commands.adventure_podium_enabled(uuid) from public,anon,authenticated,service_role;

create or replace function lumen_commands.adventure_podium_v1(p_expected_user_id uuid,p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); enabled boolean; was_off boolean;
begin
 if u is null or u is distinct from p_expected_user_id or lumen_commands.session_is_anonymous() then
  raise insufficient_privilege;
 end if;
 was_off:=not lumen_commands.adventure_podium_enabled(u);
 if p_enabled is not null then
  -- A real change only: turning it on again also drops an alert that a concurrent
  -- victory may have written while the player was turning it off (never shown while off).
  insert into lumen_commands.adventure_podium_preferences as p(user_id,enabled) values(u,p_enabled)
   on conflict(user_id) do update set enabled=excluded.enabled where p.enabled is distinct from excluded.enabled;
  if found then
   delete from lumen_commands.adventure_podium_alerts a where a.user_id=u and (not p_enabled or was_off);
  end if;
 end if;
 enabled:=lumen_commands.adventure_podium_enabled(u);
 return jsonb_build_object('enabled',enabled,'events',coalesce((
  select jsonb_agg(jsonb_build_object('id',r.id::text,'adventureId',r.adventure_id,'at',r.created_at,
    'newPlace',case when r.new_tier<=3 then r.new_tier end) order by r.id desc)
  from (select id,adventure_id,created_at,new_tier from lumen_commands.adventure_podium_alerts
    where enabled and user_id=u and created_at>=clock_timestamp()-interval '30 days'
    order by id desc limit 20) r),'[]'::jsonb));
end $$;

-- The baseline costs one indexed top-3 read per confirmed ranked victory.
create or replace function lumen_commands.adventure_podium_begin(p_quest text)
returns void language plpgsql set search_path='' as $$
declare adventure text;
begin
 perform set_config('lumen.podium_before','',true);
 if auth.uid() is not null then
  select adventure_id into adventure from lumen_commands.ranking_groups where quest_id=p_quest;
 end if;
 perform set_config('lumen.podium_adventure',coalesce(adventure,''),true);
end $$;

create or replace function lumen_commands.ranking_retotal(p_constellation text,p_adventure text,p_users uuid[])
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
   ) t where lumen_commands.adventure_podium_enabled(t.user_id);
   perform set_config('lumen.podium_before',baseline::text,true);
  exception when others then
   perform set_config('lumen.podium_before','[]',true);
   raise warning 'Lumen podium baseline unavailable (%).',sqlstate;
  end;
 end if;
 perform lumen_commands.ranking_retotal_before_podium_1388(p_constellation,p_adventure,p_users);
end $$;

create or replace function lumen_commands.adventure_podium_finish(p_confirmed boolean)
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
   select old.uid as user_id, next_rank.tier
   from jsonb_to_recordset(baseline) old(uid uuid,place integer)
   join lumen_commands.ranking_adventure_totals a on a.user_id=old.uid and a.adventure_id=adventure
   join lumen.profiles p on p.user_id=old.uid
   join lumen_commands.ranking_members m on m.user_id=old.uid
   cross join lateral (
    select 1+count(*)::integer as tier from (
     select h.user_id from lumen_commands.ranking_adventure_totals h
     join lumen.profiles hp using(user_id) join lumen_commands.ranking_members hm using(user_id)
     where h.adventure_id=adventure and h.points>a.points and hm.participating
       and hp.nickname_ready and not hp.ranking_opted_out limit 3
    ) better
   ) next_rank
   where lumen_commands.adventure_podium_enabled(old.uid) and m.participating and p.nickname_ready and not p.ranking_opted_out
     and next_rank.tier>old.place
   order by old.uid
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

notify pgrst,'reload schema';
commit;
