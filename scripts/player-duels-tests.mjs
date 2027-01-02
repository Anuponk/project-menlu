// #1547: acting from a ranking or a result, and training duels against a companion.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createPlayerDuels,
  createVirtualDuels,
  duelErrorKey,
  rankingTarget,
  rememberTarget,
  takeTarget,
  virtualDuelId,
} from '../src/campaign/player-duels.js';
import { createPodium, createRankRow, htmlDocument } from '../src/ui/podium.js';
import { CAMPAIGN_ATTEMPT_KEY, createDailyAttemptStorage } from '../src/persistence/daily-attempt-storage.js';
import { duelFromChallenge, duelOutcome, renderDuelCard } from '../src/campaign/duel-view.js';
import fr from '../src/ui/locales/fr/duel.js';

const ID = '00000000-0000-4000-8000-000000001547';
const quest = { id: 'base-q004', gridRevision: 1 };
const recorder = (data) => {
  const calls = [];
  return { calls, call: async (name, args) => (calls.push([name, args]), { data }) };
};

test('only the card uses the nickname; actions use its reference and the exact grid', async () => {
  const { calls, call } = recorder({});
  const duels = createPlayerDuels(call);
  await duels.card('Orion', quest);
  await duels.act('ref-1', 'challenge', quest);
  await duels.act('ref-1', 'friend');
  await duels.best(quest);
  assert.deepEqual(calls, [
    ['lumen_player_card', { p_nickname: 'Orion', p_quest_id: 'base-q004', p_grid_revision: 1 }],
    ['lumen_player_act', { p_ref: 'ref-1', p_action: 'challenge', p_quest_id: 'base-q004', p_grid_revision: 1 }],
    ['lumen_player_act', { p_ref: 'ref-1', p_action: 'friend', p_quest_id: null, p_grid_revision: null }],
    ['lumen_challenge_best', { p_quest_id: 'base-q004', p_grid_revision: 1, p_create: false }],
  ]);
});

test('every refusal has its own words; an unknown one stays honest', async () => {
  for (const code of ['not_friends', 'no_ranked_time', 'rate_limited', 'player_unavailable'])
    assert(fr[duelErrorKey(Error(code))], code);
  assert.equal(duelErrorKey(Error('boom')), 'playerCard.error.unavailable');
  const duels = createPlayerDuels(async () => ({ error: { code: 'PGRST202', message: 'x' } }));
  await assert.rejects(duels.card('A'), /^Error: unavailable$/);
});

test('names are buttons for other players and companions, never for me', () => {
  const doc = htmlDocument();
  const t = (k) => k;
  const row = (extra) => ({ position: 4, place: 4, nickname: '<Ana>', score: 60, ...extra });
  assert.match(createRankRow(doc, row(), { t }).outerHTML, /<button class="player-link" type="button"[^>]*data-player="&lt;Ana&gt;"/);
  assert(!/<button/.test(createRankRow(doc, row({ mine: true }), { t }).outerHTML));
  assert(!/<button/.test(createPodium(doc, [row({ virtual: true, position: 1 })], { t }).outerHTML));
  assert.match(createPodium(doc, [row({ position: 1 })], { t }).outerHTML, /data-player=/);
  const companion = createRankRow(doc, { id: 7, nickname: 'Vega77', score: 74, line: 2, companion: true }, { t }).outerHTML;
  assert.match(companion, /data-companion-id="7"/);
  assert(!/data-player=/.test(companion), 'a companion is never a player to befriend');
});

test('the tapped row gives the target and the grid of its own ranking', () => {
  const link = {
    dataset: { player: 'Ana' },
    closest: () => ({ dataset: { rankingQuest: 'base-q004', rankingRevision: '1' } }),
  };
  const row = { querySelector: () => link };
  assert.deepEqual(rankingTarget({ closest: () => row }), {
    kind: 'player',
    nickname: 'Ana',
    quest: { id: 'base-q004', gridRevision: 1 },
    origin: link,
  });
  const companion = { dataset: { companionId: '0', companionName: 'Vega77', companionScore: '74' }, closest: () => null };
  const target = rankingTarget({ closest: () => ({ querySelector: () => companion }) });
  assert.deepEqual([target.kind, target.companion, target.seconds, target.quest], ['companion', 0, 74, null]);
  assert.equal(rankingTarget({ closest: () => null }), null);
  assert.equal(rankingTarget({ closest: () => ({ querySelector: () => null }) }), null, 'my own row');
});

test('a visitor finds the same card after signing in, once, for fifteen minutes', () => {
  const data = new Map();
  const storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
  rememberTarget(storage, { kind: 'player', nickname: 'Ana', quest, origin: {} }, 1000);
  assert.deepEqual(takeTarget(storage, 2000), { kind: 'player', nickname: 'Ana', quest });
  assert.equal(takeTarget(storage, 2000), null);
  rememberTarget(storage, { kind: 'player', nickname: 'Ana' }, 1000);
  assert.equal(takeTarget(storage, 1000 + 16 * 60_000), null);
});

test('a training duel plays through the usual contract, on its own function only', async () => {
  const { calls, call } = recorder({ challenge_id: ID });
  const virtual = createVirtualDuels(call);
  await virtual.create(7, quest);
  await virtual.get(ID);
  await virtual.start(ID, true, 1);
  await virtual.finish(ID, { status: 'completed', durationSeconds: 41.6, autonomy: true, assistanceUsed: false });
  await virtual.list();
  assert.deepEqual([...new Set(calls.map(([name]) => name))], ['lumen_virtual_duel']);
  assert.deepEqual(calls.map(([, args]) => args.p_action), ['create', 'get', 'start', 'finish', 'list']);
  assert.equal(calls[3][1].p_result.duration_seconds, 42);
  assert.equal(virtualDuelId('?duel=' + ID), ID);
  assert.equal(virtualDuelId('?duel=../x'), null);
});

test('the duel has its own attempt slot: the campaign attempt is never replaced', () => {
  const data = new Map([[CAMPAIGN_ATTEMPT_KEY, 'campaign']]);
  let scope = null;
  const storage = createDailyAttemptStorage(
    { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) },
    () => scope,
  );
  scope = { owner: 'account-a', duel: ID, challengeId: ID };
  assert.equal(storage.getItem(CAMPAIGN_ATTEMPT_KEY), null);
  storage.setItem(CAMPAIGN_ATTEMPT_KEY, JSON.stringify({ mode: 'challenge', challengeId: ID }));
  assert.throws(() => storage.setItem(CAMPAIGN_ATTEMPT_KEY, JSON.stringify({ mode: 'campaign' })));
  assert.equal(data.get(CAMPAIGN_ATTEMPT_KEY), 'campaign');
  assert.throws(() => storage.setItem.call(null, ((scope = { owner: 'a', duel: 'x' }), CAMPAIGN_ATTEMPT_KEY), '{}'));
});

test('beating the companion is a victory, read by the usual rule', () => {
  const data = {
    virtual: true,
    challenge_id: ID,
    sender_display_name: 'Vega77',
    source_duration_seconds: 74,
    source_autonomy: true,
    source_assistance_used: false,
    source_first_play: null,
    participant_status: 'completed',
    participant_duration_seconds: 60,
    participant_autonomy: true,
    participant_assistance_used: false,
    previously_played: null,
  };
  assert.equal(duelOutcome(duelFromChallenge(data)).state, 'won');
  assert.equal(duelOutcome(duelFromChallenge({ ...data, participant_duration_seconds: 80 })).state, 'lost');
  assert.match(renderDuelCard(duelFromChallenge(data), { t: (k) => k, formatDuration: String }), /duel-won/);
});
