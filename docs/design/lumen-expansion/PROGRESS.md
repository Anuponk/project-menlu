# #1249 · Suivi des chapitres 03–10

**Conception livrée ; aucune mise en jeu.** Branche de départ `fe66977009c6eb5eec533ac8805c42136d6b0efa`.
Main observée au démarrage : `13c024ee17df4a62b631b461b0eb54a0a841a906` (non modifiée dans ce chantier).

| Jalon | État vérifié | Preuve |
|---|---|---|
| 1 · Catalogue | 64 aventures, 640 noms distincts | 8 dossiers, 8 fichiers d’aventure par chapitre |
| 2 · Production C03 | 80 fiches, 80 SVG, 800 étapes | Contrôle C03 et volume PDF 44 pages |
| 3 · Revue C03 | 8 planches de 10 examinées | Ancres principales explicites ; livre de Fin du début redessiné pour se distinguer du Comptable des rêves |
| 4 · C04–C10 | 560 fiches, 560 SVG, 5 600 étapes | Revue des 560 figures en planches ; corrections individuelles documentées ci-dessous |
| 5 · Maquettes & storyboards | 13 états photographiés en portrait, 8 storyboards | Prototype autonome, 8 planches PNG et PDF collectif 8 pages |
| 6 · Atlas | 8 volumes, 316 pages pour l’atlas global, 714 pour le recueil, HTML autonome | Sorties ouvertes, consultation et contenu ci-dessous |
| 7 · Audit global | 0 erreur structurelle ; 640 IDs uniques dans chaque PDF global | Rapport strict ; test Chromium hors ligne, fichiers réels et aucun appel HTTP |
| 8 · Spécification d’intégration | Rédigée, pas implémentée | [Contrat design-only](specification/INTEGRATION.md) |

## Contrôles effectués

- Les 640 tracés ont été vus sur planches de contact. Exemples de retouches : écartement du motif de mains C04 ; Rideau, longue-vue et canoë C05 ; arêtes locales en double C06 ; Nacelle et Vaisseau à Plis de Saison C08 ; Brèche, Bal, Grenier et Banc C09 ; gramophone retracé en C10.
- Recherche des tracés identiques et de recouvrements d’au moins 50 % sur un masque de 48 px, en essayant les huit symétries du carré : **aucune paire signalée**. Ce seuil est empirique et ne prouve pas l’absence de ressemblances éditoriales.
- PDF ouverts avec PyMuPDF et contrôlés sur toutes les pages pour les blocs hors page, le texte non vide et les IDs ; contrôle visuel par échantillons des couvertures, sommaires, pages à une ou plusieurs figures et fiches. Folios isolés agrandis et renvois de page ajoutés après revue.
- Les glyphes, points, segments et étapes sont contrôlés entre le JSON et les SVG ; le JSON de l’atlas HTML est comparé aux fichiers sources compilés. Atlas testé depuis `file://`, Chromium 393×852, 8/64/640, filtres, comparaison, étape 0/1/10 et fiches, 0 requête réseau. Prototype testé séparément en portrait.
- 151 rubriques factuelles portent des sources. Les autres encadrés, les légendes, étoiles, régions et noms pseudo-latins du catalogue sont des fictions. Deux liens officiels hérités du lot polaire ont été remplacés avant l’édition finale.

## Reste avant une éventuelle commercialisation

- Relecture éditoriale et culturelle indépendante ; valider en particulier l’usage commercial des symboles rattachés à des personnes, bâtiments, genres ou œuvres. Aucun avis juridique ni autorisation de tiers n’est revendiqué.
- Recette sur Android/iPhone physiques, lecteur d’écran et mouvement réduit en intégration réelle. Ce chantier n’a pas activé la navigation ou les célébrations dans Lumen.
- Grilles, difficulté, modèle de récompenses réel, marketing, activation et prix : hors périmètre. Aucun changement de compte, base de données, droits Premium, progression, chapitre I/II, V1, merge ou déploiement.

## Extension à 800 constellations (9 décembre 2026)

Le tableau ci-dessus décrit l'état initial à 640. État actuel :

| Jalon | État vérifié | Preuve |
|---|---|---|
| Catalogue | 80 aventures, 800 constellations, noms, noms latins et étoiles tous distincts | 10 fichiers d'aventure par chapitre ; 16 aventures nouvelles (A09 et A10 de chaque chapitre) |
| Production | 800 fiches, 800 SVG, 8 000 étapes | `validate.py --strict --documents` : 0 erreur, 0 paire proche, 34 538 étoiles |
| Atlas | 8 volumes, atlas global 394 pages, recueil 890 pages, HTML autonome | générés sur le poste, hors dépôt (voir `.gitignore`) |
| Audit #1264 | 34 fiches corrigées, 198 rubriques factuelles relues | [rapport](validation/rapport-audit-1264.md), [registre des droits](validation/registre-droits.md) |
| Revue visuelle | 80 planches d'aventure et 8 vues d'ensemble lues | `validation/planches/` |

Non refait à 800 : storyboards et captures de maquettes ; test Chromium de l'atlas HTML.
