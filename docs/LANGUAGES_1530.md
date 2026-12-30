# Allemand, italien, portugais du Brésil (#1530, #1571)

Les trois langues sont **publiées dans le jeu** (#1571, décision du propriétaire du 30/12/2026, sans
relecture native) : site Web et jeu dans l'application Android, Mon espace → Préférences → Langue,
ou automatiquement d'après la langue de l'appareil. Le français, l'anglais et l'espagnol ne changent
pas. Publié veut dire présent dans le code à publier : la mise en ligne suit la publication régulière.

## Chargement

Les catalogues sont `src/ui/locales/de.js`, `it.js` et `pt.js`, environ 39 Ko compressés chacun.
`loadLocale()` (`src/ui/i18n.js`) ne télécharge que celui de la langue lue :

- en français, anglais ou espagnol, aucun catalogue de plus, au premier chargement comme dans la
  copie hors ligne : l'import n'est pas une chaîne entre guillemets, `sw.js` ne le suit donc pas. Le
  code de chargement et les trois noms (`src/ui/locales/on-demand.js`) ajoutent moins de 1 Ko
  compressé (`offline-catalogue-budget.mjs` : 326 → 327 fichiers, +0,8 Ko brotli) ;
- en allemand, italien ou portugais, `src/main.js` attend ce seul catalogue avant d'ouvrir le jeu ;
  `sw.js` le garde ensuite pour jouer hors ligne ;
- un choix fait en cours de partie ou sur un autre appareil change l'écran une fois le catalogue là ;
- hors ligne avant le premier usage de la langue, le jeu s'ouvre en anglais, le choix reste.

`scripts/i18n-prepared-tests.mjs` vérifie ces points.

## Ce qui est traduit

Tous les textes du jeu pour les joueurs : tutoriel, quêtes, indices, défis, classements, amis,
cercles, compte, réglages, erreurs, boutique, confidentialité. Un texte absent se lit en anglais.

Restent en anglais dans ces langues :

| Texte | Où |
|---|---|
| Administration, cockpit | `src/ui/locales/en/admin.js`, `admin-activity.js` (pas prévu) |
| Noms et récits des 88 constellations | `src/ui/locales/en/constellations.js` |
| Noms des chapitres III à X et leurs fiches | `content/catalogue/expansion/` |
| Défi de l'Avent, nom du défi dans l'en-tête de résultat | `src/campaign/seasonal-events.js` |

Hors du jeu, rien n'est traduit. `publishedLocale()` donne l'anglais à tout ce qui quitte le jeu, et
aucun code `de`, `it` ou `pt` n'est envoyé au serveur, à Stripe ni à une fonction :

| Texte | Langue reçue | Où |
|---|---|---|
| Courriels de compte (inscription, mot de passe) | anglais | `lumen-auth-mail`, `getLocale` de `src/persistence/cloud.js` |
| Notifications (rappel, défis entre amis) | anglais | `p_locale` des fonctions `lumen-*-push*` (fr, en, es en base) |
| Paiement Stripe | anglais | `lumen-stripe-checkout` n'accepte que fr, en, es |
| Liens de partage `/go/`, cercles, image de partage | anglais | `src/analytics/acquisition.js` |
| Pages légales, conditions de vente, suppression de compte | anglais | liens du jeu |
| Manifeste d'installation | anglais | `manifest-en.webmanifest` |

Le texte du partage est dans la langue du joueur, le lien mène à la page anglaise.

Restent aussi sans ces langues, sans repli anglais :

