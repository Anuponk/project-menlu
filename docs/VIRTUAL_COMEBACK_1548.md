# Invitations des compagnons virtuels aux joueurs absents (#1548)

**État : livré fermé.** Migration `20261229150000_virtual_comeback_1548.sql` appliquée en production le 29/12/2026
(enregistrée `20261229160245`, accord du propriétaire) ; déploiement de la fonction d'envoi à constater, aucun
message réel envoyé.

## Règles

| Absence | Grille proposée |
|---|---|
| 2 jours | la plus facile parmi celles déjà réussies |
| 5 jours | dans la dernière constellation jouée |
| 10 jours | celle où le joueur a le plus à gagner |
| 20 jours | celle où il est le meilleur, puis silence jusqu'à son retour |

- **Absence** : depuis la dernière partie classée, le dernier défi, le dernier duel ou le dernier retour
  visible, sur tous les appareils. Une tâche de fond ou un message reçu ne compte pas.
- **Compagnon** : son temps de #1545, jamais modifié, entre 1,1 et 2 fois le meilleur score du joueur sur
  cette grille. Sans compagnon à sa portée, le créneau est perdu.
- **Fréquence** : une invitation par compte sur 72 heures, sur un seul appareil, le dernier utilisé. Un
  créneau reste ouvert deux jours ; rien n'est rattrapé.
- **Heures** : de 9 h à 21 h sur l'appareil. Avec le rappel du Défi du jour (18 h) activé, de 9 h à 15 h.
- **Priorité** : rien tant qu'un défi humain attend, ni dans les 3 heures d'un autre message social.
- **Dernier contrôle** : retour, accord, heure et défi humain sont relus juste avant l'envoi.

## Accord

Un réglage à part, « Défis des compagnons virtuels », éteint par défaut. Ni l'autorisation du téléphone, ni
un autre accord ne le donnent. Le couper agit sur la prochaine invitation, même déjà préparée.

## Message

« Défi virtuel de LunaBleue ✦ Peux-tu battre son temps de 1 min 32 s ? Une grille que tu connais
t'attend. » Il ouvre le duel d'entraînement de #1547 avec la bonne grille et le bon temps.

Écart avec l'exemple du ticket : la constellation n'est pas nommée. Le serveur ne connaît pas les noms du
catalogue ; l'écran du duel donne la quête.

## Mesure

`select * from lumen_commands.virtual_comeback_report(30);` donne par échéance : préparées, envoyées,
ouvertes, commencées, terminées, retours visibles sous 48 heures, et le nombre de désactivations. Un retour
n'est pas attribué au message. « Envoyé » veut dire accepté par le fournisseur, pas reçu.

## Mise en service, dans l'ordre

1. Appliquer `20261229150000` : **fait le 29/12/2026 à 17:02**, avec l'accord du propriétaire. Vérifié en
   lecture : interrupteurs fermés, aucun accord, effacement et export intacts.
2. Publier le web, puis déployer `lumen-social-result-push`.
3. Accès privé d'un compte de test : capacités `social_push_preview` et `virtual_comeback_preview`.
4. Recette sur Android et iPhone (app installée, fermée).
5. Diffusion : interrupteurs `social_push` **et** `virtual_comeback`. Le premier ouvre aussi les quatre
   messages de #1035 : c'est une décision à part.

Chaque étape demande l'accord du propriétaire. Arrêt immédiat :
`update lumen_commands.feature_flags set enabled=false where name='virtual_comeback';`

Coût : aucun accord, une lecture d'index toutes les 5 minutes par la tâche déjà en place. Page visible d'un
joueur qui a accepté : un appel par demi-heure au plus.

Limites : simulation seulement (horloge, comptes et abonnements fictifs). Réception réelle non essayée.
Une partie jouée hors classement ne compte que si l'appareil qui a donné l'accord est utilisé.
