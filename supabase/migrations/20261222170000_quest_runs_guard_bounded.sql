-- Sauvegarde du profil : le contrôle des essais de quête lit la carte du joueur une fois.
-- Le déclencheur lumen_commands.protect_quest_runs s'exécute à chaque écriture de
-- lumen.profile_snapshots (sauvegarde, validation de quête). Pour chaque quête du joueur,
-- il évaluait new.payload->'canonicalQuestState' : la carte entière (≈ 600 à 850 ko pour
-- les gros profils) était recopiée autant de fois qu'il y a de quêtes. Mesure locale,
-- 1 454 quêtes : 100 à 107 ms sur 146 à 160 ms d'écriture ; 31 à 41 ms après correction.
--
-- Correction : la carte est lue une fois dans une variable. Mêmes comparaisons, mêmes
-- refus, mêmes messages, même ordre. Aucune donnée ni aucun droit ne change.
-- Fonction seulement, rejouable.
do $migration$
declare
 definition text;
 declaration constant text:='declare r record;incoming jsonb;';
 lookup constant text:='incoming:=new.payload->''canonicalQuestState''->r.quest_id;';
begin
 select pg_get_functiondef('lumen_commands.protect_quest_runs()'::regprocedure) into definition;
 if position('quest-runs-guard-bounded' in definition)>0 then return;end if;
 if (length(definition)-length(replace(definition,declaration,'')))/length(declaration)<>1
  or (length(definition)-length(replace(definition,lookup,'')))/length(lookup)<>1 then
  raise exception 'Unexpected protect_quest_runs definition';
 end if;
 definition:=replace(definition,declaration,declaration||E'\n new_states jsonb:=new.payload->''canonicalQuestState''; -- quest-runs-guard-bounded');
 execute replace(definition,lookup,'incoming:=new_states->r.quest_id;');
end $migration$;
