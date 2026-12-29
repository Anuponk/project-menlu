# Allemand, italien, portugais du Brésil (#1530)

Trois langues sont prêtes à relire. **Aucune n'est publiée** : le site, l'application Android et la
feuille de choix gardent le français, l'anglais et l'espagnol.

## Voir le jeu dans une langue préparée

```
python3 -m http.server 8000
```

puis ouvrir `http://127.0.0.1:8000/?langues=recette` : les six langues sont dans Mon espace →
Préférences → Langue. Le mode dure le temps de l'onglet ; `?langues=non` l'arrête.

Trois protections le gardent hors production :

- les catalogues sont dans `recette/langues/`, un dossier qu'aucun script de publication ne copie ;
- `src/main.js` ne les demande que sur `localhost`, `127.0.0.1` ou `[::1]` ;
- l'import n'est pas une chaîne entre guillemets, sinon `sw.js` chercherait un fichier absent.

`scripts/i18n-prepared-tests.mjs` vérifie ces trois points. Sans le mode, le jeu démarre comme avant,
sans octet ni attente de plus que ce test d'adresse.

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

**À traiter séparément avant toute publication**, car ces textes ne sont pas dans le catalogue du jeu :

- courriels de compte : `supabase/functions/lumen-auth-mail` ;
- notifications : fonctions `lumen-*-push*` et langues acceptées par `p_locale` en base ;
- paiement Stripe : `lumen-stripe-checkout` n'accepte que fr, en, es ;
- fiche Google Play et ses images ([brouillon](PLAY_STORE_LISTING_DRAFT.md)) ;
- pages légales, conditions de vente, suppression de compte : à faire valider, pas seulement traduire ;
- pages publiques (découverte, règles, jeu de logique), liens de partage `/go/`, manifestes, `hreflang` ;
- textes d'attente de `index.html`, lus avant le chargement du jeu.

En attendant, `publishedLocale()` donne l'anglais à ces endroits.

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
node scripts/prepared-languages-browser-tests.mjs       # vrai jeu, 320 et 360 px
LUMEN_JOURNEY_LOCALE=de node scripts/es-journeys-browser-tests.mjs   # textes restés en anglais
```

Un défaut qui casserait l'écran échoue en CI : variable oubliée, pluriel mal formé, texte vide, mot
d'une autre langue. Un nouveau texte du jeu, ou un texte anglais modifié, ne bloque personne : il est
listé (`missing`, `outdated`) et se lit en anglais. `--complete` devra passer avant une publication.

Dans le navigateur, on compare aux trois langues publiées : un débordement ou un bouton coupé qui
n'existe que dans une langue préparée échoue. La partie et la progression ne changent pas.

## À faire relire par une personne dont c'est la langue

Aucune relecture native n'a été faite. Dans l'ordre :

1. achats et remboursements : `store.*`, `premium.*`, `premiumShop.*`, `purchase.*` ;
2. données, diagnostic, mesure d'audience, suppression : `account.*`, `privacy.*`, `support.*` ;
3. tutoriel et indices : `learning.*`, `guided.*`, `hint.*` ; ce sont les textes que chaque débutant lit ;
4. noms des aventures et des décors : `adventure.*`, `daily.*` ;
5. mots courts utilisés dans plusieurs phrases, où l'accord peut manquer : `v2.*`, `sky.*`, `results.*`.

## Publier une langue, plus tard

Faire relire, traiter les textes externes ci-dessus, passer `--complete`, déplacer le catalogue dans
`src/ui/locales/`, l'ajouter à `locales` et l'annoncer au serveur (`p_locale`, Stripe, courriels).
Mesurer alors le poids : chaque catalogue pèse environ 39 Ko compressé, à charger à la demande.
