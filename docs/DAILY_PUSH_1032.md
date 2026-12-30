# Notifications du Défi du jour (#1032)

Le défi se découvre dans Lumen même si l’appareil refuse les notifications.
Le rappel facultatif de la V1 vise 18 h dans le fuseau courant de l’appareil.
L’heure de Paris continue de déterminer la date officielle du défi.

## Écran Notifications et téléphone reconnu après reconnexion (#1349, 19 décembre 2026)

**Défaut prouvé dans le code** (reproduit par test). `client.ownerChanged()` (`src/ui/daily-push.js`) désabonnait le
navigateur dès que la page n'agissait pour aucun compte ou pour un autre : déconnexion,
session terminée par le serveur, session non restaurée au démarrage (jeton non
rafraîchi), ou page ouverte en session de test (« Tester comme nouveau joueur », pour
laquelle le client n'a pas de compte). La ligne de l'appareil et l'accord du compte
restaient en base. Au retour du même compte, rien ne réabonnait le téléphone : le
réglage disait encore « activé sur cet appareil » jusqu'à l'envoi de 18 h, qui
supprimait la ligne (abonnement refusé par le fournisseur), puis « activé sur ton
compte, pas encore sur cet appareil », avec l'invitation du récap du matin. Que ce
défaut soit bien ce qui s'est produit sur le téléphone du propriétaire, et par quel
déclencheur, reste une hypothèse : aucun journal de l'appareil n'a été lu. « Réparer
l'application » (#1343) est écarté : il ne touche ni au worker du rappel ni à son état.

**Règles.**

- L'abonnement de l'appareil n'est coupé que par une déconnexion (`SIGNED_OUT` de la
  couche d'authentification), par un autre compte connecté sur l'appareil, par
  « Ne plus recevoir sur ce téléphone » ou par la coupure du rappel. Une page sans
  compte connu (session de test, session non restaurée) n'y touche plus.
- Un téléphone déjà inscrit pour ce compte, dont l'autorisation est toujours accordée
  et que le joueur n'a pas retiré, est réinscrit de lui-même quand son abonnement a
  disparu ou que le serveur ne le connaît plus : au retour du compte, à la première
  lecture du réglage ou avant l'invitation du matin. Même identifiant d'appareil,
  aucune demande d'autorisation, aucun nouvel accord : `enable` ne change ni la date ni
  la révision d'un accord existant et refuse une révision périmée, donc un rappel coupé
  ailleurs n'est jamais rallumé. Hors lecture du réglage : contrôles locaux d'abord,
  puis au plus une lecture et une inscription par heure. Aucun changement serveur.
- Un téléphone jamais inscrit, retiré par le joueur, ou dont l'autorisation manque
  n'est jamais inscrit sans son geste.

**Écran (V2).** Mon espace → Préférences → « Notifications » ouvre un écran dédié
(`src/ui/notification-settings.js`, titre et retour, plus de volet). Un seul
interrupteur, « Rappel du Défi du jour », porte le choix du compte. Dessous, l'état de
ce téléphone est une information technique avec la seule action utile :

| Compte | Ce téléphone | Affichage |
|---|---|---|
| activé | prêt | « Prêt : le rappel arrive sur ce téléphone. » et « Ne plus recevoir sur ce téléphone » |
| activé | autorisation absente | « Rappel activé. Autorise les notifications… » et « Autoriser les notifications » |
| activé | bloqué | texte, aide habituelle (ou réglage système dans l'app) et « Vérifier à nouveau » |
| activé | jamais inscrit ou retiré | « Recevoir sur ce téléphone » |
| activé | inscription perdue et non réparée | « Réparer l'inscription » (sans demande d'autorisation) |
| désactivé | (rien, sauf bloqué ou non pris en charge) | interrupteur éteint ; l'allumer demande l'autorisation de ce téléphone |
| lecture en cours | | « Chargement de tes réglages… », aucun interrupteur |
| lecture impossible | | message et « Réessayer », aucun interrupteur, aucune invitation |

Aucune action sur ce téléphone ne modifie un autre appareil ; seul l'interrupteur
change le choix du compte. Le texte dit « cet appareil » sur ordinateur. L'invitation
du récap du matin reprend ces mots (« Ne veux-tu plus manquer ton Défi du jour ?
Active le rappel ! ») pour un compte désactivé ; pour un compte déjà activé, elle ne
parle que du téléphone. « Défi de l'Avent » n'est que le nom saisonnier du Défi du
jour : même rappel, même réglage ;
l'écran le précise pendant l'événement et le nom du réglage ne change pas. Le volet
historique `#dailyPushSettings` reste la présentation V1, masquée en V2.

## Refus mémorisé par le navigateur de l'app (#1034, 1er décembre 2026)

Recette Pixel : Android autorisait Lumen (interrupteur allumé, aucune catégorie
désactivée), mais le navigateur de l'app répondait encore « refusé », un état
mémorisé depuis une ancienne version. Il ne relit le réglage d'Android que lorsque
la page redemande l'autorisation. Or, depuis la 1.0.8, « Autoriser les
notifications » ouvrait directement le réglage, et le retour se contentait de
relire l'état : la redemande n'était faite que par « Vérifier à nouveau », masqué.
Désormais, le toucher redemande d'abord l'autorisation, dans le geste du joueur.
Si Android autorise déjà Lumen, l'appareil s'inscrit aussitôt, sans écran de
réglage. Sinon, le réglage s'ouvre et le retour redemande une fois. Aucune
manipulation n'est demandée au joueur.

## Invitation dans le récap du matin (V2)

En V2, l'invitation de l'écran de résultat n'était plus jamais affichée (le résultat V2
ne l'appelle pas). Elle est désormais proposée chaque jour dans le récap du matin
(voir [Défi du jour](DAILY_CHALLENGE.md)) tant que cet appareil peut être inscrit :
désactivé, activé sur un autre appareil ou bloqué (aide et bouton de réglage
habituels). « Plus tard » n'y masque le bandeau que pour ce jour ; le refus mémorisé
du compte (`lumenDailyPushDismissedV1`) reste propre à l'écran de résultat V1.
Après « Activer », le bandeau confirme sur place (« Rappel du Défi du jour activé sur
cet appareil. »). Depuis #1349, il n'est plus proposé à un compte dont le rappel est
activé sur un téléphone prêt ou réparable (voir plus haut).

Constat du 28 décembre 2026, app 1.0.12 réinstallée (Android n'autorise plus Lumen) :
après un refus rapporté « à demander » (depuis 1.0.9), le bandeau revenait à sa première
question avec un « Activer » sans effet, et « Plus tard » restait désactivé tant que la
demande n'avait pas répondu (jusqu'à 120 s). Le bandeau suit désormais la même règle que
le panneau : un refus dans l'app mène au bouton « Autoriser les notifications ».
L'attente est écrite, « Plus tard » répond toujours, et un compte devenu illisible
affiche « indisponible » au lieu d'un bouton muet.

## Deux moments choisis (#1520, 28 décembre 2026)

`src/ui/reminder-invite.js` ouvre une petite fenêtre qui emprunte le bandeau du récap
(`morningOffer`, avec ses propres règles `accept`, `onLater`, `onEnabled`). L'appui, le
refus et « Plus tard » restent ceux de `daily-push.js` ; la demande système ne part que
d'un appui, car Android ne montre plus sa fenêtre après deux refus.

| Moment | Condition | Fréquence |
| --- | --- | --- |
| Défi du jour officiel terminé (ni entraînement ni rattrapage) | compte sans choix antérieur (révision 0), ou rappel activé mais pas ici | une fois par compte et appareil |
| Mon ciel libre, après le récap et la clôture | app installée, rappel du compte activé, autorisation absente, appareil non retiré | une fois, puis de nouveau si l'autorisation revient et se perd encore |

Un rappel coupé par le joueur n'est jamais reproposé par ces fenêtres. Mémoire locale :
`lumenReminderInviteV1:<compte>` (`daily`, `phone`, `day`), jamais synchronisée. Au plus
une lecture `lumen_daily_push_v1` par jour pour le second moment, aucune si
l'autorisation est accordée ou si le récap a déjà montré le bandeau ce jour-là. Tests :
`reminder-invite-tests.mjs`, `v2-morning-recap-browser-tests.mjs` (câblage réel).

## Diagnostic sur l'appareil (#1034, 1er décembre 2026)

Constat serveur du 1er décembre : la clé VAPID et l'accès en aperçu sont prêts, mais
aucun appareil n'est enregistré et aucune requête `enable` n'a atteint le serveur.
L'échec a donc lieu sur l'appareil, avant l'inscription : autorisation non accordée
ou abonnement push refusé. Après un échec d'« Activer », le panneau ajoute un code
court, affiché sur l'appareil seulement et jamais envoyé :
`permission=… support=… key=… available=…` quand l'autorisation n'est pas accordée,
ou le nom et le message de l'erreur (`AbortError: …`) quand l'abonnement échoue.

## Section Notifications masquée au lancement (#1034, 1er décembre 2026)

Recette Pixel (app 1.0.8, web +860) : notifications autorisées dans Android, mais plus
de section « Notifications » dans Mon espace. Le serveur répondait bien « disponible »
(21 lectures réussies, accès de recette valide). Cause : tout événement « account »
appelait `ownerChanged()`, qui vidait l'état et masquait la section, y compris pour le
**même** compte (relecture du compte au lancement ajoutée par #1021, rafraîchissement
de jeton), et ne relisait que si le sous-menu était déjà ouvert. Désormais, un événement
pour le même compte garde la section et la relit une fois si elle est visible ; un vrai
changement de compte la réinitialise puis la relit si Mon espace est affiché. Le retour
des réglages Android réutilise l'unique démarrage du compte (plus de seconde
initialisation). L'ancien service push (`lumen-push-reminders-hourly`) est désactivé
depuis le 1er décembre, sans suppression d'abonnements ; la tâche planifiée est retirée par #1435 (les abonnements restent).

