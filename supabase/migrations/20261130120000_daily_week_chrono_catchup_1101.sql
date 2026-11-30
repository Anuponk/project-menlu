-- #1101 (commentaire 7288338596) : classement hebdomadaire des Défis au chrono,
-- rattrapage Premium et pop-up de clôture. Migration additive et rejouable :
-- deux colonnes ajoutées avec valeur par défaut, trois tables nouvelles, des
-- fonctions nouvelles ou remplacées. Aucune ligne existante n'est supprimée ni
-- réécrite ; les tables à points de #1015 restent intactes (semaines historiques).
-- Voir docs/DAILY_CHALLENGE.md « Semaine au chrono et rattrapage (#1101) ».
begin;

-- 1. Données ------------------------------------------------------------------
-- Une tentative officielle rattrapée garde la ligne unique (user_id, day).
alter table lumen_commands.daily_runs add column if not exists catchup boolean not null default false;
-- Filigrane du pop-up de clôture, par compte (tous appareils).
alter table lumen_commands.daily_recap_seen add column if not exists closure_monday date;

create table if not exists lumen_commands.daily_week_chrono_finalized(
 monday date primary key, finalized_at timestamptz not null default now()
);
create table if not exists lumen_commands.daily_week_chrono_standings(
 monday date not null, user_id uuid not null references auth.users(id) on delete cascade,
 seconds bigint not null check(seconds>=0),
 general_rank integer check(general_rank>=1), general_total integer not null check(general_total>=0),
 primary key(user_id,monday)
);
create index if not exists daily_week_chrono_standings_monday on lumen_commands.daily_week_chrono_standings(monday,general_rank);
create table if not exists lumen_commands.daily_week_chrono_friends(
 monday date not null, user_id uuid not null references auth.users(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 place integer not null check(place>=1), total integer not null check(total>=1),
 primary key(user_id,monday,member_id)
);
create index if not exists daily_week_chrono_friends_member on lumen_commands.daily_week_chrono_friends(member_id);
alter table lumen_commands.daily_week_chrono_finalized enable row level security;
alter table lumen_commands.daily_week_chrono_standings enable row level security;
alter table lumen_commands.daily_week_chrono_friends enable row level security;
revoke all on lumen_commands.daily_week_chrono_finalized,lumen_commands.daily_week_chrono_standings,
 lumen_commands.daily_week_chrono_friends from public,anon,authenticated,service_role;

-- Même garde d'effacement que #1015 pour la seconde identité d'un groupe d'amis.
drop trigger if exists daily_week_chrono_member_guard on lumen_commands.daily_week_chrono_friends;
create trigger daily_week_chrono_member_guard before insert or update on lumen_commands.daily_week_chrono_friends
 for each row execute function lumen_commands.guard_daily_week_member();
create or replace function lumen_commands.delete_daily_week_chrono_memberships() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from lumen_commands.daily_week_chrono_friends where member_id=old.user_id and monday=old.monday;
 return old;
end $$;
drop trigger if exists daily_week_chrono_memberships_delete on lumen_commands.daily_week_chrono_standings;
create trigger daily_week_chrono_memberships_delete after delete on lumen_commands.daily_week_chrono_standings
 for each row execute function lumen_commands.delete_daily_week_chrono_memberships();
revoke all on function lumen_commands.delete_daily_week_chrono_memberships() from public,anon,authenticated,service_role;

-- 2. Règles de semaine -----------------------------------------------------------
-- Première semaine au chrono. Les semaines antérieures gardent leur classement
-- à points de #1015, déjà publié et figé dans daily_week_standings.
create or replace function lumen_commands.daily_week_chrono_start() returns date
language sql immutable set search_path='' as $$select date '2026-11-30'$$;
create or replace function lumen_commands.daily_monday(p_day date) returns date
language sql immutable set search_path='' as $$select p_day-(extract(isodow from p_day)::integer-1)$$;
-- Clôture : lundi suivant à 0 h, heure de Paris (= clôture du défi du dimanche).
create or replace function lumen_commands.daily_week_closes_at(p_monday date) returns timestamptz
language sql stable set search_path='' as $$select lumen_commands.daily_closes_at(p_monday+6)$$;
-- Rattrapage : compte Premium (ou aperçu QA Premium), modèle commercial actif.
create or replace function lumen_commands.daily_catchup_allowed(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_user is not null and (lumen_commands.has_capability(p_user,'premium_preview') or (
  coalesce(lumen_commands.commerce_setting('premium_enabled'),'false'::jsonb)='true'::jsonb and lumen_commands.is_premium(p_user)))
$$;

-- Totaux d'une semaine depuis les seules tentatives officielles terminées avant
-- la clôture (rattrapages compris). Provisoire : tous les défis déjà ouverts ;
-- après clôture : les sept. Le total est la somme des chronos officiels
-- (pénalités comprises, colonne score).
create or replace function lumen_commands.daily_week_chrono_totals(p_monday date)
returns table(user_id uuid,seconds bigint,completed integer,required integer)
language sql stable security definer set search_path='' as $$
 with bounds as (
  select lumen_commands.daily_week_closes_at(p_monday) as closes,
   case when clock_timestamp()>=lumen_commands.daily_week_closes_at(p_monday) then 7
    else greatest(0,least(7,lumen_commands.daily_today()-p_monday+1)) end as required
 )
 select r.user_id,sum(r.score)::bigint,count(*)::integer,b.required
 from lumen_commands.daily_runs r cross join bounds b
 where r.day between p_monday and p_monday+6 and r.day<p_monday+b.required and r.status='completed'
  and r.score is not null and r.finished_at<b.closes
 group by r.user_id,b.required
 having b.required>0 and count(*)=b.required
$$;

-- Fige une semaine close, une seule fois, sous verrou (même schéma que #1015).
create or replace function lumen_commands.daily_week_chrono_finalize(p_monday date) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if extract(isodow from p_monday)<>1 or p_monday<lumen_commands.daily_week_chrono_start()
  or clock_timestamp()<lumen_commands.daily_week_closes_at(p_monday) then return false;end if;
 if exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=p_monday) then return true;end if;
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily-week-chrono:'||p_monday::text,0));
 if exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=p_monday) then return true;end if;
 -- Un rattrapage non terminé à la clôture est clos sans classement.
 update lumen_commands.daily_runs set status='abandoned',finished_at=coalesce(finished_at,clock_timestamp())
  where catchup and status='started' and day between p_monday and p_monday+6;
 with totals as (
  select t.user_id,t.seconds,coalesce(m.participating,false) and coalesce(p.nickname_ready,false) as ranked
  from lumen_commands.daily_week_chrono_totals(p_monday) t
  left join lumen_commands.ranking_members m on m.user_id=t.user_id
  left join lumen.profiles p on p.user_id=t.user_id
 ), placed as (
  select *,rank() over(partition by ranked order by seconds) as place,count(*) over(partition by ranked) as total from totals
 )
 insert into lumen_commands.daily_week_chrono_standings(monday,user_id,seconds,general_rank,general_total)
 select p_monday,user_id,seconds,case when ranked then place::integer end,case when ranked then total::integer else 0 end from placed
 on conflict(user_id,monday) do nothing;
 insert into lumen_commands.daily_week_chrono_friends(monday,user_id,member_id,place,total)
 select p_monday,owner.user_id,member.user_id,
  rank() over(partition by owner.user_id order by member.seconds)::integer,count(*) over(partition by owner.user_id)::integer
 from lumen_commands.daily_week_chrono_standings owner
 join lumen_commands.daily_week_chrono_standings member on member.monday=owner.monday and
  (member.user_id=owner.user_id or (member.general_rank is not null and exists(
   select 1 from lumen.social_friend_edges e where e.user_id=owner.user_id
    and e.friend_user_id=member.user_id and e.state='friends')))
 where owner.monday=p_monday
 on conflict do nothing;
 insert into lumen_commands.daily_week_chrono_finalized(monday) values(p_monday) on conflict do nothing;
 return true;
end $$;

-- Une page bornée du classement hebdomadaire au chrono (général ou amis).
-- Semaine figée : rangs figés. Sinon : calcul en direct, « provisoire » avant
-- la clôture. Jamais d'erreur pour une liste vide (participants = 0).
create or replace function lumen_commands.daily_week_chrono_page(p_user uuid,p_monday date,p_scope text,p_offset integer,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare frozen boolean;closed boolean;result jsonb;
begin
 frozen:=exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=p_monday);
 closed:=clock_timestamp()>=lumen_commands.daily_week_closes_at(p_monday);
 with live as (
  select t.user_id,t.seconds,coalesce(m.participating,false) and coalesce(p.nickname_ready,false) as ranked
  from lumen_commands.daily_week_chrono_totals(p_monday) t
  left join lumen_commands.ranking_members m on m.user_id=t.user_id
  left join lumen.profiles p on p.user_id=t.user_id
  where not frozen
 ), source as (
  select s.user_id,s.seconds,
   case when p_scope='general' then s.general_rank else c.place end as place,
   (p_scope='general' and s.general_rank is not null) or (p_scope='friends' and c.place is not null) as shown
  from lumen_commands.daily_week_chrono_standings s
  left join lumen_commands.daily_week_chrono_friends c on c.monday=s.monday and c.member_id=s.user_id and c.user_id=p_user
  where frozen and s.monday=p_monday
  union all
  select l.user_id,l.seconds,null::integer,
   (p_scope='general' and l.ranked) or (p_scope='friends' and (l.user_id=p_user or (l.ranked and exists(
    select 1 from lumen.social_friend_edges e where e.user_id=p_user and e.friend_user_id=l.user_id and e.state='friends'))))
  from live l
 ), visible as (
  select s.user_id,s.seconds,s.place,btrim(p.nickname) as nickname
  from source s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
  left join lumen_commands.ranking_members m on m.user_id=s.user_id
  where s.shown and (s.user_id=p_user or coalesce(m.participating,false)) and not coalesce(p.ranking_opted_out,false)
 ), ranked as (
  select nickname,null::integer as points,seconds::integer as score,null::integer as quests,user_id=p_user as mine,false as virtual,
   coalesce(place,(rank() over(order by seconds))::integer) as place,
   row_number() over(order by coalesce(place,0),seconds,nickname collate "C") as position
  from visible
 )
 select jsonb_build_object('kind','week','scope',p_scope,'scoringVersion',2,'scoring','chrono',
   'monday',p_monday,'final',frozen or closed,'provisional',not closed,
   'participants',(select count(*) from ranked),
   'realParticipants',(select count(*) from ranked),
   'participating',exists(select 1 from lumen_commands.ranking_members where user_id=p_user and participating),
   'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=p_user),false),
   'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
   'personal',(select to_jsonb(r) from ranked r where mine limit 1),
   'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
   'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
 into result;
 return result;
end $$;

-- 3. Le défi du jour ignore les rattrapages -----------------------------------
-- Le classement quotidien reste celui des joueurs du jour : un rattrapage compte
-- pour la semaine (à la date du défi rattrapé), pas pour le podium du jour.
create or replace function lumen_commands.daily_ranks(p_day date,p_user uuid)
returns table(general_rank integer,general_total integer,friends_rank integer,friends_total integer)
language sql stable security definer set search_path='' as $$
 with done as (
  select r.user_id,r.score,coalesce(m.participating,false) as participating
  from lumen_commands.daily_runs r left join lumen_commands.ranking_members m on m.user_id=r.user_id
  where r.day=p_day and r.status='completed' and not r.catchup
 ), mine as (select score from done where user_id=p_user),
 general as (select * from done where participating),
 friends as (select d.* from done d where d.user_id=p_user or (d.participating and exists(
  select 1 from lumen.social_friend_edges e where e.user_id=p_user and e.friend_user_id=d.user_id and e.state='friends')))
 select
  case when exists(select 1 from general where user_id=p_user) then 1+(select count(*) from general g,mine where g.score<mine.score)::integer end,
  (select count(*) from general)::integer,
  case when exists(select 1 from mine) then 1+(select count(*) from friends f,mine where f.score<mine.score)::integer end,
  (select count(*) from friends)::integer
$$;

create or replace function lumen_commands.daily_finalize(p_day date) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if clock_timestamp()<lumen_commands.daily_closes_at(p_day)+interval '6 hours' then return false;end if;
 if exists(select 1 from lumen_commands.daily_finalized where day=p_day) then return true;end if;
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily-finalize:'||p_day::text,0));
 if exists(select 1 from lumen_commands.daily_finalized where day=p_day) then return true;end if;
 -- Un rattrapage en cours garde sa propre échéance (clôture de la semaine).
 update lumen_commands.daily_runs set status='abandoned',finished_at=coalesce(finished_at,clock_timestamp()) where day=p_day and status='started' and not catchup;
 insert into lumen_commands.daily_standings(user_id,day,general_rank,general_total,friends_rank,friends_total)
  select r.user_id,p_day,x.general_rank,x.general_total,x.friends_rank,x.friends_total
  from lumen_commands.daily_runs r cross join lateral lumen_commands.daily_ranks(p_day,r.user_id) x
  where r.day=p_day and r.status='completed' and not r.catchup
  on conflict(user_id,day) do nothing;
 insert into lumen_commands.daily_finalized(day) values(p_day) on conflict do nothing;
 return true;
end $$;

create or replace function lumen_commands.daily_run_json(r lumen_commands.daily_runs) returns jsonb
language sql stable set search_path='' as $$
 select case when r.user_id is null then null else jsonb_build_object('day',r.day,'operation_id',r.operation_id,'quest_id',r.quest_id,'grid_revision',r.grid_revision,
  'status',r.status,'started_at',r.started_at,'finished_at',r.finished_at,'seconds',r.seconds,'score',r.score,
  'penalty',case when r.score is not null then r.score-r.seconds end,'catchup',r.catchup,
  'finish_deadline',case when r.catchup then least(r.started_at+interval '6 hours',lumen_commands.daily_week_closes_at(lumen_commands.daily_monday(r.day)))
   else r.started_at+interval '6 hours' end) end
$$;

create or replace function public.lumen_daily_finish(p_day date,p_operation_id text,p_status text,p_seconds integer,p_hint integer,p_verify integer,p_guided integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();r lumen_commands.daily_runs%rowtype;facts jsonb;s integer;
begin
 if me is null then raise exception using errcode='42501',message='account_required';end if;
 if p_status not in ('completed','abandoned') then raise exception using errcode='22023',message='invalid_status';end if;
 if coalesce(p_hint,-1) not between 0 and 10000 or coalesce(p_verify,-1) not between 0 and 10000 or coalesce(p_guided,-1) not between 0 and 10000
  or coalesce(p_seconds,-1) not between 0 and 86400 then raise exception using errcode='22023',message='invalid_counts';end if;
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily:'||me::text,0));
 select * into r from lumen_commands.daily_runs where user_id=me and day=p_day for update;
 if not found then raise exception using errcode='22023',message='run_not_found';end if;
 if r.operation_id<>p_operation_id then raise exception using errcode='22023',message='operation_mismatch';end if;
 if r.status<>'started' then return lumen_commands.daily_run_json(r)||jsonb_build_object('replayed',true);end if;
 -- Rattrapage : terminer avant la clôture de la semaine (lundi 0 h, Paris).
 if clock_timestamp()>r.started_at+interval '6 hours' or
  (r.catchup and clock_timestamp()>=lumen_commands.daily_week_closes_at(lumen_commands.daily_monday(r.day))) then
  update lumen_commands.daily_runs set status='abandoned',finished_at=clock_timestamp() where user_id=me and day=p_day returning * into r;
  return lumen_commands.daily_run_json(r)||jsonb_build_object('expired',true);
 end if;
 if p_status='abandoned' then
  update lumen_commands.daily_runs set status='abandoned',finished_at=clock_timestamp() where user_id=me and day=p_day returning * into r;
  return lumen_commands.daily_run_json(r);
 end if;
 if p_seconds>extract(epoch from clock_timestamp()-r.started_at)+5 then raise exception using errcode='22023',message='invalid_duration';end if;
 facts:=jsonb_build_object('seconds',p_seconds,'hintUsed',p_hint>0,'assistanceUsed',p_hint+p_verify+p_guided>0,
  'timing',jsonb_build_object('version',1,'gridRevision',r.grid_revision,'helpUses',jsonb_build_object('hint',p_hint,'verify',p_verify,'guided',p_guided)));
 s:=lumen_commands.official_time(facts,r.grid_revision);
 update lumen_commands.daily_runs set status='completed',seconds=p_seconds,hint=p_hint,verify=p_verify,guided=p_guided,score=s,finished_at=clock_timestamp()
  where user_id=me and day=p_day returning * into r;
 return lumen_commands.daily_run_json(r);
end $$;

create or replace function public.lumen_daily_board(p_day date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();d date:=coalesce(p_day,lumen_commands.daily_today());is_final boolean;
 mine lumen_commands.daily_runs%rowtype;st lumen_commands.daily_standings%rowtype;gr integer;gt integer;fr integer;ft integer;g jsonb;f jsonb;
begin
 if d>lumen_commands.daily_today() then raise exception using errcode='22023',message='daily_not_open';end if;
 is_final:=lumen_commands.daily_finalize(d);
 select * into mine from lumen_commands.daily_runs x where x.user_id=me and x.day=d;
 select x.general_rank,x.general_total,x.friends_rank,x.friends_total into gr,gt,fr,ft from lumen_commands.daily_ranks(d,me) x;
 if is_final then
  select * into st from lumen_commands.daily_standings x where x.user_id=me and x.day=d;
  if st.user_id is not null then gr:=st.general_rank;gt:=st.general_total;fr:=st.friends_rank;ft:=st.friends_total;end if;
 end if;
 with done as (
  select r.user_id,r.score,btrim(p.nickname) as nickname,coalesce(m.participating,false) as participating,r.user_id=me as is_me
  from lumen_commands.daily_runs r join lumen.profiles p on p.user_id=r.user_id and p.nickname_ready
  left join lumen_commands.ranking_members m on m.user_id=r.user_id
  where r.day=d and r.status='completed' and not r.catchup
 ), gen as (select *,rank() over(order by score) as place,row_number() over(order by score,nickname collate "C") as pos from done where participating),
 fri as (select *,rank() over(order by score) as place,row_number() over(order by score,nickname collate "C") as pos from done x where x.is_me or (x.participating and exists(
  select 1 from lumen.social_friend_edges e where e.user_id=me and e.friend_user_id=x.user_id and e.state='friends')))
 select coalesce((select jsonb_agg(jsonb_build_object('nickname',nickname,'score',score,'rank',place,'mine',is_me) order by pos) from gen where pos<=3),'[]'),
        coalesce((select jsonb_agg(jsonb_build_object('nickname',nickname,'score',score,'rank',place,'mine',is_me) order by pos) from fri where pos<=3),'[]')
  into g,f;
 return jsonb_build_object('day',d,'final',is_final,'closes_at',lumen_commands.daily_closes_at(d),
  'my_run',lumen_commands.daily_run_json(mine),
  'general',jsonb_build_object('participants',gt,'top',g,'me',case when mine.status='completed' and not mine.catchup then jsonb_build_object('rank',gr,'score',mine.score) end),
  'friends',jsonb_build_object('participants',ft,'top',f,'me',case when mine.status='completed' and not mine.catchup then jsonb_build_object('rank',fr,'score',mine.score) end));
end $$;

-- 4. Rattrapage Premium --------------------------------------------------------
-- Lecture sans effet : la grille d'un jour manqué de la semaine en cours.
-- Ouvrir la grille ne crée rien ; seul lumen_daily_catchup_begin engage l'essai.
create or replace function public.lumen_daily_catchup(p_day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();today date:=lumen_commands.daily_today();p lumen_commands.daily_puzzles%rowtype;r lumen_commands.daily_runs%rowtype;
begin
 if not lumen_commands.daily_catchup_allowed(me) then raise exception using errcode='42501',message='premium_required';end if;
 if p_day is null or p_day>=today or lumen_commands.daily_monday(p_day)<>lumen_commands.daily_monday(today)
  or p_day<lumen_commands.daily_week_chrono_start() then raise exception using errcode='22023',message='catchup_unavailable';end if;
 select * into r from lumen_commands.daily_runs where user_id=me and day=p_day;
 if r.user_id is not null and not (r.catchup and r.status='started') then raise exception using errcode='22023',message='catchup_unavailable';end if;
 select * into p from lumen_commands.daily_puzzles where day=p_day;
 if not found then raise exception using errcode='22023',message='catchup_unavailable';end if;
 return jsonb_build_object('day',p.day,'quest_id',p.quest_id,'grid_revision',p.grid_revision,'catchup',true,
  'closes_at',lumen_commands.daily_week_closes_at(lumen_commands.daily_monday(p_day)),'server_now',clock_timestamp(),
  'run',lumen_commands.daily_run_json(r));
end $$;

-- Premier geste : engage l'unique tentative officielle de ce jour (même ligne
-- au rechargement ou sur un autre appareil). Un jour déjà entamé, terminé ou
-- abandonné renvoie sa ligne existante, sans nouvel essai.
create or replace function public.lumen_daily_catchup_begin(p_day date,p_operation_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();today date:=lumen_commands.daily_today();p lumen_commands.daily_puzzles%rowtype;r lumen_commands.daily_runs%rowtype;closes timestamptz;
begin
 if p_operation_id is null or p_operation_id !~ '^[A-Za-z0-9._-]{1,120}$' then raise exception using errcode='22023',message='invalid_operation';end if;
 if not lumen_commands.daily_catchup_allowed(me) then raise exception using errcode='42501',message='premium_required';end if;
 if p_day is null or p_day>=today or lumen_commands.daily_monday(p_day)<>lumen_commands.daily_monday(today)
  or p_day<lumen_commands.daily_week_chrono_start() then raise exception using errcode='22023',message='catchup_unavailable';end if;
 closes:=lumen_commands.daily_week_closes_at(lumen_commands.daily_monday(p_day));
 if clock_timestamp()>=closes then raise exception using errcode='22023',message='catchup_unavailable';end if;
 select * into p from lumen_commands.daily_puzzles where day=p_day;
 if not found then raise exception using errcode='22023',message='catchup_unavailable';end if;
 perform lumen_commands.ranking_auto(clock_timestamp());
 perform pg_advisory_xact_lock(hashtextextended('lumen-daily:'||me::text,0));
 insert into lumen_commands.daily_runs(user_id,day,operation_id,quest_id,grid_revision,catchup)
  values(me,p_day,p_operation_id,p.quest_id,p.grid_revision,true)
  on conflict(user_id,day) do nothing;
 select * into r from lumen_commands.daily_runs where user_id=me and day=p_day;
 return lumen_commands.daily_run_json(r)||jsonb_build_object('server_now',clock_timestamp(),'closes_at',closes,
  'resumed',r.operation_id<>p_operation_id or r.started_at<clock_timestamp()-interval '2 seconds');
end $$;

-- 5. Ma semaine -----------------------------------------------------------------
-- Ajoute au contrat existant : rattrapage proposé, statut Premium, clôture,
-- règle (chrono ou points historiques) et progression vers le classement.
create or replace function public.lumen_daily_week(p_day date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();today date:=lumen_commands.daily_today();anchor date:=coalesce(p_day,lumen_commands.daily_today());
 monday date;d date;days_json jsonb:='[]';r lumen_commands.daily_runs%rowtype;st lumen_commands.daily_standings%rowtype;
 is_final boolean;gr integer;gt integer;fr integer;ft integer;premium boolean;chrono boolean;closes timestamptz;closed boolean;
 required integer;counted integer:=0;item jsonb;
begin
 if anchor>today then raise exception using errcode='22023',message='daily_not_open';end if;
 monday:=lumen_commands.daily_monday(anchor);
 chrono:=monday>=lumen_commands.daily_week_chrono_start();
 closes:=lumen_commands.daily_week_closes_at(monday);
 closed:=clock_timestamp()>=closes;
 premium:=lumen_commands.daily_catchup_allowed(me);
 required:=case when closed then 7 else greatest(0,least(7,today-monday+1)) end;
 -- Semaine close : fige le classement concerné (chrono, ou points avant le 30/11).
 if closed then
  if chrono then perform lumen_commands.daily_week_chrono_finalize(monday);
  else perform lumen_commands.daily_week_finalize(monday);end if;
 end if;
 for i in 0..6 loop
  d:=monday+i;
  if d>today then days_json:=days_json||jsonb_build_array(jsonb_build_object('day',d,'state','future'));continue;end if;
  is_final:=lumen_commands.daily_finalize(d);
  r:=null;st:=null;gr:=null;gt:=null;fr:=null;ft:=null;
  select * into r from lumen_commands.daily_runs x where x.user_id=me and x.day=d;
  if r.user_id is null then
   days_json:=days_json||jsonb_build_array(jsonb_build_object('day',d,'state','missed','final',is_final,
    'catchup_open',chrono and not closed and d<today));
   continue;
  end if;
  if r.status='completed' and r.finished_at<closes then counted:=counted+1;end if;
  if r.status<>'completed' then
   days_json:=days_json||jsonb_build_array(jsonb_build_object('day',d,'state',r.status,'final',is_final,'run',lumen_commands.daily_run_json(r),
    'catchup_open',r.catchup and r.status='started' and not closed));
   continue;
  end if;
  if not r.catchup then
   if is_final then select * into st from lumen_commands.daily_standings x where x.user_id=me and x.day=d;end if;
   if st.user_id is not null then gr:=st.general_rank;gt:=st.general_total;fr:=st.friends_rank;ft:=st.friends_total;
   else select x.general_rank,x.general_total,x.friends_rank,x.friends_total into gr,gt,fr,ft from lumen_commands.daily_ranks(d,me) x;end if;
  end if;
  days_json:=days_json||jsonb_build_array(jsonb_build_object('day',d,'state','completed','final',st.user_id is not null,'run',lumen_commands.daily_run_json(r),
   'general_rank',gr,'general_total',gt,'friends_rank',fr,'friends_total',ft));
 end loop;
 return jsonb_build_object('monday',monday,'days',days_json,'scoring',case when chrono then 'chrono' else 'points' end,
  'closes_at',closes,'closed',closed,'premium',premium,'required',required,'completed',counted,'server_now',clock_timestamp());
end $$;

-- 6. Classements V2 -------------------------------------------------------------
-- Identique à 20261129120420, sauf : la semaine au chrono (sans erreur pour une
-- semaine en cours ou vide) et les rattrapages exclus du classement du jour.
create or replace function lumen_commands.competition_ranking(
 p_kind text,p_id text,p_grid_revision integer,p_day date,p_scope text,p_offset integer,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); reference integer; d date; result jsonb;
begin
 if u is null then raise insufficient_privilege; end if;
 -- Reuse the existing server authority; never trust the chosen UI or browser claims.
 if public.lumen_ux_v2_access() is distinct from true then
  raise exception using errcode='42501',message='ux_v2_access_required';
 end if;
 if p_kind not in ('adventure','quest','daily','week') or p_kind is null or
    p_scope not in ('general','friends') or p_scope is null or
    p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 50 then
  raise invalid_parameter_value;
 end if;
 if p_kind='adventure' then
  if not exists(select 1 from lumen_commands.ranking_groups where adventure_id=p_id) then raise invalid_parameter_value;end if;
  with totals as (
   select t.user_id,t.points,t.quests,p.nickname
   from lumen_commands.ranking_adventure_totals t join lumen.profiles p using(user_id) join lumen_commands.ranking_members m using(user_id)
   where t.adventure_id=p_id and m.participating and p.nickname_ready and not p.ranking_opted_out
    and (p_scope='general' or t.user_id=u or exists(select 1 from lumen.social_friend_edges e where e.user_id=u and e.friend_user_id=t.user_id and e.state='friends'))
  ), ranked as (
   select nickname,points,quests,null::integer as score,user_id=u as mine,false as virtual,
    rank() over(order by points desc) as place,row_number() over(order by points desc,user_id) as position
   from totals
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='quest' then
  if p_scope<>'general' then raise invalid_parameter_value;end if;
  select ranking_reference_seconds into reference from lumen_commands.quest_rules where quest_id=p_id and grid_revision=p_grid_revision;
  if not found then raise invalid_parameter_value;end if;
  with humans as (
   select s.user_id::text as key,p.nickname,s.score,s.user_id=u as mine,false as virtual
   from lumen_commands.ranking_scores s join lumen_commands.ranking_members m using(user_id) join lumen.profiles p using(user_id)
   where s.quest_id=p_id and s.grid_revision=p_grid_revision and m.participating and p.nickname_ready and not p.ranking_opted_out
  ), ranked as (
   select nickname,score,null::integer as points,null::integer as quests,mine,virtual,
    rank() over(order by score) as place,row_number() over(order by score,key collate "C") as position
   from humans
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='week' then
  perform lumen_commands.daily_caller();
  d:=coalesce(p_day,lumen_commands.daily_today());
  if d>lumen_commands.daily_today() then raise invalid_parameter_value;end if;
  d:=d-(extract(isodow from d)::integer-1);
  if d>=lumen_commands.daily_week_chrono_start() then
   return lumen_commands.daily_week_chrono_page(u,d,p_scope,p_offset,p_limit);
  end if;
  -- Semaines historiques (#1015) : classement à points figé, lecture inchangée.
  if not exists(select 1 from lumen_commands.daily_week_finalized where monday=d) then
   raise exception using errcode='22023',message='ranking_not_final';end if;
  with visible as (
   select s.user_id,p.nickname,s.points,s.seconds as score,
    case when p_scope='general' then s.general_rank else c.place end as place
   from lumen_commands.daily_week_standings s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
   left join lumen_commands.ranking_members m on m.user_id=s.user_id
   left join lumen_commands.daily_week_friends c on c.monday=s.monday and c.member_id=s.user_id and c.user_id=u
   where s.monday=d and ((p_scope='general' and s.general_rank is not null and m.participating)
    or (p_scope='friends' and c.place is not null and (s.user_id=u or m.participating)))
  ), ranked as (
   select nickname,points,score,null::integer as quests,user_id=u as mine,false as virtual,place,
    row_number() over(order by place,nickname collate "C") as position from visible
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,'scoring','points','monday',d,'final',true,'provisional',false,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 else
  perform lumen_commands.daily_caller();
  d:=coalesce(p_day,lumen_commands.daily_today());
  if d>lumen_commands.daily_today() then raise exception using errcode='22023',message='daily_not_open';end if;
  with done as (
   select r.user_id,r.score,btrim(p.nickname) as nickname,coalesce(m.participating,false) as participating,r.user_id=u as is_me,st.general_rank as frozen_general,st.friends_rank as frozen_friends
   from lumen_commands.daily_runs r join lumen.profiles p on p.user_id=r.user_id and p.nickname_ready
   left join lumen_commands.ranking_members m on m.user_id=r.user_id
   left join lumen_commands.daily_standings st on st.user_id=r.user_id and st.day=r.day
    and exists(select 1 from lumen_commands.daily_finalized f where f.day=r.day)
   where r.day=d and r.status='completed' and not r.catchup
  ), visible as (
   select * from done r where (p_scope='general' and participating) or
    (p_scope='friends' and (is_me or (participating and exists(select 1 from lumen.social_friend_edges e where e.user_id=u and e.friend_user_id=r.user_id and e.state='friends'))))
  ), ranked as (
   select nickname,score,null::integer as points,null::integer as quests,is_me as mine,false as virtual,
    case when p_scope='general' and frozen_general is not null then frozen_general
     when p_scope='friends' and is_me and frozen_friends is not null then frozen_friends
     else rank() over(order by score) end as place,row_number() over(order by score,nickname collate "C") as position
   from visible
  )
  select jsonb_build_object('kind',p_kind,'scope',p_scope,'scoringVersion',2,
    'participants',(select count(*) from ranked),
    'realParticipants',(select count(*) from ranked where not virtual),
    'participating',exists(select 1 from lumen_commands.ranking_members where user_id=u and participating),
    'withdrawn',coalesce((select ranking_opted_out from lumen.profiles where user_id=u),false),
    'top',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position<=3),'[]'::jsonb),
    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 end if;
 return result;
end $$;

-- 7. Pop-up de clôture ------------------------------------------------------------
-- Résumé figé d'une semaine close : podium (temps cumulés) et rang personnel.
create or replace function lumen_commands.daily_week_closure_board(p_user uuid,p_monday date) returns jsonb
language sql stable security definer set search_path='' as $$
 with visible as (
  select s.user_id,s.seconds,s.general_rank,btrim(p.nickname) as nickname
  from lumen_commands.daily_week_chrono_standings s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
  join lumen_commands.ranking_members m on m.user_id=s.user_id and m.participating
  where s.monday=p_monday and s.general_rank is not null and not coalesce(p.ranking_opted_out,false)
 ), mine as (select * from lumen_commands.daily_week_chrono_standings where monday=p_monday and user_id=p_user)
 select jsonb_build_object('monday',p_monday,'final',true,'scoring','chrono',
  'participants',(select count(*) from visible),
  'top',coalesce((select jsonb_agg(jsonb_build_object('rank',general_rank,'nickname',nickname,'score',seconds,'mine',user_id=p_user)
    order by general_rank,nickname collate "C") from (select * from visible order by general_rank,nickname collate "C" limit 3) x),'[]'::jsonb),
  'me',(select jsonb_build_object('rank',general_rank,'score',seconds) from mine))
$$;

-- Même filigrane atomique que #1015, complété par le pop-up de clôture : la
-- dernière semaine au chrono close où le joueur a joué, une seule fois par
-- compte. Il remplace le bilan à points de cette semaine et les jours inclus.
create or replace function public.lumen_daily_recap() returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=lumen_commands.daily_caller();today date:=lumen_commands.daily_today();
 last_day date;last_week date;closure_week date;seen lumen_commands.daily_recap_seen%rowtype;board jsonb;
begin
 insert into lumen_commands.daily_recap_seen(user_id) values(me) on conflict do nothing;
 select * into seen from lumen_commands.daily_recap_seen where user_id=me for update;
 select max(lumen_commands.daily_monday(r.day)) into closure_week from lumen_commands.daily_runs r
  where r.user_id=me and r.status='completed' and r.day>=lumen_commands.daily_week_chrono_start()
  and lumen_commands.daily_monday(r.day)<lumen_commands.daily_monday(today);
 if closure_week is not null and (seen.closure_monday is null or seen.closure_monday<closure_week)
  and clock_timestamp()>=lumen_commands.daily_week_closes_at(closure_week)
  and lumen_commands.daily_week_chrono_finalize(closure_week) then
  update lumen_commands.daily_recap_seen set closure_monday=closure_week,
   monday=greatest(coalesce(monday,closure_week),closure_week),day=greatest(coalesce(day,closure_week+6),closure_week+6) where user_id=me;
  return jsonb_build_object('kind','week_closure','day',closure_week,'board',lumen_commands.daily_week_closure_board(me,closure_week));
 end if;
 select max(r.day) into last_day from lumen_commands.daily_runs r where r.user_id=me and r.status='completed'
  and r.day<today and lumen_commands.daily_closes_at(r.day)+interval '6 hours'<=clock_timestamp();
 if last_day is null then return null;end if;
 select max(r.day-(extract(isodow from r.day)::integer-1)) into last_week
  from lumen_commands.daily_runs r where r.user_id=me and r.status='completed' and r.day<=last_day
  and lumen_commands.daily_closes_at(r.day+(7-extract(isodow from r.day)::integer))+interval '6 hours'<=clock_timestamp();
 if last_week is not null and last_week<lumen_commands.daily_week_chrono_start() and (seen.monday is null or seen.monday<last_week) then
  board:=public.lumen_daily_week_board(last_week);
  if (board->>'final')::boolean then
   update lumen_commands.daily_recap_seen set monday=last_week,day=greatest(day,last_week+6) where user_id=me;
   return jsonb_build_object('kind','week','day',last_week,'board',board);
  end if;
 end if;
 if seen.day is null or seen.day<last_day then
  board:=public.lumen_daily_board(last_day);
  update lumen_commands.daily_recap_seen set day=last_day where user_id=me;
  return jsonb_build_object('kind','day','day',last_day,'board',board);
 end if;
 return null;
end $$;

-- 8. Droits ---------------------------------------------------------------------
revoke all on function lumen_commands.daily_week_chrono_start(),lumen_commands.daily_monday(date),
 lumen_commands.daily_week_closes_at(date),lumen_commands.daily_catchup_allowed(uuid),
 lumen_commands.daily_week_chrono_totals(date),lumen_commands.daily_week_chrono_finalize(date),
 lumen_commands.daily_week_chrono_page(uuid,date,text,integer,integer),lumen_commands.daily_week_closure_board(uuid,date),
 lumen_commands.daily_ranks(date,uuid),lumen_commands.daily_finalize(date),lumen_commands.daily_run_json(lumen_commands.daily_runs)
 from public,anon,authenticated,service_role;
revoke all on function public.lumen_daily_catchup(date),public.lumen_daily_catchup_begin(date,text),
 public.lumen_daily_finish(date,text,text,integer,integer,integer,integer),public.lumen_daily_board(date),
 public.lumen_daily_week(date),public.lumen_daily_recap() from public,anon;
grant execute on function public.lumen_daily_catchup(date),public.lumen_daily_catchup_begin(date,text),
 public.lumen_daily_finish(date,text,text,integer,integer,integer,integer),public.lumen_daily_board(date),
 public.lumen_daily_week(date),public.lumen_daily_recap() to authenticated;
revoke all on function lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer) from public,anon,authenticated;
grant execute on function lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer) to authenticated;

-- 9. Effacement : les nouvelles lignes appartiennent au joueur (#1015).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_daily_week_chrono_1101()') is null then
  alter function lumen_privacy.policy() rename to policy_before_daily_week_chrono_1101;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_daily_week_chrono_1101()
 union all values
 ('lumen_commands','daily_week_chrono_finalized',null::text,null::text,null::text,'retain-rule'),
 ('lumen_commands','daily_week_chrono_standings','user_id',null,null,'delete'),
 ('lumen_commands','daily_week_chrono_friends','user_id',null,null,'delete')
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_daily_week_chrono_1101() from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst,'reload schema';
commit;
