# Grilles des chapitres III à X — rapport final (#1269)

Statut : candidates, non publiées. Les 8 000 grilles 8×8 des chapitres III à X sont
générées et auditées. Elles restent marquées `candidate-not-published` (fichiers
`content/generated/expansion/chapter-NN-grids.json`, `staging-only`) jusqu'à l'ouverture
groupée suivie dans #1266.

Outil, graine et règles : `docs/GRID_CATALOG.md` (section des chapitres III à X).
Détail par chapitre : `chapter-NN.md` et `chapter-NN.json` dans ce dossier.

## Synthèse

| Chapitre | Grilles | Paires comparées | Problèmes | Cible aventure 1 | Cible aventure 10 | Score min | Score max | Manquantes | Plan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| III | 1 000 | 2 116 500 | 0 | 150 | 190,5 | 95,25 | 220 | 0 | `0e747547cea7cb2c` |
| IV | 1 000 | 3 116 500 | 0 | 151 | 191,5 | 96,75 | 220 | 0 | `2e884e707ad70fd9` |
| V | 1 000 | 4 116 500 | 0 | 152 | 192,5 | 97 | 219 | 0 | `9cd0fe43315707b5` |
| VI | 1 000 | 5 116 500 | 0 | 153 | 193,5 | 96,75 | 219,25 | 0 | `bc1ce3b5a1550a49` |
| VII | 1 000 | 6 116 500 | 0 | 154 | 194,5 | 98,5 | 219,5 | 0 | `3ef3ac58d0880804` |
| VIII | 1 000 | 7 116 500 | 0 | 155 | 195,5 | 96 | 219,75 | 0 | `3389887d18cb8cb2` |
| IX | 1 000 | 8 116 500 | 0 | 156 | 196,5 | 98,75 | 220 | 0 | `8635cfdf8d66d58b` |
| X | 1 000 | 9 116 500 | 0 | 157 | 197,5 | 98,25 | 219 | 0 | `e23e3e16f431b7ae` |
| **Total** | **8 000** | **45 732 000** | **0** | | | | | **0** | |

Chaque audit est approfondi (`--deep`) : chaque grille est relue depuis son fichier
(forme, identifiant, graine, solution unique, résolution complète par le moteur de preuve
du jeu, score recalculé, écart à la cible), puis comparée sous les huit symétries aux
1 880 grilles publiées des chapitres I et II et à toutes les grilles candidates des
chapitres précédents.

## Lecture

- **Progression.** Chaque chapitre ouvre un point au-dessus du précédent et monte de
  4,5 points par aventure : un nouveau chapitre commence plus bas que la fin du
  précédent, et la dernière aventure du chapitre X est la plus difficile du jeu (197,5).
- **Plafond.** Le plafond de 215 porte sur la cible de chaque quête ; la tolérance de
  ±5 autour de la cible explique les scores mesurés jusqu'à 220.
- **Unicité.** Aucune grille n'est identique, à une symétrie près, à une autre grille du
  jeu, publiée ou candidate.
- **Reproductibilité.** `node scripts/build-expansion-grids.mjs --chapter N --check`
  vérifie que chaque fichier de jeu correspond aux grilles auditées.

## Reste

Publication avec l'ouverture groupée des chapitres III à X (#1266) : catalogue publié,
contrats serveur et interrupteur de publication.
