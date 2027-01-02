# Défier depuis un bilan, un classement ou un compagnon virtuel (#1547)

## Parcours

| Départ | Action | Résultat |
|---|---|---|
| Bilan d'une quête réussie | « Défier un ami », au-dessus de « Mon ciel » et « Rejouer » | le temps retenu s'affiche, puis le partage habituel (lien, QR, ami) |
| Pseudo ou avatar d'un joueur | fiche avec « Ajouter aux amis » et « Défier » | rien ne part au premier appui ; un défi se confirme avec la grille et le temps |
| Compagnon virtuel | fiche à son pseudo, sans étiquette (#1580), « Défier » seulement | duel d'entraînement, revanche, historique à part dans « Mes défis » |

Un classement sans quête (aventure, constellation, défi du jour, semaine) propose un choix de quêtes :
mes 12 dernières grilles classées pour un joueur, mes 12 dernières quêtes réussies pour un compagnon.
Le défi du jour officiel n'est jamais rouvert.

## Règles tenues par le serveur

- **Temps retenu** : le meilleur essai classé de l'appelant sur la grille et la révision exactes
  (`ranking_scores`). Un record local seul ne suffit pas ; la fiche dit alors comment en obtenir un.
  Rien n'est joué, aucun délai n'est consommé.
- **Cible** : seul l'affichage de la fiche part du pseudo. Les actions utilisent une référence opaque :
  si le pseudo change de main entre-temps, le défi suit la personne affichée.
- **Hors amis** : accepté par défaut, réglable dans « Amis et défis » (« Accepter les défis de joueurs hors
  de mes amis »). Ces défis arrivent dans la boîte de réception, **sans notification push**, réservée aux
  amis comme avant.
- **Anti-spam** : 30 défis par jour, dont 5 à des inconnus ; 3 par semaine vers le même inconnu ; 10 reçus
  d'inconnus par jour ; une seule réponse attendue par grille et par personne.
- **Blocage** : retire l'amitié et les défis jamais ouverts, empêche défis et demandes. L'autre joueur
  voit la même réponse que pour quelqu'un d'indisponible.
- **Exclus** : soi-même, invités, profils inconnus. Un visiteur est invité à se connecter et retrouve la
  fiche ensuite, pendant 15 minutes dans le même onglet.

## Duel virtuel

Le temps à battre est celui de #1545, relu par le serveur à la création. Le duel a sa table
(`lumen.virtual_duels`, 200 derniers par joueur) et sa propre sauvegarde de partie : la partie de campagne
en cours n'est pas touchée. Aucun classement, badge, récompense, notification ni statistique de défi
humain. Si l'enregistrement échoue, le résultat n'est pas annoncé : « Réessayer » le renvoie.

Fermer ce message sans réessayer laisse le duel « commencé » ; il se reprend depuis l'historique.

## « Mes défis » : les deux historiques (#1570)

Constat du 30/12/2026 (lecture seule en production) : le duel gagné par le compte habituel était
enregistré, mais sur un défi partagé par lien, sans invitation ciblée. « Mes défis » ne lisait que les
défis que l'on a créés, la boîte de réception (#35) que les invitations ciblées : un défi relevé par
lien n'apparaissait nulle part pour celui qui l'avait joué (6 participations de comptes sur 15). Ni
rafraîchissement, ni tri, ni limite en cause ce jour-là ; la limite de 50 défis envoyés, choisis par
date de création, pouvait en revanche cacher un résultat arrivé sur un ancien défi réutilisé.

| Section | Contenu | Action |
|---|---|---|
| À jouer | défis reçus non terminés (lien commencé ou invitation) | « Relever le défi » / « Reprendre », seul bouton qui lance une partie |
| Résultats | duels terminés, envoyés et reçus, le plus récent d'abord (date du résultat), 10 puis « Afficher plus » | appui sur la carte : la fiche du duel, sans partie |
| En attente | mes défis sans résultat : invitation sans réponse ou partie en cours chez l'autre | « Partager » ; « Archiver » et « Tout archiver » pour les invitations sans réponse |
| Archivés | invitations sans aucune participation archivées à la main, ou après 30 jours | « Remettre dans la liste », « Partager » (le lien reste valable) |

- Carte : le pseudo de l'adversaire, « Envoyé ↗ » ou « Reçu ↙ », la quête, la date (heure jusqu'à six
  jours), puis « Gagné », « Perdu » ou « Égalité » et les deux temps. Sans deux temps terminés, l'état
  honnête de #896 et mon seul temps, jamais un score inventé. L'état se lit au libellé et à l'icône.
- Un défi relevé est rendu une fois chez chacun : la participation et l'invitation du même défi ne font
  qu'une carte. Les duels contre un compagnon virtuel restent dans leur historique à part, sous la liste.
- Archivage : seulement une invitation sans aucune participation, commencée ou terminée. Une
  participation tardive la fait revenir d'elle-même ; un duel commencé ou terminé n'est jamais archivé.
  Rien n'est supprimé ni révoqué : le lien et les dates du serveur ne changent pas. Il n'existe pas
  d'annulation d'un défi côté serveur ; « Annuler le défi » n'est donc pas proposé.
- Le choix manuel est gardé sur l'appareil, par compte (`lumenChallengeArchiveV1:<compte>`, 200 défis au
  plus), sans appel au serveur : un rangement d'affichage, pas une donnée de partie. L'archivage
  automatique se recalcule partout depuis la date du défi.
- Lecture : la liste des défis envoyés, la boîte de réception et `lumen_list_played_challenges_v1`
  (mes 50 dernières participations, la référence de l'émetteur seulement une fois ma tentative finie),
  à l'ouverture de « Mes défis » seulement. Un serveur sans cette fonction garde l'affichage précédent.

**État : migration `20261230110000_challenge_history_1570.sql` écrite et testée, non appliquée** (accord
du propriétaire requis). Additive : une fonction de lecture, un index, et l'ordre de sélection des 50
défis envoyés (dernière activité au lieu de la création), colonnes et visibilité inchangées.
Arrêt : `revoke execute on function public.lumen_list_played_challenges_v1(text,text) from anon,authenticated;`

## Mise en service

**État : migration `20261229130000_player_duels_1547.sql` appliquée en production le 29/12/2026, avec
l'accord du propriétaire, et vérifiée en lecture** : 14 fonctions identiques à celles testées, tables
fermées à la lecture directe, rien d'ouvert aux visiteurs. Les écrans arrivent avec la publication web.

**Correctif appliqué** : `20261229140000_companions_duels_erasure.sql`, le 29/12/2026 vers 10:55, avec l'accord
du propriétaire. Les migrations de #1545 et #1547 avaient créé sept tables sans les déclarer à l'effacement :
la suppression de compte et l'export étaient refusés depuis environ 9 h, sans rien effacer. Le contrôle
`erasure-coverage.sql`, dernier de la chaîne SQL, empêche désormais cet oubli.

Les podiums des pop-ups (récapitulatifs du matin et de clôture) restent en lecture seule : une croix et
une action, comme avant.

Arrêt : `revoke execute on function public.lumen_player_act(uuid,text,text,integer) from authenticated;`
coupe les envois ; même commande sur `public.lumen_virtual_duel(text,uuid,integer,text,integer,jsonb)`
pour les duels virtuels.

Limites : non essayé sur téléphone réel ni entre deux vrais comptes.
