# CI Free-first : où partent les minutes et où faire tourner les tests (#1039)

Étude du 19/12/2026. Aucun workflow, aucune protection de branche, aucun secret et aucune dépense n'ont été modifiés. Aucun essai n'a été fait sur l'hébergement o2switch.

## 1. Conclusion

- **Tant que le dépôt est public, la CI ne coûte rien** : les minutes des machines GitHub sont gratuites. Déporter des tests n'apporterait aucune économie et ajouterait un risque.
- **Ne pas faire tourner de tests sur l'hébergement o2switch de production.** Les tests y partageraient l'utilisateur système, les fichiers et les ressources du site, sans isolation possible (ni conteneur, ni second utilisateur). Les deux postes les plus lourds, tests navigateur et régression SQL, n'y sont de toute façon pas exécutables d'après les conditions publiées.
- **Si le dépôt devenait privé**, la consommation mesurée coûterait environ **145 USD par mois**. Près de la moitié de ces minutes ne vient pas des tests eux-mêmes mais de la façon de travailler : commits remplacés avant la fin de leurs contrôles, mises à jour de branche imposées, arrondi à la minute de milliers de petits jobs. C'est là qu'il faut agir d'abord ; un runner séparé ne se discute qu'ensuite.
- **Il manque la réponse écrite d'o2switch.** La question est prête en annexe ; elle est à envoyer par le propriétaire.

## 2. Mesure de référence sur 30 jours

Fenêtre : du 19/11/2026 au 18/12/2026 inclus (jours UTC). Source : l'API GitHub Actions, chaque exécution et chaque tentative de job. Une minute « facturable » est la durée d'un job arrondie à la minute supérieure, ce qui est la règle de facturation d'un dépôt privé.

| Mesure | Valeur |
|---|---:|
| Exécutions de workflow | 5 503 |
| Exécutions de job | 11 587 |
| Durée réelle cumulée des jobs | 18 116 min |
| Minutes facturables | **26 220 min** (874 par jour) |
| Surcoût dû à l'arrondi | 8 104 min (31 %) |
| Type de machine | `ubuntu-latest` pour 100 % des jobs |
| Workflows définis / ayant tourné | 30 / 23 |
| Workflows avec une base PostgreSQL jetable | 9 |
| PR créées et fusionnées dans la fenêtre | 340 |
| Minutes facturables par PR fusionnée | médiane 53, moyenne 67, 9e décile 125 |
| Commits de `main` publiés | 342 |
| Minutes facturables par publication (toute la CI rapportée aux publications) | 77 |
| Artefacts conservés | 1 674, soit 153 Mo (dont 104 Mo de rapports navigateur, gardés 14 jours) |
| Caches | 0 |

L'activité est très irrégulière : 1 783 minutes par jour la semaine du 16/11, 200 par jour la semaine du 14/12.

### Où partent les minutes

| Workflow · déclencheur | Exécutions | Minutes facturables | Part |
|---|---:|---:|---:|
| Quality gate · PR | 699 | 17 027 | 64,9 % |
| Régression SQL · PR | 711 | 2 456 | 9,4 % |
| Matrice de réconciliation · PR | 711 | 1 428 | 5,4 % |
| Publication o2switch · après contrôles de `main` | 342 | 1 131 | 4,3 % |
| Régression SQL · `main` | 342 | 1 011 | 3,9 % |
| Contrat de persistance cloud · PR | 867 | 890 | 3,4 % |
| Cohérence de la documentation · PR | 727 | 728 | 2,8 % |
| Matrice de réconciliation · `main` | 342 | 475 | 1,8 % |
| Empaquetage Android · PR | 60 | 400 | 1,5 % |
| Cohérence de la documentation · `main` | 342 | 342 | 1,3 % |
| Tout le reste (19 lignes, dont les tâches planifiées) | — | 332 | 1,3 % |