## Ouvrir directement le réglage Android (#1034, 30 novembre 2026)

Retour de recette : en état bloqué, « Vérifier à nouveau » restait bloqué et l'aide
« Comment les activer ? » demandait trop d'étapes. Le web ne peut pas ouvrir les
réglages d'un téléphone ; l'application Android le peut. À partir de l'app **1.0.8
(code 9)**, `NotificationSettingsActivity` (lien `intent://notifications#Intent;
scheme=lumen-app;package=com.nopuna.lumen;end`) ouvre l'écran système des
notifications de Lumen (un seul interrupteur), puis relance le jeu avec le fragment
`#lumen-push=settings`. La relance est nécessaire : Chrome relit la permission de
l'application au lancement de la TWA, pas au retour au premier plan.

Dans l'app ≥ 1.0.8 (version native lue dans `#lumen-native`), l'état bloqué montre
un seul bouton « Autoriser les notifications » ; l'aide manuelle et « Vérifier à
nouveau » restent pour les versions plus anciennes, Chrome, l'iPhone et l'ordinateur,
avec des textes raccourcis. Le clic mémorise la demande (compte, horodatage) ; au
retour, Mon espace s'ouvre sur Notifications et, si la permission est accordée pour
le même compte dans les 15 minutes, l'appareil s'active une fois. Sans ce clic,
après ce délai ou si c'est encore bloqué, rien n'est inscrit. L'activité n'agit sur
aucun réglage elle-même et ne lit rien de la page.

