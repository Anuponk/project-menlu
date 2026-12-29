# Publication web quotidienne à 05h05 (#1498)

Fusionner sur `main` et mettre en ligne deviennent deux étapes. Les PR fusionnent dès que leur
CI est verte ; le site est publié **au plus une fois par jour, à partir de 05h05 (heure de
Paris, été comme hiver)**. Google Play et les migrations Supabase sont hors périmètre.

**État : livré inactif.** Tant que les deux interrupteurs du §5 ne sont pas posés, chaque
fusion publie comme avant et la fenêtre ne fait que simuler.

## 1. Pourquoi le serveur tient l'horaire

Les tâches planifiées de GitHub partent sur ce dépôt avec plusieurs heures de retard, chaque
jour. Une fenêtre matinale tenue par GitHub serait donc manquée presque toujours, ou
publierait en pleine journée. Le cron o2switch, ponctuel, appelle toutes les dix minutes
`scripts/o2switch-deploy-monitor.sh`, qui lance `scripts/o2switch-release-window.py`.

Ce cron était un secours qui ne pouvait plus publier : il cherchait un « Lumen quality gate »
sur `main`, que les contrôles de PR ont remplacé. Il n'est donc rien retiré d'utile.

## 2. Déroulement

1. Au premier passage à partir de 05h05, la tête de `main` devient **le candidat du jour**. Il ne
   change plus, même si des PR fusionnent ensuite : elles partiront le lendemain.
2. Candidat déjà en ligne : rien n'est publié.
3. Les contrôles existants sont exigés (`o2switch-ci-status.py` : PR fusionnée et vérifiée,
   contrôles du SHA exact). En cours ou illisibles : nouvel essai au passage suivant.
4. Publication par le script existant : verrou, sauvegarde, copie, vérification du SHA public et
   des fichiers servis, restauration en cas d'échec. Trois essais au plus.
5. À 06h30, plus rien ne démarre. Sinon la version en place reste, et c'est pour le lendemain.

| Résultat | Version en ligne | Message au propriétaire |
|---|---|---|
| publié, rien à publier | candidat | non |
| contrôle en échec | inchangée ; jamais un commit vert plus ancien à la place | oui, une fois |
| contrôles non terminés à temps | inchangée | oui, une fois |
| trois publications en échec | restaurée | oui, une fois |
| aucun passage pendant la fenêtre | inchangée ; jamais de rattrapage en journée | oui, une fois |
| arrêt d'urgence | inchangée | non, voulu |

Le message part par le canal existant (Brevo, `o2switch-notify.php`). Si le cron est mort, il ne
peut prévenir personne : `release-window-watch.yml`, une fois par jour, compare la version
publique au candidat attendu et échoue, ce que GitHub signale. Son retard habituel est sans
conséquence. Il ne publie jamais.

### Parcours joueur sur la version servie (#1457)

`release-journey.yml` joue la version en ligne comme un visiteur sur mobile : version servie,
démarrage, catalogue, quête, placement au toucher, victoire, sauvegarde sur l'appareil,
rechargement, puis lecture publique du classement. Il part après une publication lancée par
GitHub et une fois par jour après la fenêtre. Sa tâche planifiée peut avoir plusieurs heures de
retard ; « Run workflow » le lance à la demande.

- **Lecture seule.** Le navigateur ne peut que lire les fichiers du site. Service de jeu, mesures
  d'audience et tout autre hôte sont refusés avant l'envoi : ni profil, ni statistique, ni
  classement, ni achat. La partie n'existe que dans un profil de navigateur jetable.
- **Échec** : l'exécution GitHub échoue et nomme la version et l'étape. Elle ne revient jamais en
  arrière seule : voir §4.
- **« Non vérifié »** (avertissement) : l'hébergeur refuse ce poste. Un second poste réessaie ; la
  version n'est ni validée ni mise en cause.
- **Non couvert** : compte connecté, sauvegarde cloud et tableau d'un classement réel. Ils se
  jouent en recette. La lecture du classement se limite à une valeur publique (« les classements
  invités sont-ils ouverts ? »), sans joueur.

## 3. Publier hors fenêtre

Réservé à un P0 ou à une exception que le propriétaire approuve : **Actions → Deploy Lumen to
o2switch → Run workflow**, motif obligatoire. Mêmes contrôles, même vérification du SHA. Le
verrou du serveur empêche deux publications simultanées, et la fenêtre suivante ne republie pas
un SHA déjà en ligne.

## 4. Arrêter, revenir en arrière

Dans le Terminal cPanel :

```bash
# Arrêt d'urgence : plus aucune publication automatique.
touch ~/lumen-private/release-stop
# Reprise.
rm ~/lumen-private/release-stop

# Retour à une version déjà publiée par ce serveur. Pose aussi l'arrêt d'urgence, sinon la
# fenêtre suivante remettrait la version retirée.
ls -t ~/lumen-releases
bash ~/lumen-staging/scripts/o2switch-cron-publish.sh --rollback <SHA de 40 caractères>
```