- **Les PR pèsent 88 %** des minutes (23 065), `main` et les publications 11 % (2 960, soit 9 minutes par commit), les tâches planifiées 0,5 % (122).
- **Dans le quality gate**, les trois lots navigateur pèsent 79 % (5 307, 4 175 et 4 000 minutes ; durée médiane 336, 323 et 231 s), les tests Node 12 % (médiane 105 s), et les deux petits jobs d'aiguillage 9 % pour 7 à 9 secondes de travail chacun.
- **Issue des exécutions** : succès 78,8 % des minutes, échec 12,5 %, annulation 8,7 %.
- **Relances manuelles** : 487 exécutions de job, 1 691 minutes (6,4 %).

### Les quatre causes de dépense qui ne sont pas des tests

Ces postes se recouvrent en partie : ils ne s'additionnent pas.

| Cause | Minutes | Part | Ce que c'est |
|---|---:|---:|---|
| Commits remplacés | 10 897 | 47 % des minutes de PR | Contrôles lancés sur un commit qu'un push ultérieur a remplacé. 2 246 de ces minutes ont été annulées en cours de route ; le reste est allé au bout sur un commit qui n'a pas été fusionné tel quel. |
| Règle « branche à jour » | 5 652 | 25 % des minutes de PR | Contrôles relancés après une fusion de `main` dans la branche : 162 fusions de ce type. Chaque fusion d'une PR périme toutes les autres PR ouvertes. Les contrôles du commit précédent (2 968 minutes) avaient déjà validé le même travail. |
| Arrondi à la minute | 8 104 | 31 % du total | 7 092 exécutions de job durent moins de 30 secondes et coûtent chacune une minute : 27 % de la facture à elles seules. |
| Relances | 1 691 | 6 % du total | Jobs relancés à la main après un échec. |

Le nombre de commits poussés par PR explique presque tout : une PR poussée une fois coûte 36 minutes en moyenne, deux fois 65, trois fois 92, cinq fois et plus 169. Un seul passage sur le dernier commit coûterait 32 minutes (médiane).

### Sélection des tests selon le changement

77 PR sur 340 ne touchaient aucun fichier du jeu (scripts, SQL, workflows, administration). Elles ont coûté 4 834 minutes, dont 2 831 en tests navigateur. C'est le plafond de ce qu'une sélection plus fine des tests pourrait économiser : 12 % des minutes de PR. Toute évolution du gate demande une preuve d'équivalence et un accord ; rien n'est proposé ici.

### Doublon PR / `main`

Les contrôles de `main` et la publication pèsent 11 %. La régression SQL y est rejouée (1 011 minutes) alors que la règle « branche à jour » garantit que la PR a été validée sur le même arbre. La réutiliser demanderait de prouver l'identité exacte des entrées ; c'est une piste, pas une recommandation.

## 3. Simulation : dépôt privé

Tarif : 0,006 USD la minute (Linux 2 cœurs), 2 000 minutes incluses sur l'offre Free, 3 000 sur l'offre Pro à 4 USD par mois.

| Rythme de travail | Minutes par mois | Offre Free | Offre Pro |
|---|---:|---:|---:|
| Mesuré sur 30 jours | 26 220 | 145 USD | 143 USD |
| Semaine la plus chargée, tenue un mois (1 783 par jour) | 53 490 | 309 USD | 307 USD |
| Semaine la plus calme, tenue un mois (200 par jour) | 6 000 | 24 USD | 22 USD |
| Mesuré, sans les commits remplacés | 15 323 | 80 USD | 78 USD |
| Moitié du volume mesuré | 13 110 | 67 USD | 65 USD |
| Quart du volume mesuré | 6 555 | 27 USD | 25 USD |

Les 153 Mo d'artefacts tiennent dans le stockage inclus (500 Mo sur Free, 1 Go sur Pro). Un coût nul en dépôt privé demanderait de descendre sous 2 000 ou 3 000 minutes par mois, soit 8 à 11 % du volume mesuré : hors de portée sans runner séparé.

## 4. Ce que coûterait un dépôt privé

