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

## Coût
Environ 12 s de plus dans le job `node`. Le relevé des tests instables se lance à la main.
