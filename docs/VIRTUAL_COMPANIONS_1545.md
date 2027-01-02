# Compagnons virtuels (#1545)

Trente compagnons donnent des repères de temps dans les listes : sur **chaque quête publiée**, et
dans le **Défi du jour**. Ils remplacent les « Échos » de #638.

## Un seul ordre, celui des temps (#1580, 2 janvier 2027)

**État : migration `20270102100000_companions_equal_order_1580.sql` écrite et testée, PAS appliquée (accord du
propriétaire). En production : `20270101111000_companions_podium_1580.sql`, appliquée le 01/01/2027, qui
repousse encore les temps simulés derrière le 3e joueur ; les deux interrupteurs sont ouverts.** Cette
section remplace la règle du 31/12, « Affichage » et toute règle de podium réservé ci-dessous.

- **Ordre** : joueurs et temps simulés sont triés par temps, pénalités comprises, ex æquo à la même place.
  Le podium est la tête de cet ordre, la liste en est la suite : ni doublon, ni place manquante. Vaut pour
  une quête (bilan de victoire, bilan relu, classement complet) et pour le Défi du jour.
- **Temps** : ceux de l'étalonnage, sans décalage. Une arrivée, un ex æquo ou un retrait n'en change aucun.
  Défi du jour : 150 à 480 % de la médiane des joueurs classés à l'arrivée, 13 coefficients sur 15 entre 200
  et 500 %. Les journées passées suivent la même règle.
- **Présentation** : même ligne et même marche pour tous, sans étiquette ni phrase sous la liste. La fiche
  ouverte au toucher ne propose qu'un duel d'entraînement et dit qu'il n'a aucun effet sur les récompenses
  ni sur le classement officiel. L'accueil d'un duel dit toujours « compagnon virtuel ».
- **Information** : « Aide LUMEN › Classements » (`rules.rankings`, six langues) dit que ces classements
  peuvent inclure des temps simulés, podium compris. Ne jamais la retirer tant que des temps simulés
  s'affichent, ni présenter la liste comme faite des seuls joueurs.
- **Officiel, inchangé** : rang, effectif, points, badges, récompenses, récapitulatifs du Défi, semaine,
  amis et statistiques restent humains. Si un temps simulé précède le joueur, « Ton rang officiel » est
  écrit à part, et la tuile du bilan le dit aussi.
- **Coût** : une lecture de 2 Ko de plus par bilan de victoire, aucune à partir de 15 joueurs classés.

### Étalonnage mesuré le 02/01/2027

Production, lecture seule, agrégats. « Devant le 3e » : un temps simulé entrerait dans les trois premiers ;
avec un ou deux joueurs, il passe devant le dernier.

| Joueurs classés | Grilles | Médiane humaine | Référence | 1er temps simulé (médiane) | Simulé 1er | Simulé devant le 3e |
|---|---|---|---|---|---|---|
| 1 | 746 | 100 s | 147 s | 193 s | 33 | 33 |
| 2 | 158 | 89 s | 144 s | 198 s | 0 | 16 |
| 3 | 67 | 54 s | 158 s | 211 s | 0 | 5 |
| 4–5 | 733 | 61 s | 132 s | 195 s | 0 | 19 |
| 6–9 | 351 | 43 s | 107 s | 170 s | 0 | 0 |
| 10 et plus | 105 | 40 s | 61 s | aucun affiché | 0 | 0 |

De 3 à 9 joueurs : 24 grilles sur 1 151 (2 %). Défi du jour, 31 journées : aucun temps simulé devant le 3e,
premier temps à 1,87 fois la médiane. Les dix premières quêtes ont de 24 à 60 joueurs : aucun temps simulé.
Aucune dérive : les coefficients ne changent pas.

## Complément jusqu'à 10 (#1564, 30 décembre 2026)

**État : compagnons masqués en production depuis le 30/12/2026 06h13 (demande du propriétaire). Migration
`20261230100000_companions_fill_1564.sql` appliquée le 31/12/2026.** Une fois les interrupteurs rouverts, la règle ci-dessous remplace « 30 compagnons partout » et les paliers du Défi.

- **Quête** : `10 − joueurs classés` compagnons, aucun à partir de 10 joueurs. Les joueurs comptés sont
  ceux de la liste affichée (inscrits, pseudo prêt, non retirés). Dix repères sont retenus aux places 2,
  5, 8… 29 des 30 temps, donc du plus rapide au plus lent. Chaque joueur de plus en retire un, dans un ordre
  propre à la grille : ceux qui restent gardent leur nom et leur temps.
- **Défi du jour** : rien avant le 3e joueur classé ; puis des arrivées réparties jusqu'à minuit, jamais
  plus de `10 − joueurs`. Sept au plus, donc. Quand un joueur de plus se classe, le dernier arrivé
  s'efface. Les temps restent figés à l'arrivée et après le 3e joueur.
