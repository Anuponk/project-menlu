-- #1413: podium alerts also say when a player enters the podium or moves up on it, on the
-- adventure ranking (#974) and on the chapter ranking (#1417). Owner decisions (22/12/2026):
-- always in the bell, the player who has just played included; no push; ties share a place
-- (SQL rank, as #1388). The existing #1388 preference switches both scopes on or off.
-- Cost: at a confirmed command only, one bounded read of the chapter's top three before the
-- write (only for the adventure the command touches) and one after; nothing per quest.
-- Additive: a new table for the moves, the #1388 alerts stay readable until they expire.
begin;
set local lock_timeout='5s';

create table if not exists lumen_commands.podium_moves (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 scope text not null check (scope in ('adventure','chapter')),
 group_id text not null check (char_length(group_id) between 1 and 80),
 -- 4 means outside the podium, not necessarily exactly fourth.
 old_tier smallint not null check (old_tier between 1 and 4),
 new_tier smallint not null check (new_tier between 1 and 4),
 created_at timestamptz not null default clock_timestamp(),
 check (old_tier <> new_tier)
);
create index if not exists podium_moves_recent on lumen_commands.podium_moves(user_id,id desc);
alter table lumen_commands.podium_moves enable row level security;
revoke all on lumen_commands.podium_moves from public,anon,authenticated,service_role;

do $do$begin
 if to_regprocedure('lumen_privacy.policy_before_podium_moves_1413()') is null then
  alter function lumen_privacy.policy() rename to policy_before_podium_moves_1413;
  create function lumen_privacy.policy()
  returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
  language sql stable security definer set search_path='' as $f$
   select * from lumen_privacy.policy_before_podium_moves_1413()
   union all values ('lumen_commands','podium_moves','user_id',null::text,null::text,'delete')
  $f$;
 end if;
end $do$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_podium_moves_1413()
 from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();

-- The podium (top three, ties included) of one scope as it stands now, eligible players only.
create or replace function lumen_commands.podium_board(p_scope text,p_group text)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('uid',t.user_id,'place',t.place)),'[]'::jsonb) from (
  select b.user_id,rank() over(order by b.points desc)::integer as place from (
   select a.user_id,sum(a.points) as points
   from lumen_commands.ranking_adventure_totals a
   join lumen.profiles p using(user_id) join lumen_commands.ranking_members m using(user_id)
   where m.participating and p.nickname_ready and not p.ranking_opted_out
     and case when p_scope='chapter' then lumen_commands.chapter_of_adventure(a.adventure_id)=p_group
              else a.adventure_id=p_group end
   group by a.user_id
   order by sum(a.points) desc fetch first 3 rows with ties
  ) b
 ) t
$$;
revoke all on function lumen_commands.podium_board(text,text) from public,anon,authenticated,service_role;

-- Before the first ranking write of the command: the chapter podium as it was. The
-- adventure podium keeps its #1388 capture (lumen.podium_before) in the wrapped function.
do $do$begin
 if to_regprocedure('lumen_commands.ranking_retotal_before_podium_1413(text,text,uuid[])') is null then
  alter function lumen_commands.ranking_retotal(text,text,uuid[]) rename to ranking_retotal_before_podium_1413;
 end if;
