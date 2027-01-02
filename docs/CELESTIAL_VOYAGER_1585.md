# Voyageur céleste (#1585 à #1590)

Grades, distinctions à niveaux, avatars et invitations, lus dans les preuves que Lumen possède déjà.

**État : migration `20270101100000_celestial_voyager_1585.sql` appliquée en production le 01/01/2027, avec
l'accord du propriétaire. Ouvert à tous le 02/01/2027, à sa demande : avatars, grades, distinctions, invitations
et classement de carrière.**

## Les trois modes (#1590)

| Mode | Qui voit et utilise | Comment |
|---|---|---|
| Désactivé (défaut) | personne | rien n'est effacé, tout revient à la réactivation |
| Pilote | un seul compte, retenu par son identifiant et non par son pseudo | « Allumer en pilote », compte de l'administrateur ou pseudo exact |
| Ouvert à tous | tous les comptes connectés, hors invités et comptes QA | seulement depuis le pilote, avec confirmation |

- Cockpit : « Versions & exploitation », panneau « Voyageur céleste ». Motif obligatoire, historique, comptes agrégés.
- Le serveur décide à chaque lecture et écriture (`voyager_active`). Hors pilote, la réponse est
  `{ active: false }`, les écritures sont refusées et le navigateur ne télécharge pas les écrans.
- Un joueur non éligible repose la question toutes les 6 heures, ou 10 minutes après la dernière
  réponse s'il ouvre Mon espace. Un appareil hors ligne cache tout après 24 heures sans nouvelle.
- L'interrupteur ne touche à aucune fonction déjà en pause (Série de lumière, parrainage économique).

## Paliers (#1586)

Chaque grade demande un jalon **et** ses XP. XP retenus = le plus grand entre le solde enregistré et
10 par quête prouvée ; le solde n'est jamais modifié. Atteindre un grade accorde tous les précédents.

| Grade | Jalon | XP |
|---|---|---|
| Éclaireur I, II, III | 0, 1, 2 quêtes | 0, 10, 20 |
| Gardien I, II, III | 3, 5, 7 quêtes | 30, 50, 70 |
| Veilleur I, II, III | 1, 3, 5 constellations | 100, 300, 500 |
| Astronome I, II, III | 1, 2, 3 aventures | 1 000, 2 000, 3 000 |
| Maître des constellations I, II, III | 1, 3, 5 aventures maîtrisées | 3 500, 4 000, 5 000 |
| Maître du ciel I à X | 1 à 10 chapitres maîtrisés | 8 800, puis + 10 000 par chapitre |

Calibrage : une première victoire donne au moins 10 XP (relevé agrégé du 01/01/2027 sur 72 comptes :
15 à 19 en moyenne, 13,3 au minimum). Un jalon prouvé n'est donc jamais bloqué par les XP.
À l'écran, seuls les XP possédés sont écrits : la progression se lit en jalons et chaque famille a une
infobulle courte (décision du 02/01/2027). Les seuils d'XP restent une règle du serveur ; si un jalon est
atteint avant ses XP, l'écran dit « Encore quelques quêtes pour ce niveau ».
Un nouveau chapitre ajoute une ligne au catalogue (`voyager-catalogue.js` et une migration).

## Distinctions (#1587, #1589)

