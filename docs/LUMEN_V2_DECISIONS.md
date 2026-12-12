# LUMEN V2 · Journal des décisions

Source de vérité des arbitrages du propriétaire sur le prototype V2 (#1081, #1083, #1087).
Chaque entrée est datée, liée à sa preuve (prototype, captures) et indique son statut :
**Décidé**, **Proposé** (à valider) ou **Ouvert**. Les agents (Codex, Claude) ajoutent une
entrée à chaque retour du propriétaire, avant de modifier le prototype.

Prototype : `node scripts/serve-lumen-v2-prototype.mjs` puis
http://127.0.0.1:10887/docs/lumen-v2-prototype/. Référence V1 : Web `1.11.1+822`
(`73e75850`) ; la branche intègre `main` à `1.11.1+823` (`10727775`, correctif Premium
remboursé, sans impact UX).

## Décisions

| # | Date | Sujet | Décision / retour propriétaire | Réponse dans le prototype | Statut | Preuve |
|---|---|---|---|---|---|---|
| D1 | 28/11 08:18 | Densité de Mon ciel | « Mon ciel est beaucoup trop dense. » | Mon ciel montre d'abord la progression et l'état des constellations ; les quatre compteurs de badges et le total passent derrière le bouton **Badges** (un geste). Les dix constellations tiennent dès 320 px. | Révisé, à valider | `docs/validation/lumen-v2-1081/navigation-review/` |
| D2 | 28/11 08:18 | Fluidité de la navigation | « Pas convaincu par la fluidité de la navigation proposée. » | « Reprendre » ouvre directement la grille ; le retour d'une fiche retrouve le filtre actif ; le retour du Défi retrouve la même aventure ; Mon ciel et Classements mémorisent chacun leur sélection. | **Décidé** (validé le 28/11, D34) | idem |
| D3 | 28/11 08:44 | États des constellations | Distinguer **en un clin d'œil** Maîtrisée, Terminée, En cours, À découvrir, sans alourdir l'écran. | Chaque carte : un **symbole + une couleur + un libellé** (lisible même sans les couleurs). | Décidé | `docs/validation/lumen-v2-1081/sky-review/` |
| D4 | 28/11 08:44 | % par constellation | Un **pourcentage total de complétion par constellation** ; **100 % = maîtrisée**. | Un seul % par carte = (quêtes résolues + badges acquis) / (quêtes + badges possibles), arrondi à l'entier inférieur, 100 % réservé à la maîtrise. Ex. : Cassiopée Terminée 74 %, Grande Ourse Maîtrisée 100 %. | **Décidé** (formule confirmée, D15) | idem |
| D5 | 28/11 08:44 | Progression de l'aventure | Au niveau de l'aventure, connaître sa **progression globale**, qui ne repose pas que sur les quêtes mais aussi sur les **badges**. | Bandeau Aventure : même formule quêtes + badges sur les totaux du catalogue ; détail des badges en un geste. | **Décidé** (formule confirmée, D15) | idem |
| D6 | 28/11 08:44 | Écran pivot | **Mon ciel est l'écran pivot de tout LUMEN** ; tel quel, on croyait que « Mon espace » était le centre. Cliquer sur le logo LUMEN pour revenir à Mon ciel n'est **pas intuitif**. | « Mon ciel » devient le titre de l'écran d'accueil ; Mon espace passe en icône secondaire ; le logo n'est qu'un repère visuel ; l'onglet **Mon ciel** assure le retour. | Décidé | idem |
| D7 | 28/11 08:44 | Notifications | Où s'affiche le compteur de notifications, et comment aller à l'action qui en découle ? | **Cloche en haut à droite** avec compteur (hors partie). Elle ouvre la liste ; chaque ligne mène directement à la demande d'ami, au duel reçu ou à son résultat. Une demande reste comptée jusqu'à la décision, un résultat jusqu'à sa consultation. Réutilise les entrées et compteurs Social (#898). | **Décidé** (validé le 28/11, D34) | `sky-review/notifications-390.png`, `duel-390.png` |
| D8 | 28/11 08:44 | Maquettes de référence | **Reprendre les maquettes du ticket** #1083. | Planche 03 : grille d'ensemble et quatre emplacements par quête ; planche 02 : hiérarchie du bandeau Aventure ; planche 01 : en-tête Mon ciel. Noms, chiffres et couleurs illustratifs remplacés par les données et composants actuels. | Décidé | #1083 |
| D9 | 28/11 08:54 | Accès verrouillés | Ajouter au prototype les cas d'**aventures et de quêtes verrouillées**. | Aventure verrouillée : voir D18 (redirection vers la boutique) ; quête verrouillée par la progression : toucher la ligne révèle le prérequis (Lyre : Q6 demande Q5). Décision d'accès issue du modèle catalogue + droits. | **Décidé** (validé le 28/11, D34) | `docs/validation/lumen-v2-1081/access-review/` |
| D10 | 28/11 08:54 | Navigation entre aventures | Depuis une constellation, pouvoir **passer d'une aventure à une autre** (ouvert à discussion). | Flèches **en haut**, à côté du nom de l'aventure : ouvrent la première constellation de l'aventure voisine en gardant le filtre « À compléter ». Flèches **en bas** : constellations de l'aventure active. | **Décidé** (28/11, arbitrage D14) | `access-review/navigation-aventure-390.png` |
| D11 | 28/11 08:54 | Barre du bas pendant la partie | La barre du bas n'est pas toujours affichée (ex. sous la grille) : volontaire ? | **Oui, volontaire** : elle disparaît pendant la partie, y compris pause et aide, pour laisser la place à la grille ; Retour reste visible en haut. | Remplacé par D44 | `play-review/` |
| D12 | 28/11 08:58 | Écran de jeu | Affiner la maquette de l'écran où l'on joue ; montrer le **rendu complet attendu**. | Quête 35 (Lyre, grille réelle 7 × 7, frontières de territoire accentuées) : en-tête Retour + Pause ; chrono officiel et compteur de Gardiens **au-dessus** ; Annuler, Effacer, Vérifier +5 s, Indice +15 s **juste en dessous** ; pas de barre de navigation. Tient dès 320 px. Pause, règles, vérification et Défi du jour illustrés. | Proposé, à valider | `docs/validation/lumen-v2-1081/play-review/` |
| D14 | 28/11 | Navigation entre aventures (suite D10) | **Flèches en haut**, à côté du nom de l'aventure (ouvrent sa première constellation, filtre conservé) ; flèches du bas pour les constellations de l'aventure active. | À conserver tel quel dans le prototype. | Décidé | D10 |
| D15 | 28/11 | Formule des pourcentages (D4/D5) | **Quêtes et badges à égalité** : (quêtes résolues + badges acquis) / (quêtes + badges possibles), arrondi inférieur, 100 % = maîtrisée ; même formule pour l'aventure sur les totaux du catalogue. | Inchangé. | Décidé | D4, D5 |
| D16 | 28/11 | Bilan personnel E49 | **Pas maintenant** : « Ma semaine » reste dans le Défi ; un bilan sera réétudié plus tard avec de vraies données d'usage. | Retirer E49 du périmètre du jalon 4 (garder l'état documenté comme différé). | Décidé (différé) | — |
| D17 | 28/11 | Indications de découverte E50 | **Une fois, au premier usage** : bulle discrète et fermable la première fois qu'une fonction devient utile (ex. Badges, cloche, classement), jamais réaffichée. | À illustrer dans le prototype (déclencheurs et persistance par compte). | Décidé, à prototyper | — |
| D18 | 28/11 | Aventure verrouillée | « Quand on veut afficher une aventure verrouillée, il faut **rediriger vers la boutique**. » | Flèches, swipe, carte ou « Voir l'accès » vers une aventure verrouillée ouvrent directement la boutique ; « Continuer gratuitement » ramène à l'aventure d'origine. Remplace l'aventure verrouillée consultable de D9. | Remplacé par #1240 (6/12/2026) | `shop-review/boutique-aventure-verrouillee-390.png` |
| #1240 | 06/12 | Aventure verrouillée | « Aucun renvoi automatique à la boutique » ; valoriser le jeu complet ; retours du 6/12 (toutes les constellations, bandeau, chapitres à venir, base 10 × 1 000 quêtes). | En V2, flèches, swipe, carte ou constellation voisine affichent l'aventure verrouillée en place : bannière, bandeau « Découvrir Premium » (seul accès à la boutique, en fenêtre), toutes ses constellations en tuiles sur plusieurs lignes (sans carrousel, sans quêtes) ; 10/12 (recette #1240) : remplacé par la même structure qu'une aventure ouverte — carrousel et fiche de constellation, quêtes cadenassées dont le toucher explique le verrou, sans fiche astronomique ni légende (pas de spoiler) ; un visiteur voit l'offre réelle et crée d'abord un compte, puis revient à l'offre. La page du chapitre II porte le bandeau et huit cartes mystère « Chapitre III » à « Chapitre X ». Boutique : « Tout débloquer », part du jeu sur 10 000 quêtes prévues (entiers, total 100), avantages réels, déblocage gratuit « Badges : n / N ». | Fait, à recetter | `v2-sky-browser-tests.mjs`, `sky-navigation-browser-tests.mjs` |
| #1255 | 07/12 | Sélecteur de chapitre, navigation continue et badges compacts | Spec propriétaire #1255, reprise le 07/12 après recette de la première version (bandeau fusionné + explorateur, refusée : changement de chapitre introuvable) et validée sur maquette avant tout changement d'interface. | Un seul écran sur tous les appareils (recette du 08/12) : la grille de cartes de constellations et l'écran de détail séparé sont supprimés, y compris sur ordinateur ; liste des chapitres, bandeau d'aventure, carrousel de constellations puis quêtes de la constellation choisie tiennent sur le même écran (colonne centrée et cinq vignettes sur fenêtre large). Chapitre : liste déroulante dans l'en-tête à la place du titre « Mon ciel », sur la première ligne de Mon ciel sous 600 px (chapitres ouverts avec quêtes et %, chapitre fermé avec sa condition, « Revoir la célébration », bandeau Premium et chapitres III–X mystère en fin de liste ; Échap). Aventure et constellations : sélecteurs de production conservés (bandeau avec ‹ ›, « Chapitre I · Aventure n / N », pagination ; carrousel à trois tuiles). Les flèches d'aventure comme celles des constellations traversent aventures et chapitres, sans boucle aux extrémités ; à la dernière aventure, › ouvre la liste des chapitres si un chapitre publié reste fermé. Page de chapitre (#1228) supprimée. Aventure verrouillée : en place, bandeau « Découvrir Premium » et tuiles (#1240). Quêtes en chemin sinueux dont le nombre de lignes s'adapte à la hauteur pour ne pas défiler (2 par ligne, 4/3/3, 5/5 ou une seule ligne sur ordinateur peu haut, pour dix quêtes). Quatre points fixes sur l'arc inférieur du cercle (Rapidité, Autonomie, Sans erreur, Maîtrise ; or obtenu, gris manquant, plus grand si obtenu), cercle or à 4/4, bleu si résolue non maîtrisée ; total « n/N badges ⓘ » avec les quatre compteurs réels. Aucun changement de données, droits ou V1. Remplace la page de chapitre de #1228. | Fait, à recetter | `v2-sky-tests.mjs`, `v2-sky-browser-tests.mjs`, `v2-sky-chapter-browser.mjs` |
| #1315 | 12/12 | Mon ciel par chapitres | Planche propriétaire des quatre états de maîtrise, puis « Spécification de navigation actualisée (12/12) » du ticket : remplace le sélecteur de chapitre et le bandeau d'aventure de #1255, pas les règles de maîtrise ni le doré. | Mon ciel affiche une seule aventure sous un repère unique « ‹ Chapitre II · Les Abysses » ; flèches, swipe et « Carte » restent dans cette aventure. « Chapitres et aventures » : dix lignes sobres avec le pourcentage entier de quêtes résolues (sans les badges), un seul chapitre déplié à la fois, cartes illustrées des aventures, rang et lien de classement de l'aventure sur sa carte ; un tap ouvre Mon ciel sans lancer de quête ; au retour, chapitre redéplié, « Aventure actuelle » au contour cyan, défilement seulement si la carte est hors écran. Le classement de la constellation est à côté de son nom. Doré réservé à la maîtrise (tracé neutre entre deux quêtes maîtrisées). | Livré en V2, à recetter sur Pixel | captures de la branche `captures/1315-1318-1319` |
| #1318 | 12/12 | « Résolue » et « Maîtrisée » au premier plan | Rendre lisible ce qui distingue une quête résolue d'une quête maîtrisée, sans changer la règle. | Un état par quête sur le parcours (Maîtrisée ✦, Résolue ✓, à jouer, verrouillée) ; deux compteurs distincts « n/N résolues » et « n/N maîtrisées », jamais de pourcentage composite ; le détail des badges, des rangs et des temps s'ouvre depuis les compteurs. « Maîtrise ⓘ » donne les conditions avant de jouer ; après la victoire, une ligne lit cette tentative (maîtrisée, conditions manquantes, déjà maîtrisée, non admissible) depuis la règle réelle (`performanceAttempt`, `mergeEarnedBadges`, délai de rejeu). Un rejeu moins réussi ne retire rien. | Livré en V2, à recetter sur Pixel | idem |
| #1319 | 12/12 | « À maîtriser » et « Maîtriser mon ciel » | Vocabulaire de la maîtrise quand Lumen invite à perfectionner des quêtes. | Filtre « À maîtriser » (To master / Por dominar) et bouton de célébration « Maîtriser mon ciel » (Master my sky / Dominar mi cielo) ; logique du filtre, ciblage #1303 et « Quête suivante » filtrée inchangés. | Livré en V2, à recetter sur Pixel | idem |
| D19 | 28/11 | Écran boutique | Mettre à jour la boutique du prototype avec **l'écran actuel de la production** (allégé). | E40 rendu par le vrai composant de production (#1029) dans le même cadre que l'app ; l'ancienne capture V1 n'est plus utilisée. | Décidé, fait | idem |
| D20 | 28/11 | Code couleur des états | Le vert de « Terminée » se lit comme le summum alors que c'est « Maîtrisée » ; ouvert à proposition. | **Proposition** : échelle qui s'allume du froid vers le chaud. À découvrir (éteinte, pointillés) < En cours (bleu discret) < Terminée (bleu argenté) < Maîtrisée (**or**, seule teinte chaude, halo, comme la 1re place et les badges). Trait de progression de 2 px par carte. | **Décidé** (validé le 28/11) | `shop-review/mon-ciel-couleurs-390.png` |
| D21 | 28/11 | Bascule Général / Mes amis | Ajouter dans Classements un **toggle Général versus Amis**. | Deux bascules : **Aventure / Défi du jour**, puis **Général / Mes amis** (plus compacte). Elles s'appliquent aux deux classements. À l'intégration, le classement d'aventure « Mes amis » demandera une lecture serveur filtrée sur les amis (n'existe aujourd'hui que pour le Défi). | Décidé, fait | `rankings-review/` |
| D22 | 28/11 | Classement du Défi | Depuis Classements, « Défi » ouvrait un écran qui ne montre pas le classement tel que défini aujourd'hui : **aligner**. | Le Défi affiche le tableau de production (`renderDailyBoard` : podium, « Ta position », participants) avec Général/Mes amis, plus Jouer au Défi et Ma semaine ; « Classements du Défi » (E26) ouvre ce même écran. Le classement d'aventure suit la production : podium, « Ta position », « Voir autour de ma position » (±5), carte masquée quand la liste contient sa ligne. | Décidé, fait | `rankings-review/` |
| D23 | 28/11 | Classement des quêtes | « Où voit-on le classement des quêtes ? » Comme en production, il vit **dans la quête** : écran de victoire et revue d'une quête résolue (toucher la quête dans Mon ciel). Pas d'onglet dédié. | E14 affiche le podium des 3 meilleurs temps officiels (`createPodium`) et « Ta position » hors podium, sous le résultat ; les quatre badges passent sur une ligne compacte. | Fait, à valider | `rankings-review/classement-quete-390.png` |
| D24 | 28/11 | Étoile de la victoire | « Dans l'écran de victoire il manque la partie où on voit la nouvelle étoile s'allumer. » | E14 reprend la révélation de production (#skyReveal) : « NOUVELLE ÉTOILE », « Une nouvelle étoile s'allume », nom de l'étoile, constellation avec l'étoile qui naît puis ses lignes (starBirth, lineBirth), progression « n / total étoiles ». Rejeu ou revue d'une quête résolue : « QUÊTE ACCOMPLIE », constellation déjà allumée, sans animation. | Fait, à valider | prototype E14 |
| D25 | 28/11 | Portée du prototype | Le prototype n'est pas exhaustif ; ce qui n'y figure pas n'est pas oublié. | **Règle** : tout état non refait dans le prototype reste identique à la V1 (voir la matrice : E06, E16, E17, E18…). Tout écran refait doit reprendre chaque élément V1, sauf décision contraire consignée ici. Contrôle de parité ci-dessous. | Décidé | [Contrôle de parité](#contrôle-de-parité-v1--écrans-refaits-2811) |
| D26 | 28/11 | Sons | « Les sons dans réglage. » | Le bouton Sons quitte l'en-tête : réglage dans Mon espace › Langue et son (E37), y compris pendant la partie. | Révisé : recette V2 du 30/11, le bouton revient dans l'en-tête V2 à gauche de la cloche (même réglage, mémorisé) ; la ligne Mon espace reste. | E37 |
| D27 | 28/11 | Partager Lumen | « L'icône partager tu la mets dans Mon espace. » | Mon espace › Partager › « Partager Lumen » ouvre la feuille de partage (texte d'invitation de production). | Décidé, fait | E35 |
| D28 | 28/11 | Parité de la victoire | « Comble les manques, globalement sur le proto. » | E14 après victoire : temps final, record (nouveau / égalé / écart), récompenses de production `rewardSlots` (Nouveau / Acquis / manquant), « Maîtrise du premier coup », podium, Quête suivante, ➤ Défier, ↻ Rejouer (nouvelle tentative), « Partager ma réussite » à la fin ou maîtrise d'aventure (#932, aussi sur E06 et E18). La victoire met à jour la progression simulée. Revue d'une quête résolue : inchangée, avec Défier. | Fait, à valider | prototype E14, E06, E18, E35 |
| D29 | 28/11 | Signal du Défi du jour | « Il faut que l'user sache qu'il a un défi à jouer. » | **Pastille dorée sur l'onglet Jouer** tant que le Défi est ouvert et non joué ; **carte Défi** à côté de « Reprendre » dans Mon ciel et Jouer : « À jouer · 1 essai » → Défi ; « Défi joué · temps · rang » → classement du Défi ; « Revient demain » si indisponible. Pas de 5ᵉ onglet (320 px), pas dans la cloche (réservée au social), rappel hors appli = push #1032. Remplace la puce Défi de l'en-tête V1. | Fait, à valider | Panneau Prototype › Défi du jour (3 états) |
| D30 | 28/11 | Règle d'or : pas de défilement | « Le proto ne respecte pas toujours la règle d'or de ne pas devoir scroller. » | Chaque écran tient sans défilement vertical en 360×640 et 390×844 (#705). Contrôle automatisé des 50 états : 18 dépassaient (fiches V1 avec capture, victoire, détail de constellation). Corrigé : captures V1 bornées à la hauteur, victoire compacte (podium compact de production, actions sur deux lignes, liens de storyboard retirés), lignes de quête resserrées sous 700 px. Restant : aucun (la boutique E40 est une modale qui tient à l'écran). | Fait | — |
| D31 | 28/11 | Taille d'une constellation | « Une constellation fera maximum 10 quêtes. » | Plafond de conception : la règle d'or (D30) est vérifiée sur le détail d'une constellation de 10 quêtes en 360×640 ; aucun cas plus long à prévoir. | Décidé | D30 |
| D32 | 28/11 | Mesure V1/V2 | « Pas besoin de la comparaison analytique V1/V2. » | Pas de variante `v1`/`v2` dans le contrat de collecte (retire ce point de l'audit). | Décidé | — |
| D33 | 28/11 | Découpage du développement | « Ok pour ton découpage. » | Quatre PR successives vers `main`, toutes derrière `ux_preview` (désactivé) : **1** socle (drapeau, bascule V1/V2, navigation, cloche, Mon espace, signal du Défi) ; **2** Mon ciel et détail (états, %, navigation entre aventures, accès verrouillés) ; **3** jeu et victoire (étoile, victoire complète, partages) ; **4** classements, avec en PR séparée la lecture serveur du classement d'aventure « Mes amis ». Activation unique à la fin, sur le compte du propriétaire. | Décidé | — |
| D34 | 28/11 | Validation avant développement | Le propriétaire fige les décisions structurantes avant la PR 1 ; les décisions de présentation se valident pendant la bêta. | Validés tels quels : D2 navigation et mémoire par onglet, D7 cloche (demande/duel comptés jusqu'à la décision, résultat jusqu'à l'ouverture, Défi hors cloche), D9 accès verrouillés, D11 barre du bas masquée en partie. Restent à valider en bêta : D1, D12, D23, D24, D28, D29. | Décidé | — |
| D35 | 28/11 | PR 1 · socle V2 | Développement lancé (D33). | `ui/v2-shell.js` : barre du bas à 4 onglets masquée sur la grille et sous les célébrations, cloche sur le compteur social, pastille Défi sur Jouer, arrivée unique dans Mon ciel ; Mon espace : Sons dans la ligne Langue, « Partager Lumen ». Les onglets ouvrent les écrans V1 existants (refonte des écrans : PR 2 à 4). Relecture de l'autorisation aux points sûrs, au plus toutes les 5 min, comptes porteurs seulement. | Fait, à recetter | `scripts/v2-shell-tests.mjs`, `my-space-browser-tests.mjs` |
| D36 | 28/11 | PR 2 · Mon ciel V2 | Développement (D33). | `ui/v2-sky.js` remplace en V2 les pages de Mon ciel : bandeau d'aventure avec flèches (D14 ; aventure verrouillée → boutique, D18), % quêtes + badges (D15), une carte par constellation avec symbole + libellé + teinte (D3, D20), vue Badges (D1), « Reprendre la quête n » et carte Défi (D29). Une carte ouvre le détail V1 (sa refonte reste à faire). La visite guidée garde Mon ciel V1. L'invite de quête bonus attend sous Mon ciel. | Fait, à recetter | `v2-sky-tests.mjs`, `v2-sky-browser-tests.mjs` |
| D37 | 28/11 | Bêta propriétaire | « Active la V2 pour mon compte » (compte confirmé par le propriétaire). | Migration #1087 appliquée en production, `ux_preview` activé, `ux_v2_preview` accordé à ce seul compte ; vérifié par simulation de session (accès vrai, `anon` sans droit d'exécution). | Fait | Supabase |
| D38 | 28/11 | PR 2b · détail de constellation V2 | Suite du chantier (D33). | Bandeau d'aventure avec flèches (D14), carte de la constellation (%, quêtes, compteurs de badges), Fiche, filtre « À compléter » conservé entre flèches (D2, D10), lignes de quête (temps officiel, 4 badges), ligne verrouillée qui affiche sa raison (D9), flèches de constellation en bas. Une ligne clique la carte V1 (mêmes gardes). Tient en 360×640 avec 10 quêtes. | Fait, à recetter | `v2-sky-browser-tests.mjs` |
| D39 | 28/11 | PR 4 · Classements V2 | Suite du chantier (D33) ; écran de jeu et victoire laissés en l'état en attendant l'essai du propriétaire. | L'onglet Classements ouvre le classement d'aventure de production (#974) avec une barre Aventure / Défi et les flèches d'aventure (aventures accessibles) ; Défi ouvre le tableau du Défi de production (Général / Mes amis). « Mes amis » pour l'aventure est affiché désactivé avec une note : la lecture serveur filtrée sur les amis fera l'objet d'une PR SQL séparée. | Fait, à recetter | `v2-rankings-tests.mjs`, `v2-sky-browser-tests.mjs` |
| D40 | 28/11 | PR 3 · écran de jeu V2 | « L'écran de jeu est encore très V1. J'aimais bien les maquettes préparées pour la V2. » | Comme la maquette (D12) : en-tête ‹ Mon ciel · constellation / quête · Pause (en-tête LUMEN et bandeau Mon ciel masqués en partie), statut étiqueté (Chrono officiel, Gardiens), « Règles » à côté de Contrôle guidé, ligne de maîtrise sous les commandes. Chaque bouton clique le contrôle V1. Correctif : sur les écrans de navigation V2, la cloche et Mon espace restent accessibles au-dessus de Mon ciel (et Fermer/partage de Mon ciel disparaissent). | Fait, à recetter | `v2-sky-browser-tests.mjs` |
| D41 | 28/11 | Classement d'aventure « Mes amis » | Suite du chantier (D21). | Fonction `lumen_group_ranking_friends(p_id)` : toi + tes amis acceptés, mêmes points et égalités que le classement général, 50 lignes au plus, une seule lecture par choix (Free-first). La bascule Général / Mes amis est active dans Classements V2. Vérifiée en production dans une transaction annulée (10 participants, ta 3e place). | Fait, migration à appliquer | `group-ranking-tests.mjs` |
| D42 | 28/11 | Bêta · bandeau Défi en doublon (#1083) | « Le bandeau Défi du jour reste visible après participation, en doublon du bouton compact Défi joué. » | En V2, le bandeau V1 « Défi du jour » (et « Ma semaine ») de Mon ciel disparaît dès que le défi du jour est joué, sans espace résiduel ; la carte compacte « Défi joué · Voir le classement » reste ; le bandeau revient au prochain défi non joué. | Fait, à recetter | `v2-sky-browser-tests.mjs` |
| D43 | 28/11 | Bêta · fermeture par appui extérieur (#1094) | « Toucher le fond assombri ne ferme pas Ta semaine dans les étoiles ; généraliser aux modales non plein écran V2. » | `ui/v2-dismiss.js` : appui commencé et terminé sur le fond d'une modale listée → son bouton Fermer (focus restauré par la modale) ; Échap sur desktop. Liste : Ma semaine, aide du Défi, intro du Défi, Mes défis, Amis, choix d'ami, Cercles, partage de défi, Mes signalements, règles. Exclues : confirmations, saisies, résultats, célébrations, tutoriels, délai de rejeu. Social, Classements et règles des badges gardent leur fermeture existante. | Fait, à recetter | `v2-dismiss-tests.mjs` |
| D44 | 28/11 | Navigation persistante (remplace D11) | « Il manque une cohérence globale de navigation. Dans la grille, on ne sait plus où cliquer pour en sortir. Maintenir tout le temps en haut le bandeau avec la cloche et Mon espace, et en bas la barre des 4 boutons ? » | En V2, l'en-tête (LUMEN, cloche, Mon espace) et la barre du bas (Jouer, Mon ciel, Classements, Social) restent sur tous les écrans, grille comprise (Jouer actif). Seuls les célébrations, tutoriels et invites de quête les recouvrent. La flèche ‹ de l'écran de jeu disparaît (les onglets la remplacent) ; la ligne de quête garde le titre et Pause. La grille et les commandes tiennent toujours en 360×640. | Décidé, fait, à recetter | `v2-shell-tests.mjs`, `v2-sky-browser-tests.mjs` |
| D45 | 28/11 | Swipe partout | « Pouvoir swiper d'aventure en aventure, de quête en quête, de classement en classement ; il faut pouvoir swiper partout. » | `ui/v2-swipe.js` : un geste horizontal ≥ 55 px fait comme les flèches. Mon ciel : aventure (verrouillée → boutique) ; détail : constellation ; Classements : aventure. La revue d'une quête se parcourait déjà de quête en quête par swipe en production : inchangée. Jamais sur la grille (le glisser y marque les cases) ; défilement vertical et appuis inchangés. | Fait, à recetter | `v2-swipe-tests.mjs`, `v2-sky-browser-tests.mjs` |
| D13 | 28/11 09:04 | Passage de relais | Consigner les décisions et les dernières maquettes dans le ticket ; poursuivre le prototype avec Claude. | Ce journal + `LUMEN_V2_HANDOFF.md` ; récapitulatif posté sur #1081 (la mise à jour de Codex a été interrompue). | Décidé | #1081 |

### Décision de finition du 28 novembre

**D46 · Classements dépliés par défaut.** En V2, Classements › Aventure › Général
affiche le podium puis les dix premières lignes de la liste, à partir de la
quatrième ligne du classement. La pagination donne accès à la suite. La position
personnelle apparaît séparément uniquement tant qu’elle est hors des lignes
chargées. Le repli d’ouverture de D22 reste le comportement V1.

**D47 · Un seul accès au Défi dans Mon ciel.** La carte compacte tient lieu
d’entrée dans tous les états du Défi, y compris avant participation. « Ma semaine »
reste accessible depuis le Défi. Cette règle étend D42 à l’état non joué. Les noms
de constellation peuvent passer sur deux lignes dans la grille et dans le détail.

**D48 · Retour entre les onglets principaux.** Une fois les fenêtres fermées,
Retour Android ou navigateur restaure l’onglet précédent de la V2. Avancer
refait le trajet. Le Défi conserve son historique propre. Une fois le premier
onglet atteint, l’historique du navigateur reprend son comportement habituel.

## Contrôle de parité V1 · écrans refaits (28/11)

Méthode : éléments du balisage V1 (`index.html`, `src/ui/game-screen.js`, SHA de départ
`73e75850`) comparés au prototype (`a95738b` + D24). Comparaison de code, pas de recette
à l'écran. **Manque** = élément V1 absent sans décision ; **Déplacé** = présent ailleurs,
sans décision explicite.

| Écran | Élément V1 | Prototype | Écart |
|---|---|---|---|
| Victoire E14 | Temps final + record personnel (`skyRevealTime`, `skyRevealRecord`) | Affichés après la victoire | Comblé (D28) |
| Victoire E14 | Récompenses avec distinction nouveau / déjà acquis (`rewardSlots`, état `new`) | `rewardSlots` de production | Comblé (D28) |
| Victoire E14 | Tuile rang à côté du temps (`skyRevealRank`) | Podium + « Ta position » sous le résultat (D23) | Conforme sur le fond, à valider |
| Victoire E14 | « ➤ Défier » (`skyRevealShare`) | Feuille de partage du défi | Comblé (D28) |
| Victoire E14 | « Partager ma réussite » à la fin ou maîtrise d'aventure (#932) | Victoire concernée, E06, E18 | Comblé (D28) |
| Victoire E14 | « ↻ Rejouer » | Victoire et revue, nouvelle tentative | Comblé (D28) |
| Victoire E14 | Motif du défi remarquable (`successChallengeReason`, « Maîtrise du premier coup ») | Affiché à la maîtrise au premier essai | Comblé (D28) |
| Victoire E14 | « ✦ Mon ciel » | Onglet Mon ciel (barre du bas) | Déplacé, cohérent avec D6 |
| En-tête | « Partager Lumen » (`shareLumen`, `mapShareLumen`) | Mon espace › Partager | Déplacé, décidé (D27) ; boutons V1 retirés au lot 3 de #1115 |
| En-tête | Bouton Sons en un geste (`soundToggle`) | Dans Réglages (E37) | Déplacé, décidé (D26) |
| En-tête | Puce « Défi du jour » (`dailyChip`) | Pastille sur Jouer + carte Défi | Remplacé, décidé (D29) |
| Jeu E11 | Pause, Quitter/Abandonner, Règles, Annuler, Effacer, Vérifier, Indice, contrôle guidé | Présents (abandon dans la pause) | Conforme |
| Jeu E11 | Sons pendant la partie | Réglages (E37) | Décidé (D26) |
| Mon ciel E04 | Visite guidée de Mon ciel (`skyTour`) | Non illustrée | Retirée (#1115 lot 7) : morte depuis #569, aucune quête ne l’ouvrait |
| Classements E25 | Podium, « Ta position », liste complète, Général/Mes amis du Défi | Alignés sur la production (D21, D22) | Conforme |
| Détail E07 | Quête suivante d'une quête terminée, règles des badges, délai de rejeu (E48) | Présents ou en fiche V1 | Conforme, à recetter |

Tous les écarts relevés sont comblés ou arbitrés (D26–D29).

## Arbitrages encore ouverts (jalon 4)

1. Validation en bêta des décisions de présentation : D1, D12, D23, D24, D28, D29 (D34).
3. Validation explicite du jalon 4 avant toute intégration dans l'application.

Tranchés le 28/11 : D10/D14 (flèches en haut), D4–D5/D15 (quêtes + badges à égalité), E49/D16 (différé), E50/D17 (une fois au premier usage).

## Recette mobile #1101 (29/11)

- Jeu : titre de quête complet sur plusieurs lignes (statut de qualification sur la ligne de la constellation) ; la barre Rapidité a sa propre bande sous le chrono.
- Notifications : ouvrir ou balayer retire de la liste active (état local par compte), sans accepter, refuser ni supprimer ; cloche neutre à zéro.
- Social (E27) : titre « Social », groupes Amis / Duels / Activité, croix masquée (la barre du bas sert de sortie). Toutes les entrées existantes sont conservées ; la maquette ne place pas Mes cercles, Inviter des amis, Défi du jour ni Classements, rangés provisoirement dans le groupe le plus proche (arbitrage à confirmer).
- Mon espace (E35) : groupes Compte / Services / Partager, langue et sons tiennent en 360 px. Écarts restants sans arbitrage : pas d'entrée Boutique ni Rappels dédiée, « Bilan personnel » non livré (Statistiques avancées existantes), présentation en panneau et non en page.
- Constellation : numéros 1–10, meilleur chrono officiel local, rang personnel (`lumen_my_quest_places`), « Fiche astronomique », pas de filtre « À compléter » sur cet écran.
- Mon ciel : Défi non joué en action principale jaune, « Reprendre » en secondaire.

## Jouer V2 (option B, 29/11)

- Accueil Jouer : « Défi du jour » puis « Continuer la quête ». Défi à faire : « Jouer le défi » (principal) ; commencé : « Reprendre le défi » ; joué : « Voir mon résultat » (secondaire) et rang s'il a déjà été affiché sur cet appareil. « Voir ma semaine » ouvre l'écran hebdomadaire sans essai. Une partie en cours (tentative, Défi ou duel) rouvre directement sa grille.
- Partie : « Constellation · Quête x/y », difficulté sans « n × n », statut de qualification ; chrono officiel avec bande Rapidité réservée ; Gardiens en grand ; Pause et ⋯ (Options de partie avec Contrôle guidé, Règles, Quitter) ; zone fixe sous les commandes pour l'indice, la ligne de maîtrise et les messages : la grille ne bouge plus.
- Écarts assumés : la bande Rapidité reprend la logique existante (secondes réelles hors pénalités, comme la règle du badge) alors que la maquette indique « pénalités comprises » ; « Jouer le défi » et « Reprendre le défi » passent par l'intro existante (règle d'accès et essai unique) ; le rang est le dernier affiché, pas une relecture.

## Détail d'une constellation (#1101 §6, 29/11)

- Le tracé réel, agrandi (géométrie inchangée), ouvre l'écran sur un ciel bleu-violet ; la bordure dorée est réservée à une constellation maîtrisée.
- Navigation unique : « Mon ciel » (retour) et le nom de l'aventure en texte ; une paire de flèches autour du dessin et le même balayage. Aux extrémités, constellation de l'aventure voisine si elle est accessible (sinon son offre, comme sur l'accueil), sans boucle. Pagination du bas supprimée, repère « n / N » conservé.
- Parcours étoilé : deux colonnes en serpentin, ordre DOM et clavier du catalogue (1–10), tracé lumineux puis futur pointillé. Les étapes réussies conservent rang personnel (`lumen_my_quest_places`, lecture groupée), meilleur chrono officiel local m:ss ou « — » et quatre pictogrammes : Rapidité, Autonomie, Sans erreur, Maîtrise. Acquis en contour vert continu, manquant en corail pointillé, nom et état accessibles. Les verrous ne montrent aucun record.
- Arbitrage parcours étoilé : « À compléter », icône seule dorée en actif, ne garde que les quêtes non terminées, y compris verrouillées, sans renumérotation. Cette décision remplace la règle de #1105 pour le détail V2 uniquement. Une quête terminée sans tous les badges reste hors du filtre ; les badges manquants sont indiqués séparément dans son état vide, avec retour à toutes les étapes. Accueil et V1 inchangés.
- État, quêtes réussies et pourcentage de badges sont distincts ; « Terminée » ne signifie pas « Maîtrisée ». Le pourcentage du détail porte sur les seuls badges, contrairement à la complétion globale d’accueil.
- « Badges ⓘ » ouvre le panneau de règles existant ; le focus revient sur le bouton.
- Écarts : le panneau garde son contenu de référence (badge 🧠 nommé « Autonomie », pas « Sans assistance » ; ordre et bouton « Fermer » en haut) ; à 360 × 640 la liste défile.
- Accueil Mon ciel : marge élargie entre les flèches d'aventure, la barre et le pourcentage (retour du 29/11).

## Hors prototype (rappel #1087)

Bêta privée par compte : interrupteur serveur `ux_preview` (désactivé) + capacité
`ux_v2_preview`, invités exclus, bascule bloquée pendant une tentative. La migration
`20261128150200_lumen_ux_v2_lab_1087.sql` est appliquée en production depuis le 28/11 (D37),
accès limité au compte du propriétaire.
## Retours ciblés du 29 novembre, issue #1101 §9–10

Au lancement normal V2, Mon ciel précède la grille pendant la restauration de la
préférence. La page initiale suit la prochaine quête canonique accessible.
Dans le détail, « À compléter » conserve les quêtes non terminées et celles dont
les badges sont incomplets. Le rond numéroté devient doré lorsque tous les badges
sont acquis. Les chronos officiels lisent aussi les projections canoniques directes.
Dans Jouer, Continuer affiche la position locale dans la constellation.
Ces six corrections excluent le Défi du jour et conservent le filtre de l’accueil.

## Arbitrage final Défis et classements, issue #1101 §11

Le lancement normal reste sur Mon ciel. Jouer ouvre ensuite directement la grille
normale ; Défis possède son onglet. L’en-tête compact et les quatre onglets restent
visibles en jeu. Cette décision remplace les anciennes entrées Compétition et la
carte Défi dans l’accueil Jouer.

Défis réunit la sélection jour/semaine, le lancement puis le résultat officiel et
le classement déplié. Consulter ou sortir avant le premier geste ne démarre aucun
essai. Le premier geste demande le début officiel existant ; pause et changement
d’onglet conservent la tentative. Seul Quitter confirmé abandonne un essai engagé.
La quête normale utilise toujours son emplacement de sauvegarde distinct.
L’entraînement ne modifie pas le classement et revient à la sélection précédente.

Le bandeau Mon ciel réserve les côtés aux flèches, puis une ligne au rang doré et
au lien de classement sans cadre. Les vues aventure et quête existantes conservent
leur contexte de retour. Aucun changement V1, barème, droit ou schéma serveur.

## Recette ciblée #1101, commentaires du 29 novembre

La grille V2 aligne Gardiens et chrono, avec des chiffres de même taille et le
signal Rapidité sous le temps. Le libellé Chrono officiel disparaît ; le mode
d’entraînement reste identifié dans l’en-tête. Les quêtes terminées perdent leur
petite coche, sans changement du rond doré de maîtrise ni du filtre À compléter.

Le conteneur commun distingue la consultation et le résultat acquitté des
animations et récompenses encore en attente. Les quatre onglets restent accessibles
sur la fiche avec podium, depuis Mon ciel comme depuis les classements. Les retours
contextuels sont conservés et la fiche réserve la place de la barre inférieure.

## Recette ciblée #1101, commentaires du 30 novembre

Après une fin officielle du Défi V2, la pastille réutilise immédiatement le même
repère « joué » que les autres entrées. Il reste lié au compte et au jour : la
navigation, l’entraînement et le rechargement ne le rétablissent pas ; un nouveau
jour non joué retrouve la pastille. Aucun changement d’essai ni lecture réseau
supplémentaire.

Le message de mi-parcours utilise la zone réservée sous les commandes en V2,
sans déplacer ni réduire la grille. Un indice ou un message de jeu prioritaire
le masque ; il est omis si l’espace disponible ne suffit pas. Il n’intercepte
aucun geste. Le composant de grille, les règles et la présentation V1 restent
inchangés ; aucune étape d’apprentissage ne change.
