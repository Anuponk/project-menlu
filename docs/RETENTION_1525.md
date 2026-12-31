# Du premier lancement au retour à J+7 (#1525)

Référence établie **avant** le changement du tutoriel (#1317), pour pouvoir juger son effet. Elle
n'ajoute ni collecte, ni table, ni événement : elle relit les parcours de #1504
([ANALYTICS_1504](ANALYTICS_1504.md)). Les résultats de production sont dans le ticket, jamais ici.

**Refaire la mesure** : coller [`scripts/retention-baseline.sql`](../scripts/retention-baseline.sql) dans
l'éditeur SQL. Une lecture, des agrégats, aucune identité ; un segment de moins de dix profils n'est
pas montré, seulement compté. Vérifiée sur des parcours fictifs par
`scripts/fixtures/retention-baseline-1525.sql` (job `canonical-ledger`).

| Mesure | Définition | Dénominateur |
|---|---|---|
| Débutants | profil invité créé depuis 30 jours, première quête commencée ou aucune partie | — |
| Q1, Q2, Q6 gagnées | victoire reçue, ou réussie sur l'appareil sans reçu | débutants |
| Q6 → Q7 | démarrage Q7 attesté (journal ou run enregistré) strictement après la première victoire Q6 datée | victoires Q6 datées (`q6_victoire_datee`) |
| Compte | rattachement à un compte **nouveau** | débutants |
| Premier défi | partie de type défi vue par le journal de l'appareil | débutants mesurés |
| J+1, J+7 | activité ce jour-là précisément (Paris) | cohortes dont la journée est écoulée |
| Revenu un jour | activité un autre jour que le premier | cohortes de J+7 |

- **Écartés et comptés à part** : comptes internes, automates probables, joueurs déjà avancés sur leur
  appareil, joueurs qui retrouvent un compte existant.
- **Fusion invité / compte** : une seule personne, suivie après la création du compte.
- **Arrêt** : dernier point connu après 24 h de silence. `unknown` veut dire « cause non observée »,
  jamais « abandon ».

Une victoire Q6 est datée par le reçu, ou à défaut par le dernier signal du journal si la
victoire y est observée sans reçu. Un run terminé sans date de victoire fiable reste dans
`q6_gagnee`, sans entrer dans le dénominateur de transition. Un reçu Q7 seul ne prouve pas
le démarrage ; égalité de dates et départ Q7 antérieur ne comptent pas. Une réception tardive
peut sous-compter la transition : les dates ne sont pas inventées.

**Limites.** Un jeu ouvert sans commencer de quête n'a pas de profil : le premier lancement est
sous-compté ; le premier Gardien n’est pas observé séparément, ne pas l’assimiler à la première action. Plateforme, source, version et défi n'existent que depuis #1504 (25/12/2026) ; avant, ils
sont « inconnus ». Un joueur qui efface ses données ou change d'appareil compte deux fois. Un joueur qui
crée son compte sans passer par l'invité n'est pas dans la cohorte. Un profil invité rattaché est
effacé après 30 jours (#1294) : relire chaque mois, pas plus tard.

**Lire l'effet de #1317** : comparer les cohortes créées avant et après sa mise en ligne, à au moins
30 débutants de chaque côté. En dessous, aucun écart n'est interprétable.
