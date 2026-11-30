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
> la constante `UX_V2_RELEASED` la choisit avant la première image, pour les invités
> et les comptes, même réseau lent ou hors ligne (application en cache). Le client ne
> lit plus `lumen_ux_v2_public()` et aucun sélecteur V1 n’est proposé. Une tentative
> créée avant la mise à jour (active ou en pause) s’ouvre telle quelle en V2, sans
> reprise automatique du chrono. Une restauration de compte affiche « Ton ciel
> s’éveille… » immédiatement. Le drapeau `ux_v2_public` ne pilote plus que l’accès
> authentifié aux classements (`lumen_ux_v2_access`) ; le passer à `false` ne ramène
> plus la V1. **Retour arrière :** livraison d’un build avec `UX_V2_RELEASED=false`
> (ou restauration exact-SHA), jamais l’effacement de sauvegardes. Une copie déjà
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

- `node scripts/ux-lab-tests.mjs` teste le défaut V1, la réponse serveur
  inattendue, le changement de compte, la course pendant une tentative et la
  conservation de la préférence.
- `scripts/fixtures/ux-lab-1087.sql` teste le rôle anonyme, l’absence d’identité,
  le témoin, le propriétaire, l’expiration et le kill switch. Exécuter sur une
  base jetable après les dépendances de la migration.
