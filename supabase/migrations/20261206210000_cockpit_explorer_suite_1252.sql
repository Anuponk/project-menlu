-- #1252 · Suite de l'explorateur (#1216) : croisements multi-filtres serveur bornés,
-- séries multiples coordonnées, mesures #1078 (écrans) et #1036 (rappels), favoris
-- d'analyse côté serveur. Administration seulement (lumen_cockpit.require_admin).
--
-- * lumen_cockpit.explore gagne p_filters (objet de 3 dimensions au plus, égalité)
--   et p_series (seconde dimension, 8 séries au plus, choisies sur la période).
--   L'entrée publique garde ses paramètres nommés : un appel #1216 reste valide.
-- * Indicateurs ajoutés, lus dans les journaux existants, comptes internes exclus :
--   screens / screen_visitors (screen_views, #1078) ; reminders / reminded
--   (push_daily_dispatches et daily_runs, #1036). Aucune collecte nouvelle.
-- * lumen_cockpit.favorites : configurations d'analyse par administrateur, douze au
--   plus, validées côté serveur. Jamais de compte, de recherche ni de sélection.
--   Effacées avec le compte de l'opérateur (lumen_privacy.policy, cascade Auth).
-- Contrat : docs/COCKPIT_CENTRAL_1213.md. Retour arrière : réappliquer la fonction de
-- 20261206190000 et l'entrée publique de 20261204200000, puis supprimer la table.
begin;
set local lock_timeout = '5s';

-- Compatibility matrix, shared by the explorer and the favourites validation.
create or replace function lumen_cockpit.explorer_axes(p_metric text)
returns text[] language sql immutable set search_path = '' as $$
  select case
    when p_metric in ('players','attempts','wins','minutes','badges') then
      array['date','adventure','constellation','quest','player','difficulty','plan','platform','version']
    when p_metric = 'signups' then array['date']
    when p_metric in ('shop','blocks','purchases') then array['date','channel','player']
    when p_metric = 'incidents' then array['date','severity','signature']
    when p_metric in ('screens','screen_visitors') then array['date','screen','previous','player']
    when p_metric = 'reminders' then array['date','outcome']
    when p_metric = 'reminded' then array['date','participation']
  end
$$;

drop function if exists public.lumen_admin_cockpit_explore(uuid,date,date,text,text,text,boolean,text,jsonb);
drop function if exists lumen_cockpit.explore(uuid,date,date,text,text,text,boolean,text,jsonb);

create or replace function lumen_cockpit.explore(
  p_actor uuid,p_from date,p_until date,p_metric text,p_axis text,p_segment text,
  p_compare boolean,p_focus text,p_difficulty jsonb,p_filters jsonb,p_series text
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  start_day date := case when p_compare then p_from-(p_until-p_from) else p_from end;
  first_day date;
  data jsonb;
  is_game boolean := p_metric in ('players','attempts','wins','minutes','badges');
  is_unique boolean := p_metric in ('players','screen_visitors');
  axes text[] := lumen_cockpit.explorer_axes(p_metric);
  filters jsonb := coalesce(p_filters,'{}'::jsonb);
  used text[];
  need_plan boolean;
  need_native boolean;
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_compare is null or axes is null or p_axis is null or p_segment is null
     or p_segment not in ('all','free','premium')
     or not (p_axis = any(axes) or (is_game and p_axis = 'heat'))
     or (not is_game and p_segment <> 'all')
     or length(coalesce(p_focus,'')) > 120
     or jsonb_typeof(filters) <> 'object'
     -- #1252: explicit crossings, bounded to three dimensions of the matrix.
     or (select count(*) from jsonb_object_keys(filters)) > 3
     or exists(select 1 from jsonb_each(filters) f
       where not (f.key = any(axes)) or f.key in ('date','player') or f.key = p_axis
         or f.key is not distinct from p_series
         or jsonb_typeof(f.value) <> 'string' or length(f.value #>> '{}') not between 1 and 120)
     or (p_series is not null and (not (p_series = any(axes)) or p_series in ('date','player')
       or p_series = p_axis or p_axis in ('player','heat')))
  then raise invalid_parameter_value using message='unsupported metric or dimension'; end if;
  used := array[p_axis,p_series] || array(select jsonb_object_keys(filters));
  if used && array['difficulty','heat'] and (jsonb_typeof(p_difficulty) is distinct from 'object'
     or pg_column_size(p_difficulty) > 100000) then
    raise invalid_parameter_value using message='unsupported metric or dimension';
  end if;
  need_plan := is_game and (p_segment <> 'all' or 'plan' = any(used));
  need_native := is_game and used && array['platform','version'];

  first_day := case
    when is_game then (select (min(issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs)
    when p_metric in ('shop','blocks') then (select (min(occurred_at) at time zone 'Europe/Paris')::date from lumen_commands.commerce_events)
    when p_metric = 'incidents' then (select (min(observed_at) at time zone 'Europe/Paris')::date from lumen_commands.activity_mail)
    when p_metric = 'signups' then (select (min(first_seen_at) at time zone 'Europe/Paris')::date from lumen.users)
    when p_metric in ('screens','screen_visitors') then (select min(day) from lumen_commands.screen_views)
    -- Dispatches are purged after seven days: older days stay unmeasured, never zero.
    when p_metric in ('reminders','reminded') then (select min(challenge_day) from lumen_commands.push_daily_dispatches)
    else (select (min(purchased_at) at time zone 'Europe/Paris')::date from lumen_commands.purchases)
  end;

  with facts as (
    -- Every measurable dimension of a fact; absence is 'unknown', never a guess.
    select c.player,c.day,
           case p_metric when 'minutes' then c.seconds::numeric/60
             when 'wins' then c.has_win::int
             when 'badges' then c.badges else 1 end value,
           jsonb_build_object('adventure',coalesce(g.adventure_id,'unknown'),
             'constellation',coalesce(g.constellation_id,'unknown'),
             'quest',coalesce(c.quest,'unknown'),
             'difficulty',coalesce(p_difficulty->>c.quest,'unknown'),
             -- #1216: right held when the attempt began, not today's right.
             'plan',pl.plan,
             -- Only the Android app declares itself (native_days, #1192): absence is unknown, not Web.
             'platform',case when n.native_version is not null then 'android' else 'unknown' end,
             'version',coalesce(n.native_version,'unknown')) d
    from lumen_cockpit.campaign(start_day,p_until) c
    left join lumen_commands.ranking_groups g on g.quest_id=c.quest
    left join lumen_commands.native_days n on need_native and n.user_id=c.player and n.day=c.day
    cross join lateral (select case when not need_plan then null
      when coalesce(lumen_commands.premium_since(c.player)<=c.started,false) then 'premium' else 'free' end plan) pl
    where is_game and (p_segment='all' or pl.plan=p_segment)
    union all
    select m.user_id,(m.occurred_at at time zone 'Europe/Paris')::date,1,
           jsonb_build_object('channel',coalesce(m.channel,'unknown'))
    from lumen_commands.commerce_events m
    where (p_metric='shop' and m.type='shop_open' or p_metric='blocks' and m.type='limit_block')
      and m.occurred_at>=start_day::timestamp at time zone 'Europe/Paris'
      and m.occurred_at<p_until::timestamp at time zone 'Europe/Paris'
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.user_id)
    union all
    select p.user_id,(p.purchased_at at time zone 'Europe/Paris')::date,1,
           jsonb_build_object('channel',coalesce(p.provider,'unknown'))
    from lumen_commands.purchases p join auth.users u on u.id=p.user_id
    where p_metric='purchases' and lumen_ops.activity_player(u)
      and p.purchased_at>=start_day::timestamp at time zone 'Europe/Paris'
      and p.purchased_at<p_until::timestamp at time zone 'Europe/Paris'
      and (p.status='paid' or exists(select 1 from lumen_commands.purchase_events e where e.purchase_id=p.id and e.status='paid'))
      and ((p.provider='play' and p.settled_amount is not null and p.settled_currency ~ '^[A-Za-z]{3}$')
        or (p.provider='stripe' and exists(select 1 from lumen_commands.stripe_checkout_sessions c
            where c.session_id=p.provider_ref and c.livemode and c.user_id=p.user_id and c.product_id=p.product_id
              and c.amount_cents=p.amount_cents and c.currency=p.currency and c.status in ('paid','refunded','disputed'))))
    union all
    select u.id,(greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at) at time zone 'Europe/Paris')::date,1,'{}'::jsonb
    from lumen.users lu join auth.users u on u.id=lu.user_id
    where p_metric='signups' and lumen_ops.activity_player(u)
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)>=start_day::timestamp at time zone 'Europe/Paris'
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)<p_until::timestamp at time zone 'Europe/Paris'
      and (u.raw_app_meta_data->>'provider'='google' or
        (u.raw_app_meta_data->>'provider'='email' and u.email_confirmed_at is not null))
    union all
    select null,(m.observed_at at time zone 'Europe/Paris')::date,1,
           jsonb_build_object(
             'severity',coalesce(case when m.kind='purchase_missing_access' then 'P0' else m.payload->>'severity' end,'unknown'),
             'signature',coalesce(case when m.kind='purchase_missing_access' then 'purchase' else m.payload->>'signature' end,'unknown'))
    from lumen_commands.activity_mail m where p_metric='incidents'
      and m.observed_at>=start_day::timestamp at time zone 'Europe/Paris'
      and m.observed_at<p_until::timestamp at time zone 'Europe/Paris'
      and (m.kind='incident_open' and m.owner_id is null or m.kind='purchase_missing_access' and
        not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.owner_id))
    union all
    -- #1078: openings of a V2 screen (counter per account, day, screen and origin).
    select s.user_id,s.day,case when p_metric='screens' then s.views else 1 end,
           jsonb_build_object('screen',s.screen,'previous',s.previous)
    from lumen_commands.screen_views s
    where p_metric in ('screens','screen_visitors') and s.day>=start_day and s.day<p_until
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=s.user_id)
    union all
    -- #1036: one line per device and Daily Challenge day. Sent is not received nor opened.
    select x.user_id,x.challenge_day,1,
           jsonb_build_object('outcome',case when x.state in ('sent','skipped','ambiguous') then x.state
             when x.state in ('expired','rejected') then 'failed' else 'pending' end)
    from lumen_commands.push_daily_dispatches x
    where p_metric='reminders' and x.challenge_day>=start_day and x.challenge_day<p_until
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=x.user_id)
    union all
    -- #1036: account-days with a reminder sent; participation = Daily Challenge started
    -- that very day, catch-up excluded (closed days only, as p_until is at most today).
    select m.user_id,m.challenge_day,1,
           jsonb_build_object('participation',case when exists(select 1 from lumen_commands.daily_runs r
             where r.user_id=m.user_id and r.day=m.challenge_day and not coalesce(r.catchup,false))
             then 'participated' else 'not_participated' end)
    from (select distinct x.user_id,x.challenge_day from lumen_commands.push_daily_dispatches x
          where p_metric='reminded' and x.state='sent' and x.challenge_day>=start_day and x.challenge_day<p_until
            and not exists(select 1 from lumen.internal_capabilities c where c.user_id=x.user_id)) m
  ), normalized as materialized (
    select f.player,f.day,f.value,
           case p_axis when 'date' then s.shifted::text
             when 'heat' then s.shifted::text||'|'||(f.d->>'difficulty')
             when 'player' then f.player::text else f.d->>p_axis end as key,
           case when p_series is not null then f.d->>p_series end as series
    from facts f cross join lateral (
      select f.day+case when f.day<p_from then p_until-p_from else 0 end shifted) s
    where f.day>=start_day and f.day<p_until and f.d @> filters
  ), filtered as materialized (
    select * from normalized n where p_focus is null or p_focus=n.key
  ), series_totals as (
    -- Unique accounts are counted per series over the period, never summed per day.
    select series,case when is_unique then count(distinct player) else sum(value) end total
    from filtered where p_series is not null and day>=p_from group by series
  ), top_series as (
    select series,total from series_totals order by total desc nulls last,series limit 8
  ), buckets as (
    select key,series,
           case when is_unique then count(distinct player) filter (where day>=p_from)
             else sum(value) filter (where day>=p_from) end as current_value,
           case when is_unique then count(distinct player) filter (where day<p_from)
             else sum(value) filter (where day<p_from) end as reference_value
    from filtered
    where p_series is null or series in (select t.series from top_series t)
    group by key,series
  ), output as (
    select b.key,b.series,b.current_value,b.reference_value,
      case when p_axis='player' then coalesce(nullif(p.nickname,''),'Joueur '||left(b.key,8)) end label
    from buckets b left join lumen.profiles p on p_axis='player' and p.user_id::text=b.key
  )
  select jsonb_build_object(
    'dataStart',first_day,'groupCount',(select count(*) from buckets),
    -- Share of the selection whose dimension is known; null where the axis is always known.
    'coverage',case when p_axis in ('date','heat','player') then null else (
      select case when is_unique
        then round(count(distinct player) filter (where key<>'unknown')::numeric/nullif(count(distinct player),0),4)
        else round(sum(value) filter (where key<>'unknown')::numeric/nullif(sum(value),0),4) end
      from normalized where day>=p_from) end,
    'total',(select case when is_unique then count(distinct player) else sum(value) end from filtered where day>=p_from),
    'reference',(select case when is_unique then count(distinct player) else sum(value) end from filtered where day<p_from),
    'filters',filters,
    'series',case when p_series is null then null else coalesce((select jsonb_agg(jsonb_build_object('key',t.series,'total',t.total)
      order by t.total desc nulls last,t.series) from top_series t),'[]'::jsonb) end,
    'seriesCount',case when p_series is null then null else (select count(*) from series_totals) end,
    'rows',coalesce((select jsonb_agg(to_jsonb(o)
      -- Only the fields this answer uses leave the server.
      -(case when p_series is null then array['series'] else array[]::text[] end)
      -(case when p_axis<>'player' then array['label'] else array[]::text[] end)) from
      (select * from output order by case when p_axis in ('date','heat') or p_series is not null then key end,
        current_value desc nulls last,key,series limit 1000) o), '[]'::jsonb)
  ) into data;
  return data;
end $$;

create or replace function public.lumen_admin_cockpit_explore(
  p_actor uuid,p_from date,p_until date,p_metric text,p_axis text,p_segment text default 'all',
  p_compare boolean default true,p_focus text default null,p_difficulty jsonb default null,
  p_filters jsonb default null,p_series text default null
) returns jsonb language sql stable security invoker set search_path='' as $$
  select lumen_cockpit.explore(p_actor,p_from,p_until,p_metric,p_axis,p_segment,p_compare,p_focus,
    p_difficulty,p_filters,p_series)
$$;
revoke all on function lumen_cockpit.explorer_axes(text),
  lumen_cockpit.explore(uuid,date,date,text,text,text,boolean,text,jsonb,jsonb,text),
  public.lumen_admin_cockpit_explore(uuid,date,date,text,text,text,boolean,text,jsonb,jsonb,text)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.explorer_axes(text),
  lumen_cockpit.explore(uuid,date,date,text,text,text,boolean,text,jsonb,jsonb,text),
  public.lumen_admin_cockpit_explore(uuid,date,date,text,text,text,boolean,text,jsonb,jsonb,text) to authenticated;

-- Analysis favourites: configuration only, one list per administrator.
create table if not exists lumen_cockpit.favorites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  config jsonb not null check (jsonb_typeof(config)='object' and pg_column_size(config)<=2048),
  created_at timestamptz not null default now(),
  unique (owner_id, config)
);
alter table lumen_cockpit.favorites enable row level security;
revoke all on lumen_cockpit.favorites from public, anon, authenticated, service_role;

