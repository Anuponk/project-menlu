# Parcours des invités : où et comment ils s'arrêtent (#1503, #1504)

Cinquième collecte de la mesure d'audience ([ANALYTICS_1251](ANALYTICS_1251.md)), après le
tunnel de compte ([ANALYTICS_1360](ANALYTICS_1360.md)). Elle complète ce que le serveur
savait déjà d'un invité (départs de tentatives classées, reçus de victoire, étapes de
compte, rattachement) par le dernier état connu de son appareil. Ce document décrit ce qui
est implémenté ; il ne constitue pas un avis juridique (§8). Aucun résultat de production
n'est conservé dans le dépôt.

Migration : `supabase/migrations/20261226090000_guest_journeys_1504.sql`.
Invités de test (#1582) : `supabase/migrations/20270101110000_guest_test_journeys_1582.sql`, **pas
appliquée**. `lumen_commands.test_journey(identité, compte)` regarde l'identité invitée autant que le compte
rattaché, avec les deux marqueurs existants (`lumen.internal_capabilities`, `lumen_qa` des métadonnées
applicatives). Ce parcours, les tunnels #1360 et #1365, la provenance #1507 et la référence #1525 l'utilisent.
Un invité de test rattaché à un vrai compte est écarté, pas le compte. Calcul à la lecture : l'historique
affiché est corrigé d'un coup ; un profil de test jamais marqué reste compté.
Client : `src/analytics/guest-journey.js`, câblage dans `src/ui/game-screen.js`.
Cockpit : `src/ui/analytics-guest-journeys.js`, Business › « Parcours invités ».

## 1. Diagnostic des départs hors quête 1 (#1503)

Une tentative ne démarre que sur une action : « Commencer » ou la première action sur la
grille (`ensureAttemptStarted`). Ouvrir, précharger ou reprendre le jeu n'en crée pas, et le
profil temporaire (session anonyme) n'est créé qu'à ce moment, ou à l'envoi d'une victoire
en attente. D'où les cas suivants.

| Ce qu'on voit | Origine | Verdict |
|---|---|---|
| Une seule tentative sur la quête 4, quelques secondes après la création du profil, rien ensuite | contrôle WebKit quotidien (`webkit-smoke.yml`) et diagnostic du simulateur iOS (#1331) : ils ouvrent la quête 4 avec `setupQuest(3)` et joignaient le vrai serveur | **défaut corrigé** (§2) |
| Tentative sans victoire alors que la quête suivante a été jouée | victoire d'invité perdue si l'envoi échouait, avant la file durable de #1386 | **déjà corrigé** par #1386 ; l'historique reste incomplet et n'est pas réécrit |
| Invitation de la quête 6 affichée sans reçu de cette quête | même cause ; compté « victoire non confirmée » par le tunnel #1360 | déjà corrigé par #1386 |
| Première tentative au-delà de la quête 1, avec une victoire | joueur revenu : sa progression est sur l'appareil, son profil temporaire est plus récent (compte déconnecté, session effacée, classements ouverts après ses débuts) | **légitime** |
| Arrêt après « Continuer à jouer » sans tentative en quête 7 | le bouton lance bien la quête 7 (test ci-dessous) ; avant cette mesure, rien ne distingue un départ d'un échec d'enregistrement | **indéterminé** |
| Profil sans aucune tentative | session ouverte, enregistrement de la tentative non reçu | **indéterminé** avant cette mesure |
| Jeu ouvert puis quitté sans jouer | aucun profil temporaire : invisible du serveur | limite assumée (§7) |

Avant #1365, l'écran de compte arrêtait l'invité après la quête 6 ; après, l'invitation se
ferme et la quête 7 démarre sans compte. Les deux régimes se comparent dans « Conversion
volontaire », jamais dans une même cohorte.

Reproduction sur données synthétiques : `scripts/fixtures/guest-journeys-1504.sql` (profil
d'automate, interruption, abandon, erreur, profil antérieur à la mesure, inscription, compte
interne, utilisateur anonyme d'une autre application) et `scripts/guest-ranking-browser.mjs`
(Q6 → « Continuer à jouer » → Q7 sans compte, reprise, hors ligne).

## 2. Aucun automate dans les profils temporaires

- Le jeu n'ouvre jamais de session invitée dans un navigateur piloté
  (`navigator.webdriver`, `automatedBrowser()`).
- Les tests Playwright passent tous par `scripts/playwright-isolation.mjs`, qui bloque l'hôte
  de production comme `cdp-client.mjs` le fait pour les suites CDP, et échoue si une réponse
  en est tout de même arrivée. `scripts/browser-isolation-1503-tests.mjs` refuse un nouveau
  test qui s'en passerait.
- Les profils déjà créés ne sont ni supprimés ni modifiés. Le cockpit les écarte par défaut
  comme « test automatique probable » et affiche combien : une seule tentative, hors
  première quête, sans victoire, invitation, rattachement ni journal d'appareil, plus d'une
  heure après sa création. C'est un indice : un bouton les réaffiche.

## 3. Ce que l'appareil retient

Une clé locale, `lumenJourneyV1`, pour un invité seulement (rien en QA, avec un compte,
en rejouant l'apprentissage ou après opposition) :

- **parcours** : provenance (liste fermée, jamais l'adresse), premier affichage, première
  tentative, dernier écran, dernière action par catégorie, dernier signal, plateforme,
  version, victoires en attente et échecs d'envoi, dernière erreur par catégorie, jours de
  jeu (Paris) ;
- **par tentative** : quête, nouvelle / rejouée / défi, départ, issue (`open`, `won`,
  `abandoned`, `replaced`), temps actif (pauses et arrière-plan exclus), indices,
  vérifications, aides guidées, réinitialisations, présence d'une erreur, passages en
  arrière-plan, retours, dernier écran, dernière action, erreur technique.

Le moteur de jeu ne retient que la **première** erreur d'une tentative : on mesure sa
présence, pas un nombre d'erreurs ; les aides guidées, elles, sont comptées.

Un geste ne modifie que la mémoire. Le stockage est écrit au départ, à la fin, au départ en
arrière-plan, au retour et sur une erreur. Un seul appel, `lumen_guest_journey_sync`, part
quand l'application est quittée ou quelques secondes après la fin d'une tentative, s'il
existe déjà une session invitée : la mesure n'en ouvre jamais. Au plus 30 tentatives gardées,
10 par appel, 60 appels par page. Un échec attend l'occasion suivante, sans boucle ni message,
et n'atteint jamais le jeu.

## 4. Ce que le serveur garde

`lumen_commands.guest_journeys` (une ligne par invité) et `lumen_commands.guest_attempts` (une
ligne par tentative, 400 au plus). L'identifiant est `auth.uid()` d'une session anonyme. Chaque
ligne porte une révision : un renvoi, un appel en retard ou dans le désordre ne compte jamais
deux fois, et une tentative close ne se rouvre pas. Les heures sont corrigées de l'écart entre
l'horloge de l'appareil et celle du serveur. Une valeur hors des listes fait refuser l'appel
entier (`22023`) ; un compte est ignoré.

## 5. Cause d'un arrêt

Une cause n'est affirmée que si elle a été observée, dans cet ordre :

1. **réussie** : reçu du serveur ;
2. **réussie sur l'appareil, non confirmée** ;
3. **abandon confirmé** : le joueur a validé « Abandonner » ;
4. **quittée pour une autre partie** ;
5. **en cours** : vue il y a moins de 30 minutes ;
6. **erreur technique sans action ensuite** : erreur du jeu ou du stockage, et aucune action
   après elle. Une panne d'envoi n'entre jamais ici : elle est montrée à part ;
7. **interrompue** : dernier signal en arrière-plan, jamais revenue ;
8. **cause inconnue** : tout le reste, dont tout ce qui précède la mesure.

L'absence d'événement n'est jamais un abandon.

## 6. Lecture

Capacité `analytics_cockpit`, comptes internes et automates probables exclus par défaut et
comptés à part, dates de Paris, 30 jours au plus (un invité rattaché est effacé 30 jours
après, #1294).

- `lumen_admin_guest_journeys_1504(p_days 1–30, p_include_internal, p_include_suspect)` :
  synthèse, tunnel par quête et 200 derniers profils actifs. Le client range les quêtes dans
  l'ordre du catalogue.
- `lumen_admin_guest_journey_1504(p_guest)` : la chronologie d'un profil. L'identifiant du
  compte rattaché n'est jamais renvoyé.
- **Dénominateurs** : une personne compte une fois par quête, comme invitée puis avec son
  compte à partir du rattachement ; les parties antérieures d'un compte existant sont hors du
  parcours. Décrochage = profils sans activité depuis 24 h dont cette quête est la dernière
  connue, sur ceux qui l'ont commencée. J+1 et J+7 ne comptent que les cohortes dont la
  journée est écoulée. Aucun pourcentage sous 10 profils.

## 7. Limites

- Un jeu ouvert sans commencer de quête n'a pas de profil temporaire : il reste invisible.
- L'arrêt brutal du navigateur au premier plan ne laisse pas de signal : cause inconnue.
- Le dernier appel en quittant peut ne pas partir ; il part au retour suivant, s'il y en a un.
- Effacer les données du navigateur crée un nouveau profil : deux parcours pour une personne.
- La partie invitée d'un testeur sans compte interne ne peut pas être reconnue.
- Les fermetures d'un onglet et d'une application se lisent pareil : « interrompue ».

## 8. Opposition, effacement, conservation, point ouvert

- **Opposition** : la case « Mesure d'audience » et le signal Global Privacy Control arrêtent
  la collecte et effacent ce que l'appareil retient.
- **Effacement / export** : les deux tables sont dans `lumen_privacy.policy()`
  (`policy_before_guest_journeys_1504`), supprimées en cascade avec l'identité invitée.
- **Conservation** : 13 mois au plus ; en pratique 90 jours d'inactivité ou 30 jours après
  rattachement (purge #1294).
- **Point ouvert (propriétaire)** : la lecture d'un parcours profil par profil dépasse la
  statistique agrégée sur laquelle repose l'exemption de consentement (#1251 §6). À valider
  avant la mise en production. À défaut, garder la synthèse et le tunnel, et retirer la
  chronologie et la liste.

## 9. Vérification

- SQL : `scripts/fixtures/guest-journeys-1504.sql` (canonical-ledger, migration rejouée deux
  fois).
- Node : `scripts/guest-journey-1504-tests.mjs`, `scripts/browser-isolation-1503-tests.mjs`.
- Chromium : `scripts/guest-ranking-browser.mjs`, `scripts/cockpit-central-browser-tests.mjs`.

### Recette manuelle (web, puis application Android)

1. Navigation privée (Android : application sans compte connecté). Ouvrir le jeu, gagner la
   quête 1, demander un indice en quête 2, puis passer sur une autre application.
2. Cockpit › Business › Parcours invités : le profil le plus récent indique quête 2, un
   indice, son temps actif et la bonne plateforme. Il est « en cours » pendant 30 minutes, puis
   « interrompue ».
3. Revenir au jeu, abandonner la quête 2 en confirmant : l'état devient « abandon confirmé ».
4. Couper le réseau, gagner une quête, quitter, rétablir le réseau, rouvrir : la victoire
   apparaît une seule fois.
5. Aller jusqu'à la quête 6, choisir « Continuer à jouer » : la quête 7 s'ouvre sans compte, et
   l'invitation figure dans la chronologie.
6. Créer un compte : la progression est conservée, le profil est « rattaché à un nouveau
   compte » et compte toujours pour une personne.
7. Décocher « Mesure d'audience », jouer, quitter : plus rien ne s'ajoute au profil.
8. Le lendemain du contrôle WebKit de nuit : aucun nouveau profil parti de la quête 4.

## 10. Retour arrière

Supprimer les trois fonctions publiques : le client cesse d'envoyer pour la page en cours et le
jeu continue. Les tables peuvent rester ; la garde anti-automate est indépendante.
