# Démarrage et mémoire sur mobile modeste (#1528)

`node scripts/mobile-performance.mjs [--runs 5] [--root <copie>] [--only cold,warm,play]`, à la main,
hors CI. Le script sert une copie du jeu en HTTP/2 compressé et la mesure dans un Chrome bridé :
processeur ralenti quatre fois, 1,6 Mb/s, 150 ms par requête, écran 390 × 844.

**Ce que c'est** : une comparaison de deux versions sur la même machine. **Ce que ce n'est pas** : le temps
d'un vrai téléphone. Aucun appareil Android réel n'était accessible ; l'application installée (coque
Android) n'a pas été mesurée non plus.

## Mesure du 29/12/2026 (médiane de 5 essais, [min – max], secondes)

| | Avant | Après |
|---|---|---|
| Première visite · premier affichage | 14,9 [14,8 – 15,8] | **1,3** [1,2 – 1,4] |
| Première visite · prêt à jouer | 14,8 [14,7 – 15,7] | **13,5** [12,7 – 13,8] |
| Première visite · processeur bloqué | 3,5 [3,4 – 3,6] | **1,8** [1,7 – 1,9] |
| Retour (fichiers gardés) · premier affichage | 5,0 [4,8 – 5,1] | **0,2** |
| Retour · prêt à jouer | 4,9 [4,7 – 5,0] | **3,6** [3,3 – 3,8] |
| Fichiers et volume, première visite | 327 fichiers, 1,8 Mo | inchangé |

Vingt quêtes d'affilée (3 essais) : mémoire de 26 à 27 Mo, 4 000 à 4 100 éléments de page : pas de fuite.
Un appui sur la grille prend 3,5 ms en médiane, 45 ms au 95ᵉ centile. Inchangé.

## Ce qui a été corrigé

1. **Écran vide pour un invité.** Le ciel d'ouverture n'apparaissait qu'aux joueurs connectés ; un nouveau
   joueur regardait une page sombre pendant tout le chargement. Il voit désormais le même ciel dès la
   première image. Il est sous les fenêtres, ne bloque aucun toucher, et ne montre pas de phrase tant que
   la langue n'est pas connue.
2. **Mon ciel relisait tout le catalogue à chaque question.** Savoir si une quête est ouverte parcourait près
   de 10 000 quêtes, plusieurs fois, et encore pour chaque ancienne version du catalogue. Les listes figées
   sont maintenant rangées une fois. 3 600 décisions tirées au hasard : identiques, 56 fois plus rapides.
   Le gain est plus grand pour un joueur ancien, qui a jusqu'à cinq versions derrière lui.

## Essayé, puis abandonné

Annoncer les 292 modules dans la page (`modulepreload`) : 0,7 s de moins sur 13,6 s, pour 19 Ko de page et
une liste à tenir à jour. Le frein est le **volume**, pas l'ordre.

## Leviers suivants, non faits

| Levier | Volume compressé en jeu | Risque |
|---|---|---|
| Ne charger que la langue du joueur | 130 Ko environ, et davantage à chaque langue ajoutée (#1530) | moyen : textes lus dès l'ouverture |
| Charger les grilles des chapitres III à X à l'ouverture d'une quête | 245 Ko | élevé : lecture immédiate supposée partout |
| Ne charger l'administration que dans le cockpit | 50 Ko et plus | faible |

## Repères proposés

Même machine, même protocole, contre la version publiée : premier affichage à plus de 2 s en première
visite, « prêt à jouer » dégradé de plus de 15 %, ou mémoire en hausse de plus de 5 Mo sur vingt quêtes :
chercher la cause avant de fusionner. Pas de seuil bloquant en CI : ses machines sont trop inégales. Le
volet serveur reste dans `server-budgets.mjs` (#1472).
