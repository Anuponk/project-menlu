-- Profile size ceiling: 2 MiB, on the table as well as in every profile-writing function.
--
-- Found on 4 December 2026 (#1175): migration 20261115120000 raised the ceiling to 1 MiB
-- in the functions only. In production the CHECK of lumen.profile_snapshots.payload was
-- still 524288 bytes, so the real limit never moved, while the largest real profile had
-- reached 421523 bytes. A profile filled quest by quest measures about 399 KB at 880
-- quests and 909 KB at 1880 (JSONB text); real profiles are about a fifth larger.
-- 2 MiB keeps headroom over the whole catalogue, Chapter II included.
--
-- Additive: nothing is read, moved or rewritten. The constraint is replaced by a wider
-- one (every stored row already satisfies it); each function keeps its body, owner,
-- grants, SECURITY setting and search_path. Support captures (validate_support) and the
-- storage gauge (record_outbox_health, a number of kilobytes) keep their own bounds.
-- Idempotent. Rollback: the same statements with the previous numbers.
begin;
alter table lumen.profile_snapshots drop constraint if exists profile_snapshots_payload_check;
alter table lumen.profile_snapshots add constraint profile_snapshots_payload_check
 check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 2097152) not valid;
alter table lumen.profile_snapshots validate constraint profile_snapshots_payload_check;

do $$
declare f record;changed integer:=0;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f' and p.prosrc like '%1048576%'
   and p.proname not in ('validate_support','record_outbox_health')
 loop
  execute replace(pg_get_functiondef(f.oid),'1048576','2097152');changed:=changed+1;
 end loop;
 raise notice 'profile size limit raised in % function(s)',changed;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f'
   and (p.prosrc like '%1048576%' or p.prosrc like '%524288%')
   and p.proname not in ('validate_support','record_outbox_health'))
 then raise exception 'profile size limit not fully raised';end if;
end $$;
commit;
