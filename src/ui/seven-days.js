// #1085 · « Mes 7 derniers jours »: a personal recap in Mon espace, for a signed-in
// account, read on demand only. One bounded read when the section opens
// (lumen_my_seven_days), no polling, no pop-up, no notification. It counts what
// already exists (victory receipts and Daily Challenge attempts); it keeps no streak,
// compares with nobody and never tells the player what they missed. An indicator the
// server does not give is left out, never shown as zero.

// Opening the section again within this time shows the same recap without a read.
export const SEVEN_DAYS_CACHE_MS = 5 * 60 * 1000;
const ROWS = [
  ['quests', 'quests'],
  ['newQuests', 'new_quests'],
  ['badges', 'badges'],
  ['records', 'records'],
  ['dailies', 'dailies'],
];
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

export function sevenDaysModel(data) {
  if (!data || typeof data !== 'object') return { available: false };
  const rows = ROWS.map(([key, field]) => ({ key, value: count(data[field]) })).filter(
    (row) => row.value !== null,
  );
  const days = count(data.days);
  if (!rows.length && days === null) return { available: false };
  return {
    available: true,
    rows,
    days: days === null ? null : Math.min(days, 7),
    // Nothing played: an invitation, and no list of zeros.
    empty: rows.every((row) => row.value === 0) && !days,
  };
}

export function createSevenDays({ document, section, t, owner, rpc, now = Date.now }) {
  const body = section.querySelector('.my-space-body');
  let cache = null;
  let generation = 0;
  let loading = false;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function message(key) {
    const line = el('p', 'seven-days-status', t(key));
    line.setAttribute('role', 'status');
    body.replaceChildren(line);
  }
  function render(model) {
    if (!model.available) return message('sevenDays.unavailable');
    if (model.empty) {
      const invite = el('p', 'seven-days-empty', t('sevenDays.empty'));
      return body.replaceChildren(invite);
    }
    const list = el('dl', 'seven-days');
    const add = (label, value) => {
      const row = el('div', 'seven-days-row');
      row.append(el('dt', '', label), el('dd', '', value));
      list.append(row);
    };
    for (const row of model.rows) add(t('sevenDays.' + row.key), String(row.value));
    if (model.days !== null)
      add(t('sevenDays.days'), t('sevenDays.daysValue', { count: model.days }));
    body.replaceChildren(list, el('small', 'seven-days-note', t('sevenDays.note')));
  }

  async function load() {
    const account = owner();
    if (!account) return reset();
    if (cache?.owner === account && now() - cache.at < SEVEN_DAYS_CACHE_MS)
      return render(cache.model);
    if (loading) return;
    loading = true;
    const mine = ++generation;
    message('sevenDays.loading');
    let model = { available: false };
    try {
      const answer = await rpc('lumen_my_seven_days', { p_expected_user_id: account });
      if (!answer?.error) model = sevenDaysModel(answer?.data);
    } catch {}
    loading = false;
    // Another account, or the section emptied meanwhile: this answer is not shown.
    if (mine !== generation || owner() !== account) return section.open ? load() : undefined;
    if (model.available) cache = { owner: account, at: now(), model };
    render(model);
  }

  // The account changed: nothing of the previous one stays on screen.
  function reset() {
    generation++;
    cache = null;
    loading = false;
    section.open = false;
    body.replaceChildren();
  }

  // Called when a profile is ready: a different account starts from an empty section.
  let shownFor = null;
  function account(id) {
    if (id === shownFor) return;
    shownFor = id;
    reset();
  }

  section.addEventListener('toggle', () => {
    if (section.open) void load();
  });
  return { load, reset, account };
}
