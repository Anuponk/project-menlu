-- #1507 · contrôle agrégé des origines, en lecture seule, sur une connexion d'administration.
-- Aucune ligne par joueur. Les effectifs doivent concorder avec Cockpit › Business ›
-- Sources des joueurs, comptes internes exclus, sur la même période (jours de Paris).
begin transaction read only;

-- 1. Joueurs par source, campagne et publication, avec leur preuve et leur destination.
select a.source, coalesce(a.campaign, '—') as campagne, coalesce(a.content, '—') as publication, a.method as preuve,
 a.destination, count(*) as joueurs, count(a.converted_at) as devenus_comptes,
 count(*) filter (where a.opened_platform = 'android_app') as ouverts_dans_l_application
from lumen_commands.acquisition_sources a
left join lumen_commands.guest_merges m on m.guest = a.identity
where m.guest is null
 and not exists(select 1 from lumen.internal_capabilities i where i.user_id = a.identity)
 and a.arrived_at >= date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris' - interval '29 days'
group by 1, 2, 3, 4, 5 order by joueurs desc, 1, 2, 3;

-- 2. Anomalies attendues à zéro : un nom sans preuve, un invité converti compté deux fois,
--    une arrivée dans le futur, une ligne au-delà de la conservation.
select
 count(*) filter (where (a.method = 'none') <> (a.source = 'unknown')) as sans_preuve,
 count(*) filter (where exists(select 1 from lumen_commands.guest_merges m
   join lumen_commands.acquisition_sources b on b.identity = m.account
   where m.guest = a.identity and b.source = a.source and b.arrived_at = a.arrived_at)) as doublons_apres_fusion,
 count(*) filter (where a.arrived_at > now()) as futures,
 count(*) filter (where a.arrived_at < now() - interval '14 months') as trop_anciennes
from lumen_commands.acquisition_sources a;
rollback;
