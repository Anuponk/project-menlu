# Cockpit Central

Le cockpit desktop est servi à `/admin/`. L'accès passe par la session Lumen
existante et la capacité serveur `analytics_cockpit`. Les rapports historiques
restent accessibles à `/admin/analytics`.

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
déclare vrai joueur (`20261204210000_cockpit_players_window_1213.sql`). Cette
migration et `scripts/fixtures/cockpit-players-window.sql` ne sont pas rejouées par
la CI, les workflows étant gelés (#1039).
L'export concerne les résultats chargés et son libellé indique la page lorsqu'une
pagination serveur s'applique.

L'explorateur permet les courbes, barres, tableaux, carte de chaleur par difficulté
et tunnel boutique. Le tunnel utilise les étapes chronologiques d'un même compte,
dans la période et à sept jours maximum de la visite. Les achats sont vérifiés
avec les sources Play et Stripe de production. Les favoris et colonnes sont
locaux au compte opérateur.

Les règles K01 à K05 sont centralisées dans `src/admin/data.js` et consultables
depuis les tuiles. La disponibilité requiert 95 % des 288 créneaux attendus sur
24 heures et une sonde o2switch de moins de 20 minutes. Les seuils sont 99,9 %
et 99 %. La synchronisation devient rouge dès un blocage de 15 minutes.
Un incident P0 ou P1 rend la tuile rouge. La capacité passe orange à 70 %
et rouge au-delà de 80 %. La comparaison d'activité nécessite dix comptes
de référence et passe orange à −10 %, rouge au-delà de −25 %.

Les relevés de capacité sont saisis depuis les limites du fournisseur,
avec périmètre projet partagé ou organisation. Ils expirent après 24 heures
pour les indicateurs. La projection des flux utilise la consommation des
sept derniers jours clos et les jours restants du cycle. Les métriques
instantanées et Auth restent sans projection.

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

Travaux rattachés à #1213, #1209 et #1214–#1217.