Tarifs relus le 19/12/2026 dans la documentation GitHub :

- dépôt public : minutes des runners hébergés gratuites, sans plafond annoncé ;
- dépôt privé : 2 000 minutes incluses par mois sur l'offre Free, 3 000 sur l'offre Pro (4 USD par mois) ; au-delà, 0,006 USD la minute sur Linux 2 cœurs ;
- chaque job est arrondi à la minute supérieure : un job de 7 secondes coûte une minute ;
- stockage des artefacts : 500 Mo inclus sur Free, 1 Go sur Pro, puis 0,25 USD par Go et par mois ; le cache a son propre plafond de 10 Go par dépôt ;
- un runner auto-hébergé ne consomme pas de minutes. GitHub a annoncé une facturation de 0,002 USD la minute pour ces runners, puis l'a reportée ; ce point est à relire avant toute décision.

La simulation figure en section 3. Elle applique ces tarifs au volume mesuré, sans rien changer aux habitudes de travail.

## 5. o2switch : ce que les conditions permettent

Pages publiques d'o2switch lues le 19/12/2026 (pages d'offre datées du 9/12/2026, conditions générales datées du 26/08/2019). Aucun essai n'a été fait sur l'hébergement.

| Sujet | Ce qui est écrit |
|---|---|
| SSH | Autorisé. Usages cités : git, déploiement continu, scripts bash et python, Node.js et npm. |
| Installations | `yum` et `apt` interdits ; pas d'accès root ; compilateurs bloqués par défaut. |
| Conteneurs | Docker et machines virtuelles interdits. |
| Processus | Interdits : les programmes « en mode server-side », les démons, les « applicatifs type serveurs ». |
| Binaires | Interdit : tout programme binaire autre que ceux fournis par o2switch. |
| Processeur | Pas plus de 420 secondes consécutives d'utilisation du processeur. |
| Fichiers | 500 000 fichiers au plus. |
| Objet du contrat | Hébergement de sites web « ou tout service lié ». |
| Sanction | Suspension immédiate possible en cas d'abus. |
| Offres | Grow : 8 fils d'exécution, 16 Go. Cloud : 12 et 48 Go. Pro : 24 et 64 Go. |

Ces pages ne disent pas si un agent d'exécution GitHub Actions est autorisé. Lu strictement, un agent qui reste actif en permanence est un démon, et un navigateur Chromium téléchargé est un binaire non fourni. **La confirmation écrite du support reste à obtenir** : la question prête à envoyer est en annexe.

### Compatibilité, contrôle par contrôle

| Contrôle | Besoins | Sur l'hébergement mutualisé o2switch |
|---|---|---|
| Tests Node (job `node`, ≈ 100 s) | Node 22, npm | Possible sur le papier (Node et npm sont cités). À confirmer : version de Node disponible. |
| Formatage, i18n, catalogues, documentation, contrat cloud, matrice de réconciliation | Node 22, npm | Possible sur le papier. Ces jobs sont courts : leur coût vient de l'arrondi à la minute, pas de leur durée. |
| Tests navigateur (3 jobs, 200 à 300 s chacun, deux Chrome par job) | Chromium sans interface, plusieurs processus, mémoire | **Non compatible en l'état** : binaire non fourni, plusieurs processus longs, durée proche de la limite de 420 s. |
| Régression SQL (`ledger-sql`) et les 8 autres workflows avec base | Un serveur PostgreSQL 17 jetable, droits d'administration, extensions | **Non compatible** : Docker interdit, serveur de base de données interdit. Les bases créées depuis cPanel ne donnent en principe pas les droits d'administration que ces tests exigent (point posé au support). |
| Android (empaquetage, AAB signé) | JDK, Gradle, SDK Android | **Non compatible** : installations interdites. Reste sur GitHub. |
| WebKit (contrôle non bloquant) | Binaire WebKit de Playwright | **Non compatible** : binaire non fourni. |
| Publication o2switch | Accès SSH depuis GitHub | Inchangé : c'est GitHub qui pousse vers o2switch. |

