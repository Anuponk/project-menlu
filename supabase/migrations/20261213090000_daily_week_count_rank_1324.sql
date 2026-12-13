-- #1324 : classement hebdomadaire des Défis dès le premier défi officiel terminé.
-- « Plus de défis terminés d'abord. À nombre égal, le meilleur temps cumulé gagne. »
-- Migration additive et rejouable : aucune table créée ni modifiée, aucune ligne
-- réécrite. Cinq fonctions de #1101 sont remplacées et une fonction de date est
-- ajoutée. Les semaines déjà figées gardent leurs rangs ; une semaine commencée sous
-- l'ancienne règle (tous les défis ouverts terminés) la garde jusqu'à sa clôture.
-- Voir docs/DAILY_CHALLENGE.md « Classé dès le premier défi (#1324) ».
begin;

-- 1. Bascule à une frontière de semaine ---------------------------------------------
-- Première semaine classée selon la nouvelle règle : le lundi qui suit l'application
-- de cette migration. Une ré-application garde la date déjà installée : une semaine
-- n'est jamais classée selon deux règles.
do $install$
declare start date;
begin
 if to_regprocedure('lumen_commands.daily_week_count_start()') is not null then
  execute 'select lumen_commands.daily_week_count_start()' into start;
 end if;
 start:=coalesce(start,lumen_commands.daily_monday(lumen_commands.daily_today())+7);
 execute format(
  'create or replace function lumen_commands.daily_week_count_start() returns date '
  'language sql immutable set search_path='''' as $body$select date %L$body$',start);
end $install$;
create or replace function lumen_commands.daily_week_counted(p_monday date) returns boolean
language sql stable set search_path='' as $$select p_monday>=lumen_commands.daily_week_count_start()$$;

-- 2. Totaux ------------------------------------------------------------------------
-- Une ligne par joueur classable : somme des chronos officiels (pénalités comprises)
-- et nombre de défis officiels terminés avant la clôture, un seul par jour (clé
-- user_id, day), rattrapages compris. Ancienne règle : tous les défis ouverts.
-- Nouvelle règle : au moins un. Un jour manqué, abandonné ou en cours n'ajoute rien.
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
 having b.required>0 and (count(*)=b.required or lumen_commands.daily_week_counted(p_monday))
$$;

-- Nombre de défis officiels comptés d'un joueur dans une semaine close. Les lignes
-- d'une semaine close ne changent plus : ce nombre se relit sans être stocké.
create or replace function lumen_commands.daily_week_completed(p_user uuid,p_monday date) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from lumen_commands.daily_runs r
 where r.user_id=p_user and r.day between p_monday and p_monday+6 and r.status='completed'
  and r.score is not null and r.finished_at<lumen_commands.daily_week_closes_at(p_monday)
$$;

-- 3. Clôture ------------------------------------------------------------------------
-- Même gel unique que #1101. Tri : défis terminés décroissant, puis temps cumulé
-- croissant ; égalité exacte = même rang. Sous l'ancienne règle tous les joueurs
-- retenus ont le même nombre de défis : l'ordre est alors celui du temps seul.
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
  select t.user_id,t.seconds,t.completed,coalesce(m.participating,false) and coalesce(p.nickname_ready,false) as ranked
  from lumen_commands.daily_week_chrono_totals(p_monday) t
  left join lumen_commands.ranking_members m on m.user_id=t.user_id
  left join lumen.profiles p on p.user_id=t.user_id
 ), placed as (
  select *,rank() over(partition by ranked order by completed desc,seconds) as place,count(*) over(partition by ranked) as total from totals
 )
 insert into lumen_commands.daily_week_chrono_standings(monday,user_id,seconds,general_rank,general_total)
 select p_monday,user_id,seconds,case when ranked then place::integer end,case when ranked then total::integer else 0 end from placed
 on conflict(user_id,monday) do nothing;
 insert into lumen_commands.daily_week_chrono_friends(monday,user_id,member_id,place,total)
 select p_monday,owner.user_id,member.user_id,
  rank() over(partition by owner.user_id
   order by lumen_commands.daily_week_completed(member.user_id,p_monday) desc,member.seconds)::integer,
  count(*) over(partition by owner.user_id)::integer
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

-- 4. Page du classement ---------------------------------------------------------------
-- Même contrat que #1101, complété par ligne : « completed » (défis comptés) et
-- « required » (défis ouverts, sept après la clôture), et par page : « rule »
-- (« count » = nouvelle règle, « all » = ancienne). L'ordre des pages suit le rang.
create or replace function lumen_commands.daily_week_chrono_page(p_user uuid,p_monday date,p_scope text,p_offset integer,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare frozen boolean;closed boolean;open_days integer;result jsonb;
begin
 frozen:=exists(select 1 from lumen_commands.daily_week_chrono_finalized where monday=p_monday);
 closed:=clock_timestamp()>=lumen_commands.daily_week_closes_at(p_monday);
 open_days:=case when closed or frozen then 7 else greatest(0,least(7,lumen_commands.daily_today()-p_monday+1)) end;
 with live as (
  select t.user_id,t.seconds,t.completed,coalesce(m.participating,false) and coalesce(p.nickname_ready,false) as ranked
  from lumen_commands.daily_week_chrono_totals(p_monday) t
  left join lumen_commands.ranking_members m on m.user_id=t.user_id
  left join lumen.profiles p on p.user_id=t.user_id
  where not frozen
 ), source as (
  select s.user_id,s.seconds,lumen_commands.daily_week_completed(s.user_id,p_monday) as completed,
   case when p_scope='general' then s.general_rank else c.place end as place,
   (p_scope='general' and s.general_rank is not null) or (p_scope='friends' and c.place is not null) as shown
  from lumen_commands.daily_week_chrono_standings s
  left join lumen_commands.daily_week_chrono_friends c on c.monday=s.monday and c.member_id=s.user_id and c.user_id=p_user
  where frozen and s.monday=p_monday
  union all
  select l.user_id,l.seconds,l.completed,null::integer,
   (p_scope='general' and l.ranked) or (p_scope='friends' and (l.user_id=p_user or (l.ranked and exists(
    select 1 from lumen.social_friend_edges e where e.user_id=p_user and e.friend_user_id=l.user_id and e.state='friends'))))
  from live l
 ), visible as (
  select s.user_id,s.seconds,s.completed,s.place,btrim(p.nickname) as nickname
  from source s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
  left join lumen_commands.ranking_members m on m.user_id=s.user_id
  where s.shown and (s.user_id=p_user or coalesce(m.participating,false)) and not coalesce(p.ranking_opted_out,false)
 ), ranked as (
  select nickname,null::integer as points,seconds::integer as score,null::integer as quests,user_id=p_user as mine,false as virtual,
   coalesce(place,(rank() over(order by completed desc,seconds))::integer) as place,
   row_number() over(order by coalesce(place,0),completed desc,seconds,nickname collate "C") as position,
   completed,open_days as required
  from visible
 )
 select jsonb_build_object('kind','week','scope',p_scope,'scoringVersion',2,'scoring','chrono',
   'rule',case when lumen_commands.daily_week_counted(p_monday) then 'count' else 'all' end,'required',open_days,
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

-- 5. Ma semaine -----------------------------------------------------------------------
-- Identique à #1101, plus « ranking_rule » : l'interface sait qu'un 6/7 est classé.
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
  if r.status='completed' and r.score is not null and r.finished_at<closes then counted:=counted+1;end if;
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
  'ranking_rule',case when not chrono then null when lumen_commands.daily_week_counted(monday) then 'count' else 'all' end,
  'closes_at',closes,'closed',closed,'premium',premium,'required',required,'completed',counted,'server_now',clock_timestamp());
end $$;

-- 6. Pop-up de clôture ------------------------------------------------------------------
-- Podium figé, complété par le nombre de défis comptés et par la règle de la semaine.
create or replace function lumen_commands.daily_week_closure_board(p_user uuid,p_monday date) returns jsonb
language sql stable security definer set search_path='' as $$
 with visible as (
  select s.user_id,s.seconds,s.general_rank,btrim(p.nickname) as nickname
  from lumen_commands.daily_week_chrono_standings s join lumen.profiles p on p.user_id=s.user_id and p.nickname_ready
  join lumen_commands.ranking_members m on m.user_id=s.user_id and m.participating
  where s.monday=p_monday and s.general_rank is not null and not coalesce(p.ranking_opted_out,false)
 ), mine as (select * from lumen_commands.daily_week_chrono_standings where monday=p_monday and user_id=p_user)
 select jsonb_build_object('monday',p_monday,'final',true,'scoring','chrono',
  'rule',case when lumen_commands.daily_week_counted(p_monday) then 'count' else 'all' end,
  'participants',(select count(*) from visible),
  'top',coalesce((select jsonb_agg(jsonb_build_object('rank',general_rank,'nickname',nickname,'score',seconds,
     'completed',lumen_commands.daily_week_completed(user_id,p_monday),'mine',user_id=p_user)
    order by general_rank,nickname collate "C") from (select * from visible order by general_rank,nickname collate "C" limit 3) x),'[]'::jsonb),
  'me',(select jsonb_build_object('rank',general_rank,'score',seconds,
   'completed',lumen_commands.daily_week_completed(user_id,p_monday)) from mine))
$$;

-- 7. Droits -----------------------------------------------------------------------------
revoke all on function lumen_commands.daily_week_count_start(),lumen_commands.daily_week_counted(date),
 lumen_commands.daily_week_completed(uuid,date),lumen_commands.daily_week_chrono_totals(date),
 lumen_commands.daily_week_chrono_finalize(date),lumen_commands.daily_week_chrono_page(uuid,date,text,integer,integer),
 lumen_commands.daily_week_closure_board(uuid,date) from public,anon,authenticated,service_role;
revoke all on function public.lumen_daily_week(date) from public,anon;
grant execute on function public.lumen_daily_week(date) to authenticated;

commit;