- **Nombre visé** : `update lumen_commands.companion_control set fill_to=10;` (0 à 15), sans publication.
- **Coût** : une lecture de plus par liste de quête ouverte, le décompte des joueurs classés de cette grille.
- **Duel d'entraînement (#1547)** : il se crée contre un compagnon affiché. Un compagnon non affiché sur
  une grille répond « pas disponible sur cette quête ». **Avant d'ouvrir les invitations de #1548**, qui
  choisissent parmi les 30 temps, faire accepter au duel un compagnon non affiché.

Les sections « Quêtes » et « Défi du jour » ci-dessous décrivent les temps, inchangés ; seuls le nombre
de compagnons affichés et le rythme des arrivées du Défi changent.

## Ce qui existait

| Écran | Avant |
|---|---|
| Podium de victoire (`ranking_board`) | dix profils moins le nombre d'humains, donc jusqu'à trois Échos sur le podium : les trois profils observés |
| Liste d'une quête V2 (`competition_ranking`) | humains seulement |
| Défi du jour, semaine, amis | humains seulement |

## Ce qui ne change jamais

Aucun compte, aucune tentative, aucun score n'est créé. `lumen_companions` est une lecture à part :
podiums, rangs, effectifs, points, badges, partages, notifications et statistiques ne la lisent pas.
Le podium est humain, même avec moins de trois joueurs, après un retrait ou à égalité. Rien dans la
semaine, l'aventure, la constellation ni entre amis.

## Quêtes

Les 30 mêmes compagnons ont chacun un temps sur chaque quête, quel que soit le nombre de joueurs.
`référence × coefficient`, arrondi à la seconde supérieure, avec les 30 coefficients du ticket (120 à
500 %). Un compagnon garde son niveau, à quelques places près d'une grille à l'autre.

Référence : la théorie du catalogue `R` sous 10 joueurs. À partir de 10, `B = ⌈1,2 R⌉` doit tomber
entre `1,2 M` et `2 M`, **bornes incluses** ; sinon la médiane `M` des meilleurs scores humains
remplace `R`. Comptes internes et anciens doublons exclus.

L'étalonnage est figé par grille et révision. Il ne change que sur demande de l'exploitant :

```sql
select lumen_commands.companion_calibrate();              -- toutes les quêtes jouées
select lumen_commands.companion_calibrate('base-q001');   -- une seule
```

Écart avec le ticket : il annonce une médiane virtuelle de 93 pour Q4. Avec `R = 61` et `M = 37`,
`B = 74 = 2 M` : exactement la borne, donc incluse. La théorie est gardée et la médiane vaut **153**.
Les neuf autres valeurs sont celles du ticket.

## Défi du jour

- Rien avant le 3e humain classé ; puis des arrivées réparties jusqu'à minuit, heure de Paris.
- 15 compagnons pour 3 à 5 humains, 12 jusqu'à 10, 8 jusqu'à 20, 4 jusqu'à 30, aucun au-delà. Quand un
  palier est franchi, les derniers arrivés s'effacent.
- Un temps se fonde sur la médiane des seuls humains déjà classés à l'arrivée du compagnon. Il ne
  bouge plus ensuite. De 1,5 à 4,8 fois la médiane, et toujours après le 3e humain.
- Les journées passées suivent la même règle : elles montrent aussi des compagnons.

## Affichage

Étiquette « Virtuel » visible, signe ✧ à la place du rang, phrase sous la liste. Les pages restent
celles des joueurs ; un compagnon s'affiche dans la page où tombe son temps, une seule fois. Sur une
quête déserte, les 30 suivent donc le podium vide. Si la lecture échoue, le classement reste seul.

Un pseudo de compagnon est refusé aux joueurs comme un pseudo déjà pris. Si un joueur le portait
avant, il le garde et le compagnon s'affiche avec « ✦ ». Aucun cas en production le 29/12.

## Mise en service, arrêt, export

**État : migration `20261229120000_virtual_companions_1545.sql` appliquée en production le 29/12/2026, avec
l'accord du propriétaire, et vérifiée en lecture** : fonctions identiques à celles testées, 30 compagnons,
9 880 grilles couvertes. Premier étalonnage : 77 grilles, dont 34 sur la médiane des joueurs. Les
compagnons s'affichent avec la publication web qui contient #1549 ; le podium, lui, est humain depuis
l'application.

- Rouvrir : `update lumen_commands.companion_control set quests=true, daily=true;` (accord du propriétaire).
- Recalculer : `select lumen_commands.companion_calibrate();`
- Exporter : `companion_export()` puis `node scripts/companion-export.mjs` (commande dans le script).

Arrêt immédiat : `update lumen_commands.companion_control set quests=false, daily=false;`. Les Échos ne
reviennent pas pour autant ; les remettre demande de réappliquer les définitions de #1294 puis #1389.

Coût : une lecture de 2 Ko par liste ouverte, sans lecture de données de joueurs pour une quête.
Limite : non essayé sur téléphone réel.
