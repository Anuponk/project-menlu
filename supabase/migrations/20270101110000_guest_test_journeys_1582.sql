-- #1582 · Un parcours invité de test est reconnu à l'identité invitée elle-même.
--
-- Avant : les statistiques d'invités ne regardaient que le compte auquel l'invité est rattaché.
-- Un profil de test jamais rattaché, pourtant marqué, comptait comme un joueur.
-- Maintenant : une seule question, `test_journey(identité, compte)`, pour les deux marqueurs qui
-- existent déjà (`lumen.internal_capabilities` et `lumen_qa` des métadonnées applicatives).
-- Un invité de test rattaché à un vrai compte : son parcours est écarté, pas le reste du compte.
--
-- Lecture seule : aucun compte, score, reçu, progression ni droit n'est modifié. Les agrégats
-- sont calculés à la lecture, donc l'historique affiché est corrigé sans recalcul.
-- Retour arrière : rejouer les fonctions de #1504, #1360, #1365 et #1507.
begin;
set local lock_timeout='5s';

create or replace function lumen_commands.test_journey(p_identity uuid,p_account uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from lumen.internal_capabilities c where c.user_id in (p_identity,p_account))
  or exists(select 1 from auth.users u where u.id in (p_identity,p_account) and u.raw_app_meta_data->>'lumen_qa'='true')
$$;
revoke all on function lumen_commands.test_journey(uuid,uuid) from public,anon,authenticated,service_role;

-- Une expression est remplacée dans chaque lecture, le reste du corps est celui en service. Une
-- expression absente (corps différent de celui relu le 01/01/2027) arrête tout.
do $patch$
declare p record; f oid; src text;
begin
 for p in select * from (values
  ('lumen_commands.guest_journey_rows(timestamptz,uuid)',
   'g.account is not null and exists(select 1 from lumen.internal_capabilities c where c.user_id = g.account),',
   'lumen_commands.test_journey(g.guest, g.account),'),
  ('public.lumen_admin_signup_funnel_1360(integer,integer,boolean)',
   E'where p_include_internal or j.account is null\n   or not exists(select 1 from lumen.internal_capabilities c where c.user_id = j.account)',
   'where p_include_internal or not lumen_commands.test_journey(j.journey, j.account)'),
  ('public.lumen_admin_signup_funnel_1360(integer,integer,boolean)',
   'and not exists(select 1 from lumen.internal_capabilities c where c.user_id in (f.journey, m.account))',
   'and not lumen_commands.test_journey(f.journey, m.account)'),
  ('public.lumen_admin_voluntary_signup_1365(integer,boolean)',
   E'and (p_include_internal or m.account is null\n    or not exists(select 1 from lumen.internal_capabilities c where c.user_id = m.account))',
   'and (p_include_internal or not lumen_commands.test_journey(q6.guest, m.account))'),
  ('public.lumen_admin_voluntary_signup_1365(integer,boolean)',
   'coalesce(u.is_anonymous, false) and m.account is null guest',
   'coalesce(u.is_anonymous, false) and m.account is null guest, rr.user_id played_by'),
  ('public.lumen_admin_voluntary_signup_1365(integer,boolean)',
   'where p_include_internal or not exists(select 1 from lumen.internal_capabilities c where c.user_id = a.person)',
   'where p_include_internal or not lumen_commands.test_journey(a.played_by, a.person)'),
  ('lumen_commands.acquisition_players(timestamptz,timestamptz)',
   'exists(select 1 from lumen.internal_capabilities i where i.user_id in (s.identity, s.account))',
   'lumen_commands.test_journey(s.identity, s.account)'),
  ('public.lumen_admin_acquisition_1507(date,date,text,text,text,text,boolean)',
   'not exists(select 1 from lumen.internal_capabilities i where i.user_id = u.id)',
   'not lumen_commands.test_journey(u.id)')
 ) x(signature,old,new) loop
  f:=to_regprocedure(p.signature);
  if f is null then raise exception '#1582: % is missing',p.signature; end if;
  src:=replace(pg_get_functiondef(f),E'\r','');
  if strpos(src,p.new)>0 then continue; end if;
  if (length(src)-length(replace(src,p.old,'')))/length(p.old)<>1 then
   raise exception '#1582: % changed since 2027-01-01; review it',p.signature; end if;
  execute replace(src,p.old,p.new);
 end loop;
end $patch$;
commit;
