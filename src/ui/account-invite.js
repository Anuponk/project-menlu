// #1365 / #1355: the voluntary account invitation, one component for every origin.
// Playing never needs an account: the invitation is always optional, never stacked,
// never shown during a quest. Its buttons lead to the existing account screen.

import { SIGNUP_SOURCES } from '../analytics/signup-funnel.js';

// Where an invitation (or an explicit account request) comes from (#1360 categories).
export const INVITE_SOURCES = SIGNUP_SOURCES;
// Spontaneous invitations only (the moments the game chooses); the others are asked for.
export const SPONTANEOUS_SOURCES = Object.freeze(['quest_milestone', 'constellation']);

export const INVITE_PACING_KEY = 'lumenAccountInviteV1';
export const INVITE_PACING_MS = 72 * 3600 * 1000;

// At most one spontaneous invitation every 72 hours in total, kept on the device
// (reload, app closed). An explicit request (banner, ranking, Défis) is never paced.
export function createInvitePacing({
  storage,
  key = INVITE_PACING_KEY,
  now = () => Date.now(),
  interval = INVITE_PACING_MS,
} = {}) {
  const read = () => {
    try {
      const value = JSON.parse(storage.getItem(key) || 'null');
      return Number.isFinite(value?.at) ? value : null;
    } catch {
      return null;
    }
  };
  return {
    due() {
      const last = read();
      if (!last) return true;
      const age = now() - last.at;
      // A clock moved backwards never silences the invitation for ever.
      return !(age >= 0 && age < interval);
    },
    mark(source) {
      try {
        storage.setItem(key, JSON.stringify({ at: now(), source }));
      } catch {}
    },
    last: read,
  };
}

// The spontaneous moment of a first completion: the end of the discovery (quest 6),
// else the end of a constellation. A replay or an unfinished constellation is none.
export function inviteMomentFor({ quest, firstCompletion, discovery, constellationComplete }) {
  if (!quest || !firstCompletion) return null;
  if (quest.ordinal === discovery) return 'quest_milestone';
  if (constellationComplete) return 'constellation';
  return null;
}

const COPY = {
  quest_milestone: { titleKey: 'invite.milestoneTitle', copyKey: 'invite.milestoneCopy', continue: true },
  constellation: { titleKey: 'invite.constellationTitle', copyKey: 'invite.constellationCopy', continue: true },
  daily: { titleKey: 'invite.dailyTitle', copyKey: 'invite.dailyCopy', continue: false },
};
export const INVITE_BENEFITS = Object.freeze(['invite.benefitSave', 'invite.benefitDaily', 'invite.benefitDevices']);

// Builds the invitation into `host` (the dialog card or the Défis sheet).
// Returns the primary button, to give it the focus.
export function renderInvite(host, kind, { document, t, onSignup, onSignin, onContinue = null }) {
  const copy = COPY[kind] || COPY.constellation;
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (cls, text, action, key) => {
    const node = el('button', cls, text);
    node.type = 'button';
    node.dataset.invite = key;
    node.addEventListener('click', action);
    return node;
  };
  host.replaceChildren();
  host.dataset.inviteKind = kind;
  const title = el('h2', 'account-invite-title', t(copy.titleKey));
  title.id = 'accountInviteTitle-' + kind;
  host.append(el('div', 'install-icon', '✦'), title, el('p', 'account-invite-copy', t(copy.copyKey)));
  if (copy.continue) {
    const list = el('ul', 'account-invite-benefits');
    for (const key of INVITE_BENEFITS) list.append(el('li', '', t(key)));
    host.append(list, el('p', 'account-invite-note', t('invite.localNote')));
  }
  const actions = el('div', 'account-invite-actions');
  const primary = button(
    'primary',
    t(copy.continue ? 'invite.signupFree' : 'invite.signup'),
    onSignup,
    'signup',
  );
  actions.append(primary);
  if (copy.continue && onContinue) actions.append(button('', t('invite.continue'), onContinue, 'continue'));
  actions.append(button('account-invite-link', t('invite.signin'), onSignin, 'signin'));
  host.append(actions);
  return { primary, title };
}

// The dialog shown at a spontaneous moment. `show(kind, {onContinue})` returns false
// when another dialog is open (no stack of dialogs), true once shown.
export function createAccountInvite({ document, t, onSignup, onSignin, onShown = () => {}, onContinued = () => {} }) {
  const root = document.getElementById('accountInvite');
  const card = root?.querySelector('.install-card');
  let resume = null,
    kind = null;
  function close() {
    if (!root) return;
    root.hidden = true;
  }
  function continueGame() {
    const next = resume;
    resume = null;
    close();
    onContinued(kind);
    next?.();
  }
  function show(source, { onContinue = null } = {}) {
    if (!root || !card || !root.hidden) return false;
    if (document.querySelector('#accountOptin:not([hidden])')) return false;
    kind = source;
    resume = onContinue;
    const { primary, title } = renderInvite(card, source, {
      document,
      t,
      onSignup: () => {
        close();
        onSignup(source, resume);
        resume = null;
      },
      onSignin: () => {
        close();
        onSignin(source, resume);
        resume = null;
      },
      onContinue: continueGame,
    });
    root.setAttribute('aria-labelledby', title.id);
    root.hidden = false;
    primary.focus({ preventScroll: true });
    onShown(source);
    return true;
  }
  root?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !root.hidden) {
      event.stopPropagation();
      continueGame();
    }
  });
  return { show, close, continueGame, open: () => !!root && !root.hidden };
}
