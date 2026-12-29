// Guest journeys up to a usable account, against the REAL SQL: the hydration of
// game-screen.js runs unchanged and its calls go to a disposable PostgreSQL (job
// `ledger-sql`), as role `authenticated`. Born from the 26/12/2026 incident: guests past
// quest 7 could not create an account, because the client tests mocked the server and the
// SQL fixtures used hand-written guests. Here guests are produced by the game's own rules.
//
// For every guest × way in, the same promises:
//   the account opens; no quest, badge, XP or shard is lost; a second device reads the same
//   profile; the next save and the next victory are accepted.
// Usage: PGPASSWORD=… node scripts/guest-signup-matrix-tests.mjs [--only text]
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { gameScreenSource } from './game-screen-source.mjs';
import { openRealSql } from './fixtures/real-sql.mjs';
import { networkContext } from './fixtures/network-context.mjs';
import * as profiles from '../src/persistence/cloud-profile.js';
import * as guestAccount from '../src/persistence/guest-account.js';
import { reconcileDailyIntoCloudProfile } from '../src/persistence/daily-hydration.js';
import { currentCatalogueOrigin } from '../src/campaign/catalogue-origin.js';
import { preserveAttemptSnapshot } from '../src/campaign/campaign-resume.js';
import { applyQuestVictory } from '../src/campaign/quest-victory.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';

const { sql, quote, rpc, close } = await openRealSql('signup_matrix');
const known = new Map(JSON.parse(await sql('select jsonb_agg(jsonb_build_array(quest_id,grid_revision)) from lumen_commands.quest_rules;')));
assert(known.size > 100, 'the disposable database carries the quest rules');

// --- Guests, produced by the game's own victory rules -------------------------------
const AT = '2026-12-26T18:00:00.000Z';
const quests = canonicalQuestList().filter((q) => known.has(q.id) && (q.gridRevision ?? 0) === known.get(q.id));
const legacy = quests.filter((q) => q.legacyIndex !== null), modern = quests.filter((q) => q.legacyIndex === null);
const revised = modern.filter((q) => known.get(q.id) > 1 && q.gridRevision === known.get(q.id));
const blank = () => ({ solved: {}, historyBackup: {}, badges: {}, stars: {}, performances: {}, noHint: {}, daily: { dates: {}, rewards: {} },
  challenges: {}, xp: 0, skyScore: 0, skyHistoryVersion: 4, shards: 3, catalogueOrigin: currentCatalogueOrigin });
const STYLES = {
  perfect: () => ({ seconds: 40, qualifying: true }),
  helped: (i) => ({ seconds: 90 + i, qualifying: true, assistanceUsed: true, hintUsed: true, mistakeCommitted: i % 2 === 0 }),
  unqualified: () => ({ seconds: 75, qualifying: false }),
  timed: (i, q) => ({ seconds: 55, qualifying: true, timing: { version: 1, gridRevision: q.gridRevision ?? 0, helpUses: { hint: i % 3, verify: 0, guided: 0 } } }),
};
function play(list, style = 'perfect', { runs = 1, base = blank() } = {}) {
  list.forEach((q, i) => {
    for (let r = 0; r < runs; r++) applyQuestVictory(base, q, { ...STYLES[style](i + r, q), qualifiedDay: '2026-12-26', qualifiedAt: AT });
  });
  return base;
}
const first = (n) => quests.slice(0, n);
const with_ = (guest, change) => (change(guest), guest);
// Around quest 7 (first quest without a legacy index), round numbers, and every family.
const guests = {
  'visiteur sans partie': blank(),
  ...Object.fromEntries([1, 3, 4, 5, 6, 7, 8, 15, 30, 100].map((n) => [`${n} quêtes`, play(first(n))])),
  ...Object.fromEntries(['helped', 'unqualified', 'timed'].map((s) => [`12 quêtes, parties « ${s} »`, play(first(12), s)])),
  '12 quêtes rejouées trois fois': play(first(12), 'helped', { runs: 3 }),
  'une seule quête récente': play(modern.slice(0, 1)),
  'quêtes historiques seulement': play(legacy.slice(0, 12)),
  'toutes les quêtes historiques': play(legacy, 'helped'),
  'toutes les quêtes historiques et des récentes': play([...legacy, ...first(12).filter((q) => q.legacyIndex === null)], 'timed'),
  'quêtes à grille révisée': play(revised.slice(0, 3)),
  'progression mêlée et grille révisée': play([...first(20), ...revised.slice(0, 2)], 'timed'),
  'tous les éclats dépensés': with_(play(first(9)), (g) => (g.shards = 0)),
  'beaucoup d’éclats': with_(play(first(9)), (g) => (g.shards = 42)),
  'défis du jour joués': with_(play(first(9)), (g) => (g.daily = { dates: { '2026-12-25': 1, '2026-12-26': 1 }, rewards: {} })),
  'première grille commencée, non finie': with_(play(first(8)), (g) => (g.performances[9] = { questIndex: 9, lastQualifiedDay: '2026-12-26', lastQualifiedAt: AT })),
  'sauvegarde sans origine de catalogue': with_(play(first(9)), (g) => delete g.catalogueOrigin),
  'sauvegarde minimale': { solved: { 0: 1, 1: 1 }, badges: {} },
  'introductions déjà vues': with_(play(first(9)), (g) => Object.assign(g, { autonomySeen: 1, speedBadgeIntroSeen: 1 })),
};

