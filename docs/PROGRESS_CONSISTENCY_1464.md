# Cohérence des progressions (#1464)

`scripts/progress-consistency-audit.sql` compare, en **lecture seule**, ce que quatre sources disent
des mêmes joueurs : les victoires reçues, la progression enregistrée, les achats et droits, les
scores publiés. Aucune migration, aucune tâche programmée, aucune écriture (transaction
`read only`, annulée à la fin).

## Lancer
Dans l'éditeur SQL, par l'exploitant. Bornes en tête du fichier : 100 comptes, les derniers actifs
sur 30 jours, 15 s au plus. Le résultat ne contient que des nombres : ni identifiant, ni pseudo, ni
adresse. Élargir par paliers seulement si la durée reste basse : chaque profil lu pèse jusqu'à 1 Mo.

## Lire
| Gravité | Sens |
|---|---|
| `anomaly` | Doit être absent. Perte (`loss`), double récompense (`duplicate`) ou désaccord (`divergence`). |
| `information` | Situation normale, nommée pour ne pas être prise pour une corruption : score en route, temps jamais publié parce que le joueur était hors classement, partie rejouée dans les 15 minutes, temps importé à l'inscription au classement, droit offert, victoire en attente sur un appareil. |
| `scope` | Nombre de comptes réellement examinés. |

Écartés volontairement : invités fusionnés (leurs scores sont partis vers le compte), quêtes remises
à zéro, joueurs retirés du classement, anciennes grilles.

## Si une anomalie apparaît
L'audit ne répare rien, et rien ne se répare automatiquement.

1. Relancer une fois : une victoire peut arriver entre deux lectures d'une base occupée.
2. Lire l'historique des incidents ([bug-history](architecture/bug-history.md)) et la version servie.
3. Retrouver les comptes concernés seulement dans le dossier d'assistance prévu
   ([SUPPORT_574](SUPPORT_574.md)), jamais dans un ticket.
4. Corriger la **cause** d'abord, avec un test qui échoue avant la correction.
5. Réparer ensuite par une migration ou une procédure dédiée : essai sur base jetable, copie des
   lignes d'origine, règle « jamais moins que ce que le joueur a », et accord explicite du
   propriétaire pour la production.

| Constat | Source qui fait foi |
|---|---|
| Quête ou parties manquantes | les reçus de victoire (`canonical_receipts`, `legacy_receipts`) |
| Récompense en double | le premier reçu ; ne jamais retirer d'éclats sans décision du propriétaire |
| Éclats différents | `wallet_authority` |
| Achat sans droit | `purchases` ; `sync_purchase_entitlements` recrée le droit |
| Score absent ou moins bon | la réponse `confirmed` dans `ranking_runs` |

## Preuves et limites
`scripts/progress-consistency-tests.mjs` (job `ledger-sql`) joue de vraies commandes sur des comptes
fictifs : dix situations saines sans fausse alerte, neuf corruptions nommées une par une. Les
protections de la base refusent ces corruptions ; le test les contourne exprès sur la base jetable.

L'audit ne voit pas une victoire qui n'a jamais quitté un appareil muet, ni un temps joué avant les
reçus. Il ne compare pas l'expérience (XP) au détail, faute de reçu pour les plus anciennes quêtes.

Première lecture en production, le 29/12/2026, sur les 30 derniers comptes actifs : aucune anomalie.
Environ 184 temps éligibles d'un seul compte, joués du 9 au 29 novembre, n'ont jamais été publiés.
C'est le cas connu de #962 : un compte alors hors classement, dont l'appareil a archivé les envois. Sa
progression est complète. Les publier aujourd'hui serait une décision de classement, non une réparation.