Le retour arrière ne touche que les fichiers du site, avec la même sauvegarde et les mêmes
vérifications. Ni Supabase, ni les données des joueurs.

**Compatibilité vérifiée avant tout changement (#1462).** `scripts/release-rollback-check.py` lit
l'historique et `scripts/release-compatibility.json` :

| Verdict | Cas | Suite |
|---|---|---|
| compatible | toutes les migrations ajoutées depuis sont classées sans effet sur un ancien client | le retour se fait |
| non prouvé | migration non classée, version antérieure à la première vérifiée, SHA illisible | refusé ; l'opérateur peut décider en écrivant son motif : `LUMEN_ROLLBACK_ACCEPTED="motif" bash … --rollback <SHA>` |
| rupture connue | migration ou format de sauvegarde local que l'ancienne version ne lit pas (#1279) | toujours refusé : corriger en avançant |

Un refus laisse le site inchangé et la publication quotidienne arrêtée. Toute nouvelle migration doit
être classée dans ce fichier, sinon le contrôle de la PR échoue.

**Marche à suivre.** 1. Le parcours joueur (§2) ou une alerte nomme la version cassée. 2. Vérifier que la
panne vient bien de la version : si la version précédente échoue aussi, ou si l'hébergeur ou Supabase
est en panne, ne pas revenir en arrière. 3. Lancer le retour. 4. Relancer **Player journey after
publication** et attendre « played » avec l'ancien SHA. 5. Corriger, publier, puis retirer
`release-stop`.

Les jeux ouverts suivent la version publiée, même plus ancienne : ils comparent le SHA, pas l'âge, et ne
rechargent jamais une partie en cours (§6).

**Le retour n'est pas automatique, exprès.** Rien ne distingue à coup sûr une version cassée d'une panne
d'hébergement, et une restauration à tort coûterait plus que quelques minutes. Aucune restauration SQL
n'est jamais lancée.

**Essai isolé du 29/12/2026** (publicateur réel, dépôt et site jetables, contrôles GitHub simulés) :
version saine jouée, version cassée publiée puis reconnue à l'étape « démarrage », retour en 1,8 s, partie
rejouée avec l'ancien SHA, 14,2 s en tout. Durée sur o2switch : non mesurée.

## 5. Activation (accord du propriétaire)

1. **Cron cPanel** : une seule ligne Lumen, décalée pour passer à 05h05 précises. L'ancienne
   valeur `*/10` fonctionne aussi, avec un départ à 05h10.

   ```cron
   5-55/10 * * * * /bin/bash /home/yuae0754/lumen-staging/scripts/o2switch-deploy-monitor.sh >> /home/yuae0754/lumen-deploy.log 2>&1
   ```

2. **Essai sans effet** : `bash ~/lumen-staging/scripts/o2switch-deploy-monitor.sh`, puis le
   cockpit (Versions & exploitation) affiche « Simulation » et un relevé récent.
3. **Serveur** : `touch ~/lumen-private/daily-release`.
4. **GitHub** : variable `LUMEN_DAILY_RELEASE` = `1` (Settings → Secrets and variables → Actions →
   Variables). Les fusions cessent alors de publier.

Dans cet ordre, aucun moment ne laisse le site sans publication. Pour tout annuler : supprimer la
variable GitHub, puis le fichier `daily-release`.

## 6. Joueurs et base de données

- Une partie en cours, même en pause, n'est jamais rechargée : le client attend une grille
  quittée, un compte synchronisé et aucune fenêtre ouverte (`canReloadForAppUpdate`,
  `app-updates.js`). Les versions déjà ouvertes gardent leurs fichiers (#1187).
- Une migration peut désormais précéder de près d'un jour le client qui l'utilise. Elle doit
  rester compatible avec la version **encore en ligne** : ajouter d'abord, retirer dans une
  publication suivante. La fenêtre n'applique jamais de migration.

## 7. Cockpit

Versions & exploitation › « Publication web quotidienne » lit `release-status.json`, écrit par le
cron à chaque passage : version en ligne et date, candidat et état de ses contrôles, PR et tickets
inclus, prochaine fenêtre, dernier résultat. Sans relevé depuis 45 minutes, le cron est signalé
silencieux. Le fichier est public et ne contient que des faits du dépôt, déjà publics.

« En ligne » ne veut pas dire « testé » : aucun ticket n'est fermé.

## 8. Vérification

- `python3 scripts/o2switch-release-window-tests.py` : trois fusions pour une publication, aucun
  changement, contrôle rouge, contrôles tardifs, fusion pendant la fenêtre, panne d'hébergement,
  fenêtre manquée, changements d'heure, arrêt, simulation, GitHub injoignable, veille.
- `python3 scripts/o2switch-deploy-tests.py` : retour arrière.
- `node scripts/cockpit-operations-tests.mjs` et son équivalent navigateur.
- Reste ouvert : le parcours joueur dans un navigateur après chaque publication (#1457, en
  attente) ; aujourd'hui, le script vérifie les pages et les modules servis.

Après la première publication réelle, noter ici sa date et son SHA, puis demander la recette.