## Reprise après blocage et réglage par appareil (#1034, 30 novembre 2026)

Constat en production (lecture seule, web 1.11.1+849) : drapeau `daily_push` coupé,
capacité `daily_push_preview` détenue par un seul compte jusqu'au 11 décembre,
mais **aucun appareil ni consentement inscrit** et aucun test réservé. Le panneau
ne recalculait l'état qu'à l'ouverture du menu ; en état bloqué il n'offrait ni
aide ni nouvelle vérification. Dans l'application Android (TWA), Chrome garde sa
propre copie de la permission du site : revenir par les applications récentes laisse
`Notification.permission` à `denied`, d'où le « bloqué » persistant après réouverture
du panneau. (Corrigé le 1er décembre : cette copie n'est relue qu'au redémarrage du
processus Chrome, pas à chaque lancement ; voir « Permission figée par Chrome ».)

Le réglage distingue désormais : non compatible (avec la voie PWA sur iPhone),
service indisponible, bloqué, désactivé sur le compte, activé sur le compte mais pas
sur cet appareil, et actif sur cet appareil. En état bloqué, il affiche « Notifications
désactivées », « Comment les activer ? » (chemin propre à l'application Android,
à Chrome Android, à la PWA iPhone ou au navigateur de bureau) et « Vérifier à nouveau ».
Ce bouton relit la permission ; dans l'application Android seulement, il redemande
une fois, sur ce clic explicite, pour laisser la délégation se resynchroniser. Rien
n'est demandé ni inscrit automatiquement. Au retour au premier plan, le panneau ouvert
ou l'invitation affichée relit l'état une fois, sans polling. « Retirer cet appareil »
utilise `unlink` : le choix du compte et les autres appareils restent intacts.
« Couper le rappel sur tout le compte » utilise `disable`.

L'invitation sur l'écran de résultat devient « Ne veux-tu plus manquer ton défi du
jour ? Active un rappel ! » avec « Activer » et « Plus tard », sans mention de 18 h.
Si les notifications sont bloquées, elle montre l'aide au lieu d'un bouton inopérant.
Le test immédiat est suivi par au plus deux lectures `read` (5 s puis 15 s), sans
nouvel envoi ; « accepté par le service » n'est jamais présenté comme une réception.
Aucune migration ni Edge Function n'est modifiée par ce lot.

Risque restant, hors de ce lot : l'ancien service `lumen-push` (job horaire
`lumen-push-reminders-hourly`) garde deux abonnements actifs sur le worker racine,
avec un dernier envoi générique le 29 novembre. Un appareil inscrit aux deux pourrait
recevoir deux notifications. Leur arrêt ou leur transition reste une décision du
propriétaire ; l'ancien accord n'est jamais repris comme consentement V1.

## Permission figée par Chrome (#1034, 1er décembre 2026)

Constat sur le Pixel 6 du propriétaire (Android 17, Chrome 158, app 1.0.8+10, web
1.11.1+884), relevé par débogage USB : interrupteur Android de Lumen activé,
`POST_NOTIFICATIONS` accordée, une seule app Lumen, mais `Notification.permission`
à `denied` dans l'app, et `requestPermission()` répondu `denied` en 1 ms sans
consulter l'app. Chrome indique « Notifications · Géré par Lumen » : la délégation
est active. Le même blocage apparaît avec un autre compte : il ne dépend pas du compte.

Cause, reproduite sur l'appareil puis confirmée dans les sources de Chromium
(`NotificationPermissionUpdater`, `InstalledWebappPermissionManager`) : Chrome ne
redemande l'état à l'app qu'en vérifiant l'origine, ce qu'il ne refait pas tant que
son processus vit. Il répond ensuite depuis sa copie. Android Browser Helper répond
« bloqué » quand les notifications sont coupées après une première demande ; ce
« bloqué » survit donc à la réactivation dans Android, quel que soit le chemin de
relance (icône, arrêt de Lumen seul, lien direct, retour des réglages). Seul un
redémarrage de Chrome (ou du téléphone) le relit. Après l'arrêt forcé de Chrome,
l'app a donné `granted`, l'appareil s'est inscrit et le push de test est arrivé.

Correctif (app Android **1.0.9** et web) :

- `BillingDelegationService` répond lui-même aux deux commandes de notification
  (`NotificationDelegation`) et ne renvoie jamais « bloqué » : « autorisé » ou
  « à demander ». Avec « à demander » stocké, chaque demande explicite de la page
  revient à l'app, qui lit le réglage Android réel.
