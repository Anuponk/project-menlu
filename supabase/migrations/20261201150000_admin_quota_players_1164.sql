-- #1164 (Analytics › Activité & Premium › Quotas Gratuit / Premium): limit blocks and
-- shop openings per player and per Paris day. One bounded aggregate read over the
-- existing #1044 journal (lumen_commands.commerce_events); nothing is collected.
--
-- Rules (docs/ANALYTICS_1044.md §7):
-- * Two views of the same table, counted apart: « blocks » = limit_block events only
--   (never limit_shown, never a shop opening); « shop » = shop_open events only (one
--   per voluntary display; a close followed by a real reopening is a new one). The
--   journal's own deduplication stands (primary key (user_id, event_id)): a batch
--   sent twice counts once.
-- * Aggregated by account and Europe/Paris day on the server, then labelled with the
--   Lumen nickname. Never grouped by nickname; an account without one is returned
--   with a null nickname. No account identifier, e-mail or raw event leaves the read.
-- * Same period and internal-account filter as lumen_admin_conversion; the shop view
--   honours its channel filter (a block carries no channel). Totals therefore match
--   that aggregate's daily series on the same perimeter.
-- * A day before the first journal event is « not covered » (null), never 0. The
--   current Paris day is flagged. Day and grand totals cover every player, whatever
--   the page returned.
begin;

create or replace function public.lumen_admin_quota_players(
 p_days integer default 30,p_include_internal boolean default false,p_view text default 'blocks',
 p_filter text default 'all',p_channel text default 'all',p_offset integer default 0,p_limit integer default 25)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_out jsonb; v_today date:=(clock_timestamp() at time zone 'Europe/Paris')::date; v_from date; v_start timestamptz; v_end timestamptz; v_first date;
begin
 if not lumen_commands.has_capability(auth.uid(),'analytics_cockpit') then
  raise exception using errcode='42501',message='analytics_cockpit capability required';end if;
 if p_days is null or p_days not between 1 and 90 or p_include_internal is null
  or p_view is null or p_view not in ('blocks','shop') or p_filter is null
  or (p_view='blocks' and p_filter not in ('all','new','replay'))
  or (p_view='shop' and p_filter not in ('all','quota_new','quota_replay','locked_adventure','premium_feature','other'))
  or p_channel is null or p_channel not in ('all','web','play')
  or p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100 then
  raise exception using errcode='22023',message='invalid_parameter_value';end if;
 v_from:=v_today-(p_days-1);v_start:=v_from::timestamp at time zone 'Europe/Paris';v_end:=lumen_commands.paris_day_end(v_today);
 select (min(occurred_at) at time zone 'Europe/Paris')::date into v_first from lumen_commands.commerce_events;
 with ext as (select distinct user_id from lumen.internal_capabilities),
 ev as (select e.user_id,(e.occurred_at at time zone 'Europe/Paris')::date d from lumen_commands.commerce_events e
  where e.occurred_at>=v_start and e.occurred_at<v_end
   and ((p_view='blocks' and e.type='limit_block' and (p_filter='all' or e.kind=p_filter))
     or (p_view='shop' and e.type='shop_open' and (p_channel='all' or e.channel=p_channel)
      -- « other » also holds an origin not reported and the reserved « voluntary ».
      and (p_filter='all' or p_filter=case when coalesce(e.origin,'other') in ('other','voluntary') then 'other' else e.origin end)))
   and (p_include_internal or not exists(select 1 from ext where ext.user_id=e.user_id))),
 cell as (select user_id,d,count(*)::integer n from ev group by 1,2),
 per as (select user_id,sum(n)::integer total,jsonb_object_agg(d::text,n) by_day from cell group by 1),
 ranked as (select p.total,p.by_day,nullif(btrim(pr.nickname),'') nickname,
   row_number() over (order by p.total desc,lower(btrim(pr.nickname)) nulls last,p.user_id) pos
  from per p left join lumen.profiles pr on pr.user_id=p.user_id),
 series as (select dd::date d,v_first is not null and dd::date>=v_first covered from generate_series(v_from,v_today,interval '1 day') dd)
 select jsonb_build_object(
  'source','commerce_events','view',p_view,'filter',p_filter,'channel',p_channel,'timeZone','Europe/Paris',
  'days',p_days,'from',v_from,'today',v_today,'includeInternal',p_include_internal,'eventsStart',v_first,
  'columns',(select jsonb_agg(jsonb_build_object('day',s.d,'covered',s.covered,'current',s.d=v_today,
    'total',case when s.covered then coalesce((select sum(c.n) from cell c where c.d=s.d),0) end) order by s.d) from series s),
  'players',(select count(*) from per),'total',coalesce((select sum(total) from per),0),
  'offset',p_offset,'limit',p_limit,'more',(select count(*) from per)>p_offset+p_limit,
  'rows',coalesce((select jsonb_agg(jsonb_build_object('position',r.pos,'nickname',r.nickname,'total',r.total,
    'counts',(select jsonb_agg(case when s.covered then coalesce((r.by_day->>(s.d::text))::integer,0) end order by s.d) from series s)) order by r.pos)
   from ranked r where r.pos>p_offset and r.pos<=p_offset+p_limit),'[]'::jsonb)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_quota_players(integer,boolean,text,text,text,integer,integer) from public,anon;
grant execute on function public.lumen_admin_quota_players(integer,boolean,text,text,text,integer,integer) to authenticated;

notify pgrst, 'reload schema';
commit;