// Quests the server cannot recognise: they alone are set aside (the browser and the server
// keep the full copy); the account opens and everything else is there.
const foreign = (change) => with_(play(first(9), 'timed'), (g) => (g.canonicalQuestState = { ...g.canonicalQuestState, ...change(structuredClone(Object.values(g.canonicalQuestState)[0])) }));
const refused = {
  'quête d’un futur catalogue': [foreign((e) => ({ 'pack-future-q001': e })), 'pack-future-q001'],
  'quête gagnée sur une ancienne grille': [foreign((e) => ({ [revised[0].id]: { ...e, gridRevision: known.get(revised[0].id) - 1 } })), revised[0].id],
  'quête gagnée sans révision de grille': [foreign((e) => ({ [revised[0].id]: e })), revised[0].id],
  'quête réinitialisée': [foreign((e) => ({ [modern[9].id]: { ...e, resetRevision: 2, resetAt: AT } })), modern[9].id, 'adopted'],
};

// --- The browser: real hydration code, isolated storage --------------------------------
const source = gameScreenSource();
const from = source.indexOf('afterAuthCloudSync:async()=>{') + 'afterAuthCloudSync:async()=>{'.length;
const body = source.slice(from, source.indexOf('},holdLegacyMergeForFullRestore', from));
assert(body.length > 5000, 'the hydration source is found');
function browser(guest = null) {
  const data = new Map(guest ? [['lumenProgressV1', JSON.stringify(guest)]] : []);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, String(v)), removeItem: (k) => data.delete(k),
    key: (i) => [...data.keys()][i] ?? null, get length() { return data.size; } };
}
// Signs in and follows the reloads the game asks for, like a real page.
async function signIn(user, storage, { intercept = null } = {}) {
  const events = [], noop = () => {};
  for (let page = 0; page < 4; page++) {
    let reloads = 0;
    const client = { rpc: async (name, args) => {
      const call = () => rpc(user, name, args);
      return intercept ? intercept(name, call) : call();
    } };
    const raw = storage.getItem('lumenProgressV1');
    const ctx = vm.createContext({ ...networkContext(), cloudHydrationGeneration: 0, ...profiles, ...guestAccount, structuredClone, currentCatalogueOrigin,
      qaActive: false, lumenUser: { id: user }, lumenSupabase: client, lumenProgress: raw ? JSON.parse(raw) : blank(), localStorage: storage,
      sequentialSolvedCount: 0, normalizeSequentialProgress: () => 0, sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      canonicalRecoveryContext: null, canonicalRecovery: { cancel: noop, schedule: noop }, cloudProfileReady: false, cloudProfileBaseline: null,
      cloudProfileFailure: null, canonicalResumeOwner: null, acquisitionRecoveryAttempts: 0, preserveAttemptSnapshot,
      walletCommandsSupported: async () => false, canonicalVictoryOutbox: { resume: async () => {}, pending: async () => [], retireQuestResets: async () => {} },
      walletOutbox: { pending: async () => [] }, legacyVictoryOutbox: { resume: async () => {} }, replayCanonicalVictoryOutbox: async () => [],
      replayLegacyVictoryOutbox: async () => [], commitCanonicalVictory: noop, commitLegacyVictoryCommand: noop, refreshCanonicalOutboxNotice: async () => {},
      attemptEngine: { snapshot: () => null }, canonicalAttemptToResume: () => null, canonicalQuestList: () => [], reconcileDailyIntoCloudProfile,
      recordCloudDiagnostic: (event, details) => events.push({ event, ...details }), updateShardMeter: noop, renderDaily: noop, updateAuthUI: noop,
      refreshJourney: noop, resumeCanonicalCampaignBoundary: noop, resumeHydratedCampaignSelection: noop, resumeCanonicalVictoryAfterHydration: noop,
      maybeShowStreakLoss: noop, afterVerifiedHydration: async () => {}, verifyLegacyProgressMirror: async () => ({ ok: true, count: 0 }),
      installVerifiedQuestResets: async () => false, canonicalQuestById: () => null,
      document: { getElementById: () => null }, location: { reload: () => reloads++ }, console: { warn: noop, error: noop, log: noop } });
    await vm.runInContext('(async()=>{' + body + '})', ctx)();
    if (ctx.cloudProfileReady) return { ready: true, pages: page + 1, events, profile: JSON.parse(storage.getItem('lumenProgressV1')) };
    if (!reloads) return { ready: false, events, failure: ctx.cloudProfileFailure };
  }
  return { ready: false, events, failure: 'reload loop' };
}
const accounts = [];
async function account({ confirmed = true } = {}) {
  const id = randomUUID();
  accounts.push(id);
  await sql(`insert into auth.users(id,email_confirmed_at) values(${quote(id)},${confirmed ? 'now()' : 'null'});`);
  return id;
}
const stored = async (user) => (await rpc(user, 'lumen_restore_profile', { p_expected_user_id: user })).data;
const why = (r) => JSON.stringify({ failure: r.failure, events: r.events.filter((e) => /fail|block|pending|reconcil/.test(e.event + (e.result ?? ''))).slice(-3) });

