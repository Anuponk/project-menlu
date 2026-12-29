# Montée en charge hors production (#1468)

`scripts/load-test.mjs`, lancé à la main sur un PostgreSQL **local et jetable**. Toute autre adresse
est refusée. Hors CI : une mesure de durée n'y serait pas fiable.

```bash
PGPASSWORD=… node scripts/load-test.mjs --steps 5,10,20,40,80,160 --seconds 12
```

Les joueurs arrivent à un rythme fixe, que le serveur suive ou non, et partagent 10 connexions. Un
palier n'est plus tenu quand la file s'allonge au lieu de se vider. Parcours : 35 % démarrages, 45 %
fins de quête complètes (départ, victoire, score), 20 % tableaux de classement.

## Mesure du 29/12/2026 (2 processeurs, client et base sur la même machine)
| Palier | Servis | P50 | P95 | Fin de quête, P95 | Transféré | Retour au calme |
|---|---|---|---|---|---|---|
| 5/s | 5/s | 8 ms | 66 ms | 70 ms | 1 Mo | 22 ms |
| 20/s | 20/s | 8 ms | 66 ms | 69 ms | 3,7 Mo | 36 ms |
| 80/s | 80/s | 6 ms | 74 ms | 96 ms | 13,5 Mo | 34 ms |
| **160/s** | **111/s** | 1,7 s | 5,4 s | 5,5 s | 32 Mo | 5,4 s |

- **Premier palier non tenu : 160 parcours par seconde.** La saturation se situe entre 80 et 160.
- Aucune erreur ; 1 785 victoires enregistrées, aucune absente de la progression.
- Retour de 100 joueurs ensemble : 127 ms, 4,5 Mo.

## Points à surveiller
| Constat | Coût | Quand |
|---|---|---|
| Première victoire d'un compte déjà avancé | 0,7 s à 120 quêtes, 2,8 s à 600 | une fois par compte |
| Entrée au classement d'un joueur déjà avancé (reprise de ses anciens temps) | jusqu'à 7 s à 600 quêtes | une fois par compte |

Une base plus lente que cette machine peut dépasser le délai maximal d'un appel dans ces deux cas.
Cela concerne un invité très avancé qui crée son compte. L'appel est alors refait plus tard, sans perte ;
il n'aboutira que si la base répond à temps.

Le volume compte autant que la vitesse : un démarrage complet pèse de 3 Ko à 257 Ko selon le joueur.

## Limites
Ces chiffres **ne prédisent pas** Supabase Free : processeur partagé et plus lent, disque et mémoire
limités, réseau et sécurité devant la base, autre projet sur la même instance. Ils servent à comparer
deux versions du code sur une même machine. Les appels viennent d'un seul programme ; 100 comptes
fictifs seulement ; notifications, paiements et cockpit ne sont pas joués.
