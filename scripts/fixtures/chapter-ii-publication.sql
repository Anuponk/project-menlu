-- #1175 · Disposable PostgreSQL only, after 20261204190000_chapter_ii_publication_1175.sql.
-- Synthetic values; no identity. Run with the generated fixtures of the stage:
--   node scripts/catalogue-origin-fixtures.mjs --catalogue-revision 5
--   node scripts/quest-command-fixtures.mjs --catalogue-revision 5 --new-only --fixture-prefix 52500000
do $$
declare fact jsonb:='{"quest":9999999,"metric":"pendingCanonical","value":1000000000000}';
 payload jsonb;refused boolean:=false;
 copy_of constant text:='select jsonb_build_object(''format'',1,''code'',''manual'',''version'',''unknown'',''events'',''[]''::jsonb,''copies'',
  (select jsonb_agg(jsonb_build_object(''source'',''local'',''facts'',(select jsonb_agg($1) from generate_series(1,$2)))) from generate_series(1,$3)))';
begin
 -- #1453: the total belongs to the catalogue (no hardcoded count); Chapter II keeps its own published size below.
 assert (select count(*) from lumen_commands.quest_rules)>(select count(*) from lumen_commands.quest_rules where quest_id like 'pack-imaginary-adventure-%'),'Chapter II adds to the earlier chapters';
 assert (select count(*) from lumen_commands.quest_rules where quest_id like 'pack-imaginary-adventure-%' and legacy_index is null)=1000,'Chapter II contracts';
 assert (select count(*) from lumen.canonical_quest_allowlist where quest_id like 'pack-imaginary-adventure-%')=1000,'Chapter II allowlist';
 assert (select count(distinct constellation_id) from lumen_commands.ranking_groups where adventure_id like 'imaginary-adventure-%')=100,'100 constellations grouped';
 assert (select count(distinct adventure_id) from lumen_commands.ranking_groups where adventure_id like 'imaginary-adventure-%')=10,'10 adventures grouped';
 assert not exists(select 1 from lumen_commands.adventure_packs where pack_id like 'imaginary-adventure-%'),'Chapter II is not a store pack';
 assert not exists(select 1 from lumen_commands.store_products where pack_id like 'imaginary-adventure-%'),'Chapter II has no product';
 -- Support capture: above the former 512 KiB ceiling and under 1 MiB is accepted.
 execute copy_of into payload using fact,5000,2;
 assert octet_length(payload::text) between 524289 and 1048576,'payload between the two ceilings: '||octet_length(payload::text);
 perform lumen_commands.validate_support(payload);
 -- Above 1 MiB is still refused, as are more than 6000 facts in a copy.
 execute copy_of into payload using fact,6000,3;
 assert octet_length(payload::text)>1048576;
 begin perform lumen_commands.validate_support(payload);exception when sqlstate '22023' then refused:=true;end;
 assert refused,'a capture above 1 MiB is refused';
 refused:=false;
 execute copy_of into payload using '{"quest":1,"metric":"solved","value":true}'::jsonb,6001,1;
 begin perform lumen_commands.validate_support(payload);exception when sqlstate '22023' then refused:=true;end;
 assert refused,'the per-copy fact cap is unchanged';
 assert (select pg_get_constraintdef(oid) from pg_constraint where conname='support_captures_bytes_check'
  and conrelid='lumen_commands.support_captures'::regclass) like '%1048576%','stored capture size';
end $$;
