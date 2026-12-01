-- #1115 lot 6 : interrupteurs éteints, les RPC héritées répondent sans les lire.
begin;
update lumen_commands.feature_flags set enabled = false where name in ('ux_v2_public','ux_preview');
set local role anon;
do $$ begin
  if public.lumen_ux_v2_public() is distinct from true then raise exception 'frozen public switch must read true'; end if;
  if has_function_privilege('anon','public.lumen_ux_v2_access()','execute') then raise exception 'anon gained the access RPC'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('test.owner',md5('2')::uuid::text,true);
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
do $$ begin
  if public.lumen_ux_v2_access() is distinct from true then raise exception 'ordinary account must be eligible without any switch'; end if;
end $$;
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $$ begin
  if public.lumen_ux_v2_access() then raise exception 'anonymous Auth session admitted'; end if;
end $$;
select set_config('test.owner','',true);
select set_config('request.jwt.claims','{}',true);
do $$ begin
  if public.lumen_ux_v2_access() then raise exception 'no account admitted'; end if;
end $$;
rollback;
