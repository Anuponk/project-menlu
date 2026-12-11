# Lumen · Des ciels à inventer

Extension documentaire des chapitres 03–10. Les figures, noms pseudo-latins,
régions et étoiles principales sont de fiction. Les chapitres 1 et 2, l’app et
les sauvegardes ne sont pas modifiés. **Aucune grille n’est fournie.**

## Lire, réviser, régénérer

- [Spécification d’intégration future](specification/INTEGRATION.md).
- [Progression et audit](PROGRESS.md).
- `catalog/chapters.json` : navigation, palette et narration de chaque chapitre.
- `catalog/chapter-XX/adventure-YY.json` : sources éditoriales et contours d’une aventure.
- `chapters/chapter-XX/adventure-YY/` : géométrie normalisée, métadonnées et SVG
  générés, une fiche par fichier. Les contours source ne sont jamais des coordonnées RA/Dec ou HIP.
- `mockups/` et `storyboards/` : prototypes visuels V2 hors application.
- `atlas/html/` : ouvrir le fichier HTML en local, sans serveur ; sélectionner
  chapitre et aventure ou comparer jusqu’à trois silhouettes.
- `atlas/pdf/` : huit volumes, l’édition intégrale et le recueil des fiches.
- `validation/` : rapport de cardinalité et rapprochement, planches de contact.
  Les PDF/HTML volumineux et l’ensemble des SVG/JSON peuvent être distribués par
  l’archive de téléchargement plutôt que dupliqués dans Git.

Sur Linux, préparer Python 3.11+ et les polices TrueType Noto Sans et Noto Serif
(`fonts-noto-core` sur Debian/Ubuntu). Travailler depuis ce dossier :

```sh
python3 -m pip install -r scripts/requirements.txt
python3 scripts/compile_figures.py
python3 scripts/render_atlas.py
python3 scripts/render_html.py
OPENBLAS_NUM_THREADS=3 python3 scripts/validate.py --strict --documents
```

Le build ne génère que les documents et figures fictives. Pour travailler sur
une seule livraison, `compile_figures.py 3` et `render_atlas.py 3` isolent C03 ;
`validate.py --chapter 3` vérifie les sorties intermédiaires. Le contrôle final
strict exige 800 fiches et SVG (80 aventures, 8 000 étapes de révélation). Avant de déplacer une fiche, figer ses identifiants
et éviter tout renommage après une éventuelle intégration future.

## Références historiques

Les fichiers V0 [spec](../chapters-3-10-spec-v1.md), [JSON](../lumen-chapters-3-10.json)
et [HTML](../lumen-chapters-3-10.html) restent intacts. Ce sont d’anciens prototypes
à 80 tracés, pas le catalogue cible. [EPIC #1249](https://github.com/Anuponk/project-menlu/issues/1249).
