# Grilles candidates — chapitre 3

Statut : candidates, non publiées. 1000 grilles 8×8 dans 10 aventures. Graine 1249, constructeur `lumen-independent-builder-v1`, plan `0e747547cea7cb2c`.

## Audit indépendant

Chaque grille est relue depuis son fichier : forme, identifiant, graine, solution unique, résolution sans hypothèse par le moteur du jeu, score recalculé, écart à la cible, doublon sous huit symétries contre les 1880 grilles publiées et toutes les grilles candidates précédentes. Comparaison complète paire à paire : 2116500 paires.

**0 problème sur 1000 grilles.**

## Difficulté par aventure

| Aventure | Niveau visé | Médiane | Min | Max | Paliers | Séries dures | Respirations |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 150 | 150.125 | 95.25 | 195.25 | 0 29, 1 10, 2 8, 3 53 | 3 | 19 |
| 2 | 154.5 | 151.75 | 98.75 | 202 | 0 22, 1 10, 2 17, 3 51 | 3 | 19 |
| 3 | 159 | 159.375 | 104.75 | 201.25 | 0 17, 1 10, 2 13, 3 60 | 3 | 19 |
| 4 | 163.5 | 163.625 | 103.75 | 210.75 | 0 15, 1 5, 2 15, 3 65 | 3 | 19 |
| 5 | 168 | 166.25 | 110.75 | 216.5 | 0 11, 1 4, 2 12, 3 73 | 3 | 19 |
| 6 | 172.5 | 170.25 | 116 | 211.75 | 0 10, 1 1, 2 10, 3 79 | 3 | 19 |
| 7 | 177 | 176.75 | 124.25 | 216.75 | 0 7, 1 3, 2 7, 3 83 | 3 | 18 |
| 8 | 181.5 | 180.375 | 129.25 | 220 | 0 3, 1 5, 2 5, 3 87 | 3 | 19 |
| 9 | 186 | 184 | 128.25 | 218.5 | 0 3, 1 3, 2 5, 3 89 | 3 | 19 |
| 10 | 190.5 | 188.75 | 131 | 220 | 0 1, 1 1, 2 5, 3 93 | 3 | 19 |

Tolérance autour de la cible : ±5. Plafond des pics : 215.

## Production

| Aventure | Retenues | Manquantes | Candidates | Essais moyens | Essais max | Rejets |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 100 | 0 | 189 | 1.89 | 10 | no-playable-start 43, off-target 33, close-to-real-sky 8, close-to-neighbour 1, guardian-layout-reused 4 |
| 2 | 100 | 0 | 219 | 2.19 | 11 | no-playable-start 40, off-target 61, close-to-real-sky 4, close-to-neighbour 5, guardian-layout-reused 9 |
| 3 | 100 | 0 | 204 | 2.04 | 9 | no-playable-start 38, off-target 51, close-to-real-sky 6, guardian-layout-reused 7, close-to-neighbour 2 |
| 4 | 100 | 0 | 260 | 2.6 | 25 | off-target 91, close-to-real-sky 6, no-playable-start 46, close-to-chapter 2, guardian-layout-reused 14, close-to-neighbour 1 |
| 5 | 100 | 0 | 285 | 2.85 | 19 | off-target 117, close-to-real-sky 10, no-playable-start 49, close-to-chapter 3, guardian-layout-reused 5, close-to-neighbour 1 |
| 6 | 100 | 0 | 388 | 3.88 | 38 | off-target 190, no-playable-start 68, close-to-real-sky 9, guardian-layout-reused 15, close-to-neighbour 3, close-to-chapter 3 |
| 7 | 100 | 0 | 349 | 3.49 | 23 | off-target 159, close-to-neighbour 5, no-playable-start 68, close-to-real-sky 4, close-to-chapter 5, guardian-layout-reused 8 |
| 8 | 100 | 0 | 339 | 3.39 | 24 | off-target 155, close-to-real-sky 8, no-playable-start 59, close-to-neighbour 3, close-to-chapter 3, guardian-layout-reused 11 |
| 9 | 100 | 0 | 411 | 4.11 | 26 | close-to-chapter 7, off-target 210, no-playable-start 82, close-to-neighbour 3, guardian-layout-reused 4, close-to-real-sky 5 |
| 10 | 100 | 0 | 471 | 4.71 | 34 | off-target 246, no-playable-start 97, close-to-real-sky 8, close-to-chapter 5, close-to-neighbour 6, guardian-layout-reused 9 |

## Proximité maximale

Seuils : tracé 0.75, combiné 0.75. Une grille au-dessus du seuil est rejetée à la génération.

| Aventure | Familles | Plus proche publiée | Plus proche candidate |
| --- | --- | --- | --- |
| 1 | classic 21, hybrid 20, serpentine 20, mosaic 20, balanced 19 | 0.734 | 0.661 |
| 2 | classic 21, hybrid 19, serpentine 21, mosaic 20, balanced 19 | 0.749 | 0.738 |
| 3 | classic 19, hybrid 21, serpentine 20, mosaic 20, balanced 20 | 0.74 | 0.712 |
| 4 | classic 23, hybrid 20, serpentine 19, mosaic 20, balanced 18 | 0.749 | 0.722 |
| 5 | classic 21, hybrid 20, serpentine 20, mosaic 19, balanced 20 | 0.737 | 0.733 |
| 6 | classic 21, hybrid 22, serpentine 19, balanced 19, mosaic 19 | 0.744 | 0.749 |
| 7 | classic 23, hybrid 22, serpentine 18, mosaic 16, balanced 21 | 0.75 | 0.749 |
| 8 | classic 22, hybrid 21, serpentine 18, balanced 19, mosaic 20 | 0.746 | 0.749 |
| 9 | classic 24, hybrid 22, serpentine 20, balanced 19, mosaic 15 | 0.75 | 0.743 |
| 10 | classic 26, hybrid 18, serpentine 21, balanced 19, mosaic 16 | 0.749 | 0.727 |
