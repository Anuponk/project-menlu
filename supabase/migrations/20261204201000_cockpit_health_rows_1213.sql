begin;
create or replace function lumen_cockpit.health(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform lumen_cockpit.require_admin(p_actor);
  return jsonb_build_object('health',public.lumen_admin_health_snapshot(7),
    'incidents',(select coalesce(jsonb_agg(to_jsonb(i)),'[]'::jsonb)
                from public.lumen_admin_critical_incidents() i));
end $$;
notify pgrst,'reload schema';
commit;
