// Server contracts of chapters III to X (#1266): quest rules, allowlist, ranking groups
// and designed ranking targets of the published expansion quests, as one compact SQL
// block. The identities are regular (expansion-cNN-pNN-kNN-qNN) and so are the rewards
// (stars by position, one bonus every sixth ordinal): the block builds the rows with
// generate_series instead of listing them, then proves inside the migration that what
// it built is exactly what the game expects (an MD5 over every row, computed here).
// Never connects.
//   --print                       the block for the published catalogue
//   --parity                      disposable PostgreSQL: every row compared after the block
//   --write <migration>           writes it between the markers of that migration
//   --check [--migrations <dir>]  the migrations hold exactly that block, or none while
//                                 no expansion chapter is published
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { questRewardDefinition } from '../src/campaign/quest-rewards.js';

export const START = '-- BEGIN EXPANSION CONTRACTS';
export const END = '-- END EXPANSION CONTRACTS';
export const EXPANSION_QUEST = /^expansion-c(\d\d)-p(\d\d)-k(\d\d)-q(\d\d)$/;
const SQL_QUEST = "'^expansion-c[0-9]{2}-p[0-9]{2}-k[0-9]{2}-q[0-9]{2}$'";
const PER_CHAPTER = 1000;

// The same designed target as scripts/ranking-reference-fixtures.mjs.
const target = (quest) =>
  Math.max(
    30,
    Math.min(
      3600,
      Math.round(
        20 + quest.size * 5 + (quest.logical?.score ?? quest.difficulty?.score ?? 40) * 0.5,
      ),
    ),
  );

// What the SQL block rebuilds for one quest, from its ordinal and its place alone.
function regular(ordinal, place, id) {
  let bonus = null;
  if (ordinal % 6 === 0) {
    const num = ordinal / 6,
      type = ((num - 1) % 3) + 1,
      seconds = type === 1 ? 55 + Math.floor((num - 1) / 4) * 10 : null;
    bonus = {
      id: 'quest-bonus:' + id,
      num,
      type,
      noAuto: type === 1,
      title: type === 1 ? '⚡ Défi Éclair' : type === 2 ? '🧠 Défi Esprit clair' : '✦ Défi céleste',
      seconds,
      copy:
        type === 1
          ? 'Accomplis cette quête en moins de ' + seconds + ' s. · Marquage auto interdite.'
          : type === 2
            ? 'Accomplis cette quête sans indice.'
            : 'Accomplis cette quête et gagne le bonus céleste.',
    };
  }
  return { stars: place === 10 ? 3 : place === 5 ? 2 : 1, bonus };
}

// One row per expansion quest of the list, in ordinal order. Throws when a quest does
// not follow the rule the SQL block relies on: the block is then not the right tool.
export function expansionContractRows(quests = canonicalQuestList()) {
  const rows = [];
  const firstOrdinal = new Map();
  for (const quest of quests) {
    const match = EXPANSION_QUEST.exec(quest.id);
    if (!match) continue;
    const [chapter, pack, constellation, place] = match.slice(1).map(Number);
    if (!firstOrdinal.has(chapter)) firstOrdinal.set(chapter, quest.ordinal);
    const index = (pack - 1) * 100 + (constellation - 1) * 10 + (place - 1);
    assert.equal(quest.ordinal, firstOrdinal.get(chapter) + index, quest.id + ': ordinal');
    assert.equal(quest.legacyIndex, null, quest.id + ': no historical index');
    assert.equal(quest.constellationId, quest.id.slice(0, 21), quest.id + ': constellation');
    assert.equal(quest.packId, quest.id.slice(0, 17), quest.id + ': adventure');
    const reward = questRewardDefinition(quest);
    assert.deepEqual(
      { stars: reward.stars, bonus: reward.bonus ? { ...reward.bonus } : null },
      regular(quest.ordinal, place, quest.id),
      quest.id + ': reward',
    );
    rows.push({
      questId: quest.id,
      chapter,
      index,
      ordinal: quest.ordinal,
      stars: reward.stars,
      bonus: reward.bonus,
      target: target(quest),
      constellationId: quest.constellationId,
      adventureId: quest.packId,
    });
  }
  const chapters = [...firstOrdinal.keys()];
  for (const chapter of chapters) {
    const own = rows.filter((row) => row.chapter === chapter);
    assert.equal(own.length, PER_CHAPTER, 'chapter ' + chapter + ': 1,000 quests');
    assert.deepEqual(
      own.map((row) => row.index),
      Array.from({ length: PER_CHAPTER }, (_, index) => index),
      'chapter ' + chapter + ': play order',
    );
  }
  return rows;
}

// One line per quest; the migration builds the same text from what it inserted.
const line = (row) =>
  [
    row.questId,
    row.ordinal,
    row.stars,
    row.bonus?.id ?? '',
    row.bonus?.num ?? '',
    row.bonus?.type ?? '',
    row.bonus ? String(row.bonus.noAuto) : '',
    row.bonus?.seconds ?? '',
    row.bonus?.title ?? '',
    row.bonus?.copy ?? '',
    row.target,
    row.constellationId,
    row.adventureId,
  ].join('|');
