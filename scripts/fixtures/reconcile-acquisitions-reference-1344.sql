-- #1344, disposable database only: keeps the reconciliation in place before the migration
-- under a reference name, so that the fixture compares the new function with the real
-- former one. The fixture drops it at its end.
do $$
declare definition text;
begin
 select pg_get_functiondef('lumen_commands.reconcile_acquisitions(uuid,jsonb,jsonb)'::regprocedure) into definition;
 if position('acquisitions-bounded-1344' in definition)>0 then raise exception 'the reference must be captured before the migration';end if;
 if position('FUNCTION lumen_commands.reconcile_acquisitions(' in definition)=0 then raise exception 'unexpected function header';end if;
 execute replace(definition,'FUNCTION lumen_commands.reconcile_acquisitions(','FUNCTION lumen_commands.reconcile_acquisitions_reference_1344(');
end $$;
