// #1598: « Jouer · Mon ciel · Compétition · Amis », shown to one account before any opening.
// Two conditions: the administrator capability, read from the server at each start, and the
// switch of the Administration menu, kept on this device for that account. Without both, the
// screens stay exactly as they are. Nothing here changes a rule, a save or a right.
const KEY = 'lumenNavPreviewV1';

const CUP =
  '<svg viewBox="0 0 24 24" width="20" height="20" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4c0 3 1.5 5 4 5M17 6h3c0 3-1.5 5-4 5M12 14v4M8.5 20h7"/></svg>';
const FRIENDS =
  '<svg viewBox="0 0 24 24" width="20" height="20" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 19c0-3.6 2.6-6 6-6s6 2.4 6 6M16 5a3 3 0 0 1 0 6M17.5 13.5c2 .8 3 2.8 3 5.5"/></svg>';
export const PREVIEW_TABS = Object.freeze({
  play: ['v2.navPlay', '▷'],
  sky: ['v2.navSky', '✦'],
  rankings: ['nav.competition', CUP],
  social: ['nav.friends', FRIENDS],
});

export function createNavPreview({ document, storage, owner, allowed, onChange = () => {} }) {
  const wanted = () => {
    try {
      return !!owner() && storage.getItem(KEY) === owner();
    } catch {
      return false;
    }
  };
  let shown = false;
  const active = () => shown;
  // After a sign-in, a sign-out, the answer about the rights, or the switch.
  function sync() {
    const next = allowed() && wanted();
    if (next === shown) return shown;
    shown = next;
    if (next) document.documentElement.dataset.nav = 'preview';
    else delete document.documentElement.dataset.nav;
    onChange(next);
    return shown;
  }
  function toggle() {
    if (!allowed()) return shown;
    try {
      if (wanted()) storage.removeItem(KEY);
      else storage.setItem(KEY, owner());
    } catch {
      // Refused storage: the screens stay as they are.
    }
    return sync();
  }
  return { active, sync, toggle };
}

// « Duels » in three parts, over the one history of « Mes défis » (#1570): same cards, same
// buttons, same verdicts. Opening it reads that history; nothing is computed here.
export function createDuelCenter({ document, t, history, load, render, onClick, renderTraining, onChallenge, onShown = () => {} }) {
  const PARTS = { received: ['play'], sent: ['waiting', 'archived', 'unanswered'], finished: ['finished'] };
  let host = null,
    part = 'received',
    state = 'idle';
  const shown = () => !!host?.isConnected;
  const size = (key) => {
    const h = history();
    return key === 'sent' ? (h?.waiting?.length ?? 0) : (h?.[PARTS[key][0]]?.length ?? 0);
  };
  function refresh() {
    if (!shown()) return;
    const h = history();
    for (const tab of host.querySelectorAll('[data-duels]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.duels === part));
      const count = tab.dataset.duels === 'finished' ? 0 : size(tab.dataset.duels);
      tab.querySelector('.v2-tab-count').textContent = count ? String(count) : '';
    }
    const list = host.querySelector('.v2-duels-list');
    const open = !!list.querySelector('.history-archived')?.open;
    const only = Object.fromEntries(PARTS[part].map((key) => [key, h?.[key] ?? []]));
    const empty = !PARTS[part].some((key) => only[key].length);
    if (empty) {
      const note = document.createElement('p');
      note.className = 'social-note';
      note.textContent = t(state === 'loading' ? 'duel.loading' : 'nav.duelsEmpty');
      list.replaceChildren(note);
    } else list.innerHTML = render(only);
    const archived = list.querySelector('.history-archived');
    if (archived && open) archived.open = true;
    host.querySelector('.v2-duels-training').hidden = part !== 'finished';
  }
  function mount(target) {
    host = target;
    const names = { received: t('nav.duels.received'), sent: t('nav.duels.sent'), finished: t('nav.duels.finished') };
    const head = document.createElement('div');
    head.className = 'v2-duels-head';
    const title = document.createElement('h3');
    title.textContent = t('nav.myDuels');
    const challenge = document.createElement('button');
    challenge.type = 'button';
    challenge.className = 'v2-duels-new';
    challenge.textContent = '+ ' + t('playerCard.challenge');
    challenge.onclick = onChallenge;
    head.append(title, challenge);
    const tabs = document.createElement('div');
    tabs.classList.add('v2-ranking-tabs', 'is-hub', 'is-rankings');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', t('nav.myDuels'));
    for (const key of Object.keys(PARTS)) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.dataset.duels = key;
      const count = document.createElement('span');
      count.className = 'v2-tab-count';
      tab.append(names[key], count);
      tab.onclick = () => {
        part = key;
        refresh();
      };
      tabs.append(tab);
    }
    const list = document.createElement('div');
    list.className = 'v2-duels-list';
    list.addEventListener('click', onClick);
    const training = document.createElement('div');
    training.classList.add('v2-duels-training', 'virtual-duels');
    host.replaceChildren(head, tabs, list, training);
    part = 'received';
    state = 'loading';
    refresh();
    void renderTraining(training);
    Promise.resolve(load()).finally(() => {
      state = 'ready';
      if (host !== target || !shown()) return;
      refresh();
      onShown();
    });
  }
  return { mount, refresh, shown };
}
