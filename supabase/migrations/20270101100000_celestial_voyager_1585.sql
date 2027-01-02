-- #1585 (#1586 to #1590) « Voyageur céleste »: grades, titles, avatar, qualified referrals.
-- Contract: docs/CELESTIAL_VOYAGER_1585.md. Same rows as src/campaign/voyager-catalogue.js.
--
-- * Three modes decided by the cockpit: off (the state this migration leaves), pilot (one
--   account, named by its identifier) and all. Eligibility is decided here, for every read and
--   write; off and pilot answer { active: false } to everybody else and refuse their writes.
-- * Levels come from facts the server already holds (victory authorities, finished duels,
--   finalized Daily Challenges). Nothing here changes an XP balance, a badge, a rank, a time,
--   a purchase or a currency. An earned level is a row that no function of this file deletes.
-- * Evaluated on demand, when the eligible player opens « Mon espace » or after a win: no
--   trigger on the game's tables, no scheduled job, no notification.
-- Rollback: set the mode to off (nothing is lost), then drop the public functions. Idempotent.
begin;
set local lock_timeout='5s';

create table if not exists lumen_commands.voyager_control(
 singleton boolean primary key default true check(singleton),
 mode text not null default 'off' check(mode in ('off','pilot','all')),
 pilot_user uuid references auth.users(id) on delete set null,
 changed_at timestamptz not null default now()
);
insert into lumen_commands.voyager_control(singleton) values(true) on conflict do nothing;
create table if not exists lumen_commands.voyager_control_audit(
 id bigint generated always as identity primary key,
 actor uuid references auth.users(id) on delete set null,
 mode text not null,
 reason text check(char_length(reason)<=200),
 occurred_at timestamptz not null default now()
);
create index if not exists voyager_control_audit_actor_idx on lumen_commands.voyager_control_audit(actor);

-- The catalogue: a new level or item is one more row.
create table if not exists lumen_commands.voyager_steps(
 step_id text primary key check(step_id ~ '^[a-z_]{2,40}-[0-9]{1,3}$'),
 kind text not null check(kind in ('grade','title')),
 track text not null,
 level smallint not null check(level>0),
 position smallint not null,
 metric text not null,
 target integer not null check(target>=0),
 xp integer not null default 0 check(xp>=0),
 unique(track,level),unique(kind,position)
);
create table if not exists lumen_commands.voyager_items(
 slot text not null check(slot in ('guardian','frame','halo')),
 item_id text not null check(item_id ~ '^[a-z_]{2,40}$'),
 step_id text references lumen_commands.voyager_steps(step_id),
 primary key(slot,item_id)
);

create table if not exists lumen_commands.voyager_grants(
 user_id uuid not null references auth.users(id) on delete cascade,
 step_id text not null references lumen_commands.voyager_steps(step_id),
 earned_at timestamptz not null default clock_timestamp(),
 primary key(user_id,step_id)
);
create table if not exists lumen_commands.voyager_looks(
 user_id uuid primary key references auth.users(id) on delete cascade,
 guardian text not null default 'glow',
 frame text not null default 'plain',
 halo text not null default 'none',
 title text,
 updated_at timestamptz not null default clock_timestamp()
);
create table if not exists lumen_commands.voyager_invites(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check(code ~ '^[a-z0-9]{12}$'),
 created_at timestamptz not null default clock_timestamp()
);
-- One sponsor per new player, the first one. The sponsor never sees who it is.
create table if not exists lumen_commands.voyager_referrals(
 invitee uuid primary key references auth.users(id) on delete cascade,
 sponsor uuid not null references auth.users(id) on delete cascade,
 received_at timestamptz not null default clock_timestamp(),
 qualified_at timestamptz,
 check(invitee<>sponsor)
);
create index if not exists voyager_referrals_sponsor_idx on lumen_commands.voyager_referrals(sponsor);

do $$
declare t text;
begin
 foreach t in array array['voyager_control','voyager_control_audit','voyager_steps','voyager_items','voyager_grants','voyager_looks','voyager_invites','voyager_referrals'] loop
  execute format('alter table lumen_commands.%I enable row level security',t);
  execute format('revoke all on table lumen_commands.%I from public,anon,authenticated',t);
 end loop;
end $$;

