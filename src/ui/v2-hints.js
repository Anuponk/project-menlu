// #1084: two contextual hints at most (badges in Mon ciel, the daily challenge).
// Dismissible, shown once per account (intro flags), one at a time, never over the
// grid, a victory or a dialog. Presentation only: no rule, reward or network change.
export function createV2Hints({ document: doc, t, seen, markSeen }) {
  let current = null;

  function remove() {
    current?.remove();
    current = null;
  }

  function dismiss(kind) {
    markSeen(kind);
    if (current?.dataset.hint === kind) remove();
  }

  function show(kind, host, text) {
    if (current?.dataset.hint === kind && current.isConnected && current.parentElement === host)
      return;
    remove();
    const box = doc.createElement('div');
    box.className = 'v2-hint v2-hint-' + kind;
    box.dataset.hint = kind;
    box.setAttribute('role', 'note');
    const copy = doc.createElement('p');
    copy.textContent = text;
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'v2-hint-close';
    close.textContent = '✕';
    close.setAttribute('aria-label', t('v2.hintClose'));
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      dismiss(kind);
    });
    box.append(copy, close);
    host.append(box);
    current = box;
  }

  // The caller says where each hint may anchor right now; null means « not here ».
  function sync({ badgesButton = null, dailyTab = null, blocked = false } = {}) {
    if (blocked) return remove();
    if (badgesButton && !seen('badges'))
      return show(
        'badges',
        badgesButton.closest('.v2-detail-subline,.v2-detail-tools') ?? badgesButton.parentElement,
        t('v2.hintBadges'),
      );
    if (dailyTab && !seen('daily')) return show('daily', doc.body, t('v2.hintDaily'));
    remove();
  }

  return { sync, dismiss, remove, shown: () => current?.dataset.hint ?? null };
}
