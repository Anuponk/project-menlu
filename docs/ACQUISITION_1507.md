# Acquisition : liens, Google Play et origine des joueurs (#1507)

Migration : `supabase/migrations/20261227090000_acquisition_1507.sql`. Complète #1504 (parcours
invités), #1064 (Google Play), #933 (langues), #1056 (publications) et le cockpit #708.

## 1. Où mène un lien

| Appareil | Destination |
| --- | --- |
| Android, application installée | Lumen, sur le contenu demandé (défi, invitation, Défi du jour) |
| Android, sans l'application | page Google Play |
| iPhone, iPad, ordinateur | version web, sur le contenu demandé |
| Appareil indécis (« site pour ordinateur » sur un téléphone) | les deux choix nommés, Google Play en premier |

Lien unique : `https://lumen.nopuna.fr/go/` (`/go/en/`, `/go/es/` pour l'aperçu dans une autre langue).

| Paramètre | Sens |
| --- | --- |
| `s` (ou `utm_source`) | source : `fb`, `ig`, `in`, `tt`, `yt`, `wa`, `invite`, `share`, ou un code libre (« autre lien balisé ») |
| `c` (ou `utm_campaign`) | campagne : lettres minuscules, chiffres, `. _ -`, 60 caractères au plus |
| `p` (ou `utm_content`) | publication |
| `challenge`, `circle`, `to=daily`, `to=friends` | contenu à ouvrir |

- **Une seule redirection automatique par lien et par visite.** Un retour en arrière montre la page
  et ses boutons : badge Google Play, « Lumen est déjà installé ? Ouvrir l'application ».
- Navigateurs internes (Facebook, Instagram, LinkedIn, TikTok…) : adresse Google Play `https`,
  jamais d'adresse `intent:` automatique (page d'erreur). Dans Chrome, l'application s'ouvre si
  elle est installée, sinon sa page Google Play.
- **Partie déjà commencée dans un navigateur Android** : aucune redirection ; un lien
  « Reprendre ma partie dans ce navigateur » reste. L'adresse `/`, les liens de connexion, `/?challenge=…`
  et l'application ne passent jamais par ce routage.
- La page n'a ni canonique ni `og:url` : un réseau social ouvrirait cette adresse-là et perdrait la
  campagne ou le défi.

### Exemples

| Usage | Lien |
| --- | --- |
| Facebook, deux publications d'une campagne | `https://lumen.nopuna.fr/go/?s=fb&c=janvier&p=post-1` et `…&p=post-2` |
| LinkedIn | `https://lumen.nopuna.fr/go/?s=in&c=janvier&p=post-1` |
| Instagram (bio ou story) | `https://lumen.nopuna.fr/go/?s=ig&c=janvier&p=bio` |
| Entre amis (posé par le jeu) | `https://lumen.nopuna.fr/go/?s=invite`, `…?s=share`, `…?challenge=<défi>` |
| Google Play direct | `https://play.google.com/store/apps/details?id=com.nopuna.lumen&referrer=utm_source%3Dfacebook%26utm_medium%3Dsocial%26utm_campaign%3Djanvier%26utm_content%3Dpost-1` |

Publication à deux liens, toujours dans cet ordre :

```
📲 Android : https://play.google.com/store/apps/details?id=com.nopuna.lumen&referrer=…
💻 iPhone et ordinateur, jouer sur le web : https://lumen.nopuna.fr/go/?s=fb&c=janvier&p=post-1
```

Le lien unique suffit dans la plupart des cas. Les publications Metricool gardent `/d/<date>/`, qui
suit les mêmes règles ; elles portent désormais `utm_content=defi_<date>` et nomment Google Play en
premier. **Les publications déjà programmées dans Metricool ne changent pas** : seuls les
fichiers d'export du dépôt sont régénérés.

## 2. Badge Google Play sur Android

`src/landing/play-callout.js` et `.css`, sur les pages découverte, jeu de logique, règles,
apprentissage, constellations, Défi du jour et `/go/`.

- Titre centré au-dessus : « Téléchargez LUMEN gratuitement », « Download LUMEN for free »,
  « Descarga LUMEN gratis ». Badge officiel non retouché, toujours vers Google Play.
- Deux flèches dorées vers le badge : 6 px vers le centre et lueur douce, 2 s, 3 cycles, puis fixes.
  Fixes d'emblée avec la réduction des animations. Décoratives : `aria-hidden`, sans clic.
- Aucun bouton de jeu web à côté. Le lien vers la première grille (`/jeu-de-logique/`) reste : la
  grille se joue sur la page, sans ouvrir la version web.
