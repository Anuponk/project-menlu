// LUMEN V2 · game screen (#1081 PR 3 · D12, D44). Chrome only around the existing board:
// a quest line constellation / quest · Pause under the persistent header and above the
// persistent bottom bar (D44: the tabs are the way out), labelled status (official clock,
// Guardians), « Règles » beside Contrôle guidé and the mastery line under the commands.
// Every action clicks the existing control (openSky, attemptPause, tutorialHelp), so the
// attempt engine, clock, penalties and saves are untouched. Switching back restores V1.

// #1101: the V1 label carries the quest line and, appended, its qualification status;
// V2 shows both in full (wrapping) instead of one truncated string: the status joins the
// small constellation line so the grid keeps its height.
export function questLabelParts(label) {
  if (!label) return { quest: '', status: '' };
  const statusNode = label.querySelector?.('.badge-qualification-status');
  const quest = [...label.childNodes]
    .filter((node) => node !== statusNode)
    .map((node) => node.textContent)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  const status = (statusNode?.textContent ?? '').replace(/^[\s·]+/, '').trim();
  return { quest, status };
}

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
  let hintHome = null;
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
    const title = el('div', 'v2-play-title');
    // #1101: the full quest label and its qualification line, each wrapping on its own.
    title.append(el('small', 'v2-play-constellation'), el('strong', 'v2-play-quest'));
    const pause = el('button', 'v2-play-pause', t('board.pause'));
    pause.type = 'button';
    pause.addEventListener('click', () => $('attemptPause')?.click());
    // D44: the bottom bar is the way out; the quest line keeps title and Pause only.
    head.append(title, pause);
    journey.before(head);
    rules = el('button', 'v2-play-rules', t('v2.playRules'));
    rules.type = 'button';
    rules.addEventListener('click', () => $('tutorialHelp')?.click());
    // Restore the toolbar before the existing close handler returns focus to Indice.
    $('hintClose')?.addEventListener(
      'click',
      () => {
        if (hintHome) hintHome.controls.inert = false;
      },
      { capture: true },
    );
  }

  function sync() {
    if (!active || !head) return;
    if (hintHome) hintHome.controls.inert = !$('hintCard').hidden;
    // Mirrored V1 journey nodes: constellation title and quest label.
    const [title, label] = mirrored();
    const parts = questLabelParts(label);
    head.querySelector('.v2-play-constellation').textContent = [
      title?.textContent.trim(),
      parts.status,
    ]
      .filter(Boolean)
      .join(' · ');
    head.querySelector('.v2-play-quest').textContent = parts.quest;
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
      const hint = $('hintCard');
      if (hint && actions && !hintHome) {
        hintHome = { parent: hint.parentElement, next: hint.nextSibling, controls: actions };
        (reward || actions).after(hint);
        $('hintTitle')?.classList.add('visually-hidden');
      }
      observer ??= typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
      for (const node of [...mirrored(), $('attemptPause'), hint])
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
      const hint = $('hintCard');
      if (hint && hintHome?.parent?.isConnected) {
        hintHome.controls.inert = false;
        hintHome.parent.insertBefore(
          hint,
          hintHome.next?.parentNode === hintHome.parent ? hintHome.next : null,
        );
        $('hintTitle')?.classList.remove('visually-hidden');
      }
      hintHome = null;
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
