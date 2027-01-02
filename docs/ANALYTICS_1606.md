# Sollicitations d'avis Google Play (#1606)

Cockpit 360 › Business › **Avis Google Play**. On compte ce que Lumen demande et ce que le joueur répond. On ne sait pas si
un avis a été écrit : Google Play ne le dit pas, et rien ne le déduit.

| Action | Où | Ce qui est compté |
|---|---|---|
| `native_asked` | application | la demande envoyée à Google Play ; sa carte peut ne pas s'afficher |
| `web_shown` | navigateur Android | la fenêtre réellement affichée |
| `web_play` / `web_declined` | navigateur Android | « Google Play » / « Pas maintenant » (ou fermeture de la fenêtre par le joueur) |
| `open_error` | les deux | l'ouverture a échoué dans Lumen |
| `manual` | les deux | le lien de l'Aide |
| `muted` | les deux | « Ne plus demander d'avis » coché |

- **Données** : des totaux par jour, lieu, action, version, invité ou compte. Aucun compte, appareil ni identifiant : un
  total ne peut pas être rattaché à un joueur, c'est pourquoi les invités sont comptés ici et pas dans #1251.
- **Exclus** : mode QA, comptes et invités de test, droits internes sans marqueur « joueur réel » (#1600), opposition à la
  mesure sur l'appareil ou Global Privacy Control, appareils hors Android.
- **Envoi** : un appel par action, jamais répété ni gardé. Hors ligne, l'action n'est pas comptée : les totaux sont un minimum.
- **Taux** : sur les fenêtres affichées, avec les deux nombres ; aucun taux quand rien n'a été affiché.
- **Historique** : rien avant la livraison. Les seuils et délais de #1369 et #1496 ne changent pas.
- **Arrêt** : `revoke execute on function public.lumen_store_review_signal(text,text,text) from authenticated;`