export const expansionContractDigest = (rows) =>
  createHash('md5').update(rows.map(line).join('\n'), 'utf8').digest('hex');

export function expansionContractSql(rows) {
  if (!rows.length) return '';
  const chapters = [...new Set(rows.map((row) => row.chapter))];
  const of = (chapter) => rows.filter((row) => row.chapter === chapter);
  const chapterValues = chapters
    .map((chapter) => {
      const own = of(chapter);
      return ` (${chapter},${own[0].ordinal},'{${own.map((row) => row.target).join(',')}}'::integer[])`;
    })
    .join(',\n');
  return `${START}
-- Generated by scripts/expansion-server-contract.mjs (--check). Chapters ${chapters.join(', ')}:
-- ${rows.length} quests, ordinals ${rows[0].ordinal} to ${rows.at(-1).ordinal}. Do not edit by hand.
do $expansion$
declare
 expected constant text:='${expansionContractDigest(rows)}';
 found text;
begin
 create temporary table expansion_contract_chapters(chapter integer primary key,first_ordinal integer not null,targets integer[] not null) on commit drop;
 insert into expansion_contract_chapters values
${chapterValues};
 insert into lumen_commands.quest_rules(quest_id,legacy_index,rules,ranking_reference_seconds)
 select q.id,null,
  jsonb_build_object('questId',q.id,'ordinal',q.ordinal,'legacyIndex',null,
   'stars',case q.place when 10 then 3 when 5 then 2 else 1 end,
   'bonus',case when q.ordinal%6=0 then jsonb_build_object('id','quest-bonus:'||q.id,'num',q.ordinal/6,'type',b.kind,'noAuto',b.kind=1,
    'title',case b.kind when 1 then '⚡ Défi Éclair' when 2 then '🧠 Défi Esprit clair' else '✦ Défi céleste' end,
    'seconds',case when b.kind=1 then b.seconds end,
    'copy',case b.kind when 1 then 'Accomplis cette quête en moins de '||b.seconds||' s. · Marquage auto interdite.'
     when 2 then 'Accomplis cette quête sans indice.' else 'Accomplis cette quête et gagne le bonus céleste.' end) end),
  q.target
 from (select format('expansion-c%s-p%s-k%s-q%s',lpad(c.chapter::text,2,'0'),lpad(p::text,2,'0'),lpad(k::text,2,'0'),lpad(n::text,2,'0')) as id,
   c.first_ordinal+(p-1)*100+(k-1)*10+(n-1) as ordinal,n as place,c.targets[(p-1)*100+(k-1)*10+n] as target
  from expansion_contract_chapters c,generate_series(1,10) p,generate_series(1,10) k,generate_series(1,10) n) q
 cross join lateral (select ((q.ordinal/6-1)%3)+1 as kind,55+((q.ordinal/6-1)/4)*10 as seconds) b
 -- A second run keeps the rows already there; the digest below still checks every one.
 on conflict (quest_id) do nothing;
 insert into lumen.canonical_quest_allowlist
  select quest_id from lumen_commands.quest_rules where quest_id ~ ${SQL_QUEST} on conflict do nothing;
 insert into lumen_commands.ranking_groups(quest_id,constellation_id,adventure_id)
  select quest_id,left(quest_id,21),left(quest_id,17) from lumen_commands.quest_rules where quest_id ~ ${SQL_QUEST}
  on conflict (quest_id) do update set constellation_id=excluded.constellation_id,adventure_id=excluded.adventure_id;
 select md5(string_agg(concat_ws('|',r.quest_id,r.rules->>'ordinal',r.rules->>'stars',
   coalesce(r.rules->'bonus'->>'id',''),coalesce(r.rules->'bonus'->>'num',''),coalesce(r.rules->'bonus'->>'type',''),
   coalesce(r.rules->'bonus'->>'noAuto',''),coalesce(r.rules->'bonus'->>'seconds',''),coalesce(r.rules->'bonus'->>'title',''),
   coalesce(r.rules->'bonus'->>'copy',''),r.ranking_reference_seconds::text,g.constellation_id,g.adventure_id),
   E'\\n' order by (r.rules->>'ordinal')::integer)) into found
  from lumen_commands.quest_rules r join lumen_commands.ranking_groups g using(quest_id)
  join lumen.canonical_quest_allowlist a using(quest_id)
  where r.quest_id ~ ${SQL_QUEST};
 if found is distinct from expected then raise exception 'expansion contracts differ from the catalogue: %',found;end if;
 if (select count(*) from lumen_commands.quest_rules where quest_id ~ ${SQL_QUEST})<>${rows.length} then
  raise exception 'expansion contracts: unexpected number of quests';end if;
 if exists(select 1 from lumen_commands.quest_rules r where r.quest_id ~ ${SQL_QUEST} and (r.legacy_index is not null
   or r.rules->'legacyIndex'<>'null'::jsonb or r.rules->>'questId'<>r.quest_id or r.grid_revision<>0
   or (select array_agg(k order by k) from jsonb_object_keys(r.rules) k)<>array['bonus','legacyIndex','ordinal','questId','stars']
   or (r.rules->'bonus'<>'null'::jsonb and (select array_agg(k order by k) from jsonb_object_keys(r.rules->'bonus') k)
    <>array['copy','id','noAuto','num','seconds','title','type']))) then
  raise exception 'expansion contracts: unexpected rule shape';end if;
end $expansion$;
${END}`;
}

