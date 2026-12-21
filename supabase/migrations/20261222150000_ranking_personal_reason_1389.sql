-- #1389 · Revoir un résultat dit pourquoi le record personnel n'est pas classé.
--
-- Constat du 21/12/2026 sur Le Vitrail : un record officiel personnel de 169 s
-- (révision 0) sans aucun score public. Le serveur avait reçu la victoire et l'avait
-- refusée pour une raison connue : l'essai avait commencé une minute après un essai
-- classé abandonné, sous la règle des 15 minutes entre deux essais classés d'une
-- même grille (#851). Juste après la victoire, l'écran le disait. Revu plus tard,
-- il affichait « Aucun temps compétitif pour cette révision », car le classement ne
-- renvoyait pas ce motif.
--
-- ranking_board et competition_ranking (type quest, lu par la revue V2) ajoutent
-- `personalReason` lorsque le joueur n'a pas de place : le motif
-- de son dernier essai terminé et refusé sur cette grille. `cooldown` : l'essai a
-- commencé moins de 15 minutes après un essai classé. `not_qualifying` : la victoire
-- ne remplissait pas les conditions officielles. Sinon null. Rien d'autre ne change :
-- ni l'admission, ni les scores, ni les places ; aucune donnée n'est écrite ni
-- réécrite. Patch en place, appliqué une seule fois (marqueur `1389-personal-reason`),
-- comme #1226 et #1294. Retour arrière : la migration de #1294 reconstruit ce corps
-- sans le champ, et un client qui ignore le champ reste correct.
begin;

do $patch$
declare d text; needle text; replacement text;
begin
  select pg_get_functiondef('lumen_commands.ranking_board(text,integer)'::regprocedure) into d;
  if strpos(d, '1389-personal-reason') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$ 'personal',(select row from packed where mine),
$f$;
    replacement := $r$ 'personal',(select row from packed where mine),
 -- 1389-personal-reason: why the caller's last finished run on this grid has no place.
 'personalReason',case when not exists(select 1 from packed where mine) then
  (select case when x.eligible then 'not_qualifying' else 'cooldown' end from lumen_commands.ranking_runs x
    where x.user_id=u and x.quest_id=p_quest_id and x.grid_revision=p_grid_revision and x.result->>'status'='ineligible'
    order by x.issued_at desc limit 1) end,
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected ranking_board definition'; end if;
    execute replace(d, needle, replacement);
  end if;

  -- Same field for the quest kind of competition_ranking, which the review of a
  -- result reads (V2): same rule, same marker.
  select pg_get_functiondef('lumen_commands.competition_ranking(text,text,integer,date,text,integer,integer)'::regprocedure) into d;
  if strpos(d, '1389-personal-reason') = 0 then
    d := replace(d, E'\r\n', E'\n');
    needle := $f$    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='week' then
$f$;
    replacement := $r$    'personal',(select to_jsonb(r) from ranked r where mine limit 1),
    -- 1389-personal-reason: why the caller's last finished run on this grid has no place.
    'personalReason',case when not exists(select 1 from ranked where mine) then
     (select case when x.eligible then 'not_qualifying' else 'cooldown' end from lumen_commands.ranking_runs x
       where x.user_id=u and x.quest_id=p_id and x.grid_revision=p_grid_revision and x.result->>'status'='ineligible'
       order by x.issued_at desc limit 1) end,
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by position) from ranked r where position>p_offset and position<=p_offset+p_limit),'[]'::jsonb),
    'offset',p_offset,'more',(select count(*) from ranked)>p_offset+p_limit)
  into result;
 elsif p_kind='week' then
$r$;
    needle := replace(needle, E'\r\n', E'\n'); replacement := replace(replacement, E'\r\n', E'\n');
    if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then raise exception 'Unexpected competition_ranking definition'; end if;
    execute replace(d, needle, replacement);
  end if;
end $patch$;

notify pgrst, 'reload schema';
commit;
