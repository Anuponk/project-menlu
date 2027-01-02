-- #1526: bounded first-touch evidence for same-storage journeys that reach the game.
-- Comes after #1582 and #1600: the reading keeps their single definition of a test journey.
-- No anonymous write endpoint, identifier, new table or demo game command. Old rows stay null.
begin;
set local lock_timeout = '5s';
alter table lumen_commands.acquisition_sources
 add column if not exists logic_demo_started boolean,
 add column if not exists logic_cta_clicked boolean;
alter table lumen_commands.acquisition_sources drop constraint if exists acquisition_logic_measurement_check;
alter table lumen_commands.acquisition_sources add constraint acquisition_logic_measurement_check
 check ((logic_demo_started is null and logic_cta_clicked is null) or
        (entry='logic_page' and logic_demo_started is not null and logic_cta_clicked is not null));

create or replace function public.lumen_acquisition_first_touch(p_touch jsonb, p_sent_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
 me uuid := auth.uid();
 v_now timestamptz := clock_timestamp();
 v_guest boolean;
 v_created timestamptz;
 v_merged timestamptz;
 v_at timestamptz;
begin
 if me is null then return false; end if;
 v_guest := lumen_commands.session_is_anonymous();
 select u.created_at into v_created from auth.users u where u.id = me;
 if v_created is null then return false; end if;
 if not v_guest then
  if v_created < v_now - interval '48 hours' then return false; end if;
  select min(m.merged_at) into v_merged from lumen_commands.guest_merges m where m.account = me;
 end if;
 if p_sent_at is null or jsonb_typeof(p_touch) is distinct from 'object' or pg_column_size(p_touch) > 2048 then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 begin
  -- The device clock may be wrong: the time is shifted by its distance to the server.
  v_at := least((p_touch->>'at')::timestamptz + (v_now - p_sent_at), v_now);
  if v_at is null or v_at < v_now - interval '13 months' then
   raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
  if p_touch ? 'logic_demo_started' or p_touch ? 'logic_cta_clicked' then
   if p_touch->>'entry' is distinct from 'logic_page'
    or jsonb_typeof(p_touch->'logic_demo_started') is distinct from 'boolean'
    or jsonb_typeof(p_touch->'logic_cta_clicked') is distinct from 'boolean' then
     raise exception using errcode = '22023', message = 'invalid logic-page observation';
   end if;
  end if;
  insert into lumen_commands.acquisition_sources as a(identity, source, medium, campaign, content, domain, method, arrived_at,
   platform, entry, destination, opened_platform, opened_at, converted_at, received_at, logic_demo_started, logic_cta_clicked)
  values (me, p_touch->>'source', p_touch->>'medium', p_touch->>'campaign', p_touch->>'content', p_touch->>'domain', p_touch->>'method',
   v_at, p_touch->>'platform', p_touch->>'entry', p_touch->>'destination', p_touch->>'opened_platform', v_created, v_merged, v_now, (p_touch->>'logic_demo_started')::boolean, (p_touch->>'logic_cta_clicked')::boolean)
  on conflict (identity) do update set source = excluded.source, medium = excluded.medium, campaign = excluded.campaign,
   content = excluded.content, domain = excluded.domain, method = excluded.method
  where a.source = 'unknown' and excluded.method = 'play_referrer';
 exception when check_violation or not_null_violation or data_exception then
  raise exception using errcode = '22023', message = 'invalid_parameter_value';
 end;
 -- Bounded purge: 13 months at most.
 delete from lumen_commands.acquisition_sources a where a.ctid in (select y.ctid from lumen_commands.acquisition_sources y
  where y.arrived_at < v_now - interval '13 months' limit 100);
 return true;
end $$;
revoke all on function public.lumen_acquisition_first_touch(jsonb, timestamptz) from public, anon;
grant execute on function public.lumen_acquisition_first_touch(jsonb, timestamptz) to authenticated;

create or replace function lumen_commands.acquisition_follow_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 begin
  if exists(select 1 from auth.users g join auth.users acc on acc.id = new.account
    where g.id = new.guest and acc.created_at >= g.created_at) then
   insert into lumen_commands.acquisition_sources as a(identity, source, medium, campaign, content, domain, method, arrived_at,
    platform, entry, destination, opened_platform, opened_at, converted_at, received_at, logic_demo_started, logic_cta_clicked)
   select new.account, s.source, s.medium, s.campaign, s.content, s.domain, s.method, s.arrived_at, s.platform, s.entry,
    s.destination, s.opened_platform, s.opened_at, new.merged_at, s.received_at, s.logic_demo_started, s.logic_cta_clicked
   from lumen_commands.acquisition_sources s where s.identity = new.guest
   on conflict (identity) do update set source = excluded.source, medium = excluded.medium, campaign = excluded.campaign,
    content = excluded.content, domain = excluded.domain, method = excluded.method, arrived_at = excluded.arrived_at,
    platform = excluded.platform, entry = excluded.entry, destination = excluded.destination,
    opened_platform = excluded.opened_platform, opened_at = excluded.opened_at,
    converted_at = coalesce(a.converted_at, excluded.converted_at),
    logic_demo_started = excluded.logic_demo_started, logic_cta_clicked = excluded.logic_cta_clicked
   where excluded.arrived_at < a.arrived_at;
   update lumen_commands.acquisition_sources a set converted_at = new.merged_at
   where a.identity = new.account and a.converted_at is null;
   delete from lumen_commands.acquisition_sources s where s.identity = new.guest;
  end if;
 exception when others then
  raise warning 'acquisition_follow_merge: %', sqlstate;
 end;
 return null;
end $$;
revoke all on function lumen_commands.acquisition_follow_merge() from public, anon, authenticated, service_role;
create or replace function public.lumen_admin_acquisition_1507(p_from date, p_to date, p_source text default null, p_campaign text default null,
 p_content text default null, p_platform text default null, p_include_internal boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 v_today date := (clock_timestamp() at time zone 'Europe/Paris')::date;
 v_from timestamptz := p_from::timestamp at time zone 'Europe/Paris';
 v_to timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Paris';
 v_since timestamptz;
 v_out jsonb;
begin
 if not lumen_commands.has_capability(auth.uid(), 'analytics_cockpit') then
  raise exception using errcode = '42501', message = 'analytics_cockpit capability required'; end if;
 if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 or p_include_internal is null
  or length(coalesce(p_source, '') || coalesce(p_campaign, '') || coalesce(p_content, '') || coalesce(p_platform, '')) > 240 then
  raise exception using errcode = '22023', message = 'invalid_parameter_value'; end if;
 select min(received_at) into v_since from lumen_commands.acquisition_sources;
 with every_one as materialized (
  select * from lumen_commands.acquisition_players(v_from, v_to)
 ), scope as (
  select * from every_one where not existing and (p_include_internal or not internal)
 ), kept as (
  select * from scope where (p_source is null or source = p_source) and (p_campaign is null or campaign = p_campaign)
   and (p_content is null or content = p_content) and (p_platform is null or platform = p_platform)
 ), dims as (
  select k.*, x.dim, x.key, x.parent from kept k cross join lateral (values ('total', null::text, null::text), ('source', k.source, null),
   ('campaign', k.campaign, k.source), ('content', k.content, coalesce(k.campaign, k.source)), ('platform', k.platform, null),
   ('opened', k.opened_platform, null), ('destination', k.destination, null), ('entry', k.entry, null), ('method', k.method, null),
   ('domain', k.domain, null)) x(dim, key, parent)
  where x.dim = 'total' or x.key is not null
 ), grouped as (
  select dim, key, parent, count(*) players, jsonb_build_object('key', key, 'parent', parent, 'players', count(*),
   'q1', count(*) filter (where q1), 'q6', count(*) filter (where q6), 'q7', count(*) filter (where q7),
   'guests', count(*) filter (where began_guest), 'converted', count(*) filter (where converted),
   'd1Due', count(*) filter (where day0 + 1 < v_today), 'd1Returned', count(*) filter (where day0 + 1 < v_today and d1),
   'd7Due', count(*) filter (where day0 + 7 < v_today), 'd7Returned', count(*) filter (where day0 + 7 < v_today and d7)) body
  from dims group by dim, key, parent
 )
 select jsonb_build_object('from', p_from, 'to', p_to, 'today', v_today, 'timeZone', 'Europe/Paris', 'measuredSince', v_since,
  'includeInternal', p_include_internal,
  'filters', jsonb_build_object('source', p_source, 'campaign', p_campaign, 'content', p_content, 'platform', p_platform),
  'hiddenInternal', (select count(*) from every_one where internal and not existing and not p_include_internal),
  'mergedExisting', (select count(*) from every_one where existing),
  -- New players of the period without any measured arrival (blocked storage, opt-out, older application…).
  'unmeasured', (select count(*) from auth.users u where u.created_at >= greatest(v_from, v_since) and u.created_at < v_to
    and (case when coalesce(u.is_anonymous, false) then lumen_commands.guest_identity_known(u.id)
      and not exists(select 1 from lumen_commands.guest_merges m where m.guest = u.id)
     else exists(select 1 from lumen.profiles p where p.user_id = u.id) end)
    and (p_include_internal or not lumen_commands.test_journey(u.id))
    and not exists(select 1 from lumen_commands.acquisition_sources a where a.identity = u.id)),
  'total', (select body from grouped where dim = 'total'),
  'logicPage', (select jsonb_build_object(
   'arrivals', count(*),
   'observed', count(*) filter (where a.logic_demo_started is not null),
   'demoStarted', count(*) filter (where a.logic_demo_started),
   'ctaClicked', count(*) filter (where a.logic_cta_clicked),
   'gameStarted', count(*) filter (where exists(select 1 from lumen_commands.ranking_runs r
     where r.quest_id='base-q001' and r.started_at is not null and r.started_at>=a.arrived_at
       and (r.user_id=k.identity or r.user_id in (select g.guest from lumen_commands.guest_merges g where g.account=k.identity)))))
   from kept k join lumen_commands.acquisition_sources a on a.identity=k.identity where k.entry='logic_page'),
  'options', (select jsonb_build_object('source', coalesce(jsonb_agg(distinct source), '[]'::jsonb),
    'campaign', coalesce(jsonb_agg(distinct campaign) filter (where campaign is not null), '[]'::jsonb),
    'content', coalesce(jsonb_agg(distinct content) filter (where content is not null), '[]'::jsonb),
    'platform', coalesce(jsonb_agg(distinct platform), '[]'::jsonb)) from scope),
  'groups', coalesce((select jsonb_object_agg(g.dim, g.list) from (
    select r.dim, jsonb_agg(r.body order by r.players desc, r.key) list
    from (select x.*, row_number() over (partition by x.dim order by x.players desc, x.key) n from grouped x where x.dim <> 'total') r
    where r.n <= 100 group by r.dim) g), '{}'::jsonb)
 ) into v_out;
 return v_out;
end $$;
revoke all on function public.lumen_admin_acquisition_1507(date, date, text, text, text, text, boolean) from public, anon;
grant execute on function public.lumen_admin_acquisition_1507(date, date, text, text, text, text, boolean) to authenticated;

notify pgrst,'reload schema';
commit;
