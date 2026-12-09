-- #1266 · Grouped opening of chapters III to X (80 adventures, 800 constellations,
-- 8,000 quests), included in Premium: no store product, no price, no commercial rule
-- changed. Additive and compatible: it adds rows and widens one limit; no player row
-- is read, rewritten or backfilled, and nothing that exists is removed.
--   1. catalogue origin 6: a profile created from now on belongs to the cohort of the
--      9,880-quest catalogue; origins 1 to 5 stay valid and unchanged;
--   2. profile ceiling 2 MiB -> 8 MiB, on the table and in every profile-writing
--      function (same method as 20261204150000). A profile that finished the 9,880
--      quests measures about 5.2 MB as JSONB text with official times (6,880 quests
--      measured: 3,603,926 bytes); real profiles are about a fifth larger. Support
--      captures (validate_support) and the storage gauge (record_outbox_health) keep
--      their own bounds;
--   3. the server contracts of the 8,000 quests (rules, allowlist, ranking groups and
--      designed ranking targets) in one compact block generated from the published
--      catalogue by scripts/expansion-server-contract.mjs, which checks its digest.
-- Rollback: delete the rows whose quest_id starts with 'expansion-' from
-- ranking_groups, canonical_quest_allowlist and quest_rules (only while no victory
-- refers to them), restore the origin guard of 20261204190000 and the 2 MiB ceiling
-- (same statements with the previous numbers, once no stored profile is larger).
-- Idempotent, in one transaction: a second run changes nothing (existing contracts are
-- kept and checked against the digest again).
begin;

-- Catalogue cohort metadata only. No player backfill or reward mutation.
-- catalogue-origin-current: 6
-- Revision IDs refer to immutable content/catalogue/access-origins.json.
create or replace function lumen.protect_catalogue_origin()
returns trigger language plpgsql security invoker set search_path='' as $$
declare origin jsonb; expected_origin jsonb;
begin
 origin:=new.payload->'catalogueOrigin';
 if tg_op='INSERT' and origin is null and
    not exists(select 1 from jsonb_each(coalesce(new.payload->'solved','{}')) e where e.value not in ('false','0','null')) and
    not exists(select 1 from jsonb_each(coalesce(new.payload->'canonicalQuestState','{}')) e where e.value->'solved'='true') then
  new.payload:=jsonb_set(new.payload,'{catalogueOrigin}','6');origin:='6';
 end if;
 if origin is not null and origin not in ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb,'5'::jsonb,'6'::jsonb) then
  raise exception 'Unsupported catalogue origin' using errcode='22023';
 end if;
 if tg_op='UPDATE' then
  expected_origin:=old.payload->'catalogueOrigin';
  if expected_origin is null and origin is null and
     not exists(select 1 from jsonb_each(coalesce(old.payload->'solved','{}')) e where e.value not in ('false','0','null')) and
     not exists(select 1 from jsonb_each(coalesce(old.payload->'canonicalQuestState','{}')) e where e.value->'solved'='true') then
   new.payload:=jsonb_set(new.payload,'{catalogueOrigin}','6');origin:='6';
  end if;
  if expected_origin is not null and origin is distinct from expected_origin then
   raise exception 'Catalogue origin cannot be erased or rewritten' using errcode='23514';
  end if;
  if expected_origin is null and origin is not null then
   expected_origin:=case when
    exists(select 1 from jsonb_each(coalesce(old.payload->'solved','{}')) e where e.value not in ('false','0','null')) or
    exists(select 1 from jsonb_each(coalesce(old.payload->'canonicalQuestState','{}')) e where e.value->'solved'='true')
    then '1'::jsonb else '6'::jsonb end;
   if origin is distinct from expected_origin then
    raise exception 'Catalogue origin disagrees with existing cohort' using errcode='23514';
   end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function lumen.protect_catalogue_origin() from public,anon,authenticated;

-- Profile size ceiling: 8 MiB (table constraint and functions; bodies, owners, grants,
-- SECURITY settings and search_path kept).
alter table lumen.profile_snapshots drop constraint if exists profile_snapshots_payload_check;
alter table lumen.profile_snapshots add constraint profile_snapshots_payload_check
 check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 8388608) not valid;
alter table lumen.profile_snapshots validate constraint profile_snapshots_payload_check;

do $$
declare f record;changed integer:=0;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f' and p.prosrc like '%2097152%'
   and p.proname not in ('validate_support','record_outbox_health')
 loop
  execute replace(pg_get_functiondef(f.oid),'2097152','8388608');changed:=changed+1;
 end loop;
 raise notice 'profile size limit raised in % function(s)',changed;
 if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f' and p.prosrc like '%8388608%'
   and p.proname not in ('validate_support','record_outbox_health'))
 then raise exception 'no profile-writing function holds the 8 MiB ceiling';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','lumen_commands') and p.prokind='f'
   and (p.prosrc like '%2097152%' or p.prosrc like '%1048576%' or p.prosrc like '%524288%')
   and p.proname not in ('validate_support','record_outbox_health'))
 then raise exception 'profile size limit not fully raised';end if;
end $$;

-- BEGIN EXPANSION CONTRACTS
-- END EXPANSION CONTRACTS
commit;