// Disposable PostgreSQL only: after the block, every row equals what the game expects,
// compared value by value and independently of the digest of the block.
export function expansionContractParitySql(rows) {
  const expected = rows.map((row) => ({
    q: row.questId,
    r: {
      questId: row.questId,
      ordinal: row.ordinal,
      legacyIndex: null,
      stars: row.stars,
      bonus: row.bonus,
    },
    t: row.target,
    c: row.constellationId,
    a: row.adventureId,
  }));
  return `-- Disposable only. Generated by scripts/expansion-server-contract.mjs --parity.
do $parity$
declare expected constant jsonb:='${JSON.stringify(expected).replaceAll("'", "''")}'::jsonb;
 matched integer;
begin
 select count(*) into matched from jsonb_array_elements(expected) e
  join lumen_commands.quest_rules r on r.quest_id=e->>'q'
  join lumen_commands.ranking_groups g on g.quest_id=r.quest_id
  join lumen.canonical_quest_allowlist a on a.quest_id=r.quest_id
  where r.rules=e->'r' and r.legacy_index is null and r.grid_revision=0
   and r.ranking_reference_seconds=(e->>'t')::integer
   and g.constellation_id=e->>'c' and g.adventure_id=e->>'a';
 assert matched=${rows.length},'expansion contract parity: '||matched||' of ${rows.length} rows match';
 assert (select count(*) from lumen_commands.quest_rules where quest_id like 'expansion-%')=${rows.length},'no other expansion rule';
 assert (select count(*) from lumen_commands.ranking_groups where quest_id like 'expansion-%')=${rows.length},'no other expansion group';
 assert (select count(*) from lumen.canonical_quest_allowlist where quest_id like 'expansion-%')=${rows.length},'no other expansion allowlist entry';
end $parity$;
`;
}

function migrationBlocks(directory) {
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => fs.readFileSync(directory + '/' + file, 'utf8').replace(/\r\n/g, '\n'))
    .filter((source) => source.includes(START))
    .map((source) => source.slice(source.indexOf(START), source.indexOf(END) + END.length));
}

// The message of what is wrong, or null.
export function expansionContractIssue(rows, directory = 'supabase/migrations') {
  const blocks = migrationBlocks(directory);
  if (!rows.length)
    return blocks.length
      ? 'a migration holds expansion contracts while no chapter is published'
      : null;
  if (blocks.length !== 1)
    return 'the published expansion needs exactly one contracts block, found ' + blocks.length;
  return blocks[0] === expansionContractSql(rows)
    ? null
    : 'the contracts block differs from the published catalogue: run --write';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const rows = expansionContractRows();
  const argument = (name) => {
    const index = process.argv.indexOf(name);
    return index < 0 ? null : process.argv[index + 1];
  };
  if (process.argv.includes('--print')) process.stdout.write(expansionContractSql(rows) + '\n');
  else if (process.argv.includes('--parity'))
    process.stdout.write(expansionContractParitySql(rows));
  else if (process.argv.includes('--write')) {
    const migration = argument('--write');
    assert.match(
      migration || '',
      /^supabase\/migrations\/\d+_[a-z0-9_]+\.sql$/,
      'Pass the migration path',
    );
    assert.ok(rows.length, 'No expansion chapter is published');
    const source = fs.readFileSync(migration, 'utf8');
    assert.ok(
      source.includes(START) && source.includes(END),
      'The migration has no contracts markers',
    );
    fs.writeFileSync(
      migration,
      source.slice(0, source.indexOf(START)) +
        expansionContractSql(rows) +
        source.slice(source.indexOf(END) + END.length),
    );
    console.log(`Wrote the contracts of ${rows.length} expansion quests`);
  } else if (process.argv.includes('--check')) {
    const issue = expansionContractIssue(rows, argument('--migrations') ?? 'supabase/migrations');
    assert.equal(issue, null, issue ?? '');
    console.log(
      rows.length
        ? `${rows.length} expansion quest contracts match the published catalogue`
        : 'No expansion chapter is published: no expansion contract expected',
    );
  } else
    throw Error(
      'Usage: expansion-server-contract.mjs --print | --parity | --write <migration> | --check',
    );
}
