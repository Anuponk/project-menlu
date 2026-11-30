-- Runs after the historical private-access and ranking fixtures in a disposable DB.
begin;

-- Keep the original naming policy outside the single public-switch exception.
do $$ begin
 begin
  insert into lumen_commands.feature_flags(name,enabled) values('arbitrary_v2',false);
  raise exception 'flag naming guard was widened';
 exception when check_violation then null;
 end;
end $$;

update lumen_commands.feature_flags set enabled = true where name = 'ux_preview';

set local role anon;
do $$ begin
  if public.lumen_ux_v2_public() then raise exception 'public switch must start OFF'; end if;
  if has_function_privilege('anon','public.lumen_ux_v2_access()','execute')
    or has_function_privilege('anon','public.lumen_competition_ranking(text,text,integer,date,text,integer,integer)','execute')
    or has_table_privilege('anon',(select oid from pg_class where relnamespace = (select oid from pg_namespace where nspname = 'lumen_commands') and relname = 'feature_flags'),'select,update') then
    raise exception 'public flag reader widened private permissions';
  end if;
end $$;
reset role;

update lumen_commands.feature_flags set enabled = true where name = 'ux_v2_public';
set local role anon;
do $$ begin
  if public.lumen_ux_v2_public() is distinct from true then raise exception 'guest must be able to read the switch'; end if;
end $$;
reset role;

set local role authenticated;
select set_config('test.owner',md5('2')::uuid::text,true);
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
do $$ declare page jsonb;
begin
  if public.lumen_ux_v2_access() is distinct from true then raise exception 'ordinary account must be eligible'; end if;
  page := public.lumen_competition_ranking('adventure','test-adventure');
  if page->>'kind' is distinct from 'adventure' or jsonb_array_length(page->'rows') < 1 then
    raise exception 'ordinary account must receive a real ranking page';
  end if;
end $$;

select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $$ begin
  if public.lumen_ux_v2_access() then raise exception 'anonymous Auth session gained ranking access'; end if;
  begin
    perform public.lumen_competition_ranking('adventure','test-adventure');
    raise exception 'expected permission denial';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

update lumen_commands.feature_flags set enabled = false where name = 'ux_v2_public';
set local role authenticated;
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
do $$ begin
  if public.lumen_ux_v2_public() or public.lumen_ux_v2_access() then raise exception 'rollback did not restore private gating'; end if;
end $$;
select set_config('test.owner',md5('1')::uuid::text,true);
do $$ begin
  if public.lumen_ux_v2_access() is distinct from true then raise exception 'rollback removed the private beta grant'; end if;
end $$;

rollback;
