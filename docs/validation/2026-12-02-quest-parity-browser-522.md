# Parité historique / stable dans le navigateur (#522) — 2 décembre 2026

Suite : `scripts/quest-parity-browser-tests.mjs`. Complète la matrice du 1er décembre (`2026-12-01-quest-parity-522.md`), qui laissait deux points non prouvés : la présentation de la victoire et la reprise d'une tentative interrompue.

Aucun module de `src/` n'est modifié.

## Méthode

Deux quêtes de la même constellation suivent exactement le même parcours, sur la vraie page, avec un compte simulé (faux serveur local, aucune donnée réelle) :

| Témoin | Identifiant | Origine | Grille | Récompense publiée |
|---|---|---|---|---|
| historique | `base-q025` | index numérique | 7 × 7 | 1 étoile, pas de bonus |
| stable | `planned-real-04-q08` | identifiant stable | 7 × 7 | 1 étoile, pas de bonus |

Les témoins sont choisis par les données (même constellation, même taille, même définition de récompense) : si le catalogue change, la suite en choisit d'autres ou échoue clairement.

Parcours, pour chaque témoin, à 390 × 844 puis 1440 × 900 :

1. le compte a terminé toutes les quêtes précédentes ; la quête témoin est sa prochaine quête ;
2. ouverture depuis Mon ciel, premier geste, une case marquée ;
3. rechargement de la page en pleine partie, retour sur Jouer ;
4. reprise, résolution, première victoire confirmée par le serveur simulé ;
5. « Quête suivante » ;
6. rechargement, retour dans le détail de la constellation.

À chaque étape, ce que voit le joueur est relevé sous une forme indépendante de la quête (éléments visibles, boutons, états, types de récompenses ; les nombres sont neutralisés) puis comparé entre les deux témoins par égalité stricte.

## Résultat

| Étape | Relevé comparé | Verdict |
|---|---|---|
| Ligne dans Mon ciel avant de jouer | état « prête », badges | identique |
| Grille avant le premier geste | masque « Touchez la grille pour commencer », commandes, en-tête | identique |
| Partie en cours | commandes, tentative en cours et qualifiante | identique |
| Reprise après rechargement | même quête rouverte, « Tentative en pause », marque conservée, même tentative | identique |
| Écran de victoire | blocs visibles, boutons actifs, étoile et quatre badges annoncés, une lumière nouvelle sur la figure, progression, victoire confirmée | identique |
| Quête suivante | la suivante du catalogue | identique |
| Après rechargement | ligne « terminée », quatre badges | identique |
| Zone de sauvegarde | `solved` pour l'historique, `canonicalQuestState` pour le stable, l'autre zone intacte | adaptateur de compatibilité, attendu |

**Aucune divergence visible entre une quête historique et une quête stable sur ce parcours.** Les deux points laissés ouverts le 1er décembre sont levés pour ce parcours.

## Constats annexes, sans effet pour le joueur

- La figure d'une constellation allume d'abord ses étoiles d'atlas, puis des lumières secondaires. La Lyre a moins d'étoiles d'atlas que de quêtes : la 5e quête allume une étoile d'atlas, la 8e une lumière secondaire. Cela dépend de la position dans la constellation, pas de l'origine de la quête ; la suite compte donc « une lumière nouvelle », quelle qu'elle soit.
- Le chemin historique écrit encore un sous-titre dans l'ancienne fenêtre de succès (`successSub`, texte en français non traduit). Cet élément n'est pas visible sur l'écran de victoire actuel ; la suite le vérifie (`subtitle: null` pour les deux témoins). À retirer lors d'une extraction du présentateur de victoire, pas avant.
- En mode recette (`?qa=new`), la reprise d'une quête stable après rechargement est désactivée par construction (`restoreCanonicalCampaignAttempt` s'arrête en recette) alors que celle d'une quête historique fonctionne. Ce mode ne sert qu'aux tests ; la comparaison est donc faite avec un compte simulé, comme chez un joueur connecté.

## Limites

- Serveur simulé : la confirmation de la commande historique est calculée par la règle partagée du dépôt (`applyLegacyVictory`), comme dans `canonical-replay-browser-tests.mjs`. Aucun reçu réel, aucune base de données, aucune donnée de production.
- Un seul couple de témoins, sans bonus de quête ; les quêtes avec bonus, les fins de constellation et d'aventure ne sont pas comparées ici (la navigation l'est par la matrice du 1er décembre, sur tout le catalogue).
- Pas de coupure réseau, pas de changement de compte, pas d'appareil réel.
- Le rejeu d'une quête déjà terminée n'est pas comparé côte à côte.

## Suite proposée

Les deux pistes d'extraction du 20/11 (routage unique par quête, présentateur de victoire commun) disposent maintenant d'un filet : cette suite doit rester verte à l'identique après chacune. Aucune n'est engagée ici.
