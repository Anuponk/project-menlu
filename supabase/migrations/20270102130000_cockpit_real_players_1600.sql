-- #1600 · Un vrai joueur qui porte un droit interne compte partout comme un joueur.
--
-- Avant : toute capacité (aperçu, paiement de test, cockpit…) classait le compte en interne. La capacité
-- `real_player` (#1213) le ramenait dans la liste « Joueurs », mais dans aucun autre indicateur.
-- Maintenant : une seule définition, `lumen_commands.internal_accounts()`, lue par les indicateurs.
-- Sans marqueur `real_player`, rien ne change. Un profil `lumen_qa` reste un parcours de test (#1582).
--
-- Lecture seule : aucun droit, score, progression ni compte n'est modifié, et ce fichier ne marque personne.
-- Retour arrière pour un compte : retirer sa ligne `real_player`. Les agrégats sont calculés à la lecture.
begin;
set local lock_timeout='5s';

-- Une fonction et non une vue : une vue entrerait dans l'inventaire d'effacement des comptes et le bloquerait.
create or replace function lumen_commands.internal_accounts() returns table(user_id uuid)
language sql stable as $$
 select distinct c.user_id from lumen.internal_capabilities c
 where not exists(select 1 from lumen.internal_capabilities r where r.user_id=c.user_id and r.capability='real_player')
$$;
revoke all on function lumen_commands.internal_accounts() from public,anon,authenticated,service_role;

-- Seules les lectures « ce compte porte-t-il une capacité, n'importe laquelle ? » changent de source ;
-- les contrôles d'un droit précis restent sur la table. `lumen_cockpit.players` lit déjà le marqueur.
do $patch$
declare
 f regprocedure; src text; fixed text; n integer:=0;
 one constant text:='from lumen\.internal_capabilities (\w) where \1\.user_id\s*=\s*(\w+\.\w+)\s*\)';
begin
 for f in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where (s.nspname='lumen_cockpit' and p.proname in ('campaign','explore','overview','releases_read','shop_funnel'))
   or (s.nspname='lumen_commands' and p.proname='test_journey')
   or (s.nspname='public' and p.proname in ('lumen_admin_activity','lumen_admin_audience_1251','lumen_admin_conversion',
    'lumen_admin_play_campaign','lumen_admin_push_retention','lumen_admin_quota_players','lumen_admin_quota_simulation',
    'lumen_admin_screen_adoption'))
 loop
  src:=replace(pg_get_functiondef(f),E'\r','');
  fixed:=regexp_replace(src,one,'from lumen_commands.internal_accounts() \1 where \1.user_id=\2)','g');
  fixed:=replace(fixed,'(select distinct user_id from lumen.internal_capabilities)','(select user_id from lumen_commands.internal_accounts())');
  fixed:=replace(fixed,'from lumen.internal_capabilities c where c.user_id in (p_identity,p_account))','from lumen_commands.internal_accounts() c where c.user_id in (p_identity,p_account))');
  if strpos(fixed,'lumen_commands.internal_accounts')=0 then raise exception '#1600: % changed; review it',f; end if;
  if fixed<>src then execute fixed; end if;
  n:=n+1;
 end loop;
 if n=0 then raise exception '#1600: no cockpit reading found'; end if;
end $patch$;
commit;
