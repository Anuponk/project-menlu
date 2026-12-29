# Dossier de publication Google Play — Lumen

Préparation du 4 novembre 2026. Aucun upload, aucune fiche publiée ni conformité
juridique acquise. Le packaging peut être testé avant la finalisation du dossier ;
la diffusion Play exige ses propres validations. Ce document complète les
dossiers existants [préparation Play](../docs/PLAY_STORE_READINESS.md),
[fiche](../docs/PLAY_STORE_LISTING_DRAFT.md),
[Data Safety](../docs/PLAY_DATA_SAFETY_WORKSHEET.md) et
[clôture opérationnelle RGPD](../docs/RGPD_RELEASE_CHECKLIST.md).
Si un chemin juridique évolue, rechercher la checklist de #316 avant de
renseigner Console ; ne pas réinterpréter son état depuis une CI Android.

## Compte et configuration — propriétaire

- [ ] Créer/vérifier le compte développeur, identité professionnelle, coordonnées
  publiques et éventuelles obligations de vérification d'appareil/compte selon
  les demandes Console. Valider les accords et la situation du compte.
- [ ] Créer **Lumen**, langue française, type jeu, gratuit ; distribution initiale
  **France**, conformément au choix déjà documenté. Ne pas ouvrir d'autre pays.
- [ ] Vérifier l'ID publié **com.nopuna.lumen** dans
  [`release.properties`](release.properties). La version Android est
  indépendante de la version PWA. Le `versionCode` d'un nouvel AAB ne se
  choisit pas à la main : le workflow
  [Android closed testing](SIGNING.md#générer-et-envoyer-un-aab-en-test-fermé-depuis-github)
  relève le plus grand code déjà importé dans Play, toutes pistes comprises,
  prend le suivant et refuse l'envoi si ce code a été pris entre-temps. Le
  `versionCode` de `release.properties` n'en est que le plancher. Google Play
  a refusé de réutiliser le code `1` pour le wrapper #837 ; #838 l'a corrigé
  avec le code `2` et la version `1.0.1`.
- [ ] Pour un AAB compilé hors de ce workflow, relever d'abord ce maximum dans
  l'Explorateur d'app bundles de Play Console, même pour un bundle jamais
  publié, ou le demander au propriétaire, puis passer un code supérieur avec
  `-PlumenVersionCode`.
- [ ] Activer Play App Signing, protéger/sauvegarder la clé d'upload et relever
  le certificat de signature **de l'app** ; voir [SIGNING](SIGNING.md).
- [ ] Faire publier et vérifier DAL pour ce package/certificat, puis valider
  App Links et affichage TWA avec une installation issue de Play.
- [ ] Compiler un AAB release signé avec la vraie clé d'upload, contrôler
  signature/empreinte, package, version, SDK et bundletool ; conserver son SHA-256.
  Relire le package, le `versionCode` et le `versionName` du manifeste compilé de
  l'AAB destiné à l'import et les comparer aux valeurs prévues ; le workflow
  le fait avant de signer.
- [ ] Examiner App Bundle Explorer, rapport pré-lancement et appareils exclus.
  API cible **36**, minimum **24** dans ce projet. Pas de bibliothèque native
  `.so` dans le contrat CI ; refaire le contrôle 16 Ko si une dépendance native
  est introduite. Aucun motif d'exemption supposé pour un futur SDK.

## Contenu, droits et données — validation indispensable

- [ ] Catégorie proposée : **Jeux de réflexion / Puzzle** ; sélectionner la
  catégorie réellement disponible dans Console et répondre au questionnaire
  IARC. Ne pas attribuer soi-même une classification PEGI.
- [ ] Répondre sur publicité (première version sans publicité), accès à l'app,
  contenu, monétisation et permissions. Si la revue exige un accès connecté,
  fournir au canal privé Console un compte de test et des instructions valides.
- [ ] Public familial/accessibilité : intention éditoriale, pas une certification.
  Choisir les tranches d'âge exactes et vérifier les règles Families. Ne pas
  activer/annoncer de comptes enfants : la décision parentale reste à valider.
- [ ] Permission plateforme : **INTERNET**. AndroidX ajoute la permission interne
  `${applicationId}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` protégée par
  signature. Depuis #729, la bibliothèque de paiement ajoute **com.android.vending.BILLING** et **ACCESS_NETWORK_STATE**. Le contrat CI vérifie cet ensemble exact et refuse tout autre ajout. Le navigateur conserve
  les permissions Web Push ; aucune permission native POST_NOTIFICATIONS ni
  service FCM ajouté. Ne pas affirmer leur fonctionnement avant la recette.
- [ ] Inventorier les flux de la **version web servie au moment de la revue**
  et du wrapper, pas seulement le ZIP AAB. Reprendre la feuille Data Safety :
  identité/email/UID/pseudo, progression/interactions, défis/push, feedback,
  diagnostics et fournisseurs, selon fonctions réellement actives.
- [ ] Qualifier collecte/partage/finalités, données facultatives, conservation,
  transferts et sécurité. Ne pas cocher « aucune collecte » ni promettre de
  chiffrement de bout en bout. Le transport HTTPS n'établit pas toute la conformité.
- [ ] Finaliser/valider la politique et vérifier l'accès public sans login à
  `https://lumen.nopuna.fr/confidentialite.html` ; associer la même URL dans
  Console. La présence d'une page ne vaut pas validation juridique.
- [ ] Vérifier le lien interne et la page externe
  `https://lumen.nopuna.fr/supprimer-compte.html`, puis le traitement complet
  d'une demande sur compte de test suivant #316 (fournisseurs et copies compris).
  Ne pas présenter une demande mail comme preuve d'effacement effectif.
- [ ] Valider support/publication avec l'éditeur : adresse documentée
  `valente.cedric@gmail.com`, site `https://lumen.nopuna.fr/`, identité Nopuna.
  Vérifier mentions légales et coordonnées applicables avant saisie publique.

## Textes proposés (à relire sur le paquet final)

Nom : **Lumen** (limite Console : 30 caractères).

Description courte (70 caractères ; maximum 80) :

> Des grilles de logique pour éclairer les constellations, à ton rythme.

Description longue (maximum Console 4 000 caractères) :

> Retrouve les étoiles et rallume les constellations dans Lumen, un jeu de
> logique au cœur d'un ciel nocturne.
>
> Observe la grille et place les Gardiens : un par ligne, par colonne et par
> territoire. Deux Gardiens ne doivent jamais se toucher, même en diagonale.
> Croise les indices et avance par déduction pour révéler la solution.
>
> Les premières quêtes accompagnent la découverte des règles. Explore les
> constellations, progresse à ton rythme et rejoue les quêtes pour améliorer
> tes performances. Des aides permettent de mieux comprendre une grille
> lorsque tu en as besoin.
>
> Avec son univers de lumière et ses règles accessibles, Lumen invite à
> prendre le temps de réfléchir, seul ou en famille.
>
> LUMEN Gratuit — Jouez chaque jour. Les 100 premières quêtes, le Défi du jour,
> les duels entre amis et les badges sont gratuits, sans publicité.
>
> LUMEN Premium — Jouez sans limites. Un achat unique, sans abonnement : tout
> le ciel principal, aucune limite quotidienne de quêtes, des statistiques
> avancées, les anciens défis à rejouer et la création de cercles privés.

Mise à jour #1030 (27/11/2026) : la fiche décrit l'offre Gratuit / Premium. La
TWA affiche le prix localisé Google Play du produit `lumen_premium` ; les ventes
d'aventures à l'unité et de « Tout le vrai ciel » sont arrêtées (produits
conservés dans la Console pour les restaurations et remboursements). Description
courte inchangée.
Les droits acquis des joueurs restent protégés.
Avant soumission, accorder la fiche aux fonctions réellement actives et au prix
localisé fourni par le canal de paiement. Play Billing, droits serveur et
restauration sandbox restent à valider dans leur chantier séparé ; ne pas
implémenter de paiement dans le wrapper. Aucun hors ligne garanti, compte enfant,
promesse de confidentialité ou réception push native annoncé.

## Visuels à produire à partir d'une vraie installation

| Élément | Format/résolution | Contenu attendu / état |
|---|---|---|
| Icône fiche Play | PNG 32 bits, 512 × 512, maximum 1 Mo | Fourni (#755) : `android/store/play-icon-512.png`, rendu depuis `icon-maskable.svg` par `android/tools/render-icons.mjs` |
| Feature graphic | PNG/JPEG, 1024 × 500 | Ciel nocturne et lumière progressive ; composition finale à fournir |
| Téléphone | Au moins 2 captures réelles, JPEG/PNG 24 bits, 320–3840 px par côté, grand côté ≤ 2× petit côté | Prévoir 4–6 captures 1080 × 1920 : accueil/ciel, apprentissage, déduction, constellation révélée, progression, défi si validé |
| Tablettes si distribuées | Captures des formats 7 et 10 pouces demandés par Console ; préparer des rendus réels | Lisibilité grands écrans et orientation ; ne pas agrandir une capture téléphone artificiellement |
| Vidéo | Facultative, URL YouTube conforme | Aucun besoin de vidéo pour cette première préparation |

Conserver les couleurs et symboles existants. Masquer les données personnelles
dans les comptes de test et éviter les captures qui annoncent un état non livré.
Ne pas utiliser une maquette PWA comme preuve Android. Le dossier fournit les
icônes launcher et splash, pas de fausses captures Store.

## Tests internes, fermés et étapes d'envoi

- [ ] Créer une liste de testeurs internes (jusqu'à 100), préparer notes de
  version et lien d'inscription ; un test interne n'est pas une publication
  publique. L'upload et le lancement de piste restent à effectuer par le propriétaire.
- [ ] Installer depuis la piste interne et compléter [TESTING](TESTING.md),
  avec vrai certificat Play, liens, OAuth, reprise, mode avion et notifications.
- [ ] Pour les comptes personnels concernés créés après le 13 novembre 2023 :
  prévoir au moins **12 testeurs inscrits continûment pendant 14 jours** à un
  **test fermé**, puis demander l'accès production ; le test interne ne compte
  pas comme remplacement. Confirmer la règle applicable à ce compte dans Console.
- [ ] Corriger les défauts confirmés dans leurs chantiers respectifs ; rapprocher
  les déclarations du wrapper ET de la version web effectivement servie.
- [ ] Conserver le rapport de recette et les validations juridiques/Families.
  Aucun passage en production sans autorisation explicite distincte.

## Sources officielles à recontrôler au moment de l'upload

Consultées le 4 novembre 2026 :
[API cible](https://developer.android.com/google/play/requirements/target-sdk),
[exigences API Play](https://support.google.com/googleplay/android-developer/answer/11926878),
[16 Ko](https://developer.android.com/guide/practices/page-sizes),
[tests des comptes personnels](https://support.google.com/googleplay/android-developer/answer/14151465),
[visuels](https://support.google.com/googleplay/android-developer/answer/9866151),
[Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469),
[suppression de compte](https://support.google.com/googleplay/android-developer/answer/13327111),
[Families](https://support.google.com/googleplay/android-developer/answer/9893335).

La documentation API consultée indique API 36 pour les nouvelles soumissions ;
les échéances et rubriques Console évoluent. Ce dossier ne prétend pas avoir
inspecté le compte développeur ni validé ses déclarations administratives.

## Achats intégrés Google Play (#729) — propriétaire

L'app reste « gratuite » avec achats intégrés. La bibliothèque `billing` ajoute l'autorisation `com.android.vending.BILLING` au manifeste fusionné.
- [ ] Créer le **profil marchand** (Payments) dans la Play Console.
- [ ] Créer 9 **produits intégrés** (achat unique, non consommables), avec exactement ces identifiants Google Play (les IDs internes du catalogue restent avec des tirets) : `real_adventure_02` … `real_adventure_09` et `real_sky_all`. Les prix et les options d’achat sont gérés dans Play Console par pays et devise. L’application affiche les montants retournés par Play.
- [ ] Créer un **compte de service** Google Cloud avec l'API Google Play Android Developer, puis l'inviter dans la Play Console avec le droit « Afficher les données financières et gérer les commandes ». Stocker sa clé JSON uniquement comme secret Supabase `LUMEN_PLAY_SERVICE_ACCOUNT`, avec `LUMEN_PLAY_PACKAGE=com.nopuna.lumen` et un `LUMEN_PLAY_CRON_SECRET` aléatoire. Ne jamais la committer.
- [ ] Appliquer les migrations `20261115220000_play_purchase_gateway_729.sql` et `20261118212000_play_regional_receipts_729.sql` avec leurs prérequis, puis déployer `lumen-play-purchase`. Vérifier l’accès du compte de service à `orders.get` avant la recette. Le serveur enregistre le total exact de la ligne Google et sa devise pour chaque nouveau paiement réel.
- [ ] Après intégration du lot #833, activer et surveiller les deux appels serveur `acknowledge` et `voided` décrits ci-dessous.
- [ ] Ajouter des **testeurs de licence**, publier un AAB sur la piste de test interne, puis faire un vrai achat de test : déblocage, restauration après réinstallation, et retrait après remboursement de test.
- [ ] Data safety : déclarer l'historique d'achats (achats intégrés) ; voir #732 pour la confidentialité.

### Récupération et déploiement Google Play (#823)

L'audit initial du 19 novembre a observé l'absence de la fonction Edge. Lors du
contrôle #833, SoldeZen déclarait `lumen-play-purchase` **ACTIVE**, version 1,
avec le même fichier que `main` à `1271184`. La RPC
`lumen_record_play_purchase` était présente. Aucun job Play n'a été identifié
dans `cron.job`. Le rapprochement de la commande signalée reste à effectuer
en privé. Google a indiqué une annulation du test faute d'acknowledgement.
Le contrôle HTTP public du même jour a retrouvé la version web
`1.11.1+668` au SHA `1271184`, avec l'ouverture d'un nouveau paiement Play
désactivée. Cette vérification ne détermine pas le SHA servi lors de l'achat.

Android Browser Helper `billing:1.2.0` transmet le SKU, sans l’identifiant de
compte obfusqué. Le [support amont](https://github.com/GoogleChrome/android-browser-helper/pull/622)
est en revue. Le [module Billing adapté](billing/README.md) passe à Google le
SHA-256 de `lumen-play:` suivi de l’UUID Auth. Le Web exige que le module
réponde à la sonde de compatibilité. Les anciens APK gardent les prix et la
vérification des achats existants. Le commutateur Web garde les nouveaux
achats fermés tant que le déploiement complet reste à vérifier.

Pour préparer le candidat Play, construire un AAB signé avec la clé d'upload
et le prochain code de version libre dans Play Console. Suivre [SIGNING](SIGNING.md).
La CI construit un AAB sans signature d'upload. Sur une installation de piste
interne, vérifier la sonde, le retour de la liaison par Google, le refus d’un
autre compte et les notifications de test Pub/Sub. Vérifier aussi le premier
traitement par l’ordonnanceur. La remise en service du commutateur Web s'applique
aux seuls wrappers compatibles.

**Avant toute activation, avec accord du propriétaire :**

1. En privé, rapprocher le compte authentifié du joueur, l’heure, la commande
   Google Play et son SKU dans Play Console. Confirmer que la commande est
   traitée et toujours valide. Si elle a été annulée ou remboursée, vérifier
   son état avec le joueur et suivre la procédure Google existante. Si Play ne
   renvoie plus l’achat, instruire le dossier via le fournisseur avant toute
   décision. Garder les identifiants hors de GitHub et des journaux.
2. Vérifier le package `com.nopuna.lumen` et les neuf SKU ci-dessus dans Play
   Console. Activer l’API Android Publisher et donner au compte de service accès
   à l’application et aux données financières/commandes. Valider en lecture
   `purchases.products.get` et `orders.get` par un canal privé. Le même compte
   doit pouvoir appeler `purchases.products.acknowledge` et
   `purchases.voidedpurchases.list`. L'acknowledgement suit l'écriture atomique
   du reçu, du droit et de la tâche de reprise.
3. Sur un clone de la révision approuvée, vérifier l’environnement cible,
   les RPC génériques, l’archive comptable et les règles de restauration.
   Le journal Supabase consulté pendant l’incident ne listait pas les versions
   historiques contrôlées malgré la présence de leurs objets. Appliquer
   uniquement le fichier vérifié ci-dessous selon le journal d’exploitation.
   La migration régionale #729 existe déjà dans le dépôt et est rejouable.

```bash
# Depuis la révision revue. Le service psql lumen-prod désigne SoldeZen.
psql "service=lumen-prod" -X -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261118212000_play_regional_receipts_729.sql
psql "service=lumen-prod" -X -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261119092413_play_acknowledgement_833.sql \
  -f supabase/migrations/20261119092419_distinct_adventures_728.sql

# Fichier privé hors dépôt, protégé par les permissions du système.
supabase secrets set --project-ref tjdjlavmusmncuszhsuw --env-file "$LUMEN_PLAY_ENV_FILE"
supabase functions deploy lumen-play-purchase --project-ref tjdjlavmusmncuszhsuw --no-verify-jwt
```

Configurer deux requêtes POST vers `/functions/v1/lumen-play-purchase` depuis
un ordonnanceur serveur, avec `Content-Type: application/json` et le secret
`x-lumen-cron` stocké dans Vault ou dans le gestionnaire de secrets de
l'ordonnanceur. Envoyer `{"mode":"acknowledge"}` toutes les 30 secondes et
`{"mode":"voided"}` au moins quotidiennement. Vérifier leurs réponses HTTP et
surveiller les tentatives qui vieillissent via `created_at`, `retry_at`,
`attempts` et `acknowledged_at` dans la table privée
`lumen_commands.play_acknowledgements`. Les contrôles d'exploitation doivent
sélectionner ces champs explicitement. Les jetons sont effacés après
confirmation, remboursement, effacement du compte ou au bout de quatre jours
par l'ordonnanceur. En cas de retour à la version Edge précédente, garder la
migration et organiser le traitement des tâches restantes avant de réactiver
le parcours. Le polling couvre les remboursements connus du registre et
sert de filet de sécurité pour RTDN.

### Recette du wrapper 1.0.1 (2) et réactivation (#833, PR #837)

Le 19 novembre 2026, le propriétaire a autorisé l'ouverture Web après la
recette USB positive de 1.0.1 (2), avant la fin de la recette serveur en
conditions réelles. Le premier passage du cron de remboursements et la
recette d'un achat de licence sans débit, avec liaison, acknowledgement et
RTDN, restent à documenter. Aucun AAB ni paiement réel dans ce déploiement.
Pour suspendre les nouveaux achats, republier le Web avec
`PLAY_CHECKOUT_AVAILABLE=false`. La restauration reste disponible.


Le code 2 inclut le module natif #837. Le site reconnaît la TWA via le
referrer Android, son marqueur de session ou le marqueur natif, puis accepte
aussi un service Digital Goods résolu comme preuve de contexte Play. La carte
ne bascule jamais sur Stripe dans ce contexte. Sur Chrome Android hors TWA,
la présence de `getDigitalGoodsService` sans service résolu laisse Stripe suivre
sa propre éligibilité.

1. Depuis la piste interne, ouvrir Lumen 1.0.1 (2) sur un vrai appareil, relever
   la version Android, le navigateur hôte et le SHA web. Sans payer, ouvrir une
   aventure et vérifier la restauration, puis lire `checkout_readiness` dans
   la console Chrome distante (filtre `[Lumen Play billing]`). Pendant la
   suspension, attendre `salesEnabled: false`, un service résolu et une
   réponse exacte à `lumen_internal_bound_checkout_v1`. Vérifier les prix de
   chaque référence utilisée ainsi que `paymentSupported: true`. Avec zéro
   prix valide, le contrôle Payment Request pour un produit ne s'exécute pas.
2. Avant d'ouvrir les ventes publiques, vérifier l'Edge déployée, les RPC et la
   configuration Google décrites dans ce runbook. Contrôler les réponses
   HTTP des deux modes cron et la livraison authentifiée RTDN (test Pub/Sub).
   Une exécution réussie par pg_cron peut seulement confirmer l'envoi du POST.
3. En environnement de recette Play isolé, avec l'activation réservée à cet
   environnement, utiliser le wrapper installé et les moyens de test de
   licence Google. Avant tout paiement, le consentement est visible et
   décoché. Sans consentement, aucune feuille ne s'ouvre. Avec consentement,
   vérifier le produit et le prix dans la feuille, puis annuler. Pour valider
   la chaîne serveur par la suite, utiliser uniquement le moyen de test Google
   sans débit. Contrôler la vérification du token auprès de Google, la liaison
   au compte signé, le refus sur un autre compte, l'accusé de réception et le
   droit relu par le client. Rejouer la notification et la restauration sur un
   second appareil, puis vérifier le remboursement de test et le retrait du
   droit sans perte de progression. Attendre un seul reçu et aucune attribution
   en double.
   **Activation réservée au testeur (#833).** Les ventes publiques ont été
   ouvertes le 19/11/2026 (#843). Si `PLAY_CHECKOUT_AVAILABLE` est refermé
   (incident, nouvelle version), la recette reste possible sans rouvrir les
   ventes : accorder la capacité `play_test_checkout` au seul compte Lumen de
   recette, de préférence avec une expiration :

   ```sql
   insert into lumen.internal_capabilities(user_id,capability,source,expires_at)
   values ('<uuid-du-compte-de-recette>','play_test_checkout','manual',now()+interval '2 days')
   on conflict (user_id,capability) do update set expires_at=excluded.expires_at;
   -- Retrait après la recette :
   delete from lumen.internal_capabilities where user_id='<uuid>' and capability='play_test_checkout';
   ```

   Recharger Lumen après l'octroi. La console `checkout_readiness` affiche
   alors `testCheckout: true`. Les autres comptes voient toujours la suspension.
   La capacité n'accorde aucun droit : chaque jeton suit la même vérification.
   Le compte Google de l'appareil doit être déclaré testeur de licence pour
   obtenir un achat de test sans débit. Sinon, la feuille Play facture réellement.

   **Sonde avant activation (#833).** Un achat de test de licence n'appelle
   jamais `orders.get`. Avant la première vente réelle, appeler la sonde en
   lecture seule (aucun achat, aucune écriture, aucun jeton renvoyé) :

   ```sh
   curl -s -X POST "$SUPABASE_URL/functions/v1/lumen-play-purchase" \
     -H 'content-type: application/json' -H "x-lumen-cron: $LUMEN_PLAY_CRON_SECRET" \
     -d '{"mode":"readiness"}'
   ```

   La réponse attendue est `ready: true`, avec `googleAuth: true`, `products`
   et `orders` à 400 ou 404, `voided: 200`, `ledger: true` et
   `rtdnConfigured: true`. Une valeur 401 ou 403 signale une permission Play
   Console manquante : « Afficher les données financières » pour `orders`,
   accès à l'application pour `products`. La sonde nécessite le déploiement de
   l'Edge Function de cette PR.
4. Une fois ces contrôles validés, ouvrir les ventes dans
   `src/persistence/play-billing.js` via `PLAY_CHECKOUT_AVAILABLE` et publier
   le Web. L'AAB 1.0.1 (2) suffit si l'installation renvoie le marqueur attendu
   et accepte Payment Request. Si le binaire installé ne contient pas le pont
   natif #837, il faut installer une version qui le contient ou publier un AAB
   corrigé avec un nouveau code. Une sonde en échec ou un prix manquant appelle
   d'abord un diagnostic du service, de Chrome et du catalogue Play.

Pendant la suspension, « Restaurer mes achats » (pied de la boutique, #863) reste disponible
pour les joueurs connectés. Le message de suspension désigne le commutateur
de vente. `binding_probe_unsupported` désigne un marqueur absent ou inattendu,
`binding_probe_failed` un rejet ou délai dépassé de la requête de sonde,
`payment_unsupported` l'impossibilité de confirmer Payment Request et
`account_binding_unavailable` une préparation de compte refusée ou indisponible.
`client_app_unavailable` (#962) : Chrome n'atteint plus le service de délégation de
l'app (`OperationError: clientAppUnavailable`, journal Chrome « Unable to execute
getDetails »). Observé le 22/11/2026 après une réinstallation par le Play Store :
aucun prix, aucune connexion au `BillingDelegationService`. Fermer complètement
Lumen et Chrome puis rouvrir Lumen rétablit le lien ; l'offre affiche cette consigne.
Les états de diagnostic sont éphémères et ne contiennent ni compte, ni jeton,
ni détail brut du fournisseur.

### Article déjà possédé et comptes Lumen multiples (#864)

Un achat Google Play non consommable reste détenu par le **compte Google Play**
du téléphone, quel que soit le compte Lumen connecté. Avant d'ouvrir la feuille
Play (et après une feuille fermée en erreur ou annulée), Lumen lit
`listPurchases()` pour le SKU choisi et fait vérifier ce jeton par
`lumen-play-purchase` **pour le compte Lumen connecté seulement** :

| Réponse serveur | Affichage | Action du joueur |
|---|---|---|
| `paid` | « Achat confirmé » après relecture des droits | aucune |
| `owned_elsewhere` | achat rattaché à un autre compte Lumen | se reconnecter au compte Lumen d'origine |
| `account_unverified` | achat Play non rattaché à un compte vérifiable (achats antérieurs à la liaison du 19/11/2026) | contacter l'assistance |
| `not_paid` | achat annulé ou remboursé, y compris quand un autre compte Lumen le détenait (#878) | aucune : il ne donne plus accès |

La restauration manuelle regroupe les achats par état, une seule consigne par
état, en commençant par l'aventure de l'offre ouverte (#878).

Jamais de nouvelle feuille de paiement pour un SKU détenu, jamais de transfert
entre comptes Lumen. Rattachement d'un achat **réel** non lié : vérifier la
commande dans Play Console puis l'ajouter à `LUMEN_PLAY_RECOVERY_ORDERS`
(commande → UUID Auth) ; ce secours ne s'applique pas aux achats de test.
**Campagnes de recette multi-comptes** : utiliser un compte Google Play testeur
par compte Lumen, ou rembourser **et révoquer** la commande de test dans Play
Console (Gestion des commandes) avant de rejouer un SKU. Rembourser **sans**
révoquer laisse le SKU détenu par le compte Google Play (cas de `real_sky_all`
le 19/11/2026). Ne jamais révoquer une
commande réelle ni modifier un droit pour débloquer un test.

### Notifications Google Play (RTDN)

Appliquer `20261119095750_play_account_bindings_729.sql` après les migrations
de reçus et d'acknowledgement. La préparation authentifiée inscrit la liaison
avant la fiche de paiement Play. Le wrapper doit transmettre
`obfuscatedAccountId` sans modification. Vérifier ce retour dans l'API Play
sur une installation de test avant d'activer de nouveaux achats.

1. Dans un projet GCP contrôlé, activer Pub/Sub et créer un topic dédié à
   Lumen. Donner le droit Publisher sur ce topic au compte système Google
   Play `google-play-developer-notifications@system.gserviceaccount.com`.
   Renseigner le topic dans Play Console et activer les notifications de
   produits ponctuels. Restreindre les autres droits de publication.
2. Créer un abonnement push enveloppé et authentifié avec un compte de service
   dédié. Utiliser une URL HTTPS de la fonction contenant
   `/functions/v1/lumen-play-purchase/rtdn`. Autoriser l'agent de service
   Pub/Sub à émettre le jeton de ce compte et réserver son utilisation à
   l'abonnement. Choisir une durée d'acknowledgement de livraison compatible
   avec les lectures Google et DB, par exemple 60 secondes.
3. Renseigner `LUMEN_PLAY_RTDN_EMAIL` avec ce compte de service push,
   `LUMEN_PLAY_RTDN_AUDIENCE` avec l'audience configurée exactement et
   `LUMEN_PLAY_RTDN_SUBSCRIPTION` avec
   `projects/<projet>/subscriptions/<abonnement>`. Ce compte ne doit pas
   détenir les droits du compte de service Android Publisher. Déployer avec
   la vérification du JWT à la passerelle désactivée, car l'Edge Function
   vérifie elle-même la signature Google, l'émetteur, l'audience et le compte.
4. Depuis Play Console, envoyer un événement de test. Vérifier la réponse 204
   et le journal agrégé. Rejouer la recette ci-dessous avec l'app fermée
   après confirmation. Observer la redélivrance après une panne dans
   l'environnement de test. Surveiller l'âge et le volume de la file et
   configurer une file d'échec à accès restreint. Les payloads peuvent
   contenir des jetons, donc garder leur contenu hors des journaux publics.

Une réponse 204 confirme la livraison Pub/Sub. L'acknowledgement d'achat
Google Play suit son propre traitement durable. Les événements dans un
état transitoire répondent 503 pour permettre une nouvelle livraison. Un
remboursement reçu avant son reçu sera réessayé. Un achat dépourvu de
liaison vérifiée peut nécessiter un rapprochement privé. Le registre
rejette une réactivation après remboursement.

#962 : un achat payé sans compte vérifié reste à traiter dans Pub/Sub. Pour un
achat historique sans liaison, seule la correspondance opérateur
`LUMEN_PLAY_RECOVERY_ORDERS` permet à RTDN de poursuivre après vérification du
règlement, de l'identité de la commande, du jeton et du SKU auprès de Google.
Vérifier la rétention, l'abonnement de récupération du topic d'échec et l'âge
du plus ancien message avant de livrer cette version Edge. La catégorie
`owner_unverified` est une demande de rapprochement. Les catégories
`provider_pending` et `refund_receipt_pending` décrivent des traitements
différés. Le journal n'inclut que des raisons prédéfinies et, après
authentification du push, une empreinte de l'identifiant de livraison Pub/Sub.
L'empreinte déduplique les redélivraisons dans les compteurs.

Le 22 novembre 2026, la version Edge 10 (#975) a attribué les 503 RTDN observés
depuis le 21/11 à 11 h 06 UTC à une seule cause : `refund_receipt_pending`.
Google redélivrait toutes les 7 à 10 minutes une annulation pour un achat
jamais enregistré dans le registre Lumen. Rien n'avait été accordé.

Désormais, sans reçu, la livraison n'est close (204, raison journalisée
`refund_without_receipt`) que si `orders.get` confirme que cette commande, avec
ce jeton, est `REFUNDED` ou `CANCELED`. Un contrôle d'achat ultérieur
n'accorderait alors rien. Dans tous les autres cas (commande en attente,
introuvable, autre jeton, erreur Google), la notification reste redélivrable.
[Configurer RTDN](https://developer.android.com/google/play/billing/getting-ready#configure-rtdn).
[Authentifier l'abonnement push](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions).

**Recette préalable en piste de test interne.** Utiliser uniquement un
testeur de licence et un moyen de paiement de test. Confirmer le prix local,
le SKU et l'ouverture de l'interface native, puis vérifier le déblocage et
l'acknowledgement attesté par Google avant le délai de test de trois minutes.
Pour les ventes ordinaires, Google applique un délai de trois jours à compter
de la confirmation du paiement. [Protocole officiel de test](https://developer.android.com/google/play/billing/test)
et [cycle de vie d'un achat](https://developer.android.com/google/play/billing/lifecycle/one-time).
Refaire le flux
avec annulation et paiement différé. Couper le réseau après le paiement et
relancer, puis répéter avec une indisponibilité temporaire de l'acknowledgement
sur l'environnement de test et vérifier la reprise serveur application fermée.
Réinstaller et se connecter depuis un second appareil. Vérifier qu'un autre
compte ne reçoit pas le droit. Rembourser la commande de test et vérifier le
retrait du seul droit d'achat devenu caduc, progression comprise dans la
comparaison avant/après. Cinq aventures distinctes valides donnent le ciel
principal, indépendamment de la devise et du canal. Consigner les états et
les horaires sans identifiant de commande ni jeton.

Déployer la RPC de lecture de la boutique (#819) après la nouvelle règle
serveur (#728). Vérifier les libellés de 0 à 5 achats, l'absence de compteur
avant connexion et la disparition de l'offre lorsque tout le ciel principal
est déjà acquis. Faire relire les CGV (#818) avant diffusion. Pour la revue
Play, suivre la [checklist du compte de revue](TESTING.md#recette-du-compte-de-revue-play-796)
après livraison de sa capacité de navigation dédiée.

Le fichier d’environnement privé définit `LUMEN_PLAY_SERVICE_ACCOUNT`,
`LUMEN_PLAY_PACKAGE=com.nopuna.lumen` et `LUMEN_PLAY_CRON_SECRET`. Les
clés `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont
fournies par Supabase. Pour une commande ancienne sans identifiant de compte
Google, ajouter temporairement `LUMEN_PLAY_RECOVERY_ORDERS`, un objet JSON
qui associe une référence de commande vérifiée à l’UUID Auth confirmé. Ce
rapprochement permet au joueur de présenter son achat. Le serveur compare
alors la commande, le jeton et le SKU auprès de Google et passe par le registre
normal pour créer le droit. Retirer l’entrée du secret après lecture du reçu
confirmé. La clé de service reste côté fonction.

Le mode de déploiement permet au planificateur d’appeler la fonction sans JWT.
La fonction vérifie la session Supabase en mode `verify` et `x-lumen-cron` en
mode `voided`. Vérifier après déploiement que la RPC régionale est exécutable par
`service_role` et refusée à `anon` et `authenticated`. Un appel `verify`
sans session et un appel `voided` sans secret doivent chacun retourner 401.
Après autorisation, planifier quotidiennement un POST avec le corps
`{"mode":"voided"}` vers `/functions/v1/lumen-play-purchase`. Injecter
`x-lumen-cron` depuis le coffre du planificateur et surveiller les exécutions
manquées. Google limite la fenêtre de lecture des annulations.

**Première recette après fusion et mise en service :**

| Appareil | Action | Résultat attendu |
| --- | --- | --- |
| Android installé depuis Play | Avec le compte Play acheteur et le compte Lumen rapproché, ouvrir une offre verrouillée et choisir « Restaurer mes achats » | Aucun écran de paiement, statut de vérification, droit visible immédiatement et reçu Google vérifié puis acknowledged |
| Même appareil puis second Android Play | Rejouer la restauration avec les mêmes comptes et relire le reçu côté serveur | Une seule ligne d’achat, mêmes droits et progression, aucun paiement |
| Android Play, autre compte Lumen | Présenter le même achat via la restauration | Refus, sans nouvel enregistrement ni droit |
| Piste interne / environnement de recette | Simuler une indisponibilité, puis réessayer. Traiter ensuite une annulation ou un remboursement de test | Pas de fausse confirmation. Le réessai restaure et l’annulation expire le droit d’achat selon les règles de progression |

Conserver une preuve expurgée du statut de commande et d’acknowledgment, du SHA
web déployé et du build Android. Aucun achat réel supplémentaire n’est requis.

**Retour arrière :** garder les ventes Play suspendues. Retirer le secret de
rapprochement et désactiver le planificateur si nécessaire. Redéployer une
révision Edge déjà validée avec la même vérification de compte, ou désactiver
la fonction si aucune n’existe. Conserver la migration additive, le registre,
les reçus et les droits déjà confirmés. Une indisponibilité de la vérification
laisse la récupération possible après rétablissement du service.

## Diagnostic « Prix indisponible » — P1 #729 / #731 / #786 (18/11/2026)

Base inspectée : `5c6e076b3d10a6771b5bb94cd5d59df0309ba0c0` (clone neuf).
Aucun accès à Play Console, aucun appareil Play, aucune transaction pendant ce
diagnostic. La cause de l'échec sur le téléphone reste à identifier avec les
raisons ci-dessous ; les défauts de code reproduits ne prouvent pas une mauvaise
configuration des produits chez Google.

Contrôle HTTP public en lecture seule le 18/11/2026 : le module
`https://lumen.nopuna.fr/src/persistence/play-billing.js` répond 200 et contient
déjà `toPlayProductId`, mais pas le nouveau loader. SHA-256 de ce module servi :
`1eb8e4daebf4f2aa88d6ffa98627560447bc9b6870ebd4e64034d63eb2e69076`.
Cela ne prouve pas la version exécutée/cache du téléphone, ni la disponibilité des SKU.

### Parcours et preuves du dépôt

1. `rememberPlayAppLaunch` / `isPlayDistributedApp` reconnaissent le referrer
   `android-app://`, le marqueur de session ou `LUMEN_NATIVE_APP`. La seule présence
   de l'API dans Chrome Android ne suffit pas : hors TWA, son appel peut échouer.
2. `getPlayBilling` demande `https://play.google.com/billing` et exige Payment Request.
   Un service effectivement obtenu confirme également le contexte Play pour les retries.
3. `game-screen.js` sélectionne les packs verrouillés du catalogue et le produit ciel.
   `toPlayProductId` traduit les IDs internes avec tirets en SKU Play avec underscores
   (correctif déjà présent dans #799). Ne pas recréer des SKU avec tirets.
4. `getDetails()` fournit des lignes associées par `itemId`, jamais par position.
   Le loader conserve des prix par ID interne pour le modèle d'offre.
5. `playPrices` valide montant décimal positif fini et devise ISO reconnue, puis
   utilise la langue du navigateur et la devise renvoyée. Une autre devise valide
   est affichée telle quelle ; vérifier la France dans Console si EUR était attendu.
6. `adventureOfferModel` impose les tarifs fournisseur dès que le contexte Play
   est connu, même si le service échoue. Aucun prix catalogue de substitution.
7. `mountAdventureOffer` désactive chaque CTA sans contenu livré, fournisseur ou
   prix valide. Le chargement est explicite ; une erreur propose « Réessayer ».
8. `purchaseAdventure` revérifie le prix et ouvre Payment Request uniquement après
   connexion et consentement. L'annulation reste silencieuse ; une erreur technique
   affiche une indisponibilité. Aucun repli Stripe dans le contexte Play.
9. Après une réponse d'achat seulement, `playVerify` transmet le jeton au serveur
   `lumen-play-purchase` ; les droits sont relus après sa confirmation. Le chargement
   des prix ne vérifie aucun achat et n'attribue aucun droit. La restauration après
   hydratation reste un flux distinct, soumis à la vérification serveur.

**Condition exacte de l'ancien libellé :** `pricesRequired === true` et absence
de `prices[pack.id]` (ou du produit ciel). `pricesRequired` dépendait uniquement
de la présence du service ; une exception, une réponse vide ou un SKU absent
donnaient tous la même carte sans raison technique. Le chargement lancé une seule
fois ne rafraîchissait pas la carte déjà montée et ne proposait aucun retry.
Une valeur `bad` était en outre acceptée comme `NaN €` : échec reproduit par le
test avant correction, puis test passant. Les mocks vérifient désormais le
rafraîchissement du vrai rendu de l'offre après réponse retardée et retry.

Diagnostic local : console distante Chrome, filtre **[Lumen Play billing]**.
Champs autorisés : `reason`, éventuellement `productId` (SKU public demandé).
La carte expose également `data-play-price-reason`. Aucun jeton, message brut
du fournisseur, compte joueur ou secret n'est journalisé.

| Raison | Signification et vérification suivante |
|---|---|
| `service_unavailable` | API absente, service refusé/nul ou délai de 12 s dépassé ; vérifier vrai lancement TWA, Chrome, connexion, DAL et installation Play |
| `payment_unsupported` | Payment Request absent, construction/probe échoué, `canMakePayment()` faux ou erreur d'ouverture ; vérifier Chrome et fournisseur du wrapper |
| `details_request_failed` | `getDetails` échoue, dépasse 12 s ou renvoie une structure invalide ; vérifier réseau, liaison de délégation et configuration Play |
| `product_not_found` | SKU demandé absent, y compris réponse vide ; ne prouve pas à lui seul que le produit est inactif : vérifier ID, disponibilité, région et option compatible |
| `product_not_available` | Le fournisseur marque explicitement le produit indisponible ; vérifier disponibilité Console (l'API peut aussi simplement omettre un produit) |
| `price_parse_failed` | Montant/devise invalide ou lignes dupliquées ; relever seulement le SKU et la raison, puis contrôler les données fournisseur |

### Récupération après `clientAppUnavailable` (#729)

Le 18 novembre 2026, sur un Pixel 6 avec Chrome 157.0.8103.78 et Lumen
1.0.0 (code 1) installé depuis Play, `getDigitalGoodsService()` renvoyait un
service, puis chaque appel `getDetails()` échouait avec `clientAppUnavailable`.
Le domaine était vérifié et Android résolvait le service de délégation de
Lumen. L’échec persistait après relance de Lumen seul, y compris avec
l’ancien APK de test désactivé temporairement.

Sur cet appareil, le redémarrage complet de Chrome a rétabli la lecture des
prix. Ouvrir Chrome une fois après son arrêt forcé, puis relancer Lumen depuis
son icône Play. Conserver les données des deux applications et terminer toute
session Chrome à préserver avant l’arrêt. Revenir à l’offre et vérifier les
tarifs des deux produits renvoyés par Play. Cette récupération est constatée
sur une installation et ne valide ni un autre appareil ni une transaction.
[Version web de référence](https://github.com/Anuponk/lumen/commit/35aaabad3f9d04fbd468d917586ac5cf0a528a41).

Lors de cette recette, Play renvoyait `real_adventure_02` à 1,19 EUR et
`real_sky_all` à 5,99 EUR. Il omettait `real_adventure_03` à
`real_adventure_09`, même demandés séparément. La fiche d’une aventure
omise affichait donc « Prix indisponible ». Vérifier les références, les
options d’achat, l’activation, la disponibilité régionale et les tarifs dans
la Play Console avant toute recette d’achat. La liste des produits ponctuels
ouverte sur le Pixel montrait uniquement ces deux références, chacune avec
une option active. Les prix constatés décrivent cette réponse Play à cette
date. Aucun montant Play ne doit être répliqué dans le catalogue web.
Une recette d’achat devra vérifier le montant enregistré et la règle de déblocage.


### Checklist propriétaire — éléments externes non vérifiés

- [ ] **Compte marchand** : au niveau développeur, Paramètres → Profil de paiement
  (ou « Payments profile ») ; vérifier profil marchand lié, état du compte et
  éventuelles demandes administratives. Ne pas confondre avec l'accès à une piste.
- [ ] **Application et package** : ouvrir Lumen et relever le package dans Console /
  App Bundle Explorer. Le dépôt publie `com.nopuna.lumen`. `fr.nopuna.lumen` est
  le namespace Java et l'ancien candidat, pas l'applicationId release actuel.
  Comparer à `adb shell pm list packages` et à `LUMEN_PLAY_PACKAGE` côté serveur.
  Ne pas changer l'identité d'une application déjà publiée pour corriger les prix.
- [ ] **Produits** : Lumen → Monétiser avec Play → Produits → Produits ponctuels
  (« Produits intégrés » sur l'ancienne interface). Vérifier les neuf IDs exacts :
  `real_adventure_02`, `real_adventure_03`, `real_adventure_04`, `real_adventure_05`,
  `real_adventure_06`, `real_adventure_07`, `real_adventure_08`, `real_adventure_09`,
  `real_sky_all`. Achat définitif, non consommable ; aucun abonnement.
- [ ] **Activation et France** : ouvrir chaque produit et son option d'achat « Buy » ;
  vérifier état actif et disponibilité France du produit, de l'option ET de l'app.
  Dans Disponibilité et prix, relever le tarif et la devise configurés pour le pays
  testé. Si l’interface propose plusieurs
  options, vérifier une option d'achat compatible avec les anciens clients Billing
  (« backwards compatible »), sans supposer qu'une offre récente est visible du pont TWA.
- [ ] **Piste** : Tester et publier → Tests → Test interne (ou piste fermée retenue).
  Vérifier release disponible, versionCode et compte inscrit via le lien d'adhésion ;
  installer depuis Google Play avec ce compte, sans remplacer par un APK debug/sideload.
- [ ] **Licence** : au niveau développeur, Paramètres → Test de licence ; ajouter
  le compte Google utilisé sur le téléphone et enregistrer. L'inscription à la piste
  ne vaut pas inscription au test de licence. Cette recette n'autorise aucune transaction.
- [ ] **Signature** : Tester et publier → Configuration → Intégrité de l'application
  → Play App Signing. Comparer le SHA-256 du certificat de signature de l'app (pas
  la clé d'upload) au package correspondant dans
  `https://lumen.nopuna.fr/.well-known/assetlinks.json`. Vérifier TWA sans barre Chrome
  après installation Play et navigateur hôte compatible Digital Goods.
- [ ] **Serveur avant toute transaction ultérieure** : vérifier déploiement de
  `lumen-play-purchase`, secrets correctement configurés, API Developer et permissions
  du compte de service, droits du catalogue et gestion des remboursements (#728/#729).
  Leur présence en production n'a pas été contrôlée ici ; l'ancien audit de #729
  signalait une activation suspendue. Les prix peuvent s'afficher sans ce déploiement,
  mais cela ne démontre pas qu'une transaction peut être confirmée.

### Android, tests et mode de livraison

Présent dans le dépôt : ABH **2.7.3**, extension ABH Billing **1.2.0**, délégation
Digital Goods et composants PaymentActivity/PaymentService. Le
[POM publié de Billing 1.2.0](https://dl.google.com/dl/android/maven2/com/google/androidbrowserhelper/billing/1.2.0/billing-1.2.0.pom)
lu le 18/11/2026 déclare BillingClient **8.3.0**, AndroidX Browser **1.10.0** et
ABH **2.2.2** (le projet demande explicitement 2.7.3). Ce sont les dépendances
publiées, pas une preuve du graphe résolu de l'AAB installé. En environnement SDK,
contrôler `gradlew :app:dependencies --configuration releaseRuntimeClasspath` et
le manifeste fusionné ; aucun build Gradle/AAB n'a été exécuté pendant ce correctif.

Confirmé par tests synthétiques : neuf prix, ordre différent, réponse partielle/vide,
exception, formats invalides, service initialement absent, délai, retry, mise à jour
de la carte, CTA, exclusion Stripe et absence de droits accordés par les tarifs.
`node scripts/play-billing-tests.mjs`, `node scripts/adventure-offer-tests.mjs`
et `node android/tools/packaging.test.mjs` vérifient le code et les contrats source ;
ils ne remplacent pas l'appareil ni Play Console.

**Nouveau AAB nécessaire : non pour ce correctif Web.** Publier le JavaScript sur
le site suffit si l'installation contient déjà les composants Billing ci-dessus.
Les corrections de prix/activation/testeurs se font dans Console sans AAB.
**Oui** si le paquet installé n'inclut pas Billing/délégation, ou si une modification
native devient nécessaire après diagnostic. Les signatures/packages réels de
l'installation ne sont pas établis par les seuls fichiers du dépôt.

### Recette courte sans paiement réel

1. Installer depuis la piste retenue, ouvrir depuis l'icône et se connecter avec un
   compte de recette. Relever versionCode, navigateur hôte et SHA Web déployé.
2. Ouvrir une aventure verrouillée pendant le chargement : prix en cours, CTA
   désactivé ; attendre les prix renvoyés par Play pour le compte de test. Vérifier
   les huit aventures, puis l'absence d'offre globale sur un compte déjà acheteur unitaire.
3. Couper le réseau, provoquer un échec puis le rétablir et toucher « Réessayer » :
   la même carte doit recevoir le prix et activer seulement les produits disponibles.
   Relever uniquement les raisons structurées si un produit manque.
4. Cocher le consentement, toucher le CTA et vérifier l'ouverture de la feuille
   Google Play avec bon produit/devise/montant, puis **annuler avant toute confirmation**.
   Si le fournisseur permet une transaction de licence gratuite, ne pas la valider
   dans cette recette : aucune transaction n'est demandée. Vérifier absence de nouveau droit.
5. Ouvrir le site dans Chrome Android hors TWA : aucun parcours Google Play imposé.
   Dans la TWA, aucun bouton Stripe. Vérifier les droits déjà acquis après reconnexion.

Conserver #729 et #786 ouvertes tant que leurs critères complets ne sont pas
recettés ; ce test d'annulation ne valide ni remboursement ni restauration d'un
achat neuf. #731 était déjà fermée au démarrage : signaler la régression et sa
recette, sans nouvelle clôture automatique. Les dépendances #728/#676/#725 et
#783 ne sont pas clôturables au seul titre de ce correctif.

Références officielles consultées le 18/11/2026 :
[TWA Billing et vérification serveur](https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing),
[produits, options, activation et régions](https://support.google.com/googleplay/android-developer/answer/16430488),
[testeurs de licence](https://support.google.com/googleplay/android-developer/answer/6062777).

## Accès à la revue Google Play (#796)

Après application autorisée de la migration, préparer un compte joueur dédié
avec ses droits d’Aventure habituels. Vérifier qu’il se connecte avec une
adresse et un mot de passe réutilisables. Un opérateur PostgreSQL ajoute un
événement dans le schéma privé, avec l’UUID Auth vérifié dans l’environnement
cible et une échéance couvrant la période de revue.

```sql
insert into lumen_commands.play_review_access_events(user_id, action, expires_at)
values ('<AUTH_USER_UUID>'::uuid, 'grant', '<EXPIRY_UTC>'::timestamptz);
```

Après la revue, l’opérateur ajoute un événement de révocation. Les droits
d’Aventure et les parties légitimes restent disponibles selon les règles
habituelles. Garder les valeurs réelles et l’historique dans l’environnement
privé.

```sql
insert into lumen_commands.play_review_access_events(user_id, action)
values ('<AUTH_USER_UUID>'::uuid, 'revoke');
```

Dans Play Console, ouvrir **App content → Sign-in details** et remplir les
champs privés avec le compte vérifié. Les consignes sont à fournir en anglais.
Voir [les exigences Google Play pour les comptes de revue](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en)
et [les étapes Play Console](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en).

> Open LUMEN while connected to the internet. On the welcome screen select
> “J’ai déjà joué — Retrouver ma progression” to sign in, or use the account menu. Sign in with the
> email and password supplied in this form. Open “Mon ciel”, choose an
> Adventure, then a constellation and a quest. “Mode revue Play” confirms
> that direct quest selection is available for this review account. Return
> to “Mon ciel” to choose another quest or select “Reprendre” to continue
> an attempt you started on this device. Play the first quest for the
> tutorial, or choose a later quest to inspect its board, help and results.
> The account already has Adventure access. No purchase is needed for
> the review. In ordinary play, quests unlock through progression.

Vérifier ces étapes sur une installation Play avec la
[checklist Android](TESTING.md#recette-du-compte-de-revue-play-796).

## Mises à jour natives Android (#845)

La TWA affiche le site dans le navigateur. Le service worker gère la version
web. Le lanceur Android utilise [Play In-App Updates](https://developer.android.com/guide/playcore/in-app-updates/kotlin-java)
2.1.0 pour interroger Google Play pour le paquet installé, le compte Play et
l’appareil concernés. Le composant public du lanceur et ses App Links sont
conservés par un alias Android. La délégation Digital Goods reste dans le
service Billing existant.

Depuis l’icône Lumen, la vérification se fait avant l’ouverture du navigateur,
sur une tâche Android neuve et uniquement si Google Play est l’installateur.
Les reprises, les autres tâches Lumen actives et les liens profonds, notamment
les retours OAuth, passent par le parcours habituel d’Android Browser Helper.
Cette limite préserve une partie ou un paiement déjà en cours. Le lanceur
impose un délai maximum de deux secondes à la vérification. Sans réseau
validé, il laisse démarrer la TWA immédiatement.

- **Recommandée.** Si Play propose un versionCode supérieur, « Mettre à jour »
  ouvre le parcours flexible. Le téléchargement peut continuer pendant le jeu.
  « Installer » est proposé au prochain démarrage à froid où Play confirme le
  téléchargement. « Plus tard » reporte l’invitation de 24 h pour cette version.
  Un refus dans la feuille Google Play masque l’offre pour ce versionCode.
- **Obligatoire.** La politique publique [android-update-policy.json](../src/android-update-policy.json)
  fixe le `minimumVersionCode` Android, initialement **2**. Seul un démarrage
  à froid avec un code installé inférieur et une version admissible confirmée
  par Play qui atteint ce minimum est bloqué. L’utilisateur peut lancer le
  parcours immédiat ou quitter. Après annulation, il peut ouvrir la fiche Play
  sans relance automatique de la feuille. Un flux immédiat déjà engagé peut
  reprendre au prochain démarrage sûr si la version reste incompatible.
- **Repli.** Si Play confirme l’offre mais que le flux intégré est indisponible,
  le bouton ouvre la fiche du paquet dans Google Play, avec lien HTTPS de
  secours. Si la politique confirme l’incompatibilité mais que Play ne répond
  pas, l’accès reste possible et la fiche peut être proposée sans promesse de
  disponibilité. Si la piste n’a pas encore reçu de version compatible, le
  lanceur laisse ouvrir Lumen. Sans politique valide, le minimum embarqué 2
  s’applique, sans réutiliser une ancienne politique distante.

### Offre manquée au démarrage (#1510)

Diagnostic du 27/12/2026, sur les relevés agrégés de version native : des comptes restent
en code 12 et s'en servent encore, tandis que le code 13 arrive chaque jour sur de
nouveaux appareils. Le parcours #845 est présent dans les deux. Une cause est établie dans
le code : quand Google Play répond après la limite de deux secondes, l'offre est abandonnée
sans trace, à chaque démarrage. Sa fréquence réelle n'est pas mesurable aujourd'hui.

- **Lanceur (prochain AAB).** Une version plus récente vue trop tard est mémorisée ; le
  démarrage à froid suivant attend jusqu'à cinq secondes, une seule fois. Un report ou un
  refus de cette version n'est pas mémorisé. Logcat : `event=late_offer`.
- **Site, sans AAB.** « Mon espace » de l'application Android affiche « Mettre à jour
  l'application sur Google Play » si le code installé est inférieur à
  `recommendedVersionCode` (`src/android-update-policy.json`). Jamais dans un navigateur, la
  PWA ou iOS, ni si la version native est inconnue ; rien ne s'ouvre tout seul.
- **À chaque version**, relever `recommendedVersionCode` seulement quand elle est déployée à
  100 % en production. `minimumVersionCode` reste à 2 : aucun blocage.
- **À contrôler dans Play Console** : pourcentage de déploiement du code 13, pays et
  appareils exclus, inscriptions aux pistes de test (le code 14 est vu sur deux comptes).
- **Résultat de la vérification (prochain AAB).** Le lanceur donne au jeu, avec la version
  native, un mot sur la vérification de ce démarrage à froid et le code proposé par Play :
  `#lumen-update=postponed.14`. Rien de personnel, rien d'envoyé à un serveur.

  | Mot | Sens |
  |---|---|
  | `current` | Play a répondu : rien de plus récent |
  | `timeout`, `error` | Play n'a pas répondu à temps, ou a répondu par une erreur |
  | `skipped` | pas de vérification : reprise, autre tâche Lumen ou réseau absent |
  | `postponed`, `declined`, `accepted` | offre affichée : « Plus tard », refus dans la feuille Play, accord |
  | `silenced` | offre existante, déjà reportée ou refusée : rien affiché |
  | `pending` | téléchargement en cours |
  | `store`, `failed`, `required` | fiche Play ouverte, parcours indisponible, version obligatoire |

  Le jeu le garde pour la session et l'affiche dans le diagnostic local (« Mon espace » →
  Données et confidentialité → Diagnostic de synchronisation, champs `android` et `androidUpdate`). Un lanceur plus ancien ne dit rien.
- **Non mesuré** : la part des offres affichées, reportées ou perdues sur l'ensemble des
  joueurs. Le mot ci-dessus reste sur l'appareil ; le compter demanderait une mesure
  d'audience à valider.
- **Construire l'AAB** : workflow « Android closed testing », depuis `main`, avec un nom de
  version supérieur. Il choisit le code au-dessus du dernier code de Play Console et dépose
  l'AAB sur la piste fermée. Le lancer, puis promouvoir en production, reste une décision du
  propriétaire.

### Préparer et recetter la diffusion

1. Le code **2 / 1.0.1** ne contient pas cette fonctionnalité. Construire un
   **nouvel AAB signé**, avec un `versionCode` strictement supérieur au dernier
   code utilisé dans Play Console, puis le publier sur la piste retenue. Le
   passage initial depuis le code 2 se fait via Google Play. Pour la recette,
   installer un **premier** code qui contient #845, puis proposer un
   **second** code supérieur sur Play. Vérifier la signature de l’application
   et le paquet `com.nopuna.lumen` sur les deux versions. Voir
   [les prérequis de test Google Play](https://developer.android.com/guide/playcore/in-app-updates/test).
2. Répéter sur un compte de piste **interne** et un compte de piste **fermée**,
   avec leurs inscriptions réelles et un compte témoin non éligible à la
   nouvelle offre. Vérifier sur le téléphone que Play la propose avant de
   conclure sur le wrapper. Le partage interne peut accélérer un essai du
   flux, mais la recette des pistes utilise leurs inscriptions réelles.
3. N’augmenter le minimum qu’après avoir confirmé que toutes les pistes et
   populations visées disposent d’un paquet compatible. Déployer uniquement
   le changement de politique web et vérifier sa valeur via HTTPS sur
   `/src/android-update-policy.json` avec le SHA de publication. Restaurer le
   minimum précédent pour lever le blocage lors du prochain démarrage connecté.
   Les déploiements web ordinaires ne changent ni ce seuil ni le code Android.
4. Exécuter [la matrice Android](TESTING.md#recette-google-play-845). Pour le
   support, relever le tag Logcat `LumenPlayUpdate` avec
   `adb logcat -d -s LumenPlayUpdate:I`. Les lignes contiennent l’événement,
   les codes installé/minimal/proposé et des états structurels pour Play et
   la politique. Ce journal local exclut identifiants, jetons, URLs de session,
   données de jeu et achats. Le code proposé vaut 0 en l’absence d’offre.

## Noter Lumen sur Google Play (#1369)

Le jeu propose la **carte native Google Play In-App Review**, telle quelle, sans
faux dialogue sur le Web, la PWA ni iOS. La règle est la même pour les invités et
les comptes :

- seulement dans l'application Android, à partir du code natif 13, la première
  version qui contient `ReviewActivity` (1.0.10+12 n'en a pas) ;
- seulement après une victoire, une fois **cinq quêtes terminées sur au moins deux
  sessions** : sur l'écran de résultat, célébration finie et victoire confirmée, ou
  sur Mon ciel, libres depuis 1,5 s (pas de quête en cours, aucune fenêtre ouverte,
  en ligne). « Quête suivante » ne passe pas par Mon ciel : avant ce changement, un
  joueur qui enchaînait n'était jamais sollicité ;
- au plus **une demande automatique tous les 90 jours par installation**. Elle est
  décomptée avant l'ouverture : si Play n'affiche rien (quota, appareil, réseau),
  le jeu continue sans relance ni ouverture du Store ;
- jamais dans la même visite que la fenêtre « Lumen, c’est plus sympa entre amis ! »
  (#1402) : celle-ci attend elle-même sept jours après une demande d'avis.

Il n'y a ni question préalable, ni filtrage selon la note probable, ni
récompense. Le compteur reste sur l'appareil (`lumenStoreReviewV1` : nombre de
quêtes, de sessions, date de la dernière demande) ; rien n'est envoyé au
serveur. Côté natif, le web ouvre
`intent://review#Intent;scheme=lumen-app;package=com.nopuna.lumen;end`. La
`ReviewActivity`, transparente, demande la carte (`requestReviewFlow` puis
`launchReviewFlow`) et se ferme quand Play a terminé. On revient alors au jeu
inchangé, sans rechargement. Google ne dit jamais si un avis a été écrit.

Dans l'Aide, « Noter sur Google Play » ouvre la fiche (Google demande de ne pas ouvrir
sa carte depuis un bouton) et « Ne plus demander d'avis » coupe les demandes.

Sur Android hors application (#1496), noter suppose d'avoir installé l'application :
au même seuil, une fenêtre propose de la voir sur Google Play, au plus tous les 90 jours
et jamais si l'application a déjà été ouverte sur ce téléphone.

### Recette

1. Générer l'AAB par le workflow « Android closed testing ». Vérifier que le
   `versionCode` produit vaut au moins 13 ; sinon, relever `REVIEW_BRIDGE_CODE`
   dans `src/ui/store-review.js`.
2. Sur un Android installé via Play, avec un compte de test : seuil non atteint
   (moins de cinq quêtes, ou une seule session), aucune carte. Seuil atteint,
   rouvrir l'application, terminer une quête, attendre sur le résultat : la carte
   Play apparaît une fois, ou rien si Play refuse (quota de test). Le jeu, le
   chrono et la progression sont inchangés.
3. Tester un invité et un compte. Ensuite, une nouvelle victoire ne redemande
   rien pendant 90 jours. Sur iOS et sur ordinateur, jamais de demande.
4. Ne publier aucun faux avis. Pour revoir la carte en test, Google conseille
   un compte de piste de test interne ; le quota de Play s'applique.

## Référence d'installation Google Play (#1507)

`InstallOrigin` lit une fois, au premier lancement d'une installation neuve venue de Google
Play, la référence du lien suivi (`com.android.installreferrer:installreferrer:2.2`), pendant la
vérification de mise à jour existante et dans les mêmes deux secondes. Elle passe au jeu dans le
fragment d'ouverture (`lumen-referrer=…`), jamais envoyé à un serveur ; le jeu n'en garde que des codes
de listes fermées et le défi à reprendre. Sans réponse, deux autres lancements à froid réessaient, puis
plus rien. Une mise à jour n'est pas une installation : rien n'est lu. Ni identifiant publicitaire ni
heure de clic. La bibliothèque ajoute la permission de service
`com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`.

Il faut un **nouvel AAB**. Recette, sur la piste de test interne : désinstaller Lumen, ouvrir la fiche avec
`&referrer=utm_source%3Drecette%26utm_campaign%3Daab%26lumen_to%3Ddaily`, installer, ouvrir : le Défi
du jour s'affiche et le cockpit montre « Autre lien balisé », preuve « Référence d'installation Google
Play ». Contrat : [ACQUISITION_1507](../docs/ACQUISITION_1507.md).
