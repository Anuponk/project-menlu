# Grilles candidates — chapitre 5

Statut : candidates, non publiées. 1000 grilles 8×8 dans 10 aventures. Graine 1249, constructeur `lumen-independent-builder-v1`, plan `9cd0fe43315707b5`.

## Audit indépendant

Chaque grille est relue depuis son fichier : forme, identifiant, graine, solution unique, résolution sans hypothèse par le moteur du jeu, score recalculé, écart à la cible, doublon sous huit symétries contre les 1880 grilles publiées et toutes les grilles candidates précédentes. Comparaison complète paire à paire : 4116500 paires.

**0 problème sur 1000 grilles.**

## Difficulté par aventure

| Aventure | Niveau visé | Médiane | Min | Max | Paliers | Séries dures | Respirations |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 152 | 152.5 | 97 | 197.75 | 0 26, 1 11, 2 11, 3 52 | 3 | 19 |
| 2 | 156.5 | 154.875 | 97.5 | 201 | 0 21, 1 6, 2 15, 3 58 | 3 | 19 |
| 3 | 161 | 160.5 | 103.5 | 206.75 | 0 17, 1 6, 2 14, 3 63 | 3 | 19 |
| 4 | 165.5 | 163.75 | 108 | 212 | 0 12, 1 7, 2 14, 3 67 | 3 | 19 |
| 5 | 170 | 168.875 | 110 | 216.25 | 0 9, 1 4, 2 10, 3 77 | 3 | 19 |
| 6 | 174.5 | 175.125 | 118.5 | 212.75 | 0 6, 1 3, 2 9, 3 82 | 3 | 19 |
| 7 | 179 | 178.625 | 120 | 215.75 | 0 5, 1 5, 2 6, 3 84 | 3 | 19 |
| 8 | 183.5 | 181.625 | 128.25 | 217.75 | 0 3, 1 3, 2 5, 3 89 | 3 | 19 |
| 9 | 188 | 185.875 | 131.5 | 218.75 | 0 1, 1 2, 2 5, 3 92 | 3 | 19 |
| 10 | 192.5 | 189.125 | 134.5 | 219 | 1 3, 2 4, 3 93 | 3 | 18 |

Tolérance autour de la cible : ±5. Plafond des pics : 215.

## Production

| Aventure | Retenues | Manquantes | Candidates | Essais moyens | Essais max | Rejets |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 100 | 0 | 225 | 2.25 | 12 | close-to-real-sky 10, close-to-neighbour 2, no-playable-start 41, off-target 49, close-to-chapter 11, guardian-layout-reused 12 |
| 2 | 100 | 0 | 199 | 1.99 | 10 | close-to-real-sky 11, close-to-chapter 11, off-target 39, no-playable-start 33, close-to-neighbour 2, guardian-layout-reused 3 |
| 3 | 100 | 0 | 265 | 2.65 | 21 | no-playable-start 46, off-target 76, close-to-real-sky 13, close-to-neighbour 4, close-to-chapter 13, guardian-layout-reused 13 |
| 4 | 100 | 0 | 294 | 2.94 | 23 | no-playable-start 46, close-to-chapter 9, close-to-real-sky 11, off-target 107, guardian-layout-reused 21 |
| 5 | 100 | 0 | 301 | 3.01 | 21 | no-playable-start 51, off-target 117, close-to-chapter 15, close-to-real-sky 7, guardian-layout-reused 9, close-to-neighbour 2 |
| 6 | 100 | 0 | 319 | 3.19 | 36 | no-playable-start 44, off-target 152, close-to-chapter 11, close-to-real-sky 6, guardian-layout-reused 5, close-to-neighbour 1 |
| 7 | 100 | 0 | 309 | 3.09 | 15 | close-to-real-sky 10, off-target 131, close-to-chapter 14, no-playable-start 41, guardian-layout-reused 11, close-to-neighbour 2 |
| 8 | 100 | 0 | 391 | 3.91 | 23 | off-target 184, close-to-chapter 19, no-playable-start 64, close-to-neighbour 4, guardian-layout-reused 10, close-to-real-sky 10 |
| 9 | 100 | 0 | 385 | 3.85 | 21 | off-target 203, no-playable-start 55, close-to-chapter 11, guardian-layout-reused 6, close-to-real-sky 9, close-to-neighbour 1 |
| 10 | 100 | 0 | 572 | 5.72 | 41 | no-playable-start 105, off-target 322, close-to-chapter 18, close-to-real-sky 11, guardian-layout-reused 14, close-to-neighbour 2 |

## Proximité maximale

Seuils : tracé 0.75, combiné 0.75. Une grille au-dessus du seuil est rejetée à la génération.

| Aventure | Familles | Plus proche publiée | Plus proche candidate |
| --- | --- | --- | --- |
| 1 | classic 22, hybrid 20, serpentine 19, mosaic 20, balanced 19 | 0.74 | 0.742 |
| 2 | classic 21, hybrid 20, serpentine 20, mosaic 20, balanced 19 | 0.745 | 0.746 |
| 3 | classic 23, hybrid 21, serpentine 20, mosaic 18, balanced 18 | 0.742 | 0.744 |
| 4 | classic 22, hybrid 20, serpentine 19, mosaic 19, balanced 20 | 0.746 | 0.748 |
| 5 | classic 24, hybrid 20, serpentine 19, mosaic 18, balanced 19 | 0.749 | 0.745 |
| 6 | classic 25, hybrid 20, serpentine 20, mosaic 19, balanced 16 | 0.748 | 0.75 |
| 7 | classic 22, hybrid 18, mosaic 21, balanced 19, serpentine 20 | 0.75 | 0.742 |
| 8 | classic 28, hybrid 21, serpentine 20, balanced 13, mosaic 18 | 0.734 | 0.746 |
| 9 | classic 26, hybrid 20, serpentine 19, mosaic 15, balanced 20 | 0.738 | 0.748 |
| 10 | classic 27, hybrid 19, serpentine 15, mosaic 19, balanced 20 | 0.749 | 0.75 |
