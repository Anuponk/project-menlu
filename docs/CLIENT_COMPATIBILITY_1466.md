# Versions anciennes du jeu (#1466)

Le jeu est le même code partout : site, application installée (PWA) et application Android, dont la
coque affiche le site. « Ancienne version » veut dire deux choses distinctes : une **page gardée en
cache**, et une **coque Android** plus ancienne.

## Versions encore vues
Relevé agrégé du 29/12/2026, sur 21 jours (`outbox_health`).

| Client | Versions vues |
|---|---|
| Page du jeu | de `+904` (3 décembre) à `+1082` ; la grande majorité a moins de 10 jours |
| Coque Android | `1.0.10` (12), `1.0.11` (13), `1.0.12` (14) |

## Matrice
| Situation | Preuve | Résultat |
|---|---|---|
| Ancienne page, base actuelle : victoires, indices, classement, reprise après panne | `outage-matrix-tests.mjs --client <commit>`, vrai code du commit et vrai SQL | `3fee4b6` (3/12), `d9acf07` (20/12) et `6c062a4` (27/12) : rien de perdu, doublé ni bloqué |
| Ancienne page et page à jour sur le même compte | même essai : un appareil de chaque | identique au compte témoin |
| Mise à jour avec des victoires en attente | même essai : la file écrite par l'ancien code est relue par le nouveau | identique au compte témoin |
| Page en cache, nouveau service worker, partie en cours | `service-worker-update-browser-tests.mjs`, `service-worker-cache-tests.mjs` | partie, progression et file conservées |
| Page à jour, base pas encore migrée | reçu « fonction absente » géré par chaque appel ; `release-compatibility.json` classe chaque migration | l'ancien chemin reste utilisé |
| Retour à une version plus ancienne | `release-rollback-check.py` ([DAILY_RELEASE_1498](DAILY_RELEASE_1498.md)) | refusé avant #1279 : elle ne lit pas les sauvegardes compactées |

## Règles
- Version la plus ancienne garantie : `3fee4b6`. La CI rejoue cette version et la dernière publiée
  avant ce lot. Relever la borne seulement si le relevé ne la voit plus depuis 30 jours.
- **Interdit un déploiement** : une migration qui retire ou change une fonction appelée par la version
  garantie, ou qui refuse ses envois. L'essai ci-dessus doit alors échouer.
- **Interdit un retour arrière** : toute version antérieure à #1279.
- Une ancienne page se met à jour d'elle-même à l'ouverture suivante ; ses envois restent en file.

## Limites
Les écrans des anciennes versions ne sont pas rejoués, seulement leurs envois et leurs files. Aucun
téléphone réel : la recette Android de [TESTING](../android/TESTING.md) reste nécessaire, avec une
coque `1.0.10` mise à jour depuis le Play Store pendant une victoire en attente.
