// LUMEN V2 · Jouer home (option B). A short screen shown by the Jouer tab when no game is
// in progress: « Défi du jour » first, then « Continuer la quête ». Presentation only:
// every action reuses an existing entry point (the daily hand-off, the existing weekly
// screen, the current quest board). It never starts, consumes or resets an attempt, and
// it makes no request: the daily state comes from the existing memoized read and the
// local « played » / « started » marks, the rank only from a result already shown.

// Pure model (unit tested).
// daily: { state: 'open' | 'started' | 'done' | null, rank, week } — null hides the card.
export function playHomeModel({ daily = null, quest = null } = {}) {
  const state = ['open', 'started', 'done'].includes(daily?.state) ? daily.state : null;
  const rank = Number.isInteger(daily?.rank) && daily.rank > 0 ? daily.rank : null;
  return {
    daily: state
      ? {
          state,
          subtitle: state === 'done' ? 'v2.homeDailyDone' : 'v2.homeDailyRule',
          action:
            state === 'done'
              ? 'v2.homeDailyResult'
              : state === 'started'
                ? 'v2.homeDailyResume'
                : 'v2.homeDailyPlay',
          primary: state !== 'done',
          rank: state === 'done' ? rank : null,
          week: !!daily.week,
        }
      : null,
    quest: quest?.title ? { title: quest.title, meta: quest.meta ?? '' } : null,
  };
}

export function createV2PlayHome({
  document,
  t,
  getState = () => ({}),
  onDaily = () => {},
  onWeek = () => {},
  onQuest = () => {},
}) {
  const root = document.createElement('section');
  root.id = 'v2PlayHome';
  root.className = 'v2-play-home v2-only';
  root.hidden = true;
  root.setAttribute('aria-labelledby', 'v2PlayHomeTitle');
  document.body.append(root);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const action = (className, text, handler) => {
    const node = el('button', className, text);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  };

  function render() {
    const model = playHomeModel(getState());
    const title = el('h2', 'v2-home-title', t('v2.navPlay'));
    title.id = 'v2PlayHomeTitle';
    const children = [title];
    if (model.daily) {
      const d = model.daily;
      const card = el('article', 'v2-home-card v2-home-daily');
      card.dataset.state = d.state;
      card.append(
        el('span', 'v2-home-spark'),
        el('h3', '', t('daily.title')),
        el('p', 'v2-home-sub', t(d.subtitle)),
      );
      if (d.rank) card.append(el('span', 'v2-home-rank', t('v2.homeDailyRank', { place: d.rank })));
      card.append(
        action('v2-home-action' + (d.primary ? ' is-primary' : ''), t(d.action), () =>
          onDaily(d.state),
        ),
      );
      if (d.week) card.append(action('v2-home-week', t('v2.homeWeek'), () => onWeek()));
      card.querySelector('.v2-home-spark').setAttribute('aria-hidden', 'true');
      children.push(card);
    }
    if (model.quest) {
      const card = el('article', 'v2-home-card v2-home-quest');
      card.append(
        el('h3', '', t('v2.homeQuestTitle')),
        el(
          'p',
          'v2-home-sub',
          model.quest.meta ? model.quest.title + ' · ' + model.quest.meta : model.quest.title,
        ),
        action('v2-home-action', t('v2.homeOpenGrid'), () => onQuest()),
      );
      children.push(card);
    }
    root.replaceChildren(...children);
  }

  // Follow a language change made while the home is shown.
  if (typeof MutationObserver === 'function')
    new MutationObserver(() => {
      if (!root.hidden) render();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  return {
    root,
    render,
    visible: () => !root.hidden,
    show(on) {
      root.hidden = !on;
      if (on) {
        render();
        root.querySelector('button')?.focus({ preventScroll: true });
      }
    },
  };
}
