# Parcours étoilé V2 — #1101 section 6

Base fraîche : `757165eaa3042d2299a3cfc1eefa581a65c25956` (#1105).
Branche : `codex/lumen-v2-starpath-1101`.

La planche privée a été ouverte dans le workspace et comparée aux captures ;
elle n’est pas copiée dans le dépôt. Les données de recette sont fictives.
L’application est ouverte sur sa racine normale, avec capacité LUMEN Lab et choix
V2 simulés dans un navigateur isolé. Les requêtes Supabase de production sont bloquées.
Aucune modification de l’accès bêta ou de l’hébergement.

## Six états à 390 × 804

1. [En cours, prochaine quête Jouer et verrous](01-progress-locks-390.png)
2. [Filtre non vide, numéros conservés](02-filtered-390.png)
3. [Terminée, badges manquants](03-complete-missing-badges-390.png)
4. [Maîtrisée](04-mastered-390.png)
5. [Filtre vide et retour à toutes les étapes](05-empty-390.png)
6. [Panneau de règles existant](06-rules-390.png)

Comparaison : deux colonnes en serpentin, chemin lumineux puis pointillé,
numéros du catalogue, records personnels sous les étapes terminées, quatre
pictogrammes à contours continus/pointillés, progression des quêtes distincte du
pourcentage de badges. Le doré de la carte reste réservé à la maîtrise.
Les dix étapes tiennent sans défilement à la taille standard, y compris maîtrisées.

Écarts assumés : le vrai catalogue est illustré par la Grande Ourse plutôt que
les coordonnées Antlia de la planche ; les chiffres sont ceux des fixtures et ne
reproduisent pas la maquette. Le nom de l’aventure occupe une courte ligne sous
le retour afin de préserver les accès compte/cloche et les noms longs. Les
pictogrammes officiels et le panneau existant sont conservés : « Autonomie »,
ordre des conditions et bouton Fermer en haut. Les critères ne changent pas.

## Contrôles exécutés

- [Rapport navigateur complet](browser.json) : accueil Mon ciel, retour,
  navigation et swipe, aventure verrouillée, CTA existants, absence de rang et
  chrono, filtre conservé, état vide malgré badges manquants, panneau fermé par
  bouton/extérieur/Échap et retour du focus, V1 sans grant, Jouer et reprise.
- Réponse de rang retardée pendant le panneau : échec reproduit avant correction,
  bouton d’origine conservé lors du rafraîchissement V2 et focus restauré après fermeture.
- Ordre clavier réel Tab 1→10 malgré la disposition en serpentin ; libellés des
  quatre badges avec nom et état. Pas de rang/chrono sur les verrous.
- [360 × 640](progress-360.png) : défilement vertical, cibles et dessin conservés,
  pas de débordement horizontal. [Racine de texte à 150 %](text-150-360.png).
- [Anglais](en-360.png), [panneau anglais](en-rules-360.png),
  [espagnol](es-360.png), [panneau espagnol](es-rules-360.png).
- Node : v2-sky, v2-swipe, v2-shell, v2-play, v2-dismiss, personal-records et
  performance-badge (15 cas) réussis. Catalogue, i18n, format et cohérence
  documentaire vérifiés. La validation complète de livraison appartient à la CI.

## Recette physique restante

Safari/iPhone, PWA installée et Android réels, réglages de taille de texte du
système, lecteur d’écran et gestes physiques restent **non testés**. Les captures
Chromium avec fixtures ne prouvent ni une connexion réelle au compte de Cédric,
ni un déploiement. Aucun ticket ne doit être fermé sur cette seule preuve.
