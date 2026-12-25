# Tunnel de création de compte après la quête 6 (#1360)

Quatrième collecte de la mesure d'audience exemptée de consentement
([ANALYTICS_1251](ANALYTICS_1251.md)), demandée par le ticket #1360 : mesurer le passage
d'un invité au mur de compte de la quête 6 jusqu'à la quête 7, sans changer l'obligation
de créer un compte. Ce document décrit ce qui est implémenté ; il ne constitue pas un avis
juridique (§6).

Migration : `supabase/migrations/20261220090000_signup_funnel_1360.sql`.
Client : `src/analytics/signup-funnel.js`, câblage dans `src/ui/game-screen.js`.
Cockpit : `src/ui/analytics-signup-funnel.js`, onglet Business « Inscription après la
quête 6 » de `src/admin/cockpit.js`.

## 1. Parcours et identifiant

- Un **parcours** est l'identité Auth anonyme de l'invité (#1294) : la session invitée
  existe dès sa première tentative classée sur les quêtes de découverte, quand les
  classements invités sont ouverts. Le serveur lit `auth.uid()` : le client n'envoie aucun
  identifiant, et un parcours ne peut pas être écrit au nom d'un autre.
- Sans session invitée (interrupteur fermé, QA, compte connecté), rien n'est mesuré.
- Aucun e-mail, jeton, IP, pseudo ni texte libre. Une étape porte au plus une
  **catégorie** d'une liste fermée (vérifiée côté client et côté serveur).

## 2. Étapes

| Étape | Source | Quand |
|---|---|---|
| `wall_shown` (`quest_milestone`) | écran | l'écran de compte s'ouvre parce que les six quêtes de découverte sont gagnées |
| `cta_signup` / `cta_signin` | écran | l'invité choisit « Créer un compte » ou « Se connecter » |
| `method_google` / `method_email` | écran | il lance Google, ou envoie le formulaire e-mail |
| `request_sent` (`email_signup`, `email_signin`, `google`) | écran | la demande part (redirection Google, Google direct en vérification, formulaire) |
| `request_result` | écran | catégorie de la réponse e-mail ou Google direct : `pending_confirmation`, `connected`, `invalid_email`, `password`, `rate_limited`, `unavailable`, `signup_failed`, `signin_failed`, `unreachable` |
| `resend` | écran | nouvelle demande d'inscription après une confirmation attendue |
| `closed` | écran | l'écran est fermé (croix ou « Explorer le ciel ») |
| victoire Q6 | serveur | reçu de victoire `base-q006` de l'invité (date de cohorte) |
| rattachement | serveur | reçu `guest_merges` (nouveau compte si créé après l'invité, sinon compte existant) |
| compte confirmé | serveur | `email_confirmed_at` du compte rattaché (Google : confirmé d'emblée) |
| entrée au-delà du mur | serveur | première tentative classée du compte sur une quête autre que les six de découverte, après la Q6 (la quête 7 dans l'ordre de la campagne) |

- Un retour Google par redirection quitte la page : son résultat est lu côté serveur
  (rattachement, compte), jamais déduit côté client.
- La livraison d'un e-mail n'est pas observée (aucune attestation du fournisseur) ; une
  confirmation absente n'est jamais présentée comme un spam ni comme un échec.
- Après un rechargement, l'écran peut s'ouvrir avant que la session invitée soit relue :
  l'étape attend cette relecture.

## 3. Transport (Free-first)

- Un appel `lumen_signup_funnel_step(p_step, p_detail)` par étape, par la session invitée,
  jamais attendu par le jeu, perdu hors ligne (pas de file).
- Client : 3 envois au plus par étape et catégorie, 40 étapes par page. Serveur : une ligne
  par parcours × étape × catégorie (première et dernière date, compteur plafonné à 1000),
  40 lignes au plus par parcours ; tout ce qui sort du contrat est ignoré sans erreur.
- Lecture : `lumen_admin_signup_funnel_1360(p_days 1–30, p_window_hours 24|168,
  p_include_internal)`, capacité `analytics_cockpit`, agrégats seulement.

## 4. Lecture (cockpit)

- **Cohorte** : invités dont la victoire en Q6 date des `p_days` derniers jours. Chaque
  étape compte si elle est observée dans la fenêtre (24 h ou 7 jours) qui suit cette
  victoire ; `windowOpen` signale les parcours dont la fenêtre court encore.
- **Instrumenté** : un parcours avec au moins une étape, ou dont la Q6 suit la première
  étape jamais enregistrée (`measuredSince`). Les autres sont « non instrumentés » :
  jamais comptés comme abandons. Les étapes écran se rapportent aux parcours instrumentés,
  les étapes serveur à toute la cohorte.
- Une étape absente est « non observée », pas un échec. Sous 10 parcours, les nombres
  sont affichés sans pourcentage. Délais médians Q6 → rattachement et Q6 → au-delà du mur ;
  confirmations encore attendues.
- Les parcours rattachés à un compte interne (capacités internes : tests, administration)
  sont exclus par défaut.
- 30 jours au plus : un invité rattaché est effacé 30 jours après (purge #1294), avec ses
  reçus et ses étapes.

## 5. Opposition, effacement, conservation

- **Opposition** : la case « Mesure d'audience » de Mon espace (Données et
  confidentialité), accessible à l'invité, et le signal Global Privacy Control arrêtent
  l'envoi des étapes (`audienceOptedOut()`).
- **Effacement / export** : `signup_funnel` entre dans `lumen_privacy.policy()` (chaîne
  `policy_before_signup_funnel_1360`, `install_guards()`), colonne `journey` ; supprimée en
  cascade avec l'identité invitée (purge d'inactivité de 90 jours, 30 jours après
  rattachement, effacement).
- **Conservation** : 13 mois au plus (purge bornée à chaque écriture, tous parcours).
- Pages de confidentialité (FR, EN, ES) : cet écran et, depuis #1504, le déroulement de la
  partie invitée ([ANALYTICS_1504](ANALYTICS_1504.md)).

## 6. Vérification et points ouverts

- SQL : `scripts/fixtures/signup-funnel-1360.sql` (job canonical-ledger, migration
  rejouée deux fois) : droits, compte refusé, listes fermées, compteur, conservation,
  lecture (capacité, paramètres, cohorte, non instrumentés, comptes internes, fenêtre,
  aucun identifiant), politique d'effacement et cascade.
- Node : `scripts/signup-funnel-1360-tests.mjs` (client et modèle du cockpit).
- Chromium : `scripts/guest-ranking-browser.mjs` (victoire Q6 en invité, écran après
  rechargement avec relecture lente de la session, choix, fermeture, opposition).
- Points ouverts (propriétaire) :
  - l'extension de l'exemption de consentement (#1251 §6) à une partie invitée, que la
    décision #1251 excluait ;
  - la recette réelle e-mail et Google ;
  - le cas d'un invité qui se connecte sur un autre appareil, impossible à rattacher sans
    preuve (#1361).

## 7. Conversion volontaire (#1365)

Depuis #1365, le compte n'est plus exigé après la quête 6 : l'invité continue toute la
campagne. L'écran de compte n'est plus un mur mais une invitation
(`src/ui/account-invite.js`) ; la mesure de ce paragraphe compare les deux régimes.

- **Étapes ajoutées** (mêmes listes fermées, même session invitée, même opposition) :
  `invite_shown` et `invite_continue`, avec l'origine de l'invitation : `quest_milestone`
  (première victoire de la quête 6), `constellation` (fin d'une constellation),
  `sky_banner` (ligne de Mon ciel), `ranking` (ligne « Envie de choisir ton pseudo ? »),
  `daily` (écran Défis, #1355), `social`, `premium`, `menu`. `cta_signup` / `cta_signin`
  portent la même origine (provenance). `wall_shown` reste accepté pour les journées
  antérieures. Les invitations spontanées (`quest_milestone`, `constellation`) sont
  espacées de 72 heures au moins sur l'appareil ; les autres sont demandées par le joueur.
- **Une invitation refusée n'est jamais un abandon** : « Continuer à jouer » est une
  étape, et l'invité qui joue ensuite compte dans « Q7 sans compte ».
- **Lecture** : `lumen_admin_voluntary_signup_1365(p_days 1–30, défaut 14,
  p_include_internal)`, capacité `analytics_cockpit`, agrégats seuls. La bascule est la
  première `invite_shown` enregistrée (mise en production). Avant : les invités ayant
  gagné la quête 6 dans les `p_days` jours précédant la bascule ; après : ceux des
  `p_days` derniers jours depuis la bascule. Pour chaque période :
  cohorte (et journées dont la fenêtre de 7 jours est encore ouverte), Q6 → Q7 avec ou
  sans compte, Q7 sans compte, inscriptions (nouveaux comptes / comptes existants),
  médiane des quêtes jouées avant l'inscription, retour J+1 et J+7 (compté seulement une
  fois le jour écoulé), provenance des inscriptions, invitations vues et poursuivies,
  erreurs techniques par catégorie. Joueurs actifs uniques des `p_days` derniers jours,
  invités et comptes, par jour : un invité fusionné compte une fois, comme son compte.
- **Cockpit** : Business › Conversion volontaire, 14 ou 30 jours, avec le parcours #1360
  en dessous. Taux affichés seulement à partir de `SMALL_SAMPLE` parcours.
- **Observation** : au moins 14 jours après la mise en production avant toute
  conclusion ; la comparaison n'est équilibrée que si la période « avant » couvre autant
  de jours (14 jours de mesure #1360 existent avant la bascule).
- **Vérification** : `scripts/fixtures/voluntary-signup-1365.sql` (droits, nouvelles
  étapes, bascule, avant/après, J+1/J+7, provenance, erreurs, actifs sans doublon, comptes
  internes, aucun identifiant ; puis la fixture #1360 rejouée),
  `scripts/account-invite-1365-tests.mjs` (rythme, moments, boutons, écran Défis, mesure,
  modèle du cockpit), `scripts/guest-ranking-browser.mjs` (invitation après Q6,
  provenance, quête 7 classée en invité, rythme 72 h, ligne Mon ciel, ligne pseudo, écran
  Défis et retour après connexion).

### Invitation Q6 sans reçu (#1386)

Le champ agrégé `q6Unconfirmed` compte les parcours anonymes mesurés dont la première
invitation `invite_shown / quest_milestone` est dans la période et date d’au moins
une heure, sans reçu invité `base-q006`. Un reçu tardif retire le parcours du compteur.
Ce signal reste hors des victoires et abandons. Les invités ou comptes liés disposant
de capacités internes sont exclus même si le filtre interne est activé. On ne peut
pas identifier les tests anonymes sans ce lien ni extrapoler aux parcours non mesurés.
Une ancienne version de la fonction ne fournit pas cet indicateur.
