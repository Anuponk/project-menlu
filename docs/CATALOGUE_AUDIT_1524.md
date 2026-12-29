# Audit des grilles livrées (#1524)

Mesuré le 29/12/2026 sur `main` `9500732b`. **Aucune quête n'a été modifiée.**

## Résultat

| Contrôle | Résultat |
|---|---|
| Grilles livrées | 9 880, dans 99 aventures ; chapitre I : 880, chapitres II à X : 1 000 chacun |
| Grilles absentes, identifiants en double, trous dans l'ordre | 0 |
| Grilles analysées, verrouillées comprises | 9 880 sur 9 880 |
| Anciennes grilles encore lisibles (défis datés, liens) | 631 analysées sur 631 |
| Règles non respectées, territoire coupé, solution fausse | **0** |
| Sans solution, ou avec plusieurs | **0** |
| Calculs interrompus | 0 |
| Grilles que les règles de déduction ne résolvent pas | 0 |
| Copies exactes | 0 |
| Copies par rotation, miroir ou couleurs | **21 groupes, 67 quêtes, toutes dans les aventures 1 à 3** |
| Ruptures de difficulté | 129, dont 19 pics dans le chapitre I |

« Près de 10 000 grilles » correspond à 9 880 : l'aventure 9 en compte 80, il ne manque rien.

## Corrections proposées, par priorité

