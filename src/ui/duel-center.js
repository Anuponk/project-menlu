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