end $do$;
create or replace function lumen_commands.ranking_retotal(p_constellation text,p_adventure text,p_users uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare chapter text;
begin
 if p_adventure=current_setting('lumen.podium_adventure',true)
    and current_setting('lumen.podium_before',true)='' then
  begin
   chapter:=lumen_commands.chapter_of_adventure(p_adventure);
   perform set_config('lumen.podium_chapter',coalesce(chapter,''),true);
   perform set_config('lumen.podium_chapter_before',
    case when chapter is null then '[]' else lumen_commands.podium_board('chapter',chapter)::text end,true);
  exception when others then
   perform set_config('lumen.podium_chapter','',true);
   raise warning 'Lumen chapter podium baseline unavailable (%).',sqlstate;
  end;
 end if;
 perform lumen_commands.ranking_retotal_before_podium_1413(p_constellation,p_adventure,p_users);
end $$;
revoke all on function lumen_commands.ranking_retotal(text,text,uuid[]),
 lumen_commands.ranking_retotal_before_podium_1413(text,text,uuid[]) from public,anon,authenticated,service_role;

-- One move per player and scope, from the podium before the command to the podium after:
-- entering, moving up, moving down or leaving. Only enabled accounts receive it.
create or replace function lumen_commands.podium_record_moves(p_scope text,p_group text,p_before jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare after jsonb:=lumen_commands.podium_board(p_scope,p_group); move record;
begin
 for move in
  select coalesce(b.uid,a.uid) as user_id,coalesce(b.place,4) as old_tier,coalesce(a.place,4) as new_tier
  from jsonb_to_recordset(p_before) b(uid uuid,place integer)
  full join jsonb_to_recordset(after) a(uid uuid,place integer) on a.uid=b.uid
  where coalesce(b.place,4)<>coalesce(a.place,4)
  order by 1
 loop
  continue when not lumen_commands.adventure_podium_enabled(move.user_id);
  insert into lumen_commands.podium_moves(user_id,scope,group_id,old_tier,new_tier)
   values(move.user_id,p_scope,p_group,move.old_tier,move.new_tier);
  -- Bounded per player: 30 days and the last 20 moves.
  delete from lumen_commands.podium_moves m where m.user_id=move.user_id and
   (m.created_at<clock_timestamp()-interval '30 days' or m.id <
     (select x.id from lumen_commands.podium_moves x where x.user_id=move.user_id order by x.id desc offset 19 limit 1));
 end loop;
end $$;
revoke all on function lumen_commands.podium_record_moves(text,text,jsonb) from public,anon,authenticated,service_role;

create or replace function lumen_commands.adventure_podium_finish(p_confirmed boolean)
returns void language plpgsql set search_path='' as $$
declare adventure text:=current_setting('lumen.podium_adventure',true);
 chapter text:=current_setting('lumen.podium_chapter',true);
 baseline text:=current_setting('lumen.podium_before',true);
 chapter_baseline text:=current_setting('lumen.podium_chapter_before',true);
begin
 perform set_config('lumen.podium_adventure','',true);
 perform set_config('lumen.podium_before','',true);
 perform set_config('lumen.podium_chapter','',true);
 perform set_config('lumen.podium_chapter_before','',true);
 -- No capture means no ranking write for that adventure in this command.
 if p_confirmed is not true or coalesce(adventure,'')='' or coalesce(baseline,'')='' then return;end if;
 begin
  -- #1388 captured only the enabled players on the podium; others count as outside it,
  -- which is right: they receive nothing either way.
  perform lumen_commands.podium_record_moves('adventure',adventure,baseline::jsonb);
  if coalesce(chapter,'')<>'' and coalesce(chapter_baseline,'')<>'' then
   perform lumen_commands.podium_record_moves('chapter',chapter,chapter_baseline::jsonb);
  end if;
 exception when others then
  -- Never roll back progress or a ranking update because an alert is unavailable.
  raise warning 'Lumen podium alert unavailable (%).',sqlstate;
 end;
end $$;
revoke all on function lumen_commands.adventure_podium_finish(boolean) from public,anon,authenticated,service_role;

-- The owner read: the moves (newest first) and any #1388 alert still kept, 20 at most.
create or replace function lumen_commands.adventure_podium_v1(p_expected_user_id uuid,p_enabled boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); enabled boolean; was_off boolean;
begin
 if u is null or u is distinct from p_expected_user_id or lumen_commands.session_is_anonymous() then
  raise insufficient_privilege;
 end if;
 was_off:=not lumen_commands.adventure_podium_enabled(u);
 if p_enabled is not null then
  insert into lumen_commands.adventure_podium_preferences as p(user_id,enabled) values(u,p_enabled)
   on conflict(user_id) do update set enabled=excluded.enabled where p.enabled is distinct from excluded.enabled;
  if found then
   delete from lumen_commands.adventure_podium_alerts a where a.user_id=u and (not p_enabled or was_off);
   delete from lumen_commands.podium_moves m where m.user_id=u and (not p_enabled or was_off);
  end if;
 end if;
 enabled:=lumen_commands.adventure_podium_enabled(u);
 return jsonb_build_object('enabled',enabled,'events',coalesce((
  select jsonb_agg(e.item order by e.at desc,e.key desc) from (
   select * from (
    select 'm'||m.id as key,m.created_at as at,jsonb_build_object('id','m'||m.id,'scope',m.scope,
      'adventureId',case when m.scope='adventure' then m.group_id end,
      'chapterId',case when m.scope='chapter' then m.group_id end,'at',m.created_at,
      'oldPlace',case when m.old_tier<=3 then m.old_tier end,
      'newPlace',case when m.new_tier<=3 then m.new_tier end) as item
    from lumen_commands.podium_moves m
    where enabled and m.user_id=u and m.created_at>=clock_timestamp()-interval '30 days'
    union all
    select lpad(a.id::text,20,'0'),a.created_at,jsonb_build_object('id',a.id::text,'scope','adventure',
      'adventureId',a.adventure_id,'at',a.created_at,'newPlace',case when a.new_tier<=3 then a.new_tier end)
    from lumen_commands.adventure_podium_alerts a
    where enabled and a.user_id=u and a.created_at>=clock_timestamp()-interval '30 days'
   ) all_events order by at desc,key desc limit 20
  ) e),'[]'::jsonb));
end $$;
revoke all on function lumen_commands.adventure_podium_v1(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function lumen_commands.adventure_podium_v1(uuid,boolean) to authenticated;

notify pgrst,'reload schema';
commit;
