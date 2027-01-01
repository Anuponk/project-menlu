// #1585 « Voyageur céleste »: the screens (Mon espace card, grades, distinctions, avatar), the
// new grade on the result screen, and the avatars next to names already on screen. Loaded only
// for an eligible account; remove() leaves the page as it was. It never computes a right:
// src/persistence/voyager.js brings the server's answer. Ranks, times and order are never touched.
import { GRADE_STEPS, GRADE_TRACKS, SLOTS, celebration, roman, stepById, stepsOf } from '../campaign/voyager-catalogue.js';
import { avatarSvg, iconSvg } from './voyager-avatar.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const ROWS = '.lumen-podium .lumen-step:not(.is-companion),.lumen-rank-row:not(.is-companion),.lumen-my-position,.duel-player';

export function voyagerStyles(document) {
  const href = new URL('./voyager.css', import.meta.url).href;
  const known = document.querySelector('link[data-voyager]');
  if (known) return Promise.resolve();
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.voyager = '';
  const ready = new Promise((resolve) => {
    link.onload = link.onerror = () => resolve();
  });
  document.head.append(link);
  return ready;
}

export function createVoyagerView({ document: doc, t, locale, voyager, nickname, online, hold, onInvite }) {
  const win = doc.defaultView;
  const $ = (id) => doc.getElementById(id);
  const word = (group, id, values) => t('voyager.' + group + '.' + id, values);
  const name = (step) => word('name', step.track) + ' ' + roman(step.level);
  const grade = (step) => '<span class="voyager-level">' + esc(name(step)) + '</span>';
  const itemName = (item) => word('item', item.id);
  const number = (value) => new Intl.NumberFormat(locale()).format(value);
  const xp = (value) => t('voyager.xp', { count: number(value) });
  const need = (step) => word('need', step.metric, { count: step.target });
  const skyLevel = (model) => (model.grade.track === 'sky_master' ? model.grade.level : 1);
  const avatar = (model, look = model.look) => '<span class="voyager-avatar">' + avatarSvg(look, skyLevel(model)) + '</span>';
  const button = (action, label, { cls = '', attrs = '' } = {}) =>
    '<button type="button" data-voyager-do="' + esc(action) + '" class="' + cls + '"' + attrs + '>' + label + '</button>';
  const bar = (have, total, label) =>
    '<span class="voyager-bar" role="progressbar" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + have + '"><i style="width:' +
    (total ? Math.round((100 * have) / total) : 100) + '%"></i></span>';
  // What is still missing: the milestone first, the XP only when it is the one that waits.
  const progress = (next) => {
    const waitsXp = next.have >= next.need && next.xp < next.needXp;
    const [have, total] = waitsXp ? [next.xp, next.needXp] : [next.have, next.need];
    const text = waitsXp ? number(have) + ' / ' + xp(total) : number(have) + ' / ' + need(next.step);
    return '<span class="voyager-progress"><span>' + esc(text) + '</span>' + bar(have, total, t('voyager.next', { name: name(next.step) })) + '</span>';
  };

  // --- Mon espace ---------------------------------------------------------------------
  function card(model) {
    const won = model.titles.filter((title) => title.current).sort((a, b) => b.current.level - a.current.level);
    const { current, best } = model.streak;
    return (
      '<div class="voyager-me">' + avatar(model) + '<div><strong>' + esc(nickname()) + '</strong>' + grade(model.grade) + '<small>' + esc(xp(model.xp)) + '</small></div></div>' +
      (model.next
        ? button('grades', '<span>' + esc(t('voyager.next', { name: name(model.next.step) })) + '</span>' + progress(model.next), { cls: 'voyager-line' })
        : button('grades', '<span>' + esc(t('voyager.top')) + '</span>', { cls: 'voyager-line' })) +
      (won.length ? '<div class="voyager-medals">' + won.slice(0, 3).map((title) => medal(title.current)).join('') + '</div>' : '') +
      '<p class="voyager-streak"><span>' + esc(t('voyager.streak')) + '</span> <b>' + esc(t('voyager.streakDays', { count: current, best })) + '</b></p>' +
      '<div class="voyager-links">' + button('grades', esc(t('voyager.grades'))) + button('titles', esc(t('voyager.titles'))) + button('avatar', esc(t('voyager.avatar'))) + '</div>'
    );
  }
  const medal = (step, state = 'won') =>
    '<span class="voyager-medal" data-state="' + state + '">' + iconSvg(step.track) + '<span>' + esc(name(step)) + '</span></span>';
  function renderCard(model) {
    let section = $('voyagerCard');
    if (!section) {
      const list = doc.querySelector('#mobileAuthPopover .my-space-list');
      if (!list) return;
      section = doc.createElement('section');
      section.id = 'voyagerCard';
      section.addEventListener('click', act);
      list.before(section);
    }
    section.setAttribute('aria-label', t('voyager.journey'));
    section.innerHTML = card(model);
    const account = $('mobileAccount');
    if (account) {
      let face = account.querySelector('.voyager-avatar');
      if (!face) {
        face = doc.createElement('span');
        face.className = 'voyager-avatar';
        account.prepend(face);
        account.classList.add('has-voyager');
      }
      face.innerHTML = avatarSvg(model.look, skyLevel(model));
    }
  }

  // --- The dialog ---------------------------------------------------------------------
  let root = null,
    view = null,
    origin = null,
    release = null,
    draft = null,
    slot = 'guardian',
    status = '',
    busy = false;
  const screens = {
    grades(model) {
      const index = GRADE_STEPS.indexOf(model.grade);
      const at = model.next;
      return {
        title: t('voyager.grades'),
        body:
          '<div class="voyager-hero">' + avatar(model) + '<div><small>' + esc(t('voyager.current')) + '</small>' + grade(model.grade) + '<small>' + esc(xp(model.xp)) + '</small></div></div>' +
          (at ? '<p class="voyager-next"><b>' + esc(t('voyager.next', { name: name(at.step) })) + '</b>' + progress(at) + '<small>' + esc(xp(at.needXp)) + '</small></p>' : '<p>' + esc(t('voyager.top')) + '</p>') +
          '<h3>' + esc(t('voyager.journey')) + '</h3><ol class="voyager-journey">' +
          GRADE_TRACKS.map((track) => {
            const steps = stepsOf(track);
            const reached = steps.filter((step) => GRADE_STEPS.indexOf(step) <= index);
            const here = model.grade.track === track;
            const next = steps.find((step) => GRADE_STEPS.indexOf(step) > index);
            return (
              '<li data-state="' + (here ? 'now' : reached.length ? 'won' : 'locked') + '"' + (here ? ' aria-current="step"' : '') + '>' + iconSvg(track) +
              '<div><strong>' + esc(word('name', track)) + '</strong>' + (here ? ' <em>' + esc(t('voyager.current')) + '</em>' : '') +
              '<small>' + esc(next ? roman(next.level) + ' · ' + need(next) + ' · ' + xp(next.xp) : t('voyager.acquired')) + '</small></div>' +
              '<span class="voyager-pills" data-many="' + (steps.length > 3) + '">' + steps.map((step) => '<i data-won="' + reached.includes(step) + '"><span aria-hidden="true">' + roman(step.level) + '</span><span class="lumen-sr">' + esc(name(step) + ' · ' + t(reached.includes(step) ? 'voyager.acquired' : 'voyager.locked')) + '</span></i>').join('') + '</span></li>'
            );
          }).join('') +
          '</ol><p class="voyager-note">' + esc(t('voyager.permanent')) + ' ' + esc(t('voyager.xpRule')) + '</p>',
      };
    },
    titles: (model) => ({
      title: t('voyager.titles'),
      body:
        '<p class="voyager-note">' + esc(t('voyager.families')) + '</p><ul class="voyager-titles">' +
        model.titles.map(({ track, current, next }) =>
          '<li>' + button('title:' + track,
            iconSvg(track) + '<span><strong>' + esc(current ? name(current) : word('name', track)) + '</strong>' +
            (next ? '<small>' + esc(name(next.step)) + '</small>' + progress(next) : '<small>✓ ' + esc(t('voyager.acquired')) + '</small>') + '</span>',
            { cls: 'voyager-title', attrs: ' data-state="' + (current ? 'won' : 'locked') + '"' }) + '</li>').join('') +
        '</ul>',
    }),
    title(model, track) {
      const { steps, current, next } = model.titles.find((title) => title.track === track);
      const rule = { duelist: 'duelRule', challenger: 'duelRule', podium: 'rankRule', champion: 'rankRule', daily_watch: 'dailyRule', ambassador: 'inviteRule' }[track];
      const worn = model.look.title === track;
      const date = (at) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(at));
      return {
        title: word('name', track),
        back: 'titles',
        body:
          '<div class="voyager-hero" data-state="' + (current ? 'won' : 'locked') + '">' + iconSvg(track) + '<div>' + (current ? grade(current) : '<span class="voyager-level">' + esc(t('voyager.locked')) + '</span>') + '</div></div>' +
          (next ? '<p class="voyager-next"><b>' + esc(t('voyager.next', { name: name(next.step) })) + '</b>' + progress(next) + '</p>' : '') +
          (rule ? '<p class="voyager-note">' + esc(t('voyager.' + rule)) + '</p>' : '') +
          '<ol class="voyager-steps">' +
          steps.map((step) => {
            const won = model.earned.has(step.id), at = model.earned.get(step.id);
            const state = won ? 'won' : step === next?.step ? 'now' : 'locked';
            return '<li data-state="' + state + '"><b>' + roman(step.level) + '</b><span>' + esc(need(step)) + '</span><small>' +
              esc(won ? '✓ ' + (at ? t('voyager.acquiredOn', { date: date(at) }) : t('voyager.acquired')) : t(state === 'now' ? 'voyager.ongoing' : 'voyager.locked')) + '</small></li>';
          }).join('') +
          '</ol>' +
          (track === 'ambassador' ? button('invite', esc(t('voyager.invite')), { cls: 'voyager-primary' }) : '') +
          (current ? button('wear:' + track, esc(t(worn ? 'voyager.removeTitle' : 'voyager.equipTitle')), { cls: 'voyager-primary', attrs: locked() }) : ''),
      };
    },
    avatar(model) {
      draft ??= { ...model.look };
      const coming = model.nextItem;
      const changed = SLOTS.some((key) => draft[key] !== model.look[key]);
      return {
        title: t('voyager.avatar'),
        body:
          '<div class="voyager-preview">' + avatar(model, draft) + '</div>' +
          '<div class="voyager-tabs">' + SLOTS.map((key) => button('slot:' + key, esc(t('voyager.' + key)), { attrs: ' aria-pressed="' + (slot === key) + '"' })).join('') + '</div>' +
          '<ul class="voyager-items">' +
          model.items.filter((item) => item.slot === slot).map((item) => {
            const chosen = draft[slot] === item.id, step = item.step && stepById(item.step);
            const state = !item.unlocked ? t('voyager.locked') + ' · ' + name(step) : chosen ? '✓ ' + t('voyager.equipped') : t('voyager.choose');
            return '<li>' + button('item:' + item.id,
              '<span class="voyager-avatar">' + avatarSvg({ ...draft, [slot]: item.id }, skyLevel(model)) + '</span><b>' + esc(itemName(item)) + '</b><small>' + esc(state) + '</small>',
              { attrs: ' aria-pressed="' + chosen + '"' + (item.unlocked ? '' : ' disabled') }) + '</li>';
          }).join('') +
          '</ul>' +
          (coming ? '<p class="voyager-next"><b>' + esc(t('voyager.nextItem')) + '</b> <span>' + esc(name(coming.unlockedBy) + ' · ' + itemName(coming)) + '</span></p>' : '') +
          '<p class="voyager-note">' + esc(t('voyager.preview')) + '</p><div class="voyager-sample">' + avatar(model, draft) + '<span><b>' + esc(nickname()) + '</b><small>' + esc(name(model.grade)) + '</small></span></div>' +
          button('save', esc(t(busy ? 'voyager.saving' : 'voyager.save')), { cls: 'voyager-primary', attrs: changed ? locked() : ' disabled' }),
      };
    },
  };
  const locked = () => (busy || !online() ? ' disabled' : '');

  function render() {
    const model = voyager.model();
    if (!model) return close();
    const { title, body, back } = screens[view.name](model, view.track);
    const focus = doc.activeElement?.closest?.('#voyagerModal [data-voyager-do]')?.dataset.voyagerDo;
    const head = root.querySelector('h2');
    head.textContent = title;
    const before = root.querySelector('.voyager-back');
    before.hidden = !back;
    before.dataset.voyagerDo = back ?? '';
    before.setAttribute('aria-label', t('voyager.back'));
    root.querySelector('.voyager-close').setAttribute('aria-label', t('app.close'));
    root.querySelector('.voyager-body').innerHTML = body;
    root.querySelector('.voyager-status').textContent = online() ? status : t('voyager.offline');
    if (focus) [...root.querySelectorAll('[data-voyager-do]')].find((node) => node.dataset.voyagerDo === focus && !node.disabled)?.focus({ preventScroll: true });
  }
  function build() {
    root = doc.createElement('div');
    root.id = 'voyagerModal';
    root.className = 'social-overlay';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'voyagerTitle');
    root.innerHTML =
      '<div class="social-card voyager-card"><div class="voyager-head"><button type="button" class="voyager-back" hidden><span aria-hidden="true">←</span></button>' +
      '<h2 id="voyagerTitle" tabindex="-1"></h2><button type="button" class="voyager-close" data-voyager-do="close"><span aria-hidden="true">×</span></button></div>' +
      '<p class="voyager-status" role="status"></p><div class="voyager-body"></div></div>';
    root.addEventListener('click', (event) => (event.target === root ? close() : act(event)));
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        return close();
      }
      if (event.key !== 'Tab') return;
      const items = [...root.querySelectorAll('button:not(:disabled)')].filter((node) => node.getClientRects().length);
      if (doc.activeElement === (event.shiftKey ? items[0] : items.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
    });
    doc.body.append(root);
  }
  function open(next, track, from = doc.activeElement) {
    if (!voyager.model()) return;
    if (!root) build();
    if (root.hidden) {
      // Mon espace closes behind it: its button takes the focus back.
      const inMenu = from?.closest?.('#mobileAuthPopover');
      origin = inMenu ? $('mobileAccount') : from;
      release = hold();
      if (inMenu) {
        inMenu.hidden = true;
        origin?.setAttribute('aria-expanded', 'false');
      }
    }
    view = { name: next, track };
    draft = null;
    status = '';
    root.hidden = false;
    render();
    root.querySelector('.social-card').scrollTop = 0;
    root.querySelector('h2').focus({ preventScroll: true });
  }
  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    view = draft = null;
    release?.();
    release = null;
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  }
  async function equip(look) {
    if (busy) return;
    busy = true;
    status = t('voyager.saving');
    render();
    let done = false;
    try {
      await voyager.equip(look);
      done = true;
    } catch {
      /* Said below; the last saved avatar stays. */
    }
    busy = false;
    if (!view) return;
    status = t(done ? 'voyager.saved' : 'voyager.saveFailed');
    if (done) draft = null;
    render();
  }
  function act(event) {
    const node = event.target.closest('[data-voyager-do]');
    if (!node || node.disabled) return;
    event.stopPropagation();
    const [what, value] = node.dataset.voyagerDo.split(':');
    if (what === 'close') return close();
    if (what === 'invite') return void onInvite(node);
    if (what === 'slot') slot = value;
    else if (what === 'item') draft[slot] = value;
    else if (what === 'save') return void equip({ ...voyager.model()?.look, ...draft });
    else if (what === 'wear') {
      const look = voyager.model()?.look;
      return look && void equip({ ...look, title: look.title === value ? null : value });
    } else return open(what, value, node);
    status = '';
    render();
  }

  // --- The result screen --------------------------------------------------------------
  // One quiet line in the existing result: no dialog, no step added before « Quête suivante ».
  let news = null;
  function announce() {
    const reveal = $('skyReveal'), model = voyager.model();
    $('voyagerNews')?.remove();
    if (!news || !model || !reveal || reveal.hidden) return;
    const { step, grade: isGrade, items } = news;
    const line = doc.createElement('button');
    line.type = 'button';
    line.id = 'voyagerNews';
    line.innerHTML = iconSvg(step.track) + '<span><small>' + esc(t(isGrade ? 'voyager.newGrade' : 'voyager.newTitle')) + '</small><strong>' + esc(t('voyager.youBecome', { name: name(step) })) + '</strong>' +
      (items.length ? '<small>' + esc(t('voyager.unlocked', { items: items.map(itemName).join(', ') })) + '</small>' : '') + '</span><span aria-hidden="true">›</span>';
    line.onclick = () => (isGrade ? open('grades', undefined, line) : open('title', step.track, line));
    reveal.querySelector('.sky-reveal-actions')?.before(line);
  }

  // --- Names already on screen ----------------------------------------------------------
  const plain = (node) => [...(node?.childNodes ?? [])].filter((child) => child.nodeType === 3).map((child) => child.data).join('').trim();
  function target(row) {
    if (row.matches('.is-mine,.lumen-my-position,.duel-me')) return { mine: true };
    const link = row.querySelector('[data-player]');
    return { who: link?.dataset.player ?? (row.matches('.duel-player') ? plain(row.querySelector('.duel-name')) : row.title) };
  }
  function dress(row, look, step, sky) {
    row.dataset.voyager = 'on';
    const face = doc.createElement('span');
    face.className = 'voyager-avatar';
    face.setAttribute('aria-hidden', 'true');
    face.innerHTML = avatarSvg(look, sky);
    const label = doc.createElement('small');
    label.className = 'voyager-rank-grade';
    label.textContent = step ? name(step) : '';
    const holder = row.querySelector('.ranking-name,.lumen-rank-name,.duel-name') ?? row;
    const medalNode = row.querySelector('.lumen-medal');
    if (medalNode) medalNode.prepend(face);
    else holder.prepend(face);
    holder.append(label);
  }
  async function decorate() {
    const model = voyager.model();
    if (!model) return;
    const rows = [...doc.querySelectorAll(ROWS)].filter((row) => !row.dataset.voyager);
    const title = $('playerCardTitle');
    const others = [];
    for (const row of rows) {
      row.dataset.voyager = 'seen';
      const { mine, who } = target(row);
      if (mine) dress(row, model.look, model.grade, skyLevel(model));
      else if (who) others.push([row, who]);
    }
    if (title && !title.dataset.voyager) {
      title.dataset.voyager = 'seen';
      others.push([title, title.textContent.trim()]);
    }
    if (!others.length) return;
    const looks = await voyager.looks(others.map(([, who]) => who));
    for (const [row, who] of others) {
      const look = looks.get(who.toLowerCase().trim());
      if (!look || !row.isConnected || row.dataset.voyager === 'on') continue;
      const step = stepById(look.grade);
      dress(row, look, step, step?.track === 'sky_master' ? step.level : 1);
    }
  }
  let timer = null;
  const soon = () => {
    timer ??= win.setTimeout(() => {
      timer = null;
      void decorate();
    }, 200);
  };
  // Text changes (the clock) are ignored: only new elements can hold a name.
  const observer = new win.MutationObserver((changes) => {
    if (changes.some((change) => [...change.addedNodes].some((node) => node.nodeType === 1 && !node.matches('.voyager-avatar,.voyager-rank-grade')))) soon();
  });
  observer.observe(doc.body, { childList: true, subtree: true });
  const reveal = $('skyReveal');
  const revealClosed = new win.MutationObserver(() => {
    if (reveal.hidden) {
      news = null;
      $('voyagerNews')?.remove();
    }
  });
  if (reveal) revealClosed.observe(reveal, { attributes: true, attributeFilter: ['hidden'] });

  function undress() {
    doc.querySelectorAll('.voyager-rank-grade,.voyager-avatar').forEach((node) => node.closest('#voyagerModal,#voyagerCard') || node.remove());
    doc.querySelectorAll('[data-voyager]:not(link)').forEach((node) => delete node.dataset.voyager);
  }
  return {
    open,
    update(fresh = []) {
      const model = voyager.model();
      if (!model) return;
      const found = celebration({ ...model, fresh: fresh.map(stepById).filter(Boolean) });
      if (found) news = found;
      undress();
      renderCard(model);
      announce();
      soon();
      if (view && !busy) render();
    },
    remove() {
      observer.disconnect();
      revealClosed.disconnect();
      win.clearTimeout(timer);
      close();
      undress();
      $('mobileAccount')?.classList.remove('has-voyager');
      for (const id of ['voyagerCard', 'voyagerModal', 'voyagerNews']) $(id)?.remove();
      doc.querySelector('link[data-voyager]')?.remove();
    },
  };
}