-- BEGIN CATALOGUE (compared with voyager-catalogue.js by scripts/voyager-tests.mjs)
insert into lumen_commands.voyager_steps(step_id,kind,track,level,position,metric,target,xp) values
  ('scout-1','grade','scout',1,1,'quests',0,0),
  ('scout-2','grade','scout',2,2,'quests',1,10),
  ('scout-3','grade','scout',3,3,'quests',2,20),
  ('guardian-1','grade','guardian',1,4,'quests',3,30),
  ('guardian-2','grade','guardian',2,5,'quests',5,50),
  ('guardian-3','grade','guardian',3,6,'quests',7,70),
  ('watcher-1','grade','watcher',1,7,'constellations',1,100),
  ('watcher-2','grade','watcher',2,8,'constellations',3,300),
  ('watcher-3','grade','watcher',3,9,'constellations',5,500),
  ('astronomer-1','grade','astronomer',1,10,'adventures',1,1000),
  ('astronomer-2','grade','astronomer',2,11,'adventures',2,2000),
  ('astronomer-3','grade','astronomer',3,12,'adventures',3,3000),
  ('constellation_master-1','grade','constellation_master',1,13,'masteredAdventures',1,3500),
  ('constellation_master-2','grade','constellation_master',2,14,'masteredAdventures',3,4000),
  ('constellation_master-3','grade','constellation_master',3,15,'masteredAdventures',5,5000),
  ('sky_master-1','grade','sky_master',1,16,'masteredChapters',1,8800),
  ('sky_master-2','grade','sky_master',2,17,'masteredChapters',2,18800),
  ('sky_master-3','grade','sky_master',3,18,'masteredChapters',3,28800),
  ('sky_master-4','grade','sky_master',4,19,'masteredChapters',4,38800),
  ('sky_master-5','grade','sky_master',5,20,'masteredChapters',5,48800),
  ('sky_master-6','grade','sky_master',6,21,'masteredChapters',6,58800),
  ('sky_master-7','grade','sky_master',7,22,'masteredChapters',7,68800),
  ('sky_master-8','grade','sky_master',8,23,'masteredChapters',8,78800),
  ('sky_master-9','grade','sky_master',9,24,'masteredChapters',9,88800),
  ('sky_master-10','grade','sky_master',10,25,'masteredChapters',10,98800),
  ('first_light-1','title','first_light',1,1,'quests',1,0),
  ('podium-1','title','podium',1,2,'podiums',1,0),
  ('podium-2','title','podium',2,3,'podiums',5,0),
  ('podium-3','title','podium',3,4,'podiums',20,0),
  ('podium-4','title','podium',4,5,'podiums',50,0),
  ('podium-5','title','podium',5,6,'podiums',100,0),
  ('champion-1','title','champion',1,7,'firstPlaces',1,0),
  ('champion-2','title','champion',2,8,'firstPlaces',3,0),
  ('champion-3','title','champion',3,9,'firstPlaces',10,0),
  ('champion-4','title','champion',4,10,'firstPlaces',25,0),
  ('champion-5','title','champion',5,11,'firstPlaces',50,0),
  ('duelist-1','title','duelist',1,12,'duelWins',1,0),
  ('duelist-2','title','duelist',2,13,'duelWins',5,0),
  ('duelist-3','title','duelist',3,14,'duelWins',20,0),
  ('duelist-4','title','duelist',4,15,'duelWins',50,0),
  ('duelist-5','title','duelist',5,16,'duelWins',100,0),
  ('challenger-1','title','challenger',1,17,'duelsLaunched',1,0),
  ('challenger-2','title','challenger',2,18,'duelsLaunched',3,0),
  ('challenger-3','title','challenger',3,19,'duelsLaunched',10,0),
  ('challenger-4','title','challenger',4,20,'duelsLaunched',25,0),
  ('challenger-5','title','challenger',5,21,'duelsLaunched',50,0),
  ('daily_watch-1','title','daily_watch',1,22,'dailyStreak',7,0),
  ('daily_watch-2','title','daily_watch',2,23,'dailyStreak',14,0),
  ('daily_watch-3','title','daily_watch',3,24,'dailyStreak',30,0),
  ('daily_watch-4','title','daily_watch',4,25,'dailyStreak',60,0),
  ('daily_watch-5','title','daily_watch',5,26,'dailyStreak',100,0),
  ('star_master-1','title','star_master',1,27,'masteredQuests',10,0),
  ('star_master-2','title','star_master',2,28,'masteredQuests',50,0),
  ('star_master-3','title','star_master',3,29,'masteredQuests',100,0),
  ('star_master-4','title','star_master',4,30,'masteredQuests',500,0),
  ('star_master-5','title','star_master',5,31,'masteredQuests',1000,0),
  ('explorer-1','title','explorer',1,32,'constellations',1,0),
  ('explorer-2','title','explorer',2,33,'constellations',5,0),
  ('explorer-3','title','explorer',3,34,'constellations',10,0),
  ('explorer-4','title','explorer',4,35,'constellations',25,0),
  ('explorer-5','title','explorer',5,36,'constellations',100,0),
  ('ambassador-1','title','ambassador',1,37,'referrals',1,0),
  ('ambassador-2','title','ambassador',2,38,'referrals',3,0),
  ('ambassador-3','title','ambassador',3,39,'referrals',10,0)
