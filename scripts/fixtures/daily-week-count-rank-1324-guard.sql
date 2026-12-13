-- #1324 : préparation du contrôle « une semaine figée garde sa règle ». La date est
-- remise au lundi 14 décembre et la semaine du 7 est marquée figée ; la migration
-- rejouée ensuite ne doit pas avancer la date. L'étape CI retire la marque après.
begin;
create or replace function lumen_commands.daily_week_count_start() returns date
language sql immutable set search_path='' as $$select date '2026-12-14'$$;
insert into lumen_commands.daily_week_chrono_finalized(monday) values(date '2026-12-07') on conflict do nothing;
commit;
