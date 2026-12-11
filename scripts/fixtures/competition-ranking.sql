-- Run after bootstrap and the actual migration, in a disposable database only.
update lumen_commands.feature_flags set enabled=true where name='ux_preview';
set role authenticated;
do $$declare k text;s text;r jsonb;all_rows jsonb;total integer;off integer;begin
 perform set_config('test.owner',md5('1')::uuid::text,false);
 foreach k in array array['adventure','quest','daily','week'] loop
  foreach s in array case when k='quest' then array['general'] else array['general','friends'] end loop
   r:=public.lumen_competition_ranking(k,case when k='quest' then 'test-quest' else 'test-adventure' end,2,date '2026-11-29',s,0,13);
   total:=(r->>'participants')::integer;
   if total<>(case when s='friends' then 106 else 118 end) then raise exception 'wrong visible total %, %, %',k,s,total;end if;
   if jsonb_array_length(r->'rows')<>13 or jsonb_array_length(r->'top')<>3 then raise exception 'initial page not expanded';end if;
   all_rows:='[]';off:=0;
   loop
    r:=public.lumen_competition_ranking(k,case when k='quest' then 'test-quest' else 'test-adventure' end,2,date '2026-11-29',s,off,50);
    all_rows:=all_rows||(r->'rows');exit when not (r->>'more')::boolean;off:=off+50;
   end loop;
   if jsonb_array_length(all_rows)<>total or (select count(distinct x->>'nickname') from jsonb_array_elements(all_rows) x)<>total then raise exception 'missing or duplicate rows';end if;
   if exists(select 1 from jsonb_array_elements(all_rows) x where x?'user_id' or x?'key' or x?'email') then raise exception 'private field exposed';end if;
   if not exists(select 1 from jsonb_array_elements(all_rows) x where (x->>'place')::integer=2 and (x->>'position')::integer=3) then raise exception 'tie rule lost';end if;
  end loop;
 end loop;
 -- Historical daily pagination and exact grid-revision isolation are separate contracts.
 all_rows:='[]';off:=0;
 loop
  r:=public.lumen_competition_ranking('daily',null,0,date '2026-11-28','general',off,13);
  all_rows:=all_rows||(r->'rows');exit when not (r->>'more')::boolean;off:=off+13;
 end loop;
 if jsonb_array_length(all_rows)<>118 or (select count(distinct x->>'position') from jsonb_array_elements(all_rows) x)<>118 then raise exception 'historical pages missing/duplicate participant';end if;
 if exists(select 1 from jsonb_array_elements(all_rows) x where (x->>'virtual')::boolean) then raise exception 'echo replaced participant';end if;
 r:=public.lumen_competition_ranking('daily',null,0,date '2026-11-28','general',113,10);
 if jsonb_array_length(r->'rows')<>5 or (r->>'more')::boolean then raise exception 'past day last page';end if;
 r:=public.lumen_competition_ranking('daily',null,0,date '2026-11-28','general',0,13);
 if (r->'personal'->>'place')::integer<>8 or (r->'top'->0->>'place')::integer<>8 then raise exception 'frozen official general rank overwritten';end if;
 r:=public.lumen_competition_ranking('daily',null,0,date '2026-11-28','friends',0,13);
 if (r->'personal'->>'place')::integer<>6 then raise exception 'frozen personal friend rank overwritten';end if;
 r:=public.lumen_competition_ranking('quest','test-quest',1,null,'general',0,13);
 if (r->>'participants')::integer<>0 or jsonb_array_length(r->'rows')<>0 then raise exception 'revision leak or echo counted';end if;
 -- A different owner must not inherit the first owner's accepted-friend list.
 perform set_config('test.owner',md5('118')::uuid::text,false);
 r:=public.lumen_competition_ranking('daily',null,0,date '2026-11-29','friends',0,13);
 if (r->>'participants')::integer<>1 or not (r->'rows'->0->>'mine')::boolean then raise exception 'friend scope leak';end if;
 begin perform public.lumen_competition_ranking('quest','test-quest',2,null,'friends',0,13);raise exception 'invalid scope accepted';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_competition_ranking('quest','test-quest',2,null,'general',0,51);raise exception 'unbounded page accepted';exception when invalid_parameter_value then null;end;
 begin perform public.lumen_competition_ranking('daily',null,0,date '2026-11-30');raise exception 'future accepted';exception when invalid_parameter_value then null;end;
 perform set_config('test.daily_enabled','false',false);
 begin perform public.lumen_competition_ranking('daily',null,0,date '2026-11-29');raise exception 'disabled daily accepted';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.lumen_competition_ranking(text,text,integer,date,text,integer,integer)','EXECUTE') then raise exception 'anon grant';end if;
 if has_table_privilege('authenticated','lumen_commands.ranking_scores','SELECT') then raise exception 'raw ranking table exposed';end if;
end $$;

-- Exercise the real public authority, including forged client metadata, on every kind.
reset role;
select set_config('test.owner',md5('117')::uuid::text,false);
select set_config('request.jwt.claims','{"role":"authenticated","user_metadata":{"ux_v2_preview":true,"ux":"v2"},"ux_v2_preview":true}',false);
set role authenticated;
do $$declare k text;begin
 foreach k in array array['adventure','quest','daily','week'] loop
  begin
   perform public.lumen_competition_ranking(k,'test-adventure');
   raise exception 'ordinary account admitted for %',k;
  exception when insufficient_privilege then null;end;
 end loop;
end $$;
reset role;
select set_config('test.owner',md5('116')::uuid::text,false);
set role authenticated;
do $$begin
 begin perform public.lumen_competition_ranking('adventure','test-adventure');raise exception 'expired beta admitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('test.owner',md5('1')::uuid::text,false);
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
set role authenticated;
do $$begin
 begin perform public.lumen_competition_ranking('adventure','test-adventure');raise exception 'anonymous Auth account admitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claims','{}',false);
update lumen_commands.feature_flags set enabled=false where name='ux_preview';
set role authenticated;
do $$begin
 begin perform public.lumen_competition_ranking('adventure','test-adventure');raise exception 'disabled Lab admitted';exception when insufficient_privilege then null;end;
end $$;
reset role;
update lumen_commands.feature_flags set enabled=true where name='ux_preview';
select set_config('test.owner','',false);
set role anon;
do $$begin
 begin perform public.lumen_competition_ranking('adventure','test-adventure');raise exception 'anon role admitted';exception when insufficient_privilege then null;end;
end $$;
reset role;

-- Exercise the next numbered migration only after checking the legacy/private
-- contract above. Relative includes run from this file in the existing psql CI step.
\ir ../../supabase/migrations/20261129212812_ux_v2_public_default_1109.sql
\ir ux-v2-public-1109.sql

-- #1115 lot 6 : the legacy switch RPCs are frozen after every historical check above.
\ir ../../supabase/migrations/20261201130000_ux_v2_switch_frozen_1115.sql
\ir ux-v2-frozen-1115.sql
