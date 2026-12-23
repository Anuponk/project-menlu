-- #1436: owner decision of 2026-12-23 — the summarised gameplay events (victories, attempts,
-- hints) are purged after 90 days too, like the non-gameplay ones. No code reads them for
-- progression, saves, purchases, rankings or recovery (checked on main 653beec6); their daily
-- totals and each player's first and last visit stay in the summary (#1436). Audience events
-- keep their 13-month retention. The watermark guard and the 20 000-row bound are unchanged.
-- Rollback: the previous body is 20261223140000_analytics_rollup_1436.sql (allowlist only).
create or replace function lumen_commands.purge_rolled_analytics(p_keep interval default interval '90 days', p_limit integer default 20000)
returns integer language plpgsql security definer set search_path='' as $$
declare v_cut timestamptz; removed integer;
begin
  if p_keep is null or p_keep < interval '30 days' then
    raise exception using errcode = '22023', message = 'analytics_retention_too_short';
  end if;
  if p_limit is null or p_limit not between 1 and 50000 then
    raise exception using errcode = '22023', message = 'analytics_retention_limit_invalid';
  end if;
  select least(s.rolled_until, statement_timestamp() - p_keep) into v_cut from lumen_commands.analytics_rollup_state s;
  if v_cut is null then return 0; end if; -- nothing summarised yet: nothing is deleted
  delete from lumen.analytics_events e where e.ctid = any(array(
    select x.ctid from lumen.analytics_events x
     where x.occurred_at < v_cut and coalesce(x.properties->>'basis', '') <> 'audience' -- purge-gameplay-1436
     order by x.occurred_at limit p_limit));
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function lumen_commands.purge_rolled_analytics(interval, integer) from public, anon, authenticated, service_role;
