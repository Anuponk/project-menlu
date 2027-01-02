-- #1588 « Voyageur céleste »: the illustrated collection, and a frame or a halo worn as soon as it is won.
-- * New items are rows; the former ids, rights and choices are kept. `rank` orders a slot by prestige.
-- * lumen_voyager wears a newly won frame or halo once, when its level is granted, and returns it in
--   `equipped`. The first time, past wins dress only a slot still empty: a former choice is kept.
-- * Functions are those of 20270102110000 and 20270101100000 with these changes only.
-- Mode, levels, XP, ranks and rights unchanged. An older client shows an item it does not know as the
-- starting one. Idempotent. Rollback: run the former functions again; rows and columns may stay.
begin;
set local lock_timeout='5s';

do $$begin
 if not exists(select 1 from pg_attribute where attrelid='lumen_commands.voyager_looks'::regclass and attname='chosen' and not attisdropped) then
  alter table lumen_commands.voyager_looks add column caught_up boolean not null default false,add column chosen boolean not null default false;
  -- The cockpit counts deliberate choices; what differs from the start was one until today.
  update lumen_commands.voyager_looks set chosen=true where (guardian,frame,halo)<>('glow','plain','none') or title is not null;
 end if;
end $$;
alter table lumen_commands.voyager_items add column if not exists rank smallint not null default 0;

-- BEGIN CATALOGUE (compared with voyager-catalogue.js by scripts/voyager-tests.mjs)
insert into lumen_commands.voyager_items(slot,item_id,step_id,rank) values
  ('guardian','glow',null,1),
  ('guardian','sun_crown','scout-2',2),
  ('guardian','dawn','scout-3',3),
  ('guardian','horizon','first_light-1',4),
  ('guardian','fox','guardian-1',5),
  ('guardian','moon','guardian-2',6),
  ('guardian','ice','guardian-3',7),
  ('guardian','mushroom','explorer-1',8),
  ('guardian','cat','duelist-1',9),
  ('guardian','butterfly','challenger-1',10),
  ('guardian','forest','watcher-1',11),
  ('guardian','nautilus','watcher-2',12),
  ('guardian','abyss','watcher-3',13),
  ('guardian','snowflake','daily_watch-1',14),
  ('guardian','cloud','star_master-1',15),
  ('guardian','blossom','explorer-2',16),
  ('guardian','smith','duelist-2',17),
  ('guardian','wave','challenger-2',18),
  ('guardian','lunar_veil','podium-1',19),
  ('guardian','owl','astronomer-1',20),
  ('guardian','bear','astronomer-2',21),
  ('guardian','phoenix','astronomer-3',22),
  ('guardian','polar_fox','daily_watch-2',23),
  ('guardian','jellyfish','explorer-3',24),
  ('guardian','meteor_ranger','challenger-3',25),
  ('guardian','flame_weaver','duelist-3',26),
  ('guardian','fullmoon','podium-2',27),
  ('guardian','lunar_laurel','champion-1',28),
  ('guardian','dreamcatcher','star_master-2',29),
  ('guardian','snowstorm','daily_watch-3',30),
  ('guardian','volcano','duelist-4',31),
  ('guardian','nova','constellation_master-1',32),
  ('guardian','astrolabe_scholar','constellation_master-2',33),
  ('guardian','star_herald','constellation_master-3',34),
  ('guardian','dragon','sky_master-1',35),
  ('guardian','eclipse','sky_master-2',36),
  ('guardian','timekeeper','sky_master-3',37),
  ('guardian','portal','sky_master-4',38),
  ('guardian','supernova','sky_master-5',39),
  ('guardian','cosmic_galaxy','sky_master-6',40),
  ('frame','plain',null,1),
  ('frame','podium','podium-1',2),
  ('frame','champion','champion-1',3),
  ('frame','legendary','constellation_master-1',4),
  ('frame','sky','sky_master-1',5),
  ('frame','copper','scout-2',6),
  ('frame','silver','scout-3',7),
  ('frame','celestial','guardian-1',8),
  ('frame','starry','guardian-3',9),
  ('frame','leaves','watcher-1',10),
  ('frame','shell','explorer-2',11),
  ('frame','rune','watcher-3',12),
  ('frame','flame','duelist-2',13),
  ('frame','crystal','astronomer-1',14),
  ('frame','moon_phase','daily_watch-2',15),
  ('frame','astrolabe','astronomer-3',16),
  ('frame','wings','podium-2',17),
  ('frame','crown','champion-1',18),
  ('frame','saturn','constellation_master-1',19),
  ('frame','cosmos','sky_master-1',20),
  ('halo','none',null,1),
  ('halo','soft','watcher-1',2),
  ('halo','comet','daily_watch-1',3),
  ('halo','duel','duelist-3',4),
  ('halo','beacon','ambassador-1',5),
  ('halo','sunrise','guardian-2',6),
  ('halo','forest','explorer-1',7),
  ('halo','moonlight','watcher-2',8),
  ('halo','glow_snow','daily_watch-1',9),
  ('halo','aurora','watcher-3',10),
  ('halo','meteors','challenger-2',11),
  ('halo','twilight','astronomer-1',12),
  ('halo','saturn','star_master-1',13),
  ('halo','bioluminescence','astronomer-2',14),
  ('halo','lightning','duelist-3',15),
  ('halo','constellation','explorer-3',16),
  ('halo','nebula','star_master-2',17),
  ('halo','solar','constellation_master-1',18),
  ('halo','eclipse','champion-2',19),
  ('halo','galaxy','sky_master-1',20)
