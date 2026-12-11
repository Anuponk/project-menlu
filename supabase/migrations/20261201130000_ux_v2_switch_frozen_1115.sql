-- #1115 lot 6 : la V2 est la seule interface. Les deux RPC héritées du déploiement
-- progressif restent exposées (clients en cache) mais ne lisent plus aucun
-- interrupteur : lumen_ux_v2_public() vaut toujours true ; lumen_ux_v2_access() vaut
-- true pour tout compte connecté non anonyme. Les lignes ux_v2_public / ux_preview et
-- la capacité ux_v2_preview deviennent inertes ; rien n'est supprimé. Droits inchangés.
-- Rejouable.
create or replace function public.lumen_ux_v2_public()
returns boolean language sql stable security definer set search_path = '' as $$
  select true;
$$;
revoke all on function public.lumen_ux_v2_public() from public, anon, authenticated;
grant execute on function public.lumen_ux_v2_public() to anon, authenticated;

create or replace function public.lumen_ux_v2_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'false';
$$;
revoke all on function public.lumen_ux_v2_access() from public, anon, authenticated;
grant execute on function public.lumen_ux_v2_access() to authenticated;
