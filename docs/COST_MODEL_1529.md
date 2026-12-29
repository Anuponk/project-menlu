# Coûts à 1 000, 10 000 et 100 000 joueurs actifs (#1529)

**À retenir.** La **base de données** est la première limite, bien avant le trafic ou les comptes : chaque
victoire garde environ 2,3 Ko pour toujours. Hypothèse moyenne : les 500 Mo gratuits sont dépassés en un
an dès **environ 230 joueurs actifs** par mois. À 1 000 actifs, compter 25 $ par mois ; à 100 000, entre
27 et 280 $ selon l'usage, **hors serveur de calcul plus puissant**.

Modèle recalculable, sans accès à la production : `node scripts/cost-model.mjs`, puis par exemple
`--mau 2000,5000` ou `--set winsPerDay=30`. Ce n'est pas une prévision : aucun essai n'a été fait en
production et aucune formule n'a été changée.

## Résultats (hypothèse basse / moyenne / haute)

| Actifs par mois | Base après 12 mois | Données lues par mois | E-mails, jour de pointe | Victoires/s en pointe | Dollars par mois |
|---|---|---|---|---|---|
| **Limite gratuite** | **500 Mo** | **5 Go** | **300** | — | **0** |
| 1 000 | 0,3 / 1,8 / 9 Go | 0,1 / 0,8 / 11 Go | 2 / 12 / 35 | 0 / 0,1 / 0,8 | 0 / 25 / 25 |
| 10 000 | 2 / 17 / 93 Go | 0,6 / 8 / 106 Go | 24 / 117 / 350 | 0,1 / 1,2 / 8 | 25 / 26 / 45 |
| 100 000 | 22 / 170 / 928 Go | 7 / 78 / 1 064 Go | 240 / 1 167 / 3 500 | 1,4 / 12 / 77 | 27 / 71 / 277 |

« Actif » : a gagné au moins une quête dans le mois. Au-delà de 50 000 actifs, la limite de connexions
Auth gratuite tombe aussi. Les fourchettes sont larges parce que l'usage réel l'est : aujourd'hui la
moitié des joueurs gagne 6 quêtes par mois, et un sur dix plus de 460.

## Hypothèses

| Hypothèse | Clé pour `--set` | Basse / moyenne / haute | D'où elle vient |
|---|---|---|---|
| part des actifs avec un compte | `accountShare` | 0,3 / 0,5 / 0,7 | mesuré : 94 comptes, 43 invités |
| journées jouées par actif et par mois | `daysPerPlayer` | 3 / 5 / 10 | mesuré : 268 journées pour 52 actifs |
| démarrages par journée jouée | `startsPerDay` | 1,5 / 2,5 / 4 | supposé |
| victoires par journée jouée | `winsPerDay` | 4 / 12 / 25 | mesuré : 25 en moyenne, tirée par quelques joueurs ; médiane de 6 par mois |
| Ko lus par démarrage | `startKb` | 6 / 25 / 120 | mesuré en local (#1468) : 3 à 257 Ko |
| Ko lus par victoire (reçu, profil, classement) | `winKb` | 4 / 10 / 30 | déduit de #1468 |
| Ko lus par journée (classements, défi, amis) | `screenKb` | 4 / 12 / 30 | supposé |
| Ko gardés en base par victoire | `winRowsKb` | 1,5 / 2,3 / 3 | mesuré : 25 Mo pour 10 319 parties |
| Ko gardés par compte | `accountKb` | 15 / 40 / 120 | déduit : profil, droits, session, appareils |
| part de nouveaux dans les actifs du mois | `newShare` | 0,2 / 0,35 / 0,5 | supposé |
| e-mails par compte créé | `mailsPerSignup` | 0,6 / 1 / 1,5 | supposé : Google n’envoie rien |
| part des comptes avec notifications | `pushShare` | 0,05 / 0,15 / 0,3 | supposé |
| notifications par abonné et par mois | `pushPerMonth` | 8 / 15 / 30 | supposé |
| Mo servis par o2switch par actif et par mois | `siteMb` | 2 / 5 / 12 | mesuré : 1,8 Mo la première visite ; les mises à jour quotidiennes rechargent les fichiers |
| heure de pointe comparée à l’heure moyenne | `peakFactor` | 3 / 5 / 8 | supposé |

Au rythme actuel (environ 6 600 victoires et 15 Mo par mois), la base gratuite tient encore environ deux ans.

Mesures de production du 29/12/2026, en lecture seule et sans identité : 52 joueurs actifs sur 30 jours,
base de 233 Mo (partagée avec SoldeZen), dont **123 Mo d'anciens événements** dont la conservation expire
fin janvier (#1436). Cette place sera réutilisée par la base, sans que sa taille affichée baisse.

## Tarifs, lus le 29/12/2026

| Service | Gratuit | Au-delà |
|---|---|---|
| Supabase | 500 Mo de base, 5 Go lus, 50 000 actifs Auth, 500 000 appels de fonctions | Pro à partir de 25 $ : 8 Go, 250 Go, 100 000 actifs, 2 millions d'appels, puis 0,125 $/Go de base, 0,09 $/Go lu, 0,00325 $ par actif ([tarifs](https://supabase.com/pricing.md), [facturation](https://supabase.com/docs/guides/platform/billing-on-supabase)) |
| Brevo | 300 e-mails par jour | à partir de 9 $ par mois pour 5 000 e-mails ([aide Brevo](https://help.brevo.com/hc/en-us/articles/208589409)) |
| GitHub Actions | gratuit pour ce dépôt, qui est public | en dépôt privé, voir [CI_FREE_FIRST_1039](CI_FREE_FIRST_1039.md) ([règles](https://docs.github.com/en/billing/concepts/product-billing/github-actions)) |
| Notifications (navigateurs, Firebase) | pas de prix par envoi connu | non revérifié ce jour |
| o2switch | offre actuelle | **inconnu** : plafond de trafic et de processus non vérifié ; 5 Go par mois à 1 000 actifs, 490 Go à 100 000 |

**Autres inconnues.** La puissance de calcul nécessaire : l'essai local (#1468) tient 80 parcours par seconde sur
2 processeurs et ne prédit pas Supabase. L'hypothèse haute à 100 000 actifs atteint ce niveau en pointe ; un
serveur plus puissant se paie en plus. La part de SoldeZen, sur la même base, n'est pas projetée.

## Optimisations, par gain, sur les offres actuelles

| Action | Gain estimé | Prudence |
|---|---|---|
| Alléger les reçus de plus de 90 jours : garder l'identifiant et le résultat, pas la demande complète (≈ 2,3 → 0,6 Ko) | premier seuil moyen de 230 à environ 790 actifs | demande une preuve qu'aucun rejeu, reçu ni score ne change ; migration à part |
| Vider le journal des appels réseau (`net._http_response`, 21 Mo) et raccourcir celui des tâches (10 Mo) | 31 Mo, soit environ 13 000 victoires | tables techniques, sans donnée de joueur |
| Ne lire que ce qui a changé au démarrage (déjà en place pour les gros profils) | jusqu'à −80 % sur un gros profil | vérifier que tous les clients récents l'utilisent |
| Grouper les lectures d'écran (classements, défi, amis) | −30 à −50 % de ce poste | aucun |

**Quand s'inquiéter.** Le cockpit relève déjà la taille de la base. Deux repères : 350 Mo, préparer
l'allègement des reçus ; 450 Mo, décider entre l'allègement et l'offre Pro.
