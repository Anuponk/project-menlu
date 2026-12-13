-- #1324 : la règle « classé dès le premier défi » s'applique aussi à la semaine du
-- 7 au 13 décembre 2026, en cours et non figée lors de la décision du 13/12/2026.
-- La migration 20261213090000 avait installé le lundi suivant (14/12). Celle-ci avance
-- le début au lundi 7/12, sans jamais passer par-dessus une semaine déjà figée sous
-- l'ancienne règle : dans ce cas la date installée est conservée. Rejouable ; aucune
-- table modifiée, aucune ligne réécrite, aucun rang figé recalculé.
begin;

do $install$
declare start date;target date:=date '2026-12-07';
begin
 if to_regprocedure('lumen_commands.daily_week_count_start()') is null then
  raise exception 'daily_week_count_start is missing: apply 20261213090000_daily_week_count_rank_1324.sql first';
 end if;
 execute 'select lumen_commands.daily_week_count_start()' into start;
 if start>target and not exists(
  select 1 from lumen_commands.daily_week_chrono_finalized where monday>=target and monday<start) then
  execute format(
   'create or replace function lumen_commands.daily_week_count_start() returns date '
   'language sql immutable set search_path='''' as $body$select date %L$body$',target);
 end if;
end $install$;

-- La date est une constante immuable : un plan déjà préparé peut l'avoir repliée.
-- Redéfinir à l'identique la fonction qui la lit invalide ces plans.
create or replace function lumen_commands.daily_week_counted(p_monday date) returns boolean
language sql stable set search_path='' as $$select p_monday>=lumen_commands.daily_week_count_start()$$;

revoke all on function lumen_commands.daily_week_count_start(),lumen_commands.daily_week_counted(date)
 from public,anon,authenticated,service_role;

commit;