on conflict(step_id) do nothing;
insert into lumen_commands.voyager_items(slot,item_id,step_id) values
  ('guardian','glow',null),
  ('guardian','fox','guardian-1'),
  ('guardian','owl','astronomer-1'),
  ('guardian','bear','astronomer-2'),
  ('guardian','nova','constellation_master-1'),
  ('frame','plain',null),
  ('frame','celestial','guardian-1'),
  ('frame','starry','guardian-3'),
  ('frame','legendary','constellation_master-1'),
  ('frame','sky','sky_master-1'),
  ('frame','podium','podium-1'),
  ('frame','champion','champion-1'),
  ('halo','none',null),
  ('halo','soft','watcher-1'),
  ('halo','aurora','watcher-3'),
  ('halo','comet','daily_watch-1'),
  ('halo','duel','duelist-3'),
  ('halo','beacon','ambassador-1')
on conflict(slot,item_id) do nothing;
-- END CATALOGUE

-- A guest, a deleted identity or a QA account earns nothing and makes nobody earn anything.
-- Virtual companions have no account, so no fact below can come from them.
create or replace function lumen_commands.voyager_human(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and not coalesce(u.is_anonymous,false))
  and not exists(select 1 from lumen.internal_capabilities c where c.user_id=p_user and c.capability='analytics_test_account')
