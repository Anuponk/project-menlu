// #1085 · « Mes 7 derniers jours »: the model (missing indicators are left out, an empty
// week is an invitation), the on-demand read, the cache, account isolation and wording.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { SEVEN_DAYS_CACHE_MS, createSevenDays, sevenDaysModel } from '../src/ui/seven-days.js';
import { locales } from '../src/ui/i18n.js';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const WEEK = { quests: 12, new_quests: 5, badges: 3, records: 2, dailies: 4, days: 4 };

test('the model keeps what the server gives and leaves the rest out', () => {
  assert.deepEqual(sevenDaysModel(null), { available: false });
  assert.deepEqual(sevenDaysModel({}), { available: false });
  const full = sevenDaysModel(WEEK);
  assert.equal(full.available, true);
  assert.deepEqual(
    full.rows.map((row) => [row.key, row.value]),
    [
      ['quests', 12],
      ['newQuests', 5],
      ['badges', 3],
      ['records', 2],
      ['dailies', 4],
    ],
  );
  assert.equal(full.days, 4);
  assert.equal(full.empty, false);
  // An indicator that is absent or unreadable is omitted, never shown as zero.
  const partial = sevenDaysModel({ quests: 2, badges: null, records: '3', dailies: -1, days: 9 });
  assert.deepEqual(
    partial.rows.map((row) => row.key),
    ['quests'],
  );
  assert.equal(partial.days, 7, 'never more than seven days');
  const idle = sevenDaysModel({
    quests: 0,
    new_quests: 0,
    badges: 0,
    records: 0,
    dailies: 0,
    days: 0,
  });
  assert.equal(idle.empty, true);
  assert.equal(sevenDaysModel({ quests: 0, days: 1 }).empty, false);
});

function fakeSection() {
  const make = (tag) => ({
    tag,
    className: '',
    textContent: '',
    children: [],
    attributes: {},
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    text() {
      return [this.textContent, ...this.children.map((child) => child.text())].join('|');
    },
  });
  const body = make('div');
  const listeners = {};
  const section = {
    open: false,
    querySelector: () => body,
    addEventListener: (type, run) => (listeners[type] = run),
    toggle(open) {
      this.open = open;
      return listeners.toggle();
    },
  };
  return { section, body, document: { createElement: make } };
}
const t = (key, values) => locales.fr.messages[key].replace('{count}', values?.count);

test('one read when the section opens, none before, none while it stays cached', async () => {
  const { section, body, document } = fakeSection();
  const calls = [];
  let clock = 1_000_000;
  const recap = createSevenDays({
    document,
    section,
    t,
    owner: () => 'a',
    now: () => clock,
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: WEEK };
    },
  });
  assert.equal(calls.length, 0, 'nothing is read before the player asks');
  await section.toggle(true);
  await recap.load();
  assert.deepEqual(calls, [['lumen_my_seven_days', { p_expected_user_id: 'a' }]]);
  const text = body.text();
  for (const expected of [
    'Quêtes terminées|12',
    'Nouvelles quêtes|5',
    'Badges gagnés|3',
    'Records personnels améliorés|2',
    'Défis du jour joués|4',
    'Jours joués|4 sur 7',
  ])
    assert.ok(text.includes(expected), expected + ' in ' + text);
  section.toggle(false);
  clock += SEVEN_DAYS_CACHE_MS - 1;
  await section.toggle(true);
  assert.equal(calls.length, 1, 'opened again soon after: no second read');
  section.toggle(false);
  clock += 2;
  await section.toggle(true);
  await recap.load();
  assert.equal(calls.length, 2, 'read again once the recap is old');
});

test('an empty week invites, an error says so, and neither invents a number', async () => {
  const empty = fakeSection();
  const idle = createSevenDays({
    document: empty.document,
    section: empty.section,
    t,
    owner: () => 'a',
    rpc: async () => ({
      data: { quests: 0, new_quests: 0, badges: 0, records: 0, dailies: 0, days: 0 },
    }),
  });
  empty.section.open = true;
  await idle.load();
  assert.equal(empty.body.text(), '|Une quête pour reprendre ?');
  for (const rpc of [
    async () => ({ error: { code: '42501' } }),
    async () => {
      throw Error('network');
    },
    async () => ({ data: null }),
  ]) {
    const failed = fakeSection();
    const recap = createSevenDays({ ...failed, t, owner: () => 'a', rpc });
    failed.section.open = true;
    await recap.load();
    assert.equal(failed.body.text(), '|Bilan indisponible pour le moment.');
    assert.doesNotMatch(failed.body.text(), /[0-9]/);
  }
});

test('a guest reads nothing, and an account never sees the previous one', async () => {
  const { section, body, document } = fakeSection();
  let owner = null;
  const calls = [];
  let release;
  const recap = createSevenDays({
    document,
    section,
    t,
    owner: () => owner,
    rpc: (name, args) => {
      calls.push(args.p_expected_user_id);
      return new Promise((resolve) => (release = resolve));
    },
  });
  section.open = true;
  await recap.load();
  assert.equal(calls.length, 0, 'no account: no read');
  assert.equal(section.open, false);
  owner = 'a';
  section.open = true;
  const first = recap.load();
  owner = 'b';
  recap.account('b');
  recap.account('b');
  release({ data: WEEK });
  await first;
  assert.equal(body.children.length, 0, "A's answer arrived after the change: not shown");
  assert.deepEqual(calls, ['a']);
  section.open = true;
  const second = recap.load();
  release({ data: { ...WEEK, quests: 1 } });
  await second;
  assert.deepEqual(calls, ['a', 'b'], 'B reads its own week, not a cached one');
  assert.ok(body.text().includes('Quêtes terminées|1'));
});

test('no streak, no comparison, no pop-up, no polling', () => {
  const source = read('src/ui/seven-days.js');
  assert.doesNotMatch(source, /setInterval|setTimeout|Notification|showModal|localStorage/);
  for (const locale of ['fr', 'en', 'es']) {
    const keys = Object.keys(locales.fr.messages).filter((key) => key.startsWith('sevenDays.'));
    assert.equal(keys.length, 12);
    for (const key of keys) {
      const text = locales[locale].messages[key];
      assert.ok(text, locale + ' ' + key);
      assert.doesNotMatch(
        text,
        /série|streak|racha|classement|rank|manqu|missed|perdu|lost|autres joueurs|other players/i,
        locale + ' ' + key,
      );
    }
  }
  const sql = read('supabase/migrations/20261204170000_seven_days_recap_1085.sql');
  assert.doesNotMatch(
    sql,
    /create table|alter table|insert into|update |delete from/i,
    'reads only',
  );
  assert.match(sql, /language plpgsql stable security definer set search_path=''/);
  assert.match(sql, /revoke all on function public\.lumen_my_seven_days\(uuid\) from public,anon;/);
});
