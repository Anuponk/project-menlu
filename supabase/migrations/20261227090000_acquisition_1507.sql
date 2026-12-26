-- #1507: where a player comes from, once, and what became of the players of each source.
-- Contract: docs/ACQUISITION_1507.md (sixth collection of the #1251 audience measurement).
--
-- * One bounded row per player identity (guest or new account): the first arrival its
--   device could measure. Closed lists and short campaign codes only: no address, IP, user
--   agent, click identifier or free text. A referring site is kept as a bare domain.
-- * lumen_acquisition_first_touch: the first answer wins. A later link never changes it; only
--   an unknown origin may be completed by the referrer Google Play gives after an install.
--   Accounts older than 48 hours are not new players: nothing is kept for them.
-- * A guest who creates an account keeps the origin (the row moves with the merge); a guest
--   merged into an existing account is no new player and is left out of the reading.
-- * One admin read (analytics_cockpit): unique players, quests 1, 6 and 7 finished, accounts
--   created, returns on D+1 and D+7, by source, campaign, publication and platform.
-- * Erased and exported with the identity, 13 months at most.
-- * Additive: no existing row is read for writing or rewritten, no past origin is invented.
--   Rollback: drop the trigger and the two public functions; the client ignores the refusal.
begin;

create table if not exists lumen_commands.acquisition_sources (
 identity uuid primary key references auth.users(id) on delete cascade,
 source text not null,
 medium text,
 campaign text,
 content text,
 domain text,
 method text not null,
 arrived_at timestamptz not null,
 platform text not null,
 entry text not null,
 destination text not null,
 opened_platform text,
 -- When the player got a server identity (the guest's one after a conversion).
 opened_at timestamptz not null,
 converted_at timestamptz,
 received_at timestamptz not null default clock_timestamp(),
 constraint acquisition_sources_lists check (
  source in ('facebook','instagram','linkedin','tiktok','youtube','whatsapp','google_search','google_play',
   'player_invite','player_share','challenge','website','direct','other','unknown')
  and method in ('tagged_link','play_referrer','entry_link','referrer','none')
  and platform in ('android_app','android_web','iphone','desktop')
  and (opened_platform is null or opened_platform in ('android_app','android_web','iphone','desktop'))
  and entry in ('smart_link','daily_link','discovery','logic_page','learning_pages','challenge_link','game')
  and destination in ('google_play','web')),
 constraint acquisition_sources_codes check (
  (medium is null or medium ~ '^[a-z0-9._-]{1,60}$')
  and (campaign is null or campaign ~ '^[a-z0-9._-]{1,60}$')
  and (content is null or content ~ '^[a-z0-9._-]{1,60}$')
  and (domain is null or (source = 'website' and domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and length(domain) <= 80))),
 -- No proof, no name.
 constraint acquisition_sources_proof check ((method = 'none') = (source = 'unknown'))
);
create index if not exists acquisition_sources_arrived_idx on lumen_commands.acquisition_sources(arrived_at);
alter table lumen_commands.acquisition_sources enable row level security;
revoke all on table lumen_commands.acquisition_sources from public, anon, authenticated;
comment on table lumen_commands.acquisition_sources is
 '#1507 first measurable arrival of a player (audience measurement, docs/ACQUISITION_1507.md). Erased with the identity; 13 months at most.';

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
  insert into lumen_commands.acquisition_sources as a(identity, source, medium, campaign, content, domain, method, arrived_at,
   platform, entry, destination, opened_platform, opened_at, converted_at, received_at)
  values (me, p_touch->>'source', p_touch->>'medium', p_touch->>'campaign', p_touch->>'content', p_touch->>'domain', p_touch->>'method',
   v_at, p_touch->>'platform', p_touch->>'entry', p_touch->>'destination', p_touch->>'opened_platform', v_created, v_merged, v_now)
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

-- The origin follows the guest into the account created from this journey. It never blocks
-- nor delays a merge: any failure here only loses a statistic.
create or replace function lumen_commands.acquisition_follow_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 begin
  if exists(select 1 from auth.users g join auth.users acc on acc.id = new.account
    where g.id = new.guest and acc.created_at >= g.created_at) then
   insert into lumen_commands.acquisition_sources as a(identity, source, medium, campaign, content, domain, method, arrived_at,
    platform, entry, destination, opened_platform, opened_at, converted_at, received_at)
   select new.account, s.source, s.medium, s.campaign, s.content, s.domain, s.method, s.arrived_at, s.platform, s.entry,
    s.destination, s.opened_platform, s.opened_at, new.merged_at, s.received_at
   from lumen_commands.acquisition_sources s where s.identity = new.guest
   on conflict (identity) do update set source = excluded.source, medium = excluded.medium, campaign = excluded.campaign,
    content = excluded.content, domain = excluded.domain, method = excluded.method, arrived_at = excluded.arrived_at,
    platform = excluded.platform, entry = excluded.entry, destination = excluded.destination,
    opened_platform = excluded.opened_platform, opened_at = excluded.opened_at,
    converted_at = coalesce(a.converted_at, excluded.converted_at)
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
drop trigger if exists acquisition_follow_merge on lumen_commands.guest_merges;
create trigger acquisition_follow_merge after insert on lumen_commands.guest_merges
 for each row execute function lumen_commands.acquisition_follow_merge();

-- Privacy: erased and exported with the identity (#1030 chain pattern).
do $$begin
 if to_regprocedure('lumen_privacy.policy_before_acquisition_1507()') is null then
  alter function lumen_privacy.policy() rename to policy_before_acquisition_1507;
 end if;
end $$;
create or replace function lumen_privacy.policy()
returns table(ns text,rel text,uid_col text,actor_col text,key_col text,action text)
language sql stable security definer set search_path='' as $$
 select * from lumen_privacy.policy_before_acquisition_1507()
 union all values ('lumen_commands','acquisition_sources','identity',null::text,null::text,'delete')
$$;
revoke all on function lumen_privacy.policy(), lumen_privacy.policy_before_acquisition_1507()
 from public, anon, authenticated, service_role;
select lumen_privacy.install_guards();

-- One row per player who arrived between the two instants: the origin and what followed.
-- A player is an identity and the guests merged into it; days are Paris days.
create or replace function lumen_commands.acquisition_players(p_from timestamptz, p_to timestamptz)
returns table(identity uuid, source text, campaign text, content text, domain text, method text, platform text, entry text,
 destination text, opened_platform text, day0 date, began_guest boolean, converted boolean, existing boolean, internal boolean,
 q1 boolean, q6 boolean, q7 boolean, d1 boolean, d7 boolean)
language sql stable security definer set search_path = '' as $$
 with s as (
  select a.*, (a.opened_at at time zone 'Europe/Paris')::date day0, coalesce(u.is_anonymous, false) guest, m.account
  from lumen_commands.acquisition_sources a join auth.users u on u.id = a.identity
  left join lumen_commands.guest_merges m on m.guest = a.identity
  where a.arrived_at >= p_from and a.arrived_at < p_to
 ), who as (
  select s.identity, s.identity as owner from s
  union select s.identity, m.guest from s join lumen_commands.guest_merges m on m.account = s.identity
 ), wins as (
  select w.identity, x.quest_id, x.at from who w cross join lateral (
   select l.request->>'questId' quest_id, l.recorded_at at from lumen_commands.legacy_receipts l where l.user_id = w.owner
   union all select c.request->>'questId', c.recorded_at from lumen_commands.canonical_receipts c where c.user_id = w.owner) x
 ), days as (
  select w.identity, (r.started_at at time zone 'Europe/Paris')::date d from who w join lumen_commands.ranking_runs r on r.user_id = w.owner
  union select identity, (at at time zone 'Europe/Paris')::date from wins
  union select w.identity, unnest(j.days) from who w join lumen_commands.guest_journeys j on j.guest = w.owner
 )
 select s.identity, s.source, s.campaign, s.content, s.domain, s.method, s.platform, s.entry, s.destination, s.opened_platform, s.day0,
  s.guest or s.converted_at is not null, s.converted_at is not null, s.account is not null,
  exists(select 1 from lumen.internal_capabilities i where i.user_id in (s.identity, s.account)),
  exists(select 1 from wins w where w.identity = s.identity and w.quest_id = 'base-q001'),
  exists(select 1 from wins w where w.identity = s.identity and w.quest_id = 'base-q006'),
  exists(select 1 from wins w where w.identity = s.identity and w.quest_id = 'planned-real-01-q07'),
  exists(select 1 from days d where d.identity = s.identity and d.d = s.day0 + 1),
  exists(select 1 from days d where d.identity = s.identity and d.d = s.day0 + 7)
 from s
$$;
revoke all on function lumen_commands.acquisition_players(timestamptz, timestamptz) from public, anon, authenticated, service_role;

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
    and (p_include_internal or not exists(select 1 from lumen.internal_capabilities i where i.user_id = u.id))
    and not exists(select 1 from lumen_commands.acquisition_sources a where a.identity = u.id)),
  'total', (select body from grouped where dim = 'total'),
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

notify pgrst, 'reload schema';
commit;
