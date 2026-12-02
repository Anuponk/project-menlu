# Chapitre II — génération à blanc, aventures 10 à 10 (#1175)

Produit par `scripts/chapter-ii-pilot.mjs`, hors production : le catalogue, les IDs publiés et les
sauvegardes ne sont pas touchés. Constructeur `lumen-independent-builder-v1`, graine 1175. Chaque grille
part de son propre découpage aléatoire et est façonnée seule vers un score cible ; aucune n’est
dérivée d’une autre. Une grille n’est retenue que si elle a une solution unique et si le moteur de
preuve du jeu la termine par déductions seules, sans hypothèse ni essai.

## Bilan

| Aventure | Retenues | Manquantes | Candidates | Durée | Médiane | Min | Max | Respirations |
|---|---|---|---|---|---|---|---|---|
| 10 · Les Abysses | 100 | 0 | 198 | 287 s | 149.75 | 93.5 | 200.5 | 19 |

Rejets par motif :

| Motif | Candidates rejetées |
|---|---|
| score cible non atteint | 51 |
| trop proche d’une quête de la même constellation ou voisine | 4 |
| aucun départ déductible | 33 |
| trop proche d’une autre grille du chapitre | 1 |
| disposition de gardiens déjà utilisée dans l’aventure | 7 |
| trop proche d’une grille du Ciel réel | 2 |

## Diversité

- 100 grilles retenues, 100 familles : 0 copie par symétrie, 0 paire de quasi-doublons
  (seuils 0.75 / 0.75, inchangés).
- Face au Ciel réel (880 grilles) : aucune copie ni quasi-doublon ; score combiné le plus élevé
  0.7146 (25 cases d’écart).
- Entre grilles du chapitre : score combiné le plus élevé 0.6801 (26 cases d’écart).
- Dispositions de gardiens : 100 différentes pour 100 grilles.

| Répartition | Détail |
|---|---|
| Taille | 8×8 : 100 |
| Niveau mesuré | Intermédiaire : 33, Avancé : 8, Expert : 8, Maître : 51 |
| Forme mesurée | dominante : 41, contrastée : 56, équilibrée : 3 |
| Profil de croissance | classic : 20, hybrid : 20, serpentine : 19, mosaic : 21, balanced : 20 |

Paires les plus proches à revoir visuellement (toutes sous les seuils) :

`chapter-ii-a10-c10-q10` / `pack-real-adventure-07-q043` (Ciel réel) — 25 cases d’écart, score combiné 0.7146

```
A*B B C C C C D   |  A*c c C C C d c
A B B C C C D*D   |  A c c C C C D*c
B B*B C C C C E   |  B B*c C C C C c
B C C C*C C C E   |  c C C C*C C f c
B C C C C F*F E   |  c C C C f F*F E
B C C C G G E E*  |  c C C C G e f E*
B B B G G*G E E   |  c c c c G*e E E
B H H*H G G G E   |  c H H*H G e e E
```

`chapter-ii-a10-c10-q09` / `chapter-ii-a10-c06-q02` (chapitre) — 26 cases d’écart, score combiné 0.6801

```
A A A A B*B A A   |  A A A b B*B b b
A A A*A A A A A   |  A A A*A A b b f
C D D A E E E*F   |  d D a A a b f*F
C D*A A A E F F   |  d*a A A A b F F
C C A C A A A F*  |  d a A C c f f e*
C*C A C C A A F   |  C C*A C C f f e
C C C C G H*A F   |  C C C C h H*h h
C C C G*G H H H   |  C C C G*G H H H
```

## Courbe de difficulté en ordre de jeu

Score `lumen-logic-v1` de chaque quête, une ligne par constellation. Une respiration est une quête au
moins 25 points sous la précédente quand celle-ci dépassait la médiane de l’aventure de 15 points.

### 10 · Les Abysses

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 102 | 128 | 153 | 179 | 139 | 121 | 144 | 162 | 179 | 188 | 148.375 |
| 2 | 94 | 115 | 145 | 170 | 124 | 111 | 132 | 149 | 163 | 173 | 138.625 |
| 3 | 108 | 131 | 164 | 180 | 134 | 124 | 149 | 168 | 175 | 187 | 156.125 |
| 4 | 94 | 118 | 152 | 168 | 132 | 120 | 133 | 156 | 162 | 180 | 142 |
| 5 | 112 | 131 | 159 | 185 | 142 | 129 | 153 | 167 | 176 | 188 | 156 |
| 6 | 98 | 127 | 149 | 171 | 132 | 114 | 134 | 153 | 174 | 178 | 141.375 |
| 7 | 115 | 137 | 167 | 187 | 143 | 129 | 152 | 171 | 180 | 194 | 159.5 |
| 8 | 102 | 132 | 150 | 178 | 139 | 125 | 140 | 158 | 170 | 179 | 144.875 |
| 9 | 121 | 139 | 165 | 189 | 146 | 131 | 150 | 169 | 187 | 201 | 157.625 |
| 10 | 109 | 130 | 157 | 176 | 134 | 124 | 140 | 160 | 169 | 187 | 148.625 |

Médiane 149.75, de 93.5 à 200.5 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.
