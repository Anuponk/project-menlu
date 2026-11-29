# Compétition V2 — #1081 / #1101 §8, PR #1106

Base fraîche : `757165eaa3042d2299a3cfc1eefa581a65c25956`.
Même branche et même PR que le parcours étoilé (§6), jamais fusionnés séparément.
Les trois planches finales et les planches complémentaires privées ont été ouvertes
localement ; elles ne sont pas publiées. Captures des vrais composants, données fictives.
Entrée : racine normale de l’application, capacité LUMEN Lab et choix V2 simulés ;
requêtes Supabase de production bloquées. Ce n’est pas une connexion au compte réel de Cédric.

## Comparaison visuelle

- [Défis, première page ouverte](daily-first-page-390.png) et [aventure](adventure-390.png) :
  thème nuit, deux entrées internes, podium 2–1–3, position personnelle cyan, liste réelle.
- [Choix des quêtes terminées](quest-picker-390.png), [fiche et dernière page](quest-ranking-390.png),
  [actions après défilement](quest-actions-390.png) : tracé réel, record officiel existant,
  retour au choix et Rejouer, sans nouveau moteur. Les boutons restent entièrement lisibles.
- [Jour passé manqué](past-missed-390.png), [résultat](daily-result-390.png),
  [rejeu Premium en pause](archive-grid-paused-390.png), [défi officiel en pause](daily-grid-paused-390.png).
- [Anglais 360×640](daily-en-360.png), [espagnol 360×640](daily-es-360.png),
  grille sans défilement en [français](daily-grid-fr-360.png) et [espagnol](daily-grid-es-360.png).

Les planches illustrent des populations et noms différents. La fiche de quête et
les panneaux semaine/résultat gardent leur structure d’origine, avec défilement
vertical pour le classement complet. La pagination remplace une liste tronquée ;
les pages capturées en fin de parcours montrent les derniers participants.
La fiche longue réserve sa vraie hauteur au dessin : aucun chevauchement avec les résultats.
Compte et cloche restent accessibles au-dessus de Compétition, les quatre onglets en bas.

## Preuves exécutées

Le [rapport navigateur](browser.json) couvre : défaut Défis, consultation sans essai,
pages jusqu’au dernier joueur pour aventure/quête/jour courant/jour passé et le trophée
existant, aucun doublon podium/personnel, révision de quête exacte, retour et navigation
entre fiches terminées, réponse Général retardée après Mes amis, jour manqué/futur,
rejeu Premium historique depuis une campagne réellement modifiée et chronométrée,
rechargement puis retour avec grille/chrono/qualification conservés, démarrage officiel
en erreur puis réussi, résultat consulté sans hand-off, entraînement et rechargement,
FR/EN/ES à 360×640 sans défilement du jeu ni débordement horizontal, bornes et aventure verrouillée.
Le [rapport étoilé voisin](../starpath-review/browser.json) conserve les six états §6,
filtres, règles/focus/langues, Mon ciel, Jouer, navigation et témoin V1 sans grant.

SQL : le bootstrap jetable et la migration réelle sont exécutés avec 120 participants
fictifs (118 visibles, 106 amis), plusieurs pages indépendantes par quête/révision,
défi courant et passé, semaine finale, dernier joueur, égalités, absence d’Échos/UUID,
isolation de compte et refus anon/portée/bornes/futur/défi désactivé. Les rangs figés
restent préservés après changement de population. Résultat local : succès dans PostgreSQL
19 WASM (PGlite 0.6.1) ; PostgreSQL 17 est requis dans la CI ledger existante, sur une base séparée.

Tests Node ciblés : classement/page, vrai moteur avec stockage isolé, classement d’origine,
quête/temps officiel, V2/ciel/navigation, semaine/vues quotidiennes, cache hors ligne,
matrices de persistance/réconciliation. Format, i18n FR/EN et couverture ES,
cohérence documentaire et audit strict du catalogue (196 grilles, zéro échec) passent.

## Livraison et limites

La migration `20261129120420_competition_paged_rankings_v2.sql` ajoute un RPC de lecture
et ses droits, sans table ni mutation des scores, adhésions, récompenses ou progression.
Le contrat des colonnes a été vérifié en lecture sur la base cible. Son installation,
la CI du SHA combiné, la fusion et le SHA réellement servi doivent être vérifiés séparément.
Ne pas utiliser les checks verts de l’ancien SHA étoilé comme feu vert pour ce périmètre.

Appareils physiques iPhone/Safari et Android, PWA installée, lecteurs d’écran et gestes
réels restent **non testés**. Les captures Chromium ne constituent pas cette recette.
Les issues restent ouvertes pour la recette mobile ; aucun changement d’accès bêta ou d’hébergement.

## Durcissement de la frontière bêta — reprise autorisée

L’ancienne version `16a20ba` ne doit être ni installée ni fusionnée. La migration
corrigée appelle l’autorité serveur existante `public.lumen_ux_v2_access()` avant
toute lecture : interrupteur privé, capacité privée non expirée, compte non anonyme.
Aucune préférence client ni métadonnée utilisateur ne donne accès. La cohorte actuelle
et les anciens droits/RPC de classement restent inchangés ; les participants visibles
ne sont pas filtrés par la cohorte bêta.

La régression est reproduite avec l’ancienne migration : le test échoue sur
« ordinary account admitted ». La version corrigée passe avec compte bêta,
compte ordinaire, rôle anonyme, Auth anonyme, capacité expirée et interrupteur éteint,
en installant la vraie migration de l’autorité Lab dans la base jetable.

Le contrôle réel `scripts/competition-postgrest-smoke.mjs` utilise les mêmes endpoints
Auth/PostgREST que le navigateur, avec des sessions existantes et sans sortie de données
personnelles. Le précontrôle local s’est arrêté avant réseau : `authorized_sessions_missing`.
Aucune session connectée n’était disponible dans le navigateur de la tâche, ni accès
de test fourni par l’environnement. Cédric fera lui-même la recette interactive :
aucune connexion à ses comptes, demande d’identifiant ou modification de droits
ne doit être tentée. Les tests HTTP sur fixtures ne remplacent pas une preuve réelle.
L’autorisation reçue couvre la seule migration corrective après CI verte, avec
vérification serveur des droits et de PostgREST sans emprunter d’identité. Une
preuve de sécurité obligatoire manquante bloque toujours la fusion. Aucun aperçu
Vercel du SHA corrigé n’a été trouvé et aucune migration réelle n’a été appliquée
au moment de cette note.

La CI du premier SHA durci a révélé une course dans le test de récupération de
compte : le bouton Déconnexion de l’ancien document ne prouve pas la fin du
rechargement après Continuer. Le test attend maintenant un nouveau `timeOrigin`
et un document complet avant le lien natif suivant ; l’assertion de rechargement
du lien reste conservée. Aucun changement du produit ou de la V1.
