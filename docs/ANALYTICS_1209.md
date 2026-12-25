# Joueurs 360° et audit des parcours non couverts (#1209)

Rapport Administration → Cockpit Central → Joueurs 360° (`/admin/#players`), V2
uniquement, réservé à la capacité serveur `analytics_cockpit`. Il complète Joueurs &
sessions (#708/#1044) sans tableau de bord parallèle et fournit le contrat réutilisé
par l'explorateur (#1216). Lot de l'EPIC #1213.

## 1. Contrat du rapport

Une lecture groupée par page de 25 comptes, `public.lumen_admin_cockpit_players`
(signature inchangée, fonction privée remplacée par
`20261206180000_cockpit_players_360_1209.sql`). Pas de polling, pas de collecte.

| Colonne | Source existante | Règle |
|---|---|---|
| Tentatives, résolutions, rejeux, quêtes distinctes | `ranking_runs` + reçus canoniques/legacy (`lumen_cockpit.campaign`) | Une tentative = compte × opération racine (réinitialisations regroupées) ; le reçu canonique prime sur le legacy |
| Sans résolution enregistrée | idem | Tentative commencée sans reçu dans la fenêtre. **Ce n'est pas un abandon** : tentative en cours, hors ligne non encore envoyée ou interrompue |
| Dernière tentative | `ranking_runs` + `daily_runs` | La plus récente entre la dernière quête et le dernier Défi commencés (#1494) ; la fiche précise « Quête » ou « Défi ». « Dernière quête » et les compteurs restent ceux de la campagne |
| Badges, résolutions avec indice / erreur | faits du reçu | Connus seulement pour les résolutions |
| Minutes période, 7 j clos, 30 j clos, J−6…J0 | durée valide du reçu (1 s – 6 h) | Durée de résolution, **pas un temps actif**. J0 est la journée Paris en cours, marquée incomplète |
| Défis lancés / abandonnés | `daily_runs` | Abandon explicite du Défi du jour uniquement |
| Boutique, blocages nouvelles / rejeux, checkouts | `commerce_events` (#1044) | Événements horodatés de la fenêtre |
| Version Android observée | `native_days` (#1192) | Dernière version native déclarée dans la fenêtre. « Non observée » ne signifie pas « Web » |

Le détail d'un compte ajoute la dernière quête et si elle est résolue, la progression
confirmée, les dix quêtes les plus tentées avec le rang de la première résolution
(repérage factuel, sans score), les écrans ouverts (`screen_views`, #1078 : compteurs,
sans durée), les tentatives comptées par le quota (`quota_attempts`, comptes Gratuits
soumis aux limites seulement) et les étapes boutique.

**Absence de mesure ≠ zéro.** La réponse porte `sources`, premier jour Paris de chaque
journal. Une valeur dont la source n'existait pas encore à la fin de la fenêtre
s'affiche « — » / « Non mesuré », et vaut `null` côté SQL pour les minutes 7/30 jours
et J−6…J0. Dans la couverture, un jour sans tentative vaut 0.

**Filtres.** Période (24 h, 7, 30, 90 jours glissants, ou dates civiles), « Actifs sur
la période », droit (Gratuit/Premium), recherche pseudo/email. Les comptes internes
(QA/admin) sont exclus par défaut ; la case « Inclure les comptes internes » les
réintègre pour la session (`p_internal`, non mémorisé). Pas de filtre plateforme : la
seule source fiable n'observe que l'app Android depuis le 3 décembre 2026 (§2).

**Invités et comptes temporaires (#1378).**
- Un compte créé depuis une partie invitée additionne les tentatives, résolutions, minutes, Défis, boutique et écrans de l'invité fusionné (`guest_merges`). La fusion transfère la progression, mais pas les tentatives : avant ce changement, ce compte paraissait sans activité.
- Les comptes temporaires (invités à session anonyme, jamais fusionnés, avec un profil ou une tentative Lumen) ont leur propre ligne, étiquetée « Temporaire », sans email, avec pour nom le pseudo ou « Invité » suivi d'un identifiant court.
- Filtre « Droit » de Joueurs : « Tous » montre comptes et comptes temporaires, « Temporaires » ne montre qu'eux, « Gratuit » et « Premium » gardent les comptes inscrits. La vue Premium ne les liste jamais.

**Tri.** Tri serveur existant (dernière présence, inscription, pseudo, statut) puis tri
de chaque colonne sur la page chargée. Un tri serveur sur une métrique calculée
imposerait de calculer tous les comptes à chaque page ; écarté (Free-first).

**Export et confidentialité.** CSV de la page affichée, colonnes visibles uniquement,
protégé contre les formules. L'email n'apparaît que dans le détail admin, jamais dans
la liste ni l'export. Aucune nouvelle table : l'effacement de compte supprime déjà les
lignes sources (`on delete cascade`), la politique de confidentialité les déclare.

**Coût.** Pour 25 comptes : une lecture campagne par compte sur 30 jours (index
`ranking_runs (user_id, issued_at)`), puis des lectures par clé primaire
`(user_id, …)` de `daily_runs`, `commerce_events`, `native_days`. Les journaux des
écrans et du quota ne sont lus que pour le détail d'un compte.

## 2. Audit des données manquantes (6 décembre 2026)

Inventaire en lecture seule de la production, agrégats uniquement, sans donnée
personnelle. Ordres de grandeur : quelques dizaines de comptes Lumen.

| Source | Début | Couverture | Ce qu'elle permet | Limite |
|---|---|---|---|---|
| `ranking_runs` | 11/11/2026 | comptes connectés en ligne, campagne | débuts de tentative, rejeux, résolutions via reçus | aucune tentative hors ligne non synchronisée ; pas d'invités ; pas de compteurs d'aide hors victoire (`counts` n'est écrit qu'à la victoire) |
| reçus canoniques/legacy | historique | victoires | durée de résolution, indice, erreur, badges | rien sur les tentatives non résolues |
| `quota_attempts` | 27/11/2026 | comptes Gratuits soumis aux limites ; purge à 45 jours | nouvelles quêtes / rejeux commencés, y compris hors ligne | biais : pas de comptes Premium |
| `daily_runs` | 23/11/2026 | Défi du jour | début, fin, abandon explicite, aides | Défi uniquement |
| `commerce_events` | 21-28/11/2026 | parcours boutique et blocages | boutique, blocages nouvelles/rejeux, checkout | pas d'intention d'achat déductible |
| `screen_views` (#1078) | 01/12/2026 | comptes connectés V2 | ouvertures d'écran par jour, écran précédent | compteurs sans durée ni chronologie (par conception) |
| `native_days` (#1192) | 03/12/2026 | app Android récente | version native par jour | absence ≠ Web ; trois versions observées |
| `diagnostic_events` | 29/11/2026 | quelques comptes signalant une erreur | plateforme, navigateur, version | échantillon biaisé : inutilisable pour une ventilation plateforme |
| `lumen.analytics_events` | — | **désactivée en public** (`analyticsAllowed()`) | `attempt_started`, `attempt_abandoned`, aides, plateforme, version | aucune ligne sur 30 jours en production |

Conclusions :

1. **Temps réellement joué hors victoire** : non mesurable. Aucune source n'enregistre
   une durée active, pause et arrière-plan exclus. Le chrono officiel n'est connu qu'à
   la victoire et n'est pas un temps actif.
2. **Navigation et temps actif par écran** : seuls des compteurs d'ouverture existent
   (#1078). Aucun temps par écran, ce qui est voulu (pas de heartbeat).
3. **Quête en cours, tentatives avant victoire, difficulté** : couverts sans nouvelle
   collecte pour les comptes connectés en ligne (dernière quête, tentatives sans
   résolution, rang de la première résolution). **Aide et erreurs sans victoire** :
   non mesurables. **Abandon** : seul l'abandon explicite du Défi du jour existe ; aucun
   abandon de campagne n'est déduit d'une absence de victoire.
4. **Plateforme/version par compte** : uniquement « Android observé » depuis le
   3 décembre ; la plateforme Web ne peut pas être établie par compte. Pas de filtre.
5. **Invités** : hors périmètre de toutes les sources serveur listées.

## 3. Propositions soumises au propriétaire

Décision du 6/12/2026 : P1, P2 et P3 retenues sur la base de la mesure d'audience
exemptée de consentement, implémentées par #1251 ([ANALYTICS_1251](ANALYTICS_1251.md)).
Le texte ci-dessous reste la proposition d'origine ; P2 est implémentée avec les issues
`abandoned` et `replaced` et une conservation de 13 mois.

- **P1 · Réutiliser l'instrumentation existante** plutôt qu'en créer :
  `attempt_started` / `attempt_abandoned` et leurs compteurs d'aide existent déjà dans
  `analytics/events.js` mais la collecte publique est désactivée. L'activer suppose
  l'arbitrage consentement décrit dans
  [ANALYTICS_COLLECTE_RECOMMANDATION](ANALYTICS_COLLECTE_RECOMMANDATION.md) (§4).
- **P2 · Clôture de tentative minimale** (comptes connectés, si P1 est refusé) : un
  événement `attempt_closed` par tentative, idempotent sur
  `(user_id, attempt_id)`, portant `quest_id`, `kind` nouvelle/rejeu, issue
  (`solved`, `left`, `replaced`), secondes actives au premier plan (pause et
  arrière-plan exclus, bornées), compteurs d'indice/erreur, version et plateforme ;
  envoyé avec l'outbox existante (offline, multi-appareils, horodatage client vérifié
  comme pour `quota_attempts`), rétention 90 jours, effacement par cascade, aucun
  invité. Coût : une ligne par tentative, regroupée dans les envois existants.
- **P3 · Plateforme Web** : ajouter la plateforme au `lumen_track_screens` existant
  (#1078) plutôt qu'un nouvel événement, pour couvrir Web et Android de façon
  homogène.

## 4. Vérification

- SQL : `scripts/fixtures/cockpit-players-360.sql` (refus non-admin, déduplication
  canonique/legacy, J0 à zéro, 30 jours non mesurés, tentative sans reçu non qualifiée
  d'abandon, détail absent de la liste, comptes internes exclus puis inclus). Rejouée
  après `cockpit-players-window.sql` par le job canonical-ledger.
- Node : `scripts/cockpit-central-tests.mjs` ; Chromium :
  `scripts/cockpit-central-browser-tests.mjs`.
- Production : la migration doit précéder la publication Web, sur accord du
  propriétaire.
