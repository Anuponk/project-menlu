# Inventaire des compatibilités historiques (#1473)

Rien n'est supprimé ici. Un retrait se fait dans son propre ticket, avec test et preuve d'absence
d'usage. « Appels » : compteur PostgreSQL cumulé **depuis le 01/08/2026** ; il prouve un usage passé, pas
un usage actuel, et un compteur nul ne prouve pas qu'aucun joueur n'est concerné.

| Ancien chemin | Protège | Test | Appels | Condition de retrait |
|---|---|---|---|---|
| File de victoires V1 (`lumenCanonicalVictoryOutboxV1:`) relue par la file durable | une victoire enregistrée par une version d'octobre, jamais envoyée | `canonical-durable-outbox-tests`, `canonical-outbox-tests` | — (local à l'appareil) | aucun moyen de compter les appareils : **garder** |
| `lumen_commit_canonical_victory` (sans faits de partie) | l'envoi de ces victoires V1 | `canonical-ledger-client-tests` | 55 | seulement avec la file V1 |
| `lumen_get_quest_command` + lecture du profil | un serveur sans la lecture groupée #697 | `quest-command-tests` | 2 233 | absente de tout serveur réel depuis #697 : **candidat**, après 30 jours sans hausse du compteur |
| Commande à 4 arguments (`lumen_commit_quest_command`) | pages d'avant #1425 et serveur sans version légère | `outage-matrix-tests --client 3fee4b6` | inclus dans 7 147 | quand la version garantie ([#1466](CLIENT_COMPATIBILITY_1466.md)) dépasse #1425 |
| `lumen_cas_profile` complet | repli si le résumé ou la différence ne suffit pas | `profile-patch-save-tests` | 6 030 | **garder** : filet de sécurité actuel, pas un vestige |
| Défis V1 et `social_challenges` (`compatibleRead`) | anciens liens de défi et anciennes pages | `social-challenge` et fixtures liées | 32 376 et 46 651 | relever le compteur deux fois à 30 jours d'écart |
| `lumen_send_feedback` v2, v3 | page à jour devant un serveur ancien | `feedback` (Node) | 1 et 5 | **supprimable** : la v4 est en production ; même date que #1437 (22/01/2027) |
| Sauvegarde locale non compactée | retour à une version d'avant #1279 | `packed-storage-browser`, `release-rollback-check.py` | — | retour déjà refusé ; la **lecture** de l'ancien format reste indispensable |
| Numéros de quête historiques (`legacyIndex`, `solved`) | toute progression commencée avec le catalogue 1.0 | `quest-parity-matrix-tests`, `legacy-command-client-tests` | — | **ne jamais retirer** |
| Blocs d'écran V1 masqués, gardes `v2Shell.active()` (29 lignes) | démarrage et une quinzaine de suites navigateur | suites navigateur | — | décision du propriétaire du 23/12 : garder (#1440) |

**Cas encore utilisé, vérifié** : la commande d'avant #1425 est réellement jouée par la page du 3 décembre
dans la CI ; la retirer ferait échouer `ledger-sql`.
**Cas supprimable, vérifié** : les replis `lumen_send_feedback` v2 et v3 ne servent que si la v4 manque ;
`rpc-contracts.mjs` a confirmé sa présence en production le 29/12/2026.
