-- #1370: a trigger on an exported table whose function lives in a schema the backup
-- does not export (the 6, 13 and 20 December failure). The restore check must fail.
create schema lumen_outside;
create function lumen_outside.touch() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger outside_touch before update on lumen.users for each row execute function lumen_outside.touch();