-- Canonical configuration or an error. Unknown keys are refused, so a favourite can
-- never carry an account, a search or a chart selection.
create or replace function lumen_cockpit.favorite_config(p jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  axes text[];
  days jsonb := p->'days';
  series text := nullif(p->>'series','');
  filters jsonb := coalesce(p->'filters','{}'::jsonb);
begin
  if jsonb_typeof(p) is distinct from 'object'
     or exists(select 1 from jsonb_object_keys(p) k where k not in
       ('days','from','to','compare','metric','axis','graphics','segment','series','filters')) then
    raise invalid_parameter_value using message='invalid favourite';
  end if;
  axes := lumen_cockpit.explorer_axes(p->>'metric');
  if axes is null or not ((p->>'axis') = any(axes))
     or days is null or not (days in ('1','7','30','90','"custom"'))
     or coalesce(jsonb_typeof(p->'compare'),'boolean')<>'boolean'
     or coalesce(p->>'segment','all') not in ('all','free','premium')
     or (coalesce(p->>'segment','all')<>'all' and not ('plan' = any(axes)))
     or coalesce(p->>'graphics','auto') not in ('auto','table','heat','funnel')
     or exists(select 1 from (values (p->'from'),(p->'to')) v(d) where d is not null and
       (jsonb_typeof(d)<>'string' or not (d #>> '{}' ~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$')))
     or (series is not null and (not (series = any(axes)) or series in ('date','player') or series=p->>'axis'))
     or jsonb_typeof(filters)<>'object'
     or (select count(*) from jsonb_object_keys(filters))>3
     or exists(select 1 from jsonb_each(filters) f where not (f.key = any(axes))
       or f.key in ('date','player') or f.key=p->>'axis' or f.key is not distinct from series
       or jsonb_typeof(f.value)<>'string'
       or not (f.value #>> '{}' ~ '^[A-Za-z0-9 ._+:|-]{1,64}$')
       -- No account identifier, even disguised as a dimension value.
       or f.value #>> '{}' ~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}')
  then raise invalid_parameter_value using message='invalid favourite'; end if;
  begin
    perform nullif(p->>'from','')::date, nullif(p->>'to','')::date;
  exception when others then raise invalid_parameter_value using message='invalid favourite';
  end;
  return jsonb_build_object('days',days,'from',coalesce(p->>'from',''),'to',coalesce(p->>'to',''),
    'compare',coalesce((p->>'compare')::boolean,true),'metric',p->>'metric','axis',p->>'axis',
    'graphics',coalesce(p->>'graphics','auto'),'segment',coalesce(p->>'segment','all'),
    'series',coalesce(series,''),'filters',filters);
end $$;

create or replace function lumen_cockpit.favorites(
  p_actor uuid,p_action text,p_name text,p_config jsonb,p_id uuid
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare item jsonb; stored integer; added integer := 0;
begin
  perform lumen_cockpit.require_admin(p_actor);
  if p_action is null or p_action not in ('list','save','remove','import') then
    raise invalid_parameter_value using message='invalid favourite action';
  end if;
  if p_action <> 'list' then
    -- Serialises an operator's writes so that the ceiling of twelve holds.
    perform pg_advisory_xact_lock(hashtext('lumen_cockpit.favorites'), hashtext(p_actor::text));
  end if;
  select count(*) into stored from lumen_cockpit.favorites where owner_id=p_actor;
  if p_action='save' then
    if length(btrim(coalesce(p_name,''))) not between 1 and 80 then
      raise invalid_parameter_value using message='invalid favourite';
    end if;
    item := lumen_cockpit.favorite_config(p_config);
    if not exists(select 1 from lumen_cockpit.favorites where owner_id=p_actor and config=item) then
      if stored >= 12 then raise invalid_parameter_value using message='favourite limit reached'; end if;
      insert into lumen_cockpit.favorites(owner_id,name,config) values (p_actor,btrim(p_name),item);
      added := 1;
    end if;
  elsif p_action='remove' then
    delete from lumen_cockpit.favorites where owner_id=p_actor and id=p_id;
  elsif p_action='import' then
    -- One call moves the favourites formerly kept in the browser; invalid ones are skipped.
    if jsonb_typeof(p_config) is distinct from 'array' or jsonb_array_length(p_config)>12 then
      raise invalid_parameter_value using message='invalid favourite';
    end if;
    for item in select value from jsonb_array_elements(p_config) loop
      exit when stored+added >= 12;
      begin
        if jsonb_typeof(item->'name')='string' and length(btrim(item->>'name')) between 1 and 80 then
          insert into lumen_cockpit.favorites(owner_id,name,config)
          values (p_actor,btrim(item->>'name'),lumen_cockpit.favorite_config(item->'values'))
          on conflict (owner_id,config) do nothing;
          if found then added := added+1; end if;
        end if;
      exception when invalid_parameter_value or invalid_datetime_format or datetime_field_overflow then null;
      end;
    end loop;
  end if;
  return jsonb_build_object('added',added,'limit',12,'favorites',coalesce((select jsonb_agg(
      jsonb_build_object('id',f.id,'name',f.name,'values',f.config) order by f.created_at,f.id)
    from lumen_cockpit.favorites f where f.owner_id=p_actor),'[]'::jsonb));
end $$;

create or replace function public.lumen_admin_cockpit_favorites(
  p_actor uuid,p_action text default 'list',p_name text default null,p_config jsonb default null,p_id uuid default null
) returns jsonb language sql volatile security invoker set search_path='' as $$
  select lumen_cockpit.favorites(p_actor,p_action,p_name,p_config,p_id)
$$;
revoke all on function lumen_cockpit.favorite_config(jsonb),
  lumen_cockpit.favorites(uuid,text,text,jsonb,uuid),
  public.lumen_admin_cockpit_favorites(uuid,text,text,jsonb,uuid)
  from public, anon, authenticated, service_role;
grant execute on function lumen_cockpit.favorites(uuid,text,text,jsonb,uuid),
  public.lumen_admin_cockpit_favorites(uuid,text,text,jsonb,uuid) to authenticated;

do $$begin
  if to_regprocedure('lumen_privacy.policy_before_cockpit_1252()') is null then
    alter function lumen_privacy.policy() rename to policy_before_cockpit_1252;
  end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
  select p.ns,p.rel,p.uid_col,p.actor_col,p.key_col,p.action
  from lumen_privacy.policy_before_cockpit_1252() p
  union all values ('lumen_cockpit','favorites','owner_id',null::text,null::text,'delete');
$$;
revoke all on function lumen_privacy.policy(),lumen_privacy.policy_before_cockpit_1252()
  from public,anon,authenticated,service_role;
select lumen_privacy.install_guards();
notify pgrst, 'reload schema';
commit;