- pages publiques (découverte, règles, jeu de logique, page `/d/` du défi, calendrier de l'Avent) :
  elles ont leur propre choix fr, en, es et se lisent en français pour un appareil allemand, italien
  ou portugais ;
- textes d'attente de `index.html`, lus avant le chargement du jeu (français) ;
- fiche Google Play et ses images ([brouillon](PLAY_STORE_LISTING_DRAFT.md)) : non traduite ;
- `hreflang` et manifestes par langue.

Le choix de langue d'un compte (`lumen_locale` dans les données du compte) peut valoir `de`, `it` ou
`pt` : seul le jeu le lit ; une version plus ancienne l'ignore et garde la langue de l'appareil. Le
rapport de bêta garde la langue affichée (`locale` du contexte technique) pour le support.

## Portugais : la variante du Brésil

Le code est `pt`, le nom affiché « Português (Brasil) ». Le Brésil réunit la plupart des lusophones et
c'est la variante par défaut de `Intl` pour `pt`. Un joueur du Portugal comprend tout, avec des mots
brésiliens (« você », « tela », « time »). Une variante européenne serait un second catalogue `pt-PT`.

## Glossaire

| Français | Anglais | Allemand (du) | Italien (tu) | Portugais (você) |
|---|---|---|---|---|
| Gardien | Guardian | Wächter | Guardiano | Guardião |
| ligne, colonne, territoire | row, column, territory | Zeile, Spalte, Gebiet | riga, colonna, territorio | linha, coluna, território |
| grille | grid | Gitter, Spielfeld | griglia | tabuleiro |
| indice | hint | Tipp | indizio | dica |
| Vérifier | Check | Prüfen | Verifica | Verificar |
| Contrôle guidé | Guided checks | geführte Kontrolle | Verifiche guidate | Verificações guiadas |
| Mon ciel | My Sky | Mein Himmel | Il mio cielo | Meu céu |
| quête | quest | Quest | missione | missão |
| aventure | adventure | Abenteuer | avventura | aventura |
| constellation | constellation | Sternbild | costellazione | constelação |
| Autonomie | Independence | Eigenständigkeit | Autonomia | Autonomia |
| Rapidité | Speed | Tempo | Velocità | Rapidez |
| Sans erreur | Flawless | Fehlerfrei | Senza errori | Sem erros |
| Maîtrise | Mastery | Meisterschaft | Maestria | Maestria |
| badge | badge | Abzeichen | distintivo | emblema |
| Défi du jour | Daily Challenge | Tages-Challenge | Sfida del giorno | Desafio do dia |
| défi entre amis | challenge | Herausforderung | sfida | desafio |
| classement | leaderboard | Rangliste | classifica | ranking |

Le mot à taper pour supprimer ses données reste `SUPPRIMER` dans toutes les langues.

## Contrôles

```
npm run i18n:prepared                                   # rapport ; échoue sur un défaut
node scripts/i18n-prepared.mjs --sheet de > de.tsv      # feuille de relecture
node scripts/i18n-prepared.mjs --complete de            # échoue si « de » n'est pas à jour
node scripts/i18n-prepared.mjs --review CLÉ…            # après avoir retraduit un texte modifié
node scripts/prepared-languages-browser-tests.mjs       # vrai jeu, choix, chargement, 320 et 360 px
LUMEN_JOURNEY_LOCALE=de node scripts/es-journeys-browser-tests.mjs   # textes restés en anglais
```

Un défaut qui casserait l'écran échoue en CI : variable oubliée, pluriel mal formé, texte vide, mot
d'une autre langue. Un nouveau texte du jeu, ou un texte anglais modifié, ne bloque personne : il est
listé (`missing`, `outdated`) et se lit en anglais, à retraduire. `--complete de it pt` passait à la
publication (30/12/2026).

Dans le navigateur, on compare au français, à l'anglais et à l'espagnol : un débordement ou un bouton
coupé qui n'existe qu'en allemand, italien ou portugais échoue. La partie et la progression ne
changent pas, et seul le catalogue choisi est téléchargé.

## À faire relire par une personne dont c'est la langue

Aucune relecture native n'a été faite. Dans l'ordre :

1. achats et remboursements : `store.*`, `premium.*`, `premiumShop.*`, `purchase.*` ;
2. données, diagnostic, mesure d'audience, suppression : `account.*`, `privacy.*`, `support.*` ;
3. tutoriel et indices : `learning.*`, `guided.*`, `hint.*` ; ce sont les textes que chaque débutant lit ;
4. noms des aventures et des décors : `adventure.*`, `daily.*` ;
5. mots courts utilisés dans plusieurs phrases, où l'accord peut manquer : `v2.*`, `sky.*`, `results.*`.

## Après la publication

Une relecture native reste à faire (liste ci-dessus). Un texte retraduit s'enregistre avec
`--review`. Pour traduire un jour les courriels, les notifications ou le paiement, il faudra
l'annoncer au serveur (`p_locale` en base, `lumen-auth-mail`, `lumen-stripe-checkout`) et faire
valider les textes légaux, pas seulement les traduire.
