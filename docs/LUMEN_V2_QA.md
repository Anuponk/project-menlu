# LUMEN V2 · Recette isolée et retour V1

## Contrôle d’accès de la bêta privée (#1087)

La migration #1087 introduit le drapeau `ux_preview` avec la valeur `false`.

État au 28/11/2026 15:34 : migration appliquée en production, drapeau `ux_preview`
activé et capacité `ux_v2_preview` accordée au seul compte du propriétaire (D37).
Retour arrière : désactiver le drapeau ou supprimer la capacité.
Une lecture authentifiée retourne `true` uniquement pour le compte auquel la
capacité `ux_v2_preview` est attribuée, tant qu’elle n’a pas expiré. Le RPC
déduit le compte de la session. Les invités et comptes anonymes sont exclus.

LUMEN Lab se trouve dans Mon espace › Compte. La préférence est locale et
indexée par compte. Elle n’a d’effet que sous une autorisation fraîche. La
lecture est limitée à l’ouverture de Mon espace et au changement de préférence
pour le compte signalé par le registre des capacités. Aucun sondage des comptes
ordinaires. Une erreur réseau, une déconnexion ou un changement de compte
désactive le contrôle. Une tentative active ou en pause bloque la bascule.

Le socle local enregistre la préférence. Depuis la PR 1 de #1081, le rendu V2
(barre du bas, cloche, signal du Défi, Mon espace) s’applique sous autorisation
fraîche et choix V2 explicite. L’autorisation est relue aux points sûrs : au
démarrage, à l’ouverture de Mon espace et au retour au premier plan, au plus une
fois toutes les 5 minutes, et seulement pour un compte porteur de la capacité.
Une révocation rend aussitôt l’habillage V1. Le changement de variante ne doit jamais sauvegarder ni
reconstruire le plateau, le chronomètre, les droits ou les intentions en attente.
La coexistence réelle et le retour V2 → V1 seront testés à ce moment.

## Mise en service publique (#1109)

