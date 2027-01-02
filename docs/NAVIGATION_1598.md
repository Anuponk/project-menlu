# Navigation « Compétition » et « Amis » (#1598), en aperçu

Arbitrage du propriétaire du 02/01/2027 et neuf maquettes dans le ticket. **État : aperçu réservé à un compte,
aucune ouverture générale.** L'ouvrir à tous demande un accord séparé.

## Aperçu

- Deux conditions (`src/ui/nav-preview.js`) : la capacité `analytics_cockpit`, lue sur le serveur, et l'interrupteur
  « Aperçu : nouvelle navigation » de Mon espace › Administration. Le choix est gardé sur l'appareil, pour ce compte.
- Sans les deux, aucun écran ne change. Aucune migration, aucune règle, sauvegarde ou droit modifié.
- Retour arrière : le même interrupteur, sans recharger la page.

## Écrans

| Onglet | Contenu | Repris de |
|---|---|---|
| Mon ciel | bandeau du Défi du jour : à jouer, en cours, terminé ; absent si le défi est indisponible | `openV2Daily`, même action que « Jouer le défi » |
| Compétition › Défi du jour | ouvert par défaut ; action principale, puis résultat et podium ; semaine et duels en attente | `v2-competition.js` |
| Compétition › Duels | reçus, envoyés (archivés compris), terminés (entraînements compris) | historique de « Mes défis » (#1570) |
| Compétition › Classements | Semaine, XP du mois, Carrière | semaine (#1324) et `lumen_voyager_career` |
| Amis | invitations reçues d'abord, recherche, « Défier » par ami | `#friendsBody`, déplacé et non copié |
| Mon espace | raccourci « Classement de carrière » | carte du Voyageur |

- Le bandeau « Classement de la semaine », avec le rang du joueur, reste toujours dans l'onglet Défi du jour : sous le
  défi ou son résultat, au-dessus des jours. Il mène à Classements › Semaine (demande du propriétaire, 02/01/2027).
- XP du mois : ‹ et › parcourent les mois, du premier reçu au mois en cours (`lumen_voyager_career`, `p_month`).
  Sans la migration `20270102150000`, le mois en cours s'affiche seul, sans flèche.
- « Défier » ouvre la grille et le temps ; rien n'est envoyé avant le dernier bouton.
- Le nombre de duels vient de la boîte de réception déjà lue pour la cloche : aucune requête de plus.
- XP du mois et Carrière suivent l'accès au classement de carrière ; sans lui, seule la semaine est montrée.

## Écarts avec les maquettes

- **Mois précédents** : pas de flèches, le serveur ne sait lire que le mois en cours.
- **Temps à battre** sur un duel reçu : absent, la liste du serveur ne le donne pas avant la partie.
- **Défi terminé** : les jours de la semaine restent au-dessus du podium, pour consulter un autre jour.
- Les couleurs, cartes et textes existants sont gardés quand la maquette n'apporte pas de fonction.

## Avant d'ouvrir à tous

Essai du propriétaire sur téléphone ; écran d'un invité ; repères « nouveauté » et textes qui citent « Défis » et
« Social » ; mesure des écrans. Test : `scripts/nav-preview-browser-tests.mjs`.
