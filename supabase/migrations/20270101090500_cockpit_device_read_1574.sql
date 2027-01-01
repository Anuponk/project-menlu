-- #1574: administration read only, after device observations.
begin;
create or replace function lumen_cockpit.device_summary(p_user uuid)
returns jsonb language sql stable set search_path='' as $$
 with observations as (
  select h.* from lumen_commands.outbox_health h where h.user_id=p_user
   or h.user_id in (select g.guest from lumen_commands.guest_merges g where g.account=p_user)
 ), latest as (
  select observed_device,device_observed_at from observations where device_observed_at is not null
   order by device_observed_at desc,client_id limit 1
 )
 select jsonb_build_object('computer',exists(select 1 from observations where computer_seen_at>=now()-interval '30 days'),
  'mobile',exists(select 1 from observations where mobile_seen_at>=now()-interval '30 days'),
  'computerAt',(select max(computer_seen_at) from observations),'mobileAt',(select max(mobile_seen_at) from observations),
  'firstArrival',(select jsonb_build_object('platform',a.platform,'at',a.arrived_at) from lumen_commands.acquisition_sources a where a.identity=p_user),
  'last',(select observed_device from latest),'at',(select device_observed_at from latest),
  'stale',coalesce((select device_observed_at<now()-interval '30 days' from latest),false))
$$;
revoke all on function lumen_cockpit.device_summary(uuid) from public,anon,authenticated,service_role;

-- Preserve all existing cockpit behavior, including the latest max quest/last attempt patches.
do $patch$
declare
 sig constant regprocedure := 'lumen_cockpit.players(uuid,date,date,text,text,text,integer,uuid,boolean,boolean,boolean)'::regprocedure;
 d text; n text;
begin
 d:=replace(pg_get_functiondef(sig),E'\r','');
 if position('players-device-1574' in d)>0 then return; end if;
 n:=replace(d,'''everyone'',''temporary''','''everyone'',''temporary'',''computer''');
 if n=d then raise exception 'missing player plan'; end if;
 d:=n;
 n:=replace(d,'else p_plan in (''all'',''everyone'')','else p_plan in (''all'',''everyone'',''computer'')');
 if n=d then raise exception 'missing plan filter'; end if;
 d:=n;
 n:=replace(d,'select a.* from filtered a','select a.* from filtered a where p_plan<>''computer'' or (lumen_cockpit.device_summary(a.user_id)->>''computer'')::boolean');
 if n=d then raise exception 'missing pre-pagination filter'; end if;
 d:=n;
 n:=replace(d,'select a.*, facts.data as activity, facts.days,','select a.*, facts.data as activity, facts.days, lumen_cockpit.device_summary(a.user_id) as device, -- players-device-1574');
 if n=d then raise exception 'missing player details'; end if;
 execute n;
end $patch$;
notify pgrst,'reload schema';
commit;
