# Mesure d'audience exemptée de consentement (#1251)

Suite de l'audit #1209 ([ANALYTICS_1209](ANALYTICS_1209.md), §3). Décision du
propriétaire du 6/12/2026 : activer P1, P2 et P3 sur la base de la **mesure d'audience
exemptée de consentement** (cadre CNIL). Ce document décrit ce qui est implémenté ; il
ne constitue pas un avis juridique (points ouverts au §6).

Migration : `supabase/migrations/20261206200000_audience_measurement_1251.sql`.
Client : `src/analytics/audience.js`, `src/analytics/events.js`,
`src/analytics/screen-journal.js`, `src/game/attempt-engine.js` (`onClose`),
câblage dans `src/ui/game-screen.js`.

## 1. Périmètre

| | Collecte | Où | Unité |
|---|---|---|---|
| P1 | `attempt_started`, `attempt_abandoned` (instrumentation existante) | `lumen.analytics_events`, `properties.basis='audience'` | une ligne par compte × événement × tentative |
| P2 | clôture d'une tentative **non gagnée** : `abandoned` (abandon explicite) ou `replaced` (son emplacement est écrasé par une autre tentative) | `lumen_commands.attempt_closures` | une ligne par compte × tentative |
| P3 | plateforme `web` / `android_app` / `ios_pwa` des écrans ouverts (#1078) | `lumen_commands.screen_views.platform` (dans la clé) | compteur par compte × jour × écran × écran précédent × plateforme |

- **Comptes connectés uniquement** (`commerceSignedIn()` : connecté et hors QA). Le jeu
  invité n'est pas mesuré ; le serveur refuse toute ligne `basis=audience` sans compte.
- Les autres événements de `trackLumenEvent` (ouvertures, aides, partage, acquisition…)
  restent derrière la permission facultative `analyticsAllowed()`, toujours absente en
  public ([recommandation #708](ANALYTICS_COLLECTE_RECOMMANDATION.md)).
- Le Défi du jour et les défis sociaux (`mode='challenge'`) ne produisent pas de
  clôture : `daily_runs` les mesure déjà. P1 suit l'instrumentation existante, qui
  inclut l'événement `attempt_started` des défis.
- Une victoire n'est jamais une clôture (état `COMPLETED`). Une tentative jamais reprise
  ni remplacée reste sans clôture ; `clear()` (changement de compte, reprise de la
  frontière de campagne) ne clôt rien. **Absence de clôture ≠ victoire.**

## 2. Données

- **P1** : liste fermée côté client (`audienceProperties`) et côté serveur
  (`jsonb_each` filtré) : `attempt_id`, `attempt_mode`, `entry_point`, `reason`,
  `stable_quest_id`, `quest_ordinal`, `grid_revision`, `active_seconds`, `reset_count`,
  `assistance_used`, `mistake_committed`, `app_version`, `platform`, `traffic_type`,
  `qa_mode`. Jamais de nom de constellation, de canal d'acquisition, de texte libre.
  `anonymous_id` reste l'identifiant aléatoire de l'appareil (même contrat que les autres
  lignes, pour que la revue d'effacement par acteurs vérifiés reste inchangée) ; le
  `session_id` est la session de 30 minutes existante. Taille ≤ 2 Ko.
- **P2** : `quest_id`, `kind` (`new`/`replay`), `outcome`, `active_seconds` (temps
  `RUNNING` de l'attempt engine : pauses, menus et arrière-plan exclus, plafonné à 6 h),
  `hints`, `verifies`, `guided` (compteurs d'aide de la tentative), `mistake` (au moins
  une erreur engagée : le nombre d'erreurs n'est pas connu), `platform`, `app_version`,
  `closed_at` (heure client vérifiée : ni future de plus de 10 min, ni antérieure à
  30 jours).
- **P3** : `platform` = `android_app` (application Android : version native, lancement
  `android-app://` ou mémorisé pour l'onglet), `ios_pwa` (iOS ajouté à l'écran
  d'accueil), sinon `web` (navigateurs et PWA Android compris). Lignes antérieures :
  `unknown` (« non mesuré », jamais « web »).

## 3. Transport (Free-first)

- **P1** : un appel `lumen_track_event` au début et à l'abandon explicite d'une
  tentative, comme l'instrumentation existante ; dédupliqué en mémoire (≤ 200 clés) et
  sur le serveur (index unique partiel). Perdu hors ligne (meilleur effort, pas de file).
- **P2/P3** : aucun nouvel appel. `lumen_track_screens` gagne deux paramètres par défaut
  (`p_platform`, `p_closures`) ; la signature `(text, jsonb)` est remplacée (pas
  d'ambiguïté PostgREST) et l'appel #1078 continue de fonctionner. Une clôture est
  écrite **une fois** en stockage local (`lumenAttemptClosuresV1:<compte>`, ≤ 30) au
  moment où la tentative se termine, part avec le prochain envoi des compteurs (arrière-
  plan ou 30 s après la dernière navigation, ≤ 10 par appel), ou seule si aucun compteur
  n'est dû, et quitte le stockage après réponse. Renvoi sans double comptage : clé
  primaire `(user_id, attempt_id)`, traitée avant la déduplication du lot.
- Serveur antérieur (`PGRST202`) : les compteurs repartent par l'appel `(lot, vues)`,
  les clôtures attendent (bornées) un serveur à jour.
- Bornes serveur : 10 clôtures par appel (`22023` au-delà), 300 par compte et 24 h,
  400 événements P1 par compte et 24 h ; un élément invalide est ignoré, le jeu n'est
  jamais refusé.

## 4. Opposition, invités, effacement, export, conservation

- **Opposition** : Mon espace → Données et confidentialité → case « Mesure d'audience »
  (cochée par défaut, `lumenAudienceOptOutV1` = `1` quand décochée). Par appareil, sans
  appel serveur. Décocher arrête P1, P2 et les compteurs d'écrans (#1078, P3 compris) et
  oublie ce qui attendait sur l'appareil. Le signal Global Privacy Control du navigateur
  vaut opposition (case désactivée, message). Les lignes déjà reçues suivent la
  conservation ci-dessous.
- **Invités** : non mesurés par P1 à P3 (client et serveur). Seul leur passage par l'écran
  de compte de la quête 6 l'est, par la quatrième collecte ([ANALYTICS_1360](ANALYTICS_1360.md)),
  et le déroulement de leur partie, par la cinquième ([ANALYTICS_1504](ANALYTICS_1504.md)).
- **Nouveaux joueurs** : l'origine de leur première arrivée, une seule fois, est la sixième
  collecte ([ACQUISITION_1507](ACQUISITION_1507.md)), sous la même opposition.
- **Effacement / export** : `attempt_closures` entre dans `lumen_privacy.policy()`
  (chaîne `policy_before_audience_1251`, `install_guards()`), donc dans la revue
  d'effacement et l'export ; `analytics_events` et `screen_views` y étaient déjà.
- **Conservation** : P1 et P2, **13 mois** au plus ; écrans (#1078/P3), 90 jours. Purges
  bornées à chaque écriture, pour **tous** les comptes (index partiel `occurred_at` des
  lignes `audience`, index `closed_at`, index `day`) : la durée tient aussi pour un
  compte qui ne joue plus, tant qu'un autre écrit (aucune tâche planifiée).
- **Lecture** : `public.lumen_admin_audience_1251(p_days 1–90, p_include_internal)`,
  capacité `analytics_cockpit`, agrégats seulement (événements par plateforme, clôtures
  par issue/type/plateforme avec médiane de temps actif, part avec aide/erreur, écrans
  par plateforme), comptes internes exclus par défaut, `measuredSince` par source. Les
  rapports existants de friction (`lumen_admin_quest_metrics`) lisent P1 sans
  changement. L'intégration au Cockpit (explorateur) relève de #1252.

## 5. Vérification

- SQL : `scripts/fixtures/audience-measurement-1251.sql` (job canonical-ledger, après
  #1216 sur `lumen_test`, migration rejouée deux fois) : refus invité, chemin historique
  inchangé, propriétés réduites, unicité, rejets (plateforme, taille, identifiant,
  événement), purge 13 mois sans toucher l'historique, clôtures (bornes, heure,
  idempotence et renvoi), plateforme dans la clé, appel #1078, purges globales, lecture
  agrégée (droits, comptes internes, aucun identifiant), revue d'effacement, cascade.
- Node : `scripts/audience-1251-tests.mjs` ; Chromium : `v2-sky-browser-tests.mjs`
  (opposition dans Mon espace).
- Production : la migration doit précéder la publication Web, sur accord du
  propriétaire (non appliquée par cette PR).

## 6. Points juridiques ouverts (propriétaire)

1. Qualification CNIL : l'exemption vise les traceurs de mesure d'audience (art. 82) ;
   vérifier que des mesures **par compte connecté** (identifiant de compte côté serveur,
   pas seulement un traceur) restent dans ce cadre et que la base « intérêt légitime »
   (art. 6.1.f) est documentée dans le registre (#316) avec une mise en balance.
2. Public familial / mineurs : la mesure s'applique par défaut, y compris à un compte
   tenu par un mineur ; à confirmer.
3. Opposition par appareil plutôt que par compte ; pas d'effacement rétroactif des
   lignes déjà reçues lors de l'opposition (seulement conservation bornée).
4. Durée de 13 mois pour les tentatives (pas de table d'agrégats : les rapports lisent
   les lignes brutes) ; 90 jours suffiraient si les comparaisons annuelles ne sont pas
   utiles.
5. Les compteurs d'écrans (#1078), jusque-là présentés comme intérêt légitime sans
   opposition dédiée, suivent désormais la même opposition.
6. Prestataire Supabase (hébergement UE, support hors UE) : la condition « pas de
   transmission à des tiers » s'entend hors sous-traitant ; à confirmer.
