# Licence des données astronomiques dérivées

`stellarium-western-figures.json` est dérivé des données de constellations
**Western** de Stellarium Sky Cultures et des coordonnées **Hipparcos II**.

Données de constellations Western © équipe Stellarium, CC BY-SA ; coordonnées
stellaires Hipparcos II (ESA) via CDS VizieR. Projection et adaptation pour Lumen.

- Ce fichier de données reste sous licence **CC BY-SA** (partage dans les mêmes
  conditions). Cette licence ne s’applique pas au jeu : le reste de Lumen est
  « tous droits réservés » (voir `LICENSE` à la racine).
- Notice Stellarium Western : https://github.com/Stellarium/stellarium-skycultures/blob/92df9e4c48c7a3b21d4b0cfc6ce088dd8ce2f2df/western/description.md
- Catalogue Hipparcos II : https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=I%2F311%2Fhip2
- Transformations documentées : `docs/ASTRONOMY_DATA_ATTRIBUTION.md`

## Tracés validés du Ciel réel (LUMEN V2, #1212)

`v2-validated-figures.json` contient les tracés de **19 constellations** validés par
le propriétaire le 4 décembre 2026. Les 69 autres, et `stellarium-western-figures.json`
lui-même, ne changent pas.

- 16 figures suivent **Stellarium · Modern (IAU)** (équipe Stellarium, CC BY-SA 4.0) :
  https://github.com/Stellarium/stellarium/blob/8149c83cd436133d50b093721e875d8027da50ad/skycultures/modern_iau/description.md
- le Bélier suit **Stellarium · H. A. Rey** (Mike Richards, Georg Zotti, d’après
  H. A. Rey ; CC BY-SA 4.0) : https://github.com/Stellarium/stellarium/blob/8149c83cd436133d50b093721e875d8027da50ad/skycultures/modern_rey/description.md
- la Table et le Microscope sont des **propositions Lumen** : la figure Western
  complétée d’étoiles Hipparcos II (η et α Mensae ; θ¹ Microscopii).
- Positions : Hipparcos II (`I/311/hip2`, ICRS J1991.25), comme pour l’atlas Western.
- Modifications apportées : sélection des segments, projection tangentielle dans le
  cadre de Lumen, ordre d’illumination. Ce fichier reste sous **CC BY-SA 4.0** ; la
  licence ne s’applique pas au jeu.
- Sources reproductibles : `scripts/fixtures/astronomy/v2-validated-lines.json`,
  `scripts/fixtures/astronomy/hipparcos-v2-validated-coordinates.json`,
  `node scripts/build-v2-validated-figures.mjs --check`.
