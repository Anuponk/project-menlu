// Server contracts of chapters III to X (#1266): the compact block of
// scripts/expansion-server-contract.mjs. With the switch closed there is nothing to
// publish and no migration may hold a block; the second half runs this file again under
// the preview loader, with every staged chapter that has audited grids as published.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  END,
  EXPANSION_QUEST,
  START,
  expansionContractDigest,
  expansionContractIssue,
  expansionContractParitySql,
  expansionContractRows,
  expansionContractSql,
} from './expansion-server-contract.mjs';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const preview = ['--import', './scripts/expansion-published-loader.mjs'];
function migrations(files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-contracts-'));
  for (const [name, source] of Object.entries(files))
    fs.writeFileSync(path.join(directory, name), source);
  return directory;
}

if (!process.env.LUMEN_EXPANSION_PREVIEW) {
  test('the migrations hold the contracts of the published chapters: none while the switch is closed, one exact block once it is open', () => {
    const rows = expansionContractRows();
    const open = JSON.parse(
      fs.readFileSync(path.join(root, 'content/catalogue/expansion-publication.json'), 'utf8'),
    ).chapters.length;
    const early = migrations({ '20270101000000_early.sql': `begin;\n${START}\n${END}\ncommit;\n` });
    if (!open) {
      assert.equal(rows.length, 0);
      assert.equal(expansionContractSql(rows), '');
      assert.equal(expansionContractIssue(rows, path.join(root, 'supabase/migrations')), null);
      assert.match(expansionContractIssue(rows, early), /no chapter is published/);
      return;
    }
    // The grouped opening: the 8,000 quests of chapters III to X, in one block.
    assert.equal(rows.length, 8000);
    assert.equal(expansionContractIssue(rows, path.join(root, 'supabase/migrations')), null);
    assert.match(expansionContractIssue(rows, early), /differs from the published catalogue/);
  });

  test('the same checks with the staged chapters seen as published', () => {
    const ready = [];
    for (const number of [3, 4, 5, 6, 7, 8, 9, 10]) {
      const file = 'chapter-' + String(number).padStart(2, '0') + '-grids.json';
      if (!fs.existsSync(path.join(root, 'content/generated/expansion', file))) break;
      ready.push(number);
    }
    assert.ok(ready.length, 'at least one staged chapter has grids');
    const env = { ...process.env, LUMEN_EXPANSION_PREVIEW: ready.join(',') };
    const run = spawnSync(process.execPath, [...preview, fileURLToPath(import.meta.url)], {
      cwd: root,
      env,
      encoding: 'utf8',
    });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    // The literal generators stop at Chapter II and still match the earlier migrations.
    for (const script of ['quest-command-fixtures.mjs', 'ranking-groups-fixtures.mjs']) {
      const check = spawnSync(process.execPath, [...preview, 'scripts/' + script, '--check'], {
        cwd: root,
        env,
        encoding: 'utf8',
      });
      assert.equal(check.status, 0, script + ': ' + check.stderr);
      assert.match(check.stdout, /^1880 /, script);
    }
    const targets = spawnSync(
      process.execPath,
      [...preview, 'scripts/ranking-reference-fixtures.mjs'],
      { cwd: root, env, encoding: 'utf8' },
    );
    assert.equal(targets.status, 0);
    assert.ok(!targets.stdout.includes('expansion-c'), 'no expansion target in the literal update');
  });
} else {
  const quests = canonicalQuestList();
  const rows = expansionContractRows(quests);
  const chapters = process.env.LUMEN_EXPANSION_PREVIEW.split(',').map(Number);

  test('one regular row per published quest, in play order', () => {
    assert.equal(rows.length, chapters.length * 1000);
    assert.deepEqual([...new Set(rows.map((row) => row.chapter))], chapters);
    assert.equal(rows[0].questId, 'expansion-c03-p01-k01-q01');
    assert.equal(rows[0].ordinal, 1881, 'right after the 1,880 quests of chapters I and II');
    rows.forEach((row, index) => assert.equal(row.ordinal, 1881 + index));
    assert.ok(rows.every((row) => EXPANSION_QUEST.test(row.questId)));
    assert.ok(rows.every((row) => row.target >= 30 && row.target <= 3600));
    assert.equal(new Set(rows.map((row) => row.constellationId)).size, chapters.length * 100);
    assert.equal(new Set(rows.map((row) => row.adventureId)).size, chapters.length * 10);
    // Three stars on the tenth quest of a constellation, two on the fifth.
    const stars = (value) => rows.filter((row) => row.stars === value).length;
    assert.deepEqual(
      [stars(1), stars(2), stars(3)].map((n) => n / chapters.length),
      [800, 100, 100],
    );
    const bonus = rows.filter((row) => row.bonus);
    assert.ok(
      bonus.every((row) => row.ordinal % 6 === 0 && row.bonus.id === 'quest-bonus:' + row.questId),
    );
    assert.equal(bonus.length, rows.filter((row) => row.ordinal % 6 === 0).length);
  });

  test('a quest that leaves the rule is refused instead of being published wrongly', () => {
    const change = (edit) =>
      quests.map((quest) => (quest.id === 'expansion-c03-p01-k01-q05' ? edit(quest) : quest));
    assert.throws(
      () => expansionContractRows(change((q) => ({ ...q, rewards: { stars: 3, bonus: null } }))),
      /reward/,
    );
    assert.throws(
      () => expansionContractRows(change((q) => ({ ...q, ordinal: 99999 }))),
      /ordinal/,
    );
    assert.throws(
      () => expansionContractRows(change((q) => ({ ...q, packId: 'expansion-c03-p02' }))),
      /adventure/,
    );
    assert.throws(
      () => expansionContractRows(quests.filter((q) => q.id !== 'expansion-c03-p10-k10-q10')),
      /1,000 quests/,
    );
  });

  test('the block is deterministic and carries the digest of every row', () => {
    const sql = expansionContractSql(rows);
    assert.equal(sql, expansionContractSql(expansionContractRows(canonicalQuestList())));
    assert.ok(sql.startsWith(START) && sql.endsWith(END));
    const digest = expansionContractDigest(rows);
    assert.match(digest, /^[0-9a-f]{32}$/);
    assert.ok(sql.includes(`expected constant text:='${digest}'`));
    // One value changed anywhere changes the digest.
    for (const edit of [
      (row) => ({ ...row, target: row.target + 1 }),
      (row) => ({ ...row, stars: row.stars + 1 }),
      (row) => ({ ...row, adventureId: row.adventureId + 'x' }),
    ])
      assert.notEqual(expansionContractDigest([edit(rows[0]), ...rows.slice(1)]), digest);
    // Compact: no quest is listed, the block builds them.
    assert.ok(!sql.includes('expansion-c03-p01-k01-q01'));
    assert.ok(sql.length < 8000 * chapters.length, sql.length + ' bytes');
    assert.ok(
      !/insert into lumen_commands\.quest_rules values \('/.test(sql),
      'not a literal rule',
    );
    const parity = expansionContractParitySql(rows);
    assert.ok(parity.includes('expansion-c03-p01-k01-q01'));
    assert.ok(parity.startsWith('-- Disposable only.'));
  });

  test('the migrations must hold exactly that block once the chapters are published', () => {
    const sql = expansionContractSql(rows);
    // Before the opening no migration holds a block; after it, the opening migration holds
    // the block of the eight chapters, which only a preview of all eight matches.
    const directory = path.join(root, 'supabase/migrations');
    const held = fs
      .readdirSync(directory)
      .some((name) => fs.readFileSync(path.join(directory, name), 'utf8').includes(START));
    const issue = expansionContractIssue(rows, directory);
    if (!held) assert.match(issue, /exactly one contracts block, found 0/);
    else if (chapters.length === 8) assert.equal(issue, null);
    else assert.match(issue, /differs from the published catalogue/);
    const wrap = (block) => `begin;\n${block}\ncommit;\n`;
    assert.equal(
      expansionContractIssue(rows, migrations({ '20270101000000_a.sql': wrap(sql) })),
      null,
    );
    assert.match(
      expansionContractIssue(
        rows,
        migrations({ '20270101000000_a.sql': wrap(sql.replace('when 5 then 2', 'when 4 then 2')) }),
      ),
      /differs from the published catalogue/,
    );
    assert.match(
      expansionContractIssue(
        rows,
        migrations({ '20270101000000_a.sql': wrap(sql), '20270102000000_b.sql': wrap(sql) }),
      ),
      /found 2/,
    );
  });
}
