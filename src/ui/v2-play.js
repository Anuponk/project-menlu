// LUMEN V2 · game screen (#1081 PR 3 · D12, D44; Jouer redesign). Chrome only around the
// existing board, which is never re-rendered, resized by code or rewired here:
// - head: qualification kicker, « Constellation · Quête x/y », a discreet difficulty line
//   (no « n × n »), and the official clock with a reserved Rapidité band under it;
// - bar: Guardians (small label, large value), Pause and a ⋯ menu holding Options de
//   partie (Contrôle guidé), Règles and Quitter;
// - zone: a fixed area under the four commands for the mastery line or the hint text.
// The V1 nodes (clock, speed countdown, guardian counter, guided control) are moved with
// their ids, so the game keeps updating them; every action clicks the existing control
// (attemptPause, attemptAbandon, tutorialHelp). Switching back to V1 restores each node
// exactly where it was.

import { applyDailySkinBanner } from './daily-skin.js';

// #1101: the V1 label carries the quest line and, appended, its qualification status.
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

// « 8 × 8 · Difficulté : Maître » → « Difficulté : Maître » (the size stays in V1 only).
export function difficultyWithoutSize(text) {
  return String(text ?? '')
    .replace(/^\s*\d+\s*[×x]\s*\d+\s*·\s*/u, '')
    .trim();
}

// Pure heading model (unit tested): structured quest data when the game provides it,
// otherwise the mirrored V1 label, never truncated.
export function playHeading({ heading = null, label = { quest: '', status: '' }, t }) {
  const title = heading?.title
    ? heading.title
    : heading?.constellation && heading.position && heading.total
      ? heading.constellation +
        ' · ' +
        t('v2.playQuestOf', { position: heading.position, total: heading.total })
      : label.quest;
  return { kicker: heading?.kicker ?? label.status, title };
}