- #1399 (badge en haut de cette page) est couvert : le badge y est déjà avant la grille.

## 3. Origine d'un joueur

Notée **une fois**, à la première arrivée mesurable de l'appareil, jamais remplacée par un autre
canal ensuite. Trois faits séparés : source, appareil, destination.

| Preuve, par priorité | Fiabilité |
| --- | --- |
| Lien balisé, ou référence d'installation Google Play | élevée |
| Lien de défi ou d'invitation | élevée |
| Domaine référent reconnu (Google, Facebook…) ou autre site (domaine seul) | moyenne |
| Rien | origine « inconnue » |

- Un appareil ou un navigateur interne ne prouve aucun canal.
- Un appareil déjà utilisé avant la mesure est marqué comme tel : rien n'est reconstitué.
- Google Play peut nommer après coup une origine restée inconnue, jamais une origine prouvée.
- Champs : source, support, campagne, publication, domaine, preuve, date, appareil, entrée,
  destination, support de la première ouverture. Jamais d'adresse, d'identifiant de clic, d'IP ni de
  navigateur. Listes fermées, vérifiées aussi par la base.
- Un appel réseau au plus, quand une session invitée ou un compte de moins de 48 h existe. Un échec
  attend la fois suivante et ne bloque rien. Navigateurs automatisés et QA : rien.
- **Invité → compte** : l'origine suit vers le compte créé. Un invité rattaché à un compte existant
  n'est pas un nouveau joueur, il est compté à part. Le déclencheur ne peut pas bloquer une fusion.
- Opposition « Mesure d'audience », effacement et export : comme #1251. Conservation : 13 mois au plus.

## 4. Clic, installation, ouverture

| Fait | Source | Ce que ce n'est pas |
| --- | --- | --- |
| Clic sur un lien | journaux o2switch, agrégés par `scripts/lumen_mini_counts.py` (`click_link`, `click_daily`) | une installation |
| Installation | Google Play Console › Acquisition, par `utm_source` | — |
| Première ouverture attribuée | cockpit | un clic |

## 5. Cockpit › Business › Sources des joueurs

Filtres : période d'arrivée, source, campagne, publication, appareil. Pour chaque ligne : joueurs
uniques, Q1/Q6/Q7 terminées, invités devenus comptes, retours J+1 et J+7, avec effectif, dénominateur
et taux à partir de 10. J+1 et J+7 ne portent que sur les joueurs dont la journée est terminée.
L'origine inconnue est isolée en dernier ; non mesurés, comptes existants et comptes internes sont à part.
Contrôle : [`acquisition-1507-controle.sql`](marketing/acquisition-1507-controle.sql).

## 6. Limites

- **La référence d'installation exige une nouvelle version Android (AAB).** Avant elle, une
  installation depuis Chrome garde l'origine et le défi (Chrome et l'application partagent leur
  stockage) ; depuis Facebook, Instagram ou LinkedIn, l'origine reste « inconnue » et le défi se
  rouvre en touchant le lien une seconde fois.
- Google Play ne donne la référence qu'à la première installation, et pas toujours : lecture bornée
  à 2 s, trois lancements au plus. Une mise à jour n'a pas d'origine.
- Une recherche dans Google Play apparaît comme « Google Play (sans campagne) » si Google la signale.
- Sites et applications qui masquent leur domaine (messageries surtout) : « inconnue ». WhatsApp,
  Instagram et les autres ne sont fiables qu'avec un lien balisé.
