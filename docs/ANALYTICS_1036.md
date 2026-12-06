# Notifications et rétention dans le cockpit (#1036)

Bloc « Notifications et rétention » de Analytics › Acquisition & engagement. Il
répond à une question : les comptes qui ont activé le rappel du Défi du jour
reviennent-ils jouer, et que deviennent les rappels envoyés ?

## 1. Ce qui est ajouté

- Une lecture agrégée, `public.lumen_admin_push_retention(p_include_internal)`,
  réservée aux comptes ayant la capacité `analytics_cockpit`
  (migration `20261204180000_push_retention_1036.sql`).
- Un bloc d'affichage (`src/ui/analytics-push.js`), chargé une fois à l'ouverture
  de la section, puis au changement du périmètre ou sur « Actualiser ».

Rien d'autre : **aucune nouvelle table, aucune écriture, aucune nouvelle mesure
côté joueur**. La lecture compte ce que le rappel (#1032, #1034) et le jeu
conservent déjà. Retour arrière : `drop function public.lumen_admin_push_retention(boolean)`.

L'Explorateur du cockpit desktop (#1252) lit les mêmes envois : issue par appareil et jour, et participation des comptes-jours ayant reçu un rappel envoyé. Voir [Cockpit Central](COCKPIT_CENTRAL_1213.md#croisements-séries-écrans-rappels-et-favoris-1252).

## 2. Sources

| Source | Ce qu'elle dit | Ce qu'elle ne dit pas |
|---|---|---|
| `push_preferences` | consentement en vigueur et sa date | la date d'une désactivation passée |
| `push_devices` | appareils enregistrés aujourd'hui | les appareils retirés (aucune trace) |
| `push_daily_dispatches` | une ligne par appareil et par jour de Défi, avec son issue | rien au-delà de 7 jours (purge) ; ni réception ni ouverture |
| reçus de victoire, `daily_runs` | les jours où un compte a joué | les ouvertures sans partie |

## 3. Indicateurs et dénominateurs

| Indicateur | Définition | Dénominateur |
|---|---|---|
| Comptes avec rappel activé | consentement en vigueur aujourd'hui | — |
| Comptes ayant désactivé le rappel | rappel désactivé aujourd'hui après un réglage | — |
| Appareils enregistrés | appareils présents aujourd'hui, et nombre de comptes concernés | — |
| Appareils retirés | **Non mesuré** : un appareil retiré est supprimé | — |
| Rappels envoyés | remis au service de notification | par appareil et par jour, sur les jours conservés |
| Non envoyés | réservation échue avant l'envoi | idem |
| Échecs | abonnement expiré ou refusé par le service | idem |
| Issue inconnue | envoi interrompu sans réponse | idem |
| Participation le jour du rappel | comptes ayant commencé le Défi ce jour-là (hors rattrapage) | comptes-jours avec au moins un rappel envoyé, jours terminés uniquement |
| Retour à J+1, J+7, J+30 | au moins une quête terminée ou un Défi commencé ce jour précis, heure de Paris | comptes de la cohorte dont le jour J+n est terminé |

« Envoyé » ne signifie ni « reçu » ni « ouvert » : aucun événement d'ouverture
n'existe et aucun n'est inventé. Le rappel n'est préparé que pour un compte qui
n'a pas encore commencé le Défi du jour.

## 4. Cohorte et groupe de référence

- **Cohorte** : comptes dont le rappel est activé aujourd'hui, datés du jour de
  leur activation (180 jours au plus), regroupés par semaine d'activation.
- **Groupe de référence** : comptes sans rappel ayant joué le jour d'une
  activation de la cohorte ; un compte y figure une fois par jour concerné
  (comptes-jours).
- Comptes internes (`lumen.internal_capabilities`) exclus par défaut, inclus sur
  demande.

## 5. Règles d'affichage

- Dénominateur nul : « Non mesuré », jamais 0 %.
- Moins de 10 comptes au dénominateur : effectifs affichés (« 1 / 4 ») sans
  pourcentage.
- Aucun rappel sur les jours conservés : le bloc le dit ; ce n'est pas un taux nul.
- Aucun identifiant de compte, d'appareil ou d'abonnement ne quitte le serveur.

## 6. Limites

- Comparaison descriptive, sans lien de cause : les comptes qui activent le
  rappel sont sans doute déjà plus engagés.
- Biais de survie : un compte qui a désactivé le rappel n'est plus datable et
  sort de la cohorte. La rétention affichée est celle des comptes restés abonnés.
- Une réactivation remplace la date d'activation précédente.
- Les envois ne sont conservés que 7 jours : pas d'historique plus long sans
  nouvelle conservation, qui demanderait une décision du propriétaire.
- Effectifs très faibles au 04/12/2026 (2 préférences enregistrées, aucun
  appareil) : la plupart des cellules affichent « Non mesuré ».

## 7. Coût Supabase

Une lecture par ouverture de la section par un administrateur ; aucune écriture,
aucun stockage supplémentaire, aucune lecture périodique.

## 8. Tests

- `scripts/analytics-push-tests.mjs` (Node) : dénominateurs, « Non mesuré »,
  petits effectifs, états chargement et indisponible, FR/EN/ES, lecture à la
  demande, migration sans écriture.
- `scripts/analytics-admin-browser-tests.mjs` : bloc à 320, 390 et 1440 px, une
  lecture à l'ouverture, périmètre interne sur demande, réponse réutilisée.
- `scripts/fixtures/push-retention-1036.sql` : accès (anonyme, joueur,
  administrateur), comptes internes, jours terminés uniquement, J+30 non atteint,
  groupe de référence, absence d'identifiant. À lancer sur un PostgreSQL jetable ;
  ce n'est pas encore une étape de la CI (workflows gelés, #1039).

Captures : `docs/validation/analytics-notifications-390.png`,
`docs/validation/analytics-notifications-1440.png`,
`docs/validation/analytics-notifications-retention-1440.png`.
