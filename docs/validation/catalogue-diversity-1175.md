# Diversité du Ciel réel — point de départ (#1175)

Rapport produit par `node scripts/catalogue-diversity-audit.mjs --write` sur le catalogue canonique
publié (1880 quêtes). Le catalogue n’est pas modifié : ce rapport sert de référence pour le
Chapitre II. Les grilles sont comparées deux à deux à taille égale, après le meilleur alignement
parmi les huit symétries du carré et le meilleur appariement des territoires (les couleurs et les
identifiants ne comptent pas).

## Résultat

- **1880 grilles, 1234 familles.** Une grille rejoint la famille de toute grille dont
  elle est la copie ou le quasi-doublon ; 51 familles comptent deux grilles ou plus et la
  plus grande en réunit 115. Le regroupement se fait de proche en proche : deux grilles d’une
  même famille peuvent être éloignées l’une de l’autre.
- **54 grilles sont la copie d’une autre** par rotation ou miroir (dont
  0 sans aucune transformation), en 24 groupes.
- **697 grilles (37,1 %) ont au moins un quasi-doublon** ;
  1183 (62,9 %) n’ont ni copie ni quasi-doublon.
- 5761 paires de quasi-doublons ; 227 paires proches ou identiques dans une même
  constellation, 53 entre deux quêtes consécutives.
