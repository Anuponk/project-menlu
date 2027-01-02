// LUMEN V2 shell (#1081, PR 1 · D6, D7, D26, D27, D29, D34, D44).
// Chrome only: a bottom bar (Jouer, Mon ciel, Classements, Social), a bell and
// the Défi signal. Every destination is an existing V1 screen reached through its
// own stable id, so progression, attempts, rewards and social state stay owned by
// their modules. Switching the variant never touches the board, the clock or a save.
// Nothing renders unless the caller applies the variant (LUMEN Lab #1087 grant).

// Pure projection of the visible V1 surfaces onto the V2 chrome (unit tested).
export function shellState({
  mapOpen = false,
  hubOpen = false,
  hubView = 'menu',
  rankingOpen = false,
  blockingOverlay = false,
  dailyChip = null,
  socialCount = 0,
} = {}) {
  const tab = mapOpen
    ? 'sky'
    : hubOpen && hubView === 'rankings'
      ? 'rankings'
      : rankingOpen
        ? 'rankings'
        : hubOpen
          ? 'social'
          : 'play';
  // D44 (supersedes D11): the bar and the header stay on every screen, the board
  // included, so the way out of a grid is always the same; only celebrations,
  // tutorials and quest prompts cover them.
  const navVisible = !blockingOverlay;
  const count = Math.max(0, Math.floor(Number(socialCount) || 0));
  return {
    tab,
    navVisible,
    // D7: the bell lives outside the game, like the bar.
    bellVisible: !blockingOverlay,
    bellCount: count,
    bellText: count ? (count > 99 ? '99+' : String(count)) : '',
    // D29: gold dot while today's challenge is open and not played yet.
    dailyDot: !!dailyChip && dailyChip.hidden === false && dailyChip.state === 'open',
  };
}

// The sound control's own icons (the V1 header button is gone).
const SOUND_ICONS =
  '<svg class="icon icon-sound-on" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg><svg class="icon icon-sound-off" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';

// #1598: « Compétition » (the day's challenge, duels, rankings) and « Amis ».
const CUP =
  '<svg viewBox="0 0 24 24" width="20" height="20" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4c0 3 1.5 5 4 5M17 6h3c0 3-1.5 5-4 5M12 14v4M8.5 20h7"/></svg>';
const FRIENDS =
  '<svg viewBox="0 0 24 24" width="20" height="20" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 19c0-3.6 2.6-6 6-6s6 2.4 6 6M16 5a3 3 0 0 1 0 6M17.5 13.5c2 .8 3 2.8 3 5.5"/></svg>';
const TABS = [
  ['play', '▷', 'v2.navPlay'],
  ['sky', '✦', 'v2.navSky'],
  ['rankings', CUP, 'nav.competition'],
  ['social', FRIENDS, 'nav.friends'],
];
// Overlays above the navigation screens (victory, quest start, dialogs, tours…).
const BLOCKING = [
  'skyReveal',
  'successOverlay',
  'questStart',
  'tutorialOverlay',
  'endgameOverlay',
  'dailyCelebration',
];

// #1101 · E27 Social and E35 Mon espace: V2 section headings over the existing entries.
// Entries keep their ids, handlers and V1 order; V2 only regroups them (CSS order).
const GROUPS = [
  ['socialHubMenu', 'friends', 'v2.groupFriends'],
  ['socialHubMenu', 'duels', 'v2.groupDuels'],
  ['socialHubMenu', 'activity', 'v2.groupActivity'],
];

export const isV2Visible = (el) =>
  !!el && !el.hidden && (el.id !== 'successOverlay' || el.classList.contains('show'));

// Consultation and acknowledged results share the animation host, but do not block tabs.
export const isV2StableReveal = (el) =>
  isV2Visible(el) &&
  !el.dataset.sync &&
  (el.classList.contains('quest-review') || el.dataset.victoryPhase === 'combined');

