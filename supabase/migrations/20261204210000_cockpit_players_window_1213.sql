-- #1213 · Cockpit Central, « Joueurs » : la liste peut se limiter aux comptes qui ont
-- joué sur la période, les périodes prédéfinies deviennent glissantes (« 1 jour » = les
-- dernières 24 heures, jusqu'à maintenant) et un compte interne marqué « real_player »
-- reste visible comme un joueur. Lecture seule ; aucune table ni colonne ajoutée.
-- Les deux fonctions sont remplacées par une signature qui ajoute p_active et p_live,
-- tous deux à false par défaut : un écran resté en cache obtient la réponse d'avant.
begin;

drop function if exists public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean);
drop function if exists lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean);

create or replace function lumen_cockpit.players(
  p_actor uuid,p_from date,p_until date,p_query text,p_plan text,p_order text,p_offset integer,p_target uuid,p_internal boolean,
  p_active boolean,p_live boolean
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; today date := (now() at time zone 'Europe/Paris')::date;
  v_from timestamptz; v_until timestamptz;
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_offset is null or p_offset not between 0 and 10000 or length(coalesce(p_query,''))>100
     or p_internal is null or p_active is null or p_live is null or p_plan is null or p_plan not in ('all','free','premium','grant')
     or p_order is null or p_order not in ('recent','name','newest','plan','activity') then
    raise invalid_parameter_value using message='invalid player filter'; end if;
  -- A live window ends now and covers as many 24-hour days as the closed period asked.
  -- A closed window keeps whole Paris days, as before.
  v_until := case when p_live then now() else p_until::timestamp at time zone 'Europe/Paris' end;
  v_from := case when p_live then now() - make_interval(days => p_until - p_from)
    else p_from::timestamp at time zone 'Europe/Paris' end;

  with active as materialized (
    -- Played in the window: a campaign attempt begun, or a daily challenge started.
    select r.player from lumen_cockpit.campaign(
      (v_from at time zone 'Europe/Paris')::date,
      case when p_live then today + 1 else p_until end, null, true) r
    where p_active and r.started >= v_from and r.started < v_until
    union
    select d.user_id from lumen_commands.daily_runs d
    where p_active and d.started_at >= v_from and d.started_at < v_until
  ), accounts as materialized (
    select lu.user_id,p.nickname,u.email::text email,u.created_at,lu.last_seen_at,
           lumen_commands.premium_status(lu.user_id) as premium,
           exists(select 1 from lumen_commands.premium_grants g where g.user_id=lu.user_id and g.revoked_at is null) as granted
    from lumen.users lu join auth.users u on u.id=lu.user_id
    left join lumen.profiles p on p.user_id=lu.user_id
    where (p_target is null or p_target=lu.user_id)
      -- An account holding a capability is internal, unless marked as a real player.
      and (p_target is not null or p_internal
        or not exists(select 1 from lumen.internal_capabilities c where c.user_id=lu.user_id)
        or exists(select 1 from lumen.internal_capabilities c where c.user_id=lu.user_id and c.capability='real_player'))
      and (p_target is not null or not p_active or lu.user_id in (select a.player from active a))
      and (coalesce(btrim(p_query),'')='' or position(lower(btrim(p_query)) in lower(coalesce(p.nickname,'')))>0
        or position(lower(btrim(p_query)) in lower(coalesce(u.email::text,'')))>0 or lu.user_id::text=btrim(p_query))
  ), filtered as (
    select * from accounts a where p_plan='all' or p_plan='grant' and granted
      or p_plan='premium' and premium->>'active'='true' or p_plan='free' and premium->>'active'='false'
  ), selected as materialized (
    select a.* from filtered a
    order by case when p_order='name' then lower(a.nickname) end nulls last,
      case when p_order='newest' then a.created_at end desc nulls last,
      case when p_order='plan' then (a.premium->>'active')::boolean end desc,
      case when p_order='activity' then a.last_seen_at end desc nulls last,
      a.last_seen_at desc nulls last,a.user_id
    offset p_offset limit 26
  ), page as (
    select * from selected limit 25
  ), details as (
    select a.*, facts.data as activity,
      case when p_target is not null then
        jsonb_build_object(
          'days',facts.days,'lastQuest',facts.last_quest,
          'progression',(select count(*) from (
            select q.quest_id from lumen_commands.quest_run_authority q
            where q.user_id=a.user_id and q.projection->>'solved'='true'
            union
            select q.quest_id from lumen.progress p join lumen_commands.quest_rules q on q.legacy_index=p.puzzle_id
            where p.user_id=a.user_id
          ) solved),
          'dailyStarts',(select count(*) from lumen_commands.daily_runs d where d.user_id=a.user_id
            and case when p_live then d.started_at>=v_from and d.started_at<v_until else d.day>=p_from and d.day<p_until end),
          'dailyAbandoned',(select count(*) from lumen_commands.daily_runs d where d.user_id=a.user_id and d.status='abandoned'
            and case when p_live then d.started_at>=v_from and d.started_at<v_until else d.day>=p_from and d.day<p_until end),
          'commerce',(select coalesce(jsonb_object_agg(c.type,c.n),'{}'::jsonb) from (
            select m.type,count(*) n from lumen_commands.commerce_events m where m.user_id=a.user_id
              and m.occurred_at>=v_from and m.occurred_at<v_until
            group by m.type) c))
      end as detail
    from page a
    cross join lateral (
      with history as materialized (
        select * from lumen_cockpit.campaign(least(p_from,today-30),greatest(p_until,today+1),a.user_id,true)
      ), chosen as (
        select * from history r where r.started>=v_from and r.started<v_until
      )
      select jsonb_build_object(
        'played',(select count(*) from chosen),
        'wins',(select count(*) from chosen where has_win),
        'replays',(select count(*) from chosen where replay),
        'knownReplay',(select count(replay) from chosen),
        'distinct',(select count(distinct quest) from chosen where has_win),
        'minutes',(select round(sum(seconds)::numeric/60,1) from chosen),
        'minutes7',(select round(sum(seconds)::numeric/60,1) from history where day>=today-7 and day<today),
        'minutes30',(select round(sum(seconds)::numeric/60,1) from history where day>=today-30 and day<today),
        'badges',(select sum(badges) from chosen),
        'hints',(select sum(hints) from chosen),
        'errors',(select sum(errors) from chosen),
        'last',(select max(started) from history)) data,
        (select r.quest from history r order by r.started desc,r.quest limit 1) last_quest,
        (select jsonb_agg(jsonb_build_object('day',g.day,'minutes',g.minutes) order by g.day)
         from (select d.day,round(sum(r.seconds)::numeric/60,1) minutes
           from (select today-i as day from generate_series(0,6) i) d
           left join history r using(day) group by d.day) g) days
    ) facts
  )
  select jsonb_build_object(
    'dataStart',(select (min(r.issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs r),
    'canWritePremium',lumen_commands.has_capability(p_actor,'premium_grants_write'),
    'window',jsonb_build_object('from',v_from,'until',v_until,'live',p_live,'active',p_active),
    'hasMore',(select count(*)>25 from selected),
    'rows',coalesce((select jsonb_agg(to_jsonb(d)) from details d),'[]'::jsonb)
  ) into result;
  return result;
end $$;


create or replace function public.lumen_admin_cockpit_players(
  p_actor uuid,p_from date,p_until date,p_query text default null,p_plan text default 'all',
  p_order text default 'recent',p_offset integer default 0,p_target uuid default null,p_internal boolean default false,
  p_active boolean default false,p_live boolean default false
) returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.players(p_actor,p_from,p_until,p_query,p_plan,p_order,p_offset,p_target,p_internal,p_active,p_live)
$$;
revoke all on function lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean),
  public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean),
  public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
