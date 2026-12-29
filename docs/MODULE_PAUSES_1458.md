# Pauses d'urgence par module (#1458)

Dans le cockpit, **Versions & exploitation → Pauses d'urgence** suspend un module pour tous les
joueurs, sans publier. Réservé aux comptes ayant la capacité `analytics_cockpit`. Un motif est exigé
et chaque changement est tracé.

**État : migration `20261229090000_module_pauses_1458.sql` appliquée en production le 29/12/2026**, avec
l'accord du propriétaire. Aucun module en pause. Avant l'application, la comparaison avec la production
a montré que le fichier retirait la protection « Premium déjà possédé » de #1030 sur le paiement Web :
corrigé et testé avant d'être appliqué.

| Module | Une pause arrête | Continue toujours |
|---|---|---|
| Classements | lecture des tableaux et des places | enregistrement des résultats classés |
| Défi du jour | nouveaux départs, rattrapage, tableaux, récapitulatifs | fin d'une partie commencée |
| Notifications | envois (serveur), propositions d'activation | réglages, refus et désactivation |
| Achats | nouveau paiement Web (serveur et jeu) et Google Play (jeu) | droits, confirmation d'un paiement ouvert, restauration |
| Social | recherche, invitations, nouveaux duels, cercles | répondre, retirer un ami, quitter ou supprimer un cercle |
| Animations | effets du jeu | jeu et résultats affichés aussitôt |

Le jeu principal, la sauvegarde et les victoires ne dépendent d'aucune pause.

## Règles

- **Distinctes des réglages de lancement.** `feature_flags` (`daily_challenge`, `stripe_live`,
  `daily_push`…) garde ses valeurs : la reprise rend l'état exact d'avant.
- **Délai.** Le jeu lit la liste après son ouverture, puis à chaque retour au premier plan, au plus
  toutes les 15 minutes. Une page laissée ouverte au premier plan ne la relit pas. Les envois et les
  paiements Web s'arrêtent aussitôt, même pour un ancien client.
- **Configuration illisible.** Une pause connue tient 24 h au plus, puis le module redevient actif.
  Sans pause connue, rien n'est suspendu.
- **Anciens clients.** Une version du jeu antérieure à ce lot ignore les pauses faites par le jeu.
- **Avant la migration.** Le jeu ne redemande la liste qu'après six heures.
- **Coût.** Une lecture anonyme de quelques octets, au plus quatre par heure et par joueur actif.

## Code

- `src/persistence/module-pauses.js` : liste des appels retenus par module. Un appel ajouté au jeu et
  qui ouvre un module doit y être inscrit. Un appel qui termine, confirme ou retire n'y va jamais.
- `src/admin/operations.js` : panneau et formulaire du cockpit.
- Serveur : `lumen_paused_modules()` (publique, noms seulement) et `lumen_admin_module_pause()`.

## Retour arrière

Reprendre tous les modules depuis le cockpit. La migration peut rester en place sans effet.