> **Contrat actuel (#1109, correctif anti-retour V1).** La V2 est l’interface livrée :
> elle est choisie avant la première image (sans constante depuis le lot 4 de #1115), pour les invités
> et les comptes, même réseau lent ou hors ligne (application en cache). Le client ne
> lit plus `lumen_ux_v2_public()` et aucun sélecteur V1 n’est proposé. Une tentative
> créée avant la mise à jour (active ou en pause) s’ouvre telle quelle en V2, sans
> reprise automatique du chrono. L’ouverture arrive sur Mon ciel (D6) ; la tentative
> restaurée reste en pause et se reprend depuis Mon ciel ou Jouer. Seul un rechargement
> du même onglet garde la grille en pause affichée. Une restauration de compte affiche « Ton ciel
> s’éveille… » immédiatement. Le drapeau `ux_v2_public` ne pilote plus que l’accès
> authentifié aux classements (`lumen_ux_v2_access`) ; le passer à `false` ne ramène
> plus la V1. **Depuis le lot 6 de #1115, il est inerte** : les deux RPC héritées
> répondent sans le lire (voir le lot 6 ci-dessous), et les procédures d’activation et
> de retour arrière par drapeau ci-après sont conservées pour l’historique seulement. **Retour arrière :** restauration exact-SHA d’un build antérieur
> (la constante `UX_V2_RELEASED` n’existe plus depuis le lot 4 de #1115), jamais l’effacement de sauvegardes. Une copie déjà
> ouverte ou en cache garde son interface jusqu’à réception du nouveau build. Les
> paragraphes ci-dessous décrivent l’activation historique par drapeau (1.11.1+843).

- Le nouveau drapeau serveur `ux_v2_public` est créé **désactivé**. Déployer la
  migration additive séparément de l’activation. Vérifier ensuite le SHA exact de
  la publication Web et les suites requises par [RELEASE.md](RELEASE.md). Avant
  d’activer, vérifier qu’un invité lit `false`, qu’un compte ordinaire n’a pas le
  parcours Compétition V2, et que la bêta privée fonctionne toujours.
- Après validation, l’opérateur passe uniquement `lumen_commands.feature_flags`
  (`name = 'ux_v2_public'`) à `enabled = true` et actualise `updated_at`.

  ```sql
  update lumen_commands.feature_flags
  set enabled=true, updated_at=now() where name='ux_v2_public';
  select public.lumen_ux_v2_public(); -- true
  ```

  Tester un nouveau navigateur invité, un compte de recette ordinaire, une
  reprise d’essai en pause et le lien daté du calendrier de l’Avent. La V2
  n’inscrit pas de préférence de bêta pour ces joueurs, ne modifie aucun droit
  de jeu ou achat, et ne donne pas aux invités l’accès au RPC Compétition.
- Le démarrage de la grille et les entrées directes ne dépendent pas du RPC
  de configuration. Après résolution du démarrage, l’interface s’applique au
  premier point sûr. Une grille active/en pause, un défi et un écran de résultat
  ne sont pas remplacés. Une recharge dans le même onglet peut conserver
  l’habillage V2 de la même tentative si la politique serveur le permet toujours.
  Le calendrier invité daté conserve son parcours dédié.
  Une ouverture à froid sans réseau conserve V1 ; une erreur temporaire ne
  force pas un changement dans l’onglet déjà ouvert. Les clients ne sondent pas
  en arrière-plan : relecture au démarrage, au retour au premier plan ou en ligne,
  avec 5 min minimum entre lectures réussies dans un onglet.
- Android (TWA) et iOS (web/PWA) utilisent la même publication Web. Les anciens
  actifs en cache restent compatibles ; un redémarrage sûr permet au mécanisme
  existant de service worker d’appliquer la publication. Vérifier les appareils
  physiques séparément de la recette Chromium.
- En cas de régression, remettre uniquement `ux_v2_public` à `false`. Ne pas
  modifier `ux_preview`, les autorisations privées ou les données des joueurs.
  Un nouvel onglet en ligne reprend la politique tout de suite ; un onglet
  existant la reprend à sa prochaine lecture réussie et au point sûr suivant.
  Les clients déconnectés ou une partie déjà engagée ne basculent pas de force.
  Si nécessaire seulement, restaurer ensuite les actifs par le circuit exact-SHA.

  ```sql
  update lumen_commands.feature_flags
  set enabled=false, updated_at=now() where name='ux_v2_public';
  select public.lumen_ux_v2_public(); -- false
  ```

  Vérifier le SHA exact publié dans `/build-info.json`, puis l’interface dans
  deux profils distincts (invité et compte ordinaire sans capacité bêta).
  `document.documentElement.dataset.ux` doit valoir `v2` après activation au
  point sûr ; les quatre onglets doivent rester accessibles sur les fiches et
  podiums. Le retour arrière ne nécessite de supprimer aucune sauvegarde.

## Niveaux de recette

| Niveau | Usage et données | État |
| --- | --- | --- |
| Prototype indépendant | Catalogue, SVG et copies d’écran du produit. Progression et classements simulés. La politique de contenu limite les lectures à l’origine du prototype, dont le catalogue JSON. Aucun SDK d’authentification, client de paiement ou service worker du produit. | Navigation de conception et contrôle de la disposition. |
| PostgreSQL éphémère | Schémas de fixture, table de drapeaux et fonction de capacité extraites des migrations existantes. Identités de test, aucun compte réel. | Migration et fixture #1087 exécutées localement. |
| Aperçu de recette PWA | Réutiliser le dispositif décrit dans [l’aperçu isolé](ISOLATED_VALIDATION_PREVIEW.md). Créer un paquet distinct à partir du futur SHA candidat. SDK et configuration du backend remplacés par des fixtures. | Préparation documentée. Version V2 à intégrer après approbation. |
| QA métier | Base locale jetable avec suite de migrations complète, identités fictives, paiements Stripe TEST et comptes Play de test, transports de notifications capturés. Créer des données nouvelles. | Recette complète à monter avant les essais métier de la V2. |
| Bêta propriétaire | Données et droits réels, activation individuelle après confirmation de l’UUID et contrôle d’un témoin. Les actions métier peuvent compter pour les classements et le social. | Jalon 6, après validation de la conception et de la recette. |

### Vérifications d’isolation

1. Examiner le paquet livré au navigateur, la configuration du SDK, les
   domaines accessibles et les requêtes. Les profils, recettes et journaux QA
   restent dans leur environnement. Exiger un profil navigateur dédié pour
   chaque combinaison identité/appareil.
2. Utiliser des adresses fictives ou contrôlées. Intercepter les SMS, mails et
   notifications. Simuler Stripe et Google Play dans les comparaisons
   d’interface, puis utiliser leurs environnements et identités de test pour les
   intégrations. Vérifier achat, refus, annulation, restauration et idempotence.
3. Établir le classement et le Défi sur les données initiales de QA, appliquer
   les scénarios de quotas, minuit et panne, puis vérifier que l’export ne
   contient aucun identifiant réel.
4. Vérifier que l’origine de recette ne rejoint ni la collecte PostHog produit,
   ni l’infrastructure de notification, ni le backend du jeu réel. Conserver
   preuve de configuration et journal réseau avec le SHA du candidat.

## Retours de recette #1101 · cloche, Social, Mon espace, en-tête de grille (30/11)

**Cloche (§3) — reproduit et corrigé.** Après un rechargement, la lecture des
notifications partait avant que la session soit connue (statut `guest`) et n’était
plus relancée. La cloche retombait alors sur le compteur V1 (`socialBadge`), qui
ignore consultation et mise à l’écart : 3 au lieu de 1 après deux notifications
traitées. Désormais la cloche V2 relit les notifications dès que le compte est connu
(`syncOwner`, une lecture par compte, sans attendre l’intervalle ni sondage) et un
autre compte repart d’une liste vide. Chaque notification active a aussi un bouton
« Écarter » nommé, équivalent accessible du balayage. Ouvrir ou écarter n’accepte,
ne refuse ni ne supprime rien ; l’état local (`dismissed`) existait déjà.
Recette : `scripts/v2-notifications-browser-tests.mjs` (360 × 640, toucher réel :
3 notifications, geste vertical sans effet, appui qui ouvre, balayage, navigation,
rechargement, bouton Écarter, cloche neutre à zéro puis rallumée par une nouvelle).

**Titre et chrono (§§1–2) — non reproduits.** À 320 × 568, 360 × 640 et 390 × 844,
en FR/EN/ES, « Grande Ourse · Grand Chariot · Quête 6/10 » tient entier sur deux
lignes dans l’en-tête et la bande Rapidité ne recouvre ni les Gardiens ni le titre.
La difficulté reste masquée dans la grille V2 (arbitrage #1107). Aucun changement.

**Social E27 et Mon espace E35 (§§4–5).** Corrigé ici (présentation V2 seule) :
l’écran Social commence sous l’en-tête au lieu d’être centré et ne répète plus
« Social » (le titre reste lu par les aides techniques ; les sous-vues gardent le
leur). En invité à 390 px, « Créer un compte ou me connecter » est visible sans
défilement. Écarts restants, **non traités** car ils touchent les parcours :

| Écran | Maquette | Rendu actuel (invité et connecté) |
| --- | --- | --- |
| E27 | Amis : Recherche, Invitations | « Mes amis » regroupe recherche, demandes et invitations ; « Mes cercles » et « Inviter des amis » n’ont pas de place dans la maquette |
| E27 | Duels : Créer un duel, Défi reçu | Une seule entrée « Mes défis » (reçus, envoyés, résultats) |
| E27 | Activité : Notifications, Ma semaine | Notifications et « Classements » ; Ma semaine est dans Défis |
| E27 | — | Invité : texte d’explication et bouton de connexion sous la liste ; à 360 × 640 la carte défile |
| E35 | Écran plein « Mon espace » | Panneau déroulant au-dessus de l’écran courant (en-tête et onglet restent ceux de l’écran courant) |
| E35 | Compte : Profil, Langue et son, Rappels | Langue + Sons sur une ligne, « Compte » (Premium, profil, suppression), « Données et confidentialité » ; pas de Rappels |
| E35 | Services : Aide, Boutique, Bilan personnel | Aide et règles, Statistiques avancées, Signaler un problème, Mes signalements, À propos ; pas de Boutique ni de Bilan |
| E35 | Partager | Partager Lumen (conforme) ; Déconnexion en bas pour un compte |

Proposition : un lot séparé « E35 écran plein » (passage du panneau à un écran V2,
regroupements Rappels/Boutique/Bilan) et un arbitrage produit sur les entrées E27
sans place dans la maquette, avant toute refonte.

## Retour arrière

Au jalon 6, contrôler qu’une suppression de capacité ou la désactivation globale
rend V1 au prochain point sûr et que l’essai en cours conserve identifiant,
chrono et état. Contrôler le témoin après connexion, hors ligne et après
changement de compte. Garder l’ancienne publication Web et appliquer le processus
exact-SHA d’[o2switch](RELEASE.md) si un incident impose aussi une restauration
des actifs. Une restauration Web ne révoque ni des reçus ni des droits serveur.

## Contrôles locaux

Pour #1098, la référence de l’indice ouvert est le storyboard E11 du prototype,
après activation du bouton Indice. Le retour doré se lit sous les commandes. En
recette, ouvrir un indice sur une quête éligible à 360 × 640, vérifier le
surlignage, les 15 secondes au chrono et le retour du focus au bouton à la
fermeture. Observer aussi Vérifier et le Contrôle guidé ainsi que le témoin V1.

- Le sélecteur LUMEN Lab et `ux-lab-tests.mjs` sont retirés par #1115 (lot 1) ;
  `v2-sky`, `v2-competition` et `v2-notifications` tournent sur la V2 livrée.
- `scripts/fixtures/ux-lab-1087.sql` teste le rôle anonyme, l’absence d’identité,
  le témoin, le propriétaire, l’expiration et le kill switch. Exécuter sur une
  base jetable après les dépendances de la migration.

## Audit V1 et plan de décommissionnement (#1115)

Audit de code sur `main` `0533f165` (`1.11.1+843`), sans modification du
produit ni recette à l’écran. Il suppose la livraison de #1109, PR #1116
(`ce954ba3`) :
`UX_V2_RELEASED` dans `src/campaign/feature-flags.js`, habillage V2 dès le
démarrage, plus de lecture client de `lumen_ux_v2_public`, et habillage V1
réservé aux tests sur `127.0.0.1` par `window.lumenLegacyUxTestHarness`
(`scripts/cdp-client.mjs`). **Aucune suppression avant la fusion et la mise en
ligne de #1116, une recette sur Pixel et la validation de ce périmètre** par le
propriétaire. Le rappel push #1034 est hors périmètre.

Principe : `ui/v2-shell.js`, `v2-play.js` et `v2-sky.js` sont une **projection**
des surfaces V1. Ils déplacent des nœuds V1 avec leurs identifiants et cliquent
des contrôles V1 masqués. Un élément « masqué en V2 » n’est donc pas
forcément mort.

Classement : **Partagé** (garder), **Supprimable après #1109**, **Tests
d’abord** (supprimable une fois les suites migrées), **À investiguer** ou
**Risqué** (dépendance serveur, données ou compatibilité).

| Élément V1 | Références | Classement |
| --- | --- | --- |
| Formats et clés de sauvegarde `lumenProgressV1`, `lumenActiveAttemptV1`, files canoniques, restauration, transfert invité | `src/persistence/*`, `game/attempt-engine.js` | **Partagé** : le suffixe `V1` est un numéro de format, pas l’interface. Ne jamais renommer ni purger. |
| Moteur, plateau, commandes `#undo`, `#hint`, `#verify`, chrono `#time`, `#count`, `#speedCountdown`, `#hintCard`, `#msg`, `#rewardLive` | `game-screen.js`, déplacés par `v2-play.js` | **Partagé**. |
| `#attemptPause`, `#attemptAbandon`, `#tutorialHelp` (masqués en V2) | cliqués par `v2-play.js` (l. 108, 135) | **Partagé** : cibles des boutons V2. |
| En-tête V1 `#soundToggle`, `#openSocial`, `#dailyChip`, `#closeMap` | cliqués ou lus par `v2-shell.js` (l. 118, 133, 218, 254, 261) | **Retiré (#1115, lot 7)** sauf `#closeMap` : la barre V2 appelle les gestionnaires directement. |
| `#shareLumen`, `#mapShareLumen` | remplacés par `#mySpaceShareLumen` (D27) | **Tests d’abord** (4 et 1 suites). |
| Mon ciel V1 `#skyNavigation`, `#sectorTabs`, `#constellationPages`, `#mapDetail` | masqués par `v2-sky.js` (la visite guidée `#skyTour`, morte, est retirée au lot 7 de #1115) ; une ligne V2 clique la carte de quête V1 | **Partagé** tant que la visite guidée garde Mon ciel V1 (D36) ; refonte = décision produit et impact d’apprentissage. |
| Bandeaux `#dailyBanner`, `#dailyQuestBanner`, `.game-core>.journey`, `.game-core>.status` | masqués en V2 ; `.journey` lue par `v2-play.js` pour le titre | `.journey` : **Partagé** ; bandeaux : **À investiguer** (rendu encore appelé). |
| `#socialHubClose`, `.map-head` | masqués en V2 | **Tests d’abord**. |
| Branches `if(!v2Shell.active())` de `game-screen.js` (32 appels) : rejeu du Défi, lecteur de classement d’aventure V1, `groupRanking` hors Compétition, repli D22, retour du Défi | `game-screen.js` l. 2816–3265, 4803, 6715, 7000 | **Tests d’abord**, lot par lot ; ne pas toucher l’accès au Défi daté ni la reprise. |
| Sélection `selectedUxVariant`, `queueUxVariant`, `applyUxVariant`, `createPublicV2Rollout`, indice `data-v2-boot` | `game-screen.js`, `ux-lab.js`, `account-switch-boot.js` | **Hors lot** : traité par #1109 (#1116). Ensuite, la branche V1 de `applyUxVariant` ne sert plus qu’au banc de test. |
| `createPublicV2Rollout` (lecture de `lumen_ux_v2_public`) | `ux-lab.js` ; plus appelé après #1116 | **Supprimable après #1116** avec ses cas de `ux-lab-tests.mjs` ; le RPC serveur reste (anciens clients en cache). |
| LUMEN Lab : sélecteur `#uxLabPreference`, `mountUxLab`, libellés `uxLab.*` (fr/en/es), empreintes `i18n-catalogue-review.json` | `ux-lab.js`, Mon espace › Compte | **Supprimable après #1109** côté joueur ; `my-space-browser-tests.mjs` et `ux-lab-tests.mjs` à migrer d’abord. |
| Clé locale `lumenUxVariantV1:<compte>` | `ux-lab.js`, `account-switch-boot.js` | **À investiguer** : préférence de présentation sans valeur de jeu. Cesser de la lire ; ne pas la purger (aucune purge de données joueur). |
| `sessionStorage` `lumenV2AttemptViewV1` | `game-screen.js` l. 1992 | **Supprimable après #1109** si l’habillage ne dépend plus de la tentative ; clé d’onglet, sans données de jeu. |
| CSS `html[data-ux="v2"]` (l. 2197–2836 de `styles.css`) | surcharges V2 | **Partagé** (c’est la V2). Les règles V1 de base restent communes ; ne retirer que les sélecteurs d’éléments retirés, au même lot. |
| RPC et drapeaux `ux_v2_public`, `ux_preview`, capacité `ux_v2_preview`, `lumen_ux_v2_access` | `20261129212812_ux_v2_public_default_1109.sql` ; `lumen_competition_ranking` exige `lumen_ux_v2_access()` | **Risqué** : le drapeau public ouvre aussi le classement Compétition. Ne rien changer sans migration dédiée qui déplace cette garde. |
| Service worker `SHELL` | `sw.js` : fichiers communs, aucun fichier V1 dédié | **Partagé** ; un ancien cache doit charger le build suivant sans erreur. |
| Analytique | aucune variante `v1`/`v2` collectée (D32) | Rien à retirer. |
| Documentation V1 : bêta privée ci-dessus, `test-map.md`, `feature-map.md`, D35–D40 | docs | Mettre à jour au lot qui retire le code ; garder l’historique des décisions. |

Tests : 73 scripts pilotent Chrome via `cdp-client.mjs` (dont trois outils
marketing). 36 citent un identifiant V1 masqué en V2 ; les autres s’appuient
implicitement sur l’habillage V1 (disposition, en-tête). Forcent ou simulent la
V2 : `v2-sky-browser-tests.mjs`, `v2-competition-browser-tests.mjs` (fixture
`v2-browser-fixture.mjs`), `my-space-browser-tests.mjs`,
`daily-challenge-browser.mjs` et `competition-postgrest-*`. Après #1109, ces
suites gardent l’habillage V1 par le banc de test : migrer une suite = la faire
tourner en V2, garder sa couverture métier, puis retirer son recours au banc.

### Lots proposés (un lot = une PR, après validation)

0. **#1109** (PR #1116) fusionné, livré, recetté sur Pixel ; ce périmètre validé.
1. **Lab côté joueur et code mort de #1116** (fait, `claude/1115-lot1-lab` ; `v2-sky` et `v2-competition` en V2 livrée ; le masque de démarrage `data-v2-boot` couvre désormais tout démarrage à froid sans paramètre, invité compris) : retirer `createPublicV2Rollout`,
   `mountUxLab`, `#uxLabPreference` et les libellés `uxLab.*`. Garder `lumen_ux_v2_access` et ses migrations. Tests :
   `ux-lab-tests.mjs`, `my-space-browser-tests.mjs`, `i18n:check`.
2. **Migration des suites** par famille (Mon ciel, jeu, Défi, social, victoire,
   compte) vers la V2, sans affaiblir les assertions ; le banc V1 reste
   disponible jusqu’à la fin du lot. **2a (fait)** : la V2 livrée est le défaut de
   `connectBrowser()` ; 28 des 50 suites passent en V2 sans modification (30 en local ; `play-review-navigation`, qui clique des cartes Mon ciel V1 masquées, et `iau-completion-cloud` ont échoué en CI et restent sur le banc). Restent
   sur le banc, par `connectBrowser({legacyUx:true})` :
   `account-session`,
   `campaign-resume`, `canonical-replay` (avec `daily-challenge-browser`),
   `learning`,
   `quest-review`, `sky-navigation`,
   `ux-cleanup-tests`, `ux-lot`, `play-review-navigation`, ainsi que les outils marketing
   `landing-assets`, `promo-og-assets` et `ui-equivalence`.
   **2b (fait)** : `playFromSky()` (`cdp-client.mjs`) attend l’arrivée V2 dans
   Mon ciel (`lumenDiagnostics.uxArrived()`) puis revient à la grille par l’onglet
   Jouer ; `lumenDiagnostics.setupQuest()` consomme cette arrivée (entrée directe =
   choix de quête). Passent en V2 : `tap-jitter`, `lumen-dialog`, `menu-pause` et
   `iau-completion-cloud`. `browser-tests` (modules prêts) et `drag-cascade` restent
   sur le banc : en V2 à 320 × 568 ils sont instables (finale « safe inset », cases
   couvertes, glissé) ; voir le constat de petite grille ci-dessous.
   `menu-pause` suit les entrées V2 (barre, menu •••, Mon espace) ; Social y est une
   navigation (pause jusqu’à Reprendre, `onTab`). Correctif : « Partager Lumen » dans
   Mon espace V2 n’ouvrait rien sans partage natif (origine masquée à la fermeture du
   menu) ; le repli est ancré au bouton Mon espace. Constat consigné : en mode QA, le
   bandeau réduit la grille V2 à 133 px à 320 × 568 (220 px hors mode QA).
   **2c (fait)** : `admin-preview` passe en V2 (l’échec initial venait de la course
   avec l’arrivée). **À arbitrer** : depuis #1110, les pages de résultat stables
   réservent l’en-tête et la barre V2 (D44, `#skyReveal` à `100dvh − 130px`). À
   360 × 640, la carte de maîtrise défile de 40 px et « Partager ma réussite » passe
   sous la ligne de flottaison, contrairement au contrat #705
   (`adventure-mastery`). Même famille probable : `victory-pending` (le canevas
   bouge à la confirmation), `quest-review` (défilement), `landscape-layout`
   (grille incomplète en paysage iPhone) et `desktop-layout` (bandeau de quête hors
   colonne à 1024 px). Décision produit : compacter ces écrans en V2 ou amender les
   contrats. `abandon-attempt` attend le sablier V2 de #1122 ; `play-review-navigation`
   passe encore par le détail Mon ciel V1 masqué.
   **2d (fait, arbitrage « compacter en V2 »)** : la barre et l’en-tête restent (D44)
   et les écrans V2 sont resserrés. La réserve de navigation ne vaut que pour les
   résultats et revues non célestes, selon l’écran et non l’état cloud : la maîtrise
   d’aventure garde toute sa hauteur (#705) et une victoire en attente ne saute plus
   à la confirmation. Sur écran court, la revue de quête laisse céder le dessin
   (≥ 72 px). En paysage court (#830) : en-tête et barre compacts, grille dimensionnée
   et alignée en haut, sans réserve d’aide sous la grille ; la barre ne couvre jamais
   la grille. Le bandeau QA ne prend plus de place dans le flux en V2. Passent en V2 :
   `adventure-mastery`, `victory-pending`, `landscape-layout` (avec une assertion
   « barre ») et `desktop-layout` (bandeau `#v2PlayHead`). `drag-cascade` aussi :
   la petite grille venait du bandeau QA. Reste : `browser-tests`, dont la finale
   320 × 568 avec encoche de 18 px déborde de 42 px en V2 (marge de sécurité
   probablement comptée deux fois) et passe encore par le Mon ciel V1.
   **2e (fait)** : `openV2Quest()` (`cdp-client.mjs`) ouvre une quête comme un joueur
   dans le Mon ciel V2 (onglet, flèches d’aventure, carte, ligne). `late-game` passe
   en V2 (quête finale par le Mon ciel V2, retour à Jouer après rechargement).
   `iau-completion-cloud` tolère le rechargement d’hydratation prévu (#1131).
   **Restent sur le banc, avec un écart de parité V2 à trancher avant les lots 3 et 4** :
   - `account-session` (module `completed-quest-hold-browser`) : la carte V1 explique
     « quête terminée, en attente de synchronisation » (#537, libellé, infobulle, note
     du ciel) ; la ligne V2 passe par les mêmes garde-fous, sans cette explication ;
   - `ux-lot` : libellé V1 « Quête N » (ordinal global) et raccourci
     `completedQuestNext` ; l’en-tête V2 affiche « Constellation · Quête x/10 » ;
   - `abandon-attempt` : sablier de rejeu sur la carte (#1122) ;
   - `quest-review`, `sky-navigation`, `play-review-navigation`, `campaign-resume`,
     `canonical-replay`, `learning` : parcours du Mon ciel V1 (rail, pages, détail,
     cadenas de badges), à réécrire sur le Mon ciel V2 suite par suite ;
   - `browser-tests` : finale 320 × 568 avec encoche (+42 px) et entrée par le Mon ciel V1.
   **2f (fait, décisions du propriétaire du 1er décembre)** : la ligne de quête du Mon
   ciel V2 montre un petit sablier à côté du rond pendant la fenêtre de rejeu non
   qualifiant (#1122, minutes dans le libellé) et une marque discrète ↻ pour une quête
   terminée en attente de synchronisation (#537, `sync-required` ; raison dans le
   libellé et au toucher). Correctif : une boîte de confirmation qui retire sa propre
   entrée d’historique (#921) n’est plus lue comme un Retour par les onglets V2
   (« Abandonner et revenir au ciel » restait sur Jouer). `abandon-attempt`,
   `account-session` (modules de tenue, rejeu de domaine, reprise favorable) et `ux-lot`
   (« Quête x/10 », indice sous les commandes) passent en V2.
   **2g (fait)** : `browser-tests` (et ses modules) passe en V2. La finale 320 × 568
   avec encoche tient sans défilement depuis le correctif du bandeau QA (2d) ; le
   module `finale-responsive` attend une géométrie stable avant de mesurer (la grille
   V2 se réajuste de façon asynchrone).
   **2h (fait)** : plus aucune suite de la CI n’utilise le banc V1.
   - Suites migrées : `learning`, `play-review-navigation`, `quest-review`, `canonical-replay` (Défi du jour, Social, Duels), `sky-navigation` (fiches, figures astronomiques, éclairage partiel, scènes célestes), `campaign-resume`, `ux-cleanup-tests` et `my-space` (V2 par défaut).
   - Restent sur le banc : la seule simulation d’une page V1 restée ouverte pendant une mise à jour (`my-space`), qui part au lot 4 ; les outils `landing-assets` et `promo-og-assets` capturent désormais la V2.
   - Les contrôles de mise en page purement V1 sont partis avec la V1 : pages de six cartes, rail d’aventures, carte du ciel V1, géométrie de l’en-tête V1, fenêtres V1 de résultat et de semaine du joueur connecté. Leurs équivalents V2 sont couverts par les suites `v2-*`.
   - Défauts V2 corrigés en chemin :
     - mode revue Play à l’arrivée ;
     - parcours « À maîtriser » (« À compléter » avant #1319) ;
     - lumières de récompense rognées ;
     - flèches d’aventure (point de départ et focus) ;
     - chrono d’une tentative officielle reprise sur un autre appareil ;
     - lecture du jour en double à l’entrée depuis Défis ;
     - « Aide et règles » sous la barre du haut ;
     - charte et taille des icônes de la barre du haut.
   - Ouverts : #1143 (liste des places 4 à 13 dans la revue) et #1146 (aventure possédée au-delà d’une aventure verrouillée).
3. **Doublons d’en-tête et de Mon ciel** : `#shareLumen`, `#mapShareLumen`,
   `#socialHubClose`, bandeaux Défi V1 démontrés morts. Les cibles cliquées par
   la V2 restent jusqu’à ce que leurs gestionnaires soient appelés directement.
4. **Branches `!v2Shell.active()`** de `game-screen.js`, une famille à la fois,
   puis la branche V1 de `applyUxVariant` et le banc de test (`cdp-client.mjs`).
   **Fait (lot 4)** :
   - Les branches V1 sont retirées : rejeu du Défi V1, classement d’aventure V1, `groupRanking` hors Compétition, retour du Défi V1, intro du joueur connecté, filtre de badges V1.
   - `selectedUxVariant` et `applyUxVariant` sont retirés. La V2 est montée au démarrage, et seule son arrivée (D6) attend le compte (`arriveV2`).
   - Le banc `lumenLegacyUxTestHarness` et la constante `UX_V2_RELEASED` sont retirés. Retour arrière : restauration exact-SHA.
   - Le Studio vidéo passe en V2 (décision du propriétaire, 1er décembre).
   - **Fait (lot 7)** : la barre V2 appelle directement le son (`createSound().toggle`), l’espace social (`socialHub.open/close`), Mon ciel (`openJourneyMap`, `closeMapOverlay`) et l’état du Défi du jour (`dailyEntry`, lu par la pastille Défis D29 et par `lumenDiagnostics.dailyEntry()`). `#soundToggle`, `#openSocial`, `#socialHubClose` et `#dailyChip` sont retirés du balisage. La visite guidée `#skyTour` est retirée : morte depuis #569 (`learningSkyDiscoveryRequired` et `firstLearningSkyVisit` renvoyaient `false`), elle n’était plus ouverte par aucune quête. Les modules `v2-shell.js`, `sound.js` et `social-hub.js` gardent un repli sans rappel (clic sur l’ancien identifiant), exercé seulement par leurs tests unitaires ; `#openSky` et `#closeMap` restent dans le balisage de Mon ciel.
5. **Serveur, séparé et facultatif** : déplacer la garde de
   `lumen_competition_ranking` avant de figer ou retirer `ux_v2_public` ;
   migration additive, activation distincte, accord explicite.
   **Accord du propriétaire (1er décembre), fait** : migration
   `20261201120000_competition_account_guard_1115`. La fonction est celle de #1101,
   identique à la production (empreinte vérifiée) ; seule la garde change. Tout compte
   connecté non anonyme lit les classements, quel que soit `ux_v2_public`.
   Fixture SQL : interrupteurs éteints, un compte ordinaire est admis, une session
   anonyme ou sans compte reste refusée. `ux_v2_public` peut désormais être figé.
6. **Serveur, lot 6 (accord du propriétaire, 1er décembre)** : migration
   `20261201130000_ux_v2_switch_frozen_1115`. Les RPC `lumen_ux_v2_public` et
   `lumen_ux_v2_access` restent exposées pour les clients en cache (encore appelées la
   veille) mais ne lisent plus aucun interrupteur : `true`, et « compte connecté non
   anonyme ». Les drapeaux `ux_v2_public` et `ux_preview` et la capacité
   `ux_v2_preview` sont inertes ; rien n’est supprimé. Fixture : interrupteurs éteints,
   un invité lit `true`, un compte ordinaire est admis, une session anonyme ou sans
   compte est refusée, `anon` n’obtient pas la RPC d’accès.

Chaque lot : tests ciblés et `npm run test:affected`, CI complète, recette
mobile et desktop puis Pixel (invité, compte, démarrage à froid, hors ligne
avec app en cache, tentative en pause après mise à jour, lien du défi daté,
classements, achats). Retour arrière : republier le build précédent par le
circuit exact-SHA de [RELEASE.md](RELEASE.md), pas de sélecteur V1 en
production. Aucun lot ne modifie les clés de sauvegarde, les droits ou les
drapeaux ; un build antérieur relit donc les mêmes données.
