// A long save must not be read again and again (#1266). With chapters III to X a save
// can hold thousands of stable quests; three functions used to walk the whole store for
// every quest or adventure drawn, which froze the first screen for seconds. These tests
// count the walks, they do not measure time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalQuestList, canonicalScopeProgress } from '../src/campaign/canonical-quests.js';
import { CONTENT_PACKS, hasPackAccess } from '../src/campaign/content.js';
import {
  questIsCompleted,
  canonicalCompletionCount,
} from '../src/persistence/canonical-progress.js';
import { pendingNavigationProfile } from '../src/persistence/pending-navigation.js';

const quests = canonicalQuestList();
const stable = quests.filter((quest) => quest.legacyIndex === null);
const store = (list) => Object.fromEntries(list.map((quest) => [quest.id, { solved: true }]));
// A store that counts how many times all its keys are listed.
function counted(rows) {
  const walks = { count: 0 };
  return {
    walks,
    rows: new Proxy(rows, {
      ownKeys(target) {
        walks.count++;
        return Reflect.ownKeys(target);
      },
    }),
  };
}

test('a store is checked once, whatever the number of quests read', () => {
  const { rows, walks } = counted(store(stable.slice(0, 400)));
  const profile = { solved: {}, canonicalQuestState: rows };
  for (const quest of stable.slice(0, 800)) questIsCompleted(profile, quest.id);
  assert.equal(walks.count, 1);
  assert.equal(questIsCompleted(profile, stable[0].id), true);
  assert.equal(questIsCompleted(profile, stable[500].id), false);
  assert.equal(canonicalCompletionCount(profile), 400);
});

test('a new store is checked again: an unknown or misplaced quest is still refused', () => {
  const good = { solved: {}, canonicalQuestState: store(stable.slice(0, 3)) };
  assert.equal(questIsCompleted(good, stable[0].id), true);
  // Every write replaces the store: the replacement is not trusted because the
  // previous one was.
  const unknown = {
    ...good,
    canonicalQuestState: { ...good.canonicalQuestState, 'no-such-quest': { solved: true } },
  };
  assert.throws(() => questIsCompleted(unknown, stable[0].id), /Unknown stable quest state/);
  const historic = quests.find((quest) => quest.legacyIndex !== null);
  const misplaced = {
    ...good,
    canonicalQuestState: { ...good.canonicalQuestState, [historic.id]: { solved: true } },
  };
  assert.throws(() => questIsCompleted(misplaced, stable[0].id), /Historic quest written/);
  assert.throws(
    () => questIsCompleted({ canonicalQuestState: [] }, stable[0].id),
    /Invalid stable quest state/,
  );
  assert.equal(questIsCompleted(good, stable[0].id), true);
});

test('the adventures a save has started are read once per store', () => {
  const premium = CONTENT_PACKS.filter(
    (pack) => pack.access !== 'included' && pack.kind !== 'base',
  );
  const startedPack = premium.find((pack) => stable.some((quest) => quest.packId === pack.id));
  const other = premium.find(
    (pack) => pack.id !== startedPack.id && stable.some((quest) => quest.packId === pack.id),
  );
  const { rows, walks } = counted(store([stable.find((quest) => quest.packId === startedPack.id)]));
  const progress = { solved: {}, canonicalQuestState: rows };
  for (let i = 0; i < 50; i++) for (const pack of premium) hasPackAccess(pack, [], progress);
  assert.equal(walks.count, 1);
  assert.equal(hasPackAccess(startedPack, [], progress), true, 'a started adventure stays open');
  assert.equal(hasPackAccess(other, [], progress), false);
  // A victory replaces the store: the adventure it starts is open at once.
  const after = {
    ...progress,
    canonicalQuestState: { ...store([stable.find((quest) => quest.packId === other.id)]) },
  };
  assert.equal(hasPackAccess(other, [], after), true);
  assert.equal(hasPackAccess(startedPack, [], after), false);
  // A quest saved without a win, or an empty save, starts nothing.
  const first = stable.find((quest) => quest.packId === other.id);
  assert.equal(
    hasPackAccess(other, [], { canonicalQuestState: { [first.id]: { solved: false } } }),
    false,
  );
  assert.equal(hasPackAccess(other, [], {}), false);
  assert.equal(hasPackAccess(other, [other.id], {}), true);
  assert.equal(hasPackAccess(other, [], { legacyAdventureAccess: [other.id] }), true);
});

