-- #1209 · Joueurs 360° : une ligne par compte avec les indicateurs déjà fiables.
-- Lecture seule ; aucune table, colonne, collecte ni signature nouvelle. Seul
-- lumen_cockpit.players est remplacé (même signature que 20261204210000), l'entrée
-- publique et ses droits sont inchangés. Chaque ligne de la page (25 comptes au plus)
-- réutilise les journaux existants : tentatives et reçus (campaign), Défi du jour
-- (daily_runs), boutique et blocages (commerce_events), version Android observée
-- (native_days). Le détail d'un compte ajoute les écrans ouverts (screen_views, #1078),
-- les tentatives comptées par le quota (quota_attempts, Gratuit uniquement) et les
-- tentatives distinctes par quête. Un indicateur dont la source n'existait pas encore
-- sur la fenêtre vaut null (« non mesuré ») et non 0. Audit : docs/ANALYTICS_1209.md.
begin;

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
  ), sources as materialized (
    -- First Paris day of each reused source: before it, a value is « not measured ».
    select (select (min(r.issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs r) campaign,
      (select (min(m.occurred_at) at time zone 'Europe/Paris')::date from lumen_commands.commerce_events m) commerce,
      (select min(d.day) from lumen_commands.daily_runs d) daily,
      (select min(n.day) from lumen_commands.native_days n) native,
      (select min(s.day) from lumen_commands.screen_views s where p_target is not null) screens,
      (select min(q.local_day) from lumen_commands.quota_attempts q where p_target is not null) quota
  ), details as (
    select a.*, facts.data as activity, facts.days,
      jsonb_build_object(
        'started',daily.started,'completed',daily.completed,'abandoned',daily.abandoned) as daily,
      commerce.data as commerce,
      (select n.native_version from lumen_commands.native_days n
        where n.user_id=a.user_id and n.day>=(v_from at time zone 'Europe/Paris')::date
          and n.day<=(v_until at time zone 'Europe/Paris')::date
        order by n.day desc limit 1) as android,
      case when p_target is not null then
        jsonb_build_object(
          'lastQuest',facts.last_quest,'lastResolved',facts.last_resolved,
          'progression',(select count(*) from (
            select q.quest_id from lumen_commands.quest_run_authority q
            where q.user_id=a.user_id and q.projection->>'solved'='true'
            union
            select q.quest_id from lumen.progress p join lumen_commands.quest_rules q on q.legacy_index=p.puzzle_id
            where p.user_id=a.user_id
          ) solved),
          'dailyStarts',daily.started,'dailyAbandoned',daily.abandoned,
          'commerce',commerce.data,
          'quests',facts.quests,
          'screens',(select coalesce(jsonb_object_agg(v.screen,v.n),'{}'::jsonb) from (
            select s.screen,sum(s.views) n from lumen_commands.screen_views s where s.user_id=a.user_id
              and s.day>=(v_from at time zone 'Europe/Paris')::date and s.day<=(v_until at time zone 'Europe/Paris')::date
            group by s.screen) v),
          'quota',(select jsonb_build_object('new',count(*) filter (where q.kind='new'),
              'replay',count(*) filter (where q.kind='replay'))
            from lumen_commands.quota_attempts q where q.user_id=a.user_id
              and q.started_at>=v_from and q.started_at<v_until))
      end as detail
    from page a
    cross join sources src
    cross join lateral (
      select count(*) filter (where d.started_at>=v_from and d.started_at<v_until) started,
        count(*) filter (where d.started_at>=v_from and d.started_at<v_until and d.status='completed') completed,
        count(*) filter (where d.started_at>=v_from and d.started_at<v_until and d.status='abandoned') abandoned
      from lumen_commands.daily_runs d where d.user_id=a.user_id
        and d.day>=(v_from at time zone 'Europe/Paris')::date-1 and d.day<=(v_until at time zone 'Europe/Paris')::date+1
    ) daily
    cross join lateral (
      select jsonb_build_object(
        'shop_open',count(*) filter (where m.type='shop_open'),
        'limit_block',count(*) filter (where m.type='limit_block'),
        'limit_block_new',count(*) filter (where m.type='limit_block' and m.kind='new'),
        'limit_block_replay',count(*) filter (where m.type='limit_block' and m.kind='replay'),
        'cta_click',count(*) filter (where m.type='cta_click'),
        'checkout_start',count(*) filter (where m.type='checkout_start'),
        'checkout_cancel',count(*) filter (where m.type='checkout_cancel'),
        'checkout_error',count(*) filter (where m.type='checkout_error')) data
      from lumen_commands.commerce_events m where m.user_id=a.user_id
        and m.occurred_at>=v_from and m.occurred_at<v_until
    ) commerce
    cross join lateral (
      with history as materialized (
        select * from lumen_cockpit.campaign(least(p_from,today-30),greatest(p_until,today+1),a.user_id,true)
      ), chosen as (
        select * from history r where r.started>=v_from and r.started<v_until
      ), measured as (
        -- Zero only where the campaign source existed; null (not measured) before it.
        select d.day, case when src.campaign is not null and d.day>=src.campaign
          then coalesce(round(sum(r.seconds)::numeric/60,1),0) end minutes
        from (select today-i as day from generate_series(0,6) i) d
        left join history r using(day) group by d.day
      ), ranked as (
        select r.quest,r.has_win,r.hints,r.errors,
          row_number() over (partition by r.quest order by r.started) attempt
        from chosen r
      )
      select jsonb_build_object(
        'played',(select count(*) from chosen),
        'wins',(select count(*) from chosen where has_win),
        'unresolved',(select count(*) from chosen where not has_win),
        'replays',(select count(*) from chosen where replay),
        'knownReplay',(select count(replay) from chosen),
        'distinct',(select count(distinct quest) from chosen where has_win),
        'minutes',(select round(sum(seconds)::numeric/60,1) from chosen),
        'minutes7',(select case when src.campaign<=today-7 then coalesce(round(sum(seconds)::numeric/60,1),0) end
          from history where day>=today-7 and day<today),
        'minutes30',(select case when src.campaign<=today-30 then coalesce(round(sum(seconds)::numeric/60,1),0) end
          from history where day>=today-30 and day<today),
        'badges',(select sum(badges) from chosen),
        'hints',(select sum(hints) from chosen),
        'errors',(select sum(errors) from chosen),
        'last',(select max(started) from history)) data,
        (select r.quest from history r order by r.started desc,r.quest limit 1) last_quest,
        (select r.has_win from history r order by r.started desc,r.quest limit 1) last_resolved,
        (select jsonb_agg(jsonb_build_object('day',m.day,'minutes',m.minutes) order by m.day) from measured m) days,
        case when p_target is not null then (select coalesce(jsonb_agg(to_jsonb(t) order by t.attempts desc,t.quest),'[]'::jsonb) from (
          select k.quest,count(*) attempts,count(*) filter (where k.has_win) wins,
            min(k.attempt) filter (where k.has_win) first_win_attempt,
            sum(k.hints) hints,sum(k.errors) errors
          from ranked k group by k.quest order by count(*) desc,k.quest limit 10) t) end quests
    ) facts
  )
  select jsonb_build_object(
    'dataStart',(select campaign from sources),
    'sources',(select to_jsonb(s) from sources s),
    'canWritePremium',lumen_commands.has_capability(p_actor,'premium_grants_write'),
    'window',jsonb_build_object('from',v_from,'until',v_until,'live',p_live,'active',p_active),
    'hasMore',(select count(*)>25 from selected),
    'rows',coalesce((select jsonb_agg(to_jsonb(d)) from details d),'[]'::jsonb)
  ) into result;
  return result;
end $$;


notify pgrst, 'reload schema';
commit;