- 829 paires diffèrent de moins de six cases ; 578 d’entre elles passent le
  contrôle historique « au moins six cases d’écart entre signatures » (#640), qui compare les
  signatures position par position sans apparier les territoires.

## Seuils retenus

Trois mesures, prises dans le même alignement :

- **découpage** : part des cases qui gardent leur territoire ;
- **gardiens** : part des gardiens posés sur la même case ;
- **profil de déduction** : similarité (Jaccard pondéré) entre les techniques utilisées (verrouillage,
  adjacence, paires, triplets), le nombre de déductions avant le premier gardien, la profondeur du
  premier gardien et la plus longue chaîne, lus par `lumen-logic-v1` sur l’orientation canonique.

Une paire est un quasi-doublon si le découpage seul atteint **0.75** (trois cases sur quatre
identiques), ou si le score combiné 0.6 × découpage + 0.25 × gardiens + 0.15 × profil
atteint **0.75**. Les deux seuils sont placés dans le creux qui sépare, en 8×8, les grilles
dérivées les unes des autres des grilles construites indépendamment (répartition ci-dessous). Ils
s’appliquent tels quels aux nouveaux packs, entre eux et face au Ciel réel ; ils ne doivent pas être
assouplis pour atteindre un quota.

## Par taille

| Taille | Grilles | Paires | Identiques | Par symétrie | Quasi-doublons | Distinctes |
|---|---|---|---|---|---|---|
| 5×5 | 2 | 1 | 0 | 0 | 0 | 1 |
| 6×6 | 100 | 4950 | 0 | 113 | 1640 | 3197 |
| 7×7 | 161 | 12880 | 0 | 0 | 77 | 12803 |
| 8×8 | 1617 | 1306536 | 0 | 0 | 4044 | 1302492 |

Paires selon le nombre de cases à changer pour passer d’une grille à l’autre :

| 6×6 | 0–3 | 4–7 | 8–11 | 12–15 | 16–19 | 20–23 |
|---|---|---|---|---|---|---|
| paires | 284 | 646 | 888 | 2241 | 888 | 3 |

| 7×7 | 8–11 | 12–15 | 16–19 | 20–23 | 24–27 | 28–31 |
|---|---|---|---|---|---|---|
| paires | 26 | 412 | 2797 | 5876 | 3444 | 325 |

| 8×8 | 0–3 | 4–7 | 8–11 | 12–15 | 16–19 | 20–23 | 24–27 | 28–31 | 32–35 | 36–39 | 40–43 | 44–47 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| paires | 124 | 1128 | 1926 | 736 | 1326 | 16698 | 114992 | 427242 | 567990 | 164761 | 9601 | 12 |

## Par aventure

| Aventure | Grilles | Copie d’une autre | Avec quasi-doublon | Sans voisine proche |
|---|---|---|---|---|
| 1 · Premières lueurs | 100 | 48 | 73 | 27 |
| 2 · Horizons lointains | 100 | 25 | 67 | 33 |
| 3 · Au-delà de l’horizon | 100 | 5 | 55 | 45 |
| 4 · Horizons inconnus | 100 | 0 | 35 | 65 |
| 5 · Les chemins du firmament | 100 | 0 | 97 | 3 |
| 6 · Les artisans de la lumière | 100 | 0 | 97 | 3 |
| 7 · Les voyageurs de l’aube | 100 | 0 | 97 | 3 |
| 8 · Les gardiens de l’immensité | 100 | 0 | 96 | 4 |
| 9 · Le ciel réuni | 80 | 0 | 80 | 0 |
| 10 · Les Abysses | 100 | 0 | 0 | 100 |
| 11 · Les Jardins engloutis | 100 | 0 | 0 | 100 |
| 12 · La Cité de verre | 100 | 0 | 0 | 100 |
| 13 · La Forêt aux mille yeux | 100 | 0 | 0 | 100 |
| 14 · Le Désert des horloges | 100 | 0 | 0 | 100 |
| 15 · Les Îles du vent | 100 | 0 | 0 | 100 |
| 16 · La Forge des orages | 100 | 0 | 0 | 100 |
| 17 · Le Carnaval des lunes | 100 | 0 | 0 | 100 |
| 18 · La Bibliothèque des rêves | 100 | 0 | 0 | 100 |
| 19 · Le Ciel à l’envers | 100 | 0 | 0 | 100 |

## Paires les plus proches (revue visuelle)

À gauche la première grille, à droite la seconde après alignement. Une lettre par territoire, `*`
pour un gardien, une minuscule pour une case qui change de territoire.

`pack-real-adventure-05-q013` / `pack-real-adventure-05-q092` — 1 case(s) d’écart, 8 gardiens communs, profil 1, alignement `identity`

```
A A A A A B C C*  |  A A A A A B C C*
A A A A A B*B B   |  A A A A A B*B B
A D A*A A B B B   |  e D A*A A B B B
E D D D F*D B B   |  E D D D F*D B B
E*D D D F D B D   |  E*D D D F D B D
E D D D*D D D D   |  E D D D*D D D D
G G*D D D D D D   |  G G*D D D D D D
G G D D D D H*H   |  G G D D D D H*H
```

`pack-real-adventure-08-q012` / `pack-real-adventure-08-q052` — 1 case(s) d’écart, 8 gardiens communs, profil 1, alignement `identity`

```
A A A A A B B*C   |  A A A A A B B*C
A A A A D*D B C   |  A A A A D*D B C
A A*A A D D C C   |  A A*A A D D C C
A A A A C E*E C   |  A A A A C E*E C
A A A A C C C C*  |  A A A A C C C C*
A A F*F C C C C   |  A A F*F f C C C
G*F F H H H C C   |  G*F F H H H C C
G G G H*H C C C   |  G G G H*H C C C
```

`pack-real-adventure-08-q088` / `pack-real-adventure-08-q098` — 1 case(s) d’écart, 8 gardiens communs, profil 1, alignement `identity`

```
A A A A B*B B B   |  A A A A B*B B B
A A A A A A C*C   |  A A A A A A C*C
A A A D*D A C A   |  A A A D*D A C A
E A A A A A*A A   |  E A A A A A*A A
E E*A A A A A A   |  E E*A A A A A A
F A A G A A A H*  |  F A A a A A A H*
F*F A G A A A H   |  F*F A G A A A H
G G G*G A A A A   |  G G G*G A A A A
```

`pack-real-adventure-09-q008` / `pack-real-adventure-09-q017` — 1 case(s) d’écart, 8 gardiens communs, profil 1, alignement `identity`

```
A*B B B C D D D   |  A*B B B C D D D
A A B C*C D D D   |  A A B C*C D D D
E E B D D D D*D   |  E E B D D D D*D
E E*B B B D D D   |  E E*B B B D D D
E B B F B B B B*  |  E B B F B B B B*
F F B F B G*B B   |  F F B F B G*B B
F F F*F G G B B   |  F F F*F G G B B
F F F H H*H B B   |  F F F H H*g B B
```

`pack-real-adventure-04-q077` / `pack-real-adventure-08-q035` — 1 case(s) d’écart, 8 gardiens communs, profil 0.963, alignement `identity`

```
A A A A B B*A C   |  A A A A B B*A C
A A A A A A A C*  |  A A A A A A A C*
A A A*A A D D D   |  A A A*A A D D D
A A A A A D D*D   |  A A A A A D D*D
E*A A A F F D D   |  E*A A A F F D D
E A A A F*D D D   |  E A A A F*D D D
G G*A H H H H D   |  G G*A a H H H D
H H H H*H H D D   |  H H H H*H H D D
```

`pack-real-adventure-07-q086` / `pack-real-adventure-07-q096` — 1 case(s) d’écart, 8 gardiens communs, profil 0.9556, alignement `identity`

```
A*B B C C C C C   |  A*B B b C C C C
A B B B C C*C D   |  A B B B C C*C D
B B*D D C C E D   |  B B*D D C C E D
D D D D F F E*D   |  D D D D F F E*D
D D D D F*F D D   |  D D D D F*F D D
D D D*D D D D G   |  D D D*D D D D G
D D D D D D D G*  |  D D D D D D D G*
D D D H*H D D G   |  D D D H*H D D G
```

`pack-real-adventure-05-q029` / `pack-real-adventure-07-q053` — 1 case(s) d’écart, 8 gardiens communs, profil 0.9524, alignement `identity`

```
A A A A*B B B B   |  A A A A*B B B B
C C*A A B B B B   |  C C*A A B B B B
D C A B B B*B B   |  D C A B B B*B B
D D D*D B B B B   |  D D D*D B B B B
D D D E E*B B F   |  D D D E E*B B F
G D D E B B H F*  |  G D D E B B H F*
G*D D D D H H F   |  G*D D D b H H F
D D D D D D H*H   |  D D D D D D H*H
```

`pack-real-adventure-06-q018` / `pack-real-adventure-08-q091` — 1 case(s) d’écart, 8 gardiens communs, profil 0.9524, alignement `identity`

```
A B C*C B B B B   |  A B C*C B B B B
A B B B B*B B B   |  A B B B B*B B B
A*B B B B B B B   |  A*B B B B B B B
A B B B B D*D D   |  A B B B B D*D D
A E*E B B D F D   |  A E*E B B D F D
B B B B B D F*D   |  B B B B B D F*D
B B B G*B F F H   |  B B B G*B F F H
B G G G F F F H*  |  B G G G b F F H*
```

## Filtres existants dans les pipelines de génération

| Pipeline | Contrôle de doublon | Portée |
|---|---|---|
| `pack-generation-audit.mjs` (#98, `generate-pack.mjs`) | chaîne exacte des territoires, sans symétrie ni renommage | le pack en cours seulement |
| `generate-diverse-grids.mjs` (#340), `generate-iau-completion.mjs` | signature canonique sur les huit symétries | `CAT` et le catalogue précédent |
| `regenerate-logical-grids.mjs` (#640), `regenerate-mixed-difficulty.mjs` | signature canonique, plus six cases d’écart entre signatures comparées position par position | catalogue d’origine et grilles retenues |

Aucun de ces pipelines ne mesure la ressemblance après alignement et appariement des territoires,
et celui de #98 ne voit ni les miroirs ni les rotations. Les nouveaux packs doivent passer par
`scripts/grid-similarity.mjs`.
