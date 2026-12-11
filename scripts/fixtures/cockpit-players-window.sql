-- #1213 · « Joueurs » : comptes actifs sur la période, fenêtre glissante, comptes
-- internes marqués « real_player ». Se rejoue après scripts/fixtures/cockpit-central.sql.
reset role;
alter table lumen_commands.daily_runs add column if not exists started_at timestamptz;
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-000000000005','recent@example.test'),
 ('00000000-0000-0000-0000-000000000006','internal@example.test'),
 ('00000000-0000-0000-0000-000000000007','marked@example.test'),
 ('00000000-0000-0000-0000-000000000008','daily@example.test');
insert into lumen.users(user_id,first_seen_at,last_seen_at)
 select id,now()-interval '30 days',now() from auth.users where id::text ~ '00000000000[5-8]$';
insert into lumen.internal_capabilities values
 ('00000000-0000-0000-0000-000000000006','ux_v2_preview',null),
 ('00000000-0000-0000-0000-000000000007','ux_v2_preview',null),
 ('00000000-0000-0000-0000-000000000007','real_player',null);
insert into lumen_commands.ranking_runs values
 ('00000000-0000-0000-0000-000000000005','recent-run','q1',now()-interval '2 hours'),
 ('00000000-0000-0000-0000-000000000006','internal-run','q1',now()-interval '2 hours'),
 ('00000000-0000-0000-0000-000000000007','marked-run','q1',now()-interval '3 hours');
insert into lumen_commands.daily_runs(user_id,day,status,started_at) values
 ('00000000-0000-0000-0000-000000000008',(now() at time zone 'Europe/Paris')::date,'solved',now()-interval '1 hour');

do $$
begin
  assert to_regprocedure('public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean)') is null,
    'the former signature is replaced, not overloaded';
  assert not has_function_privilege('anon',
    'public.lumen_admin_cockpit_players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean)','EXECUTE');
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare today date:=(now() at time zone 'Europe/Paris')::date;
begin
  begin
    perform public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_active=>true,p_live=>true);
    raise exception 'a player read the list';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare
  today date:=(now() at time zone 'Europe/Paris')::date;
  d jsonb; ids text[];
  u3 text:='00000000-0000-0000-0000-000000000003'; u5 text:='00000000-0000-0000-0000-000000000005';
  u6 text:='00000000-0000-0000-0000-000000000006'; u7 text:='00000000-0000-0000-0000-000000000007';
  u8 text:='00000000-0000-0000-0000-000000000008';
  yesterday5 boolean:=((now()-interval '2 hours') at time zone 'Europe/Paris')::date=today-1;
begin
  -- A screen still in cache sends neither option: closed days, every listed account.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert d#>>'{window,live}'='false' and d#>>'{window,active}'='false';
  assert ids @> array[u3,u5,u7,u8] and not ids @> array[u6], 'default list: '||ids::text;

  -- « 1 jour » en direct : les dernières 24 heures, jusqu'à maintenant.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_active=>true,p_live=>true);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert d#>>'{window,live}'='true';
  assert (d#>>'{window,until}')::timestamptz-(d#>>'{window,from}')::timestamptz=interval '24 hours';
  assert ids @> array[u5,u7,u8], 'played in the last 24 hours: '||ids::text;
  assert not ids && array[u3,u6], 'yesterday midnight is out, an unmarked internal account too';
  assert (select r#>>'{activity,played}' from jsonb_array_elements(d->'rows') r where r->>'user_id'=u5)='1';
  assert (select r#>>'{activity,played}' from jsonb_array_elements(d->'rows') r where r->>'user_id'=u8)='0',
    'a daily challenge alone is activity without a campaign attempt';

  -- Seven live days reach the player of yesterday; the option off lists everybody again.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-7,today,p_active=>true,p_live=>true);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert ids @> array[u3,u5,u7,u8] and not ids @> array[u6];
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_active=>false,p_live=>true);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert ids @> array[u3,u5,u7,u8];
  assert (select r#>>'{activity,played}' from jsonb_array_elements(d->'rows') r where r->>'user_id'=u3)='0';

  -- Chosen dates stay whole Paris days: today's play is not in yesterday.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_active=>true,p_live=>false);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert ids @> array[u3];
  assert (ids @> array[u5])=yesterday5, 'closed day: '||ids::text;

  -- The internal filter of the Premium tab and a direct target are unchanged.
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_internal=>true,p_active=>true,p_live=>true);
  select array_agg(r->>'user_id') into ids from jsonb_array_elements(d->'rows') r;
  assert ids @> array[u6];
  d:=public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_target=>u6::uuid,p_active=>true,p_live=>true);
  assert d#>>'{rows,0,user_id}'=u6 and d#>>'{rows,0,activity,played}'='1';

  begin
    perform public.lumen_admin_cockpit_players(auth.uid(),today-1,today,p_active=>null);
    raise exception 'a null option was accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
