# Chapitre II — essai des formats 9×9 et 10×10 (#1175)

Constructeur `lumen-independent-builder-v1`, graine 11755, 15 lignées par case, tolérance ±5.
Chaque grille comptée est à solution unique et terminée par le moteur de preuve du jeu, sans hypothèse.
Rien n’est écrit dans le catalogue.

## Construction à difficulté égale

| Format | Cible | Retenues | Hors cible | Sans départ jouable | Secondes par grille retenue | Étapes de preuve (médiane) | Règle la plus difficile |
|---|---|---|---|---|---|---|---|
| 8×8 | 150 | 12/15 | 1 | 2 | 0.3 | 64 | group 12 |
| 8×8 | 195 | 5/15 | 7 | 3 | 5.5 | 64 | group 5 |
| 8×8 | 235 | 0/15 | 11 | 4 | — | — | — |
| 9×9 | 150 | 9/15 | 1 | 5 | 0.4 | 81 | group 9 |
| 9×9 | 195 | 5/15 | 4 | 6 | 4.8 | 81 | group 5 |
| 9×9 | 235 | 1/15 | 7 | 7 | 66.8 | 81 | group 1 |
| 10×10 | 150 | 8/15 | 0 | 7 | 1.1 | 100 | group 8 |
| 10×10 | 195 | 7/15 | 2 | 6 | 5.8 | 100 | group 7 |
| 10×10 | 235 | 4/15 | 2 | 9 | 7.8 | 100 | group 4 |

## Lisibilité sur petit écran

Côté d’une case en pixels CSS, d’après la largeur du plateau mesurée dans l’écran de jeu V2.

| Format | 320×568 | 360×640 | 375×667 | 360×740 | 390×844 | 412×915 | Une couleur par territoire |
|---|---|---|---|---|---|---|---|
| 8×8 | 22.9 | 31.6 | 35 | 42.5 | 46.3 | 49 | oui |
| 9×9 | 20.3 | 28.1 | 31.1 | 37.8 | 41.1 | 43.6 | oui |
| 10×10 | 18.3 | 25.3 | 28 | 34 | 37 | 39.2 | non |
