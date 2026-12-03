# Chapitre II — génération à blanc, aventures 10 à 19 (#1175)

Produit par `scripts/chapter-ii-pilot.mjs`, hors production : le catalogue, les IDs publiés et les
sauvegardes ne sont pas touchés. Constructeur `lumen-independent-builder-v1`, graine 1175. Chaque grille
part de son propre découpage aléatoire et est façonnée seule vers un score cible ; aucune n’est
dérivée d’une autre. Une grille n’est retenue que si elle a une solution unique et si le moteur de
preuve du jeu la termine par déductions seules, sans hypothèse ni essai.

## Bilan

| Aventure | Retenues | Manquantes | Candidates | Durée | Médiane | Min | Max | Respirations |
|---|---|---|---|---|---|---|---|---|
| 10 · Les Abysses | 100 | 0 | 198 | 156 s | 149.75 | 93.5 | 200.5 | 19 |
| 11 · Les Jardins engloutis | 100 | 0 | 227 | 163 s | 154.625 | 101.5 | 205 | 19 |
| 12 · La Cité de verre | 100 | 0 | 215 | 183 s | 159 | 101.75 | 208 | 19 |
| 13 · La Forêt aux mille yeux | 100 | 0 | 248 | 277 s | 165.25 | 109 | 214.75 | 19 |
| 14 · Le Désert des horloges | 100 | 0 | 275 | 346 s | 167.25 | 114 | 214.25 | 19 |
| 15 · Les Îles du vent | 100 | 0 | 274 | 352 s | 175 | 116.25 | 216.5 | 19 |
| 16 · La Forge des orages | 100 | 0 | 308 | 500 s | 179.5 | 122.5 | 215.75 | 19 |
| 17 · Le Carnaval des lunes | 100 | 0 | 442 | 784 s | 185 | 125.25 | 219 | 19 |
| 18 · La Bibliothèque des rêves | 100 | 0 | 500 | 946 s | 189.125 | 134.5 | 219 | 18 |
| 19 · Le Ciel à l’envers | 100 | 0 | 436 | 818 s | 193.75 | 139.25 | 219 | 17 |

Rejets par motif :

| Motif | Candidates rejetées |
|---|---|
| score cible non atteint | 1376 |
| trop proche d’une quête de la même constellation ou voisine | 29 |
| aucun départ déductible | 579 |
| trop proche d’une autre grille du chapitre | 23 |
| disposition de gardiens déjà utilisée dans l’aventure | 102 |
| trop proche d’une grille du Ciel réel | 14 |

## Diversité

- 1000 grilles retenues, 1000 familles : 0 copie par symétrie, 0 paire de quasi-doublons
  (seuils 0.75 / 0.75, inchangés).
- Face au Ciel réel (880 grilles) : aucune copie ni quasi-doublon ; score combiné le plus élevé
  0.7384 (25 cases d’écart).
- Entre grilles du chapitre : score combiné le plus élevé 0.7481 (22 cases d’écart).
- Dispositions de gardiens : 528 différentes pour 1000 grilles.

| Répartition | Détail |
|---|---|
| Taille | 8×8 : 1000 |
| Niveau mesuré | Intermédiaire : 106, Avancé : 49, Expert : 89, Maître : 756 |
| Forme mesurée | dominante : 397, contrastée : 590, équilibrée : 13 |
| Profil de croissance | classic : 220, hybrid : 203, serpentine : 195, mosaic : 189, balanced : 193 |

Paires les plus proches à revoir visuellement (toutes sous les seuils) :

`chapter-ii-a18-c09-q07` / `pack-real-adventure-07-q038` (Ciel réel) — 25 cases d’écart, score combiné 0.7384

```
A A*A A B B B C   |  A A*A d d B c C
D D D A B*E C C   |  D D D d B*b C C
D D F F E E C*C   |  D D d F f c C*C
D D D F*F E E E   |  g D D F*F d c c
D*D D F E E E E   |  g*D D d d d E c
D D E*E E E E E   |  D D d*d d d E E
D D E D G G*G E   |  D D d D d e*e E
D D D D D D H H*  |  D D D D D D H H*
```

`chapter-ii-a19-c03-q01` / `chapter-ii-a11-c09-q09` (chapitre) — 22 cases d’écart, score combiné 0.7481

