# Cockpit Central

Le cockpit desktop est servi à `/admin/`. L'accès passe par la session Lumen
existante et la capacité serveur `analytics_cockpit`. Depuis #1566, c'est le seul
écran d'administration : l'ancienne fenêtre « Ouvrir Analytics » du jeu a été
retirée et `/admin/analytics` (liens des courriels d'activité et d'alerte, anciens
favoris) ouvre le Cockpit Central sur la même section.

Les vues regroupent activité, Joueurs 360°, explorateur, gameplay, santé,
capacité, business, versions, privilèges Premium et support. Le filtre propose
1, 7, 30 et 90 jours civils clos, ainsi qu'une période personnalisée de 90 jours
maximum. Le fuseau est Europe/Paris. Les rapports historiques réutilisés
annoncent leur propre fenêtre.

## Données et calculs

Les tentatives viennent de `ranking_runs`, regroupées par compte et opération
racine. Les reçus canoniques priment sur les reçus legacy. Les minutes couvrent
les résolutions dont la durée est valide, entre 1 seconde et 6 heures.
Les badges utilisent la différence des états avant et après le reçu.
Les dimensions aventure et constellation viennent de `ranking_groups`.
La difficulté vient du catalogue livré. Les jours sans couverture restent
explicitement non mesurés.