- `NotificationPermissionActivity` remplace l'activité ABH : même dialogue
  système, mais un refus est rapporté « à demander ». Android décide seul si le
  dialogue peut encore s'afficher ; rien ne redemande en boucle.
- Le retour des réglages porte l'interrupteur Android
  (`lumen-push=settings&lumen-android-notifications=on|off`).
- Web : dans l'app, toute permission non accordée est redemandée sur le clic
  explicite ; un refus (`default` avec 1.0.9) affiche le bouton « Autoriser les
  notifications ». Si Android autorise Lumen mais que Chrome répond encore
  `denied` (copie antérieure à 1.0.9), le panneau demande de redémarrer le
  téléphone une fois (`daily.pushRestartPhone`).
- Du 21 au 28 décembre 2026, l'écran Notifications V2 nommait ce redémarrage dès qu'il
  affichait `denied` dans l'app. Après une réinstallation, Android n'autorise simplement
  plus Lumen : le conseil était faux et décourageait (retour du propriétaire). L'écran
  montre désormais une phrase et un bouton « Autoriser les notifications ». Le
  redémarrage n'est nommé qu'au retour du réglage, quand Android répond « activé » et
  que Chrome refuse encore. « Ne plus recevoir sur ce téléphone » n'apparaît que sur un
  téléphone prêt.

Limites : sous Android 12 et avant, Chrome lit l'état par un autre appel que l'app
ne modifie pas ; ce cas reste celui d'ABH. Un joueur déjà figé avant 1.0.9 le reste
jusqu'au prochain redémarrage de Chrome. La 1.0.9 n'a pas pu être essayée sur
appareil avant publication (une version debug n'est pas reconnue par le fichier de
liens du domaine) : la recette se fait sur la piste de test interne Play.

Recette 1.0.9 (Android 13+, piste interne) :
1. Couper les notifications de Lumen dans Android, rouvrir Lumen, toucher
   « Activer sur cet appareil » : dialogue système ou bouton « Autoriser les
   notifications ».
2. Toucher « Autoriser les notifications », activer l'interrupteur, revenir :
   l'appareil s'inscrit sans redémarrer Chrome ni le téléphone.
3. Envoyer le test : la notification arrive au nom de Lumen.

## Application réinstallée : Android autorise, Chrome refuse (#1544, 29 décembre 2026)

Constat (Pixel 6, app installée depuis Google Play) : après une réinstallation, Android autorise
Lumen, l'accord du compte et le rappel sont lus, mais Chrome répond encore `denied`. L'arrêt forcé de
Chrome n'a pas suffi ; un redémarrage du téléphone, lui, avait suffi avant la réinstallation. Le
contournement par l'arrêt forcé n'est donc plus proposé.

Chaîne d'autorisation, dans l'ordre, et ce qui peut diverger :

| Couche | Qui répond | Divergence après réinstallation |
|---|---|---|
| Interrupteur Android | l'app (`lumen-android-notifications=on/off`) | aucune : `on` |
| Délégation | Chrome, s'il a relié l'app installée au site | **première divergence possible** |
| `Notification.permission` | copie locale de Chrome | `denied`, sans interroger Lumen |
| Service worker, abonnement | Chrome | l'abonnement tombe avec la permission |
| Appareil enregistré | serveur Lumen | reste enregistré ou expire (404/410) |