- Un joueur qui change d'appareil avant de créer son compte compte deux fois.
- Les invités inactifs sont effacés après 90 jours (#1294) : au-delà, une période surreprésente les comptes.
- Certaines applications bloquent la redirection automatique : le badge reste.

## 7. Recette

Android, sur un appareil réel (Pixel 6), application désinstallée puis installée :

1. Facebook : ouvrir `…/go/?s=fb&c=recette&p=post-1` depuis un message. Google Play s'ouvre ; au retour,
   la page montre le badge et ses boutons, sans nouvelle redirection.
2. Même lien dans Chrome, application installée : Lumen s'ouvre.
3. `/decouvrir.html` dans Facebook et Chrome : titre lisible, flèches de part et d'autre du badge, trois
   mouvements puis immobiles, aucun bouton de jeu web. Toucher « Découvrir… la première grille » et poser un Gardien.
4. Accessibilité › Supprimer les animations : flèches immobiles.
5. Créer un défi, l'envoyer, l'ouvrir sur un téléphone sans l'application : installer, ouvrir ; le défi
   s'affiche (depuis Facebook : seulement avec le nouvel AAB).
6. Une partie déjà commencée dans Chrome : `/go/` ne redirige pas et propose de la reprendre.

iPhone et ordinateur :

7. Même lien : la version web s'ouvre avec son accueil. Un lien de défi ouvre le défi.
8. Partager Lumen, une réussite, un défi : le lien commence par `lumen.nopuna.fr/go/`.

Cockpit :

9. Avec deux liens `p=post-1` et `p=post-2`, un appareil vierge chacun : deux publications d'une même
   campagne. Un compte interne n'apparaît qu'avec « Inclure les comptes internes ».
10. Revenir par un autre lien, puis créer le compte : la première source reste, un seul joueur, converti.
11. Décocher « Mesure d'audience » sur un appareil vierge : aucune ligne.

## 8. Mise en service

1. Script de publication (#1508) déployé : il connaît le dossier `go/`.
2. Migration appliquée, puis fusion et déploiement web. Dans l'ordre inverse, le client garde l'arrivée
   sur l'appareil et réessaie.
3. Nouvel AAB pour la référence d'installation. Fiche « Sécurité des données » : aucune nouvelle
   catégorie (interactions, déjà déclarées) ; à relire par le propriétaire.

**À valider par le propriétaire** : rattacher une campagne à l'identifiant d'un joueur va plus loin
qu'un comptage global de visites. La page de confidentialité le dit et l'opposition l'arrête.

Retour arrière : retirer le déclencheur `acquisition_follow_merge` et les deux fonctions publiques ; le
client ignore le refus. Les liens déjà partagés demandent de garder le dossier `go/`.

## 7. Pages jouables par langue (#1526)

Sur ordinateur, un lien texte « Aussi sur Android, dans Google Play » suit le bouton web (décision du
29/12/2026, reprise de la PR #1399). Il reste caché sur Android, qui a déjà le badge, et sur iPhone et
iPad, où l'app n'existe pas.

| Page | Intention visée | Indexation |
| --- | --- | --- |
| `/jeu-de-logique/` | « jeu de logique gratuit », proche de Queens et du sudoku | oui |
| `/logic-puzzle.html` | « star placement logic puzzle », sans deviner | **non**, texte à relire |
| `/juego-de-logica.html` | « juego de lógica gratis » | **non**, texte à relire |

La grille est la vraie quête 1, jouée par le moteur du jeu, avec ses indices dans la langue de la page.
Elle n'écrit rien, n'ouvre aucune session et ne touche ni score, ni achat, ni sauvegarde. Le bouton suit
l'appareil : Google Play sur Android, version web ailleurs, dans la même langue.

**Mesure** : comme la page française, l'arrivée est notée `logic_page` ; le cockpit suit ensuite les
débuts de partie. Un essai de la grille sur la page n'est pas compté.

**Ouvrir une langue aux moteurs de recherche**, après relecture : l'ajouter à `REVIEWED` dans
`scripts/logic-pages.mjs`, lancer `node scripts/logic-pages.mjs`. Le script retire le `noindex`, ajoute la
ligne du sitemap et les liens de langue réciproques. Textes : même fichier. Aucun gain de trafic n'est promis.

### #1526 — Mesure des pages de logique
Deux booléens optionnels dans la première arrivée existante : première modification
effective de la grille de démonstration et premier clic vers le jeu web/Google Play.
Une arrivée mesurée sans interaction vaut false ; une ancienne arrivée ou une absence
de mesure vaut null. Aucun envoi depuis la démo, aucune nouvelle identité serveur,
aucune sauvegarde, achat, score ni événement de partie. Opposition/GPC et refus du
stockage respectés ; pas de rattachement à une arrivée antérieure d'un autre type.
Les deux booléens suivent la fusion et l'effacement #1507. Le cockpit compte, dans
la même période et les mêmes filtres, les arrivées attribuées, celles mesurées, les
débuts de démo, les clics et séparément les débuts de Q1 confirmés par ranking_runs.
Limite : uniquement les nouvelles arrivées dont la première attribution a été envoyée
au jeu ; aucun chiffre sur les visiteurs qui quittent la démo, ni les clics Play Store
dont l'attribution n'est pas récupérée dans le même stockage. Ne pas interpréter comme
une audience exhaustive ou un taux d'installation. Pour ces autres visites, une mesure
anonyme agrégée nécessiterait une décision distincte sur la collecte et son anti-abus.
EN/ES restent noindex jusqu'à validation éditoriale ; pas de promesse de trafic.