| Famille | Compte | Niveaux |
|---|---|---|
| Première lueur | quêtes réussies | 1 |
| Étoile du podium | rangs 1 à 3 du Défi du jour | 1, 5, 20, 50, 100 |
| Champion céleste | premières places | 1, 3, 10, 25, 50 |
| Duelliste | duels gagnés | 1, 5, 20, 50, 100 |
| Défieur stellaire | duels lancés puis joués | 1, 3, 10, 25, 50 |
| Veilleur des étoiles | meilleure série de Défis du jour | 7, 14, 30, 60, 100 |
| Maître des étoiles | quêtes maîtrisées (contrat #728) | 10, 50, 100, 500, 1 000 |
| Explorateur céleste | constellations terminées | 1, 5, 10, 25, 100 |
| Ambassadeur | nouveaux joueurs qualifiés | 1, 3, 10 |

- **Podiums** : rang officiel figé à la clôture, ex æquo compris, avec au moins trois comptes humains
  hors QA. Un rang n'est jamais recalculé. Les classements hebdomadaires et permanents viendront après.
- **Duels** : même verdict que l'écran (autonomie, puis temps). Une fois par grille et adversaire,
  trois par adversaire et par jour de Paris. Ni égalité, ni abandon, ni grille différente, ni invité,
  ni compte QA. Les compagnons n'ont pas de compte et ne comptent jamais.
- **Série** : jours officiels consécutifs, sans rattrapage. La meilleure série reste acquise.
- **Invitations** : seulement en mode « Ouvert à tous » (#1590, migration `20270102110000_voyager_invites_1590.sql`).
  Éteint ou en pilote : aucun code, aucune arrivée enregistrée, rien au rattachement d'un invité. Ensuite, lien `/go/?s=invite&i=<code opaque>`. Le filleul a moins de 48 heures, un seul
  parrain, et compte quand il a un compte et a réussi la première quête. Le parrain ne sait jamais qui.
  Limite connue : le code se perd si le lien s'ouvre dans le navigateur interne d'une application, ou si
  l'application Android n'utilise pas le même navigateur.

## Avatars (#1588)

70 images fournies par le propriétaire (40 gardiens, 15 cadres, 15 halos), en WebP 128 et 256 px dans
`src/ui/avatars/` ; les sources PNG restent dans le ticket. Une image manquante est remplacée par un
dessin. Les 8 anciens dessins ne s'affichent qu'aux comptes qui les possèdent.

- **Collection** : chaque vignette montre son seul élément (gardien, cadre ou halo), sans fond ni autre couche ; la
  combinaison choisie n'apparaît qu'en haut de l'écran (décision du 02/01/2027). Tout est visible. Un élément verrouillé est grisé, avec sa condition ; on peut l'essayer,
  pas l'enregistrer. Le serveur refuse un élément non débloqué.
- **Sortie sans enregistrer** : si un choix enregistrable a changé, la croix, Échap, un appui à côté ou le retour
  Android demandent d'abord « Enregistrer ton avatar ? » (enregistrer, quitter sans enregistrer, continuer). Un
  élément verrouillé seulement essayé ne demande rien ; si l'enregistrement échoue, l'écran reste ouvert.
- **Premier rattrapage** : le serveur équipe sans annonce ; une ligne dans Mon ciel le dit une fois, avec « Changer »
  (`dressedLook`, `lumenVoyagerLookSeenV1`).
- **Titre par défaut** : la distinction de plus haut niveau est affichée ; à niveau égal, champion, podium, maître des
  étoiles, duelliste, veilleur, explorateur, défieur, ambassadeur, première lueur. Un titre choisi ou retiré par le
  joueur est gardé (`title_chosen`, migration `20270102160000`).
- **Félicitations** (#1614) : une seule carte pour tout ce qui a été gagné, sur un écran calme (Mon ciel, Compétition ou
  Amis, sans rien au-dessus), 1,2 s après la fin des autres célébrations. Jamais pendant une grille. Gardée jusqu'à son
  affichage, même après fermeture. Éclaireur et Première lueur gardent la seule ligne du résultat.
- **Équipement automatique** : un cadre ou un halo gagné s'équipe une fois, à son déblocage, et l'écran de
  résultat l'annonce. Un choix fait ensuite par le joueur est respecté jusqu'au prochain déblocage. Le premier
  rattrapage ne remplit que les emplacements vides, en silence.
- **Avatar de départ** : tout nom sans avatar, compagnons compris, reçoit le gardien de départ. Le nom d'un
  compagnon n'est jamais envoyé au serveur.
- **Répartition** : les niveaux qui débloquent chaque élément sont dans `voyager-catalogue.js` et la migration
  `20270102120000_voyager_avatars_1588.sql`. Ils sont ajustables, sans retirer un élément déjà acquis.

Dans les classements, les duels et la fiche joueur, l'avatar et le grade s'ajoutent au nom ; l'ordre, les
rangs et les temps ne changent pas. Une lecture groupée de 60 noms au plus, gardée 10 minutes.

## Classement de carrière (#1598)

Dans Défis, bouton « Classement de carrière » : onglets « XP cumulés » et « XP du mois », podium, pages de dix,
position personnelle toujours visible. Migration `20270102140000_voyager_career_1598.sql`.

- **Source** : les reçus de victoire du serveur, depuis le 18/10/2026. Le solde d'XP de la sauvegarde n'est pas
  utilisé, car un appareil peut le relever ; le plancher « 10 par quête » des grades non plus. Le total peut donc être
  inférieur aux XP affichés dans Mon espace : l'écran dit depuis quand les XP comptent.
- **Crédits** : par quête, 15 XP (10 avec indice) à la première réussite et 25 pour le bonus, une seule fois.
  Un rejeu, une grille remplacée ou une fusion n'ajoute rien deux fois.
- **Mois** : date de confirmation par le serveur, calendrier de Paris. Une partie jouée hors ligne compte le jour où
  le serveur la reçoit.
- **Fusion** : les XP prouvés de l'invité sont copiés sur le compte avec leur date (`career_merged_xp`), car ses reçus
  sont effacés 30 jours plus tard.
- **Qui** : comptes enregistrés, avec pseudo, participant aux classements. Ni invité, ni compagnon, ni compte QA
  (capacité de test ou marque `lumen_qa`, désormais lue par `voyager_human`). Mêmes XP, même rang.
- **Ouverture** : visible du pilote. En mode « Ouvert à tous », il faut en plus `voyager_control.career`.
- **Coût** : 0,17 s pour 13 000 reçus (volume actuel), 0,64 s pour 60 000 (PostgreSQL local). Avant d'ouvrir à tous,
  passer à des totaux tenus à jour.

## Coût mesuré

Calcul du voyage : 47 ms et 2 Ko de réponse pour un compte de 880 quêtes (PostgreSQL local, catalogue
de 8 880 quêtes). Aucun déclencheur sur les tables de jeu, aucune tâche planifiée, aucune notification.
Compte non éligible : une réponse de moins de 30 octets au plus toutes les 6 heures hors ouverture de Mon espace.

## Parcours de découverte

Aucune étape ajoutée à l'apprentissage. Le premier appel rattrape les acquis en silence ; ensuite un
nouveau niveau s'annonce par une ligne dans l'écran de résultat, sans fenêtre.

## Avant d'ouvrir à tous

- Fait le 02/01/2027 : `confidentialite.html` et ses traductions disent qui voit l'avatar, le grade, les XP de carrière, ce
  que garde un lien d'invitation et que des temps simulés peuvent figurer dans un classement.
- Relire les comptes du panneau après 7 puis 30 jours : voyages ouverts, avatars modifiés, invitations.
- Essai sur un vrai téléphone et sur deux appareils du même compte.

## Retour arrière

Mode « Désactivé » : effet immédiat côté serveur, données gardées.