Établi par la lecture des sources de Chromium (pas sur l'appareil) :

- sans app reliée au site, `NotificationPermissionUpdater` répond « bloqué » à la demande **sans
  appeler Lumen** : aucune version de l'app ne peut corriger cette réponse ;
- `InstalledWebappRegistrar` garde en mémoire les couples « paquet + site » déjà traités ; la
  désinstallation efface l'enregistrement sans vider cette mémoire. L'app réinstallée peut donc ne pas
  être reliée tant que le processus de Chrome vit. Défaut comparable signalé à l'éditeur de la
  bibliothèque : `GoogleChrome/android-browser-helper` #646.

**Non expliqué** : cette mémoire disparaît avec le processus, or l'arrêt forcé n'a pas suffi. Un état
conservé sur disque (permission propre du site dans Chrome, vérification du lien app-site pas encore
refaite) reste une hypothèse. La ligne technique ci-dessous sert à trancher au prochain cas.

Ce qui dépendait de Lumen, corrigé (web seulement, aucune nouvelle version Android nécessaire) :

- **Réponse tardive** : la page lisait la permission une seule fois, dès le retour des réglages. Elle
  attend maintenant jusqu'à 4 s que Chrome ait relu Android, puis écoute le changement de permission.
- **Demande gardée 15 minutes** : quand Chrome finit par autoriser (retour au premier plan compris),
  l'inscription demandée par le joueur se termine seule, une fois. Un rappel coupé entre-temps annule.
- **« Réessayer »** : quand Android est déjà sur « activé », le bouton rouvrait les réglages Android et
  ramenait au même message. Il interroge désormais Chrome et attend sa réponse. Le redémarrage du
  téléphone reste indiqué comme dernier recours, car c'est le seul moyen observé.
- **Ligne technique** après un essai manqué, affichée sur ce téléphone et jamais envoyée : état de
  chaque couche en oui/non et durée de la réponse de Chrome. Sous 100 ms, Lumen n'a pas été interrogé.
  Aucun jeton, aucune adresse d'abonnement, aucun compte.
- **Notifications des amis** : une inscription perdue n'était jamais rétablie, contrairement au rappel.
  Un téléphone déjà inscrit par son joueur l'est de nouveau, avec le même identifiant, une fois par
  visite, sans demande de permission. L'accord est relu juste avant ; refusé, coupé ici ou donné
  seulement depuis un autre appareil, il n'inscrit rien.

Reste à faire sur le Pixel 6 (recette physique, seule preuve de résolution) :

1. Installation neuve depuis Google Play, activer le rappel, fermer Lumen, envoyer **un** test.
2. Désinstaller, réinstaller, activer ; répéter une deuxième fois. Ne redémarrer ni Chrome ni le
   téléphone. Si « Réessayer » échoue, relever la ligne « Code ».
3. Vérifier séparément le rappel et une notification d'ami.
4. iPhone (app de l'écran d'accueil) et navigateur : aucun conseil Android, aucun changement.

Un téléphone affiché « prêt » ne prouve pas la réception : seul le message reçu, Lumen fermé, compte.

### Recette du 30/12 : Chrome décide seul, quelle mémoire ?

Ligne relevée : `android=on chrome=denied query=denied asked=denied/16ms`. Chrome a répondu sans
interroger Lumen : son réglage de notifications pour le site vaut « bloqué ». Lu dans les sources de
Chromium (`main`, pas sur l'appareil), ce réglage a deux origines possibles, toutes deux gardées sur
disque (un arrêt forcé ne les efface pas) :

- **délégation à Lumen** (`twa_permission_registry`, `InstalledWebappPermissionStore`) : prioritaire
  sur le réglage propre de Chrome, mise à jour seulement au premier lien app-site de chaque processus
  Chrome (`InstalledWebappRegistrar.registerClient`) ou par une demande transmise à Lumen. Les
  paramètres du site dans Chrome affichent alors « Géré par Lumen » ;
- **réglage propre de Chrome pour le site** quand l'app n'est pas reliée : à la désinstallation,
  `NotificationChannelPreserver` restaure la valeur qu'avait le site avant la première installation,
  « bloqué » compris, et la réinstallation ne la remplace qu'une fois l'app reliée de nouveau.

Changer l'interrupteur Android de Lumen ne prévient pas Chrome : son récepteur n'écoute que la
désinstallation et l'effacement des données (`InstalledWebappBroadcastReceiver`). L'app ne peut pas
forcer le lien : aucun nouvel AAB ne change ce comportement ([Android Browser Helper #647](https://github.com/GoogleChrome/android-browser-helper/pull/647)
le note aussi). Sources : [délégation](https://source.chromium.org/chromium/chromium/src/+/main:chrome/android/java/src/org/chromium/chrome/browser/browserservices/permissiondelegation/),
[ordre des réglages](https://source.chromium.org/chromium/chromium/src/+/main:components/content_settings/core/common/content_settings_enums.mojom),
[aide Chrome](https://support.google.com/chrome/answer/3220216?co=GENIE.Platform%3DAndroid).

Désormais, quand « Réessayer » reçoit `denied` en moins de 100 ms, le message nomme le réglage du
site dans Chrome (⋮ › Paramètres › Paramètres des sites › Notifications, chemin de l'aide Chrome) :
s'il bloque `lumen.nopuna.fr`, l'autoriser ; sinon, redémarrer une fois. Ce chemin ne contourne pas
la délégation : il ne sert que si Chrome n'a pas relié l'app. Que ce soit le cas du Pixel 6 reste à
constater.

## Activation suspendue sans fin (#1381, 20 décembre 2026)

Constat dans l'app Android (web 1.11.1+1026), sur l'écran Notifications V2 :

- le rappel reste sur « Autorisation ou inscription en cours » ;
- « Défis de mes amis » reste sur « Un instant… ».

Les boutons restent désactivés jusqu'à la relance de l'app. Les lectures `lumen_daily_push_v1` et `lumen_social_push_v1` venues d'Android répondaient toutes, mais aucune activation n'a été enregistrée. L'attente se situait donc dans le téléphone, avant l'appel `enable`.

Cause : les étapes du navigateur étaient attendues sans limite. Dans l'app, la permission passe par l'app (délégation), puis l'abonnement par Chrome. Une seule promesse sans réponse figeait l'écran sans code d'échec. Côté rappel, elle bloquait aussi toute inscription suivante (file `registering`).

Correctif (web seulement) :

- chaque étape des deux clients a sa limite (`PUSH_STEP_LIMITS_MS`) :

  | Étape | Limite |
  | --- | --- |
  | permission (le temps de répondre au dialogue Android) | 120 s |
  | service worker | 15 s |
  | lecture ou retrait de l'abonnement | 10 s |
  | abonnement | 30 s |
  | appel serveur | 20 s |

- un dépassement échoue sous le nom de l'étape, par exemple `daily_push_subscribe_timeout` ou `social_push_permission_timeout` ;
- le rappel affiche ce nom dans le code d'échec, sur l'appareil seulement (#1034). Les notifications d'amis affichent leur message d'échec ;
- le geste suivant n'attend plus la tentative restée sans réponse.

L'étape qui ne répond pas sur l'appareil du constat reste à identifier : le code affiché au prochain essai la donnera.

## État audité le 24 novembre 2026

### Recette privée du 27 novembre 2026 (#1034)

Le retour Android après la version web 1.11.1+804 a révélé un second prérequis
dans le wrapper : `BillingDelegationService` hérite déjà du service de délégation
des notifications, mais le manifeste omettait `POST_NOTIFICATIONS` et
`NotificationPermissionRequestActivity`. Le correctif les déclare avec une
activité non exportée et l'icône monochrome existante. Android Browser Helper
peut alors traiter la demande issue du clic web explicite. Rien n'est demandé
automatiquement au démarrage. Cette correction exige un **nouveau paquet Android
installé** ; une publication web ou une mise à jour du service worker ne modifie
pas le manifeste de l'application déjà installée. La compilation CI et les
contrôles du manifeste ne prouvent pas la réception sur appareil physique.
Pendant une demande, l'interface affiche l'opération en cours au lieu du seul
état « Rappels désactivés » ; après un échec résolu, le bouton redevient utilisable.

Références du parcours natif : [activité de permission ABH](https://github.com/GoogleChrome/android-browser-helper/blob/main/androidbrowserhelper/src/main/java/com/google/androidbrowserhelper/trusted/NotificationPermissionRequestActivity.java),
[service de délégation AndroidX](https://developer.android.com/reference/androidx/browser/trusted/TrustedWebActivityService).

Le menu **Compte → Notifications** était absent car `daily_push=false` masquait
les réglages pour tous les comptes. Le serveur accepte désormais soit ce drapeau
public, soit la capacité privée `daily_push_preview`, valide et non expirée pour
le compte courant. La migration n'accorde cette capacité à personne. L'opération
de recette l'accorde séparément aux seuls comptes nommément autorisés, dont le
propriétaire. Le drapeau public reste désactivé. Le lot de 18 h revalide cette même
autorisation pour chaque destinataire avant d'envoyer.

Après une mise à jour de Lumen, se connecter au compte autorisé, ouvrir **Mon espace →
À propos → Notifications**, puis choisir **Activer sur cet appareil** et accepter la permission
du navigateur. Sur iPhone, ouvrir la PWA installée sur l'écran d'accueil avec un
système compatible Web Push. Une permission refusée se rétablit dans les réglages
du navigateur ou du système. Le menu indique les appareils non compatibles.

Le bouton **Envoyer ou vérifier le test** apparaît après l'inscription de cet
appareil. Un clic demande un test immédiat, même hors de la fenêtre de 18 h et
après avoir terminé le défi. Recliquer quelques secondes après consulte le résultat
sans nouvel envoi. Une seule tentative par appareil, endpoint et jour de Paris
est autorisée. Le succès affiché signifie que le fournisseur a accepté le message,
pas que l'appareil l'a reçu. Vérifier la notification « Test · Défi du jour »
(FR/EN/ES), puis son ouverture dans le défi. La réception réelle reste à constater.

`lumen_daily_push_test_v1` vérifie la session réelle, le propriétaire, la capacité,
le consentement et l'appareil avant de réserver puis de mettre en file un appel
au worker. Aucun secret ne sort de SQL/Vault. Le worker n'accepte que le secret
du job et une réservation UUID bornée. `lumen_authorize_test_push_v1` est réservé
au service et revalide le consentement, la capacité et la souscription avant une
autorisation unique. `push_test_dispatches` est privé, sous RLS, avec effacement
par compte et rétention de sept jours. Ses tickets et tags sont distincts de ceux
du rappel quotidien. Les issues restent en cours tant que la réception du test
par le propriétaire n'est pas démontrée.

Impact Free-first de la recette, par appareil et par jour : au plus un appel Edge
et un appel fournisseur ; un RPC par clic explicite, sans polling ni Realtime.
Les consultations répétées ne relancent aucun HTTP. Le job quotidien conserve
son contrôle SQL de travail dû avant HTTP. Révoquer `daily_push_preview` suspend
la recette privée ; couper seulement le drapeau public ne révoque pas cette
autorisation dédiée. Ne pas accorder cette capacité publiquement et ne pas
activer `daily_push` avant la décision distincte du propriétaire.

Les tests JS couvrent le menu, le consentement, l'isolation de compte, les tags
et le dispatch distinct. `scripts/fixtures/private-push-rehearsal-1034.sql`
vérifie les droits, l'inscription, la révocation et la déduplication avec un
transport synthétique. La CI réapplique deux fois la migration et rejoue les
contrats historiques de préférences et de dispatch.

- La réception Web Push existe dans le service worker de Lumen. Le client public
  historique enregistre une permission appareil et envoie ses choix à la
  fonction Supabase lumen-push, absente du dépôt.
- La version 13 de cette fonction tourne en production à la date de l’audit.
  Son job horaire envoie un rappel générique. Les colonnes historiques de
  rappel quotidien sont activées par défaut à 19 h et ne prouvent aucun
  consentement spécifique au Défi du jour.
- La version historique doit être revue avant la mise en service de la V1.
  Son code contient des identifiants secrets et ses opérations de souscription
  ne vérifient pas systématiquement le propriétaire. La remédiation et la
  rotation doivent être coordonnées avec le propriétaire et les parcours
  historiques #18. Les secrets restent hors Git et hors des rapports.
- Web Push évite un nouveau moteur pour Chrome desktop et Android TWA. Sur
  iPhone, la notification web nécessite une application ajoutée à l’écran
  d’accueil sur les versions compatibles et un geste utilisateur explicite.
  Vérifier l’installation TWA et iOS sur de vrais appareils avec le worker
  retenu avant d’annoncer la disponibilité. [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

## Contrat de la V1

La migration conserve les données historiques et crée trois tables privées dans
`lumen_commands`. `push_preferences` possède le choix quotidien et sa révision,
avec un état absent équivalent à désactivé. `push_devices` possède l’abonnement
et le fuseau de chaque appareil. `push_configuration` contient la clé publique
VAPID du déploiement. L’autorisation du système et la souscription du navigateur
restent propres à l’appareil. Les deux tables d’utilisateur suivent le processus
d’effacement Lumen. L’export conserve le choix et les métadonnées d’appareil.
Il masque l’endpoint et les clés de souscription.

`lumen_daily_push_v1` expose une réponse sans données d’abonnement. Son compte
provient d’une session Auth encore valide pour un profil Lumen. Le client
passe son identifiant de compte attendu pour bloquer un changement de compte
pendant une requête. Les options sont `read`, `enable`, `disable`, `unlink` et `refresh`.
La réponse donne la version du contrat, la disponibilité, l’état quotidien du
compte, le statut du seul appareil demandé, la révision, l’heure de rappel et
la clé publique si la fonctionnalité est disponible.

- `enable` nécessite une confirmation explicite, le numéro de révision actuel,
  un appareil, un abonnement d’un fournisseur Web Push prévu, un fuseau IANA
  et une langue FR, EN ou ES. Elle enregistre le choix et l’appareil ensemble.
- `disable` désactive le rappel au niveau du compte et avance la révision.
  `unlink` supprime l’abonnement d’un appareil du compte et avance aussi la
  révision. Les deux commandes restent disponibles si le drapeau est coupé.
- `refresh` actualise le fuseau, la langue et l'activité d'un appareil déjà
  inscrit. Elle requiert l'accord et la révision en cours. Le navigateur
  la déclenche au retour dans Lumen après un changement ou au bout de 30 jours
  d'activité depuis le dernier enregistrement. L'accord, sa révision et les
  clés de l'inscription restent identiques.
- Une révision périmée est refusée. Relire l’état serveur avant toute nouvelle
  action. Si une réponse de désactivation est perdue, la relecture peut prouver
  que le choix est déjà désactivé. Une requête en attente ne vaut pas accord.
- Le drapeau `daily_push` est à `false` au départ. Sans clé publique configurée,
  le service reste indisponible même si le drapeau est activé. Les anciennes
  permissions ou lignes d’abonnement n’accordent aucun nouveau consentement.

## Réglage et réception dans Lumen

Le menu de compte affiche le réglage quand l’inscription est disponible ou
qu’un compte a déjà donné son accord. La première proposition suit un résultat
officiel confirmé. « Plus tard » masque les propositions suivantes sur cet
appareil, sans fermer l’accès volontaire au réglage. La permission système
n’est demandée qu’au clic d’activation. Le réglage distingue le choix du
compte de la permission et de la souscription de l’appareil.

Le worker sous `/src/ui/notifications/` garde sa propre inscription.
Le rappel expiré est ignoré ou fermé au clic. La destination est le défi
courant de la même origine. Lors d’une déconnexion ou de la connexion d’un autre
compte, le client tente de couper la réception locale et de retirer l’inscription de
cet appareil (#1349 : plus pour une page sans compte connu).
Le worker de la page principale conserve le traitement historique.

## Réservation et envoi (#1034)

Quatre RPC sont réservées au rôle serveur. Elles utilisent l’horloge de la base.
La réserve découvre au plus 50 appareils par appel entre 18 h et 18 h 15
dans leur fuseau IANA. Elle exige `daily_challenge` et l'autorisation push du compte
(`daily_push` ou capacité privée de recette), une
clé publique configurée, une grille publiée pour la date de Paris, le
consentement en cours et un appareil actif. Une partie terminée dans
`daily_runs` exclut tous les appareils du compte. Le ticket de réserve dure
90 secondes au plus et ne contient aucun abonnement.

- `lumen_reserve_daily_push_v1` reçoit `p_limit`. Elle renvoie une liste
  de tickets contenant chacun `reservationId`. Deux opérateurs concurrents
  ne peuvent pas réserver deux fois le même appareil ou le même endpoint
  pour un jour de Paris.
- `lumen_authorize_daily_push_v1` reçoit `p_reservation_id`. Elle vérifie
  à nouveau la disponibilité, la partie terminée, la révision du consentement
  et l’abonnement exact. Au premier passage autorisé, elle renvoie
  `reservationId`, `challengeDay`, `expiresAt`, `locale`, `vapidPublicKey`
  et `subscription`. L’expiration correspond à la première limite entre
  18 h 15 sur l’appareil et minuit à Paris.
- `lumen_finish_daily_push_v1` reçoit `p_reservation_id` et `p_outcome`.
  Elle conserve le premier résultat terminal parmi `sent`, `expired`,
  `rejected` et `ambiguous`. Seuls les retours 404 ou 410 du fournisseur
  justifient `expired`, qui peut supprimer l’abonnement exact utilisé.
  Un changement des clés ou de l’appareil entre-temps empêche cette purge.
- `lumen_cleanup_daily_push_v1` marque les tickets de réserve périmés
  comme ignorés et les envois autorisés sans résultat comme ambigus.
  Elle purge les tickets de réservation vieux de plus de sept jours
  de Paris et les appareils sans renouvellement depuis 90 jours.

L’autorisation ne peut fournir les données d’envoi qu’une fois. Si sa réponse
est perdue ou si le fournisseur ne donne aucun résultat certain, le
traitement ne réessaie ni l’autorisation ni l’envoi. Un rappel peut alors
être manqué, en échange d’une protection contre la double notification.
Aucune clé privée ni donnée brute d’abonnement ne figure dans les tickets
de réserve. Le journal de déduplication contient seulement des empreintes et
des métadonnées de réservation. Les deux suivent l’effacement Lumen.

## Envoi du rappel et mise en service

La fonction Edge `lumen-daily-push-dispatch` utilise le transport Web Push
épinglé et un secret Bearer propre au job. Configurer hors Git
`LUMEN_DAILY_PUSH_JOB_TOKEN`, `LUMEN_DAILY_PUSH_VAPID_SUBJECT`,
`LUMEN_DAILY_PUSH_VAPID_PUBLIC_KEY` et `LUMEN_DAILY_PUSH_VAPID_PRIVATE_KEY`.
La paire VAPID est dédiée à la nouvelle inscription. La clé publique
du drapeau et celle utilisée par l’envoi doivent concorder.
Le mode `--no-verify-jwt` laisse la fonction authentifier le job avec son
secret distinct de la clé Supabase de service. Conserver les deux secrets
côté serveur.

Le job appelle la fonction en POST sans paramètre toutes les cinq minutes
lorsqu’il est déployé. Une exécution traite jusqu’à 20 réservations, quatre
en parallèle. L’autorisation SQL est requise juste avant le fournisseur.
Une réponse ambiguë ne déclenche aucun nouvel envoi. Un 404 ou un 410 permet
le retrait exact d’un abonnement périmé. Le POST avec `?action=cleanup` est
réservé au même job pour l’entretien périodique. Les réponses exposent des
comptages agrégés, sans identifiant, endpoint ni secret.

La migration, la fonction et le job doivent passer par un environnement
isolé et une recette réelle avant l’activation. La PR n’installe aucun job.

## Étapes de livraison

1. Valider le réglage Compte, la permission et l'inscription volontaire en
   environnement isolé. Le nouveau rappel reste désactivé en production.
2. Raccorder la fonction et le job sur l'environnement de recette
   ([#1034](https://github.com/Anuponk/lumen/issues/1034)). Vérifier la clé
   VAPID, l'autorisation juste avant envoi et le retrait des abonnements expirés.
3. Faire la recette sur TWA Android, PWA iPhone installée et desktop, avec des
   comptes isolés. Vérifier le geste de consentement, les trois langues, la
   révocation, les deux appareils, minuit Paris, le changement de fuseau et une
   charge en lot. À cinq minutes par lot, un appel périodique représente au
   plus 8 928 invocations sur 31 jours, avant les appels interactifs et les
   autres services de l’organisation. Vérifier la consommation réelle avant
   d’activer un job. [Quotas des Edge Functions Supabase](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations)
4. Traiter les catégories sociales et de résultats dans [#1035](https://github.com/Anuponk/lumen/issues/1035). Réutiliser la collecte
   d’événements autorisée de #708 pour la mesure agrégée dans [#1036](https://github.com/Anuponk/lumen/issues/1036).

La migration et le code sont des opérations séparées du passage en production.
Le lot public nécessite des secrets fournis hors Git et le feu vert actif
du propriétaire après la recette ; la recette privée suit l'autorisation du
26 novembre décrite plus haut. Pour suspendre le service V1, révoquer les capacités
de recette, couper le drapeau
et arrêter le job de livraison une fois qu’il existe. Conserver les retraits
d’accord et les abonnements sous leur contrat de stockage.

## Vérification automatisée

`scripts/notification-settings-tests.mjs` (#1349, #1035) rejoue sur un serveur factice
conforme au contrat la session inconnue, la déconnexion puis le retour du même compte,
l'abonnement expiré, l'autre compte, le téléphone retiré, la révision périmée et le
deuxième appareil, puis chaque état de l'écran.
`scripts/v2-notification-settings-browser-tests.mjs` les parcourt sur la vraie page à
320 × 568 et 390 × 844. Aucun appareil réel ni service de notification n'est contacté.
Les cas #1381 y simulent une permission et un abonnement qui ne répondent jamais. Pour le rappel comme pour les amis, l'écran sort de « en cours » avec le nom de l'étape, et le geste suivant aboutit.

`scripts/fixtures/daily-push-1032.sql` applique les contrôles de droits du rôle
hébergé, la séparation compte/appareil, le drapeau coupé, le consentement
explicite, la révocation avec révision et le masquage des clés dans l’export.
Le workflow de régression SQL existant applique deux fois la migration sur un
PostgreSQL isolé. Il ne contacte aucun service de notification.

`scripts/fixtures/daily-push-dispatch-1034.sql` exécute le contrat de réserve
et de nettoyage. Les cas couvrent le passage à l’heure d’été en France, le
changement de jour à Paris pendant 18 h à Chicago, la révocation et la
complétion entre la réserve et l’autorisation, l’échec ambigu et la purge
conditionnelle. Aucun fournisseur n’est contacté par ce test.
