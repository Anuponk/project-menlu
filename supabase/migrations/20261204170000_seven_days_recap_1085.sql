-- #1085 « Mes 7 derniers jours »: a personal recap read on demand from Mon espace.
--
-- * No new table and no new collection: it counts rows that already exist, for the
--   caller only — victory receipts (canonical and legacy quests) and Daily Challenge
--   attempts.
-- * One function, read-only (STABLE), for a signed-in account, free. Never for
--   another account, never for anon.
-- * Seven days in Paris time, today included. Server dates only (recorded_at,
--   started_at): a date claimed by a device is not used.
-- * No streak, no comparison, no rank: six counts.
-- * Re-applying this migration is safe. Rollback: drop the function.
begin;

create or replace function public.lumen_my_seven_days(p_expected_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 today date:=(clock_timestamp() at time zone 'Europe/Paris')::date;
 first_day date;
 since timestamptz;
 v jsonb;
begin
 if me is null or p_expected_user_id is distinct from me then
  raise exception using errcode='42501',message='account_mismatch';end if;
 first_day:=today-6;
 since:=first_day::timestamp at time zone 'Europe/Paris';
 with wins as (
  select c.recorded_at,c.request,c.outcome from lumen_commands.canonical_receipts c where c.user_id=me and c.recorded_at>=since
  union all
  select l.recorded_at,l.request,l.outcome from lumen_commands.legacy_receipts l where l.user_id=me and l.recorded_at>=since
 ), facts as (
  select (w.recorded_at at time zone 'Europe/Paris')::date as day,
   w.outcome->'firstCompletion'='true'::jsonb as first_time,
   -- Badges this victory added: held afterwards, not held before.
   (select count(*) from jsonb_each(case when jsonb_typeof(w.outcome->'savedPerformance'->'badges')='object'
      then w.outcome->'savedPerformance'->'badges' else '{}'::jsonb end) b
     where b.value='true'::jsonb and coalesce(w.outcome->'priorBadges'->b.key,'false'::jsonb)<>'true'::jsonb) as new_badges,
   -- A personal record improved: an earlier best time existed and this run beats it.
   (w.outcome->'firstCompletion'='false'::jsonb
    and w.request->'facts'->>'seconds' ~ '^[0-9]{1,6}$'
    and jsonb_typeof(w.outcome->'priorPerformance'->'bestTime')='number'
    and (w.request->'facts'->>'seconds')::numeric<(w.outcome->'priorPerformance'->>'bestTime')::numeric) as improved
  from wins w
 ), dailies as (
  select (d.started_at at time zone 'Europe/Paris')::date as day
  from lumen_commands.daily_runs d where d.user_id=me and d.started_at>=since
 )
 select jsonb_build_object(
  'from',first_day,'to',today,
  'quests',(select count(*) from facts),
  'new_quests',(select count(*) from facts where first_time),
  'badges',(select coalesce(sum(new_badges),0) from facts),
  'records',(select count(*) from facts where improved),
  'dailies',(select count(*) from dailies),
  'days',(select count(*) from (select day from facts union select day from dailies) x)
 ) into v;
 return v;
end $$;
revoke all on function public.lumen_my_seven_days(uuid) from public,anon;
grant execute on function public.lumen_my_seven_days(uuid) to authenticated;
comment on function public.lumen_my_seven_days(uuid) is
 '#1085 personal recap of the last seven Paris days for the caller only: counts over existing receipts and Daily Challenge attempts. Read-only.';

notify pgrst, 'reload schema';
commit;
