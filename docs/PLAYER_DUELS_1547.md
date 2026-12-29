# Défier depuis un bilan, un classement ou un compagnon virtuel (#1547)

## Parcours

| Départ | Action | Résultat |
|---|---|---|
| Bilan d'une quête réussie | « Défier un ami », au-dessus de « Mon ciel » et « Rejouer » | le temps retenu s'affiche, puis le partage habituel (lien, QR, ami) |
| Pseudo ou avatar d'un joueur | fiche avec « Ajouter aux amis » et « Défier » | rien ne part au premier appui ; un défi se confirme avec la grille et le temps |
| Compagnon virtuel | fiche « Compagnon virtuel », « Défier » seulement | duel d'entraînement, revanche, historique à part dans « Mes défis » |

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

## Mise en service

**État : migration `20261229130000_player_duels_1547.sql` appliquée en production le 29/12/2026, avec
l'accord du propriétaire, et vérifiée en lecture** : 14 fonctions identiques à celles testées, tables
fermées à la lecture directe, rien d'ouvert aux visiteurs. Les écrans arrivent avec la publication web.

**Correctif requis** : `20261229140000_companions_duels_erasure.sql`, **pas encore appliquée**. Les migrations
de #1545 et #1547 ont créé sept tables sans les déclarer à l'effacement. Depuis, la suppression de compte
et l'export sont refusés en production (`LUMEN_ERASURE_SCHEMA_REVIEW_REQUIRED`), sans rien effacer. Le
contrôle `erasure-coverage.sql`, dernier de la chaîne SQL, empêche désormais cet oubli.

Les podiums des pop-ups (récapitulatifs du matin et de clôture) restent en lecture seule : une croix et
une action, comme avant.

Arrêt : `revoke execute on function public.lumen_player_act(uuid,text,text,integer) from authenticated;`
coupe les envois ; même commande sur `public.lumen_virtual_duel(text,uuid,integer,text,integer,jsonb)`
pour les duels virtuels.

Limites : non essayé sur téléphone réel ni entre deux vrais comptes.
