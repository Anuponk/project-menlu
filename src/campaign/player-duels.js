// #1547: acting on a player or a virtual companion read in a ranking, and challenging
// from a result without playing again. The server owns every rule: who can be reached,
// which time is kept, and the companion's own time. Only the card starts from a nickname;
// every action then uses the opaque reference the card returned.
const UUID = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export const DUEL_ERRORS = Object.freeze([
  'account_required',
  'nickname_required',
  'player_not_found',
  'cannot_add_self',
  'request_cooldown',
  'too_many_pending',
  'rate_limited',
  'not_friends',
  'player_unavailable',
  'no_ranked_time',
  'companion_unavailable',
]);
export function duelErrorKey(error) {
  const code = String(error?.message || error || '');
  return 'playerCard.error.' + (DUEL_ERRORS.includes(code) ? code : 'unavailable');
}

export function createPlayerDuels(call) {
  async function rpc(name, args = {}) {
    const { data, error } = await call(name, args);
    // A server that does not know these functions yet: the feature is simply not there.
    if (error) throw Error(error.code === 'PGRST202' ? 'unavailable' : error.message || 'unavailable');
    return data;
  }
  const grid = (quest) => ({
    p_quest_id: quest?.id ?? null,
    p_grid_revision: quest ? (quest.gridRevision ?? 0) : null,
  });
  return {
    card: (nickname, quest = null) => rpc('lumen_player_card', { p_nickname: nickname, ...grid(quest) }),
    act: (ref, action, quest = null) =>
      rpc('lumen_player_act', { p_ref: ref, p_action: action, ...grid(quest) }),
    best: (quest, create = false) =>
      rpc('lumen_challenge_best', {
        p_quest_id: quest.id,
        p_grid_revision: quest.gridRevision ?? 0,
        p_create: create,
      }),
    quests: async () => (await rpc('lumen_challenge_quests')) ?? [],
    preference: (open = null) => rpc('lumen_challenge_preference', { p_open_to_all: open }),
  };
}

// The same shape as createChallengeClient (get, start, finish), so the game screen plays a
// training duel exactly like a challenge; `create` and `list` are its own.
export function createVirtualDuels(call) {
  async function duel(action, args = {}) {
    const { data, error } = await call('lumen_virtual_duel', { p_action: action, ...args });
    if (error) throw Error(error.code === 'PGRST202' ? 'unavailable' : error.message || 'unavailable');
    return data;
  }
  return {
    create: (companion, quest) =>
      duel('create', {
        p_companion: companion,
        p_quest_id: quest.id,
        p_grid_revision: quest.gridRevision ?? 0,
      }),
    get: (id) => duel('get', { p_id: id }),
    start: (id) => duel('start', { p_id: id }),
    finish: (id, r) =>
      duel('finish', {
        p_id: id,
        p_result: {
          status: r.status,
          duration_seconds: Math.round(r.durationSeconds || 0),
          autonomy: !!r.autonomy,
          speed: !!r.speed,
          mastery: !!r.mastery,
          assistance_used: !!r.assistanceUsed,
        },
      }),
    list: async () => (await duel('list')) ?? [],
  };
}

export function virtualDuelId(search) {
  const id = new URLSearchParams(search).get('duel');
  return UUID.test(id ?? '') ? id : null;
}

// What the player tapped: a player or a companion, with the grid of that ranking if any.
export function rankingTarget(node) {
  const row = node?.closest?.('.lumen-step,.lumen-rank-row');
  const link = row?.querySelector('[data-player],[data-companion-id]');
  if (!link) return null;
  const board = link.closest('[data-ranking-quest]');
  const quest = board
    ? { id: board.dataset.rankingQuest, gridRevision: Number(board.dataset.rankingRevision) || 0 }
    : null;
  if (link.dataset.companionId !== undefined)
    return {
      kind: 'companion',
      companion: Number(link.dataset.companionId),
      nickname: link.dataset.companionName,
      seconds: Number(link.dataset.companionScore) || null,
      quest,
      origin: link,
    };
  return { kind: 'player', nickname: link.dataset.player, quest, origin: link };
}

// A visitor signs in first; what was asked is kept in this tab for fifteen minutes.
const INTENT = 'lumenPlayerCardIntentV1';
const INTENT_MS = 15 * 60_000;
export function rememberTarget(storage, target, now = Date.now()) {
  const { origin: _origin, ...kept } = target;
  try {
    storage.setItem(INTENT, JSON.stringify({ at: now, target: kept }));
  } catch {}
}
export function takeTarget(storage, now = Date.now()) {
  try {
    const kept = JSON.parse(storage.getItem(INTENT) || 'null');
    storage.removeItem(INTENT);
    return kept && now - kept.at >= 0 && now - kept.at < INTENT_MS ? kept.target : null;
  } catch {
    return null;
  }
}