// Set for a guest carrying one unrecognised quest: everything but that quest.
let promised = null;
function nothingLost(guest, cloud, { sameWallet = true } = {}) {
  if (promised && Object.keys(guest.canonicalQuestState ?? {}).length > Object.keys(promised.canonicalQuestState).length) guest = promised;
  assert(cloud, 'the account has a profile');
  for (const [k, v] of Object.entries(guest.solved ?? {})) if (v) assert(cloud.solved?.[k], 'quest index ' + k + ' lost');
  for (const [id, entry] of Object.entries(guest.canonicalQuestState ?? {})) {
    if (!entry?.solved) continue;
    const kept = cloud.canonicalQuestState?.[id];
    assert(kept?.solved, 'quest ' + id + ' lost');
    for (const [badge, won] of Object.entries(entry.badges ?? {})) if (won) assert(kept.badges?.[badge], `badge ${badge} of ${id} lost`);
  }
  for (const field of ['badges', 'stars', 'challenges']) for (const [k, v] of Object.entries(guest[field] ?? {})) if (v) assert(cloud[field]?.[k], field + ' ' + k + ' lost');
  assert((cloud.xp ?? 0) >= (guest.xp ?? 0), 'XP lost');
  if (sameWallet) assert.equal(cloud.shards, guest.shards ?? 3, 'shards changed');
}
// What the player does next: another device, a save, a new victory.
async function usable(user, storage) {
  const before = await stored(user);
  const second = await signIn(user, browser());
  assert(second.ready, 'second device blocked ' + why(second));
  assert(profiles.sameCloudProfile(second.profile, before), 'the second device reads the same profile');
  const again = await signIn(user, storage);
  assert(again.ready, 'next start blocked ' + why(again));
  assert(profiles.sameCloudProfile(await stored(user), before), 'a new start changes nothing');
  const saved = { ...before, autonomySeen: 1, skyScore: (before.skyScore ?? 0) + 1 };
  const cas = await rpc(user, 'lumen_cas_profile', { p_expected: before, p_payload: saved, p_expected_user_id: user });
  assert.equal(cas.data, true, 'next save refused ' + JSON.stringify(cas.error));
  const wallet = await rpc(user, 'lumen_commit_wallet_command', { p_operation_id: 'wallet-establish-v1', p_expected_user_id: user, p_request: { kind: 'establish' } });
  assert(!wallet.error, 'wallet refused ' + JSON.stringify(wallet.error));
  const next = modern.find((q) => known.get(q.id) <= 1 && !saved.canonicalQuestState?.[q.id]?.solved);
  const facts = { seconds: 45, assistanceUsed: false, mistakeCommitted: false, qualifying: true, hintUsed: false, challengeFailed: false, qualifiedDay: '2026-12-27', qualifiedAt: '2026-12-27T10:00:00.000Z' };
  const won = await rpc(user, 'lumen_commit_quest_command', { p_operation_id: randomUUID(), p_expected_user_id: user, p_quest_id: next.id, p_facts: facts });
  assert(!won.error, 'next victory refused ' + JSON.stringify(won.error));
  assert((await stored(user)).canonicalQuestState?.[next.id]?.solved, 'the next victory is saved');
}

