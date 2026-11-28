// LUMEN V2 · game screen (#1081 PR 3 · D11, D12). Chrome only around the existing board:
// a header ‹ Mon ciel · constellation / quest · Pause, labelled status (official clock,
// Guardians), « Règles » beside Contrôle guidé and the mastery line under the commands.
// Every action clicks the existing control (openSky, attemptPause, tutorialHelp), so the
// attempt engine, clock, penalties and saves are untouched. Switching back restores V1.

export function createV2Play({ document, t }) {
  const $ = (id) => document.getElementById(id);
  const core = document.querySelector('.game-core');
  const journey = core?.querySelector('.journey');
  if (!core || !journey) return null;
  let active = false;
  let head;
  let rules;
  let observer;
  let rewardHome = null;
  const mirrored = () => [
    journey.querySelector('strong'),
    journey.querySelector('.journey-quest-progress'),
  ];

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function build() {
    head = el('div', 'v2-play-head');
    head.id = 'v2PlayHead';
    const back = el('button', 'v2-play-back', '‹');
    back.type = 'button';
    back.setAttribute('aria-label', t('v2.playBack'));
    back.addEventListener('click', () => $('openSky')?.click());
    const title = el('div', 'v2-play-title');
    title.append(el('small', 'v2-play-constellation'), el('strong', 'v2-play-quest'));
    const pause = el('button', 'v2-play-pause', t('board.pause'));
    pause.type = 'button';
    pause.addEventListener('click', () => $('attemptPause')?.click());
    head.append(back, title, pause);
    journey.before(head);
    rules = el('button', 'v2-play-rules', t('v2.playRules'));
    rules.type = 'button';
    rules.addEventListener('click', () => $('tutorialHelp')?.click());
  }

  function sync() {
    if (!active || !head) return;
    // Mirrored V1 journey nodes: constellation title and quest label.
    const [constellation, quest] = mirrored().map((node) => node?.textContent ?? '');
    head.querySelector('.v2-play-constellation').textContent = constellation;
    head.querySelector('.v2-play-quest').textContent = quest;
    const pause = $('attemptPause');
    const button = head.querySelector('.v2-play-pause');
    button.hidden = !pause || pause.hidden;
    // Pause and resume share one control, as in V1.
    button.textContent = pause?.textContent.trim() || t('board.pause');
    const status = core.querySelector('.status');
    const clock = $('time')?.parentElement;
    const count = $('count')?.parentElement;
    if (clock && clock.parentElement === status) clock.dataset.v2Label = t('v2.playClock');
    if (count && count.parentElement === status) count.dataset.v2Label = t('v2.playGuardians');
  }

  function apply(on) {
    on = !!on;
    if (on === active) return;
    active = on;
    if (on) {
      if (!head) build();
      head.hidden = false;
      core.querySelector('.play-options')?.append(rules);
      // D12: the mastery line follows the commands under the board.
      const reward = $('rewardLive');
      const actions = core.querySelector('.actions');
      if (reward && actions && !rewardHome) {
        rewardHome = { parent: reward.parentElement, next: reward.nextSibling };
        actions.after(reward);
      }
      observer ??= typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
      for (const node of [...mirrored(), $('attemptPause')])
        if (node && observer)
          observer.observe(node, {
            attributes: true,
            attributeFilter: ['hidden'],
            childList: true,
            characterData: true,
            subtree: true,
          });
      sync();
    } else {
      observer?.disconnect();
      if (head) head.hidden = true;
      rules?.remove();
      const reward = $('rewardLive');
      if (reward && rewardHome?.parent?.isConnected) {
        rewardHome.parent.insertBefore(
          reward,
          rewardHome.next?.isConnected ? rewardHome.next : null,
        );
      }
      rewardHome = null;
      for (const span of core.querySelectorAll('[data-v2-label]')) delete span.dataset.v2Label;
    }
  }

  return { apply, sync, active: () => active };
}
