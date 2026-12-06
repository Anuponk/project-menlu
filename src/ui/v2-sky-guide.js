// LUMEN V2 · « Bienvenue dans Mon ciel » (#1241). Inline help shown in the first
// constellation card, just above the quest numbers, for a player who has never
// started: it points at the real quest 1 button (no second call to action). After
// the first victory it points at quest 2 once, then stays quiet.
// Presentation only: a local device marker, never a reward, progress or cloud field.

export const SKY_GUIDE_KEY = 'lumenSkyWelcomeV1';
// started: quest 1 was opened from (or while) the welcome; skipped: « Passer »;
// done: the follow-up message was acknowledged or quest 2 was opened.
const STATES = new Set(['started', 'skipped', 'done']);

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
// - welcome: never stored, not initiated, no completed quest, no started attempt, and
//   an account whose cloud profile is not hydrated yet is not treated as new.
// - next: the welcome led to quest 1, quest 1 is completed and quest 2 is not.
export function skyGuideModel({
  stored = null,
  replay = false,
  initiated = false,
  completed = 0,
  attemptStarted = false,
  accountPending = false,
  first = null,
  second = null,
  solved = () => false,
} = {}) {
  if (!first) return null;
  if (replay) return { kind: 'welcome', questId: first.id, constellationId: first.constellationId, replay: true };
  if (accountPending) return null;
  if (stored === 'started' && solved(first) && second && !solved(second))
    return { kind: 'next', questId: second.id, constellationId: second.constellationId };
  if (stored || initiated || completed > 0 || attemptStarted || solved(first)) return null;
  return { kind: 'welcome', questId: first.id, constellationId: first.constellationId };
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
    action.textContent = t('skyGuide.play');
    head.append(title, skip);
    box.append(head, el('p', 'v2-sky-guide-copy', t('skyGuide.copy')), el('p', 'v2-sky-guide-path', t('skyGuide.path')), action);
  }
  return box;
}
