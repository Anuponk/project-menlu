-- « Voyageur céleste »: the most prestigious title shown by default (owner, 02/01/2027).
-- * Prestige: the highest level; at the same level, champion, podium, star master, duelist, star watcher,
--   explorer, challenger, ambassador, first light.
-- * `title_chosen`: the player showed another title or took it off. That choice stays for good; saving an
--   avatar is not one. A title already worn today was a choice and is kept.
-- * Functions are those of 20270102120000 with these changes only. Same answers, rights and levels.
-- An older client sends the title it received: nothing changes for it. Idempotent.
-- Rollback: run the former functions again; the column may stay.
begin;
set local lock_timeout='5s';
do $$begin
 if not exists(select 1 from pg_attribute where attrelid='lumen_commands.voyager_looks'::regclass and attname='title_chosen' and not attisdropped) then
  alter table lumen_commands.voyager_looks add column title_chosen boolean not null default false;
  update lumen_commands.voyager_looks set title_chosen=true where title is not null;
 end if;
end $$;

create or replace function lumen_commands.voyager_best_title(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
 select s.track from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id)
 where g.user_id=p_user and s.kind='title'
 order by s.level desc,array_position(array['champion','podium','star_master','duelist','daily_watch','explorer','challenger','ambassador','first_light'],s.track) limit 1
$$;
revoke all on function lumen_commands.voyager_best_title(uuid) from public,anon,authenticated,service_role;

create or replace function public.lumen_voyager(p_expected_user_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();m jsonb;v_xp bigint;v_first boolean;v_fresh jsonb;v_catch boolean;v_worn jsonb;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not lumen_commands.voyager_active(me) then return jsonb_build_object('v',1,'active',false);end if;
 insert into lumen_commands.voyager_looks(user_id) values(me) on conflict do nothing;
 v_first:=found;
 select not l.caught_up into v_catch from lumen_commands.voyager_looks l where l.user_id=me for update;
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
 -- A frame or a halo just won is worn at once, the most prestigious of its slot; a level is granted once,
 -- so a later choice stays until the next win. The first time, past wins dress only an empty slot.
 select coalesce(jsonb_object_agg(x.slot,x.item_id),'{}') into v_worn from (
  select distinct on(i.slot) i.slot,i.item_id from lumen_commands.voyager_items i join lumen_commands.voyager_grants g on g.user_id=me and g.step_id=i.step_id
   join lumen_commands.voyager_looks l on l.user_id=me
  where i.slot in ('frame','halo') and (v_fresh ? i.step_id or v_catch and case i.slot when 'frame' then l.frame='plain' else l.halo='none' end)
  order by i.slot,i.rank desc) x;
 if v_catch or v_worn<>'{}' then
  update lumen_commands.voyager_looks l set frame=coalesce(v_worn->>'frame',l.frame),halo=coalesce(v_worn->>'halo',l.halo),caught_up=true,updated_at=clock_timestamp() where l.user_id=me;
 end if;
 -- The most prestigious title is shown until the player decides.
 update lumen_commands.voyager_looks l set title=b.track from (select lumen_commands.voyager_best_title(me) track) b
  where l.user_id=me and not l.title_chosen and l.title is distinct from b.track;
 return jsonb_build_object('v',1,'active',true,'equipped',case when v_catch then '{}'::jsonb else v_worn end,'invites',lumen_commands.voyager_invites_open(),'xp',v_xp,'metrics',m-'currentStreak',
  'streak',jsonb_build_object('current',(m->>'currentStreak')::integer),
  'steps',(select jsonb_agg(jsonb_build_object('id',g.step_id,'at',g.earned_at)) from lumen_commands.voyager_grants g where g.user_id=me),
  'fresh',case when v_first then '[]'::jsonb else v_fresh end,
  'look',(select jsonb_build_object('guardian',l.guardian,'frame',l.frame,'halo',l.halo,'title',l.title) from lumen_commands.voyager_looks l where l.user_id=me));
end $$;

create or replace function public.lumen_voyager_equip(p_expected_user_id uuid,p_guardian text,p_frame text,p_halo text,p_title text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not lumen_commands.voyager_active(me) then raise exception using errcode='42501',message='voyager_unavailable';end if;
 if (select count(*) from (values('guardian',p_guardian),('frame',p_frame),('halo',p_halo)) w(slot,item)
   join lumen_commands.voyager_items i on i.slot=w.slot and i.item_id=w.item
   where i.step_id is null or exists(select 1 from lumen_commands.voyager_grants g where g.user_id=me and g.step_id=i.step_id))<>3
  or p_title is not null and not exists(select 1 from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id)
   where g.user_id=me and s.kind='title' and s.track=p_title) then
  raise exception using errcode='22023',message='voyager_locked';end if;
 insert into lumen_commands.voyager_looks as l(user_id,guardian,frame,halo,title,caught_up,chosen,title_chosen) values(me,p_guardian,p_frame,p_halo,p_title,true,true,p_title is not null)
  on conflict(user_id) do update set guardian=excluded.guardian,frame=excluded.frame,halo=excluded.halo,title=excluded.title,caught_up=true,chosen=true,title_chosen=l.title_chosen or l.title is distinct from excluded.title,updated_at=clock_timestamp();
 return jsonb_build_object('guardian',p_guardian,'frame',p_frame,'halo',p_halo,'title',p_title);
end $$;

-- Players who already opened it: shown at once, without waiting for their next visit.
update lumen_commands.voyager_looks l set title=lumen_commands.voyager_best_title(l.user_id)
 where not l.title_chosen and l.title is distinct from lumen_commands.voyager_best_title(l.user_id);
revoke all on function public.lumen_voyager(uuid),public.lumen_voyager_equip(uuid,text,text,text,text) from public,anon,service_role;
grant execute on function public.lumen_voyager(uuid),public.lumen_voyager_equip(uuid,text,text,text,text) to authenticated;
commit;