Rien n'est fait ici : remplacer une grille publiée demande une nouvelle révision et une migration
([exemple #1229](GRID_CATALOG.md)), donc une décision. Ordre conseillé :

1. **Copies à moins de dix quêtes d'écart** dans l'aventure 1 (11 et 12, 23 et 24, 43 et 45, 64 et 66,
   22 et 26, 86 et 94, 42 et 51) : un débutant peut les remarquer.
2. **Pics de l'aventure 1**, gratuite et vue par tous : quêtes 64, 60, 66, 31 et 94. Les quêtes 64 et 66
   sont aussi des copies : les remplacer règle deux défauts à la fois.
3. **Aventure 4** : son score médian est de 50, contre 71 pour l'aventure 1, alors que 82 de ses 100 quêtes
   sont affichées « Expert ». L'aventure 5 remonte ensuite de 80 points d'un coup.
4. Le reste du chapitre I. Les chapitres II à X peuvent attendre : ce sont presque toujours des quêtes
   plus faciles que prévu, pas des blocages.

### Copies

Numéros des quêtes d'un même groupe, et plus petit écart entre deux d'entre elles.

| Quêtes | Écart |
|---|---|
| 11, 12, 88, 163, 171, 172, 221 | 1 |
| 23, 24, 54 | 1 |
| 17, 64, 66 | 2 |
| 43, 45 | 2 |
| 22, 26, 47, 182 | 4 |
| 55, 86, 94 | 8 |
| 42, 51, 82 | 9 |
| 69, 84, 97, 152, 173, 201 | 13 |
| 48, 63, 193 | 15 |
| 110, 131, 212 | 21 |
| 36, 62, 181 | 26 |
| 15, 52 | 37 |
| 13, 81, 153, 191, 231 | 38 |
| 58, 121, 161 | 40 |
| 14, 72, 114, 232 | 42 |
| 67, 122 | 55 |
| 41, 101, 192 | 60 |
| 57, 133 | 76 |
| 46, 141 | 95 |
| 27, 142 | 115 |
| 21, 183 | 162 |

### Pics du chapitre I

| Quête | Identifiant | Affichée | Score | Écart |
|---|---|---|---|---|
| 64 | `base-q047` | Facile | 147 | +79 |
| 60 | `planned-real-06-q10` | Difficile | 138 | +71 |
| 66 | `base-q049` | Facile | 127 | +61 |
| 31 | `base-q021` | Facile | 126 | +56 |
| 94 | `base-q074` | Facile | 116 | +54 |
| 377 | `pack-real-adventure-04-q077` | Expert | 156 | +120 |
| 297 | `planned-real-adventure-03-new-06-q07` | Expert | 154 | +96 |
| 372 | `pack-real-adventure-04-q072` | Expert | 129 | +91 |
| 183 | `base-q151` | Facile | 144 | +85 |
| 109 | `base-q088` | Intermédiaire | 170 | +84 |
| 356 | `pack-real-adventure-04-q056` | Expert | 120 | +76 |
| 270 | `planned-real-adventure-03-new-03-q10` | Expert | 144 | +72 |
| 362 | `pack-real-adventure-04-q062` | Expert | 111 | +69 |
| 386 | `pack-real-adventure-04-q086` | Expert | 102 | +61 |
| 293 | `planned-real-adventure-03-new-06-q03` | Expert | 120 | +58 |
| 321 | `pack-real-adventure-04-q021` | Expert | 110 | +54 |
| 246 | `planned-real-adventure-03-new-01-q06` | Expert | 118 | +52 |
| 162 | `base-q134` | Facile | 116 | +52 |
| 122 | `base-q102` | Facile | 127 | +50 |

### Pics des chapitres II à X

| Quête | Identifiant | Affichée | Score | Écart |
|---|---|---|---|---|
| 8534 | `expansion-c09-p07-k06-q04` | Maître | 209 | +39 |
| 2543 | `expansion-c03-p07-k07-q03` | Maître | 207 | +36 |
| 2226 | `expansion-c03-p04-k05-q06` | Difficile | 177 | +36 |
| 3067 | `expansion-c04-p02-k09-q07` | Expert | 189 | +32 |

La liste complète, avec les creux, est dans [catalogue-1524.json](validation/catalogue-1524.json).

## Le score actuel dépend de l'orientation

Le score `lumen-logic-v1`, qui classe les quêtes, change quand on tourne la même grille : d'au
moins 13 points pour la moitié d'entre elles, et jusqu'à 118. Le programme lit les lignes dans un
ordre fixe et peut trouver plus ou moins tôt la bonne déduction. Les générateurs visaient ce score :
les chapitres II à X le respectent à 12 points près, mais s'en écartent jusqu'à 61 une fois la mesure
corrigée.

Cet audit prend donc la médiane des huit orientations. Conseil pour une prochaine génération : viser
cette médiane. Aucune étiquette n'est changée ici.

## Méthode

- **Solveur indépendant**, écrit pour l'audit, qui s'arrête à deux solutions. Il est comparé à une
  énumération de toutes les permutations, sur des grilles livrées et sur 300 grilles au hasard.
- **Interrompu n'est pas anormal** : au-delà de 2 000 000 d'essais, la grille est listée à part, sans
  verdict.
- **Rupture** : une quête est comparée à ce que le joueur attend. Dans le chapitre I, la médiane des cinq
  quêtes d'avant et des cinq d'après ; dans les suivants, bâtis sur un rythme commun en vagues, la même
  place dans l'aventure de même rang des autres chapitres. Une rupture dépasse 3,5 fois l'écart habituel
  du chapitre, et au moins 20 points.

```
node scripts/catalogue-audit-1524.mjs                                     # tout, environ 3 minutes
node scripts/catalogue-audit-1524.mjs --state audit.jsonl --batch 2000    # par lots ; relancer pour continuer
node scripts/catalogue-audit-1524.mjs --write                             # met à jour le JSON
```

En CI, `catalogue-audit-1524-tests.mjs` contrôle l'outil sur des grilles invalides et ambiguës, puis
l'aventure 1, les 631 anciennes grilles et un vingtième des autres.

## Limites

- Le score est un calcul, pas un ressenti : trop peu de joueurs dépassent le début pour le vérifier.
- Les quasi-copies (quelques cases d'écart) ne sont pas refaites ici : elles sont mesurées pour les
  chapitres I et II dans [catalogue-diversity-1175](validation/catalogue-diversity-1175.md), et exclues à la
  génération des chapitres III à X ([rapports](validation/expansion-grids/README.md)).
- L'audit lit le dépôt, pas les fichiers du serveur.