test('with nothing pending the profile itself is the navigation view', () => {
  const profile = { solved: { 0: 1 }, canonicalQuestState: store(stable.slice(0, 2)) };
  assert.equal(pendingNavigationProfile(profile, [], 'me', quests), profile);
  // A win pending for another account changes nothing for this one.
  const foreign = [{ userId: 'someone-else', questId: stable[5].id }];
  assert.equal(pendingNavigationProfile(profile, foreign, 'me', quests), profile);
});

test('the view of the same pending wins is built once and never touches the profile', () => {
  const profile = { solved: { 0: 1 }, canonicalQuestState: store(stable.slice(0, 2)), xp: 7 };
  const before = structuredClone(profile);
  const historic = quests.find((quest) => quest.legacyIndex !== null && quest.legacyIndex > 0);
  const entries = [
    { userId: 'me', questId: stable[5].id },
    { userId: 'me', questId: historic.id },
    { userId: 'me', questId: 'no-such-quest' },
    { userId: 'someone-else', questId: stable[9].id },
  ];
  const view = pendingNavigationProfile(profile, entries, 'me', quests);
  assert.notEqual(view, profile);
  assert.deepEqual(view.canonicalQuestState[stable[5].id], { solved: true, pending: true });
  assert.equal(view.canonicalQuestState[stable[9].id], undefined);
  assert.equal(view.solved[historic.legacyIndex], 1);
  assert.equal(view.xp, 7);
  assert.deepEqual(profile, before, 'the profile is not changed');
  assert.equal(questIsCompleted(view, stable[5].id), true);
  // Asked again for the same wins: the same store, hence checked once by the readers.
  const again = pendingNavigationProfile(profile, entries, 'me', quests);
  assert.equal(again.canonicalQuestState, view.canonicalQuestState);
  assert.deepEqual(again, view);
  // One more pending win, or another store: a new view.
  const more = pendingNavigationProfile(
    profile,
    [...entries, { userId: 'me', questId: stable[6].id }],
    'me',
    quests,
  );
  assert.notEqual(more.canonicalQuestState, view.canonicalQuestState);
  assert.equal(more.canonicalQuestState[stable[6].id].pending, true);
  const replaced = { ...profile, canonicalQuestState: store(stable.slice(0, 3)) };
  const fresh = pendingNavigationProfile(replaced, entries, 'me', quests);
  assert.notEqual(fresh.canonicalQuestState, view.canonicalQuestState);
  assert.equal(fresh.canonicalQuestState[stable[2].id].solved, true);
  // A save without a stable store yet.
  const empty = pendingNavigationProfile({ solved: {} }, entries, 'me', quests);
  assert.deepEqual(empty.canonicalQuestState, { [stable[5].id]: { solved: true, pending: true } });
});

test('the indexed scope of an adventure or a constellation equals the filtered one', () => {
  const progress = {
    solved: Object.fromEntries(
      quests
        .filter((quest) => quest.legacyIndex !== null && quest.ordinal % 3)
        .map((quest) => [quest.legacyIndex, 1]),
    ),
    performances: {},
    canonicalQuestState: Object.fromEntries(
      stable
        .filter((quest) => quest.ordinal % 2)
        .map((quest) => [quest.id, { solved: true, badges: { mastery: true } }]),
    ),
  };
  // A copy of the list is not the catalogue itself: it takes the filtered path.
  const copy = [...quests];
  const scopes = [{}, { packId: 'no-such-pack' }, { constellationId: 'no-such-constellation' }];
  for (const packId of new Set(quests.map((quest) => quest.packId))) scopes.push({ packId });
  const constellations = [...new Set(quests.map((quest) => quest.constellationId))];
  for (const constellationId of constellations.filter((_, index) => index % 7 === 0)) {
    const packId = quests.find((quest) => quest.constellationId === constellationId).packId;
    scopes.push(
      { constellationId },
      { constellationId, packId },
      { constellationId, packId: 'no-such-pack' },
    );
  }
  for (const scope of scopes)
    assert.deepEqual(
      canonicalScopeProgress(progress, scope),
      canonicalScopeProgress(progress, scope, copy),
      JSON.stringify(scope),
    );
  assert.ok(scopes.length > 40);
});
