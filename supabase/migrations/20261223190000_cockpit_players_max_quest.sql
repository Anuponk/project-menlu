-- Cockpit Joueurs 360°: the highest quest a player has reached, as its catalogue number
-- (quest_rules.rules->>'ordinal'). All-time, not bound to the window; a quest counts once it is
-- started as a ranked run, solved (authority) or kept in the legacy progress, for the account and
-- every guest merged into it (#1378). One bounded read per listed row (25 at most).
-- Text patch of the installed function (CRLF-safe), idempotent.
-- Rollback: reapply 20261221120000_cockpit_players_guests_1378.sql.
do $patch$
declare
  sig constant regprocedure := 'lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean)'::regprocedure;
  d text; patched text;
begin
  d := replace(pg_get_functiondef(sig), E'\r', '');
  if position('players-max-quest' in d) > 0 then return; end if;
  patched := replace(d,
    '      commerce.data as commerce,
      (select n.native_version',
    '      commerce.data as commerce,
      (select max((q.rules->>''ordinal'')::integer) from lumen_commands.quest_rules q -- players-max-quest
        where q.quest_id in (
          select r.quest_id from lumen_commands.ranking_runs r where r.user_id=any(pid.ids)
          union all
          select s.quest_id from lumen_commands.quest_run_authority s
           where s.user_id=any(pid.ids) and s.projection->>''solved''=''true'')
          or q.legacy_index in (select g.puzzle_id from lumen.progress g where g.user_id=any(pid.ids))) as max_quest,
      (select n.native_version');
  if patched = d then raise exception 'lumen_cockpit.players: needle not found'; end if;
  execute patched;
end $patch$;
notify pgrst, 'reload schema';
