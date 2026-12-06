# Analytics #1078 — écrans consultés

Statut : développé le 01/12/2026 après la décision du propriétaire (cadrage de #1078 : mesure dans Supabase, compteur plutôt que chronologie, sans accord préalable du joueur). PostHog (#1080) est en pause. Coordination : #1044 (journal de la boutique), #708 (cockpit), #1036 (notifications).

## 1. Ce qui est mesuré

Pour un **compte connecté**, le nombre de fois où chaque écran de la V2 est ouvert, par jour (heure de Paris), avec l'écran d'où l'on vient.

| Écran compté | Ce que c'est |
|---|---|
| `play` | onglet Jouer (accueil et grille) |
| `sky` | Mon ciel, vue d'ensemble |
| `constellation` | détail d'une constellation |
| `challenges` | onglet Défis |
| `rankings` | classements d'aventure et de quête |
| `social` | onglet Social |
| `account` | Mon espace |

Une **ouverture** est une arrivée sur un écran. Y rester, le voir se rafraîchir ou retoucher le même onglet ne compte pas. Une victoire, un tutoriel ou un dialogue par-dessus le jeu ne sont pas des écrans.

## 2. Ce qui n'est pas mesuré

- Aucun horaire de visite, aucun ordre au-delà de « vient de », aucune session, aucune durée.
- Aucun geste de jeu, aucun contenu.
- Les **invités** : seuls les comptes connectés sont comptés.
- La **boutique** : ses ouvertures sont déjà mesurées par le journal #1044 (`commerce_events`) et ne sont pas comptées deux fois.
- La V1 : seule la navigation V2 est instrumentée.
- Rien d'antérieur au déploiement : aucune visite passée n'est reconstituée.

## 3. Stockage

Table `lumen_commands.screen_views` (RLS, aucun accès client direct) : une ligne par compte, jour, écran et écran précédent, avec un compteur. Le volume est borné par le nombre de combinaisons, quelle que soit l'activité.

Écriture uniquement par `public.lumen_track_screens(p_batch_id, p_views)` :

- lots de 20 compteurs au plus ;
- **idempotent** : chaque lot porte un identifiant, un lot renvoyé compte une fois (`screen_view_batches`, conservé 8 jours) ;
- jour accepté entre aujourd'hui et sept jours en arrière, heure de Paris ;
- 500 ouvertures par compte et par jour au plus ;
- élément invalide ignoré sans refuser le lot ; le jeu n'est jamais bloqué ;
- purge à 90 jours à chaque écriture ; effacement avec le compte (`lumen_privacy.policy()`).

## 4. Côté joueur

`src/analytics/screen-journal.js`, alimenté par la barre V2 (`v2-shell.js`, rappel `onState`) :

- compteurs tenus **en mémoire uniquement** pendant la navigation : rien n'est écrit dans le stockage local tant que le joueur change d'écran ;
- envoi au passage en arrière-plan, ou 30 secondes après la dernière ouverture ;
- seul un lot dont l'envoi a échoué est conservé localement (clé `lumenScreenJournalV1:<compte>`, 5 lots au plus), puis retiré dès qu'il est envoyé ;
- **aucun polling**, et aucune relance automatique après un échec : le prochain déclencheur réessaie avec le même identifiant de lot ;
- compteurs séparés par compte ; le changement de compte remet la chaîne à zéro et abandonne ce qui était encore en mémoire.
- #1251 : chaque envoi porte la plateforme (`web`, `android_app`, `ios_pwa` ; `unknown` avant) et, s'il y en a, les clôtures de tentatives non gagnées ; l'opposition « Mesure d'audience » de Mon espace arrête aussi ces compteurs ([ANALYTICS_1251](ANALYTICS_1251.md)).

Empreinte volontairement minimale. Une première version écrivait les compteurs dans le stockage local à chaque ouverture ; sous forte charge, la suite `campaign-resume-browser-tests.mjs` échouait alors de façon répétée (progression locale préparée par le test non reprise après rechargement). Le mécanisme exact n'a pas été isolé ; l'écriture a été retirée du chemin de navigation et l'échec ne se reproduit plus. Le constat est suivi à part.

## 5. Lecture dans le cockpit

**Analytics › Acquisition & engagement › Écrans consultés**, par `public.lumen_admin_screen_adoption(p_days, p_include_internal)` : capacité `analytics_cockpit` vérifiée côté serveur, `anon` refusé, agrégats uniquement, aucun identifiant de compte.

| Indicateur | Définition | Dénominateur |
|---|---|---|
| Comptes ayant ouvert Lumen | au moins un écran compté sur la période | — |
| Comptes ayant joué | au moins une tentative de quête (`ranking_runs`) depuis le début de la mesure | — |
| Uniquement les grilles | comptes dont le seul écran compté est Jouer | comptes ayant ouvert Lumen |
| Visiteurs d'un écran | comptes distincts l'ayant ouvert | comptes ayant ouvert Lumen |
| Ouvertures par visiteur | ouvertures / visiteurs | visiteurs de l'écran |
| Journées-visiteurs | couples compte-jour distincts | — |
| D'un écran à l'autre | ouvertures et comptes distincts par couple « depuis → vers » | — |

« Ouvrir Lumen » et « jouer » ne sont jamais confondus : un compte peut ouvrir Mon ciel sans lancer de quête, et inversement une tentative reprise n'ouvre pas forcément un nouvel écran.

Période : celle du cockpit, bornée à 90 jours. Comptes internes exclus par défaut, inclus sur demande. Un jour antérieur au premier compteur est « non mesuré », jamais 0 ; si la période entière précède la mesure, aucune valeur n'est affichée.

Lecture : une seule, à l'ouverture de la section ou au changement de la période ou du périmètre ; réponse réutilisée jusqu'à « Actualiser ».

Le cockpit desktop propose aussi ces compteurs dans l'Explorateur (#1252) : ouvertures et comptes distincts, par date, écran, écran d'origine ou joueur, hors comptes internes. Voir [Cockpit Central](COCKPIT_CENTRAL_1213.md#croisements-séries-écrans-rappels-et-favoris-1252).

## 6. Limites

- Corrélation, pas causalité : une transition fréquente ne dit pas pourquoi.
- Les compteurs encore en mémoire sont perdus si l'app est tuée sans passer en arrière-plan : la mesure sous-estime alors légèrement. Un lot en échec attend localement la prochaine ouverture connectée ; au-delà de sept jours il est refusé.
- Pas de parcours sur plusieurs écrans : seul l'écran précédent est connu.
- Échantillon actuel très faible : les taux sont affichés avec leurs effectifs.

## 7. Base légale et information

Intérêt légitime, mesure limitée à des compteurs par compte connecté, décrite dans la politique de confidentialité (version du 1er décembre 2026, FR/EN/ES), conservation 90 jours. Décision du propriétaire du 01/12/2026 : pas d'accord préalable, comme pour le journal de la boutique.
Depuis #1251 (6/12/2026), ces compteurs relèvent de la mesure d'audience exemptée de consentement, avec opposition par appareil, et sont purgés à 90 jours pour tous les comptes.

## 8. Coût Supabase

Estimation du 01/12/2026 (6,5 comptes actifs par jour, 15 ouvertures par journée-compte) : environ 100 lignes par jour au plus, 2 Mo sur 90 jours, soit moins de 0,5 % du plan gratuit ; une vingtaine d'appels d'écriture par jour ; une lecture agrégée par ouverture de la section. À remesurer après un mois de collecte.
