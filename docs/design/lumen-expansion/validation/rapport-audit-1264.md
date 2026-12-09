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
- Aucun avis juridique professionnel. Un point laissé à l'arbitrage du propriétaire : C07-A06-K01 (voir le registre).
- Les 30 liens UNESCO ne s'ouvrent pas automatiquement (page anti-robot). Contrôle du 9 décembre 2026 par leur identifiant dans Wikidata (P757) : 29 liens conformes ; le lien de Paris (C07-A01-K01), qui menait à une page d'atlas, pointe désormais vers la fiche du bien 600.

## Complément du 9 décembre 2026, après fusion

- C09-A03-K06 « Horloge fondante » remplacée par « Pendule sans aiguilles » : motif trop proche d'un tableau protégé (voir le registre). Validation stricte rejouée : 0 erreur, 0 paire proche, 0 doublon.
