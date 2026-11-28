import { attachSwipe } from './v2-swipe.js';
// LUMEN V2 · Classements (#1081 PR 4 · D21, D22). One entry from the Classements tab:
// the production adventure ranking (#974 podium, « Ta position », full list) with a
// mode bar Aventure / Défi du jour and the adventure arrows. « Défi du jour » opens the
// production daily board (its own Général / Mes amis tabs). « Mes amis » reads the
// adventure board of the caller and accepted friends (one request per choice).
// Rendered only under the V2 shell (.v2-only).

// Pure: neighbouring accessible adventure for the ranking arrows (unit tested).
export function rankingAdventure(packs, currentId, delta) {
  const open = (packs ?? []).filter((pack) => pack.accessible);
  const index = open.findIndex((pack) => pack.id === currentId);
  if (index < 0) return open[0] ?? null;
  return open[index + delta] ?? null;
}

export function createV2Rankings({
  document,
  t,
  getPacks,
  getPackId,
  adventureName,
  openAdventure,
  openDaily,
}) {
  const card = document.querySelector('#groupRankingModal .group-ranking-card');
  if (!card) return null;
  let packId = null;
  let scope = 'general';
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const bar = el('div', 'v2-ranking-bar');
  bar.classList.add('v2-only');
  const modes = el('div', 'v2-ranking-tabs');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', t('v2.rankingMode'));
  const adventure = el('button', '', t('v2.rankingAdventure'));
  adventure.type = 'button';
  adventure.setAttribute('aria-pressed', 'true');
  const daily = el('button', '', t('v2.rankingDaily'));
  daily.type = 'button';
  daily.setAttribute('aria-pressed', 'false');
  daily.addEventListener('click', () => openDaily());
  modes.append(adventure, daily);

  const scopes = el('div', 'v2-ranking-tabs');
  scopes.classList.add('is-scope');
  scopes.setAttribute('role', 'group');
  scopes.setAttribute('aria-label', t('v2.rankingScope'));
  const general = el('button', '', t('daily.general'));
  general.type = 'button';
  general.setAttribute('aria-pressed', 'true');
  const friends = el('button', '', t('daily.friends'));
  friends.type = 'button';
  friends.setAttribute('aria-pressed', 'false');
  for (const [button, value] of [
    [general, 'general'],
    [friends, 'friends'],
  ])
    button.addEventListener('click', () => {
      if (scope === value) return;
      scope = value;
      open(packId);
    });
  scopes.append(general, friends);

  const arrows = el('div', 'v2-ranking-arrows');
  const step = (delta) => {
    const next = rankingAdventure(getPacks(), packId, delta);
    if (next) open(next.id);
    return !!next;
  };
  for (const [delta, mark, label] of [
    [-1, '‹', 'v2.previousAdventure'],
    [1, '›', 'v2.nextAdventure'],
  ]) {
    const button = el('button', 'v2-sky-step', mark);
    button.type = 'button';
    button.dataset.v2RankingStep = String(delta);
    button.setAttribute('aria-label', t(label));
    button.addEventListener('click', () => step(delta));
    arrows.append(button);
  }
  bar.append(modes, scopes, arrows);
  (card.querySelector('#groupRankingName') ?? card.querySelector('.beta-head'))?.after(bar);
  // D45: swipe from adventure to adventure, like the arrows (V2 only: the bar is shown).
  attachSwipe(card, (delta) => getComputedStyle(bar).display !== 'none' && step(delta));

  function sync() {
    const packs = getPacks();
    for (const [delta, button] of [
      [-1, arrows.children[0]],
      [1, arrows.children[1]],
    ])
      button.disabled =
        !rankingAdventure(packs, packId, delta) || !packs.some((p) => p.id === packId);
  }

  function open(id = getPackId()) {
    const pack =
      getPacks().find((item) => item.id === id && item.accessible) ??
      rankingAdventure(getPacks(), null, 0);
    if (!pack) return false;
    packId = pack.id;
    general.setAttribute('aria-pressed', String(scope === 'general'));
    friends.setAttribute('aria-pressed', String(scope === 'friends'));
    openAdventure(pack, adventureName(pack), scope);
    sync();
    return true;
  }

  return { open, packId: () => packId, scope: () => scope };
}