Les contrôles compatibles sur le papier (Node, documentation, contrat, réconciliation) pèsent peu : voir la répartition en section 2. Les postes lourds, navigateur et SQL, ne sont pas déportables sur cette offre.

## 6. Sécurité et disponibilité

- **Un seul utilisateur système.** Sur l'offre mutualisée, les tests tourneraient sous le même utilisateur que le site en production, avec accès à ses fichiers. Sans conteneur ni second utilisateur, il n'y a pas d'isolation.
- **Code des PR.** Un runner auto-hébergé exécute le code de la branche testée. GitHub déconseille les runners auto-hébergés sur un dépôt public : une PR venue d'un fork peut y exécuter du code. Sur un dépôt privé, le risque se limite aux personnes et agents autorisés, mais le code d'une PR non relue tournerait quand même à côté de la production.
- **Ressources partagées.** Les tests consommeraient le processeur et la mémoire du site. Un dépassement peut ralentir le jeu ou déclencher la suspension prévue par les conditions.
- **Secrets.** Un runner sur l'hébergement verrait les fichiers de configuration du site.

Le ticket pose la règle : si l'isolation est insuffisante, écarter l'option. **C'est le cas : un runner sur l'hébergement de production est à écarter**, quelle que soit la réponse du support. La question au support reste utile pour deux usages plus étroits : des tâches ponctuelles sans code de PR, ou une offre séparée du site.

## 7. Options comparées

| Option | Coût mensuel | Qualité des contrôles | Risque | Avis |
|---|---|---|---|---|
| A. Tout sur GitHub hébergé, dépôt public (situation actuelle) | 0 | Inchangée | Aucun nouveau | **À garder.** |
| B. Runner sur l'hébergement o2switch de production | 0 en minutes | Navigateur et SQL impossibles | Isolation absente, suspension possible | **À écarter.** |
| C. Hybride : contrôles légers par cron ou SSH sur o2switch, le reste sur GitHub | Gain faible (les contrôles légers pèsent peu) | Deux chaînes à maintenir, preuve par commit plus difficile | Même défaut d'isolation | À écarter tant que le dépôt est public ; sans intérêt chiffrable ensuite. |
| D. Runner sur une machine séparée (petit serveur dédié ou second hébergement) | Location de la machine, plus l'entretien | Tout peut y tourner (Docker, Chrome, PostgreSQL) | Machine à sécuriser et à maintenir ; panne = contrôles bloqués | À étudier seulement si le dépôt devient privé et après réduction de la demande. |
| E. Dépôt privé, tout sur GitHub hébergé, demande réduite | Voir la simulation | Inchangée | Aucun nouveau | Première étape logique d'un passage en privé. |

## 8. Si le dépôt devient privé : ordre proposé et retour arrière

Rien de ce qui suit n'est engagé. Chaque étape demande un accord.

1. **Réduire la demande, sans toucher aux contrôles.** Les leviers sont chiffrés en section 2 : commits remplacés avant la fin de leurs contrôles, mises à jour de branche imposées par la règle « branche à jour », arrondi à la minute des petits jobs, relances. Ce sont des changements de méthode (tests locaux avant de pousser, une seule PR ouverte à la fois, pousser moins souvent), pas des suppressions de tests.
2. **Mesurer de nouveau** sur un volume comparable, puis refaire la simulation de coût.
3. **Seulement si le reste dépasse le budget accepté :** runner sur une machine séparée, d'abord pour les seuls tests navigateur, avec repli automatique sur GitHub hébergé si la machine ne répond pas.
4. **Retour arrière :** les workflows gardent `ubuntu-latest` comme valeur de repli ; repasser en public ou retirer le runner se fait par une seule modification, sans perte d'historique.

