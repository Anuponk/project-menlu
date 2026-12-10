// LUMEN V2 · « Bienvenue dans Mon ciel » (#1241). Inline help shown on the first visit
// of Mon ciel, in the card of the next quest to play, just above the quest numbers: it
// says what Mon ciel is and points at the real button of that quest (no second call to
// action). The first visit may come after several quests played from Jouer (owner's
// test, 9 December 2026): the quest pointed at is computed, never assumed to be 1.
// When the welcome led to quest 1, quest 2 is pointed out once after its victory.
// Presentation only: a local device marker, never a reward, progress or cloud field.

export const SKY_GUIDE_KEY = 'lumenSkyWelcomeV1';
// seen: the welcome was shown and waits for a choice (it stays until then);
// started: the pointed quest was opened from (or while) the welcome; skipped: « Passer »;
// done: the follow-up message was acknowledged or quest 2 was opened.
const STATES = new Set(['seen', 'started', 'skipped', 'done']);

export function readSkyGuide(storage, key = SKY_GUIDE_KEY) {
  try {
    const value = storage?.getItem(key);
    return STATES.has(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeSkyGuide(storage, value, key = SKY_GUIDE_KEY) {
  if (!STATES.has(value)) return;
  try {
    storage?.setItem(key, value);
  } catch {
    // Private mode: the in-memory caller state still hides the help for this session.
  }
}

// Which help, if any, Mon ciel shows now.
// - replay: voluntary « Revoir l’accueil de Mon ciel » (Aide et support), any progress.
// - welcome: on the first visit of Mon ciel (nothing stored, or shown and still waiting),
//   whatever was played before, pointed at `target`, the next quest to play, while that
//   quest is still in the first constellation (discovery). Never for a player who
//   already knew Mon ciel, nor before an account's profile is hydrated.
// - next: the welcome led to quest 1, quest 1 is completed and quest 2 is not.
const welcome = (quest, extra = {}) => ({
  kind: 'welcome',
  questId: quest.id,
  constellationId: quest.constellationId,
  number: quest.number ?? 1,
  ...extra,
});
export function skyGuideModel({
  stored = null,
  replay = false,
  known = false,
  accountPending = false,
  first = null,
  second = null,
  target = null,
  solved = () => false,
} = {}) {
  if (!first) return null;
  if (replay) return welcome(target ?? first, { replay: true, first: (target ?? first).id === first.id });
  if (accountPending) return null;
  if (stored === 'started' && solved(first) && second && !solved(second))
    return { kind: 'next', questId: second.id, constellationId: second.constellationId };
  if ((stored && stored !== 'seen') || (known && !stored) || !target) return null;
  if (target.constellationId !== first.constellationId) return null;
  return welcome(target, { first: target.id === first.id });
}

export function renderSkyGuide(document, t, guide, { onDismiss = () => {} } = {}) {
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const box = el('section', 'v2-sky-guide');
  box.dataset.guide = guide.kind;
  box.id = 'v2SkyGuide';
  box.setAttribute('aria-labelledby', guide.kind === 'next' ? 'v2SkyGuideAction' : 'v2SkyGuideTitle');
  const action = el('p', 'v2-sky-guide-action');
  action.id = 'v2SkyGuideAction';
  const skip = el('button', 'v2-sky-guide-skip', t(guide.kind === 'next' ? 'skyGuide.ok' : 'skyGuide.skip'));
  skip.type = 'button';
  skip.addEventListener('click', () => onDismiss(guide));
  const head = el('div', 'v2-sky-guide-head');
  if (guide.kind === 'next') {
    action.textContent = t('skyGuide.next');
    head.append(action, skip);
    box.append(head);
  } else {
    const title = el('h4', 'v2-sky-guide-title', t('skyGuide.title'));
    title.id = 'v2SkyGuideTitle';
    // « ta première quête » only for the campaign's very first quest; otherwise the
    // number on the real button of the next quest to play.
    action.textContent = guide.first !== false ? t('skyGuide.play') : t('skyGuide.playNext', { number: guide.number ?? 1 });
    head.append(title, skip);
    box.append(head, el('p', 'v2-sky-guide-copy', t('skyGuide.copy')), el('p', 'v2-sky-guide-path', t('skyGuide.path')), action);
  }
  return box;
}
