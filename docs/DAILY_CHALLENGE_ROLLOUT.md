# Défi du jour : recette, activation et retour arrière (#882)

Contrat technique : [DAILY_CHALLENGE.md](DAILY_CHALLENGE.md). Ce document est le
plan opérateur. Il ne vaut **ni** accord de migration en production, **ni**
activation du drapeau `daily_challenge` : chaque étape marquée 🔒 exige l'accord
explicite du propriétaire.

> **Mise à jour du 4 décembre 2026 (#1024).** Le Défi du jour est actif : drapeau
> `daily_challenge` à `true` depuis le 21/11/2026, premier défi le 23/11/2026.
> LUMEN V2 est la seule interface. Les sections 1 à 3 et 5 sont conservées comme
> historique de l'activation. La grille de recette (§4) est réécrite pour la V2, la
> matrice des contrôles est en §4 bis et le relevé réel J0–J7 en §6 bis.
> **Activation ne vaut pas conformité** : les points juridiques du §8 bis restent
> ouverts. Aucune règle du Défi n'est modifiée par cette mise à jour.

## 1. État de départ (audit du 21/11/2026, `main` @ `5bd2e30f`)

| Élément | État vérifié |
|---|---|
| PR #899 (moteur, SQL), #902 (parcours, thème, classements), #904 (bilan, mesure) | Fusionnées, CI complète verte |
| Client en production (o2switch) | Contient le mode ; entrée masquée car la RPC est absente |
| Migration `20261122090000_daily_challenge_882.sql` en production | **Appliquée le 21/11/2026** (éditeur SQL, par le propriétaire) ; contrôles §3 verts, empreinte du calendrier identique à `main` |
| Migration `20261122100000_daily_anon_revoke_882.sql` en production | **Appliquée le 21/11/2026** : `anon` ne peut plus exécuter que `lumen_daily_today` |
| Drapeau `daily_challenge` | `false` |
| Comptes de recette | `daily_preview` accordé à un compte de test ; un second y a accès via `analytics_cockpit` |
| Recette sur appareils réels | **Non effectuée** |

## 2. Prérequis avant migration 🔒

1. Lot 2 en production et recetté (#35, #888, #889) : la migration lit
   `social_friend_edges`, `ranking_members`, `ranking_auto`, `official_time`,
   `feature_flags`, `lumen.internal_capabilities` et `lumen_privacy.policy()`.
2. Sauvegarde ou point de restauration Supabase daté, juste avant.
3. Vérifier en lecture seule que ces objets existent :

```sql
select to_regclass('lumen_commands.quest_rules') is not null as quest_rules,
       to_regclass('lumen_commands.ranking_members') is not null as ranking_members,
       to_regclass('lumen.social_friend_edges') is not null as friends,
       to_regclass('lumen_commands.feature_flags') is not null as flags,
       to_regprocedure('lumen_commands.ranking_auto(timestamptz)') is not null as ranking_auto,
       to_regprocedure('lumen_privacy.policy()') is not null as erasure_policy,
       to_regprocedure('lumen_privacy.policy_before_daily_challenge()') is null as not_yet_chained;
```

La migration est transactionnelle (`begin … commit`) : une grille du calendrier
absente de `quest_rules` ou un objet manquant la fait échouer **sans effet
partiel**.

## 3. Application de la migration 🔒

- Appliquer le fichier tel quel (éditeur SQL Supabase ou `psql -v ON_ERROR_STOP=1`).
  Il est idempotent : la CI l'applique deux fois de suite. Le connecteur MCP
  Supabase refuse cette migration sans confirmation interactive : utiliser
  l'éditeur SQL.
- Appliquer ensuite `20261122100000_daily_anon_revoke_882.sql`. Les privilèges
  par défaut de Supabase accordent `EXECUTE` à `anon` sur toute nouvelle
  fonction de `public` ; révoquer `PUBLIC` ne suffit pas.
- Contrôles immédiats, en lecture seule :

```sql
select enabled from lumen_commands.feature_flags where name='daily_challenge';      -- false
select count(*), min(day), max(day) from lumen_commands.daily_puzzles;              -- 3692, 2026-11-23, 2036-12-31 (371 jusqu'au 28/11/2027 avant #1353)
select count(*) from lumen_commands.daily_runs;                                     -- 0
select has_table_privilege('authenticated','lumen_commands.daily_runs','SELECT'),
       has_table_privilege('anon','lumen_commands.daily_standings','SELECT'),
       has_function_privilege('anon','public.lumen_daily_begin(text)','EXECUTE');   -- false, false, false (après 20261122100000)
select rel, action from lumen_privacy.policy() where rel like 'daily_%' order by rel; -- 4 lignes
```

- Côté public, appeler `lumen_daily_today` sans session doit répondre
  `{"enabled":false,…}` **sans** `quest_id` : le mode reste invisible.

## 4. Recette sur appareils réels (V2)

Grille actualisée le 04/12/2026. Deux références de l'ancienne grille n'existent
plus : l'entrée par « Mes quêtes » (remplacée par la barre du bas, Jouer et
Compétition → Défis) et le bilan hebdomadaire à points (remplacé par la semaine au
chrono depuis la semaine du 30/11/2026, #1101). R16 et R17 sont ajoutés pour le
rattrapage Premium et le jour pas encore ouvert (#1152).

Le drapeau étant actif, la recette se fait avec des comptes ordinaires : la
capacité `daily_preview` n'est plus nécessaire. ⚠️ Elle ouvre aussi
`lumen_daily_preview` et `lumen_daily_override` (remplacement des grilles
futures) : à réserver à des comptes de confiance.

Les résultats de recette restent dans le classement du jour joué : utiliser des
pseudonymes de test neutres. Pour constater une clôture, la recette doit couvrir
une semaine civile complète (lundi → dimanche, heure de Paris) et le lundi suivant.

Légende résultat : ✅ conforme · ❌ défaut (ouvrir un ticket) · ⏭ non testé.

| # | Scénario | Appareil(s) | Étapes | Attendu | Résultat | Date / testeur |
|---|---|---|---|---|---|---|
| R1 | Entrées V2 | Application Android (Play), iPhone Safari, desktop | Barre du bas → Jouer : carte « Défi du jour » ; puis Compétition → Défis | Carte « Défi du jour » marquée « À jouer · 1 essai » ; Défis s'ouvre sur le défi du jour ; consulter ne lance aucune tentative | | |
| R2 | Même grille pour deux joueurs | 2 comptes, 2 appareils | Ouvrir le défi sur les deux | Même constellation, même taille, même disposition | | |
| R3 | Tentative officielle | Compte A | « Relever le défi » → résoudre avec 1 indice | Titre de la grille « Défi du jour », mode officiel et date, repère violet ; « 1 tentative officielle » ; temps officiel = temps + 15 s | | |
| R4 | Résultat et classement du jour | Comptes A et B (amis) + C (non ami) | Terminer A, B, C ; ouvrir Compétition → Défis | Podium et ligne personnelle ; filtre Général : A, B, C ; filtre Mes amis : A et B uniquement ; mêmes temps dans les deux ; aucun e-mail ni identifiant | | |
| R5 | Reprise sur un second appareil | A : téléphone puis desktop | Commencer sur le téléphone, attendre 2 min, ouvrir sur desktop | « Reprendre ma tentative », chrono ≥ 2 min (jamais 0:00) ; un seul résultat | | |
| R6 | Fin hors ligne | Téléphone | Commencer en ligne, passer en mode avion, terminer | Envoi en attente ; au retour du réseau ou via « Réessayer l’envoi » : résultat envoyé une fois, identique | | |
| R7 | Entraînement | A après R3 | « S’entraîner (non classé) » → résoudre | « Entraînement non classé » ; résultat et rang du jour inchangés | | |
| R8 | Invité | Navigation privée | Ouvrir le défi sans compte, le jouer, puis créer un compte | Pas de classement sans compte (« Connecte-toi pour être classé… ») ; la grille reste jouable ; à la création du compte, le résultat invité est rattaché une seule fois | | |
| R9 | Grille d'aventure verrouillée | Compte sans l'aventure du jour | Jouer le défi d'un jour `pack-real-adventure-*` | Grille jouable ; aventure toujours verrouillée ; éclats, badges, records et progression inchangés | | |
| R10 | Semaine au chrono et clôture | A sur une semaine complète | « Classement de la semaine » en cours de semaine, puis le lundi suivant | En cours : mention « Provisoire », coche verte par jour terminé, croix rouge par jour manqué ou abandonné, classé dès le premier défi officiel terminé (#1324, à partir de la semaine qui suit l'activation ; avant : seulement si tous les défis déjà ouverts sont terminés), rang selon le nombre de défis terminés puis la somme des temps officiels, chaque ligne au format « 6/7 · 9:30 ». Lundi : pop-up « La semaine est terminée ! » une seule fois (tous appareils), podium figé, rang personnel si classé | | |
| R11 | Minuit Paris | A, 23:55 → 00:05 | Ouvrir le défi à 23:58, lancer après 00:00 | Grille du nouveau jour, chrono de quelques secondes ; une partie commencée avant minuit se termine et compte pour la veille | | |
| R12 | Responsive | 360×640 (Android), iPhone Safari, desktop 1440 | Carte, grille, résultat, Défis, classement de la semaine | Pas de défilement horizontal ; action principale visible sans défiler ; barre du bas masquée pendant la grille | | |
| R13 | Abandon | A (autre jour) | « Abandonner le Défi du jour » pendant la tentative | « Tentative abandonnée », non classée, aucune seconde tentative ni rattrapage ce jour-là | | |
| R14 | Partage | A | Partager son résultat depuis l'écran de résultat, s'il le propose | Texte limité à ses propres chiffres, sans pseudonyme d'autrui (libellé du bouton à relever pendant la recette) | | |
| R15 | Accessibilité | Desktop clavier, OS « réduire les animations » | Parcours complet au clavier | Focus visible, filtres et jours activables, aucune animation permanente | | |
| R16 | Rattrapage Premium | Compte Premium P et compte gratuit G, un jour manqué de la semaine en cours | Défis → jour manqué | P : « Rattraper le défi » ; ouvrir ne compte pas, la tentative unique s'engage au premier geste ; le temps compte pour la semaine, pas pour le classement du jour. G : « Rattrapable avec Premium » et « Découvrir Premium », aucune tentative | | |
| R17 | Jour pas encore ouvert | A | Défis → jour postérieur au jour de Paris | « Ce défi n’est pas encore ouvert. Reviens plus tard. », un seul bouton « Retour », aucun classement, aucune tentative | | |

Les points suivants sont couverts par la CI et non par la recette manuelle :
changements d'heure (jours de 23 h et 25 h), concurrence à 6 appareils,
résultat immuable, égalités, désinscrits, effacement de compte et absence
d'écriture de campagne.

## 4 bis. Matrice des contrôles (#1024, 04/12/2026)

Preuve automatisée = rejouée à chaque CI. Elle établit le comportement du code,
pas le comportement sur un appareil réel ni la conformité juridique.

| Contrôle | Preuve existante | Statut | Action résiduelle |
|---|---|---|---|
| Tentative officielle unique, y compris en concurrence | `fixtures/daily-challenge-882.sql`, `daily-concurrency.py` (6 appareils), `daily-attempt-storage-tests.mjs` ; en production du 23/11 au 04/12 : 0 compte avec deux résultats classés le même jour | Démontré (technique) | Aucune |
| Résultat immuable, égalités, changements d'heure | `fixtures/daily-challenge-882.sql`, `daily-challenge-tests.mjs` | Démontré (technique) | Aucune |
| Classement du jour : Général et Mes amis, pages bornées | `fixtures/competition-ranking.sql`, `v2-competition-browser-tests.mjs` | Démontré (technique) | R4 sur appareils |
| Confidentialité du classement : pseudo, rang, temps ; ni e-mail ni identifiant | `fixtures/competition-ranking.sql` ; garde de compte `20261201120000_competition_account_guard_1115.sql` (pas de lecture croisée) | Démontré (technique) | Base légale de l'affichage : §8 bis |
| Semaine au chrono : provisoire, pénalités, éligibilité (tous les défis ouverts terminés), clôture lundi 0 h Paris, gel unique | `fixtures/daily-week-chrono-1101.sql`, `daily-week-tests.mjs`, `v2-week-chrono-browser-tests.mjs` | Démontré (technique) | R10 : clôture réelle non constatée sur appareil |
| Semaine classée dès le premier défi (#1324) : nombre de défis puis temps cumulé, égalités, rattrapage, bascule à une frontière de semaine, semaines figées inchangées | `fixtures/daily-week-count-rank-1324.sql`, `daily-week-tests.mjs`, `v2-week-chrono-browser-tests.mjs` (03a, 05b) | Démontré (technique) | R10 sur appareil, après activation |
| Semaines à points antérieures au 30/11 inchangées | `fixtures/daily-week-chrono-1101.sql` (semaine historique) | Démontré (technique) | Aucune |
| Rattrapage Premium : serveur seul juge, gratuit refusé, engagement au premier geste, hors classement du jour | `fixtures/daily-week-chrono-1101.sql`, `v2-week-chrono-browser-tests.mjs` | Démontré (technique) | R16 sur appareils |
| Invité : pas de classement sans compte, reçu unique, rattachement idempotent | `fixtures/daily-guest-acquisition.sql`, parcours invité navigateur | Démontré (technique) | R8 sur appareils |
| Jour pas encore ouvert (#1152) | `v2-week-chrono-browser-tests.mjs`, scénario 03b | Démontré (technique) | R17 sur appareils |
| Bilans et pop-up de clôture privés, vus une fois, effacés avec le compte | `fixtures/daily-weekly-recaps-1015.sql`, `daily-recaps-tests.mjs` | Démontré (technique) | Aucune |
| Aucune écriture de campagne (éclats, badges, records, droits) | `fixtures/daily-challenge-882.sql`, stockage isolé `daily-attempt-storage-tests.mjs` | Démontré (technique) | R9 sur appareils |
| Bornes du jour et de la semaine en heure de Paris | `daily-challenge-tests.mjs`, `daily-week-tests.mjs` | Démontré (technique) | R11 sur appareils |
| Effacement du compte : tentatives, classements, bilans | `lumen_privacy.policy()` et ses fixtures | Démontré (technique) | Suffisance en droit : §8 bis |
| Recette physique R1–R17 | Aucune ligne consignée | Non démontré | Recette propriétaire sur appareils réels |
| Suivi J0–J7 après activation | Relevé du §6 bis (données réelles, agrégées) | Relevé fait | Lecture propriétaire des points signalés |
| Information adaptée aux mineurs, règle d'âge | Aucune | Non démontré (juridique) | Validation juridique |
| Base légale de l'affichage du pseudo et du temps au classement général | Aucune | Non démontré (juridique) | Validation juridique |
| Décisions produit du §8 | Activation bêta autorisée le 21/11 malgré réserves | Ouvert | Arbitrage propriétaire |

## 5. Activation 🔒

Aucun mécanisme de déploiement par pourcentage n'existe. Le drapeau est global
et `daily_preview` n'est pas une cohorte bêta sûre (voir §4). Les modalités de
publication progressive sont une **décision produit** (§8).

1. Toutes les lignes R1–R15 sont ✅ ou acceptées, et les décisions du §8 sont prises.
2. Activation : `update lumen_commands.feature_flags set enabled=true where name='daily_challenge';`
3. Vérifier sans session que `lumen_daily_today` renvoie `enabled:true` et le
   `quest_id` attendu par `content/generated/daily-schedule.json` pour la date.
4. Sur un appareil réel, avec un compte non administrateur, l'entrée est visible.

## 6. Surveillance (J0 à J7)

```sql
-- Volume et issues par jour
select day, status, count(*) from lumen_commands.daily_runs group by 1,2 order by 1 desc,2;
-- Tentatives restées ouvertes (abandons implicites)
select day, count(*) filter (where status='started') started, count(*) total from lumen_commands.daily_runs group by 1 order by 1 desc;
-- Temps suspects (signalement, pas de sanction automatique)
select day, count(*) from lumen_commands.daily_runs where status='completed' and seconds < 30 group by 1;
-- Finalisations
select * from lumen_commands.daily_finalized order by day desc limit 7;
```

Également : erreurs PostgREST sur `lumen_daily_*` (`invalid_duration`,
`operation_mismatch`, `run_not_found`) et durée moyenne de `lumen_daily_board`
dans `pg_stat_statements`. Les mesures d'usage restent soumises à
`analyticsAllowed()` (#708).

## 6 bis. Relevé réel J0 à J7 (lecture seule du 04/12/2026)

Source : `lumen_commands.daily_runs` et `daily_finalized` en production,
agrégats par jour, aucun identifiant lu. Les comptes internes ne sont pas
distingués des autres dans ce relevé. Le drapeau est actif depuis le 21/11/2026
à 06:36 UTC ; J0 est le premier jour du calendrier, le 23/11/2026.

| Jour | Date | Comptes | Terminés | Abandonnés | Restés ouverts | Terminés en moins de 30 s |
|---|---|---|---|---|---|---|
| J0 | 23/11 | 3 | 3 | 0 | 0 | 1 |
| J1 | 24/11 | 4 | 4 | 0 | 0 | 0 |
| J2 | 25/11 | 5 | 5 | 0 | 0 | 0 |
| J3 | 26/11 | 5 | 5 | 0 | 0 | 0 |
| J4 | 27/11 | 7 | 6 | 1 | 0 | 0 |
| J5 | 28/11 | 8 | 8 | 0 | 0 | 0 |
| J6 | 29/11 | 7 | 5 | 2 | 0 | 0 |
| J7 | 30/11 | 3 | 3 | 0 | 0 | 1 |

Constats :

- Aucun compte n'a deux résultats classés pour un même jour, du 23/11 au 04/12.
- Aucune tentative n'est restée ouverte sur J0–J7. Les onze jours du 23/11 au 03/12
  sont finalisés.
- Deux résultats en moins de 30 s sur la période (J0 et J7), puis un le 01/12 et
  deux le 03/12 : signalement à lire, sans sanction automatique (§6).
- Les populations sont petites (3 à 8 comptes par jour) : ces chiffres décrivent la
  bêta, ils ne permettent aucune conclusion statistique.

Non relevé : les erreurs PostgREST sur `lumen_daily_*` et la durée de
`lumen_daily_board` pour la période J0–J7. Les journaux n'ont pas été consultés
pour ce relevé (consultation bornée, #1158) ; ces deux mesures sont **non mesurées**,
pas nulles.

## 7. Critères et procédure de retour arrière

**Niveau 1, réversible et immédiat** : `update … set enabled=false where name='daily_challenge';`.
L'entrée disparaît, `begin`, `board` et `week` sont refusés et aucune donnée n'est
supprimée. Les tentatives en cours peuvent encore être terminées (`finish` ne
dépend pas du drapeau).

À déclencher si :

- une donnée privée (email, UUID) est exposée ;
- un compte obtient deux résultats classés pour un même jour ;
- une modification de campagne, de wallet, de badge ou de droit est imputable au mode ;
- plus de 5 % des `begin` ou `finish` sont en erreur sur 1 h ;
- `lumen_daily_board` dépasse 1 s en p95 ;
- la grille affichée ne correspond pas à la grille serveur.

**Niveau 2, destructif** 🔒 : uniquement après le niveau 1, le retrait du client et
la vérification qu'aucune migration ultérieure ne renomme
`lumen_privacy.policy()`. Exécuter le contenu de
`scripts/fixtures/daily-rollback-882.sql` **sans** le `rollback` final. Ce script
est répété à chaque CI `ledger-sql`. Il supprime définitivement tentatives et
bilans : exporter `daily_runs` et `daily_standings` avant.

## 8. Décisions produit requises avant activation publique

1. **Visibilité du classement général** : réutiliser l'adhésion automatique
   #638, avec désinscription possible, pour afficher pseudonyme et temps à tous
   les joueurs connectés ? Faut-il un texte d'information dans l'intro ? Jouer
   au défi inscrit aussi aux classements des grilles #638.
2. **Protection des mineurs** : règle d'âge, exclusion du général ou
   consentement.
3. **Désinscrits dans « Mes amis »** : l'implémentation les exclut. Le confirmer.
4. **Difficulté** : bande « Intermédiaire + Avancé » (7×7 et 8×8). La confirmer.
5. **Date de lancement** : le calendrier couvre du 23/11/2026 au 28/11/2027.
6. **Publication progressive** : bascule globale, ou développement préalable
   d'une cohorte bêta distincte de `daily_preview`.

## 8 bis. Technique et juridique : ce qui est établi (#1024)

**Établi techniquement** (tests rejoués à chaque CI, §4 bis) : tentative unique,
classements, confidentialité des sorties, droits invité et Premium, semaine au
chrono, rattrapage, effacement.

**Non établi, et hors de portée d'un test** :

- information adaptée aux mineurs et règle d'âge ;
- base légale de l'affichage du pseudo et du temps dans le classement général ;
- suffisance en droit de l'effacement (les tests prouvent qu'il fonctionne).

Ces trois points demandent une validation juridique. L'activation du 21/11/2026 a
été autorisée malgré ces réserves : elle ne vaut pas conformité, et la diffusion
n'est pas élargie tant qu'ils restent ouverts.
