# État du service et limite des lectures (#1461, #1463)

`src/persistence/service-load.js` donne à toute la page une seule vue du service de jeu et une limite
commune aux lectures secondaires. Les deux sessions (compte et invité) la partagent.

| État | Entrée | Lectures secondaires | Sauvegardes, victoires, résultats, achats, compte | Sortie |
|---|---|---|---|---|
| **normal** | départ | 4 à la fois | partent aussitôt | |
| **ralenti** | médiane des 5 dernières réponses ≥ 3 s | 1 à la fois | partent aussitôt | médiane < 1,5 s |
| **indisponible** | 3 refus de suite | aucune : réponse locale « occupé » | partent aussitôt, relances existantes | fin du repos, ou un appel essentiel qui réussit |
| **reprise** | fin du repos | 1 à la fois | partent aussitôt | 3 réponses ; un refus relance un repos plus long |

- **Repos** : 5 s, puis le double à chaque rechute, 45 s au plus, avec une part aléatoire pour que les
  téléphones ne reviennent pas ensemble.
- **Pendant une sauvegarde**, une seule lecture secondaire à la fois, quel que soit l'état.
- **Attente** : 10 s au plus et 24 lectures au plus, puis « occupé ». Les écrans affichent leur état
  indisponible habituel et leur bouton Réessayer.
- **Refus du service** : délai dépassé, 429, 5xx, réponse absente. Un refus métier (droit, conflit,
  donnée invalide) est une réponse normale.
- **Hors connexion**, rien n'est jugé ni retenu : les règles hors ligne s'appliquent (#847).
- Deux lectures identiques et simultanées n'en font qu'une. La clé contient le compte : une réponse n'est
  jamais partagée entre deux joueurs.

Un appel absent des deux listes passe sans changement. **Un appel qui enregistre, paie, commence ou retire
n'entre jamais dans `SECONDARY_CALLS`** (vérifié par un test).

## Ce que voit le joueur

Aucun nouveau message. La partie, l'aide autorisée et la sauvegarde sur l'appareil continuent. Une victoire
non confirmée reste « en attente de synchronisation », sans récompense annoncée. Le Défi du jour et les
achats exigent toujours le serveur : ils ne commencent pas sans lui.

## Preuves

| Scénario | Test |
|---|---|
| États, limite, priorité, attente, comptes séparés | `service-load-tests.mjs` |
| Base saturée ou réseau coupé, au démarrage et en cours de quête ; rien de perdu | `offline-network-browser-tests.mjs` (#847, #1410) |
| Victoire en attente, sans récompense annoncée, puis confirmée une fois | `victory-pending-browser-tests.mjs`, `cloud-pending-victory-tests.mjs` |
| Relances des sauvegardes, espacées et aléatoires | `cloud-retry-scheduler.js`, `ranking-client-tests.mjs` |

**Simulation** (3 joueurs, 12 victoires chacun, service partagé acceptant 6 requêtes, 1 minute de panne ;
avant → après, sans → avec limite) :

| Profil · panne | Requêtes | Refus | Essais par sauvegarde | Sauvegarde médiane | P95 | Lectures affichées sur 288 |
|---|---|---|---|---|---|---|
| léger · aucune | 360 → 186 | 252 → 30 | 2,00 → 1,67 | 1,6 → 1,6 s | 1,9 → 1,9 s | 72 → 120 |
| léger · 429 ou 500 | 409 → 202 | 325 → 96 | 3,36 → 3,06 | 1,9 → 1,9 s | 92 → 92 s | 48 → 70 |
| lourd · aucune | 360 → 186 | 252 → 42 | 2,00 → 1,67 | 3,4 → 3,4 s | 3,4 → 3,5 s | 72 → 108 |
| lourd · 429 ou 500 | 409 → 218 | 325 → 105 | 3,36 → 3,08 | 4,5 → 4,2 s | 95 → 109 s | 48 → 77 |

La limite réduit la charge et les refus. **Elle n'accélère pas les sauvegardes** : davantage de lectures
aboutissent, donc le service travaille autant. Le P95 en panne vient de la minute coupée. Ces chiffres
comparent deux politiques sur un modèle ; ils ne mesurent pas la production.