Joueurs 360° réutilise Auth, l'adhésion Lumen, les profils, les projections de
progression et le commerce existants. La pagination est serveur, par 25 comptes.
Le détail expose les fenêtres de 7 et 30 jours et les sources mesurables.
Sur cet onglet seulement, les périodes prédéfinies sont glissantes et vont jusqu'à
l'instant présent : « 24 h » couvre les dernières 24 heures, « 7 j » les 7 derniers
jours. Les dates choisies et les autres onglets gardent des jours complets,
Europe/Paris. L'option « Actifs sur la période », cochée par défaut, ne liste que
les comptes ayant commencé une tentative de campagne ou un Défi du jour dans la
fenêtre ; décochée, tous les comptes sont listés. Un compte porteur d'une capacité
interne reste masqué, sauf s'il porte aussi la capacité `real_player`, qui le
déclare vrai joueur (`20261204210000_cockpit_players_window_1213.sql`). Depuis #1600
(`20270102130000_cockpit_real_players_1600.sql`), ce marqueur vaut pour tous les
indicateurs, par `lumen_commands.internal_accounts()` ; il ne change aucun droit, et
retirer la ligne rend l'état d'avant. Un profil `lumen_qa` reste un parcours de test.
Les deux colonnes de dates se trient par instant, dates absentes en bas (#1596). Cette
migration et `scripts/fixtures/cockpit-players-window.sql` sont rejouées par le job
canonical-ledger, dans l'étape Joueurs 360° (#1209).
Joueurs 360° (#1209) ajoute à chaque ligne tentatives, tentatives sans résolution
enregistrée, badges, indices, erreurs, minutes de la période, 7 et 30 jours clos et
J−6 à J0 (J0 incomplet), Défi du jour, boutique, blocages, checkouts et version
Android observée. Les comptes internes s'ajoutent sur demande. Contrat, audit et
propositions : [ANALYTICS_1209](ANALYTICS_1209.md)
(`20261206180000_cockpit_players_360_1209.sql`).
L'export concerne les résultats chargés et son libellé indique la page lorsqu'une
pagination serveur s'applique.

L'explorateur permet les courbes, barres, tableaux, carte de chaleur par difficulté
et tunnel boutique. Depuis #1216 (`20261206190000_cockpit_explorer_1216.sql`), les
indicateurs de campagne se croisent aussi par droit Premium/Gratuit détenu au début
de la tentative, par plateforme et par version Android observées (`native_days`,
#1192). Un compte sans déclaration native reste « Non observée », jamais « Web ».
Chaque résultat affiche la couverture de l'axe, part de la sélection dont la
dimension est connue ; pour les joueurs uniques, elle porte sur les comptes
distincts. Le bouton « Matrice » liste les croisements proposés. Les filtres
appliqués (période, comparaison, droit, sélection graphique) sont affichés et
retirables. L'export CSV porte la vue, l'indicateur, l'axe et la période dans son
nom ; il reste limité aux 1 000 groupes lus. Le tunnel utilise les étapes chronologiques d'un même compte,
dans la période et à sept jours maximum de la visite. Les achats sont vérifiés
avec les sources Play et Stripe de production. Les colonnes restent locales au
compte opérateur.

### Croisements, séries, écrans, rappels et favoris (#1252)

`20261206210000_cockpit_explorer_suite_1252.sql` ajoute à `lumen_cockpit.explore`
deux paramètres, `p_filters` et `p_series`. Les appels #1216 restent valides.

- **Croisements :** jusqu'à trois filtres explicites, combinés par « et », calculés
  sur le serveur. Exemple : axe Aventure, filtre Plateforme = App Android. Une
  dimension est soit l'axe, soit la série, soit un filtre. La date et le joueur ne
  sont jamais des filtres. La matrice `lumen_cockpit.explorer_axes` borne les
  croisements, côté serveur comme dans `src/admin/data.js`. Une valeur absente se
  filtre comme « Non renseigné » ou « Non observée ». Dans l'interface, un groupe
  sélectionné devient un filtre par « Garder comme filtre ». Une série devient un
  filtre par un clic sur sa légende. Chaque filtre s'affiche et se retire.
- **Séries :** une seconde dimension, huit séries au plus, choisies sur la période
  sélectionnée. La réponse donne le total de chaque série et leur nombre. Les
  uniques sont comptés par série sur toute la période, jamais additionnés. Sur
  l'axe Date, la même réponse alimente les courbes, la carte de chaleur et le
  tableau. Sur un autre axe, des barres groupées montrent les douze premiers
  groupes. Le tableau ajoute une colonne Série, avec les valeurs du graphique.
  Un point sélectionne son jour pour toutes les séries. Le tunnel boutique garde
  sa propre source, sans croisement.
- **Écrans (#1078) :** « Ouvertures d'écran (V2) » additionne `screen_views` ;
  « Comptes ayant ouvert un écran » compte des comptes distincts. Axes : date,
  écran, écran d'origine, joueur.
- **Rappels (#1036) :** « Rappels du Défi préparés » compte une ligne par appareil
  et jour de Défi, par issue (envoyé, non envoyé, échec, issue inconnue, en cours).
  « Comptes-jours avec rappel envoyé » sépare ceux qui ont commencé le Défi le
  jour même, rattrapage exclu. Les envois sont purgés après sept jours ; un jour
  plus ancien reste non mesuré. Envoyé ne veut dire ni reçu ni ouvert.
- Les quatre indicateurs excluent les comptes internes et ne lisent que les
  journaux existants. Ils ne se croisent pas avec le droit Premium.
- **Favoris :** `lumen_cockpit.favorites`, une liste par administrateur, douze au
  plus. Ils sont lus à l'ouverture de la liste ou au premier enregistrement,
  jamais à l'ouverture du cockpit. `lumen_admin_cockpit_favorites` (`list`,
  `save`, `remove`, `import`) exige `analytics_cockpit` et l'identité de
  l'appelant. Le serveur valide et normalise la configuration : période,
  comparaison, indicateur, axe, graphique, droit, série et filtres. Il refuse
  toute autre clé : sélection graphique, recherche ou compte. Une valeur au
  format d'identifiant de compte est aussi refusée. Les favoris du navigateur
  sont importés une fois, puis retirés du stockage local. Ils sont effacés avec
  le compte de l'opérateur (`lumen_privacy.policy`, cascade Auth).
- **Coût :** une lecture par changement d'analyse, avec le cache mémoire existant.
  Aucune lecture périodique. En local, 20 000 tentatives sur 90 jours avec
  comparaison prennent environ 0,4 s. Deux séries sur 90 jours font environ
  15 Ko. Les champs inutiles, comme `series` ou `label`, ne sont pas renvoyés.

Les règles K01 à K05 sont centralisées dans `src/admin/data.js` et consultables
depuis les tuiles. La disponibilité requiert 95 % des 288 créneaux attendus sur
24 heures et une sonde o2switch de moins de 20 minutes. Les seuils sont 99,9 %
et 99 %.

### Disponibilité 24 h (#1215)

`lumen_cockpit.availability_at` lit `probe_history` sur les 288 créneaux de cinq
minutes qui précèdent le créneau en cours (UTC, le créneau en cours est exclu).
Le ratio est le nombre de créneaux o2switch OK sur les créneaux o2switch
enregistrés. Un créneau garde une ligne par source, la sonde la plus récente.
Une sonde rejouée, plus ancienne que la dernière, de source inconnue ou de plus
de 20 minutes à la capture n'est pas retenue. À cette granularité, le vert exige
zéro échec sur 288 et l'orange au plus deux. L'appoint GitHub est compté à part,
avec ses échecs tombés dans un créneau sans sonde o2switch, et n'entre jamais
dans le ratio. Une panne de l'hébergeur qui fait taire le cron o2switch donne
donc du gris, pas du vert. La dernière sonde (`last`) et les incidents restent
lus dans `lumen_ops.critical_incidents`, indépendamment du ratio.
La migration `20261206160000_cockpit_availability_1215.sql` remplace seulement
l'entrée publique `lumen_admin_cockpit_overview`, qui superpose ce bloc à la clé
`availability` de la synthèse. La lecture est une plage de l'index primaire,
au plus 576 lignes, environ 6 ms sur sept jours pleins en local, réponse
d'environ 500 octets. Aucune nouvelle collecte ni nouvel appel. La synchronisation devient rouge dès un blocage de 15 minutes.
Un incident P0 ou P1 rend la tuile rouge. La capacité passe orange à 70 %
et rouge au-delà de 80 %. La comparaison d'activité nécessite dix comptes
de référence et passe orange à −10 %, rouge au-delà de −25 %.

Les relevés de capacité sont saisis depuis les limites du fournisseur,
avec périmètre projet partagé ou organisation. Ils expirent après 24 heures
pour les indicateurs. La projection des flux utilise la consommation des
sept derniers jours clos et les jours restants du cycle. Les métriques
instantanées et Auth restent sans projection.

## Capacité & coûts et Versions & exploitation (#1217)

Les deux vues sont rendues par `src/admin/operations.js`. Elles reposent sur
des relevés horodatés, chacun avec son origine (automatique ou manuelle), sa
source, son périmètre et son cycle. Aucune API fournisseur, aucun appel de
logs et aucun appel GitHub ne part du navigateur.

- **Capacité :** une ligne par quota Supabase, une pour les minutes GitHub
  Actions facturées, au périmètre du compte GitHub, et une pour la durée des
  jobs du dépôt, sans plafond. Chaque ligne distingue le réel et la
  projection de fin de cycle, avec les dates du cycle. Le périmètre affiché est
  le projet partagé Lumen–SoldeZen, l'organisation Supabase ou le compte GitHub.
  Une source peut être déclarée indisponible ; elle reste grise, sans valeur.
  Les seuils restent ceux de K04. La complétude de K04 porte sur les sept quotas
  Supabase ; les minutes GitHub entrent dans le facteur limitant lorsqu'un relevé
  frais existe. La tendance compare au relevé précédent, sur les douze derniers
  relevés conservés par quota.
- **Coûts :** un coût de cycle exige sa devise, EUR ou USD, et les dates du cycle.
  Les totaux sont faits par devise et par cycle, sans conversion.
- **Versions :** la vue sépare quatre preuves. Le SHA Web public est lu dans
  `build-info.json`, sur la même origine, à l'ouverture de la vue. Le build
  GitHub de `main` est relevé automatiquement (voir « Build GitHub de `main` »
  plus bas) : SHA complet, run et conclusion ; la saisie à la main reste le
  repli. Les
  versions Android déclarées par l'application viennent de #1192, sur sept
  jours et pour les comptes externes ; elles ne prouvent pas une distribution
  Play. Chaque piste Google Play est relevée depuis la Play Console : version,
  versionCode et état. La vérification compare les deux SHA complets. Elle est
  verte s'ils sont égaux et le build réussi. Elle est orange en cas d'écart,
  rouge si le Web sert un build en échec. Elle est grise si une source manque.
  La publication o2switch garde sa propre vérification du SHA servi.

### Sources des relevés (arbitrage du 11/12/2026)

Une source n'est automatisée que si elle est officielle, gratuite, sans secret
à confier et de périmètre vérifié. État au 11/12/2026, organisation Supabase en
plan Free (trois projets, dont le projet partagé Lumen–SoldeZen) :

| Quota | Source | Origine | Périmètre |
| --- | --- | --- | --- |
| Base Postgres | somme de `pg_database_size`, la mesure que Supabase documente pour le plafond Free de 500 MB | automatique | projet partagé |
| Storage | somme des tailles de `storage.objects`, la requête que Supabase documente pour ce quota | automatique | part du projet partagé, face au plafond de 1 GB de l'organisation |
| Egress, Log Query, Log Ingestion, Edge Functions, Auth / MAU | console Supabase, page d'usage de l'organisation | manuelle | organisation |
| GitHub Actions, minutes facturées | page de facturation du compte GitHub | manuelle | compte |
| GitHub Actions, durée des jobs | API REST GitHub, lue chaque jour par le workflow `cockpit-readings.yml` | automatique | dépôt |

- **Base Postgres.** `lumen_cockpit.collect_database_capacity()` relit la taille
  toutes les six heures par pg_cron (`lumen-cockpit-capacity-database`) et à la
  demande par le bouton « Relire les sources automatiques ». Une lecture en
  échec est enregistrée comme source indisponible. Une saisie manuelle reste
  possible ; la lecture automatique suivante la remplace.
- **Storage.** `lumen_cockpit.collect_storage_capacity()` additionne les tailles
  des objets du projet, même tâche et même bouton que la base
  (`collect_automatic_capacity`). Le plafond Free de 1 GB est compté pour
  l'organisation : le relevé est la part de ce projet et le dit dans sa
  remarque. Un relevé manuel frais de toute l'organisation, plus complet, n'est
  pas remplacé ; au-delà de 24 heures, la lecture automatique reprend.
- **Autres quotas Supabase** (Egress, Log Query, Log Ingestion, Edge Functions,
  Auth / MAU). Ils sont comptés pour toute l'organisation et aucune API
  officielle ne les expose : la Management API ne publie que des comptes de
  requêtes par service (`usage.api-counts`), pas la consommation des quotas, et
  la base du projet n'en voit rien de fiable (les MAU dépendent des
  rafraîchissements de jeton et du cycle de facturation, absents de la base).
  Ils restent manuels, relevés sur la page d'usage de l'organisation.
- **GitHub Actions.** Le dépôt est public : ses runners standard ne sont pas
  facturés et ne consomment pas le quota du compte. Les minutes facturées se
  lisent au périmètre du compte ; l'API de facturation du compte
  (`/users/{compte}/settings/billing/usage`) refuse le jeton du dépôt et
  demanderait un jeton personnel du propriétaire. La durée des jobs du dépôt est une information
  distincte, sans plafond ni seuil. Le script lit les runs d'une fenêtre de
  jours UTC, leurs jobs et leur `timing`. Relevé réel du 10/12/2026 : 145 runs,
  316 jobs, 788,78 minutes de jobs, 0 minute facturée.
- **Collecte sans opérateur pour GitHub.** Le workflow `cockpit-readings.yml`
  tourne chaque jour à 0 h 40 UTC, sur `main`. `scripts/cockpit-readings-send.mjs`
  lit la journée UTC close de la veille avec le jeton du run, puis l'envoie à la
  fonction `lumen-cockpit-readings`. Aucun secret n'est confié à GitHub ni à
  Supabase : le run prouve son identité par le jeton OIDC que GitHub signe pour
  lui. La fonction vérifie la signature avec les clés publiques de GitHub, puis
  n'accepte que ce dépôt et son propriétaire (identifiants numériques), la
  branche `main`, ce fichier de workflow, un runner hébergé par GitHub et les
  événements `schedule` ou `workflow_dispatch`. Elle n'accepte qu'un relevé :
  la durée des jobs d'une journée close, vieille d'une semaine au plus
  (`lumen_cockpit_store_actions_jobs_v1`, réservée au service). Une lecture
  incomplète n'envoie rien. Les minutes facturées du compte ne passent pas par
  ce canal tant qu'aucun jeton personnel n'est fourni.
- **Ligne jamais relevée.** La colonne « Origine et source » indique d'où le
  relevé est attendu : automatique, ou manuel avec la console à consulter.
- **Build GitHub de `main` (19/12/2026).** Le même workflow relève la preuve de
  build sans opérateur ni secret : une fois par jour, et à la fin de chaque
  publication (`workflow_run` de « Deploy Lumen to o2switch »).
  `node scripts/cockpit-readings-send.mjs --main-build` lit la tête de `main`,
  puis les runs que GitHub a lancés pour le push de ce commit (SQL canonique,
  matrice de réconciliation, cohérence documentaire). Tous terminés et réussis :
  build réussi. Un seul terminé autrement : build en échec. Un run encore en
  cours après quatre minutes d'attente : rien n'est envoyé, la preuve précédente
  reste. Le run retenu est celui du SQL canonique, qui conditionne la
  publication. La fonction `lumen-cockpit-readings` exige la même identité
  prouvée ; le run lancé par une publication ne peut apporter que cette preuve,
  jamais la durée des jobs. `lumen_cockpit_store_main_build_v1` (réservée au
  service) écrit la preuve avec une remarque qui commence par « Automatique · » ;
  la saisie de l'opérateur refuse ce début, donc une preuve tapée ne peut pas
  se présenter comme automatique. Un relevé automatique ne remplace jamais un
  relevé automatique plus récent (identifiant de run plus grand) : deux
  publications rapprochées ne font pas reculer la preuve. La vérification
  compare ensuite ce SHA à celui que le Web sert : « Écart » signale que le Web
  ne sert pas encore, ou plus, la tête validée de `main`.
- **Pistes Google Play : toujours manuelles.** Le dépôt publie sur la piste de
  test fermé avec une identité de publication fédérée, liée à l'environnement
  protégé « Android closed testing ». La réutiliser dans un relevé quotidien
  élargirait l'usage d'une identité qui peut publier : non fait. Un relevé
  automatique demande une identité Play en lecture seule, à créer par le
  propriétaire.

Une donnée absente, indisponible ou de plus de 24 heures reste grise ; elle ne
vaut jamais zéro. La tendance ne compare que deux relevés de même unité, de
même périmètre et de même cycle. La Play Console exige un compte de service :
les pistes Play restent des relevés manuels.

## Support et ancienne fenêtre du jeu (#1566)

La vue Support reprend les actions de support de l'ancienne fenêtre, avec les mêmes
panneaux et les mêmes RPC : boîte des signalements (détail, réponse, statut,
dossier lié), recherche d'un dossier par référence, et pour un joueur ouvert depuis
Joueurs 360° (« Sessions et dossier de support ») ou depuis un signalement : ses
sessions, son dossier privé, ses aventures débloquées et l'invitation Play. En tête
de la fiche, l'état de santé du joueur (#962, #1392 : stockage presque plein et ce qui
le remplit, mesure ancienne datée, sauvegardes en attente), lu par un seul appel
`lumen_admin_player_health` pour ce joueur ; une lecture refusée l'indique. Santé
technique affiche les investigations de synchronisation (`lumen_admin_sync_health`).
Chaque panneau vérifie l'opérateur et la vue courante avant et après chaque appel.
Les profils de test, les scénarios QA et les aperçus de célébration restent dans le
menu Administration du jeu, visibles avec la seule capacité `analytics_cockpit`.

Rapports de l'ancienne fenêtre non repris (le propriétaire ne les utilisait plus) :
indicateurs historiques et activité quotidienne, rétention, jalons, catalogue des
aventures, observations par quête, liste des comptes, Activité & Premium (quotas,
simulation, tableau par joueur et par jour). Leurs RPC restent en place, sans
migration ni changement de droits ; elles ne sont plus appelées par le client :
`lumen_admin_cockpit`, `lumen_admin_accounts`, `lumen_admin_recent_players`,
`lumen_admin_quest_metrics`, `lumen_admin_health_snapshot`,
`lumen_admin_critical_incidents`,
`lumen_admin_activity`, `lumen_admin_quota_simulation`, `lumen_admin_quota_players`.
Leur révocation éventuelle relève d'un ticket séparé, comme #1437.

## Accès et exploitation

La migration additive `20261204200000_cockpit_central_1213.sql` crée les
fonctions privées et leurs entrées publiques invoker. Chaque appel vérifie
l'identité et la capacité. Les écritures Premium exigent également
`premium_grants_write`, un motif et un UUID d'opération. Elles sérialisent
les mises à jour et journalisent les répétitions. Le retrait d'un octroi
préserve un droit issu d'achat. L'opérateur ne peut modifier son propre droit.
L'attribution de la capacité d'écriture à un opérateur identifié est une étape
de mise en service.

Les sondes existantes enregistrent un créneau par source toutes les cinq minutes,
avec rétention de sept jours. Le worker emploie la nouvelle RPC et conserve
l'ancienne uniquement si le serveur répond 404. La cadence existante reste
l'unique collecte. Les rapports chargent à la demande et réutilisent un cache
mémoire borné, vidé au changement de compte. Les tables opérationnelles sans
identité et l'acteur du journal sont déclarés dans la politique de confidentialité.

## Vérification et livraison

Les tests Node couvrent dates, changement d'heure, couverture, seuils et CSV.
La fixture SQL isolée couvre droits, agrégats, tunnel chronologique, projections,
idempotence et maintien du droit acheté. Le test Chromium couvre refus d'accès,
lecture à la demande, filtre 1 jour, favoris, retrait Premium et changement de
compte, à 1440, 1920 et 2560 pixels. Ils rejoignent les jobs existants.

La migration doit précéder la publication de la révision Web. La livraison
o2switch vérifie le HTML dédié à `/admin/` et le SHA public. Les rapports
doivent être vérifiés avec le compte opérateur après publication.

La migration `20261206150000_cockpit_capacity_versions_1217.sql` doit précéder
la révision Web qui écrit les nouveaux relevés.

La migration `20261206210000_cockpit_explorer_suite_1252.sql` doit précéder la
révision Web qui envoie les croisements et lit les favoris serveur. La fixture
`scripts/fixtures/cockpit-explorer-1252.sql` est rejouée par le job
canonical-ledger, après celle de #1216.

Travaux rattachés à #1213, #1209, #1214–#1217 et #1252.

### #1574 — Appareils observés (activation SQL à valider)
Les anciennes catégories techniques « desktop » et les origines #1507 ne prouvent pas
l'appareil actuel. Aucun historique n'est reconstruit. Le nouveau RPC facultatif réutilise
l'observation de sauvegarde existante, son compte et son identifiant de client : pas de
requête périodique nouvelle, aucune empreinte, UA ou dimension transmise. Catégories :
ordinateur (preuve prudente), mobile/tablette (Android/iOS ou iPad en mode bureau),
inconnu (notamment écran tactile ambigu). En cas d'opposition ou GPC, aucune catégorie
n'est envoyée et la valeur « off » efface les preuves sur ce client lors de la prochaine
observation. Les autres appareils ne sont pas modifiés. Les clients anciens restent
compatibles, et le nouveau client revient à l'ancien RPC en l'absence de migration.
Les deux dernières dates par catégorie et la dernière observation sont distinctes de
la dernière tentative de jeu. Le filtre Ordinateur est limité aux 30 derniers jours,
avant pagination ; une observation ancienne encore conservée est affichée comme telle.
Si seule la plateforme de première arrivée #1507 est disponible, elle est affichée séparément (desktop historique non probant), jamais comme appareil actuel.
La rétention et l'effacement de outbox_health restent inchangés ; aucune décision
ni action sur un compte ne doit être déduite d'une catégorie absente. La lecture
reste réservée à analytics_cockpit. Activation de la migration et vérification de
l'information de confidentialité à faire avec le propriétaire avant collecte réelle.
