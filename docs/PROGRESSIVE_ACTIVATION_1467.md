# Activer une fonction à risque par étapes (#1467)

**État : la migration `20261229110000_progressive_activation_1467.sql` n'est pas appliquée en
production, et aucune fonction du jeu ne l'utilise encore.** Les réglages existants
(`feature_flags`, pauses d'urgence de #1458) ne changent pas.

| Étape | Qui voit la fonction | Pour passer à la suivante |
|---|---|---|
| `off` | personne | un motif |
| `team` | l'équipe (`<nom>_preview` ou accès au cockpit) | la recette de l'équipe |
| `pilot` | l'équipe et 1 à 50 % des comptes, toujours les mêmes | trois jours au moins et un avis `ok` |
| `all` | tout le monde | |

Une étape à la fois en avant. Retour à `off` à tout moment, aussitôt.

## Commandes (exploitant, éditeur SQL)
```sql
select lumen_commands.set_feature_stage('ma_fonction','team','essai équipe');
select lumen_commands.set_feature_stage('ma_fonction','pilot','petit groupe',10);  -- 10 % des comptes
select lumen_commands.feature_report('ma_fonction');
select lumen_commands.set_feature_stage('ma_fonction','off','joueurs bloqués');
```

## Avis du petit groupe
Compare, sur sept jours au plus, la part de joueurs dont la sauvegarde a été bloquée, dans le groupe
et en dehors. Les coupures réseau ne comptent pas.

| Avis | Sens | Suite |
|---|---|---|
| `stop` | au moins 3 joueurs touchés, nettement plus souvent qu'ailleurs | retour à `off` ; élargir est refusé |
| `insufficient` | moins de 20 joueurs d'un côté | recette humaine écrite, dont la référence est exigée |
| `wait` | moins de trois jours | attendre |
| `ok` | rien d'anormal sur ce critère | on peut élargir |

**Trafic actuel** : quelques dizaines de joueurs par semaine. Un groupe de 10 % en contient trois ou
quatre, donc l'avis sera presque toujours `insufficient` : c'est la recette qui décide.

## Brancher une fonction
1. Côté serveur, la fonction qui **ouvre** le parcours demande
   `lumen_commands.feature_active('ma_fonction', auth.uid())`. Côté jeu, elle reste cachée sinon.
2. Ce qui **termine** un parcours (enregistrer, confirmer, retirer, relire) ne pose jamais la question :
   un joueur sorti du groupe garde et retrouve tout.
3. Ne jamais s'en servir pour un score, un prix, un droit ou une récompense : deux joueurs d'un même
   classement doivent jouer selon les mêmes règles.

Preuves : `scripts/fixtures/progressive-activation-1467.sql` (job `ledger-sql`), 1 000 comptes fictifs :
groupe stable, élargissement sans exclusion, régression limitée au groupe, arrêt, données intactes.
