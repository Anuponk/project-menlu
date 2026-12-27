# Défi du jour — audit, modèle et contrats (Lot 3, #882 / EPIC #881)

Source de vérité produit : [#882](https://github.com/Anuponk/lumen/issues/882).
Base auditée : `main` @ `59c99014` (Lot 2 en production, `1.11.1+702`).
Ce document fixe les choix techniques de la PR A (moteur quotidien et contrats
serveur). L'expérience joueur et le thème (PR B), puis le bilan et la mesure
(PR C), s'appuient sur ces contrats sans en créer d'autres.

## 1. Audit : besoin → existant → réutilisation → nouveau

| Besoin | Existant | Réutilisé tel quel | Adapté | Nouveau |
|---|---|---|---|---|
| Date du jour Europe/Paris, DST | `lumen_get_server_day()` (#752), `daily_progress` = **série d'activité**, pas une grille commune | Horloge serveur `now() at time zone 'Europe/Paris'` | — | Bornes d'ouverture/clôture par jour civil (23 h/25 h aux changements d'heure) |
| Grille commune immuable | Catalogue canonique, révisions de grille 0/1/2 (`canonicalQuestAtGridRevision`) | Moteur de grille, résolution par révision | — | Calendrier déterministe `content/generated/daily-schedule.json` + table `daily_puzzles` |
| Grille d'aventure payante jouable | Mode isolé des défis (#18, #883) | Isolation : aucune mutation de campagne ni de droit | Mode quotidien (PR B) | — |
| Tentative unique, reprise | Moteur de tentative (reset conserve le chrono, #851), reprise #888 (temps serveur) | `attempt-engine`, plan de reprise #888 | Initialisation du chrono au temps serveur écoulé | Ligne `daily_runs` unique par compte et par jour |
| Temps officiel et pénalités | `lumen_commands.official_time` (#638), `rankedTime` client | Formule identique (indice 15 s, vérification et contrôle guidé 5 s) | — | — |
| Classement général | Classements par grille #638 (`ranking_scores`, opération + reçu de victoire de campagne, échos virtuels) | Adhésion et pseudonyme (`ranking_members`, adhésion automatique depuis le 11/11 avec désinscription) | **Pas** les reçus de campagne (une partie quotidienne n'est pas une victoire de campagne) ni les échos virtuels (interdits ici) | Requête de classement sur `daily_runs` |
| Classement entre amis | Amitiés #35 (`social_friend_edges`, état `friends`) | Arêtes acceptées | — | Même requête filtrée (même ligne de résultat) |
| Bilan de la semaine stable | — | — | — | Instantanés `daily_standings` figés à la clôture |
| Activation maîtrisée | `lumen_commands.feature_flags` (#752), capacités `lumen.internal_capabilities` | Drapeau `daily_challenge` (désactivé par défaut) | — | Capacité `daily_preview` (test admin/QA) |
| Effacement de compte | `lumen_privacy.policy()` + `install_guards()` | Même schéma d'enregistrement que #729/#796/#35 | — | 4 tables enregistrées |
| Mesure | #708 (`trackLumenEvent`, collecte publique désactivée) | Dispositif existant | — | Événements de la PR C uniquement |

Aucun nouveau moteur de grille, de classement, d'amitié ou de chronomètre.

Écran de quête (#1049, retiré au lot 3 de #1115) : le bandeau V1 `#dailyQuestBanner` sous les actions de la grille a disparu avec l'interface V1. En V2, le Défi du jour s'atteint par l'onglet Défis, dont la pastille (D29) lit le même `lumen_daily_today` mémorisé et le même état « déjà joué ». Aucune requête n'est ajoutée.

Découverte (#1003) : depuis l'activation du drapeau `daily_challenge`, le client
lit `lumen_daily_today` pour tous les joueurs, invités compris, et le serveur
décide (drapeau ou capacité `daily_preview`). La réponse est mémorisée pour la
journée : jusqu'à `closes_at` quand le défi est ouvert, 6 h sinon, avec une
seule relecture après connexion tant qu'il est fermé (un compte d'aperçu peut
l'ouvrir). Une seule lecture alimente la pastille d'en-tête, « Mes quêtes » dans
Mon ciel et le menu Social. #1115 lot 7 : la pastille V1 `#dailyChip` est retirée ; son état
(`dailyEntry`) alimente la pastille de l’onglet Défis (D29). Historique : la pastille occupait la ligne d'en-tête
existante (aucune ligne ajoutée, grille inchangée, trophée seul sous 430 px). #1013 :
elle suit la charte monochrome des icônes d'en-tête (pictogramme SVG, sans jaune
permanent) ; seul un petit point cyan signale un défi encore à jouer. Son
état « fait » est local (`lumenDailyDoneV1`, écrit à l'affichage du résultat
officiel ou d'un envoi en attente) : il n'ajoute aucun appel et ne change aucune
règle, l'écran du défi restant seul juge de la tentative unique. #898 : « Mes quêtes » dans Mon ciel et le menu Social (qui en reprend le texte) affichent le même état « déjà joué, voir le classement ». Un lien
explicite et une tentative déjà en attente gardent leurs chemins existants.
Jouer V2 (#1081) : l'accueil Jouer lit le même état (aucun appel). Deux marques
locales s'y ajoutent, par jour et par compte : `lumenDailyStartedV1` (début officiel
accepté par le serveur ou tentative « started » lue par l'intro) affiche « Reprendre
le défi », et `lumenDailyRankV1` garde le rang du classement général affiché avec le
résultat. Le serveur reste seul juge : les boutons passent par l'intro et l'écran de
résultat existants, et « Voir ma semaine » ouvre l'écran hebdomadaire sans essai.

#1015 (performance, recette du 24/11 : 5 à 6 s par sens sur Android) : l'entrée et
la sortie rechargeaient la page, donc relançaient toute l'hydratation cloud (session,
profil, droits, capacités : 4 à 5 RPC de 1 à 2,5 s chacun sur mobile). Depuis le 24/11,
la pastille, « Mes quêtes » et Social ouvrent le défi **dans la page** (`pushState`
`?daily=1`), en réutilisant la session et le profil déjà vérifiés et la réponse
« défi ouvert » transmise par le relais explicite (`lumenDailyTodayV1` /
`lumenDailyHandoffV1`, 30 s, consommé une fois). L'écran du défi s'affiche
immédiatement avec « Chargement… » pendant la seule lecture du classement.

#1034 (recettes du 3/12) : cet écran n'apparaît jamais une fraction de seconde. Dès
qu'il est montré à un joueur connecté (rappel, lien ou ouverture depuis Défis), il reste
environ 2,5 s, sans « Chargement… » ni bouton de retour ; un appui dessus passe à la
suite (grille, ou résultat si le défi était déjà joué ailleurs). Seul le temps où il est
réellement vu compte : page au premier plan et rien affiché par-dessus (écran
d'ouverture, autre écran). Sur un appareil qui sait déjà le défi du jour joué
(`lumenDailyDoneV1`), il n'est pas affiché du tout : on arrive directement au
résultat. Rien ne commence pendant ce temps (la tentative
officielle débute toujours au premier geste). Les notifications portent la pastille monochrome
`/src/ui/notification-badge.png` (le « L » de Lumen), au lieu du logo du navigateur.
Le programme d'arrière-plan qui affiche le rappel (`daily-push-worker.js`, portée
`/src/ui/notifications/`) ne voit passer aucune navigation : sans demande explicite, un
appareil déjà abonné gardait l'ancienne version (logo du navigateur) bien après une
livraison. Chaque visite d'un compte connecté demande donc sa mise à jour une fois
(`registration.update()`, une requête conditionnelle).
« Mon ciel » (fin du défi), « Quitter » (intro) et le retour Android en sortent aussi
sans rechargement : état du défi effacé, quête de campagne rétablie comme au
démarrage (`restoreCanonicalCampaignAttempt`, `resumeHydratedCampaignSelection`),
aucun RPC. La tentative du défi partage toujours l'emplacement unique de la tentative
active, exactement comme avant. Le rechargement reste le chemin de secours (déjà dans
un défi, changement de jour serveur au `begin`, retour avant vers `?daily=1`).
Mesure (RPC simulés à 1,5 s, médiane des appareils #948) : entrée 3,5 → 1,5 s,
sortie 0,55 → 0,006 s, sans le redémarrage de page qui s'y ajoutait sur mobile.

Hors ligne (recette du 24/11, `ERR_FAILED` sur `/?daily=1`) : le service worker
sert la coque publique en cache pour une navigation vers `/` ne portant **que** les
indicateurs d'affichage `daily`, `training` ou `sky` (valeur `1`) ; ces adresses ne
sont jamais mises en cache, et tout autre paramètre (retour d'authentification,
invitation) ne retombe jamais sur la coque. Les lectures du défi (jour, classement)
restent des appels serveur : hors ligne, le jeu s'ouvre au lieu d'une page d'erreur
du navigateur, et le défi affiche son message d'indisponibilité existant.

| Objet | Rôle | Propriétaire / effacement |
|---|---|---|
| `lumen_commands.daily_puzzles(day, quest_id, grid_revision, source)` | Grille du jour, immuable dès l'ouverture | Règle (`retain-rule`) |
| `lumen_commands.daily_runs(user_id, day, operation_id, quest_id, grid_revision, started_at, status, seconds, hint, verify, guided, score, finished_at)` | **La** tentative officielle : clé primaire `(user_id, day)` | Joueur (`delete`) |
| `lumen_commands.daily_standings(user_id, day, general_rank, general_total, friends_rank, friends_total)` | Rang figé à la clôture, pour un bilan stable | Joueur (`delete`) |
| `lumen_commands.daily_finalized(day, finalized_at)` | Marque de finalisation | Règle (`retain-rule`) |

RLS active partout, aucun droit direct ; accès uniquement par RPC
`SECURITY DEFINER` avec `search_path=''`.

## 3. Règles serveur

- **Jour** : `day = (now() at time zone 'Europe/Paris')::date`. Ouverture
  `day 00:00 Europe/Paris`, clôture `day+1 00:00 Europe/Paris` (jours de 23 h ou
  25 h aux changements d'heure).
- **Commencer** (`lumen_daily_begin`) : compte connecté avec pseudonyme, pendant
  la journée, en ligne. Crée la ligne `(user_id, day)` avec `started_at` serveur ;
  un second appel (rechargement, autre appareil, requête simultanée) renvoie **la
  même ligne** et le même `started_at`. Le client reprend au temps serveur écoulé
  si sa tentative locale n'existe pas (#888). Hors ligne : aucune tentative
  classée ne peut commencer ; l'entraînement reste possible. Le jour de la
  tentative est celui du serveur **au moment de l'appel** : si la réponse
  porte un autre `day` que la grille chargée (introduction restée ouverte
  pendant le passage de minuit Paris), le client recharge le mode sur le jour
  serveur et reprend cette tentative au temps serveur écoulé ; il ne joue
  jamais la grille de la veille contre la tentative du jour.
- **Terminer** (`lumen_daily_finish`) : une seule fois, même identifiant
  d'opération. Le temps déclaré est borné par le temps serveur écoulé depuis
  `started_at` (+5 s). Le score est calculé par `official_time`. Une deuxième
  soumission renvoie le résultat déjà figé sans le modifier. Délai maximal :
  6 h après le début ; au-delà, la tentative est close sans classement.
- **Abandon** : statut `abandoned`, jamais classé, définitif pour le jour.
- **Entraînement** : toute partie après la tentative officielle reste
  **locale et non classée** ; aucun appel serveur ne peut modifier le résultat.
- **Cooldown #889** : non appliqué (la règle « une tentative par jour » le remplace).
- **Classements** (`lumen_daily_board`) : une seule source (`daily_runs` terminées).
  Général = joueurs participant au classement (`ranking_members.participating`)
  + soi-même ; Amis = soi-même + amis acceptés participants. Rang
  `rank() over (order by score)` : égalités au même rang, ordre d'affichage
  déterministe. Réponse : participants réels, top 3, position personnelle,
  pseudonymes publics et temps seulement (ni email, ni UUID).
- **Finalisation** : à la première lecture après `clôture + 6 h`, les rangs
  général et amis de chaque participant sont figés dans `daily_standings`. Un
  changement d'amitié, une désinscription ou un effacement ultérieur ne modifie
  pas un bilan passé.
- **Semaine** (`lumen_daily_week`) : lundi→dimanche Europe/Paris contenant la
  date demandée ; pour chaque jour, ma tentative et mes rangs (figés si
  finalisés, sinon « provisoires »). Aucun jour manqué n'est pénalisé.
- **Activation** : drapeau `daily_challenge` à `false`. Tant qu'il est faux,
  seuls les comptes ayant la capacité `daily_preview` ou `analytics_cockpit`
  peuvent jouer en classé ou consulter les classements (recette). La
  prévisualisation et le remplacement d'une grille future (sans tentative) sont
  réservés à ces comptes.

### Tentative invitée depuis un lien daté

L’arrivée marketing ouvre la grille commune et le premier geste initialise la
tentative. Le navigateur conserve une clé aléatoire de 256 bits par jour. Le
serveur ne stocke que son empreinte et réserve la première tentative pour
cette clé et cette date de Paris. Les événements ordonnés et rejouables figent
les suspensions et les aides. La victoire est vérifiée contre l’empreinte
privée de la solution canonique de la grille et de sa révision. Le serveur
mesure le temps actif et applique la formule existante (indice 15 s,
vérification et contrôle guidé 5 s). Un échec de transport avant la réservation
ou pendant une aide ou une suspension peut rendre le score inéligible.

La création de compte et la connexion restent facultatives. Le navigateur
stocke le reçu et l’intention de le rattacher avant d’ouvrir le formulaire.
Pour une nouvelle inscription via un lien LUMEN, la fonction d’email associe
le reçu au compte que Supabase vient de préparer. Le lien de confirmation ne
contient que le jour du défi en plus de son jeton Auth habituel. L’adresse
confirmée et le pseudonyme sont vérifiés avant le rattachement. La connexion
existante et le retour OAuth utilisent le reçu conservé sur la même origine
et dans le même espace de stockage navigateur.

L’acceptation utilise le verrou de tentative existant pour le compte et le
verrou de finalisation pour le jour. Elle insère une seule ligne dans
`daily_runs`. Une tentative de compte, même démarrée ou abandonnée, conserve
sa priorité. Le premier rattachement attribue le reçu au compte. Le même
compte peut rejouer la demande et obtient le résultat original. La victoire
peut être finalisée dans les six heures qui suivent le départ. Le rattachement
reste ouvert jusqu’au gel du classement, à 06h00 heure de Paris le lendemain.
Une confirmation plus tardive conserve l’état de victoire local et ne crée
pas de ligne classée.

La clé limite à une tentative par partition navigateur, avec verrou local
entre onglets. Un nouvel appareil ou l’effacement des données du navigateur
peut créer une autre identité anonyme. LUMEN ne collecte aucune empreinte
d’appareil. La vérification de la solution et des aides demandées dans
l’interface ne mesure pas un conseil reçu en dehors de LUMEN. Le temps serveur
inclut le transport entre les événements de départ, pause, reprise et fin.

Le drapeau `daily_guest` est désactivé par la migration. La qualification
nécessite une affectation privée avec vérificateur. Le coût d’une victoire sans
aide est de deux RPC invités puis, après accord et connexion, un rattachement
et une lecture du classement. Une inscription ajoute un appel de liaison
depuis la fonction d’email. Les pauses, reprises et aides ajoutent chacune un
petit RPC borné à la tentative. Une ligne temporaire est conservée pour le
jour courant et le précédent et supprimée par un passage SQL quotidien.
L’effacement d’un compte supprime les reçus qui lui sont liés. Aucun sondage
réseau, aucun profil complet ajouté au parcours et aucune écriture dans les
inventaires, achats, portefeuilles ou progressions.

## 4. Calendrier des grilles

`node scripts/daily-schedule.mjs` génère un calendrier **append-only** depuis le
lundi 23/11/2026 : pool = quêtes canoniques « Intermédiaire » ou « Avancé »
(7×7 et 8×8, ordinal > 11), permutation déterministe par empreinte SHA-256,
aucune répétition avant épuisement du pool (294 grilles), jamais deux jours de
suite dans la même constellation. Chaque entrée fige `(questId, gridRevision)`. Il
couvre 3 692 jours, du 23/11/2026 au **31/12/2036** (#1353 : le premier calendrier
s'arrêtait au 28/11/2027) ; les jours déjà publiés et les grilles imposées
(`source='override'`) ne changent pas.
`--check` refuse toute modification d'un jour déjà publié. La migration copie ce
calendrier dans `daily_puzzles`.

## 5. Limites anti-triche (documentées, non résolues)

- Le temps actif et le nombre d'aides restent déclarés par le client. Le serveur
  borne le temps : jamais négatif, jamais plus long que le temps écoulé depuis
  son propre `started_at` + 5 s. Un client modifié peut donc annoncer un temps
  plus court que la réalité (les pauses légitimes rendent la durée active
  invérifiable). La solution n'est pas vérifiée par le serveur, qui ne connaît
  pas les solutions.
- Un compte peut être recréé ; un joueur peut voir la grille avant de commencer
  (en entraînement invité). Le classement reste ludique et non doté.

## 6. Points à arbitrer avant activation publique

1. **Visibilité générale** : le défi du jour réutilise l'adhésion automatique
   des classements (#638, désinscription possible). Confirmer qu'elle couvre
   aussi le classement quotidien, et l'information affichée au joueur.
2. **Mineurs** : règle d'âge ou d'exclusion du classement général.
3. **Désinscrits dans « Mes amis »** : implémentation prudente = exclus partout
   (sauf de leur propre vue). Confirmer.
4. **Bande de difficulté** : « Intermédiaire + Avancé » proposée.
5. **Date de première ouverture** (le calendrier commence au 23/11/2026).

## 6 bis. Parcours joueur et thème (PR B)

- **V2 (04/12/2026)** : « Mes quêtes » n'existe plus. Les entrées sont la carte
  « Défi du jour » de Jouer et Compétition → Défis (voir « Compétition V2 »). Le
  point suivant décrit l'entrée d'origine.
- **Entrée** : « Défi du jour » (pictogramme trophée monochrome, #1013) dans « Mes quêtes » (Mon ciel), visible
  seulement si `lumen_daily_today` répond `enabled` ; date et temps restant.
  Le lien `/?daily=1` ouvre le mode (rechargement, comme les liens de défi).
- **Isolation** : une partie quotidienne est une partie de défi isolée
  (`socialChallenge` avec `daily:true`) et hérite de tous les garde-fous de
  #18 : aucune écriture de campagne, aucun classement #638, aucun badge, aucun
  apprentissage, aucune requalification. Seuls l'introduction, la soumission
  (`lumen_daily_*`) et l'horloge (temps officiel avec pénalités) diffèrent.
  La grille est la révision figée du jour, jouable gratuitement même si elle
  vient d'une aventure non achetée.
- **Introduction** : date, temps restant, une seule ligne « 1 seul essai · Même grille pour tous » (#1076, 28/11/2026 : les trois puces de règles sont retirées ; règles, reprise et pénalités inchangées).
  Invité ou joueur sans pseudonyme : explication et entraînement non classé
  uniquement. Compte : « Relever le défi » (ou « Reprendre ma tentative » ;
  autre appareil = chrono au temps serveur écoulé ; minuit franchi pendant
  l'introduction = rechargement sur la grille du nouveau jour). Pas d'entraînement avant la
  tentative officielle pour un compte (la grille ne doit pas être révélée).
- **Résultat** : temps officiel, onglets « Général / Mes amis » (top 3, égalités,
  ma position, participants réels, états vides), zone de hauteur réservée,
  « Mon ciel » action principale (ouvre réellement Mon ciel via le paramètre
  à usage unique `?sky=1`, #1013), « S'entraîner (non classé) », prochain défi
  annoncé. Pas de partage propre au Défi du jour : le même défi est accessible à
  tous (#1013) ; le partage global de Lumen et les autres partages restent. Déjà joué : résultat
  figé, jamais de seconde tentative.
- **Hors ligne** : une tentative classée commence en ligne ; si l'envoi final
  échoue, le résultat est conservé sur l'appareil (`lumenDailyPendingV1`) et
  renvoyé au retour de la connexion ou par « Réessayer l'envoi » (même
  opération, résultat serveur immuable, jamais doublé).
- **Thème** : fond nocturne bleu/violet avec étoiles statiques, bandeau or
  « Défi du jour · date · 1 tentative officielle · fin dans … », cadre doré de la
  grille, accent or ; cases, Gardiens, territoires, marques et aides inchangés
  (vérifié par les styles calculés). Aucune animation ; l'indicateur de Maîtrise
  est masqué (aucun badge dans ce mode).
- **Captures** : `docs/validation/daily-compare-{campaign,daily,result}-{390,1440}.png`.

The existing header button, Mon ciel and Social show the same daily status.
The campaign refreshes discovery after the server's closing time while visible,
on foreground return, and on reconnection. A valid daily response is shared
across these triggers. Discovery leaves the current board and attempt in place.
The golden banner and introduction belong to the challenge screen, which opens
through its existing entries or a direct link.

## 6 ter. Bilan de la semaine et mesure (PR C)

- **« Ta semaine dans les étoiles »** : modale ouverte depuis le résultat
  (« Ma semaine ») ou depuis « Ma semaine ✦ » sous l'entrée *Mes quêtes*
  (comptes connectés uniquement). Source unique : `lumen_daily_week`, résumée
  par la fonction pure `summarizeWeek` (`src/campaign/daily-week.js`).
- **Contenu** : calendrier L M M J V S D (réussi ✓, podium ★, abandonné ✕, en
  cours …, non joué ·, à venir vide ; jour encore provisoire en pointillé),
  participations X/7 (réussis, abandonnés et en cours), meilleur rang général
  (avec total), meilleur rang entre amis (seulement si au moins 2 classés),
  podiums (rang général ≤ 3), premières places entre amis (`friends_total ≥ 2`),
  meilleur temps officiel, faits marquants par jour. Un jour sans rang général
  (désinscription #638) n'invente aucun rang.
- **Provisoire / figé** : « Classements provisoires » tant qu'un jour joué
  n'est pas finalisé (fin du jour + 6 h) ; « Semaine terminée : classements
  figés » quand les 7 jours sont finalisés.
- **Historique (#1015)** : chaque jour ouvert de « Ma semaine » est un bouton ;
  il affiche à la place des statistiques le classement de ce jour (podium,
  « Ta position », temps officiel, participants, onglets Général / Mes amis) via
  `lumen_daily_board(p_day)`, en lecture seule. Une lecture par appui explicite ;
  un classement figé (`final`) est gardé pour la session et jamais relu. Les
  classements hebdomadaires définitifs sont accessibles par « Classement de la
  semaine ». Avant la clôture, ce bouton indique que le classement est en attente.
- **Navigation** : semaines passées jusqu'à la première semaine du calendrier
  (`DAILY_SCHEDULE_START`), jamais au-delà de la semaine courante.
- **Mesure** : aucun nouvel événement ni nouvelle collecte. La collecte reste
  soumise à `analyticsAllowed()` (désactivée au lancement familial). Les
  tentatives réutilisent `attempt_started` / `attempt_completed` /
  `attempt_abandoned` (`attempt_mode=challenge`) avec `daily_day` et
  `daily_training`. Les vues réutilisent l'enveloppe existante `app_opened`
  avec `surface=daily` et `daily_action` ∈ `opened`, `board_viewed`
  (`board_scope` général/amis, `board_final`) et `week_viewed`
  (`week_offset`, `week_participations`, `week_frozen`, `source`), sans
  `acquisition_channel`, donc hors tunnel d'acquisition.
- **Captures** : `docs/validation/daily-week-{390,1440}.png`.

## 6 quater. Classement à points et récapitulatifs (#1015)

Le barème validé le 24/11/2026 attribue 10, 8 et 6 points aux trois premières
places quotidiennes, 4 aux places 4–10, puis 2 à tout autre défi réussi.
Les égalités de rang donnent les mêmes points. Abandon et absence donnent zéro.
**Depuis la semaine du 30 novembre 2026, ce barème à points est remplacé par la
semaine au chrono** (voir « Semaine au chrono, rattrapage Premium et clôture »). Il
ne décrit plus que les semaines historiques.

Le classement hebdomadaire départage par points, nombre de défis réussis puis
somme des temps officiels. Les égalités sur ces trois critères partagent un rang.
La semaine suit le lundi au dimanche de Paris et attend la finalisation des sept
jours, donc lundi à 6 h au plus tôt. Le meilleur temps est également conservé.

`lumen_daily_week_board` matérialise une fois les résultats depuis
`daily_standings` et `daily_runs`, sous verrou transactionnel. Les consultations
suivantes lisent les agrégats. Le classement amis reprend les mêmes points et
fige le groupe d'amis et ses rangs à la clôture. Les pseudonymes viennent des
profils actuels et une désinscription du classement masque le joueur. Un
effacement supprime aussi ses lignes dans les groupes d'amis sans renuméroter
les autres rangs. Les tables restent privées, avec RLS et aucun droit direct.

`lumen_daily_recap` réserve atomiquement le dernier bilan pertinent du compte.
Il préfère une semaine clôturée et acquitte les jours inclus pour éviter une
suite de fenêtres au retour d'une absence. Le filigrane appartient au compte,
indépendamment des appareils. Un résultat reçu pendant que le joueur commence
une quête attend le retour à un ciel inactif dans la même session. Un changement
de compte invalide la réponse.

Depuis #1393, l'application lit le bilan dû sans le consommer
(`lumen_daily_recap_peek`). Elle l'acquitte une fois le bilan affiché, ou refusé
par l'écran (bilans du jour en V2, #1151), via `lumen_daily_recap_seen(kind, day)`.
L'acquittement ne marque que le bilan encore dû, du même type et du même jour : il
ne saute ni n'efface jamais un autre bilan. Une réponse perdue (page rechargée,
délai dépassé, changement de session) ne coûte donc qu'une nouvelle lecture, au plus
trois par compte, appareil et jour, sans minuterie. Un acquittement perdu peut faire
revenir le même bilan une fois de plus, jamais le faire disparaître sans affichage.
`lumen_daily_recap` garde son contrat historique (choisir et marquer vu d'un seul
geste) pour les applications déjà installées ; le client y revient si le serveur ne
connaît pas encore la lecture (PGRST202). Les trois fonctions partagent
`lumen_commands.daily_recap_next`, privée.

Le client tente une lecture au maximum par compte et jour de Paris dans chaque
session, uniquement en ligne, visible, avec profil vérifié et Mon ciel ouvert,
hors partie active et autre dialogue. Aucun sondage périodique n'est ajouté.
Le bilan présente podium, rang personnel, points et performances hebdomadaires,
avec accès au classement et fermeture clavier. L'étoile animée respecte le
réglage de mouvement réduit et le son réutilise la préférence du jeu. FR/EN/ES.

**V2 (#1151) : une seule interface de classement.** L'onglet Défis est le seul écran
de consultation des classements du jour et de la semaine (Général / Mes amis). En
V2, le seul pop-up de classement est le récap de clôture de la semaine (#1124) :
une fois après la clôture, podium, rang personnel si classé, croix et « Jouer le
défi du jour ». Un bilan `day` ou `week` lu pendant la semaine est réservé comme
avant, mais ne s'affiche plus (`setupDailyRecaps({accept})`). Les accès V2 qui
ouvraient l'ancienne consultation mènent à Défis, au bon jour ou à la bonne
semaine (`openChallengesAt`) : « Ma semaine » de l'accueil Jouer et de l'écran de
résultat, le résultat déjà joué (« Jouer le défi du jour » du récap, carte du
Défi), le résultat envoyé après une connexion intermittente. Consulter ne
démarre jamais de tentative. La V1 garde son comportement.

**V2 (#1152) : jour pas encore ouvert.** Dans Défis, un jour postérieur au jour
officiel de Paris affiche « Ce défi n’est pas encore ouvert. Reviens plus tard. »
et un seul bouton « Retour » (FR/EN/ES). Aucun classement ni tableau du jour n'est
demandé pour cette date et aucune tentative ne démarre. « Retour » rétablit la vue
affichée avant (jour ou « Ma semaine »), dans la même semaine et avec le même
filtre Général / Mes amis. « Réessayer » reste réservé à un échec de chargement
d'un jour disponible (`v2-week-chrono-browser-tests.mjs`, scénario 03b).

**V2 : récap du matin.** À la première ouverture de Lumen d'un jour de Paris, un
compte connecté voit un pop-up « Le défi d'hier » (`src/ui/daily-morning.js`) : son
résultat (temps et rang sur le nombre de classés, « Tu ne l'as pas terminé » ou, s'il n'a
pas joué, « Dommage, tu n'étais pas au classement hier. Tente ta chance aujourd'hui ! »), le podium général d'hier, puis le bandeau de rappel quotidien
(`#dailyPushOffer`, prêté par `dailyPushSettings.morningOffer`) et un seul bouton
« Jouer le défi du jour ». Il est affiché qu'il ait joué ou non. Avant 6 h (Paris),
le classement est marqué provisoire. Une journée sans podium ni partie du joueur
n'affiche que le rappel et « Jouer » ; sans rappel à proposer (déjà actif sur cet
appareil, non compatible, service indisponible), aucun pop-up. « Plus tard » masque
le bandeau pour ce jour seulement ; il est reproposé le lendemain. Les invités ne le
voient pas. Aucun pop-up si le défi du jour est déjà entamé ou terminé, sur cet
appareil (marques locales, sans lecture) ou sur un autre (`my_run` du jour).

Bornes Free-first : au plus deux lectures `lumen_daily_board` (aujourd'hui, puis
hier) et une lecture `lumen_daily_push_v1` par compte, appareil et jour de Paris ;
le jour vu est mémorisé dans `lumenDailyMorningV1:<compte>`. Aucune migration.
Même condition de ciel inactif que les bilans ; le lundi, le récap du matin passe
avant le pop-up de clôture, qui suit sa fermeture. Tests : `daily-morning-tests.mjs`
(planification, contenu FR/EN/ES, bandeau), `v2-morning-recap-browser-tests.mjs`
(360 × 640 et 390 × 844, sans défilement, puis le câblage réel du jeu). La recette
sur appareil reste à faire.

**Ciel inactif : seules les fenêtres affichées comptent (#1323).** Le 13 décembre
2026, le récap du matin n'apparaissait plus sur le téléphone du propriétaire.
Cause reproduite sur un profil de test (non constatée sur l'appareil lui-même) :
quand la quête en attente sous Mon ciel porte un défi bonus, son invite
« GO » (`#questStart`) reste sans attribut `hidden` ; la V2 la masque par le style.
La condition de ciel inactif la comptait comme une fenêtre ouverte : ni le récap du
matin ni la clôture du lundi ne pouvaient s'ouvrir tant que cette quête attendait,
sur tout appareil. La condition ignore désormais une fenêtre qui n'est pas
affichée. Une fenêtre réellement ouverte retient toujours le pop-up, sans aucune
lecture ; il s'ouvre au retour suivant sur Mon ciel ou au premier plan. Test :
`v2-morning-recap-browser-tests.mjs` rejoue le câblage réel sur un profil connecté
(quête bonus en attente, hier joué, non joué, non terminé, aujourd'hui entamé, une
fois par jour, ordre du lundi) ; il échoue sans le correctif.

**Premier toucher immédiat (17 décembre 2026).** La grille reste masquée jusqu'à ce que
le serveur ait ouvert la tentative officielle. `lumen_daily_begin` prenait 1,9 s en
moyenne et jusqu'à 7,6 s (144 appels en production) : `ranking_auto` réécrivait
l'inscription au classement à chaque début, ce qui réimportait tout l'historique de
campagne et recalculait les points du joueur. La migration
`20261217090000_daily_begin_fast.sql` ne réécrit plus un joueur déjà inscrit sous le même
pseudo (défi et rattrapage) ; les quêtes de campagne gardent l'import. Côté client, le
premier toucher affiche aussitôt « Ouverture de la grille… », les touchers suivants ne
lancent rien, et un appel en échec est repris une fois avec la même tentative. Règles,
chrono et classements inchangés. Tests : `daily-begin-fast.sql` (CI SQL) et scénario
`first-touch` de `daily-challenge-browser.mjs`. Application en production : accord
explicite du propriétaire.

**Lumen jamais fermé : une seule vérification (#1323, 17 décembre 2026).** Après une
nuit en arrière-plan, le récap pouvait manquer. Quatre causes reproduites avec une
horloge contrôlée (aucune constatée sur l'appareil lui-même) : une quête commencée puis
laissée pour Mon ciel reste en pause, et cette pause comptait comme une partie en cours,
y compris après un redémarrage ; une lecture échouée au réveil attendait 60 s (défi du
jour) ou n'était pas reprise (tableaux) ; fermer une fenêtre ouverte sur Mon ciel ne
relançait rien ; le lundi, la clôture pouvait être lue avant le défi du nouveau jour et
passer devant le récap.

`src/ui/daily-popups.js` porte désormais l'unique vérification, idempotente : démarrage,
retour au premier plan (`visibilitychange`, `pageshow`, `focus`, `online`), minuit à
Paris (minuteur du défi, recalculé à chaque retour), profil prêt, Mon ciel ouvert,
fenêtre fermée. Le défi du jour est d'abord actualisé s'il date de la veille, puis le
récap est réglé, puis seulement la clôture. Le jour est celui de Paris à l'horloge du
serveur. En V2, une quête **en pause** sous Mon ciel ne retient plus les pop-ups et n'est
pas modifiée ; une quête en cours sur la grille les retient jusqu'au retour sur Mon ciel,
sans aucune lecture. Un récap laissé ouvert la nuit cède la place à celui du nouveau
jour ; jamais de file de récaps en retard. Le jour n'est marqué vu qu'une fois le récap
affiché.

Bornes : mêmes deux lectures de tableau par compte, appareil et jour, et une lecture du
défi par jour. Après un échec seulement : reprises à 2, 8 et 30 s pour les tableaux, puis
repos de 5 min ou jusqu'au prochain retour ; 2, 8, 30, 60 puis 300 s pour le défi du jour
(60 s fixes auparavant). Une lecture sans réponse est abandonnée après 20 s. Une
interruption pendant les lectures garde le tableau 5 min, puis il est relu. Tests :
`daily-popups-tests.mjs`, `v2-recap-resume-browser-tests.mjs`.

La migration `20261126161419_daily_weekly_recaps_1015.sql` précède le client.
La CI SQL la rejoue deux fois, teste les égalités, la clôture, les lectures
répétées, le filigrane multi-appareils et l'effacement. Son application en
production et la recette physique des clôtures nécessitent leurs preuves propres.

## 6 quinquies. Publication sociale (#1056)

Le post Facebook de 08h00 (désactivé par défaut, voir [acquisition organique](marketing/ACQUISITION_ORGANIQUE.md)) invite au défi par `/?daily=1` avec des UTM. Son visuel montre la grille initiale du jour, avec ses territoires et sans aucun Gardien, sur décision du propriétaire du 27/11/2026. Risque accepté : un joueur peut étudier la grille avant de lancer son chrono, comme le permettait déjà l'entraînement invité (§5). Les règles officielles, la tentative, le classement et l'authentification ne changent pas.

## 7. Tests et retour arrière

- Navigateur : `daily-challenge-browser.mjs` (dans la suite de rejeu canonique) : mode désactivé, entrée Mon ciel, invité en entraînement, tentative officielle à 360/390/1440 px, grille figée et cases inchangées, cadre et bandeau visibles, deux classements, reprise sur autre appareil, introduction ouverte pendant le passage de minuit (rechargement sur le jour serveur), résultat figé puis entraînement, envoi différé hors ligne, bilan de la semaine (7 jours, provisoire, aucune donnée d'un autre joueur, aucune collecte `lumen_track_event`). `daily-view-tests.mjs` (rendu et client), `daily-week-tests.mjs` (résumé, navigation, partage, rendu).
- Node : `daily-challenge-tests.mjs` (jour Paris et changements d'heure, semaine,
  pool, calendrier append-only et reproductible, grille figée, contrat de la
  migration) ; `node scripts/daily-schedule.mjs --check`.
- SQL réel (CI `ledger-sql`, migration appliquée deux fois) :
  `fixtures/daily-challenge-882.sql` (désactivation par défaut, même grille,
  tentative unique et reprise, bornes de durée, pénalités, résultat immuable,
  égalités, top 3 et position, amis et désinscrits, absence d'écriture de
  campagne, jours de 23/25 h, finalisation stable, semaine, administration,
  droits, effacement) ; `daily-concurrency.py` (6 appareils simultanés, une
  tentative et un résultat) ; `fixtures/daily-rollback-882.sql` (répétition du
  retour arrière) ; `fixtures/supabase-default-anon-grants.sql` puis
  `20261122100000_daily_anon_revoke_882.sql` et `fixtures/daily-anon-revoke-882.sql`
  (privilèges par défaut de Supabase reproduits : seul `lumen_daily_today` reste
  appelable par un invité).
- **Retour arrière** (après retrait du client, et seulement si aucune migration
  ultérieure n'a renommé `lumen_privacy.policy()`) : supprimer les RPC et
  fonctions `daily_*`, restaurer `policy_before_daily_challenge` en `policy`,
  supprimer les quatre tables et le drapeau `daily_challenge`, puis relancer
  `lumen_privacy.review_erasure`. Le SQL exact est celui de
  `scripts/fixtures/daily-rollback-882.sql` (sans le `rollback` final).
- **Production** : aucune migration appliquée sans accord explicite ; le drapeau
  reste désactivé jusqu'à la validation des gates (§6 et #882). Recette manuelle,
  activation progressive, surveillance et critères de retour arrière :
  [DAILY_CHALLENGE_ROLLOUT.md](DAILY_CHALLENGE_ROLLOUT.md).

## Langue et affichage

L’entrée, l’introduction, le bandeau, le résultat, les deux classements, le bilan hebdomadaire lisent les catalogues FR/EN. Les dates, rangs et pluriels sont formatés dans la langue de l’application. Les pseudonymes et les classements restent ceux renvoyés par le serveur.

Le jour et la semaine suivent toujours le calendrier de Paris. Le changement de langue pendant la grille actualise le bandeau et conserve la tentative et son chrono. Les aides partagées avec la campagne suivent la couverture du [chantier multilingue](https://github.com/Anuponk/lumen/issues/754).

## Compétition V2 — #1081 / #1101 §8

L’onglet V2 « Compétition » contient Défis (par défaut) et Classements. Il réutilise
le défi, les résultats et Ma semaine existants. Consulter semaine, dates passées,
résultats ou classements ne lance pas de tentative. Le titre de la grille indique
« Défi du jour », le mode officiel/entraînement et la date, avec un repère violet.
V1, duel, badges, score, chrono et accès LUMEN Lab conservent leurs règles.

Pour V2 seulement, `daily-attempt-storage.js` adapte le stockage du moteur existant :
`lumenActiveAttemptV1:daily:<owner>:<day>:official|training|archive`. Le slot campagne
reste `lumenActiveAttemptV1` ; aucune migration ni copie de progression. Le compte
est capturé au démarrage, la clé accompagne le rechargement via `dailyScope=v2`
(sans octroyer d’accès bêta), et l’effacement local couvre le préfixe existant.
Une erreur de sauvegarde ne doit pas remplacer la campagne. Le rejeu Premium d’une
date passée passe par la même protection que le défi courant et l’entraînement.

Le RPC ajouté `lumen_competition_ranking` exige d’abord une session authentifiée
et la réponse vraie de l’autorité serveur existante `lumen_ux_v2_access()` :
interrupteur privé, capacité privée `ux_v2_preview` non expirée et compte non
anonyme. Une préférence V2 ou du `user_metadata` ne peut pas accorder ce droit.
La cohorte et les anciens RPC/V1 restent inchangés. Le nouveau RPC est en lecture seule, borné
à 50 lignes par page. Il expose uniquement pseudo, rang, position, score/points,
compteurs et indicateur personnel ; ni UUID ni profil privé. Il utilise les droits,
adhésions, amis acceptés et sources existantes. Les lignes de quête portent la
révision exacte ; elles ne proposent pas de filtre amis. Les Échos V1 restent dans
leur source V1 ; les listes et compteurs V2 ne contiennent que de vrais participants.
Le podium puis la première page sont ouverts dès l’entrée. La pagination permet
le dernier rang, sans doubler podium ou ligne personnelle. Les réponses tardives
restent liées au compte et à la vue/portée demandés. La semaine non finalisée reste
en attente ; aucune nouvelle finalisation ou règle de score n’est créée.

Coût : un appel borné à l’ouverture d’un tableau, puis un par page non mise en cache ;
cache des vues par compte et paramètres, résultat du jour conservé 30 s. Ma semaine
et la fiche de résultat gardent leurs lectures existantes et ajoutent une page bornée.
Pas de lecture par participant, pas de polling ni nouvelle requête par quête du ciel.
L’installation serveur additive du RPC doit précéder l’activation du client et être
vérifiée sur la base cible ; sa présence dans Git ne prouve pas son déploiement.

Pour une date finalisée, les rangs généraux figés et le rang personnel amis figé
restent ceux de `daily_standings`. Le reste du périmètre amis suit la source
existante (amis acceptés visibles du demandeur). Position de pagination et rang
ex æquo restent distincts : un retrait peut laisser un trou de rang historique.
Les compteurs du tableau V2 décrivent les participants encore visibles, sans
exposer les profils retirés ni réécrire leurs anciens résultats.

Depuis le lot 5 de #1115 (`20261201120000_competition_account_guard_1115`), les classements
ne dépendent plus de l’interrupteur `ux_v2_public` : tout compte connecté non anonyme les
lit, une session anonyme reste refusée (`42501`, même message qu’avant).

La recette serveur finale passe par PostgREST avec deux sessions de test existantes
(bêta et ordinaire) et l’accès anonyme, sans créer de compte ni modifier de droit.
`scripts/competition-postgrest-smoke.mjs --preflight` vérifie d’abord ces sessions et
l’autorité existante ; sans identités fournies il s’arrête avant toute requête.
Après installation de la seule migration corrective autorisée, le même script sans
option vérifie la lecture bêta, les refus sur les quatre périmètres et les pages
quête/aventure via `/rest/v1/rpc/lumen_competition_ranking`. Jetons exclusivement via
`LUMEN_BETA_TEST_ACCESS_TOKEN` et `LUMEN_ORDINARY_TEST_ACCESS_TOKEN` dans un environnement
sécurisé, jamais dans le chat, les arguments ou le dépôt. Les rapports ne contiennent
ni identifiant, pseudo, score, réponse brute ou jeton. Une absence de sessions adaptées
bloque cette preuve ; les fixtures SQL ne la remplacent pas.

## Classé dès le premier défi — #1324

Décision produit du 13 décembre 2026. Elle remplace, pour les semaines à venir, la
condition « tous les défis ouverts terminés » décrite dans la section #1101
ci-dessous ; tout le reste de cette section reste vrai. Migration
`20261213090000_daily_week_count_rank_1324.sql` (fonctions seulement, aucune table
ni colonne), fixture `scripts/fixtures/daily-week-count-rank-1324.sql` (étape
`ledger-sql` dédiée).

- **Règle** : un seul défi officiel terminé suffit pour avoir un rang. L'ordre est
  le nombre de défis officiels terminés (du plus grand au plus petit), puis la
  somme de leurs temps officiels, pénalités comprises (du plus petit au plus
  grand). Même nombre et même temps : même rang. Pas de retour au barème à points.
- **Ce qui compte** : un résultat officiel admissible par jour, rattrapage Premium
  compris, terminé avant lundi 0 h, heure de Paris. Un jour manqué, abandonné, en
  cours ou joué à l'entraînement n'ajoute rien ; sans aucun résultat, pas de rang.
- **Même règle en provisoire et en définitif**, pour Général comme pour Mes amis.
  Le classement du jour ne change pas.
- **Bascule à une frontière de semaine** : `daily_week_count_start()` vaut le lundi
  qui suit l'application de la migration et ne bouge plus lorsqu'elle est rejouée.
  La semaine en cours au moment de l'application et toutes les semaines déjà
  figées gardent la règle sous laquelle elles ont été jouées ; aucun rang publié
  n'est recalculé.
- **Semaine du 7 au 13 décembre 2026** : la première migration, appliquée le
  dimanche 13 décembre, avait installé le lundi 14. Le même jour, avant la clôture,
  le propriétaire a demandé que la règle vaille aussi pour la semaine en cours.
  `20261213120000_daily_week_count_from_dec7_1324.sql` avance le début au lundi
  7 décembre. Personne n'y perd de rang : les joueurs à 7/7, seuls classés jusque-là,
  restent devant dans le même ordre ; les autres joueurs ayant un résultat entrent
  derrière eux. La migration ne passe jamais par-dessus une semaine déjà figée
  sous l'ancienne règle : dans ce cas la date installée est conservée.
- **Contrat** : `lumen_daily_week` ajoute `ranking_rule` (`count` ou `all`, absent
  pour une semaine à points). La page de `lumen_competition_ranking` (`week`)
  ajoute `rule`, `required` et, par ligne, `completed` et `required`. Le podium de
  clôture porte `rule` et `completed`. Un client plus ancien ignore ces champs et
  affiche le temps cumulé seul, dans l'ordre du serveur.
- **Affichage** : chaque ligne indique « 6/7 · 9:30 » (défis terminés sur défis
  ouverts, puis temps cumulé), sur le podium, dans la liste, sur la ligne
  personnelle et dans le pop-up de clôture. La phrase sous le titre est « Plus de
  défis terminés d'abord. À nombre égal, le meilleur temps cumulé gagne. » Un
  joueur classé ne voit plus « Non classé pour l'instant » ; sans résultat, il lit
  « Termine un défi officiel pour entrer au classement. » Les coches, les croix et
  le rattrapage ne changent pas.
- **Tests** : fixture SQL (7/7 devant 6/7 quel que soit le temps, un seul résultat
  classé, zéro non classé, abandon et partie en cours, égalité exacte, pénalité,
  rattrapage, semaine partielle, Mes amis, deuxième page, clôture du lundi et gel
  rejoué, pop-up, semaine antérieure inchangée, droits et effacement) ;
  `daily-week-tests.mjs` ; `v2-week-chrono-browser-tests.mjs`, scénarios 03a et
  05b, en français, anglais et espagnol, à 390, 360 et 320 px. Début au 7 décembre :
  `daily-week-count-current-week-1324.sql` (date installée, 7/7 devant 6/7 devant
  1/7, semaine du 30 novembre inchangée, gel du lundi 14) et, dans la même étape
  `ledger-sql`, le contrôle qu'une semaine déjà figée garde sa règle.

## Semaine au chrono, rattrapage Premium et clôture — #1101

Référence : #1101, commentaire 7288338596, et maquettes validées « Ma semaine »
(révisée) et « La semaine est terminée ! ». Migration additive
`20261130120000_daily_week_chrono_catchup_1101.sql`, fixture
`scripts/fixtures/daily-week-chrono-1101.sql` (étape `ledger-sql` dédiée).

- **Semaine** : lundi → dimanche, heure de Paris. Clôture le lundi suivant à 0 h
  (`daily_week_closes_at` = clôture du défi du dimanche).
- **Classement** : somme des temps officiels (`daily_runs.score`, pénalités
  comprises), du plus petit au plus grand ; égalités au même rang. Il remplace le
  barème à points à partir de la semaine du 30 novembre 2026
  (`daily_week_chrono_start`).
- **Provisoire** : pendant la semaine, seuls les joueurs ayant terminé tous les défis
  déjà ouverts (aujourd'hui compris) figurent au classement, recalculé à chaque
  lecture, rattrapages compris. Mon espace affiche « N / M terminés » et les jours
  manquants tant que le joueur n'est pas classé.
- **Clôture** : seuls comptent les défis terminés (`finished_at`) avant lundi 0 h.
  Un défi du dimanche commencé tard reste jouable jusqu'à sa fenêtre de 6 h et
  compte pour le classement du jour. Terminé après minuit, il ne compte plus pour
  la semaine. À la première lecture après la clôture (`lumen_daily_week` ou le
  pop-up), `daily_week_chrono_finalize` fige les rangs (général et groupe d'amis)
  dans `daily_week_chrono_*`, une seule fois, sous verrou. Un rattrapage resté en
  cours à la clôture est clos sans classement.
- **Liste vide ou erreur** : `lumen_competition_ranking` (`week`) ne lève plus
  `ranking_not_final`. Une semaine au chrono renvoie toujours une page, provisoire
  ou définitive, et `participants = 0` affiche « Personne n'est encore classé ici ».
  Le message « La liste complète est indisponible » est réservé aux vraies erreurs
  (réseau, refus, réponse invalide). Cause du défaut de recette : la V2 lisait la
  semaine passée par ce RPC en lecture seule. Or la semaine n'était finalisée que
  par `lumen_daily_week_board`, que la V2 n'appelle pas. Sans finalisation, le RPC
  levait `ranking_not_final`.
- **Semaines historiques** (avant le 30 novembre 2026) : le classement à points
  déjà publié reste celui de `daily_week_standings`, inchangé et lu comme avant ;
  `lumen_daily_week` le finalise à la lecture s'il ne l'était pas. Aucune ligne
  historique n'est modifiée ni recalculée.
- **Classement du jour** : inchangé, filtre Mes amis compris. Un rattrapage n'y
  figure pas (`daily_runs.catchup`) : son temps compte pour la semaine, à la date
  du défi rattrapé, mais ne modifie ni le podium ni les rangs figés du jour.
- **Rattrapage** : Premium (ou aperçu QA Premium) seulement, imposé par le serveur.
  Il porte sur un jour passé de la semaine en cours, jamais entamé.
  `lumen_daily_catchup` lit la grille sans rien créer : une ouverture ne compte pas.
  `lumen_daily_catchup_begin` est appelé au premier geste et engage l'unique
  tentative officielle (même ligne `(user_id, day)` au rechargement). Après un
  abandon ou un jour déjà joué, aucun rattrapage n'est possible. Il faut terminer
  avant lundi 0 h (`lumen_daily_finish` clôt sinon la tentative sans classement).
  Un entraînement reste local et ne compte pas.
- **Ma semaine (V2)** : Défis s'ouvre sur le défi du jour, là où il se joue
  (1er décembre 2026 : les joueurs ne trouvaient plus le bouton quand l'écran
  s'ouvrait sur la semaine). « Classement de la semaine » est à un toucher, et
  « Ma semaine » depuis un résultat l'ouvre directement : Général, semaine en
  cours, mention « Provisoire ». Une coche verte marque un jour
  terminé, une croix rouge un jour manqué ou abandonné ; un jour à venir ou le jour
  en cours non joué n'a aucun symbole. Le choix semaine ou jour actualise le podium
  et la liste sur place. Sur un jour manqué rattrapable, Premium voit « Rattraper le
  défi » ; un compte gratuit voit « Rattrapable avec Premium » et « Découvrir
  Premium » (offre existante). Le titre de la période est court (« 7–13 déc. »)
  et les flèches sont des boutons carrés.
- **Pop-up de clôture** : le serveur propose `week_closure` jusqu'à ce qu'un
  appareil l'ait affiché, puis plus jamais pour ce compte
  (`daily_recap_seen.closure_monday`, tous appareils ; acquitté après affichage
  depuis #1393). Il porte sur la
  dernière semaine au chrono close où le joueur a terminé un défi. Il remplace le
  bilan à points de cette semaine et des jours inclus. Le pop-up présente le podium
  figé (temps cumulés), le rang personnel si le joueur est classé, une croix et un
  seul bouton « Jouer le défi du jour ». Une semaine sans podium affiche « Personne
  n'a terminé les sept défis cette semaine », sans résultat inventé. Correctif
  lié : `#successOverlay` (affiché par classe) bloquait en permanence la condition
  « ciel inactif ». Les bilans existants ne pouvaient donc jamais apparaître ; ils
  sont maintenant réveillés aussi lorsque le profil est vérifié.
- **Coût Free-first** : aucune nouvelle lecture périodique. Ma semaine et la page
  du classement gardent leurs lectures bornées ; le pop-up réutilise la lecture
  quotidienne du bilan ; un rattrapage ajoute une lecture à l'ouverture et un appel
  au premier geste.
- **Tests** : fixture SQL (provisoire, pénalités, amis, liste vide, gratuit/Premium,
  ouverture gratuite, unicité, abandon, finalisation du jour, clôture Paris,
  dimanche après minuit, gel idempotent, pop-up unique, semaine sans podium,
  semaine historique, droits, effacement). Navigateur
  `v2-week-chrono-browser-tests.mjs` à 390 × 844 et 360 × 640. Node
  `daily-week-tests.mjs`, `daily-recaps-tests.mjs`. L'application en production
  et la recette réelle d'une clôture nécessitent leurs propres preuves.

- **Carte « Classement de la semaine » (#1512)** : au-dessus du calendrier, un seul bouton
  avec trophée, rang **général** de la semaine sélectionnée, nombre de classés et « Voir › ».
  Sans rang, ou si la lecture échoue : « Découvrir le classement », jamais de rang inventé.
  La lecture sert aussi au classement ouvert ensuite (aucun appel en plus). « Voir » pulse
  jusqu'à la première consultation (`lumenWeekRankingSeenV1`, par appareil), sauf mouvement
  réduit.

## Habillage de l’Avent des classements (#1057, V2)

Du 1er au 24 décembre inclus (heure de Paris, `SEASONAL_EVENTS`, thème
`winter-stars` déjà posé sur `<body>`), l’écran Défis V2 habille son en-tête
existant, sans bloc ajouté ni hauteur supplémentaire : petite guirlande dans
l’espace au-dessus du titre, pastille « ✧ n/24 » à côté de la date (libellé
accessible « Défi de l’Avent, Jour n/24 ») et liseré doré discret autour de la
première place du podium. « Ma semaine » ne reçoit que la guirlande dans son
en-tête. Un jour hors événement n’a jamais de numéro de case ; dès le 25, le thème
normal revient sans redéploiement. Aucun calcul, aucune donnée ni appel réseau
modifiés ; filtres Général/Mes amis, liste, navigation et rattrapage inchangés.

## Habillages du Défi du jour (#1353)

Couche **cosmétique à part** (`src/campaign/daily-skins.js`, dessinée par
`src/ui/daily-skin.js`) : un décor par semaine, du lundi au dimanche, et quelques
éditions d'un jour. Elle ne partage avec les événements saisonniers
(`seasonal-events.js`) que la validation d'un jour civil : aucun identifiant de
campagne, titre de push, mot-dièse, lien ni métadonnée marketing n'en dépend, et le
défi garde son nom (« Défi du jour »).

**Jour de référence.** Le décor est celui du **jour officiel du défi** (Europe/Paris,
donné par le serveur), jamais celui de l'horloge de l'appareil : un joueur en voyage
voit le même décor que tout le monde. Priorité : édition du jour > décor de la semaine >
aucun décor.

**L'Avent revient chaque année** (`SEASONAL_EVENTS` : `advent-2026` à `advent-2036`,
1er–24 décembre, campagne `avent_AAAA`). Pendant l'Avent, son titre (« Défi de
l'Avent », « Jour n/24 »), son habillage et sa célébration priment ; le décor de la
semaine habille **seulement le bandeau de jeu**, jamais la carte de résultat, la
pastille de Défis ni l'animation de victoire. L'Avent 2026 reste sans décor (le
calendrier annuel commence le 04/01/2027).

**Le premier hiver (écrit à la main).**

| Jour officiel | Décor | Dessin | Victoire |
|---|---|---|---|
| 24/12/2026 | aucun (dernier jour de l'Avent, inchangé) | | |
| 25/12/2026 | « Joyeux Noël ! » (édition du jour) | bonnet | flocons brefs |
| 26–27/12/2026 | aucun | | |
| 28/12/2026 – 03/01/2027 | « Derniers flocons » | flocons | flocons brefs |
| 01/01/2027 | « Bonne année ! » (édition du jour ; reprise de « Derniers flocons » le 2) | feu d'artifice | étincelles |

**Ensuite, chaque année (`DAILY_SKIN_YEAR`, du 04/01/2027 à la fin du calendrier des
grilles, 31/12/2036).** Un thème par **semaine ISO**, du lundi au dimanche, d'après le
calendrier du ticket :

| Semaines | Thèmes |
|---|---|
| S01–S13 | Ciel givré, Aurore boréale, Pluie d'étoiles, Lune d'argent, Cristaux de glace, Nuit au coin du feu, Nébuleuse rose, Comète d'hiver, Premiers bourgeons, Brume d'équinoxe, Éclosion céleste, Jardin lunaire, Rosée d'aube |
| S14–S26 | Cerisier stellaire, Pluie d'avril, Arc-en-ciel nocturne, Prairie des lucioles, Muguet lunaire, Nid d'étoiles, Océan de nuages, Orage céleste, Soleil de minuit, Constellation d'azur, Lagon lunaire, Solstice d'été, Crépuscule corail |
| S27–S39 | Voie lactée, Lune sur la mer, Sillage de comète, Ciel de lavande, Nuit des lucioles, Étoiles filantes, Bleu des profondeurs, Ciel d'ambre, Coucher indigo, Brumes de rentrée, Lune de cuivre, Feuilles d'équinoxe, Grand vent |
| S40–S47 | Forêt d'or, Ciel de rouille, Nébuleuse violette, Lune d'Halloween, Brume de novembre, Étoiles de cendre, Ciel de velours, Premier givre |

La fin d'année suit Noël plutôt que les numéros de semaine :

| Période | Décor |
|---|---|
| les 4 semaines qui finissent avec celle du 24/12 | Lueurs de l'Avent, Guirlande d'étoiles, Neige de minuit, Veillée de Noël (avec le titre de l'Avent jusqu'au 24) |
| une semaine entre S47 et ce bloc (certaines années) | Premier givre, une semaine de plus |
| 25/12 | « Joyeux Noël ! » (édition du jour) |
| du 26/12 au 31/12 | Veillée de Noël jusqu'au dimanche de la semaine du 24, puis « Dernières lueurs » |
| 01/01 | « Bonne année ! » (édition du jour) |
| du 02/01 au dimanche avant la semaine ISO 1 | « Derniers flocons » (aucun jour certaines années) |
| lundi de la semaine ISO 1 | Ciel givré : le cycle repart |

Les dates affichées d'un décor sont ses jours dans la semaine : « 20–26 décembre »
pour la Veillée de Noël 2027 (le 25 reste « Joyeux Noël ! »), « 26–31 décembre » pour
les Dernières lueurs 2028.

**Où le décor apparaît (V2).** Trois endroits, et seulement eux :

- le **bandeau des compteurs** de l'écran de jeu : fond en dégradé, liseré d'accent,
  dessin entre les gardiens et le chrono, nom du décor sous les gardiens (avec ses
  dates à partir de 380 px de large, quand le nom et les dates tiennent ensemble). Le
  nom n'est jamais coupé : s'il manque de place, les dates s'effacent, puis le nom
  passe un peu plus petit ;
- l'**en-tête du jour dans Défis** : une pastille « nom + dessin » à côté de la date,
  et, à l'arrivée après une victoire officielle, une animation brève par-dessus ;
- la **carte de résultat** d'un invité ou d'un entraînement : une ligne « nom +
  dessin », la même animation brève à la victoire. Sur un écran de moins de 660 px de
  haut, le dessin prend la place du trophée pour que la carte ne grandisse pas.

**Ce que le décor ne touche jamais.** La grille épinglée, la taille et la position de
chaque bloc de l'écran, les couleurs des cases et des territoires, les commandes, le
chrono, l'éligibilité, la tentative envoyée au serveur, le classement, le rappel et le
lien du défi. Les couches sont absolues et sans pointeur ; la hauteur du bandeau ne
change pas. Aucun appel réseau, aucune image distante : dessins SVG en ligne,
réutilisables d'un décor à l'autre. Un décor absent, inconnu ou impossible à dessiner
donne l'affichage normal : le défi reste jouable.

**Animations.** Une seule fois, 3,2 s au plus, petites pièces en fondu (opacité 0 au
départ), jamais de boucle ni de plein écran lumineux. Avec « réduire les animations »,
aucune animation n'est créée : le nom et le dessin fixes sont tout le décor.

**Changer un thème.** Remplacer son identifiant dans `DAILY_SKIN_YEAR` (`weeks`,
`december`, `afterChristmas`, `newYear`, `days`) ; un nouveau décor ajoute une entrée
dans `DAILY_SKINS` (dessin parmi `DAILY_SKIN_MOTIFS` : bonnet, feu d'artifice, givre,
rubans, flocons, traînées, croissant, astre, chauves-souris, sapin ; victoire parmi
flocons, étincelles, voiles, poussière d'étoiles ; deux couleurs de bandeau, un accent,
trois noms relus avec `node scripts/i18n-audit.mjs --review daily.skin…`). Une date
particulière s'écrit dans `DAILY_SKIN_DAYS` ou `DAILY_SKIN_WEEKS` (`monday`), qui
priment sur le calendrier annuel. Les tests vérifient chaque jour de 2027 à 2036, les
lundis, les trois langues et le contraste de 4,5:1 des compteurs sur les deux couleurs
du bandeau. **Retirer un décor** : retirer sa ligne ; rien d'autre ne dépend de lui.

**Après 2036.** Prolonger d'abord le calendrier des grilles (`node
scripts/daily-schedule.mjs --write --days N`, puis `--sql` ; insérer les nouveaux jours
en production, `on conflict (day) do nothing`), puis `ADVENT_YEARS.last` dans
`seasonal-events.js` et redéployer la fonction Edge `lumen-daily-push-dispatch` (elle
embarque ce catalogue pour le titre des rappels de l'Avent). Le calendrier des décors,
lui, n'a pas de fin.

**Aperçu.** Le Studio (`/studio/`, « Aperçu saisonnier ») montre le décor d'une date
choisie sur la grille de démonstration, en jeu et à la victoire, sans défi futur, sans
résultat officiel et sans appel au serveur.

**Non fait.** L'habillage du reste de l'application
(Mon ciel, puce du défi, pages publiques, publications sociales, rappel) ; l'ancienne
interface V1 (plus servie).

### Écran invité de Défis (#1355)

Un invité qui ouvre l'onglet Défis ne voit plus le tableau du jour mais un écran
dédié : « Relève le défi du jour ! », « Crée gratuitement ton compte pour participer aux
défis du jour et apparaître dans le classement. », puis « Créer mon compte » et « J’ai
déjà un compte ». Les deux boutons ouvrent l'écran de compte existant ; après la
connexion ou l'inscription (même après un retour Google), Défis se rouvre pour le compte
(`lumenAuthReturnV1`, une heure au plus, effacé à la fermeture de l'écran de compte).
Les acquis invités sont rattachés par le seed #876 et la fusion #1294. Le composant est
celui de l'invitation #1365 (`src/ui/account-invite.js`). La participation officielle et
le classement restent réservés aux comptes ; la tentative invitée depuis un lien daté
(ci-dessus) est inchangée.
