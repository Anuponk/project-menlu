# Navigation « Compétition » et « Amis » (#1598)

Arbitrage du propriétaire du 02/01/2027 et neuf maquettes dans le ticket. Essayée en aperçu sur son compte, puis
**ouverte à tous le 02/01/2027 à sa demande**. L'interrupteur d'aperçu est supprimé ; retour arrière : annuler la PR.
Aucune migration, aucune règle, sauvegarde ou droit modifié.

## Écrans

| Onglet | Contenu | Repris de |
|---|---|---|
| Mon ciel | bandeau du Défi du jour : à jouer, en cours, terminé ; absent si le défi est indisponible | `openV2Daily`, même action que « Jouer le défi » |
| Compétition › Défi du jour | ouvert par défaut ; action principale, puis résultat et podium ; semaine et duels en attente | `v2-competition.js` |
| Compétition › Duels | reçus, envoyés (archivés compris), terminés (entraînements compris) | historique de « Mes défis » (#1570) |
| Compétition › Classements | Semaine (défis), Mois (XP), Carrière (XP), Mon ciel | semaine (#1324), `lumen_voyager_career`, `sky-rankings.js` |
| Amis | invitations reçues d'abord, recherche, « Défier » par ami | `#friendsBody`, déplacé et non copié |
| Mon espace | raccourci « Classement de carrière » | carte du Voyageur |

- Le bandeau « Classement de la semaine », avec le rang du joueur, reste toujours dans l'onglet Défi du jour : sous le
  défi ou son résultat, au-dessus des jours. Il mène à Classements › Semaine (demande du propriétaire, 02/01/2027).
- XP du mois : ‹ et › parcourent les mois, du premier reçu au mois en cours (`lumen_voyager_career`, `p_month`).
  Sans la migration `20270102150000`, le mois en cours s'affiche seul, sans flèche.
- **Mon ciel** (#1617) : la place dans le chapitre, puis dans chacune de ses aventures ; une aventure ouverte montre son
  classement ou ses constellations. Seuls les chapitres déjà atteints sont montrés, comme dans Mon ciel. Les places
  viennent d'un seul appel, `lumen_my_sky_places`, à l'ouverture de l'onglet, gardé une minute. Sans la migration
  `20270102170000`, les mêmes classements s'ouvrent sans les places.
- « Défier » ouvre la grille et le temps ; rien n'est envoyé avant le dernier bouton.
- Le nombre de duels vient de la boîte de réception déjà lue pour la cloche : aucune requête de plus.
- XP du mois et Carrière suivent l'accès au classement de carrière ; sans lui, seule la semaine est montrée.

## Écarts avec les maquettes

- **Temps à battre** sur un duel reçu : absent, la liste du serveur ne le donne pas avant la partie.
- **Défi terminé** : les jours de la semaine restent au-dessus du podium, pour consulter un autre jour.
- Les couleurs, cartes et textes existants sont gardés quand la maquette n'apporte pas de fonction.

## Invité

- Compétition : l'invitation à créer un compte (#1355), sans sous-onglets. Le bandeau de Mon ciel y mène.
- Amis : le message « Les amis demandent un compte », et l'invitation à partager LUMEN.

## Ce qui a changé de place

- « Défis » devient « Compétition », « Social » devient « Amis ». L'ancienne fenêtre « Amis et défis » est supprimée.
- Notifications : la cloche seulement. Classement par aventure : Mon ciel, comme avant.
- Cockpit : les écrans « Défis » et « Social » portent les nouveaux noms ; leurs codes de mesure ne changent pas.

Test : `scripts/navigation-browser-tests.mjs`.

## Barre du bas

La hauteur réelle de la barre est mesurée (`--v2-nav-space`) et chaque écran s'arrête juste au-dessus, zone de geste
comprise : la dernière ligne d'une liste reste toujours entière (#1610).
