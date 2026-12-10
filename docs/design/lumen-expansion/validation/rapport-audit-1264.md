# Audit artistique, éditorial, factuel et juridique — chapitres III à X (#1264)

État au 9 décembre 2026, branche `content/1263-catalogue-800`.

## Résultat

Les 800 constellations passent la validation stricte avec documents : 0 erreur, 0 paire proche sous huit symétries, 0 doublon de nom, de nom latin, d'étoile, de légende, de « Le saviez-vous » ou d'anecdote. 34 fiches ont été corrigées pendant l'audit ; le détail avant/après est dans `registre-droits.md`.

## Ce qui a été contrôlé, et comment

| Contrôle | Méthode | Résultat |
| --- | --- | --- |
| Structure, longueurs, identifiants, 10 étapes de révélation par figure | `scripts/validate.py --strict --documents` | 0 erreur sur 80 aventures, 800 fiches, 800 SVG, 8 000 étapes |
| Proximité des tracés | recouvrement 48 px sous 8 symétries, seuil 0,5 | 0 paire signalée |
| Unicité des textes | script de contrôle sur noms, noms latins, étoiles, légendes, rubriques | 3 doublons trouvés, 3 corrigés (1 nom latin, 2 noms d'étoile) |
| Faits | relecture des 198 rubriques factuelles | aucun fait jugé faux ; 31 reformulés pour la règle juridique |
| Personnes, œuvres, marques | recherche des noms propres dans tous les textes visibles, puis lecture | 31 fiches réécrites (personnes vivantes ou décédées depuis moins de 70 ans, titres, marques) |
| Sources | 199 liens `https` ; contrôle HTTP des sources ajoutées | 30 liens `whc.unesco.org` non vérifiables par outil (403) |
| Dessins | lecture des 80 planches d'aventure et des 8 vues d'ensemble `planches/CNN-vue-ensemble.png` | aucun tracé bloquant ; 4 tracés perfectibles |

## Tracés perfectibles, non bloquants

Lisibles avec leur nom, mais moins évidents que les autres. À reprendre si le propriétaire le souhaite :

- C04-A09-K06 (grenouille)
- C05-A09-K09 (béquilles)
- C09-A10-K04 (balançoire)
- C09-A10-K10 (ricochets)

## Limites

- La revue visuelle a été faite par Claude sur des planches rendues, pas sur un téléphone.
- La relecture des faits ne remplace pas une vérification par une personne compétente avant commercialisation.
- Aucun avis juridique professionnel. Le point C07-A06-K01, laissé à l'arbitrage le 9 décembre, est traité le 10 décembre (voir plus bas et le registre).
- Les 30 liens UNESCO ne s'ouvrent pas automatiquement (page anti-robot). Contrôle du 9 décembre 2026 par leur identifiant dans Wikidata (P757) : 29 liens conformes ; le lien de Paris (C07-A01-K01), qui menait à une page d'atlas, pointe désormais vers la fiche du bien 600.

## Complément du 9 décembre 2026, après fusion

- C09-A03-K06 « Horloge fondante » remplacée par « Pendule sans aiguilles » : motif trop proche d'un tableau protégé (voir le registre). Validation stricte rejouée : 0 erreur, 0 paire proche, 0 doublon.

## Complément du 10 décembre 2026 : reliquat de clôture

### C07-A06-K01 : risque de marque levé

« Les Coques du port de Sydney » reproduisait la silhouette d'un édifice dont le nom et l'image sont protégés comme marques par son exploitant. Conformément à l'arbitrage du 9 décembre (remplacer en autonomie les contenus incertains), la constellation est remplacée par **« Le Koala de la fourche haute »**.
- Tous ses éléments sont nouveaux : nom, textes, tracé et source (Australian Museum), avec les traductions en anglais et en espagnol.
- L'identifiant est conservé : quêtes, grilles, révision de catalogue 6 et progressions sont inchangées.
- Le détail est dans le registre, § 2.

### Les quatre tracés perfectibles, relus

| Tracé | Lecture | Décision |
| --- | --- | --- |
| C04-A09-K06 grenouille | corps, patte et sac vocal gonflé reconnaissables avec le nom | conservé |
| C05-A09-K09 béquilles | fidèle à une béquille d'aisselle : deux montants qui se rejoignent sur un pied unique | conservé |
| C09-A10-K04 balançoire | mélangeait une vue de face et des cordes lancées vers l'avant ; les cordes croisaient les pieds | **redessiné** de côté : portique en A, siège tout en haut sous l'étoile, deux arcs de trajectoire |
| C09-A10-K10 ricochets | arcs successifs au-dessus de l'eau, lecture correcte | conservé |

### Régénération et preuves

- La chaîne complète a été rejouée : `compile_figures.py`, `contact_sheets.py` (planches C07-A06, C09-A10 et vues d'ensemble), `render_atlas.py`, `render_html.py`, puis `validate.py --strict --documents`.
  - Résultat : 800 fiches, 800 SVG, 8 000 étapes, 0 erreur, 0 paire proche.
  - Les vues d'ensemble des six autres chapitres sont ressorties identiques à l'octet : le rendu est déterministe.
- Le catalogue du jeu a été reconstruit : `build-expansion-catalogue.mjs` puis `publish-expansion.mjs --write --open`.
  - Seuls les noms de C07-A06-K01 changent dans la publication.
  - `access-origins.json` (historique et digest de la révision 6) et `expansion-play.json` (grilles) sont inchangés.
- **Atlas HTML à 800** : `scripts/test_atlas_browser.mjs` attendait encore 64 aventures et 640 figures. Il est aligné sur 80 et 800, et passe dans Chromium à 393 × 852, hors ligne, sans aucune requête réseau : filtres, comparaison, niveaux 0/1/10 et fiches OK.
- **Archives vectorielles** : leur contenu a été comparé fichier par fichier avec les archives versionnées.
  - Celles de C05, C06 et C07 étaient en retard sur les fiches : elles contenaient deux légendes d'avant correction et l'ancien lien UNESCO de Paris. Elles sont régénérées, comme celle de C09.
  - Les archives de C03, C04, C08 et C10 avaient un contenu identique ; elles sont laissées telles quelles.
- Empreintes SHA-256 des sorties régénérées le 10 décembre 2026 :
  - archives non versionnées produites par `package.py` :
    - `Lumen-Chapitres-03-10-Dossier-de-conception.zip` : `e420cb432c3c1eba07897bea7b8b8c703bac886e73985da42e525fb113381e17`
    - `Lumen-Atlas-Chapitres-03-10-Volumes.zip` : `b66424af2063c77c91efc6ea25c1851667eb54dec4dbe9728c5eb591e404e372`
  - atlas HTML (non versionné) `Lumen-Atlas-Chapitres-03-10.html` : `7f275d1d44fee1152a4c32c48b9a295d489f5d361c5b22208103cd0dc143cb35`
- Comme le 9 décembre, la revue visuelle a été faite sur des planches rendues, pas sur un téléphone. Ce n'est pas un avis juridique.