```
A A A A B B C*C   |  A A A A a B C*C
A D A*B B B B B   |  A D A*a a B B B
A D D B D B*B B   |  A D a d D B*B B
E E D D*D D B B   |  a d a D*D D B B
E*D D F G G B H   |  E*D D d b d B H
E F F F F G B H*  |  E e d d b b B H*
F F*G G G G G G   |  e F*d G b G h h
F G G G G*G G G   |  F f G G G*G G G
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

### 11 · Les Jardins engloutis

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 111 | 134 | 161 | 187 | 137 | 132 | 149 | 164 | 175 | 193 | 155.125 |
| 2 | 102 | 121 | 151 | 178 | 136 | 116 | 136 | 153 | 169 | 178 | 143 |
| 3 | 108 | 136 | 159 | 185 | 140 | 128 | 153 | 172 | 187 | 194 | 155.875 |
| 4 | 102 | 129 | 155 | 178 | 133 | 124 | 143 | 157 | 173 | 177 | 149.125 |
| 5 | 112 | 143 | 164 | 189 | 147 | 138 | 154 | 172 | 181 | 196 | 159.125 |
| 6 | 105 | 126 | 161 | 176 | 134 | 122 | 144 | 166 | 174 | 186 | 152.125 |
| 7 | 120 | 140 | 168 | 191 | 148 | 135 | 158 | 173 | 190 | 197 | 163.125 |
| 8 | 105 | 129 | 164 | 179 | 135 | 123 | 146 | 160 | 174 | 186 | 152.875 |
| 9 | 118 | 144 | 174 | 193 | 151 | 135 | 164 | 180 | 186 | 205 | 168.75 |
| 10 | 110 | 136 | 162 | 189 | 144 | 131 | 143 | 164 | 178 | 187 | 152.625 |

Médiane 154.625, de 101.5 à 205 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 12 · La Cité de verre

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 117 | 139 | 167 | 187 | 148 | 136 | 151 | 169 | 181 | 190 | 158.625 |
| 2 | 102 | 127 | 156 | 177 | 141 | 123 | 138 | 162 | 171 | 186 | 148.375 |
| 3 | 114 | 149 | 167 | 194 | 145 | 134 | 158 | 170 | 190 | 199 | 162.5 |
| 4 | 110 | 135 | 161 | 183 | 137 | 121 | 147 | 164 | 175 | 187 | 153.875 |
| 5 | 119 | 150 | 176 | 191 | 152 | 143 | 154 | 174 | 188 | 203 | 164.125 |
| 6 | 111 | 134 | 157 | 188 | 146 | 125 | 151 | 163 | 176 | 192 | 153.75 |
| 7 | 119 | 151 | 173 | 196 | 159 | 140 | 159 | 180 | 192 | 199 | 166 |
| 8 | 110 | 140 | 164 | 187 | 144 | 131 | 153 | 167 | 180 | 197 | 158.5 |
| 9 | 121 | 148 | 172 | 200 | 157 | 149 | 167 | 185 | 192 | 208 | 169.375 |
| 10 | 114 | 140 | 164 | 188 | 144 | 133 | 148 | 170 | 180 | 193 | 155.875 |

Médiane 159, de 101.75 à 208 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 13 · La Forêt aux mille yeux

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 116 | 146 | 173 | 191 | 150 | 141 | 156 | 179 | 186 | 198 | 164.375 |
| 2 | 109 | 131 | 163 | 184 | 138 | 127 | 145 | 166 | 177 | 185 | 153.875 |
| 3 | 122 | 153 | 173 | 203 | 152 | 142 | 160 | 181 | 194 | 201 | 166.375 |
| 4 | 111 | 143 | 163 | 184 | 142 | 129 | 150 | 167 | 178 | 190 | 156.375 |
| 5 | 124 | 148 | 177 | 201 | 160 | 149 | 165 | 179 | 196 | 205 | 170.75 |
| 6 | 112 | 138 | 163 | 185 | 149 | 136 | 157 | 171 | 188 | 190 | 160.25 |
| 7 | 123 | 153 | 176 | 199 | 160 | 142 | 171 | 187 | 195 | 206 | 173.375 |
| 8 | 115 | 142 | 168 | 193 | 152 | 142 | 153 | 179 | 183 | 202 | 160.25 |
| 9 | 135 | 155 | 180 | 204 | 166 | 146 | 170 | 185 | 197 | 215 | 174.875 |
| 10 | 119 | 143 | 167 | 193 | 151 | 143 | 154 | 174 | 194 | 196 | 160.5 |

Médiane 165.25, de 109 à 214.75 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 14 · Le Désert des horloges

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 122 | 152 | 174 | 196 | 154 | 142 | 163 | 187 | 189 | 209 | 168 |
| 2 | 114 | 143 | 162 | 187 | 147 | 130 | 148 | 174 | 180 | 192 | 154.875 |
| 3 | 125 | 149 | 177 | 205 | 157 | 143 | 166 | 189 | 200 | 209 | 171.375 |
| 4 | 120 | 143 | 168 | 196 | 145 | 139 | 155 | 176 | 183 | 194 | 161.375 |
| 5 | 132 | 160 | 183 | 206 | 163 | 147 | 168 | 189 | 196 | 206 | 175.125 |
| 6 | 115 | 150 | 167 | 200 | 155 | 141 | 153 | 180 | 190 | 197 | 161.125 |
| 7 | 134 | 162 | 185 | 206 | 160 | 147 | 166 | 187 | 203 | 214 | 175.25 |
| 8 | 121 | 145 | 173 | 196 | 150 | 143 | 164 | 175 | 192 | 202 | 168.125 |
| 9 | 136 | 159 | 189 | 210 | 166 | 157 | 172 | 190 | 205 | 212 | 180.375 |
| 10 | 125 | 148 | 174 | 198 | 157 | 143 | 164 | 186 | 194 | 201 | 168.625 |

Médiane 167.25, de 114 à 214.25 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 15 · Les Îles du vent

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 128 | 153 | 181 | 202 | 161 | 146 | 165 | 190 | 198 | 209 | 173 |
| 2 | 116 | 147 | 168 | 190 | 154 | 136 | 155 | 175 | 184 | 198 | 161.25 |
| 3 | 135 | 157 | 181 | 210 | 162 | 150 | 175 | 193 | 205 | 209 | 177.875 |
| 4 | 120 | 153 | 178 | 202 | 155 | 139 | 161 | 182 | 186 | 206 | 169.125 |
| 5 | 132 | 158 | 183 | 207 | 165 | 151 | 170 | 195 | 206 | 213 | 176.25 |
| 6 | 124 | 146 | 172 | 198 | 159 | 143 | 165 | 181 | 192 | 204 | 168.25 |
| 7 | 133 | 162 | 188 | 213 | 167 | 155 | 176 | 191 | 209 | 211 | 182 |
| 8 | 132 | 155 | 184 | 206 | 157 | 144 | 163 | 185 | 195 | 209 | 173 |
| 9 | 138 | 170 | 191 | 217 | 170 | 159 | 176 | 194 | 207 | 216 | 183.5 |
| 10 | 126 | 151 | 179 | 206 | 159 | 146 | 164 | 189 | 202 | 211 | 171.25 |

Médiane 175, de 116.25 à 216.5 ; 70 montées et 29 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 16 · La Forge des orages

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 138 | 160 | 183 | 209 | 164 | 157 | 174 | 193 | 203 | 214 | 178.75 |
| 2 | 123 | 150 | 180 | 195 | 158 | 139 | 162 | 182 | 192 | 207 | 170.875 |
| 3 | 135 | 169 | 185 | 208 | 165 | 156 | 181 | 193 | 203 | 214 | 182.625 |
| 4 | 130 | 152 | 175 | 206 | 158 | 146 | 164 | 185 | 196 | 207 | 169.25 |
| 5 | 138 | 166 | 196 | 213 | 167 | 162 | 181 | 200 | 208 | 211 | 188 |
| 6 | 130 | 153 | 178 | 205 | 164 | 144 | 166 | 190 | 196 | 214 | 171.875 |
| 7 | 140 | 164 | 199 | 212 | 175 | 159 | 179 | 197 | 212 | 210 | 188.125 |
| 8 | 130 | 163 | 179 | 204 | 167 | 148 | 170 | 190 | 203 | 216 | 174.75 |
| 9 | 145 | 173 | 197 | 213 | 173 | 165 | 182 | 203 | 211 | 213 | 189.25 |
| 10 | 132 | 159 | 188 | 209 | 172 | 155 | 170 | 188 | 199 | 212 | 179.875 |

Médiane 179.5, de 122.5 à 215.75 ; 69 montées et 30 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 17 · Le Carnaval des lunes

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 138 | 161 | 189 | 218 | 167 | 157 | 179 | 203 | 209 | 217 | 184.125 |
| 2 | 125 | 151 | 181 | 201 | 157 | 150 | 164 | 185 | 199 | 206 | 172.25 |
| 3 | 147 | 168 | 192 | 215 | 171 | 158 | 186 | 199 | 209 | 212 | 188.5 |
| 4 | 136 | 161 | 183 | 211 | 169 | 148 | 173 | 187 | 196 | 208 | 177.875 |
| 5 | 142 | 171 | 200 | 214 | 179 | 163 | 181 | 206 | 214 | 211 | 190 |
| 6 | 138 | 159 | 185 | 210 | 165 | 149 | 173 | 197 | 201 | 219 | 178.75 |
| 7 | 144 | 177 | 203 | 213 | 182 | 162 | 185 | 203 | 211 | 211 | 193.75 |
| 8 | 139 | 162 | 187 | 208 | 169 | 157 | 171 | 193 | 202 | 211 | 178.75 |
| 9 | 155 | 176 | 200 | 216 | 177 | 174 | 190 | 207 | 217 | 218 | 194.75 |
| 10 | 142 | 165 | 190 | 210 | 169 | 161 | 178 | 200 | 208 | 215 | 183.75 |

Médiane 185, de 125.25 à 219 ; 68 montées et 31 baisses d’une quête à la suivante ;
19 respirations ; plus longue série difficile : 3 quêtes.

### 18 · La Bibliothèque des rêves

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 141 | 168 | 200 | 215 | 175 | 167 | 188 | 199 | 212 | 211 | 193.5 |
| 2 | 138 | 157 | 183 | 205 | 163 | 150 | 168 | 188 | 208 | 213 | 175.5 |
| 3 | 148 | 178 | 199 | 218 | 179 | 170 | 190 | 208 | 210 | 216 | 194.375 |
| 4 | 135 | 164 | 190 | 212 | 169 | 156 | 172 | 196 | 203 | 210 | 180.625 |
| 5 | 147 | 174 | 201 | 216 | 182 | 169 | 192 | 204 | 213 | 213 | 196.625 |
| 6 | 141 | 169 | 189 | 214 | 170 | 160 | 180 | 202 | 209 | 216 | 184.25 |
| 7 | 150 | 175 | 202 | 211 | 186 | 169 | 188 | 212 | 215 | 218 | 195.125 |
| 8 | 140 | 170 | 190 | 215 | 173 | 162 | 179 | 196 | 210 | 213 | 184.25 |
| 9 | 156 | 187 | 209 | 211 | 186 | 173 | 193 | 209 | 217 | 219 | 200.625 |
| 10 | 141 | 172 | 193 | 214 | 174 | 160 | 183 | 200 | 213 | 211 | 187.75 |

Médiane 189.125, de 134.5 à 219 ; 68 montées et 31 baisses d’une quête à la suivante ;
18 respirations ; plus longue série difficile : 3 quêtes.

### 19 · Le Ciel à l’envers

| Constellation | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 | Q7 | Q8 | Q9 | Q10 | Médiane |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 150 | 173 | 197 | 212 | 183 | 168 | 186 | 206 | 211 | 213 | 191.5 |
| 2 | 139 | 163 | 192 | 212 | 173 | 155 | 181 | 196 | 205 | 215 | 186.5 |
| 3 | 153 | 177 | 205 | 215 | 187 | 174 | 193 | 214 | 212 | 211 | 199 |
| 4 | 140 | 167 | 190 | 215 | 177 | 159 | 177 | 197 | 210 | 210 | 183.125 |
| 5 | 158 | 178 | 203 | 214 | 186 | 179 | 189 | 215 | 218 | 214 | 196.125 |
| 6 | 149 | 171 | 194 | 219 | 179 | 160 | 179 | 203 | 213 | 212 | 186.375 |
| 7 | 153 | 182 | 208 | 212 | 194 | 180 | 191 | 214 | 212 | 219 | 200.875 |
| 8 | 149 | 169 | 194 | 211 | 176 | 167 | 184 | 208 | 214 | 213 | 188.875 |
| 9 | 164 | 184 | 207 | 216 | 196 | 182 | 197 | 213 | 216 | 215 | 201.75 |
| 10 | 151 | 174 | 200 | 210 | 180 | 170 | 189 | 208 | 212 | 214 | 194.75 |

Médiane 193.75, de 139.25 à 219 ; 63 montées et 36 baisses d’une quête à la suivante ;
17 respirations ; plus longue série difficile : 3 quêtes.
