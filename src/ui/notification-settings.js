// #1349 · V2 « Notifications » screen of Mon espace: one row in Préférences opens it, a back
// button returns. One switch « Rappel du Défi du jour » carries the account's choice; this
// device's permission and registration are shown below as technical information with the
// one action that fits. While the state is loading, or when it could not be read, there
// is no switch at all: nothing that looks like « off », nothing that invites.
// #1035: the friends' notifications, when the account is served, sit in the same screen,
// one switch per category. The bell (in the game) and the pushes (on the device) are two
// separate, titled sections. Presentation only: every state and action belongs to
// daily-push.js and social-push.js.

const SOCIAL_STATUS = {
  otherDevice: 'socialPush.friendOtherDevice',
  blocked: 'socialPush.blocked',
  unsupported: 'socialPush.unsupported',
};
const PHONE_STATUS = {
  ready: 'notif.phoneReady',
  allow: 'notif.phoneAllow',
  missing: 'notif.phoneMissing',
  repair: 'notif.phoneRepair',
};
const PHONE_ACTION = {
  allow: 'daily.pushOpenSettings',
  missing: 'notif.phoneEnrol',
  repair: 'notif.phoneRepairAction',
};

export function setupNotificationSettings({
  document,
  t,
  daily,
  social = null,
  podium = null,
  onPodiumChanged = () => {},
  season = () => null,
}) {
  const $ = (id) => document.getElementById(id);
  const panel = $('mobileAuthPopover');
  const row = $('mySpaceNotifications');
  const screen = $('notificationSettings');
  if (!panel || !row || !screen || !daily) return { open() {}, close() {}, isOpen: () => false };
  const back = $('notificationSettingsBack');
  const title = $('notificationSettingsTitle');
  const load = $('notifLoad');
  const retry = $('notifRetry');
  const block = $('notifDaily');
  const toggle = $('notifDailySwitch');
  const copy = $('notifDailyCopy');
  const seasonNote = $('notifDailySeason');
  const phone = $('notifPhone');
  const phoneTitle = $('notifPhoneTitle');
  const phoneStatus = $('notifPhoneStatus');
  const phoneAction = $('notifPhoneAction');
  const howTo = $('notifPhoneHowTo');
  const help = $('notifPhoneHelp');
  const recheck = $('notifPhoneRecheck');
  const test = $('notifPhoneTest');
  const remove = $('notifPhoneRemove');
  const notice = $('notifDailyNotice');
  const friends = $('notifFriends');
  const socialRows = () =>
    (social?.model().rows ?? []).map((item) => ({
      ...item,
      box: $('notifSocial' + item.name),
      toggle: $('notifSocial' + item.name + 'Switch'),
      status: $('notifSocial' + item.name + 'Status'),
      enrol: $('notifSocial' + item.name + 'Enrol'),
    }));
  const podiumBlock = $('notifPodium');
  const podiumToggle = $('notifPodiumSwitch');
  const podiumStatus = $('notifPodiumStatus');
  let podiumRead = 0;
  let open = false;
  let helpOpen = false;

  const setSwitch = (button, on, disabled) => {
    button.setAttribute('aria-checked', String(!!on));
    button.disabled = !!disabled;
  };

  function renderDaily() {
    const m = daily.model();
    // A guest has no account choice to show: no row, and the screen closes.
    row.hidden = m.account === 'guest';
    if (m.account === 'guest' && open) close({ focus: false });
    const known = m.account === 'on' || m.account === 'off';
    load.hidden = known;
    load.textContent = known
      ? ''
      : t(
          { failed: 'notif.failed', closed: 'daily.pushUnavailable' }[m.account] ?? 'notif.loading',
        );
    retry.hidden = m.account !== 'failed';
    block.hidden = !known;
    if (!known) return;
    const on = m.account === 'on';
    // Turning the reminder on needs a device able to receive it; cutting it never does.
    setSwitch(toggle, on, m.working || (!on && m.phone === 'unsupported'));
    copy.textContent = t('notif.dailyCopy', { device: m.device });
    const name = season();
    seasonNote.hidden = !name;
    seasonNote.textContent = name ? t('notif.dailySeason', { name }) : '';
    phone.hidden = m.phone === 'none';
    phoneTitle.textContent = t('notif.onDevice', { device: m.device });
    const blocked = m.phone === 'blocked';
    phoneStatus.textContent =
      m.phone === 'unsupported'
        ? t(
            m.helpKey === 'daily.pushUnsupportedIos'
              ? 'daily.pushUnsupportedIos'
              : 'daily.pushUnsupported',
          )
        : blocked
          ? t(
              m.held
                ? 'daily.pushChromeHeld'
                : m.stale
                  ? 'daily.pushRestartPhone'
                  : on
                    ? 'notif.phoneBlocked'
                    : 'notif.phoneBlockedOff',
              {
                device: m.device,
              },
            )
          : PHONE_STATUS[m.phone]
            ? t(PHONE_STATUS[m.phone], { device: m.device })
            : '';
    phone.dataset.state = m.phone;
    const action = blocked
      ? m.direct
        ? m.stale
          ? 'notif.retry'
          : 'daily.pushOpenSettings'
        : ''
      : PHONE_ACTION[m.phone];
    phoneAction.hidden = !action;
    phoneAction.textContent = action ? t(action, { device: m.device }) : '';
    // Blocked without the app's own bridge: the guided help and a re-check, as before.
    const guided = blocked && !m.direct;
    if (!guided) helpOpen = false;
    howTo.hidden = !guided;
    howTo.setAttribute('aria-expanded', String(helpOpen));
    help.hidden = !guided || !helpOpen;
    help.textContent = guided ? t(m.helpKey) : '';
    recheck.hidden = !guided;
    test.hidden = !m.canTest;
    remove.hidden = !m.removable;
    remove.textContent = t('notif.phoneRemove', { device: m.device });
    for (const button of [phoneAction, recheck, test, remove]) button.disabled = m.working;
    // The restart advice is already this phone's own status: never written twice.
    notice.textContent = m.working
      ? t('daily.pushWorking')
      : phoneStatus.textContent && m.notice.startsWith(phoneStatus.textContent)
        ? m.notice.slice(phoneStatus.textContent.length).trim()
        : m.notice;
  }

  function renderSocial() {
    let visible = false;
    // The button above answers for every row: none repeats the way to the settings.
    const { stale, direct } = daily.model();
    const above = stale || direct;
    for (const item of socialRows()) {
      if (!item.box || !item.toggle || !item.status || !item.enrol) continue;
      const shown = item.view !== 'hidden';
      visible ||= shown;
      item.box.hidden = !shown;
      if (!shown) continue;
      // An accord can always be ended; it can be given only where the device allows it.
      setSwitch(
        item.toggle,
        item.on,
        item.busy || (!item.on && (!item.offered || item.view !== 'off')),
      );
      const status =
        above && item.view === 'blocked' ? 'socialPush.blockedStale' : SOCIAL_STATUS[item.view];
      const key = item.working ? 'socialPush.working' : item.notice || status;
      item.status.textContent = key ? t(key) : '';
      item.enrol.hidden = !(item.view === 'otherDevice' && item.offered);
      item.enrol.disabled = item.busy;
    }
    friends.hidden = !visible;
  }

  function render() {
    renderDaily();
    if (open) renderSocial();
  }

  async function loadPodium(change) {
    if (!podiumToggle || !podiumStatus || !podiumBlock || !podium) return;
    const generation = ++podiumRead;
    podiumToggle.disabled = true;
    podiumStatus.textContent = '';
    try {
      const result = change === undefined ? await podium.read(true) : await podium.set(change);
      if (!open || generation !== podiumRead) return;
      if (!result) {
        podiumBlock.hidden = true;
        return;
      }
      podiumBlock.hidden = false;
      podiumBlock.dataset.state = 'ready';
      setSwitch(podiumToggle, result.enabled, false);
      if (change !== undefined) onPodiumChanged();
    } catch {
      if (open && generation === podiumRead && change !== undefined) {
        podiumStatus.textContent = t('notif.failed');
        podiumToggle.disabled = false;
      } else if (open && generation === podiumRead) {
        podiumBlock.hidden = true;
      }
    }
  }

  if (podiumToggle)
    podiumToggle.onclick = () =>
      void loadPodium(podiumToggle.getAttribute('aria-checked') !== 'true');

  function show() {
    renderDaily();
    if (open || row.hidden) return;
    open = true;
    helpOpen = false;
    panel.classList.add('my-space-sub');
    screen.hidden = false;
    row.setAttribute('aria-expanded', 'true');
    render();
    // One read of each service when the screen opens; the answers re-render it.
    daily.watch(true);
    social?.accountOpened();
    // Its place is kept while it is read, so nothing moves under the player's finger.
    if (podiumBlock) {
      podiumBlock.hidden = !podium;
      podiumBlock.dataset.state = 'loading';
    }
    void loadPodium();
    title.focus?.({ preventScroll: true });
  }

  function close({ focus = true } = {}) {
    if (!open) return;
    open = false;
    screen.hidden = true;
    panel.classList.remove('my-space-sub');
    row.setAttribute('aria-expanded', 'false');
    daily.watch(false);
    if (focus) row.focus?.({ preventScroll: true });
  }

  row.onclick = show;
  back.onclick = () => close();
  // Escape goes back one level; Mon espace's own handler closes the menu from its list.
  screen.addEventListener?.('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    close();
  });
  retry.onclick = () => {
    void daily.retry();
    social?.accountOpened();
  };
  toggle.onclick = () => void daily.setReminder(toggle.getAttribute('aria-checked') !== 'true');
  phoneAction.onclick = () => {
    const m = daily.model();
    void (m.phone === 'blocked' ? daily.openSystemSettings() : daily.enrolPhone());
  };
  howTo.onclick = () => {
    helpOpen = !helpOpen;
    renderDaily();
  };
  recheck.onclick = () => void daily.recheck();
  test.onclick = () => void daily.sendTest();
  remove.onclick = () => void daily.removePhone();
  for (const item of socialRows()) {
    if (!item.toggle || !item.enrol) continue;
    item.toggle.onclick = () =>
      void social.toggle(item.category, item.toggle.getAttribute('aria-checked') !== 'true');
    item.enrol.onclick = () => void social.enrol(item.category);
  }
  daily.onChange(render);
  social?.onChange(() => {
    if (open) renderSocial();
  });
  // Mon espace closed by any of its own ways: the next opening starts from its list.
  if (typeof MutationObserver === 'function' && panel.nodeType === 1)
    new MutationObserver(() => {
      if (panel.hidden) close({ focus: false });
    }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  render();
  return { open: show, close, isOpen: () => open };
}
