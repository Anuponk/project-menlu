# Notifications push sociales (#1035)

Lot 1 : un message facultatif quand **un ami envoie un défi**. Les trois autres
catégories du ticket (résultat de duel, résultat du Défi du jour, bilan de la semaine)
ne sont pas livrées ; elles sont nommées dans le schéma pour que leur lot ajoute un
envoi, pas une structure.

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
`push_friend_challenge_dispatches`), fonctions (`lumen_social_push_v1` et la famille
`lumen_*_friend_challenge_push_v1`), service worker (`src/ui/social-push-worker.js`,
portée `/src/ui/social-notifications/`), abonnement du navigateur et identifiant
d'appareil (`lumenSocialPushDeviceV1`). Conséquences voulues :

- accepter le rappel n'active aucune catégorie sociale, et inversement ;
- couper le rappel ne retire pas l'abonnement des défis, et inversement ;
- le rappel n'est jamais envoyé à un appareil inscrit seulement pour les défis.

Seule la clé publique d'envoi (`push_configuration`) est commune.

## Règles

| Règle | Mise en œuvre |
|---|---|
| Accord par catégorie, absent par défaut | `push_social_consents(user_id, category, consented_at)` ; `enable` exige `p_confirm = true` et une catégorie proposée (`friend_challenge` seule dans ce lot, les autres répondent `push_category_unavailable`). |
| Révocable | `disable` supprime l'accord de la catégorie, drapeau ouvert ou fermé. Sans accord restant, les abonnements du compte sont supprimés. Un message déjà réservé n'est autorisé qu'après relecture de l'accord. |
| Heures silencieuses | Rien entre 21 h et 9 h, heure de l'appareil (`push_social_devices.timezone`). Un défi de la nuit part au matin ; au-delà de 24 h il est abandonné. Le message expire à 21 h chez le fournisseur. |
| Pas de doublon avec Lumen | Aucun message pour un défi déjà vu (`social_challenge_invites.seen_at`, posé par `lumen_challenge_inbox_seen()` quand la fenêtre Amis montre des défis reçus) ou déjà ouvert (participation existante). Rien pour un défi antérieur à l'accord. |
| Une seule fois | Une ligne par défi et par appareil, et par abonnement ; l'autorisation d'envoi est un passage à sens unique. |
| Regroupement | Un message par ami et par heure sur un appareil ; les défis reçus entre-temps partent en un seul message (« Alex t'a envoyé 3 nouveaux défis. »). |
| Bon écran | Un défi : `/?challenge=<id>` (le défi lui-même, lien déjà utilisé par les notifications dans l'app). Plusieurs : `/?friends=challenges` (fenêtre Amis). L'adresse est construite par le service worker à partir d'un identifiant vérifié, jamais lue dans le message. |
| Toujours d'un ami | L'expéditeur doit encore être ami au moment de l'envoi. |

Effacement et export : les trois tables suivent leur compte (`lumen_privacy.policy`).
L'export retire les secrets de livraison de `push_social_devices` comme il le fait
pour `push_devices`.

## Réglage dans Lumen

Mon espace → « Notifications des amis » (`#socialPushSettings`,
`src/ui/social-push.js`). Masqué tant que le service est fermé et qu'aucun accord
n'existe. Ouvert : un bouton « Activer sur cet appareil », puis « Ne plus me prévenir
des défis de mes amis ». Un accord existant reste visible pour pouvoir être retiré,
même service fermé. Notifications bloquées par l'appareil : le texte le dit, sans
bouton inopérant.

## Mise en service (propriétaire, hors de ce lot)

Rien de ce qui suit n'est fait par la PR. Dans l'ordre :

1. Appliquer la migration `20261212120000_friend_challenge_push_1035.sql`.
2. Déployer `supabase/functions/lumen-friend-challenge-push` (`--no-verify-jwt`) avec
   un jeton de tâche propre (`LUMEN_SOCIAL_PUSH_JOB_TOKEN`) ; les clés d'envoi sont
   celles du rappel.
3. Créer les deux tâches planifiées (envoi toutes les 5 minutes, nettoyage quotidien
   `?action=cleanup`), sur le modèle de `lumen-daily-push-dispatch`.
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

## Reste à faire

- Recette physique Android et PWA, par plateforme, une fois le service ouvert en privé.
- Lots suivants : résultat de duel (réutiliser `sender_read_at`), résultat du Défi du
  jour (après finalisation, participants seulement), bilan de la semaine.
