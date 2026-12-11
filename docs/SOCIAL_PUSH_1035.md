# Notifications push sociales (#1035)

Quatre messages facultatifs, chacun avec son propre accord :

| Catégorie | Lot | Déclencheur |
|---|---|---|
| `friend_challenge` | 1 | un ami envoie un défi |
| `duel_result` | 2 | un ami termine (ou abandonne) un défi que j'ai envoyé |
| `daily_result` | 2 | le classement d'un Défi du jour que j'ai joué est définitif |
| `weekly_recap` | 2 | une semaine que j'ai jouée est terminée |

**État livré : préparé, fermé.** Le drapeau serveur `social_push` est créé fermé, la
fonction d'envoi n'est pas déployée et aucune tâche planifiée n'existe. Tant que le
propriétaire n'ouvre pas le drapeau, aucun joueur ne voit le réglage, aucun accord ne
peut être donné et rien ne peut partir. Le rappel quotidien (#1032/#1034) n'est ni lu
ni modifié.

## Audit du 11 décembre 2026

- Rappel quotidien : en service (`push_preferences`, `push_devices`,
  `push_daily_dispatches`, fonction `lumen-daily-push-dispatch`, deux tâches
  planifiées). Inchangé.
- Défi reçu d'un ami, résultat de duel, résultat du Défi du jour, bilan : livrés
  **dans l'application** seulement (#35, #882, #898, #1015, #1101). Aucun push.
- Aucun consentement par catégorie, aucune heure silencieuse générique, aucun état
  « lu » côté serveur pour un défi reçu avant ce lot.
- L'ancienne fonction `lumen-push` (absente du dépôt) reste déployée ; sa tâche horaire
  est inactive. Son action « résultat de défi » n'est appelée par rien et repose sur
  l'ancien accord global : elle n'est pas réutilisée. Son code déployé contient des
  secrets en dur ; son retrait ou la rotation de ces secrets est une décision du
  propriétaire, hors de ce lot.

## Isolation du rappel quotidien

Tout est distinct : tables (`push_social_consents`, `push_social_devices`,
`push_friend_challenge_dispatches`, `push_social_result_dispatches`), fonctions
(`lumen_social_push_v1` et les familles `lumen_*_friend_challenge_push_v1` et
`lumen_*_social_result_push_v1`), service worker (`src/ui/social-push-worker.js`,
portée `/src/ui/social-notifications/`), abonnement du navigateur et identifiant
d'appareil (`lumenSocialPushDeviceV1`). Conséquences voulues :

- accepter le rappel n'active aucune catégorie sociale, et inversement ;
- couper le rappel ne retire pas l'abonnement des défis, et inversement ;
- le rappel n'est jamais envoyé à un appareil inscrit seulement pour les défis.

Seule la clé publique d'envoi (`push_configuration`) est commune.

## Règles

| Règle | Mise en œuvre |
|---|---|
| Accord par catégorie, absent par défaut | `push_social_consents(user_id, category, consented_at)` ; `enable` exige `p_confirm = true` et une catégorie proposée (les quatre depuis le lot 2 ; avant sa migration, `friend_challenge` seule, les autres répondent `push_category_unavailable`). Accepter une catégorie n'en active aucune autre. |
| Révocable | `disable` supprime l'accord de la catégorie, drapeau ouvert ou fermé. Sans accord restant, les abonnements du compte sont supprimés. Un message déjà réservé n'est autorisé qu'après relecture de l'accord. |
| Heures silencieuses | Rien entre 21 h et 9 h, heure de l'appareil (`push_social_devices.timezone`). Un défi de la nuit part au matin ; au-delà de 24 h il est abandonné. Le message expire à 21 h chez le fournisseur. |
| Pas de doublon avec Lumen | Aucun message pour un défi déjà vu (`social_challenge_invites.seen_at`, posé par `lumen_challenge_inbox_seen()` quand la fenêtre Amis montre des défis reçus) ou déjà ouvert (participation existante). Rien pour un défi antérieur à l'accord. |
| Une seule fois | Une ligne par défi et par appareil, et par abonnement ; l'autorisation d'envoi est un passage à sens unique. |
| Regroupement | Un message par ami et par heure sur un appareil ; les défis reçus entre-temps partent en un seul message (« Alex t'a envoyé 3 nouveaux défis. »). |
| Bon écran | Un défi : `/?challenge=<id>` (le défi lui-même, lien déjà utilisé par les notifications dans l'app). Plusieurs : `/?friends=challenges` (fenêtre Amis). L'adresse est construite par le service worker à partir d'un identifiant vérifié, jamais lue dans le message. |
| Toujours d'un ami | L'expéditeur doit encore être ami au moment de l'envoi. |

### Lot 2 : résultats

Les règles ci-dessus (accord, révocation, heures silencieuses, une seule fois,
passage à sens unique) s'appliquent à l'identique. S'y ajoutent :

| Catégorie | Qui, quand | État de lecture réutilisé | Écran ouvert |
|---|---|---|---|
| `duel_result` | L'expéditeur du défi, quand un **ami** l'a terminé ou abandonné (`social_challenge_participations.completed_at`), dans les 24 h. Le message nomme l'ami par son pseudo public ; un joueur qui n'est pas un ami n'est jamais annoncé par push (son résultat reste dans Lumen). | `sender_read_at` (#35/#896), posé à l'ouverture de « Mes défis ». | Un duel : `/?myChallenges=<id>&duel=1` (fiche du duel, #896). Plusieurs : `/?myChallenges=all`. |
| `daily_result` | Les **participants** du jour (ligne figée dans `daily_standings`, donc essai officiel terminé), une fois le classement définitif : clôture + 6 h (#882), puis pendant 24 h. Le rang n'est cité que s'il existe dans le classement public. | `daily_recap_seen.day` (#1015) : le joueur est déjà revenu dans Lumen après le classement définitif. | `/?dailyResult=<jour>` : ce jour dans Défis. |
| `weekly_recap` | Les joueurs ayant terminé au moins un défi de la semaine (même règle que la fenêtre « La semaine est terminée ! », #1101), après la clôture du lundi 0 h (Paris), pendant 24 h. | `daily_recap_seen.closure_monday` (#1101). | `/?dailyWeek=<lundi>` : classement de cette semaine dans Défis. |

- **Regroupement** : un message par appareil, par catégorie et par heure ; les duels
  terminés entre-temps partent en un seul message, sans nom (« 3 duels sont terminés. »).
- **Le bilan vaut pour son dimanche** : comme dans Lumen (#1101), un joueur qui a accepté
  le bilan de la semaine avant sa clôture ne reçoit pas en plus le résultat du dimanche.
- **Rien d'antérieur à l'accord** : un résultat, un classement ou une clôture daté d'avant
  l'accord n'est jamais annoncé.
- **Figement des classements** : ils sont figés par leur premier lecteur après l'heure
  prévue (#882, #1101). Drapeau ouvert et au moins un accord donné, l'envoi est ce
  lecteur (`prepare_social_result_push`, mêmes fonctions `daily_finalize` et
  `daily_week_chrono_finalize`, même résultat). Drapeau fermé ou sans accord : rien.
- **Pas le rappel quotidien** : titre et texte distincts (« Classement du Défi du
  jour »), table, accord, appareil et service worker distincts.
- **Plusieurs appareils** : un accord vaut pour le compte ; une catégorie acceptée
  ailleurs est livrée sur tout appareil déjà inscrit (la page le dit une fois à son
  service worker). Un appareil jamais inscrit ne reçoit rien.

Effacement et export : les quatre tables suivent leur compte (`lumen_privacy.policy`).
L'export retire les secrets de livraison de `push_social_devices` comme il le fait
pour `push_devices`.

## Réglage dans Lumen

Mon espace → « Notifications des amis » (`#socialPushSettings`,
`src/ui/social-push.js`). Masqué tant que le service est fermé et qu'aucun accord
n'existe. Ouvert : une ligne par catégorie proposée par le serveur, chacune avec son
bouton « Activer sur cet appareil » puis son bouton de retrait (« Ne plus me prévenir
des défis de mes amis », « … des résultats de mes duels », « … des résultats du Défi
du jour », « Ne plus m'envoyer le bilan de la semaine »). Une catégorie que le serveur
ne propose pas encore reste masquée. Un accord existant reste visible pour pouvoir
être retiré, même service fermé. Notifications bloquées par l'appareil : le texte le dit, sans
bouton inopérant.

## Mise en service (propriétaire, hors de ce lot)

Rien de ce qui suit n'est fait par la PR. Dans l'ordre :

1. Appliquer les migrations `20261212120000_friend_challenge_push_1035.sql` puis
   `20261212140000_social_push_results_1035.sql`.
2. Déployer `supabase/functions/lumen-friend-challenge-push` et
   `supabase/functions/lumen-social-result-push` (`--no-verify-jwt`) avec un jeton de
   tâche propre (`LUMEN_SOCIAL_PUSH_JOB_TOKEN`) ; les clés d'envoi sont celles du rappel.
3. Créer pour chacune les deux tâches planifiées (envoi toutes les 5 minutes, nettoyage
   quotidien `?action=cleanup`), sur le modèle de `lumen-daily-push-dispatch`.
4. Recette privée, puis ouvrir le drapeau :
   `update lumen_commands.feature_flags set enabled=true where name='social_push';`

Retour arrière : refermer le drapeau. Aucun envoi n'est alors possible ; les accords
déjà donnés restent révocables.

## Vérification automatisée

- `scripts/fixtures/friend-challenge-push-1035.sql` (CI SQL, migration rejouée deux
  fois) : droits, drapeau fermé à la livraison, accord explicite par catégorie,
  catégories des lots suivants refusées, heures silencieuses par fuseau (21 h et 9 h
  aux bornes), défi de la nuit, lecture avant envoi, regroupement par ami et par heure,
  révocation après réservation, abonnement expiré, nettoyage, rappel quotidien
  inchangé octet pour octet.
- `scripts/social-push-tests.mjs` (Node) : client (aucune demande avant le clic,
  service fermé, refus, révocation, fuseau), réglage, marqueur de lecture, service
  worker (message accepté, valide, non expiré ; bon écran), texte FR/EN/ES, expéditeur
  avec transport factice.
- `scripts/fixtures/social-result-push-1035.sql` (CI SQL, migration du lot 2 rejouée
  deux fois) : droits, drapeau fermé, un accord par catégorie, heures silencieuses,
  duel d'un ami seulement, déjà lu, antérieur à l'accord, regroupement par heure,
  participants seulement, classement non définitif, rang absent, bilan qui vaut pour
  son dimanche, accord postérieur à la clôture, révocation d'une seule catégorie,
  abonnement expiré, nettoyage, figement seulement drapeau ouvert et accord donné,
  rappel quotidien et lot 1 inchangés octet pour octet.
- `scripts/social-push-tests.mjs`, lot 2 : quatre réglages indépendants, serveur ne
  connaissant que le lot 1, catégorie acceptée sur un autre appareil, service worker
  (un accord par type de message, bon écran, date invalide refusée), textes FR/EN/ES,
  expéditeur des résultats.

## Reste à faire

- Recette physique Android et PWA, par plateforme, une fois le service ouvert en privé.
- Mise en service des quatre catégories (section ci-dessus) : décision du propriétaire.
- Retrait de l'ancienne fonction `lumen-push` et rotation de ses secrets : lot dédié.