on conflict(slot,item_id) do update set rank=excluded.rank where voyager_items.rank<>excluded.rank;
-- END CATALOGUE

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
 insert into lumen_commands.voyager_looks as l(user_id,guardian,frame,halo,title,caught_up,chosen) values(me,p_guardian,p_frame,p_halo,p_title,true,true)
  on conflict(user_id) do update set guardian=excluded.guardian,frame=excluded.frame,halo=excluded.halo,title=excluded.title,caught_up=true,chosen=true,updated_at=clock_timestamp();
 return jsonb_build_object('guardian',p_guardian,'frame',p_frame,'halo',p_halo,'title',p_title);
end $$;

create or replace function public.lumen_admin_voyager(p_expected_user_id uuid,p_action text default 'read',p_mode text default null,
 p_expected_mode text default null,p_reason text default null,p_pilot_nickname text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();c lumen_commands.voyager_control%rowtype;why text:=nullif(btrim(p_reason),'');v_pilot uuid;done boolean:=false;
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='admin account mismatch';end if;
 if not lumen_commands.has_capability(me,'analytics_cockpit') then raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_action is null or p_action not in ('read','set') then raise exception using errcode='22023',message='invalid voyager action';end if;
 if p_action='set' then
  if p_mode is null or p_mode not in ('off','pilot','all') then raise exception using errcode='22023',message='unknown mode';end if;
  if coalesce(char_length(why),0) not between 3 and 200 then raise exception using errcode='22023',message='a reason is required';end if;
  select * into c from lumen_commands.voyager_control for update;
  if p_mode<>'off' and c.mode is distinct from p_expected_mode then raise exception using errcode='40001',message='mode changed meanwhile';end if;
  v_pilot:=c.pilot_user;
  if p_mode='pilot' then
   if nullif(btrim(p_pilot_nickname),'') is null then v_pilot:=me;
   else select p.user_id into v_pilot from lumen.profiles p where p.nickname_ready and lower(btrim(p.nickname))=lower(btrim(p_pilot_nickname));end if;
   if v_pilot is null or not lumen_commands.voyager_human(v_pilot) then raise exception using errcode='22023',message='pilot account not found';end if;
  end if;
  update lumen_commands.voyager_control v set mode=p_mode,pilot_user=v_pilot,changed_at=clock_timestamp()
   where (v.mode,v.pilot_user) is distinct from (p_mode,v_pilot);
  done:=found;
  if done then insert into lumen_commands.voyager_control_audit(actor,mode,reason) values(me,p_mode,why);end if;
 end if;
 select * into c from lumen_commands.voyager_control;
 return jsonb_build_object('v',1,'changed',done,'readAt',clock_timestamp(),'mode',c.mode,'changedAt',c.changed_at,
  'pilot',(select jsonb_build_object('nickname',btrim(p.nickname),'mine',p.user_id=me) from lumen.profiles p where p.user_id=c.pilot_user),
  'history',coalesce((select jsonb_agg(jsonb_build_object('mode',h.mode,'reason',h.reason,'at',h.occurred_at,'mine',h.actor is not distinct from me) order by h.id desc)
   from (select * from lumen_commands.voyager_control_audit a order by a.id desc limit 20) h),'[]'::jsonb),
  -- Counts only (#1590).
  'usage',jsonb_build_object(
   'players',(select count(*) from lumen_commands.voyager_looks),
   'customized',(select count(*) from lumen_commands.voyager_looks l where l.chosen),
   'grades',coalesce((select jsonb_object_agg(x.track,x.n) from (select t.track,count(*) as n from (select distinct on(g.user_id) s.track from lumen_commands.voyager_grants g
     join lumen_commands.voyager_steps s using(step_id) where s.kind='grade' order by g.user_id,s.position desc) t group by t.track) x),'{}'::jsonb),
   'titles',coalesce((select jsonb_object_agg(x.track,x.n) from (select s.track,count(distinct g.user_id) as n from lumen_commands.voyager_grants g
     join lumen_commands.voyager_steps s using(step_id) where s.kind='title' group by s.track) x),'{}'::jsonb),
   'referrals',(select jsonb_build_object('received',count(*),'qualified',count(qualified_at)) from lumen_commands.voyager_referrals)));
end $$;

notify pgrst,'reload schema';
commit;
