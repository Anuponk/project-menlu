-- #1216 · Explorateur multidimensionnel : axes Premium/Gratuit (droit au début de la
-- tentative), plateforme et version Android observées (native_days, #1192) pour les
-- indicateurs de campagne, et taux de couverture de l'axe choisi. Lecture seule ; seule
-- lumen_cockpit.explore est remplacée (même signature), l'entrée publique et ses droits
-- sont inchangés. Aucune table ni collecte. Contrat : docs/COCKPIT_CENTRAL_1213.md.
begin;

create or replace function lumen_cockpit.explore(
  p_actor uuid,p_from date,p_until date,p_metric text,p_axis text,p_segment text,
  p_compare boolean,p_focus text,p_difficulty jsonb
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  previous date := p_from-(p_until-p_from);
  first_day date;
  data jsonb;
  is_game boolean := p_metric in ('players','attempts','wins','minutes','badges');
begin
  perform lumen_cockpit.require_admin(p_actor);
  perform lumen_cockpit.require_range(p_from,p_until);
  if p_compare is null or p_metric is null or p_axis is null or p_segment is null
     or p_segment not in ('all','free','premium')
     or p_metric not in ('players','attempts','wins','minutes','badges','signups','shop','blocks','purchases','incidents')
     or not (case
       when is_game then p_axis in ('date','adventure','constellation','quest','player','difficulty','heat','plan','platform','version')
       when p_metric='signups' then p_axis='date'
       when p_metric='incidents' then p_axis in ('date','severity','signature')
       else p_axis in ('date','channel','player') end)
     or (not is_game and p_segment<>'all')
     or length(coalesce(p_focus,''))>120
     or (p_axis in ('difficulty','heat') and (jsonb_typeof(p_difficulty) is distinct from 'object' or pg_column_size(p_difficulty)>100000))
  then raise invalid_parameter_value using message='unsupported metric or dimension'; end if;

  first_day := case
    when is_game then (select (min(issued_at) at time zone 'Europe/Paris')::date from lumen_commands.ranking_runs)
    when p_metric in ('shop','blocks') then (select (min(occurred_at) at time zone 'Europe/Paris')::date from lumen_commands.commerce_events)
    when p_metric='incidents' then (select (min(observed_at) at time zone 'Europe/Paris')::date from lumen_commands.activity_mail)
    when p_metric='signups' then (select (min(first_seen_at) at time zone 'Europe/Paris')::date from lumen.users)
    else (select (min(purchased_at) at time zone 'Europe/Paris')::date from lumen_commands.purchases)
  end;

  with facts as (
    select c.player,c.day,c.quest,
           case p_axis when 'adventure' then g.adventure_id when 'constellation' then g.constellation_id
             when 'difficulty' then p_difficulty->>c.quest when 'heat' then p_difficulty->>c.quest
             when 'quest' then c.quest
             -- #1216: right held when the attempt began, not today's right.
             when 'plan' then case when coalesce(lumen_commands.premium_since(c.player)<=c.started,false)
               then 'premium' else 'free' end
             -- Only the Android app declares itself (native_days, #1192): absence is unknown, not Web.
             when 'platform' then case when n.native_version is not null then 'android' end
             when 'version' then n.native_version end dimension,
           case p_metric when 'minutes' then c.seconds::numeric/60
             when 'wins' then c.has_win::int
             when 'badges' then c.badges else 1 end value
    from lumen_cockpit.campaign(case when p_compare then previous else p_from end,p_until) c
    left join lumen_commands.ranking_groups g on g.quest_id=c.quest
    left join lumen_commands.native_days n on p_axis in ('platform','version') and n.user_id=c.player and n.day=c.day
    where is_game and (p_segment='all' or
      (p_segment='premium')=coalesce(lumen_commands.premium_since(c.player)<=c.started,false))
    union all
    select m.user_id,(m.occurred_at at time zone 'Europe/Paris')::date,null,m.channel,1
    from lumen_commands.commerce_events m
    where (p_metric='shop' and m.type='shop_open' or p_metric='blocks' and m.type='limit_block')
      and m.occurred_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and m.occurred_at<p_until::timestamp at time zone 'Europe/Paris'
      and not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.user_id)
    union all
    select p.user_id,(p.purchased_at at time zone 'Europe/Paris')::date,null,p.provider,1
    from lumen_commands.purchases p join auth.users u on u.id=p.user_id
    where p_metric='purchases' and lumen_ops.activity_player(u)
      and p.purchased_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and p.purchased_at<p_until::timestamp at time zone 'Europe/Paris'
      and (p.status='paid' or exists(select 1 from lumen_commands.purchase_events e where e.purchase_id=p.id and e.status='paid'))
      and ((p.provider='play' and p.settled_amount is not null and p.settled_currency ~ '^[A-Za-z]{3}$')
        or (p.provider='stripe' and exists(select 1 from lumen_commands.stripe_checkout_sessions c
            where c.session_id=p.provider_ref and c.livemode and c.user_id=p.user_id and c.product_id=p.product_id
              and c.amount_cents=p.amount_cents and c.currency=p.currency and c.status in ('paid','refunded','disputed'))))
    union all
    select u.id,(greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at) at time zone 'Europe/Paris')::date,null,null,1
    from lumen.users lu join auth.users u on u.id=lu.user_id
    where p_metric='signups' and lumen_ops.activity_player(u)
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)>=
        (case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and greatest(lu.first_seen_at,u.created_at,u.email_confirmed_at)<p_until::timestamp at time zone 'Europe/Paris'
      and (u.raw_app_meta_data->>'provider'='google' or
        (u.raw_app_meta_data->>'provider'='email' and u.email_confirmed_at is not null))
    union all
    select null,(m.observed_at at time zone 'Europe/Paris')::date,null,
           case p_axis when 'severity' then case when m.kind='purchase_missing_access' then 'P0' else m.payload->>'severity' end
             else case when m.kind='purchase_missing_access' then 'purchase' else m.payload->>'signature' end end,1
    from lumen_commands.activity_mail m where p_metric='incidents'
      and m.observed_at>=(case when p_compare then previous else p_from end)::timestamp at time zone 'Europe/Paris'
      and m.observed_at<p_until::timestamp at time zone 'Europe/Paris'
      and (m.kind='incident_open' and m.owner_id is null or m.kind='purchase_missing_access' and
        not exists(select 1 from lumen.internal_capabilities c where c.user_id=m.owner_id))
  ), normalized as materialized (
    select f.player,f.day,f.value,
           case p_axis when 'date' then (f.day+case when f.day<p_from then p_until-p_from else 0 end)::text
             when 'heat' then (f.day+case when f.day<p_from then p_until-p_from else 0 end)::text
               ||'|'||coalesce(f.dimension,'unknown')
             when 'player' then f.player::text else coalesce(f.dimension,'unknown') end as key
    from facts f where f.day>=case when p_compare then previous else p_from end and f.day<p_until
  ), filtered as materialized (
    select * from normalized n where p_focus is null or p_focus=n.key
  ), buckets as (
    select key,
           case when p_metric='players' then count(distinct player) filter (where day>=p_from)
             else sum(value) filter (where day>=p_from) end as current_value,
           case when p_metric='players' then count(distinct player) filter (where day<p_from)
             else sum(value) filter (where day<p_from) end as reference_value
    from filtered group by key
  ), output as (
    select b.key,b.current_value,b.reference_value,
      case when p_axis='player' then coalesce(nullif(p.nickname,''),'Joueur '||left(b.key,8)) end label
    from buckets b left join lumen.profiles p on p_axis='player' and p.user_id::text=b.key
  )
  select jsonb_build_object(
    'dataStart',first_day,'groupCount',(select count(*) from buckets),
    -- Share of the selection whose dimension is known; null where the axis is always known.
    'coverage',case when p_axis in ('date','heat','player') then null else (
      select case when p_metric='players'
        then round(count(distinct player) filter (where key<>'unknown')::numeric/nullif(count(distinct player),0),4)
        else round(sum(value) filter (where key<>'unknown')::numeric/nullif(sum(value),0),4) end
      from normalized where day>=p_from) end,
    'total',(select case when p_metric='players' then count(distinct player) else sum(value) end from filtered where day>=p_from),
    'reference',(select case when p_metric='players' then count(distinct player) else sum(value) end from filtered where day<p_from),
    'rows',coalesce((select jsonb_agg(to_jsonb(o)) from
      (select * from output order by case when p_axis in ('date','heat') then key end,current_value desc nulls last,key limit 1000) o), '[]'::jsonb)
  ) into data;
  return data;
end $$;

notify pgrst, 'reload schema';
commit;
