# Lumen — Spécification chapitres 3 à 10
Statut : proposition de conception, aucun déploiement.
## Structure
10 chapitres cible, 8 aventures par chapitre, 10 constellations par aventure, 10 quêtes par constellation. Extension C03–C10 : 64 aventures, 640 constellations, 6400 quêtes. Ne pas restructurer les chapitres existants sans audit.
## Catalogue des aventures
| Chapitre | Aventures dans l'ordre proposé |
|---|---|
| C03 Loufoque | Animaux déjantés ; Objets improbables ; Cuisine cosmique ; Inventions inutiles ; Monstres ridicules ; Métiers absurdes ; Sports loufoques ; Grand n'importe quoi |
| C04 Musique | Classique ; Rock ; Jazz et blues ; Pop ; Électronique ; Musiques du monde ; Instruments ; Légendes de la musique |
| C05 Humanité | Scientifiques ; Inventeurs ; Artistes ; Explorateurs ; Écrivains ; Sportifs ; Personnalités historiques ; Figures de la paix |
| C06 Cinéma | Western ; Science-fiction ; Aventure ; Fantastique ; Horreur ; Comédie ; Animation ; Espionnage |
| C07 Monde | Europe ; Afrique ; Asie ; Amérique du Nord ; Amérique du Sud ; Océanie ; Régions polaires ; Merveilles du monde |
| C08 Temps | Préhistoire ; Antiquité ; Moyen Âge ; Renaissance ; Révolution industrielle ; XXe siècle ; Futur proche ; Futur lointain |
| C09 Rêves | Rêves d'enfants ; Mondes impossibles ; Cauchemars ; Mondes miniatures ; Univers enchantés ; Illusions ; Mondes parallèles ; Rêves oubliés |
| C10 Éternité | Origines ; Éléments ; Vie ; Temps ; Espace ; Chaos ; Infini ; Dernière Lumière |
## Premier lot éditorial C03
Chaque ligne liste les dix constellations de l'aventure.
- A01 Animaux déjantés : Canard cosmique ; Licorne dépressive ; Poulpe à moustache ; Lama astronaute ; Pingouin en tongs ; Escargot supersonique ; Girafe pliable ; Hamster prophète ; Crocodile végétarien ; Chat invisible.
- A02 Objets improbables : Chaussette perdue ; Grille-pain intergalactique ; Théière de l'apocalypse ; Parapluie troué ; Réveil insomniaque ; Brosse à dents royale ; Valise sans fond ; Télécommande fugitive ; Caddie volant ; Chaise à trois pieds.
- A03 Cuisine cosmique : Cornichon suprême ; Banane volante ; Patate royale ; Pizza carrée ; Croissant lunaire ; Spaghetti infini ; Fromage chantant ; Oeuf philosophe ; Soupe de comète ; Biscuit indestructible.
- A04 Inventions inutiles : Machine à plier l'eau ; Ventilateur à vent ; Réveil silencieux ; Lunettes pour taupe ; Échelle horizontale ; GPS pour poissons ; Aspirateur à nuages ; Imprimante à silence ; Horloge sans heure ; Machine à perdre du temps.
- A05 Monstres ridicules : Dragon enrhumé ; Vampire sans dents ; Fantôme timide ; Yéti frileux ; Cyclope myope ; Momie débandée ; Ogre minuscule ; Loup-garou chauve ; Kraken en bouée ; Troll poli.
- A06 Métiers absurdes : Coiffeur de comètes ; Plombier lunaire ; Facteur des trous noirs ; Dresseur de cailloux ; Jardinier du vide ; Comptable des rêves ; Accordeur de tonnerre ; Peintre de nuit ; Réparateur d'arc-en-ciel ; Inspecteur des siestes.
- A07 Sports loufoques : Curling de météorites ; Marathon immobile ; Tennis sans balle ; Natation dans le vide ; Saut en profondeur ; Lancer de chaussette ; Football à trois buts ; Cyclisme carré ; Ski sur Saturne ; Championnat de sieste.
- A08 Grand n'importe quoi : Roi du mercredi ; République des coussins ; Lune en carton ; Nuage à roulettes ; Moustache autonome ; Triangle rond ; Porte sans mur ; Ombre lumineuse ; Fin du début ; Grand Bazar.
## Contrat éditorial et technique
Identifiants stables C03-A01-K01-Q01 (proposition, adapter au schéma existant sans migration destructive). Une fiche par constellation : titre, pseudo-latin marqué fictif, résumé, légende originale 60–120 mots, anecdote 20–60 mots, type réel/fictif, sources si fait réel, région céleste, étoile principale (référence à un sommet), nombre de sommets calculé, points normalisés et arêtes, 10 étapes de révélation non vides, texte alternatif, palette héritée du chapitre. Les données astronomiques fictives ne doivent jamais être présentées comme officielles. Aucun portrait, logo, paroles ou musique protégés sans vérification des droits.
## UX mobile V2
Mon ciel > chapitre > aventure > constellation > quête. Préférer sélecteur compact de chapitre et swipe aventure/constellation, parcours de 10 quêtes visible sans scroll si possible. Carte chapitre : progression entière sans décimales. Aventure verrouillée : reste visible, offre intégrée sous bandeau, pas de redirection brutale ; conserver règles Premium et déblocage par badges existantes. Fiche avant première victoire : aucun tracé révélé ; après victoire n : uniquement segments des étapes <= n ; à 10 : fiche complète et célébration dorée rejouable. Prévoir retour, accessibilité, contraste et réduction des animations. Ne pas modifier V1.
## Validation
Unicité des identifiants, 8/10/10 cardinalités, bornes des coordonnées, arêtes valides et non dupliquées, 10 étapes non vides, étoile principale existante, texte individualisé, sources vérifiées, absence de doublons thématiques et de silhouettes trop proches. Grilles résolubles sans hasard, audit difficulté et similarité. Tests de progression, hors ligne, reprise, classement, badges, droits acquis. Pas de modification des records historiques. Publication par chapitre après validation éditoriale et technique.
## Jalons
1. Catalogue 640 noms (C03 : 80 proposés ; C04–C10 : 560 à écrire).
2. Fiches et tracés individualisés par aventure ; recycler les 80 prototypes V0 lorsque pertinents.
3. Atlas HTML et JSON restructurés ; storyboard mobile complet.
4. Validation artistique, droits, faits et accessibilité.
5. Génération et audit des grilles.
6. Intégration V2 et tests privés avant publication.
Le catalogue C03 est une proposition ; les fiches et tracés complets ne sont pas encore livrés. L'ancien atlas V0 ne respecte pas la nouvelle hiérarchie.