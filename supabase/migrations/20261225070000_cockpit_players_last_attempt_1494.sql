-- #1494 · Cockpit Joueurs 360°: « Dernière tentative » is the latest of the last campaign
-- attempt and the last daily challenge started, for the account and every guest merged into
-- it (#1378). activity.lastKind says which one ('quest' or 'daily'; null when neither).
-- Both sources share the same reading window (30 days, or the asked period when it goes
-- further back). lastQuest, lastResolved and every count stay campaign only.
-- Text patch of the installed function (CRLF-safe), idempotent.
-- Rollback: reapply 20261221120000_cockpit_players_guests_1378.sql, then
-- 20261223190000_cockpit_players_max_quest.sql.
do $patch$
declare
  sig constant regprocedure := 'lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean)'::regprocedure;
  d text; patched text;
begin
  d := replace(pg_get_functiondef(sig), E'\r', '');
  if position('players-last-attempt' in d) > 0 then return; end if;
  patched := replace(d,
    '        ''last'',(select max(started) from history)) data,',
    '        ''last'',(select max(l.at) from last_plays l), -- players-last-attempt
        ''lastKind'',(select l.kind from last_plays l where l.at is not null order by l.at desc,l.kind desc limit 1)) data,');
  if patched = d then raise exception 'lumen_cockpit.players: last needle not found'; end if;
  d := patched;
  patched := replace(d,
    '      ), chosen as (
        select * from history r where',
    '      ), last_plays as (
        select ''quest'' as kind,max(h.started) as at from history h
        union all
        select ''daily'',max(dr.started_at) from lumen_commands.daily_runs dr
        where dr.user_id=any(pid.ids)
          and dr.started_at>=least(p_from,today-30)::timestamp at time zone ''Europe/Paris''
          and dr.started_at<greatest(p_until,today+1)::timestamp at time zone ''Europe/Paris''
      ), chosen as (
        select * from history r where');
  if patched = d then raise exception 'lumen_cockpit.players: history needle not found'; end if;
  execute patched;
end $patch$;
notify pgrst, 'reload schema';