// The shipped shell reuses the existing controls, including their listeners and role checks.
export function setupV2MySpace(document, t) {
  const byId = (id) => document.getElementById(id);
  const list = document.querySelector('#mobileAuthPopover .my-space-list');
  const account = byId('mySpaceAccount'),
    data = byId('mySpaceData'),
    about = byId('mySpaceAbout');
  function section(id, key, icon, rows) {
    const details = document.createElement('details');
    details.id = id;
    details.className = 'my-space-section';
    details.name = 'lumen-my-space';
    const summary = document.createElement('summary');
    const mark = document.createElement('span');
    mark.classList.add('my-space-icon');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = icon;
    const label = document.createElement('span');
    label.dataset.gameText = key;
    label.textContent = t(key);
    summary.append(mark, label);
    const body = document.createElement('div');
    body.className = 'my-space-body';
    body.append(...rows);
    details.append(summary, body);
    return details;
  }
  // #1349: one « Notifications » row opens the dedicated screen (notification-settings.js);
  // the V1 folding panels stay where V1 had them and are not shown in V2 (CSS).
  const preferences = section('mySpacePreferences', 'mySpace.preferences', '☷', [
    byId('gameLocaleSetting'),
    byId('mySpaceNotifications'),
  ]);
  const help = section('mySpaceHelp', 'mySpace.help', '?', [
    byId('betaFeedbackBtn'),
    byId('myReportsBtn'),
    byId('tutorialHelp'),
  ]);
  // #1085: personal recap, filled on demand when the section opens (seven-days.js).
  const recap = section('mySpaceSevenDays', 'sevenDays.title', '✦', []);
  recap.hidden = true;
  list.append(account, recap, preferences, help, data, about, byId('mySpaceShareLumen'));
  const guest = document.createElement('small');
  guest.id = 'mySpaceGuestAccount';
  guest.hidden = true;
  guest.dataset.gameText = 'account.guestCopy';
  guest.textContent = t('account.guestCopy');
  account.querySelector('.my-space-body').append(guest, byId('premiumStatsBtn'));
  const deletion = document.createElement('div');
  deletion.id = 'mySpaceDeletion';
  deletion.hidden = true;
  deletion.append(
    document.querySelector('.account-deletion-entry'),
    byId('eraseLumenAccount'),
    byId('eraseLumenConfirmPanel'),
  );
  data.querySelector('.my-space-body').append(deletion);
  for (const label of [
    byId('betaFeedbackBtn').querySelector('[data-game-text]'),
    byId('feedbackTitle'),
  ]) {
    label.dataset.gameText = 'mySpace.contact';
    label.textContent = t('mySpace.contact');
  }
}