export function createV2Play({ document, t, getHeading = () => null }) {
  const $ = (id) => document.getElementById(id);
  const core = document.querySelector('.game-core');
  const journey = core?.querySelector('.journey');
  if (!core || !journey) return null;
  let active = false;
  let head;
  let bar;
  let zone;
  let menu;
  let menuButton;
  let maskTapSwallowed = false;
  let observer;
  const homes = new Map();
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (className, text, label) => {
    const node = el('button', className, text);
    node.type = 'button';
    if (label) node.setAttribute('aria-label', label);
    return node;
  };

  // Move a V1 node into the V2 layout, remembering its place for V1.
  function relocate(node, target, before = null) {
    if (!node || !target) return;
    if (!homes.has(node)) homes.set(node, { parent: node.parentElement, next: node.nextSibling });
    target.insertBefore(node, before);
  }
  function restoreAll() {
    for (const [node, home] of [...homes].reverse()) {
      if (!home.parent?.isConnected) continue;
      home.parent.insertBefore(node, home.next?.parentNode === home.parent ? home.next : null);
    }
    homes.clear();
  }

  function build() {
    head = el('div', 'v2-play-head');
    head.id = 'v2PlayHead';
    const info = el('div', 'v2-play-info');
    info.append(
      el('small', 'v2-play-kicker'),
      el('strong', 'v2-play-quest'),
      el('small', 'v2-play-difficulty'),
    );
    const clock = el('div', 'v2-play-clock');
    clock.append(el('small', 'v2-play-clock-label', t('v2.playClock')));
    const speed = el('small', 'v2-play-speed');
    speed.setAttribute('aria-hidden', 'true');
    clock.append(speed);
    head.append(info, clock);

    bar = el('div', 'v2-play-bar');
    bar.id = 'v2PlayBar';
    const guardians = el('div', 'v2-play-guardians');
    guardians.append(el('small', 'v2-play-guardians-label', t('v2.playGuardians')));
    const pause = button('v2-play-pause', t('board.pause'));
    pause.addEventListener('click', () => $('attemptPause')?.click());
    menuButton = button('v2-play-more', '•••', t('v2.playMenu'));
    menuButton.id = 'v2PlayMore';
    menuButton.setAttribute('aria-haspopup', 'dialog');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-controls', 'v2PlayMenu');
    menuButton.addEventListener('click', () => toggleMenu(menu.hidden));
    head.insertBefore(guardians, clock);
    bar.append(pause, menuButton);

    menu = el('div', 'v2-play-menu');
    menu.id = 'v2PlayMenu';
    menu.hidden = true;
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', t('v2.playMenu'));
    const options = el('section', 'v2-play-options');
    options.append(el('strong', 'v2-play-menu-title', t('v2.playOptions')));
    const rules = button('v2-play-menu-item', t('v2.playRules'));
    rules.dataset.v2Menu = 'rules';
    rules.addEventListener('click', () => {
      toggleMenu(false, false);
      $('tutorialHelp')?.click();
    });
    const quit = button('v2-play-menu-item', t('board.quit'));
    quit.dataset.v2Menu = 'quit';
    quit.addEventListener('click', () => {
      toggleMenu(false, false);
      $('attemptAbandon')?.click();
    });
    menu.append(options, rules, quit);
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        toggleMenu(false);
      }
    });
    document.addEventListener(
      'pointerdown',
      (event) => {
        maskTapSwallowed = false;
        if (!menu.hidden && !menu.contains(event.target) && event.target !== menuButton) {
          toggleMenu(false, false);
          // #1170: the tap that closes the menu must not also start or resume the game.
          maskTapSwallowed = !!event.target?.closest?.('#attemptMask');
        }
      },
      true,
    );
    document.addEventListener(
      'click',
      (event) => {
        if (!maskTapSwallowed) return;
        maskTapSwallowed = false;
        if (!event.target?.closest?.('#attemptMask')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
    bar.append(menu);

    zone = el('div', 'v2-play-zone');
    zone.id = 'v2PlayZone';
    document.defaultView?.addEventListener('resize', fitProgressToast);
    // Restore the commands before the existing close handler returns focus to Indice.
    $('hintClose')?.addEventListener(
      'click',
      () => {
        core.querySelector('.actions')?.removeAttribute('inert');
      },
      { capture: true },
    );
  }

  function toggleMenu(open, refocus = true) {
    if (!menu) return;
    menu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
    if (open) sync();
    if (open) menu.querySelector('input,button:not([hidden])')?.focus({ preventScroll: true });
    else if (refocus) menuButton.focus({ preventScroll: true });
  }

  // Static labels follow the language chosen in Mon espace (translateGameCopy sets <html lang>).
  function relabel() {
    head.querySelector('.v2-play-clock-label').textContent = t('v2.playClock');
    head.querySelector('.v2-play-guardians-label').textContent = t('v2.playGuardians');
    menuButton.setAttribute('aria-label', t('v2.playMenu'));
    menu.setAttribute('aria-label', t('v2.playMenu'));
    menu.querySelector('.v2-play-menu-title').textContent = t('v2.playOptions');
    menu.querySelector('[data-v2-menu="rules"]').textContent = t('v2.playRules');
    const brand = core.querySelector('.head h1');
    if (brand) brand.dataset.v2Title = t('v2.navPlay');
  }

  function fitProgressToast() {
    const toast = $('rewardToast');
    if (!active || !zone || !toast?.classList.contains('v2-progress')) return;
    // A hidden message needs no measure (it would force a layout on every move).
    if (!toast.classList.contains('show')) return;
    const box = zone.getBoundingClientRect();
    const bottom = $('v2Nav')?.getBoundingClientRect().top ?? innerHeight;
    toast.dataset.fits = box.height > 0 && box.bottom <= bottom + 1 &&
      toast.scrollHeight <= zone.clientHeight && toast.scrollWidth <= zone.clientWidth ? 'yes' : 'no';
  }

  function sync() {
    if (!active || !head) return;
    fitProgressToast();
    relabel();
    const actions = core.querySelector('.actions');
    const hint = $('hintCard');
    if (actions) actions.inert = !!hint && !hint.hidden;
    // A very long hint tightens its text to stay whole inside the reserved zone.
    if (hint && !hint.hidden) {
      hint.classList.remove('is-dense');
      const copy = hint.querySelector('.assist-copy');
      if (copy && copy.scrollHeight > hint.clientHeight - 12) hint.classList.add('is-dense');
    }
    const label = questLabelParts(journey.querySelector('.journey-quest-progress'));
    const model=getHeading();
    head.classList.toggle('is-daily',!!model?.daily);
    // #1353: the decor of the day's challenge, in a layer that takes no room.
    applyDailySkinBanner(head, model?.daily ? model.skin : null, { document, period: model?.skinPeriod ?? '' });
    const heading = playHeading({ heading:model, label, t });
    head.querySelector('.v2-play-clock-label').textContent = model?.daily ? heading.kicker : t('v2.playClock');
    head.querySelector('.v2-play-kicker').textContent = heading.kicker;
    head.querySelector('.v2-play-kicker').hidden = !heading.kicker;
    head.querySelector('.v2-play-quest').textContent = heading.title;
    const difficulty = $('difficulty');
    const level = difficultyWithoutSize(difficulty?.textContent);
    head.querySelector('.v2-play-difficulty').textContent = model?.daily ? model.date ?? '' : level;
    const countdown = $('speedCountdown');
    const speed = head.querySelector('.v2-play-speed');
    const remaining = Number(countdown?.dataset.remaining);
    const showSpeed = !!countdown && !countdown.hidden && Number.isFinite(remaining);
    speed.textContent = showSpeed ? t('v2.playSpeedLeft', { seconds: remaining }) : '';
    speed.classList.toggle('is-visible', showSpeed);
    const pause = $('attemptPause');
    const own = bar.querySelector('.v2-play-pause');
    own.hidden = !pause || pause.hidden;
    // Pause and resume share one control, as in V1.
    own.textContent = pause?.textContent.trim() || t('board.pause');
    own.classList.toggle('is-resume', own.textContent !== t('board.pause'));
    const quit = menu.querySelector('[data-v2-menu="quit"]');
    const abandon = $('attemptAbandon');
    const quitLabel = abandon?.textContent.trim() || t('board.quit');
    quit.hidden = !abandon || abandon.hidden;
    quit.textContent = quitLabel;
  }

  function apply(on) {
    on = !!on;
    if (on === active) return;
    active = on;
    if (on) {
      if (!head) build();
      journey.before(head);
      head.after(bar);
      // The persistent header names the tab, with the app icon, as Mon ciel does.
      const brand = core.querySelector('.head h1');
      if (brand) brand.dataset.v2Title = t('v2.navPlay');
      head.hidden = false;
      bar.hidden = false;
      const clockHost = head.querySelector('.v2-play-clock');
      relocate($('time')?.parentElement, clockHost, clockHost.querySelector('.v2-play-speed'));
      relocate($('count')?.parentElement, head.querySelector('.v2-play-guardians'));
      relocate(core.querySelector('.play-options'), menu.querySelector('.v2-play-options'));
      const actions = core.querySelector('.actions');
      if (actions) {
        actions.after(zone);
        zone.hidden = false;
        relocate($('rewardLive'), zone);
        relocate($('rewardToast'), zone);
        relocate($('hintCard'), zone);
        // The game's feedback line (e.g. hints refused during Esprit clair) shares the zone.
        relocate($('msg'), zone);
        $('hintTitle')?.classList.add('visually-hidden');
      }
      observer ??= typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
      for (const node of [
        journey,
        $('difficulty'),
        $('attemptPause'),
        $('attemptAbandon'),
        $('hintCard'),
      ])
        if (node && observer)
          observer.observe(node, {
            attributes: true,
            attributeFilter: ['hidden'],
            childList: true,
            characterData: true,
            subtree: true,
          });
      if (observer)
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
      if ($('speedCountdown') && observer)
        observer.observe($('speedCountdown'), {
          attributes: true,
          attributeFilter: ['hidden', 'data-remaining'],
        });
      sync();
    } else {
      observer?.disconnect();
      toggleMenu(false, false);
      core.querySelector('.actions')?.removeAttribute('inert');
      restoreAll();
      const brand = core.querySelector('.head h1');
      if (brand) delete brand.dataset.v2Title;
      $('hintTitle')?.classList.remove('visually-hidden');
      for (const node of [head, bar, zone]) if (node) node.hidden = true;
    }
  }

  return { apply, sync, fitProgressToast, active: () => active, closeMenu: () => toggleMenu(false, false) };
}
