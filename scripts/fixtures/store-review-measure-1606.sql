-- #1606 : les sollicitations d'avis Google Play, comptées sans identifiant. Tout est annulé.
begin;
create or replace function pg_temp.p(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-0000001606'||lpad(n::text,2,'0'))::uuid $$;
create or replace function pg_temp.act(n integer,p_guest boolean default false) returns void language sql as $$
 select set_config('request.jwt.claim.sub',pg_temp.p(n)::text,true),
  set_config('request.jwt.claims',json_build_object('sub',pg_temp.p(n),'role','authenticated','is_anonymous',p_guest)::text,true) $$;
delete from lumen_commands.store_review_daily;
insert into auth.users(id,is_anonymous) select pg_temp.p(n),n=2 from generate_series(1,5) n;
update auth.users set raw_app_meta_data='{"lumen_qa":"true"}' where id=pg_temp.p(3);
insert into lumen.internal_capabilities(user_id,capability) values(pg_temp.p(4),'analytics_cockpit'),(pg_temp.p(5),'analytics_test_account'),(pg_temp.p(5),'real_player');
do $$
declare r jsonb; v_day date:=(now() at time zone 'Europe/Paris')::date; code text;
begin
 perform pg_temp.act(1);
 assert public.lumen_store_review_signal('web_shown','android-browser','abc123') and public.lumen_store_review_signal('web_shown','android-browser','abc123');
 perform public.lumen_store_review_signal('web_play','android-browser','abc123');
 perform public.lumen_store_review_signal('native_asked','android-app','<b>x</b>');
 perform pg_temp.act(2,true);
 perform public.lumen_store_review_signal('web_shown','android-browser','abc123'),public.lumen_store_review_signal('web_declined','android-browser','abc123');
 -- QA is not counted; a real player with an internal right is (#1600).
 perform pg_temp.act(3); assert not public.lumen_store_review_signal('web_shown','android-browser','abc123'),'QA';
 perform pg_temp.act(5); assert public.lumen_store_review_signal('manual','android-app','1.0.20+21'),'real player';
 insert into lumen_commands.store_review_daily values(v_day-6,'android-browser','web_shown','old',false,5),(v_day-7,'android-browser','web_shown','old',false,7),(v_day-30,'android-browser','web_shown','old',false,9);
 begin perform public.lumen_admin_store_review_1606(); raise exception 'open read'; exception when insufficient_privilege then null; end;
 foreach code in array array['web_shown:android-app','native_asked:android-browser','published:android-app','manual:ios'] loop
  begin perform public.lumen_store_review_signal(split_part(code,':',1),split_part(code,':',2),'x'); raise exception 'accepted %',code;
  exception when invalid_parameter_value then null; end;
 end loop;
 begin perform public.lumen_store_review_signal(null,null,null); raise exception 'accepted null'; exception when invalid_parameter_value then null; end;
 perform pg_temp.act(4); assert not public.lumen_store_review_signal('web_shown','android-browser','abc123'),'internal';
 r:=public.lumen_admin_store_review_1606();
 assert (r->>'since')::date=v_day-30,r::text;
 assert (select (x->>'d7')::integer=2 and (x->>'all')::integer=2 from jsonb_array_elements(r->'rows') x where x->>'version'='abc123' and x->>'action'='web_shown' and not (x->>'guest')::boolean),r::text;
 assert (select (x->>'d7')::integer=1 from jsonb_array_elements(r->'rows') x where x->>'action'='web_declined' and (x->>'guest')::boolean),r::text;
 assert (select (x->>'d7')::integer=5 and (x->>'d30')::integer=12 and (x->>'all')::integer=21 from jsonb_array_elements(r->'rows') x where x->>'version'='old'),r::text;
 assert exists(select 1 from jsonb_array_elements(r->'rows') x where x->>'action'='native_asked' and x->>'version'='unknown'),'an unreadable version';
 assert not has_table_privilege('authenticated','lumen_commands.store_review_daily','SELECT') and not has_function_privilege('anon','public.lumen_store_review_signal(text,text,text)','EXECUTE');
end $$;
rollback;
\echo 'store review measure 1606: ok'
