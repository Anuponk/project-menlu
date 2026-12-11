# Lumen · maquettes mobiles V2
[Ouvrir la maquette interactive hors ligne](Lumen-Maquettes-Mobiles.html). Télécharger le fichier HTML et l'ouvrir dans un navigateur. Aucun serveur, compte, réseau, stockage local ni son requis. Les interactions ne modifient pas le jeu. Les états de scénario ne sont pas un aperçu des droits réels du compte.
## Parcours et captures
| État | Interaction du prototype | Capture 393 × 852 |
|---|---|---|
| Choix du chapitre | Choisir le chapitre 4; les chapitres I et II sont laissés à leur parcours habituel. | [01](screens/01-choix-chapitre.png) |
| Présentation | Carte de chapitre, texte court, explorer ou rejouer l'introduction. | [02](screens/02-presentation.png) |
| Aventures | Balayer en horizontal ou utiliser les flèches. Visibilité des 10 aventures. | [03](screens/03-aventures.png) |
| Constellations | Balayer ou utiliser les flèches; atteindre les 10 titres. | [04](screens/04-constellations.png) |
| Quêtes | Dix boutons en 3 lignes sur portrait. Le bouton 5 simule une victoire. Badges ⓘ lance une explication, pas une vue alternative. | [05](screens/05-quetes.png) |
| Fiche | Sans révélation intégrale avant la dixième victoire. | [06](screens/06-fiche.png) |
| Révélation | Curseur 0–10, première victoire et progression cumulative avec les véritables données du tracé. | [07](screens/07-revelation.png) |
| Fin de constellation | Légende gagnée; pas d'or si les badges ne sont pas tous maîtrisés. Rejouable. | [08](screens/08-fin-constellation.png) |
| Fin d'aventure | Mosaïque de dix tracés. L'exemple doré montre uniquement le cas 100 % maîtrisé. Rejouable. | [09](screens/09-fin-aventure.png) |
| Fin de chapitre | Dix motifs, actions claires et célébration rejouable. | [10](screens/10-fin-chapitre.png) |
| Finale Lumen | Dix chapitres autour de la première étoile, sans achat. | [11](screens/11-finale-lumen.png) |
| Aventure verrouillée | Aperçu et offre intégrée. Aucun renvoi automatique vers la boutique. | [12](screens/12-aventure-verrouillee.png) |
| Avant la première victoire | Ni étoile appartenant à la constellation, ni segment visible. | [13](screens/13-avant-premiere-victoire.png) |
Les vues de célébration sont des scénarios de maquette. Pour les ouvrir directement, ajouter à l'URL du fichier, par exemple `?screen=fin-aventure&chapter=4&stage=10&master=true`, `?screen=fin-chapitre&chapter=4&stage=10` ou `?screen=finale&chapter=10&stage=10`. Le catalogue embarque les 800 tracés; chaque chiffre d'étape contrôle véritablement la révélation.
La progression affichée dans les exemples est fictive, en pourcentages entiers. Réutiliser en production les droits et calculs existants, pas les événements simulés de cette maquette. « À compléter » et la barre d'icônes hors Mon ciel illustrent l'emplacement actuel; aucun changement d'activation, de store ou de navigation réelle.
## Régénération et contrôle
Depuis `docs/design/lumen-expansion/`, exécuter `python mockups/generate.py`. Avec Playwright/Chromium, `node mockups/capture.cjs` génère les PNG et [les mesures](screens/mesures.json), et lance des assertions de navigation. Définir `CHROMIUM` si le navigateur n'est pas installé avec Playwright. Les captures des storyboards sont temporaires (`STORY_FRAMES_DIR`).