// --- Ways in ------------------------------------------------------------------------------
const lose = (target) => {
  let lost = false;
  return async (name, call) => {
    const answer = await call();
    if (name !== target || lost) return answer;
    lost = true;
    return { data: null, error: { message: 'Failed to fetch' } };
  };
};
const ways = {
  // Google, or an email confirmed in the same browser.
  'même navigateur': async (guest) => {
    const user = await account(), storage = browser(guest), r = await signIn(user, storage);
    assert(r.ready, 'account blocked ' + why(r));
    nothingLost(guest, await stored(user));
    await usable(user, storage);
  },
  // #876: the confirmation link opens elsewhere; the server got the progress at signup.
  'email confirmé dans un autre navigateur': async (guest) => {
    const seed = guestAccount.guestSignupSeed(browser(guest)), user = await account({ confirmed: false });
    if (seed) assert.equal(await sql(`select public.lumen_guest_handoff_bind(${quote(user)},${quote(JSON.stringify(seed))}::jsonb);`), 't', 'signup progress refused');
    await sql(`update auth.users set email_confirmed_at=now() where id=${quote(user)};`);
    const storage = browser(), r = await signIn(user, storage);
    assert(r.ready, 'account blocked ' + why(r));
    if (seed) nothingLost(guest, await stored(user));
    // Then the first browser, which still holds the guest.
    const origin = await signIn(user, browser(guest));
    assert(origin.ready, 'the original browser is blocked ' + why(origin));
    await usable(user, storage);
  },
  // The answer of the creation is lost: the profile exists, the player tries again.
  'réponse perdue puis nouvel essai': async (guest) => {
    const user = await account(), storage = browser(guest);
    await signIn(user, storage, { intercept: lose('lumen_initialize_profile') });
    const r = await signIn(user, storage);
    assert(r.ready, 'second try blocked ' + why(r));
    nothingLost(guest, await stored(user));
  },
  'deux onglets en même temps': async (guest) => {
    const user = await account(), tabs = await Promise.all([signIn(user, browser(guest)), signIn(user, browser(guest))]);
    for (const r of tabs) assert(r.ready, 'one tab blocked ' + why(r));
    nothingLost(guest, await stored(user));
  },
  // A guest who already had an account elsewhere signs in to it.
  'connexion à un compte existant neuf': async (guest) => {
    const user = await account(), other = browser();
    assert((await signIn(user, other)).ready);
    const r = await signIn(user, browser(guest));
    assert(r.ready, 'existing account blocked ' + why(r));
    nothingLost(guest, await stored(user), { sameWallet: false });
  },
  'connexion à un compte déjà avancé': async (guest) => {
    const user = await account(), mine = play(first(10), 'helped');
    assert((await signIn(user, browser(mine))).ready);
    const r = await signIn(user, browser(guest));
    assert(r.ready, 'existing account blocked ' + why(r));
    const cloud = await stored(user);
    nothingLost(guest, cloud, { sameWallet: false });
    nothingLost(mine, cloud, { sameWallet: false });
  },
};

const failures = [];
let count = 0;
for (const [guestName, guest] of Object.entries(guests))
  for (const [wayName, run] of Object.entries(ways)) {
    const name = guestName + ' · ' + wayName;
    if (!name.includes(only)) continue;
    count++;
    try {
      await run(structuredClone(guest));
    } catch (error) {
      failures.push(name + '\n   ' + String(error.message).slice(0, 500));
    }
  }
for (const [guestName, [guest, setAside, rule]] of Object.entries(refused))
  for (const [wayName, run] of Object.entries(ways)) {
    const name = guestName + ' · ' + wayName;
    if (!name.includes(only)) continue;
    count++;
    const rest = structuredClone(guest);
    delete rest.canonicalQuestState[setAside];
    promised = rest;
    try {
      await run(structuredClone(guest));
      const user = accounts.at(-1);
      // A reset marker belongs to another account: the win itself follows the #391 policy.
      if (rule !== 'adopted') assert(!(await stored(user)).canonicalQuestState?.[setAside]?.solved, 'an unproved quest was granted');
      if (wayName === 'même navigateur')
        assert.equal(await sql(`select count(*)>0 from lumen_commands.acquisition_recovery_sources where user_id=${quote(user)} and source->'canonicalQuestState' ? ${quote(setAside)};`), 't', 'the full guest copy is archived');
    } catch (error) {
      failures.push(name + '\n   ' + String(error.message).slice(0, 500));
    }
    promised = null;
  }
for (const id of accounts) await sql(`delete from auth.users where id=${quote(id)};`);
await close();
if (failures.length) {
  console.error(`${failures.length} blocked or lossy journeys out of ${count}:\n- ` + failures.join('\n- '));
  process.exit(1);
}
console.log(`guest signup matrix: ${count} journeys, ${Object.keys(guests).length + Object.keys(refused).length} guests × ${Object.keys(ways).length} ways in, none blocked, nothing lost`);
