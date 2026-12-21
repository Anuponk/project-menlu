-- Fin de quête : l'envoi du classement ne recalcule plus tout l'historique du joueur.
-- lumen_ranking_begin (appelé au début de l'essai, puis renvoyé avant chaque
-- lumen_ranking_finish) a mesuré 5,3 s en médiane, 18,4 s au p95 et 21 erreurs 500 sur
-- 103 appels le 21/12/2026 de 19 h 10 à 19 h 40 en production.
--
-- Cause, déjà corrigée pour le Défi du jour (20261217090000_daily_begin_fast.sql) :
-- ranking_auto réécrit ranking_members.participating même sans changement. Le
-- déclencheur ranking_points_on_membership relit alors l'historique du joueur
-- (2,7 s mesurées pour le plus gros profil) et recalcule chacune de ses quêtes.
--
-- Correction : ranking_begin passe par ranking_ensure_member. Un joueur déjà inscrit
-- sous le même pseudo n'est plus réécrit. Première inscription, pseudo changé et
-- désinscription gardent ranking_auto, donc l'import de l'historique.
-- Les points d'une quête suivent toujours ses propres déclencheurs (scores, badges,
-- quête résolue sans temps officiel). Règles, délai de 15 minutes, droits et données
-- inchangés. Fonction seulement, rejouable.
do $migration$
declare
 definition text;
 needle constant text:='perform lumen_commands.ranking_auto(p_started_at);';
 replacement constant text:='perform lumen_commands.ranking_ensure_member(p_started_at); -- ranking-begin-fast';
begin
 if to_regprocedure('lumen_commands.ranking_ensure_member(timestamptz)') is null then
  raise exception 'ranking_ensure_member is required first';
 end if;
 select pg_get_functiondef('lumen_commands.ranking_begin(text,text,integer,timestamptz)'::regprocedure) into definition;
 if position('ranking-begin-fast' in definition)>0 then return;end if;
 if (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Unexpected ranking_begin definition';
 end if;
 execute replace(definition,needle,replacement);
end $migration$;
