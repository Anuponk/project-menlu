# #1249 · Journal de reprise — chapitres III à X

Ce journal permet de reprendre le chantier depuis un autre poste ou une autre session
sans refaire ce qui est fait. Il est mis à jour avant chaque opération longue, après
chaque merge et à la fin de chaque lot. Référence produit : EPIC
[#1249](https://github.com/Anuponk/project-menlu/issues/1249), lots #1263 à #1269.

Dernière mise à jour : **9 décembre 2026**, session 1.

## État global

| Lot | Issue | État | Branche / PR |
|---|---|---|---|
| 1 · Catalogue 80 aventures / 800 constellations | #1263 | **en cours** : 1 aventure nouvelle sur 16 rédigée et dessinée | `content/1263-catalogue-800` (poussée, sans PR) |
| 2 · Validation artistique, éditoriale, droits | #1264 | pas commencé | — |
| 3 · Célébrations | #1265 | pas commencé | — |
| 4 · Intégration V2 | #1266 | pas commencé (analyse faite, voir « Points durs ») | — |
| 5 · Générateur | #1267 | **en cours** : pilote écrit, candidats en préparation | `feat/1267-expansion-grids` (poussée, sans PR) |
| 6 · Pilote chapitre III | #1268 | pas commencé | — |
| 7 · Chapitres IV à X | #1269 | pas commencé | — |

Rien n'est fusionné, rien n'est déployé, aucune migration appliquée. `main` au
démarrage : `484e42c3`.

## Décisions prises (session 1)

- **Identifiants.** Les 64 aventures livrées gardent leurs identifiants (`Cxx-A01` à
  `A08`). Les deux nouvelles de chaque chapitre sont `A09` et `A10`. L'ordre de jeu est
  porté par `adventureOrder` dans `catalog/chapters.json`, pas par l'identifiant : une
  aventure finale (« Grand n'importe quoi », « La Dernière Lumière », « Futur lointain »)
  reste jouée en dernier.
- **Nouvelles aventures.** C03 Transports farfelus, Météo capricieuse · C04 Voix et
  chœurs, Bals et danses · C05 Soignants, Bâtisseurs · C06 Cinéma muet (jouée en
  premier), Comédie musicale · C07 Montagnes et volcans, Mers et îles · C08 Siècle des
  Lumières (après Renaissance), Ère numérique (après XXe siècle) · C09 Songes des bêtes,
  Rêves éveillés · C10 La Mémoire, L'Harmonie (après Le Chaos).
- **Textes de chapitre.** Les mentions « huit » aventures des textes d'introduction et de
  finale sont passées à « dix ».
- **Format des grilles.** 8×8 conservé (décision du propriétaire pour le chapitre II,
  essai des formats du 3 décembre : cases de 20 px en 9×9 sur un écran de 320 px).
- **Courbe de difficulté.** Score `lumen-logic-v1`. Chaque chapitre repart plus bas que
  la fin du précédent puis remonte : niveau d'ouverture 150 (C03) à 157 (C10), +4,5 par
  position d'aventure, pics plafonnés à 215 comme au chapitre II. Dernière aventure du
  jeu : 197,5. Respirations internes inchangées (rythme #640).
- **Seuils de diversité.** Ceux du chapitre II, inchangés (0,75 / 0,75, voisins 0,6).
- **Position de jeu, pas identifiant.** Les grilles sont générées par chapitre et position
  (1 à 10). L'assemblage dira quelle aventure occupe quelle position.

## Outils et commandes

Clone de travail : frais, `core.autocrlf=false`. Deux arbres : catalogue et générateur.

```sh
# Catalogue (Python 3.12, voir scripts/requirements.txt)
cd docs/design/lumen-expansion
python scripts/compile_figures.py            # 800 fiches JSON + SVG depuis catalog/
python scripts/contact_sheets.py 3 9         # planche de contact d'une aventure
python scripts/validate.py --strict          # contrôle structurel complet

# Grilles (Node 22+), branche feat/1267-expansion-grids
node scripts/expansion-grids.mjs warm --chapters 3-10 --jobs 6 --cache <dossier hors dépôt>
node scripts/expansion-grids.mjs generate --chapter 3 --cache <même dossier>
node scripts/expansion-grids.mjs status
```

- `warm` ne retient rien : il remplit un cache de lignées (mêmes graines, mêmes grilles)
  pour que plusieurs processus préparent les candidats en parallèle.
- `generate` fait autorité : séquentiel, chapitre après chapitre, chaque grille comparée
  aux 1 880 grilles publiées et à toutes celles retenues avant elle. Un fichier par
  position (`scripts/generated/expansion/chapter-NN/position-NN.json`) ; une position
  déjà écrite n'est jamais refaite. Le résultat est le même avec ou sans cache.
- Graine du chantier : **1249**. Graine d'une tentative :
  `1249 × 10⁷ + aventure × 10⁵ + case × 100 + tentative`, aventure = `(chapitre − 1) × 10 + position − 1`.

## Mesures

- Position 1 du chapitre III, à blanc : 189 candidates pour 100 retenues, 200 s sur un
  cœur (8 rejetées comme trop proches du Ciel réel ou du chapitre II).
- Chapitre II pour mémoire : 156 s à 946 s par aventure selon le niveau visé.

## Points durs repérés pour l'intégration (#1266)

1. **Taille de la sauvegarde.** Mesure du 4 décembre : 822 Ko à 1 880 quêtes, plafond
   serveur 2 Mio. À 9 880 quêtes, le format actuel dépasse le plafond. Un format
   d'enregistrement plus compact par quête, ou un stockage découpé, est nécessaire avant
   toute ouverture. À concevoir et tester avant la migration.
2. **Chargement.** `canonical-quests.js` importe les grilles au démarrage (506 Ko pour le
   chapitre II). Huit chapitres de plus demandent un chargement par chapitre, à la demande.
3. **Contrats serveur.** Le chapitre II a demandé une migration de 473 Ko (règles de
   quêtes, liste d'autorisation, classements, révision de catalogue). Huit fois plus ici.
4. **Contrat astronomique.** `AGENTS.md` interdit d'inventer des coordonnées d'étoiles ;
   les figures C03+ sont des dessins de fiction, comme celles du chapitre II. L'adaptateur
   doit les distinguer explicitement du ciel réel.

## Prochaines actions, dans l'ordre

1. Rédiger et dessiner les 15 aventures nouvelles restantes (`catalog/chapter-NN/adventure-09.json`
   et `-10.json`), planche de contact relue pour chacune.
2. Adapter `validate.py`, `render_atlas.py`, `render_html.py`, les storyboards et les
   maquettes à 10 aventures ; régénérer atlas, archives et rapport strict à 800.
3. Quand `warm` est terminé : `generate --chapter 3`, puis audit indépendant et rapport du
   chapitre III (commandes `audit` et `report` à écrire dans `expansion-grids.mjs`).
4. Audit éditorial et juridique des 800 (#1264), registre des droits.

## Point du 2026-12-09 (milieu de session)

- Aventures nouvelles écrites, dessinées, planches relues : 12/16 (C03 A09-A10, C04 A09-A10, C05 A09-A10, C06 A09-A10, C07 A09-A10, C08 A09-A10). Restent C09 A09 « Songes des bêtes », C09 A10 « Rêves éveillés », C10 A09 « La Mémoire », C10 A10 « L'Harmonie ».
- Sources : `whc.unesco.org` répond 403 à toute lecture automatique (curl et lecteur web). Les fiches nouvelles à faits utilisent des sources contrôlables (HTTP 200 vérifié). Les liens UNESCO (catalogue initial + C05-A10) ne sont pas vérifiables automatiquement : à traiter dans l'audit #1264 (contrôle manuel ou source de remplacement).
- Grilles : préchauffe des candidats en cours (`warm`, cache hors dépôt), puis `generate --chapter 3` … `10` en séquence.

## Mission suivante (demandée par le propriétaire le 2026-12-09)

À démarrer seulement après finalisation ET merge du chantier EPIC #1249 : traiter tout le backlog `to-do` en autonomie, dans l'ordre
1. P0 #876 — invités : progression conservée à l'inscription, pseudonyme temporaire, classements invités (défi du jour toujours réservé aux comptes), migration idempotente, Free-first Supabase, prérequis juridiques avant toute exposition publique ;
2. P1 #1241 — mode découverte de Mon ciel (prochaine quête calculée dynamiquement, tooltip badges différé) ;
3. P1 #1240 — boutique : diagnostic de l'achat impossible, aventures verrouillées avec la même structure que les déverrouillées ;
4. autres tickets `to-do` par priorité. Une seule PR applicative active, V2 uniquement, pas de modification des prix, tickets issus d'une recette KO → `to-be-tested` après livraison. Bilan final attendu.

## Point du 2026-12-09 (fin du lot contenu)

- **#1263** : 16/16 aventures nouvelles écrites et dessinées. 80 aventures, 800 constellations, 8 000 étapes. Outils portés à 10 aventures par chapitre. `validate.py --strict --documents` : 0 erreur, 0 paire proche.
- **#1264** : audit fait. 34 fiches corrigées (31 pour la règle personnes/œuvres/marques, 3 doublons). Voir `validation/registre-droits.md` et `validation/rapport-audit-1264.md`. Vues d'ensemble par chapitre : `validation/planches/CNN-vue-ensemble.png` (`contact_sheets.py overview`).
- Restes connus : 30 liens `whc.unesco.org` à contrôler à la main ; 4 tracés perfectibles ; storyboards et captures de maquettes pas encore régénérés à 800 ; atlas PDF/HTML et archives générés sur le poste mais ignorés par git (à joindre à une pré-version GitHub).
- **Grilles (#1267)** : worktree `feat/1267-expansion-grids`. Préchauffe `warm` en cours, 17 aventures sur 80 traitées ; compter plusieurs heures. Ensuite `generate --chapter 3` à `10`, puis commandes `audit` et `report` à écrire.
- Reste du chantier : #1265 moteur de célébrations, #1266 intégration V2 (format de sauvegarde, chargement par chapitre, contrats serveur, drapeau d'activation), #1268/#1269 grilles et recette, ouverture groupée.

## Point du 2026-12-09 (après fusion de #1270)

**Sur `main`** : catalogue de conception des 800 constellations et audit (#1270, `dbf371c5`). #1263 et #1264 en `to-be-tested`.

**Branche `feat/1267-expansion-grids`** (worktree `lumen-1249-grids`) :
- `scripts/expansion-grids.mjs` : `warm`, `generate`, `audit [--deep]`, `report`, `status`. Tests : `scripts/expansion-grids-tests.mjs`.
- `scripts/build-expansion-catalogue.mjs` : catalogue du jeu en préparation sous `content/catalogue/expansion/` (identités finales, fiches FR, tracés compacts). Tests : `scripts/expansion-catalogue-tests.mjs`.
- `scripts/build-expansion-grids.mjs` : grilles en préparation sous `content/generated/expansion/chapter-NN-grids.json`, à lancer quand un chapitre est complet et audité.
- Reprise des grilles : `node scripts/expansion-grids.mjs status`, puis `generate --chapter N --cache <cache>` dans l'ordre des chapitres, `report --chapter N --deep`, `node scripts/build-expansion-grids.mjs --chapter N`. Le cache de lignées est hors dépôt (poste du 9 décembre : `C:\Users\valen\lumen-1249-cache`) ; sans lui, tout se recalcule, plus lentement, avec le même résultat.

**Décisions prises**
- Identifiants finaux : `chapter-NN`, `expansion-sky-NN`, `expansion-cNN-pNN` (aventure, par position de jeu), `…-kNN` (constellation), `…-qNN` (quête).
- Accès : comme le chapitre II, inclus dans Premium, sans produit ni prix propre. Aucune règle commerciale modifiée.
- Difficulté : chaque chapitre ouvre un point plus haut que le précédent (150 à 157) et monte de 4,5 par aventure ; pics plafonnés à 215 ; seuils de similarité inchangés.

**Points ouverts pour #1266** (détail sur l'EPIC #1249)
1. Taille des sauvegardes : environ 440 octets par quête dans `canonicalQuestState` ; 9 880 quêtes ≈ 4,4 Mo, pour un plafond serveur de 2 Mio et un `localStorage` d'environ 5 Mo. Le serveur lit `canonicalQuestState` dans 15 migrations : un format compacté touche ces fonctions. À trancher et à prototyper avant l'ouverture.
2. Chargement par chapitre (grilles ≈ 500 Ko par chapitre, fiches ≈ 125 Ko, tracés ≈ 100 Ko) et calcul quadratique à corriger dans `src/campaign/canonical-quests.js` (`slots.filter` par quête).
3. Contrats serveur : une migration additive par chapitre (règles de quête, liste d'autorisation, groupes et cibles de classement), révision de catalogue 6.
4. Fiches EN et ES à produire.

**Célébrations (#1265)** : `src/ui/chapter-celebration.js` est déjà piloté par des données (vagues de figures, libellés, sons). Piste retenue : lui ajouter un thème par chapitre et une variante de final, plutôt qu'un second moteur.

## Point du 2026-12-09 (PR #1272 ouverte)

- **PR #1272** (`feat/1268-expansion-c03`) : outil de grilles, 1 000 grilles du chapitre III (audit complet : 2 116 500 paires, 0 problème), catalogue du jeu en préparation, noms EN/ES, données des célébrations, remplacement de « Horloge fondante ». La PR #1271 a été fermée (ouverte par erreur sur un ancien état de branche) ; l'ancienne branche `feat/1267-expansion-grids` est supprimée.
- **Calculs en cours sur le poste** : `warm` (40 aventures sur 80 à 09 h 05), `generate --chapters 4-5`. Suite : `generate` chapitre par chapitre dès que `warm` a fini le chapitre, puis pour chacun `report --chapter N --deep`, `node scripts/build-expansion-grids.mjs --chapter N`, tests, commit.
- **Tests locaux** : sur ce poste (Node 26.13, Windows), `historical-rollout-tests.mjs` se bloque et `difficulty-canonical-test.mjs` et `premium-quota-tests.mjs` échouent, y compris sur une copie sans nos changements. La CI fait foi pour ces trois suites.
- **À faire ensuite** : moteur de célébrations (#1265) à partir de `src/ui/chapter-celebration.js` et des fichiers `chapter-NN-celebrations.fr.json` ; intégration V2 (#1266) : publication du catalogue (révision 6) derrière un drapeau fermé, générateurs existants pour les contrats serveur (`scripts/quest-command-fixtures.mjs --write-seed`, `scripts/ranking-groups-fixtures.mjs`), format de sauvegarde à trancher avant activation ; fiches EN/ES.

## Point du 2026-12-09 (PR #1272 fusionnée, célébrations)

- **PR #1272 fusionnée** (squash `a7ba017b`, 13 contrôles verts sur `3222333b`). #1267 et #1268 en `to-be-tested` avec preuves ; #1269 en `in-progress`.
- **Branche `feat/1265-celebrations`** (même worktree `lumen-1249-grids`) : moteur de célébrations des chapitres III à X.
  - Fin de chapitre : `src/ui/chapter-scenes.js` (huit scènes), thème passé à `createChapterCelebration().show({ theme })`, couleurs par `data-scene`, huit voix dans `src/ui/sound.js`, grand final du chapitre X (`finale`, sans chapitre suivant ni achat).
  - Fin de constellation et d'aventure : `gesture` et `fresco` passés à `createCelestialCelebration().show()`, joués par la feuille de style.
  - Index vérifié des données : `src/campaign/expansion-celebrations.js`. Tracés révélés par étapes : `src/campaign/expansion-figures.js`.
  - Tests : `scripts/chapter-scenes-tests.mjs`, `scripts/expansion-celebrations-tests.mjs`, `scripts/expansion-figures-tests.mjs` ; `scripts/chapters-tests.mjs` prouve que les chapitres I et II sont inchangés.
  - Rien n'est branché sur un chapitre publié : le câblage dans `src/ui/game-screen.js` se fait avec l'intégration (#1266), quand le catalogue est chargé.
- **Aperçu local des scènes** (hors dépôt, poste du 9 décembre) : dossier `lumen-1249-cache/harness` du profil utilisateur (petit serveur + pages `scene.html` et `reveal.html`, captures par Chrome sans interface). À refaire ailleurs si besoin : la page importe `createChapterCelebration` et les tracés de `content/catalogue/expansion/`.
- **Grilles** : `generate --chapters 4-5` et `warm` tournent toujours sur le poste (chapitre IV, aventure 6 sur 10 à 9 h 40).

## Architecture retenue pour l'intégration (#1266), 2026-12-09

Constats mesurés sur le code de `main` :
- `src/persistence/canonical-progress.js` (`savedEntries`) **refuse** un profil qui contient une quête inconnue de `canonicalQuestById`. L'identité des 8 000 quêtes doit donc être connue dès le démarrage, pour tout le monde, dès la publication : on ne peut pas charger les identités « plus tard ».
- La liste des quêtes se construisait en comparant chaque quête à toutes les autres : 909 ms pour 1 880 quêtes. Corrigé (274 ms, sortie identique à l'octet près pour les cinq révisions).
- `content/catalogue/access-origins.json` pèse 1 Mo et répète la liste entière à chaque révision. Une révision 6 écrite de la même façon ajouterait environ 1,9 Mo pour tous les joueurs.
- Une quête en préparation pèse environ 500 octets (grille, audit, score logique) : 4 Mo pour huit chapitres en import statique.
- Le serveur plafonne déjà les numéros de quête à 10 000 (`20261005_lumen_remove_catalogue_ceilings.sql`) : 9 880 passe.

Décisions :
1. **Identités statiques, grilles compactes.** Les identités des quêtes des chapitres III à X sont régulières (`expansion-cNN-pNN-kNN-qNN`, 8 × 10 × 10 × 10) : la révision 6 les décrit par une règle (`extends: 5` + chapitres), développée au chargement, au lieu de 8 000 lignes. Les grilles sont livrées dans un format compact (environ 100 octets par quête, 800 Ko pour les huit chapitres) et **décodées à la demande, de façon synchrone**, quête par quête : aucun appel asynchrone à ajouter dans `src/ui/game-screen.js`. Les empreintes de grille restent dans les fichiers de grilles, lues par les outils.
2. **Publication par un fichier-interrupteur.** Le jeu lit un index de publication des chapitres III à X qui est vide aujourd'hui : tant qu'il est vide, rien ne change pour personne, et la CI le prouve. L'ouverture groupée est un seul commit produit par un script (`publish`), après application des migrations serveur.
3. **Contrats serveur** : une migration additive par chapitre, produite par les générateurs existants (`scripts/quest-command-fixtures.mjs`, `scripts/ranking-groups-fixtures.mjs`), appliquées en production seulement après une CI entièrement verte.
4. **Taille des sauvegardes** : précédent `20261204150000_profile_size_limit_2mib.sql` (plafond relevé de façon additive pour le chapitre II). Environ 440 octets par quête : le plafond de 2 Mio est atteint vers 4 300 quêtes résolues, soit bien après l'ouverture (un joueur part d'au plus 1 880). À traiter avant l'ouverture malgré tout : relèvement additif du plafond serveur, et stockage local compacté seulement au-delà d'un seuil que les anciennes versions n'atteignent pas (pour rester réversible).
5. **Célébrations** : moteur prêt (#1265), câblage dans `src/ui/game-screen.js` avec l'index de publication.

Ordre de travail : grilles IV à X (en cours) → format compact et décodage → index de publication et modèle de contenu → Mon ciel (chapitres, tracés révélés, fiches) → contrats serveur → sauvegardes → recette → ouverture groupée.


## Point du 2026-12-09 (PR #1273 fusionnée, interrupteur de publication)

- **PR #1273 fusionnée** (squash `d82db48c`) : moteur de célébrations, identités et format compact des quêtes, tracés révélés par étapes, démarrage allégé. CI verte sur le SHA exact `f029e0c3`.
- **Branche `feat/1266-publication-index`** (PR suivante, une seule PR applicative active à la fois) :
  - interrupteur de publication fermé (`content/catalogue/expansion-publication.json`, `content/generated/expansion-play.json`, `content/catalogue/access-origins.json`) ; `scripts/publish-expansion.mjs --check | --preview 3,4 --out DIR | --write --open` ;
  - modèle de contenu (`src/campaign/expansion-content.js`) : chapitres, ciels, dix aventures Premium par chapitre, noms et titres FR/EN/ES ;
  - tracés à l'écran : `src/campaign/expansion-figure-store.js` (un chapitre chargé à la première demande, seulement s'il est publié) et `expansionDrawing` dans `src/ui/astronomical-reference-svg.js` (seule la partie gagnée est renvoyée) ;
  - **chapitre IV : 1 000 grilles auditées**, 0 problème, 3 116 500 paires comparées (`docs/validation/expansion-grids/chapter-04.md`) ;
  - recette « comme publié » sans rien publier : `node --import ./scripts/expansion-published-loader.mjs` avec `LUMEN_EXPANSION_PREVIEW=3,4` (`expansion-published-tests`, `expansion-drawings-tests`).
  - Gate Node rejouée en local : 295 suites, aucune en échec (`historical-rollout-tests.mjs` ignorée : elle se bloque sur ce poste Windows, y compris sur `main`).
- **Branche locale `feat/1266-wiring`** (worktree `lumen-1249-wire`, à rebaser sur `main` après la fusion de la PR ci-dessus) : fins de chapitre, d'aventure et de constellation branchées dans `src/ui/game-screen.js` via `src/ui/chapter-ending.js` ; relecture par chapitre ; menu des chapitres à dix entrées (un seul chapitre fermé nommé, les suivants numérotés sans nom) ; sept phrases de fin passées au tutoiement dans `docs/design/lumen-expansion/catalog/celebrations.json` ; test navigateur « comme publié » `scripts/expansion-sky-browser-tests.mjs` en cours d'écriture.
- **Grilles** : chapitre V en génération (7 aventures sur 10 à 11 h 40). Ensuite : rapport approfondi du chapitre V, puis `generate --chapters 6-10`.
- **Choix d'interface pris seul, réversibles** : dans le menu des chapitres, seul le prochain chapitre à ouvrir est nommé ; les chapitres publiés plus lointains restent « Chapitre N · S'ouvre après le chapitre N-1 », sans leur nom.
- **Reste pour #1266** : fiches (légende, anecdote) chargées par chapitre et versions EN/ES, boutique et Premium, compteurs et pourcentages entiers, performance à 9 880 quêtes, contrats serveur par chapitre, taille des sauvegardes, scénarios de recette, test navigateur sous aperçu publié, recette globale.

## Point du 2026-12-09 (PR #1274 fusionnée, câblage et fiches)

- **PR #1274 fusionnée** (squash `5d33e26a`, contrôles requis verts sur le SHA exact `433e99fc`) : interrupteur de publication fermé, tracés révélés, 1 000 grilles du chapitre IV.
- **Branche `feat/1266-wiring`** (PR suivante) :
  - fins de chapitre, d'aventure et de constellation branchées (`src/ui/chapter-ending.js`), relecture par chapitre, menu des chapitres à dix entrées ;
  - **fiches** des constellations des chapitres III à X dans le ciel V2 (`src/campaign/expansion-card-store.js`, `src/ui/expansion-card-dialog.js`) : chargées par chapitre au premier appui, « Fait réel » sourcé ou « Imaginaire » ; en français pour l'instant, les joueurs EN et ES lisent la fiche française ;
  - **longues sauvegardes** : quatre lectures faites une fois par objet au lieu d'une fois par quête (ouverture de Mon ciel : de 15 s à 2 s environ de script avec les chapitres en aperçu) ;
  - défaut corrigé : l'ancienne carte, rendue sous le ciel V2, plantait sur une constellation des nouveaux chapitres ;
  - test navigateur « comme publié » : `scripts/expansion-sky-browser-tests.mjs` (sert la page avec l'interrupteur en aperçu, sans rien publier).
  - Gate Node rejouée en local : 298 suites, aucune en échec. Ne pas modifier le worktree pendant qu'une gate tourne : une suite lit `game-screen.js` par morceaux et échoue si le fichier change sous elle.
- **Grilles** : chapitre V audité et committé sur `feat/1269-grids-c05-c10` (worktree `lumen-1249-grids`) : 1 000 grilles, 4 116 500 paires, 0 problème. Chapitres VI à X en génération (`generate --chapters 6-10`, chapitre VI aventure 4 sur 10 à 12 h 40).
- **Contrats serveur (constats pour la PR d'ouverture)** :
  - `node scripts/quest-command-fixtures.mjs --check` et `node scripts/ranking-groups-fixtures.mjs --check` (job `ledger-sql`) comparent les blocs des migrations au catalogue **publié** : la migration des contrats et l'ouverture de l'interrupteur partent donc dans la même PR, et ces deux scripts doivent apprendre la forme des chapitres III à X. Les workflows sont gelés (#1039) : on ne touche que les scripts.
  - Le chapitre II a demandé 473 Ko de SQL pour 1 000 quêtes. Pour 8 000 quêtes aux identifiants réguliers, viser une migration compacte (`generate_series` + cibles de classement en tableaux + empreinte vérifiée dans la migration), produite et contrôlée par un générateur.
  - Origine de catalogue 6 pour les profils créés après l'ouverture (`lumen.protect_catalogue_origin`).
- **Taille des sauvegardes (mesure du 9 décembre)** : une quête résolue pèse environ 460 octets dans le profil ; 9 880 quêtes ≈ 4,6 Mo (JSONB ≈ 4,9 Mo ; les profils réels sont un cinquième plus gros). Plafond serveur actuel 2 Mio (`src/persistence/profile-size.js`, `20261204150000_profile_size_limit_2mib.sql`), atteint vers 3 600 à 4 300 quêtes résolues ; `localStorage` (environ 5,2 millions de caractères par origine) atteint vers 8 900 quêtes. À l'ouverture un joueur part d'au plus 1 880 quêtes. Prévu dans la PR d'ouverture : relèvement additif du plafond serveur. Le plafond local demande un changement de stockage à part, à ouvrir en ticket avec ces mesures.
- **Reste pour #1266** : scénarios QA des nouveaux chapitres, contrats serveur et plafond de sauvegarde (PR d'ouverture), fiches EN et ES, mesure de performance avec les huit chapitres en aperçu, recette globale.

## Point du 2026-12-09 (PR #1275 et #1276 fusionnées, traductions et chapitre VI)

- **PR #1275 fusionnée** (squash `eef64372`) : fins de chapitre branchées, fiches dans le ciel V2, longues sauvegardes.
- **PR #1276 fusionnée** (squash `edde2718`, contrôles requis verts sur le SHA exact `920b740a`) : scénarios QA par chapitre (`chapter-NN-start|constellation|adventure|end`, sélecteur réservé aux comptes autorisés), contrats serveur compacts (`scripts/expansion-server-contract.mjs`, environ 6 Ko de SQL par chapitre, validés sur PostgreSQL 17 local), 1 000 grilles du chapitre V.
- **Branche `feat/1266-cards-i18n`** (PR suivante) :
  - fiches traduites par chapitre et par langue : sources dans `docs/design/lumen-expansion/catalog/i18n/cards/cNN-pNN.json` (une aventure par fichier, anglais et espagnol), assemblées par `node scripts/build-expansion-catalogue.mjs` en `content/catalogue/expansion/chapter-NN-cards.<langue>.json` dès que les dix aventures d'un chapitre existent ; `cards-languages.json` dit quels chapitres sont écrits dans quelle langue, sinon la fiche française est servie avec son attribut `lang` ;
  - **chapitres III et IV traduits en entier** (200 fiches × 2 langues), chapitre V commencé (aventures 1 et 2). Les mentions « (imaginaire) » et « Anecdote imaginaire : » du chapitre IV sont conservées dans chaque langue ; les faits sourcés sont traduits sans ajout ;
  - contrôle croisé hors dépôt (champs vides, nombres, marqueurs, guillemets) : aucun écart ;
  - **chapitre VI** : 1 000 grilles, 5 116 500 paires comparées, 0 problème (`docs/validation/expansion-grids/chapter-06.md`).
  - Gate Node rejouée en local, suite navigateur `expansion-sky-browser-tests.mjs` verte.
- **Grilles** : chapitres VII à X en génération dans le worktree `lumen-1249-grids` (chapitre VII, aventure 5 sur 10 vers 15 h). Pour chaque chapitre terminé : `node scripts/expansion-grids.mjs report --chapter N --deep`, `node scripts/build-expansion-grids.mjs --chapter N`, commit, report sur la branche d'intégration.
- **Reste pour #1266** : fiches EN et ES des chapitres V à X (58 aventures), PR d'ouverture (migration des contrats par `--write`, origine 6, plafond de taille de profil, tests « dix chapitres »), mesure de performance avec les huit chapitres en aperçu, recette globale.
- **Reste pour #1269** : chapitres VII à X, rapport final, ouverture groupée.

## Point du 2026-12-09 (PR #1277 fusionnée, chapitres V à VII traduits, grilles du chapitre VII)

- **PR #1277 fusionnée** (squash `85b06c0a`, contrôles requis verts sur le SHA exact `59059fc9`) : chaîne de traduction des fiches, chapitres III et IV en anglais et en espagnol, grilles du chapitre VI.
- **Branche `feat/1266-cards-c05-c10`** (PR suivante) :
  - **chapitres V, VI et VII traduits en entier** (300 fiches × 2 langues) ; `cards-languages.json` annonce désormais les chapitres III à VII en anglais et en espagnol ;
  - deux coquilles corrigées dans le texte français source : « crurent » (C05-A05-K02) et « la jardinière » (C06-A06-K09) ;
  - contrôle croisé hors dépôt : les seuls signalements restants sont des résumés un peu plus courts que l'original (fidèles) et le groupement des milliers (« 2 430 » en français, « 2,430 » en anglais, « 2430 » en espagnol selon la norme de la RAE) ;
  - **chapitre VII** : 1 000 grilles, 6 116 500 paires comparées, 0 problème (`docs/validation/expansion-grids/chapter-07.md`).
- **Grilles** : chapitre VIII en génération dans le worktree `lumen-1249-grids`, puis IX et X.
- **Traductions** : chapitre VIII commencé hors dépôt (aventures 1 à 4 prêtes), puis IX et X.
- **Reste pour #1266** : fiches EN et ES des chapitres VIII à X, PR d'ouverture (migration des contrats par `--write`, origine 6, plafond de taille de profil, tests « dix chapitres »), mesure de performance avec les huit chapitres en aperçu, recette globale.
- **Reste pour #1269** : chapitres VIII à X, rapport final, ouverture groupée.

## Point du 2026-12-09 (PR #1278 fusionnée, chapitres VIII à X traduits, grilles du chapitre VIII)

- **PR #1278 fusionnée** (squash `ca5a2831`, contrôles requis verts sur le SHA exact `5e2b9372`) : chapitres V à VII en anglais et en espagnol, grilles du chapitre VII. Un échec de la tranche navigateur 3 (`account-session-browser-tests`, « Script not found » côté CDP) a été rejoué en local sur le SHA exact (vert), puis relancé une fois en CI (vert) : incident d'environnement, pas de défaut.
- **Branche `feat/1266-cards-c08-c10`** :
  - **chapitres VIII, IX et X traduits en entier** (300 fiches × 2 langues) ; `cards-languages.json` annonce les chapitres III à X dans les trois langues : **les 800 fiches existent en français, en anglais et en espagnol** ;
  - contrôle croisé hors dépôt : mêmes signalements bénins que pour V à VII (groupement des milliers, résumés un peu plus courts) ; « años sesenta » remplacé par « la década de 1960 » pour garder la date exacte ;
  - **chapitre VIII** : 1 000 grilles, 0 problème à l'audit approfondi (`docs/validation/expansion-grids/chapter-08.md`).
- **Liens UNESCO (reste du lot 1)** : les 30 liens `whc.unesco.org` ne se lisent pas automatiquement (page de défi anti-robot, réponse 403). Ils ont été contrôlés par leur identifiant dans Wikidata (propriété P757, identifiant du patrimoine mondial) : les 29 autres liens (28 identifiants distincts) correspondent au titre de leur source (Djenné : `116rev`, « Villes anciennes de Djenné »). Le lien de Paris (C07-A01-K01) menait à une page d'atlas urbain et non au bien lui-même : il pointe désormais vers la fiche du bien 600, « Rives de la Seine à Paris ».
- **Maquettes et storyboards (reste du lot 1)** : le prototype V2 affichait encore huit aventures (compteurs, carrousel, mosaïque de fin de chapitre). Il lit désormais dix aventures et cent constellations par chapitre ; la mosaïque passe à cinq colonnes. Les 13 captures et les huit planches sont régénérées à partir des 800 tracés (45 écrans capturés, aucun débordement, mesures inchangées). Le recueil PDF (environ 5 Mo) reste local. Poppler étant absent du poste, PyMuPDF a servi à rendre les pages, sans changer le générateur.
- **Grilles** : chapitres IX et X en génération dans le worktree `lumen-1249-grids`.
- **PR d'ouverture (constats)** : les scripts de contrôle des contrats connaissent déjà la forme des chapitres III à X (`quest-command-fixtures.mjs` et `ranking-groups-fixtures.mjs` s'arrêtent au chapitre II, le bloc compact de `expansion-server-contract.mjs` prend le reste) ; le calcul quadratique de `canonical-quests.js` n'existe plus. Restent : la migration (contrats par `--write`, origine 6, plafond de profil relevé de 2 à 8 Mio pour couvrir 9 880 quêtes résolues, environ 5,2 Mo en JSONB, plus le cinquième de plus des profils réels), l'interrupteur, les tests « dix chapitres », la mesure de performance et la recette.
- **Mesure de la taille des profils (9 décembre, chapitres III à VII en aperçu)** : 1 880 quêtes terminées → 965 620 octets ; 6 880 → 3 603 926 octets, soit environ 528 octets par quête d'extension ; 9 880 ≈ 5,2 Mo. Les plafonds qui ne bougent pas à l'ouverture (`localStorage` vers 8 900 quêtes, capture de support vers 2 100 quêtes, export des droits du compte à 10 000 lignes ou 8 Mio) sont suivis dans #1279 : aucun n'est atteint à l'ouverture, où un joueur part d'au plus 1 880 quêtes.
- **Reste pour #1266** : PR d'ouverture, mesure de performance avec les huit chapitres en aperçu, recette globale.
- **Reste pour #1269** : grilles des chapitres IX et X, rapport final, ouverture groupée.

## Point du 2026-12-09 (PR #1280 et #1281 fusionnées, grilles terminées)

- **PR #1280 fusionnée** (squash `bb6414ae`) : les 800 fiches existent en français, en anglais et en espagnol ; grilles du chapitre VIII ; lien UNESCO de Paris corrigé ; maquettes et storyboards à dix aventures.
- **PR #1281 fusionnée** (squash `d5f07386`) : lecture indexée des quêtes par aventure et constellation. Avec les chapitres III à VII en aperçu, le script de démarrage jusqu'à Mon ciel passe d'environ 815 ms à environ 350 ms (référence interrupteur fermé : environ 200 ms).
- **Grilles terminées (#1269)** : chapitre IX (8 116 500 paires) et chapitre X (9 116 500 paires), 0 problème à l'audit approfondi. **Les 8 000 grilles des chapitres III à X sont générées et auditées**, synthèse dans `docs/validation/expansion-grids/README.md` (45 732 000 paires comparées au total, 0 problème, 0 manquante).
- **Branche `feat/1266-opening`** (PR d'ouverture, à reprendre sur `main` après cette PR) : migration `20261209200000_expansion_opening_1266.sql` (origine de catalogue 6, plafond de profil relevé à 8 Mio, bloc de contrats idempotent), captures de support à 6 Mio. Restent l'interrupteur, les tests « dix chapitres » et la recette globale.
- **Reste pour #1266** : PR d'ouverture, recette globale avec les huit chapitres, puis ouverture groupée sur décision du propriétaire.

## Point du 2026-12-10 (ouverture en production, noms des chapitres)

- **PR #1283 fusionnée** (squash `9841d848`, contrôles requis verts sur le SHA exact) et déployée : les chapitres III à X sont ouverts aux joueurs (révision de catalogue 6, 9 880 quêtes). Migration de production en deux temps : contrats, plafond de profil (8 Mio) et captures de support avant la fusion ; origine de catalogue 6 juste après le déploiement, pour que ni l'ancien ni le nouveau client ne soit en défaut. Relecture conforme. Contrôle en production sur Chrome mobile : 10 chapitres, 9 880 quêtes, aucune erreur.
- **Noms des chapitres (décision du propriétaire, 10 décembre)** : le choix réversible du 8 décembre est annulé. Le menu nomme désormais tous les chapitres publiés, les fermés derrière un cadenas : le prochain à ouvrir « S'ouvre quand toutes les quêtes du chapitre précédent sont terminées », les suivants « S'ouvre après le chapitre N-1 ». Seuls les chapitres non publiés restent numérotés sans nom.