export function createV2Shell({
  doc = document,
  t = (key) => key,
  onRankings = null,
  canRememberTab = () => true,
  // #1101: active (not consulted, not set aside) notifications; null falls back to the V1 badge.
  notificationCount = () => null,
  // Jouer V2: called before each tab change (the Jouer home decides between itself and
  // the board in progress; other tabs close it).
  onTab = () => {},
  getHeading = () => ({ label: t('sky.title') }),
  // #1115 lot 7: the shell drives functions, never hidden V1 buttons. The click fallbacks
  // only serve unit fixtures that still build the former controls.
  onSupport = () => {},
  soundSetting = null,
  social = null,
  onOpenSky = null,
  onCloseMap = null,
  dailyState = () => null,
  // #1078: told the navigation state at each render (screens opened, counted elsewhere).
  onState = null,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const root = doc.documentElement;
  const view = doc.defaultView;
  const history = view?.history;
  const primaryTabs = new Set(TABS.map(([tab]) => tab));
  let active = false;
  let historyScope;
  let historyActivation = 0;
  let nav;
  let barSize = null;
  let bell;
  let sound;
  let observer;
  let scheduled = false;
  let top;
  let context;
  let accountHome;

  // The success card is the one overlay shown by a class instead of `hidden`.
  const visible = (id) => isV2Visible($(id));
  const click = (id) => {
    const el = $(id);
    if (el && !el.disabled) el.click();
    return !!el;
  };

  function closeSurfaces({ keepMap = false, keepHub = false } = {}) {
    if (!keepMap && visible('mapModal')) onCloseMap ? onCloseMap() : click('closeMap');
    if (!keepHub && visible('socialHub')) social ? social.close() : click('socialHubClose');
    if (visible('groupRankingModal')) click('groupRankingClose');
    if (visible('v2Competition') || doc.body.dataset.v2CompetitionContext === 'true')
      click('v2CompetitionClose');
  }
  const go = {
    // Jouer: back to the board (the current quest), like « Reprendre ».
    play: () => closeSurfaces(),
    sky: () => {
      closeSurfaces({ keepMap: true });
      if (!visible('mapModal')) onOpenSky ? onOpenSky() : click('openSky');
    },
    social: () => {
      closeSurfaces({ keepHub: true });
      if (!visible('socialHub')) social ? social.open() : click('openSocial');
      else click('socialHubBack');
    },
    rankings: () => {
      // PR 4: the V2 Classements screen when provided, otherwise the social hub view.
      if (onRankings) {
        closeSurfaces();
        if (onRankings()) return;
      }
      go.social();
      click('socialRankings');
    },
    notifications: () => {
      go.social();
      click('socialNotifications');
    },
  };

  function selectTab(tab) {
    const before = snapshot();
    onTab(tab);
    go[tab]();
    const after = snapshot();
    if (!historyScope || !before.navVisible || !canRememberTab() || before.tab === after.tab)
      return;
    const state = history.state || {};
    const current = state.lumenV2Navigation;
    const entry = (tab) => ({ ...state, lumenV2Navigation: { scope: historyScope, tab } });
    try {
      if (current?.scope !== historyScope || current.tab !== before.tab)
        history.replaceState(entry(before.tab), '');
      history.pushState(entry(after.tab), '');
    } catch {
      // A browser can restrict same-document history. The selected tab is still usable.
    }
  }

  function restoreTab(event) {
    const entry = event.state?.lumenV2Navigation;
    if (!entry || !primaryTabs.has(entry.tab)) return;
    // Let the Défi's existing popstate handler leave its route first.
    queueMicrotask(() => {
      // #1115: a confirmation dialog removing its own entry is not a navigation
      // (e.g. « Abandonner et revenir au ciel » must stay in Mon ciel).
      if (doc.defaultView?.lumenDialogBack) return;
      if (!active || entry.scope !== historyScope || !canRememberTab()) return;
      const state = snapshot();
      if (state.navVisible && state.tab !== entry.tab) {
        onTab(entry.tab);
        go[entry.tab]();
      }
    });
  }

  function build() {
    nav = doc.createElement('nav');
    nav.id = 'v2Nav';
    nav.className = 'v2-nav';
    nav.setAttribute('aria-label', t('v2.nav'));
    for (const [key, icon, label] of TABS) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.dataset.v2Tab = key;
      const mark = doc.createElement('span');
      mark.className = 'v2-nav-icon';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = icon;
      const text = doc.createElement('span');
      text.dataset.gameText = label;
      text.textContent = t(label);
      button.append(mark, text);
      button.addEventListener('click', () => selectTab(key));
      nav.append(button);
    }
    bell = doc.createElement('button');
    bell.type = 'button';
    bell.id = 'v2Bell';
    bell.classList.add('v2-bell', 'head-icon');
    const icon = doc.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '🔔';
    const count = doc.createElement('span');
    count.className = 'v2-bell-count';
    count.setAttribute('aria-hidden', 'true');
    bell.append(icon, count);
    bell.addEventListener('click', () => go.notifications());
    // D26: sounds become a Mon espace setting driving the existing toggle.
    $('mySpaceSound')?.addEventListener('click', () => {
      if (soundSetting) soundSetting.toggle();
      else click('soundToggle');
      syncSound();
    });
    for (const [host, key, label] of GROUPS) {
      const list = $(host);
      if (!list) continue;
      const heading = doc.createElement('h3');
      heading.className = 'v2-only v2-group';
      heading.dataset.v2Group = key;
      heading.dataset.gameText = label;
      heading.textContent = t(label);
      list.append(heading);
    }
    const account = $('mobileAccount');
    top = doc.createElement('header');
    top.className = 'v2-top v2-only';
    const logo = doc.createElement('img');
    logo.src = '/icon.svg';
    logo.alt = t('page.title');
    context = doc.createElement('div');
    context.id = 'v2HeaderContext';
    // Sound in the header, left of the bell (recette V2): one tap drives the existing
    // toggle (same setting, same memory); its icons and action label mirror it.
    sound = doc.createElement('button');
    sound.type = 'button';
    sound.id = 'v2Sound';
    sound.classList.add('v2-sound', 'head-icon', 'v2-only');
    sound.innerHTML = SOUND_ICONS;
    sound.addEventListener('click', () => {
      if (soundSetting) soundSetting.toggle();
      else click('soundToggle');
      syncSound();
    });
    const support = doc.createElement('button');
    support.id = 'v2Support';
    support.type = 'button';
    support.classList.add('v2-support', 'head-icon');
    support.dataset.gameLabel = support.dataset.gameTitle = 'mySpace.contact';
    support.setAttribute('aria-label', t('mySpace.contact'));
    support.title = t('mySpace.contact');
    support.setAttribute('aria-haspopup', 'dialog');
    support.setAttribute('aria-controls', 'feedbackModal');
    support.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 12h6"/></svg>';
    support.addEventListener('click', () => onSupport(support));
    top.append(logo, context, support, sound, bell);
    if (account?.parentElement) {
      accountHome = { parent: account.parentElement, next: account.nextSibling };
      top.append(account);
    }
    doc.body.append(top);
    doc.body.append(nav);
    view?.addEventListener('popstate', restoreTab);
  }

  function syncSound() {
    const on = soundSetting ? soundSetting.enabled() : $('soundToggle')?.dataset.sound !== 'off';
    if (sound) {
      sound.dataset.sound = on ? 'on' : 'off';
      sound.setAttribute('aria-label', t(on ? 'app.mute' : 'app.unmute'));
      sound.title = t(on ? 'app.mute' : 'app.unmute');
    }
    const row = $('mySpaceSound');
    const state = $('mySpaceSoundState');
    if (!row || !state) return;
    row.setAttribute('aria-pressed', String(on));
    state.dataset.gameText = on ? 'v2.soundOn' : 'v2.soundOff';
    state.textContent = t(state.dataset.gameText);
  }

  function snapshot() {
    const chip = $('dailyChip');
    const hub = $('socialHub');
    return shellState({
      mapOpen: visible('mapModal'),
      hubOpen: !!hub && !hub.hidden,
      hubView: visible('socialRankingsView')
        ? 'rankings'
        : visible('socialNotificationsView')
          ? 'notifications'
          : 'menu',
      rankingOpen:
        visible('groupRankingModal') ||
        visible('v2Competition') ||
        doc.body.dataset.v2CompetitionContext === 'true',
      // The bonus-quest prompt belongs to the board: Mon ciel covers it (CSS) until resumed.
      blockingOverlay: BLOCKING.some(
        (id) =>
          visible(id) &&
          !(id === 'skyReveal' && isV2StableReveal($(id))) &&
          !(
            id === 'questStart' &&
            ['mapModal', 'socialHub', 'groupRankingModal', 'v2PlayHome', 'v2Competition'].some(
              visible,
            )
          ),
      ),
      dailyChip: dailyState() ?? (chip ? { hidden: chip.hidden, state: chip.dataset.state } : null),
      socialCount:
        notificationCount() ??
        social?.total?.() ??
        Number.parseInt($('socialBadge')?.hidden ? '0' : $('socialBadge')?.textContent, 10),
    });
  }

  function render() {
    scheduled = false;
    if (!active || !nav) return;
    const state = snapshot();
    try {
      onState?.(state);
    } catch {
      // Measurement never breaks the navigation.
    }
    if (!visible('v2Competition')) {
      const heading = getHeading();
      if (heading.node) {
        // #1255: a screen may place its own control (Mon ciel's chapter list). The same
        // node stays in place across renders, so it keeps its focus and its open list.
        if (context.firstChild !== heading.node || context.childNodes.length !== 1)
          context.replaceChildren(heading.node);
      } else {
        const label = doc.createElement(heading.back ? 'button' : 'strong');
        label.textContent = heading.label;
        if (heading.back) {
          label.type = 'button';
          label.onclick = heading.back;
        }
        context.replaceChildren(label);
      }
    }
    nav.hidden = !state.navVisible;
    root.dataset.v2Nav = state.navVisible ? 'on' : 'off';
    for (const button of nav.querySelectorAll('[data-v2-tab]')) {
      if (button.dataset.v2Tab === state.tab) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
      if (button.dataset.v2Tab === 'rankings') {
        button.classList.toggle('has-daily', state.dailyDot);
        button.setAttribute('aria-label', t('nav.competition'));
      }
    }
    syncSound();
    bell.hidden = !state.bellVisible;
    bell.querySelector('.v2-bell-count').textContent = state.bellText;
    // #1101: gold only while something is active; neutral otherwise.
    bell.classList.toggle('is-active', state.bellCount > 0);
    bell.setAttribute(
      'aria-label',
      state.bellCount ? t('v2.bellWithCount', { count: state.bellCount }) : t('v2.bell'),
    );
  }
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    (doc.defaultView?.requestAnimationFrame ?? setTimeout)(render);
  };

  function apply(on) {
    on = !!on;
    if (on === active) return;
    active = on;
    if (on) {
      if (!nav) build();
      if (accountHome) top.append($('mobileAccount'));
      historyScope = history ? view.performance.timeOrigin + ':' + ++historyActivation : null;
      root.dataset.ux = 'v2';
      observer ??= typeof MutationObserver === 'function' ? new MutationObserver(schedule) : null;
      const watched = [
        'mapModal',
        'socialHub',
        'socialRankingsView',
        'socialNotificationsView',
        'groupRankingModal',
        'socialBadge',
        'v2PlayHome',
        'mobileAuthPopover',
        ...BLOCKING,
      ];
      for (const id of watched) {
        const el = $(id);
        if (el && observer)
          observer.observe(el, {
            attributes: true,
            attributeFilter: ['hidden', 'data-state', 'class', 'data-victory-phase', 'data-sync'],
            childList: true,
            characterData: true,
            subtree: id === 'socialBadge',
          });
      }
      nav.hidden = false;
      bell.hidden = false;
      // #1610: the screens end above the bar, whatever its height (languages, text size, safe area).
      const Resize = view?.ResizeObserver;
      if (Resize && !barSize) {
        barSize = new Resize(() => {
          const height = Math.ceil(nav.getBoundingClientRect().height);
          if (height) root.style.setProperty('--v2-nav-space', height + 'px');
        });
        barSize.observe(nav, { box: 'border-box' });
      }
      render();
    } else {
      historyScope = null;
      observer?.disconnect();
      delete root.dataset.ux;
      delete root.dataset.v2Nav;
      if (nav) nav.hidden = true;
      if (bell) bell.hidden = true;
      if (accountHome) accountHome.parent.insertBefore($('mobileAccount'), accountHome.next);
    }
  }

  return { apply, render, active: () => active, go, header: () => context };
}