Contrôles conservés dans tous les cas : validation sur le commit exact, refus des résultats périmés, échec fermé, aucune publication d'un état non validé. La file de fusion de GitHub, qui supprimerait les mises à jour de branche répétées, n'est pas disponible pour un dépôt appartenant à un compte personnel : elle demande un dépôt d'organisation.

## 9. Décisions attendues du propriétaire

1. **Envoyer ou non la question au support o2switch** (annexe). Tant qu'elle n'a pas de réponse écrite, le critère « confirmation hébergeur » du ticket reste ouvert.
2. **Confirmer la recommandation** : rester sur GitHub hébergé tant que le dépôt est public, et ne pas faire tourner de tests sur l'hébergement de production.
3. **Dire si un passage en privé est envisagé, et à quelle échéance.** Sans cela, les étapes 2 à 4 de la section 8 n'ont pas d'objet.
4. **Valider ou non les règles de méthode** de l'étape 1 pour les inscrire dans `AGENTS.md` (le ticket le demande « après validation »).

## 10. Limites de cette étude

- Aucun essai sur o2switch : le ticket le subordonne à une autorisation explicite.
- La réponse du support o2switch manque.
- Les minutes facturées réelles ne sont pas lisibles : l'API de facturation demande un jeton du propriétaire. Les chiffres sont recalculés à partir des durées de chaque job, arrondies à la minute supérieure, ce qui est la règle de facturation.
- La comparaison avant/après demandée par le ticket n'existe pas encore : il n'y a pas d'« après ».
- Les runs supprimés ou expirés avant la collecte ne sont pas comptés.

## Annexe — question à envoyer au support o2switch

> Objet : usages autorisés en SSH sur une offre mutualisée — exécution de tests automatisés
>
> Bonjour,
>
> Je suis client o2switch et j'héberge un site statique sur mon offre. J'étudie la possibilité d'exécuter sur cet hébergement une partie des tests automatisés de ce site, aujourd'hui lancés sur GitHub Actions. Avant tout essai, je souhaite vérifier ce que vos conditions autorisent. Pourriez-vous me répondre sur les points suivants ?
>
> 1. Un agent d'exécution GitHub Actions (« self-hosted runner »), c'est-à-dire un processus qui reste actif en permanence et attend des tâches, est-il autorisé sur une offre mutualisée ? Vos conditions générales interdisent les programmes « en mode server-side » et les démons : cet agent en fait-il partie ?
> 2. À défaut, des tâches ponctuelles lancées par cron ou par SSH sont-elles autorisées si elles durent de 2 à 6 minutes, avec Node.js 22 et npm, plusieurs fois par jour ?
> 3. Quelles limites s'appliquent à ces tâches : durée maximale d'un processus, temps CPU consécutif (vos conditions citent 420 secondes), nombre de processus simultanés, mémoire, entrées/sorties ?
> 4. Est-il permis d'exécuter un navigateur Chromium sans interface, téléchargé dans mon espace (binaire non fourni par o2switch) ?
> 5. Est-il permis de démarrer un serveur PostgreSQL temporaire dans mon espace, le temps d'un test, ou seules les bases créées depuis cPanel sont-elles autorisées ?
> 6. Ces tâches partagent-elles les ressources (CPU, mémoire, processus) de mon site en production ? Un dépassement peut-il ralentir ou suspendre le site ?
> 7. Existe-t-il une offre ou une option qui isole ce type d'usage du site en production (second compte, utilisateur système distinct) ?
>
> Je ne lancerai aucun essai avant votre réponse.
>
> Cordialement,

## Décisions du propriétaire (23/12/2026)

1. Question au support o2switch : non envoyée.
2. Rester sur GitHub hébergé : confirmé.
3. Le dépôt reste public ; aucun passage en privé prévu. Le POC et le runner séparé sont sans objet.
4. Règles de méthode validées et inscrites dans `AGENTS.md` et `docs/agents/delivery.md` : tests locaux avant le premier push, pousser le moins souvent possible, une seule PR ouverte à la fois, relance seulement après lecture du résumé d'échec.
