// #1520: the two moments when the daily reminder is worth proposing, beside the morning
// recap: right after a first official Défi du jour, and when a phone that should receive the
// reminder no longer may (Android forgets the permission when Lumen is reinstalled).
// The dialog only borrows the existing band (#dailyPushOffer): its tap, its refusal and its
// « Plus tard » are the ones of daily-push.js. The system permission is asked from that tap
// only, never by itself: Android stops showing its dialog after a second refusal.
export const REMINDER_INVITE_KEY = 'lumenReminderInviteV1';
// Lets the victory animation over Défis finish.
export const REMINDER_AFTER_DAILY_MS = 2_500;

export const REMINDER_COPY = Object.freeze({
  after_daily: { titleKey: 'reminderInvite.dailyTitle', textKey: 'reminderInvite.dailyText' },
  phone_lost: { titleKey: 'reminderInvite.phoneTitle', textKey: 'reminderInvite.phoneText' },
});

// Per account, on this device: `daily` once for good, `phone` once until the phone may
// receive again, `day` the last Paris day the account was read for the second moment.
export function createReminderMemory({ storage, key = REMINDER_INVITE_KEY }) {
  const read = (owner) => {
    try {
      const value = JSON.parse(storage.getItem(key + ':' + owner) || 'null');
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  };
  return {
    read,
    set(owner, change) {
      try {
        storage.setItem(key + ':' + owner, JSON.stringify({ ...read(owner), ...change }));
      } catch {}
    },
  };
}

// After a daily: the account never chose anything about the reminder (revision 0), or has it
// on but not here. A reminder the player turned off is never proposed again, nor is one to a
// browser that answered « blocked » (only the Android app has a direct way out).
export function acceptsAfterDaily({ account, phone, direct }, state) {
  if (phone === 'blocked' && !direct) return false;
  return account === 'on' ? phone !== 'ready' : account === 'off' && state?.revision === 0;
}
// A phone that lost it: the account's reminder is on and this phone may not show it.
export const acceptsPhoneLost = ({ account, phone }) =>
  account === 'on' && (phone === 'allow' || phone === 'blocked');

// context(): {owner, day, enabled, safe}: `safe` is an idle Mon ciel.
// phone(): {where, permission, removed}: local facts only, no request.
export function setupReminderInvite({
  document,
  storage,
  t,
  offer,
  context,
  phone,
  freeAfterDaily,
  onEnabled = () => {},
  onClosed = () => {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
}) {
  const memory = createReminderMemory({ storage });
  let overlay = null,
    owner = null,
    opener = null,
    busy = false;

  function build(moment) {
    const el = (tag, classes, text) => {
      const node = document.createElement(tag);
      node.classList.add(...classes);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const root = el('div', ['daily-celebration', 'daily-closure', 'daily-morning', 'reminder-invite']);
    root.id = 'reminderInvite';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'reminderInviteTitle');
    const card = el('div', ['daily-celebration-card', 'daily-closure-card', 'daily-morning-card']);
    const cross = el('button', ['daily-closure-close'], '×');
    cross.type = 'button';
    cross.setAttribute('aria-label', t('app.close'));
    cross.onclick = close;
    const title = el('h2', [], t(REMINDER_COPY[moment].titleKey));
    title.id = 'reminderInviteTitle';
    const band = el('div', ['daily-morning-push']);
    card.append(cross, title, el('p', ['reminder-invite-text'], t(REMINDER_COPY[moment].textKey)), band);
    root.append(card);
    root.addEventListener('click', (event) => {
      if (event.target === root) close();
    });
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
      if (event.key !== 'Tab') return;
      const buttons = [...root.querySelectorAll('button')].filter(
        (button) => !button.hidden && !button.disabled && !button.closest('[hidden]'),
      );
      const index = buttons.indexOf(document.activeElement);
      if (event.shiftKey ? index <= 0 : index === buttons.length - 1) {
        event.preventDefault();
        buttons.at(event.shiftKey ? -1 : 0)?.focus();
      }
    });
    return { root, band, cross };
  }

  function dismiss() {
    if (!overlay) return false;
    offer.releaseOffer();
    overlay.remove();
    overlay = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    return true;
  }
  function close() {
    if (dismiss()) onClosed();
  }

  // One read of the account; nothing is shown when it changed or the screen is taken since.
  async function show(moment, accept, stillFree) {
    if (busy || overlay) return false;
    busy = true;
    const asked = context().owner;
    try {
      const { root, band, cross } = build(moment);
      let read = false;
      const offered = await offer.morningOffer(band, {
        accept: (model, state) => {
          read = true;
          return accept(model, state);
        },
        onLater: close,
        onEnabled: () => {
          close();
          onEnabled();
        },
      });
      if (!offered) return read ? 'refused' : false;
      if (context().owner !== asked || !stillFree()) {
        offer.releaseOffer();
        return false;
      }
      owner = asked;
      opener = document.activeElement;
      overlay = root;
      document.body.append(root);
      const first = [...band.querySelectorAll('button')].find(
        (button) => !button.hidden && !button.closest('[hidden]'),
      );
      (first ?? cross).focus({ preventScroll: true });
      return true;
    } finally {
      busy = false;
    }
  }

  return {
    open: () => !!overlay,
    close,
    // The account changed: its invitation leaves with it.
    sync() {
      if (overlay && context().owner !== owner) close();
    },
    // An official Défi du jour was just completed (never a training or a catch-up run).
    afterDaily() {
      const { owner: player } = context();
      if (!player || memory.read(player).daily) return;
      setTimer(async () => {
        if (context().owner !== player || !freeAfterDaily()) return;
        const shown = await show('after_daily', acceptsAfterDaily, freeAfterDaily);
        if (shown === true) memory.set(player, { daily: true });
      }, REMINDER_AFTER_DAILY_MS);
    },
    // The recap has just shown the same band: this phone was asked, not twice the same day.
    recapOffered() {
      const { owner: player, day } = context();
      if (player) memory.set(player, { day });
    },
    // Mon ciel idle, after the recap and the closure. At most one read a day, and only on an
    // installed app whose permission is missing.
    async wake() {
      const c = context();
      if (!c.owner || !c.day || !c.enabled || !c.safe || overlay || busy) return;
      const here = phone(),
        known = memory.read(c.owner);
      if (here.permission === 'granted') {
        if (known.phone) memory.set(c.owner, { phone: false });
        return;
      }
      if (!['android-app', 'ios-app'].includes(here.where) || here.permission === 'unsupported') return;
      if (here.removed || known.phone || known.day === c.day) return;
      const shown = await show('phone_lost', acceptsPhoneLost, () => context().safe);
      if (shown === true) memory.set(c.owner, { phone: true, day: c.day });
      else if (shown === 'refused') memory.set(c.owner, { day: c.day });
    },
  };
}
