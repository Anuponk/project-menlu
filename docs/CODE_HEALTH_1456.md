# Prévenir la dette et les tests instables (#1456)

## Types des données critiques (#1470)
`npm run types:check` relit dix modules avec `types/lumen.d.ts` : faits d'une partie, profil,
réponses Supabase, reçus, droits Premium, scores et grilles. Le jeu reste en JavaScript natif : les
annotations sont des commentaires, et `types/` n'est ni importé ni publié.

- **Ajouter un module** : première ligne `// @ts-check`, annotations, puis son nom dans `tsconfig.json`.
- **Point de départ** : 10 modules sur 334. Suivants possibles, par nombre d'écarts à traiter :
  `ranking.js`, `stripe-checkout.js`, `durable-canonical-outbox.js`, puis `cloud-profile.js` (37).
- **Limite** : l'option des valeurs absentes (`strictNullChecks`) est éteinte. Elle signale surtout des
  cas déjà vérifiés autrement par le code. Une réponse Supabase reste à contrôler à l'exécution.

`scripts/types-tests.mjs` prouve qu'un champ manquant et un type incompatible sont signalés.

## Structure : cycles, tests oubliés, code mort (#1469, #1475)
`npm run structure:check` lit `src/` sans l'exécuter. Son résumé apparaît dans le job `node`.

| Contrôle | Effet |
|---|---|
| Nouveau cycle d'imports, avec son chemin exact | bloque |
| Import introuvable | bloque |
| Test ou fixture SQL que la CI ne lance pas | bloque |
| Export que personne n'utilise, fonction copiée, module qui grossit de plus de 10 % | informe |

Référence du 29/12/2026 : 334 modules, **aucun cycle**, un export mort (retiré), aucune fonction
copiée à l'identique. Une exception s'inscrit dans `scripts/architecture-baseline.json` avec un motif et
un ticket ; sans eux, le contrôle échoue.

**Limites** : un import dont le chemin est calculé n'est pas suivi (deux modules du catalogue), et un
import dynamique ne compte pas dans les cycles, car il se charge plus tard. Un nom utilisé seulement par
un test ou un outil n'est pas dit mort. Seules les fonctions copiées à l'identique sont vues.

## Tests instables (#1476)
`node scripts/flaky-tests.mjs --runs 300` lit les passages CI et leurs relances (deux à trois minutes).

| Résultat | Sens |
|---|---|
| Variable | échec puis réussite **au même commit** : test instable, donc défaut à corriger |
| Durable | échec à chaque passage du commit : vraie régression |
| Sans réponse | jamais relancé : rien n'est prouvé |
| Arrêt sans échec de test | délai dépassé ou machine perdue |

Relevé du 29/12/2026, 300 passages :

| Suite | Variable | Cause | Suite donnée |
|---|---|---|---|
| `v2-sky` | 8 | langue de la fixture perdue | corrigé par #1428 ; plus de cas prouvé depuis le 23/12 |
| `sky-navigation` | 5 | clic en concurrence avec l'invitation au défi | corrigé par #1538 |
| `account-session` | 5 | page remplacée pendant une lecture (3) ; diagnostic sans champ (2) | relance déjà prévue par #1483, étendue ; #1541 |
| `canonical-replay` | 4 | chrono attendu pile sur la seconde (2) ; page remplacée (2) | fixture décalée d'une demi-seconde ; #1483 |
| `offline-network`, `opening-recovery` | 1 chacune | inconnue | à surveiller |

Règles : une relance ne corrige rien, une assertion n'est jamais assouplie pour passer, et chaque suite
variable a son ticket dans `scripts/flaky-tickets.json`.

## Contrats avec Supabase (#1471)
`node scripts/rpc-contracts.mjs` confronte tous les appels du jeu (202 appels, 170 fonctions) aux
signatures d'une base reconstruite : argument renommé, argument devenu obligatoire, fonction fermée ou
absente. Chaque écart cite la ligne qui appelle et la dernière migration qui définit la fonction. Un
argument facultatif de plus passe. `--signatures fichier.json` compare à une autre base ; le 29/12/2026,
aucune signature rompue en production. Le contenu des réponses critiques est éprouvé par
`outage-matrix-tests` et `guest-signup-matrix-tests`, invité et connecté.

## Budgets serveur (#1472)
`node scripts/server-budgets.mjs` mesure six parcours pour un profil de 60 et un de 600 quêtes.

| Mesure | Marge | Pourquoi |
|---|---|---|
| Blocs lus par PostgreSQL | 40 % | varie peu d'une machine à l'autre : bloquant |
| Taille des réponses | 15 % | ce que paie le téléphone : bloquant |
| Nombre d'appels | 0 | bloquant |
| Millisecondes | — | affichées seulement : une machine partagée ne peut pas en juger |

Repère : un appareil à jour reçoit 100 octets au démarrage au lieu de 231 Ko. Quatre mesures de suite
varient de moins de 10 %. La CI vérifie aussi qu'un ralentissement volontaire est vu. **Réviser** : si la
hausse est voulue, l'expliquer dans la PR puis `--write` sur une base neuve (`migration-recipe.py --keep`).

## Recette des migrations (#1474)
`python3 scripts/migration-recipe.py` crée son propre PostgreSQL temporaire, rejoue les étapes de
`ledger-sql`, vérifie les contrats et détruit tout. `--from <commit>` part de la base de ce commit et
applique deux fois chaque migration ajoutée. Aucune option ne permet de viser un autre serveur, et les
variables PostgreSQL de l'environnement sont effacées. La cible par défaut est `127.0.0.1` sur le port
privé choisi à chaque exécution. La garde vérifie toutes les étapes avant la reconstruction et refuse
les hôtes et `hostaddr` hors liste fermée (`localhost`, `127.0.0.1`, `::1`), ainsi que les ports explicites,
sockets, services et URI de connexion, même locaux : ils pourraient désigner une autre base. Les
paramètres PostgreSQL des étapes ne sont pas repris ; `migration-recipe-tests.py` couvre ces refus dans
`ledger-sql` (#1474). Vérifié : depuis zéro (118 étapes, 6 min), depuis
`6c062a4` (114 étapes puis 2 migrations, 5 min), migration en échec, adresse distante refusée.
**Limite** : le schéma d'octobre n'est pas dans le dépôt ; la base de départ est celle des fixtures.

## Coût
Contrats et budgets : environ 35 s de plus dans `ledger-sql`.
Environ 12 s de plus dans le job `node`. Le relevé des tests instables se lance à la main.
