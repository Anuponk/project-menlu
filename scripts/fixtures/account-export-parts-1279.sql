-- Disposable PostgreSQL only; synthetic accounts. #1279: the account-rights export of
-- a very large account, in parts, complete and never truncated.
insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000127901'),
 ('00000000-0000-0000-0000-000000127902')
on conflict do nothing;
-- A large account: more rows than the single export accepts.
insert into lumen.feedback(user_id,anonymous_id,message)
select '00000000-0000-0000-0000-000000127901',null,'large account feedback '||g from generate_series(1,12050) g;
-- A small account, for the equivalence with the single export.
insert into lumen.feedback(user_id,anonymous_id,message)
select '00000000-0000-0000-0000-000000127902',null,'small account feedback '||g from generate_series(1,23) g;

begin isolation level repeatable read read only;
do $$
declare
 big constant uuid:='00000000-0000-0000-0000-000000127901';
 small constant uuid:='00000000-0000-0000-0000-000000127902';
 part jsonb; first jsonb; merged jsonb:='{}'; single jsonb; name text; i integer; parts integer;
 role_name text;
begin
 -- The single export stops (never truncates) …
 begin
  perform lumen_privacy.export_account(big,array[]::text[]);
  raise exception 'Single export accepted a too large account';
 exception when program_limit_exceeded then null; end;
 -- … the parts carry everything, from one snapshot.
 first:=lumen_privacy.export_account_part(big,array[]::text[],0);
 parts:=(first->>'parts')::integer;
 assert parts=2,'two parts of 10,000 rows: '||parts;
 assert (first->'counts'->>'lumen.feedback')::integer=12050;
 for i in 0..parts-1 loop
  part:=lumen_privacy.export_account_part(big,array[]::text[],i);
  assert part->>'snapshot'=first->>'snapshot' and part->>'capturedAt'=first->>'capturedAt','same snapshot';
  assert part->'counts'=first->'counts','same manifest';
  assert (select coalesce(sum(jsonb_array_length(v)),0) from jsonb_each(part->'tables') t(k,v))<=10000,'bounded part';
  for name in select jsonb_object_keys(part->'tables') loop
   merged:=jsonb_set(merged,array[name],coalesce(merged->name,'[]')||(part->'tables'->name));
  end loop;
 end loop;
 assert jsonb_array_length(merged->'lumen.feedback')=12050,'every row exported';
 assert (select count(distinct v->>'message') from jsonb_array_elements(merged->'lumen.feedback') v)=12050,'no row twice';
 assert (select sum(jsonb_array_length(v)) from jsonb_each(merged) t(k,v))=(first->>'rows')::bigint,'manifest total';
 -- A part past the end, or a bad bound, is refused.
 begin
  perform lumen_privacy.export_account_part(big,array[]::text[],2);
  raise exception 'Part past the end accepted';
 exception when invalid_parameter_value then null; end;
 begin
  perform lumen_privacy.export_account_part(big,array[]::text[],0,0);
  raise exception 'Zero rows per part accepted';
 exception when invalid_parameter_value then null; end;
 -- Equivalence: in parts of 7 rows, a small account gives exactly the single export.
 single:=lumen_privacy.export_account(small,array[]::text[]);
 merged:='{}';
 first:=lumen_privacy.export_account_part(small,array[]::text[],0,7);
 assert (first->>'parts')::integer=ceil((first->>'rows')::numeric/7),'parts of 7';
 for i in 0..(first->>'parts')::integer-1 loop
  part:=lumen_privacy.export_account_part(small,array[]::text[],i,7);
  for name in select jsonb_object_keys(part->'tables') loop
   merged:=jsonb_set(merged,array[name],coalesce(merged->name,'[]')||(part->'tables'->name));
  end loop;
 end loop;
 for name in select jsonb_object_keys(single->'tables') loop
  assert coalesce(merged->name,'[]')=single->'tables'->name,'same rows and order: '||name;
 end loop;
 assert single->'erasureBarrier'=first->'erasureBarrier';
 -- Operator session only.
 foreach role_name in array array['anon','authenticated','service_role'] loop
  assert not has_function_privilege(role_name,'lumen_privacy.export_account_part(uuid,text[],integer,integer)','EXECUTE'),role_name;
 end loop;
end $$;
rollback;

-- Outside a stable read-only transaction, the parts are refused like the single export.
do $$begin
 perform lumen_privacy.export_account_part('00000000-0000-0000-0000-000000127902',array[]::text[],0);
 raise exception 'Export part outside a read-only snapshot accepted';
exception when invalid_transaction_state then null;
end $$;
delete from lumen.feedback where user_id in ('00000000-0000-0000-0000-000000127901','00000000-0000-0000-0000-000000127902');
do $$begin raise notice 'account export in parts (#1279): 12,050 rows in two parts from one snapshot, small account identical to the single export, operator only'; end $$;