$$;
-- The only eligibility question, asked by every function a player can call.
create or replace function lumen_commands.voyager_active(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user is not null and coalesce((select case c.mode when 'all' then true when 'pilot' then c.pilot_user=p_user else false end
  from lumen_commands.voyager_control c),false) and lumen_commands.voyager_human(p_user)
$$;

-- Finished duels between two human accounts, seen from one of them. Same verdict as
-- compareChallenge (src/campaign/social-challenge.js): autonomy first, then time; a tie is no win.
-- A given grid counts once per opponent, and at most three duels per opponent and Paris day.
create or replace function lumen_commands.voyager_duels(p_user uuid)
returns table(wins integer,launched integer) language sql stable security definer set search_path='' as $$
 with played as (
  select case when c.sender_user_id=p_user then p.participant_user_id else c.sender_user_id end as opponent,
   coalesce(c.stable_quest_id,c.puzzle_id::text)||'@'||coalesce(c.grid_revision,0) as grid,
   p.completed_at,c.sender_user_id=p_user as mine,
   (c.source_assistance_used is true or c.source_autonomy is false) as source_assisted,
   (p.assistance_used is true or p.autonomy is false) as participant_assisted,
   c.source_duration_seconds as source_seconds,p.duration_seconds as participant_seconds
  from lumen.social_challenge_participations p join lumen.social_challenges c on c.id=p.challenge_id
  where (c.sender_user_id=p_user or p.participant_user_id=p_user) and c.sender_user_id<>p.participant_user_id
   and p.status='completed' and p.completed_at is not null and p.duration_seconds is not null and not coalesce(p.board_mismatch,false)
 ), judged as (
  select d.*,case when d.source_assisted<>d.participant_assisted then d.mine=d.participant_assisted
    else case when d.mine then d.source_seconds<d.participant_seconds else d.participant_seconds<d.source_seconds end end as won
  from played d
  where lumen_commands.voyager_human(d.opponent)
 ), counted as (
  select 'won' as what,opponent,grid,min(completed_at) as at from judged where won group by opponent,grid
  union all select 'sent',opponent,grid,min(completed_at) from judged where mine group by opponent,grid
 ), capped as (
  select what,row_number() over(partition by what,opponent,(at at time zone 'Europe/Paris')::date order by at,grid) as n from counted
 )
 select (count(*) filter(where what='won' and n<=3))::integer,(count(*) filter(where what='sent' and n<=3))::integer from capped
$$;

-- Every fact behind the levels, from the existing authorities. Mastery: the #728 contract
-- (all quests completed, every badge of store_settings), on the whole catalogue (#974 groups).
create or replace function lumen_commands.voyager_metrics(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with want as (select jsonb_object_agg(k,true) as badges from lumen_commands.store_settings s cross join lateral unnest(s.badge_keys) k where s.singleton),
 legacy as materialized (select l.projection from lumen_commands.legacy_authority l where l.user_id=p_user),
 old_solved as (select e.key,true as completed from legacy l cross join lateral jsonb_each(case when jsonb_typeof(l.projection->'solved')='object' then l.projection->'solved' else '{}' end) e
   where e.value not in ('null'::jsonb,'false'::jsonb,'0'::jsonb)),
 old_badges as (select e.key from legacy l cross join want w cross join lateral jsonb_each(case when jsonb_typeof(l.projection->'performances')='object' then l.projection->'performances' else '{}' end) e
   where case when jsonb_typeof(e.value->'version')='number' then (e.value->>'version')::numeric>=2 end and e.value->'badges' @> w.badges),
 recent as materialized (select r.quest_id,
   (r.projection->'solved' is not null and r.projection->'solved' not in ('null'::jsonb,'false'::jsonb,'0'::jsonb)) or r.projection ? 'runPerformance' as completed,
   coalesce(r.projection->'badges' @> w.badges,false) as badges
  from lumen_commands.quest_run_authority r cross join want w where r.user_id=p_user),
 quests as materialized (
  select g.constellation_id,g.adventure_id,lumen_commands.chapter_of_adventure(g.adventure_id) as chapter_id,
   case when q.legacy_index is not null then o.completed else r.completed end is true as completed,
   case when q.legacy_index is not null then b.key is not null else r.badges end is true as badges
  from lumen_commands.ranking_groups g join lumen_commands.quest_rules q on q.quest_id=g.quest_id
  left join old_solved o on o.key=q.legacy_index::text left join old_badges b on b.key=q.legacy_index::text
  left join recent r on r.quest_id=g.quest_id),
 constellations as (select count(*) as n from (select 1 from quests group by constellation_id having bool_and(completed)) x),
 adventures as (select count(*) as done,count(*) filter(where mastered) as mastered from (select bool_and(completed and badges) as mastered from quests group by adventure_id having bool_and(completed)) x),
 chapters as (select count(*) as n from (select 1 from quests where chapter_id is not null group by chapter_id having bool_and(completed and badges)) x),
 -- Official ranks, frozen by the finalizer (shared places kept), among three human accounts or more.
 places as (select count(*) filter(where s.general_rank<=3) as podiums,count(*) filter(where s.general_rank=1) as firsts
  from lumen_commands.daily_standings s join lumen_commands.daily_finalized f on f.day=s.day
  where s.user_id=p_user and s.general_rank<=3 and (select count(*) from lumen_commands.daily_standings h
   where h.day=s.day and h.general_rank is not null and lumen_commands.voyager_human(h.user_id))>=3),
 -- Official attempts only: a catch-up is played after the day closed.
 runs as (select r.day,r.day-(row_number() over(order by r.day))::integer as island from lumen_commands.daily_runs r
  where r.user_id=p_user and r.status='completed' and not r.catchup),
 islands as (select count(*)::integer as n,max(day) as last from runs group by island)
 select jsonb_build_object(
  'quests',(select count(*) from quests where completed),
  'masteredQuests',(select count(*) from quests where completed and badges),
  'constellations',(select n from constellations),
  'adventures',(select done from adventures),'masteredAdventures',(select mastered from adventures),
  'masteredChapters',(select n from chapters),
  'podiums',(select podiums from places),'firstPlaces',(select firsts from places),
  'duelWins',d.wins,'duelsLaunched',d.launched,
  'dailyStreak',coalesce((select max(n) from islands),0),
  'currentStreak',coalesce((select n from islands where last>=lumen_commands.daily_today()-1 order by last desc limit 1),0),
  'referrals',(select count(*) from lumen_commands.voyager_referrals r where r.sponsor=p_user and r.qualified_at is not null))
 from lumen_commands.voyager_duels(p_user) d
$$;

-- My voyage. Adds the levels reached since the last call and never removes one. `fresh` is
-- given once, to one device; the first call catches up silently.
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
  where r.sponsor=me and r.qualified_at is null and lumen_commands.voyager_human(r.invitee)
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
 return jsonb_build_object('v',1,'active',true,'xp',v_xp,'metrics',m-'currentStreak',
  'streak',jsonb_build_object('current',(m->>'currentStreak')::integer),
  'steps',(select jsonb_agg(jsonb_build_object('id',g.step_id,'at',g.earned_at)) from lumen_commands.voyager_grants g where g.user_id=me),
  'fresh',case when v_first then '[]'::jsonb else v_fresh end,
  'look',(select jsonb_build_object('guardian',l.guardian,'frame',l.frame,'halo',l.halo,'title',l.title) from lumen_commands.voyager_looks l where l.user_id=me));
end $$;

-- Equip what is unlocked, and nothing else.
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
 insert into lumen_commands.voyager_looks as l(user_id,guardian,frame,halo,title) values(me,p_guardian,p_frame,p_halo,p_title)
  on conflict(user_id) do update set guardian=excluded.guardian,frame=excluded.frame,halo=excluded.halo,title=excluded.title,updated_at=clock_timestamp();
 return jsonb_build_object('guardian',p_guardian,'frame',p_frame,'halo',p_halo,'title',p_title);
end $$;

-- Public appearance of names already shown in a ranking. The reader and the player read must
-- both be eligible: during the pilot nobody sees the pilot's appearance, not even by this call.
create or replace function public.lumen_voyager_looks(p_nicknames text[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not lumen_commands.voyager_active(auth.uid()) then return '[]'::jsonb;end if;
 if coalesce(cardinality(p_nicknames),0)>60 then raise exception using errcode='22023',message='too_many_names';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('nickname',btrim(p.nickname),'guardian',l.guardian,'frame',l.frame,'halo',l.halo,
   'grade',(select s.step_id from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id) where g.user_id=p.user_id and s.kind='grade' order by s.position desc limit 1),
   'title',(select s.step_id from lumen_commands.voyager_grants g join lumen_commands.voyager_steps s using(step_id) where g.user_id=p.user_id and s.kind='title' and s.track=l.title order by s.level desc limit 1)))
  from lumen.profiles p join lumen_commands.voyager_looks l on l.user_id=p.user_id
  where p.nickname_ready and lower(btrim(p.nickname)) in (select lower(btrim(n)) from unnest(p_nicknames) n)
   and lumen_commands.voyager_active(p.user_id)),'[]'::jsonb);
end $$;

-- My invitation code: made on the first share, opaque, never a name or an address.
create or replace function public.lumen_voyager_invite(p_expected_user_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or me is distinct from p_expected_user_id then raise exception using errcode='42501',message='account mismatch';end if;
 if not lumen_commands.voyager_active(me) then raise exception using errcode='42501',message='voyager_unavailable';end if;
 insert into lumen_commands.voyager_invites(user_id,code) values(me,substr(replace(gen_random_uuid()::text,'-',''),1,12)) on conflict(user_id) do nothing;
 return (select i.code from lumen_commands.voyager_invites i where i.user_id=me);
end $$;
-- A new player (less than 48 hours, as #1507) arrived through that link. Says nothing back:
-- neither whether the code exists nor whom it belongs to. At most 100 kept per sponsor.
create or replace function public.lumen_voyager_referral(p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();v_sponsor uuid;
begin
 if me is null or p_code is null or p_code !~ '^[a-z0-9]{12}$' then return;end if;
 select i.user_id into v_sponsor from lumen_commands.voyager_invites i where i.code=p_code;
 if v_sponsor is null or v_sponsor=me or not lumen_commands.voyager_active(v_sponsor) then return;end if;
 if not exists(select 1 from auth.users u where u.id=me and u.created_at>clock_timestamp()-interval '48 hours')
  or exists(select 1 from lumen.internal_capabilities c where c.user_id=me)
  or exists(select 1 from lumen_commands.guest_merges g where g.guest=me or g.account=me and g.guest=v_sponsor)
  or (select count(*) from lumen_commands.voyager_referrals r where r.sponsor=v_sponsor)>=100 then return;end if;
 insert into lumen_commands.voyager_referrals(invitee,sponsor) values(me,v_sponsor) on conflict do nothing;
end $$;
-- The guest becomes an account: the referral follows a new account, and ends with an older one.
create or replace function lumen_commands.voyager_follow_merge() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 begin
  insert into lumen_commands.voyager_referrals(invitee,sponsor,received_at)
   select new.account,r.sponsor,r.received_at from lumen_commands.voyager_referrals r join auth.users g on g.id=new.guest join auth.users a on a.id=new.account
   where r.invitee=new.guest and r.sponsor<>new.account and a.created_at>=g.created_at on conflict do nothing;
  delete from lumen_commands.voyager_referrals r where r.invitee=new.guest;
 exception when others then raise warning 'voyager_follow_merge: %',sqlstate;
 end;
 return null;
end $$;
drop trigger if exists voyager_follow_merge on lumen_commands.guest_merges;
create trigger voyager_follow_merge after insert on lumen_commands.guest_merges
 for each row execute function lumen_commands.voyager_follow_merge();

-- Cockpit: read and change the mode. The pilot is the administrator's own account or one exact
-- nickname, resolved once to its identifier. Two administrators cannot cross their changes:
-- the mode shown on screen must still be the current one.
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
   'customized',(select count(*) from lumen_commands.voyager_looks l where (l.guardian,l.frame,l.halo)<>('glow','plain','none') or l.title is not null),
   'grades',coalesce((select jsonb_object_agg(x.track,x.n) from (select t.track,count(*) as n from (select distinct on(g.user_id) s.track from lumen_commands.voyager_grants g
     join lumen_commands.voyager_steps s using(step_id) where s.kind='grade' order by g.user_id,s.position desc) t group by t.track) x),'{}'::jsonb),
   'titles',coalesce((select jsonb_object_agg(x.track,x.n) from (select s.track,count(distinct g.user_id) as n from lumen_commands.voyager_grants g
     join lumen_commands.voyager_steps s using(step_id) where s.kind='title' group by s.track) x),'{}'::jsonb),
   'referrals',(select jsonb_build_object('received',count(*),'qualified',count(qualified_at)) from lumen_commands.voyager_referrals)));
end $$;

revoke all on function lumen_commands.voyager_human(uuid),lumen_commands.voyager_active(uuid),lumen_commands.voyager_duels(uuid),lumen_commands.voyager_metrics(uuid),
 lumen_commands.voyager_follow_merge() from public,anon,authenticated,service_role;
revoke all on function public.lumen_voyager(uuid),public.lumen_voyager_equip(uuid,text,text,text,text),public.lumen_voyager_looks(text[]),public.lumen_voyager_invite(uuid),
 public.lumen_voyager_referral(text),public.lumen_admin_voyager(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.lumen_voyager(uuid),public.lumen_voyager_equip(uuid,text,text,text,text),public.lumen_voyager_looks(text[]),public.lumen_voyager_invite(uuid),
 public.lumen_voyager_referral(text),public.lumen_admin_voyager(uuid,text,text,text,text,text) to authenticated;

-- Erasure and export. An erased sponsor leaves no trace in others' rows; an erased pilot
-- account switches the pilot off.
create or replace function lumen_commands.voyager_forget_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from lumen_commands.voyager_referrals where sponsor=old.user_id;
 update lumen_commands.voyager_control set pilot_user=null,mode=case when mode='pilot' then 'off' else mode end,changed_at=clock_timestamp() where pilot_user=old.user_id;
 update lumen_commands.voyager_control_audit set actor=null where actor=old.user_id;
 return old;
end $$;
revoke all on function lumen_commands.voyager_forget_profile() from public,anon,authenticated,service_role;
drop trigger if exists voyager_forget_profile on lumen.profiles;
create trigger voyager_forget_profile after delete on lumen.profiles for each row execute function lumen_commands.voyager_forget_profile();
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_voyager_1585()') is null then
  alter function lumen_privacy.policy() rename to policy_before_voyager_1585;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_voyager_1585()
 union all values
  ('lumen_commands','voyager_control',null::text,null::text,null::text,'retain-rule'),
  ('lumen_commands','voyager_control_audit',null,null,null,'retain-rule'),
  ('lumen_commands','voyager_steps',null,null,null,'retain-rule'),
  ('lumen_commands','voyager_items',null,null,null,'retain-rule'),
  ('lumen_commands','voyager_grants','user_id',null,null,'delete'),
  ('lumen_commands','voyager_looks','user_id',null,null,'delete'),
  ('lumen_commands','voyager_invites','user_id',null,null,'delete'),
  ('lumen_commands','voyager_referrals','invitee',null,null,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_voyager_1585() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;
