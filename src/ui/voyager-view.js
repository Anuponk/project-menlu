// #1585 « Voyageur céleste »: the screens (Mon espace card, grades, distinctions, avatar), the
// new grade on the result screen, and the avatars next to names already on screen. Loaded only
// for an eligible account; remove() leaves the page as it was. It never computes a right:
// src/persistence/voyager.js brings the server's answer. Ranks, times and order are never touched.
import { DEFAULT_LOOK, GRADE_STEPS, GRADE_TRACKS, SLOTS, TITLE_TRACKS, celebration, roman, stepById, stepsOf } from '../campaign/voyager-catalogue.js';
import { avatarSvg, iconSvg, itemSvg, repairArt } from './voyager-avatar.js';
import { createCompetitionRanking } from './competition-ranking.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const ROWS = '.lumen-podium .lumen-step,.lumen-rank-row,.lumen-my-position,.duel-player,html[data-nav="preview"] .friend-row[data-nickname]';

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

export function createVoyagerView({ document: doc, t, locale, voyager, nickname, online, hold, onInvite, career = { inCompetition: () => false, open() {} } }) {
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
  const avatar = (model, look = model.look) => '<span class="voyager-avatar">' + avatarSvg(look, skyLevel(model), { large: true }) + '</span>';
  const condition = (step) => t(TITLE_TRACKS.includes(step.track) ? 'voyager.unlockTitle' : 'voyager.unlockGrade', { name: name(step) });
  const button = (action, label, { cls = '', attrs = '' } = {}) =>
    '<button type="button" data-voyager-do="' + esc(action) + '" class="' + cls + '"' + attrs + '>' + label + '</button>';
  const bar = (have, total, label) =>
    '<span class="voyager-bar" role="progressbar" aria-label="' + esc(label) + '" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + have + '"><i style="width:' +
    (total ? Math.round((100 * have) / total) : 100) + '%"></i></span>';
  // Milestones only: the XP a level asks for is never shown next to the XP owned (#1586).
  const progress = (next) =>
    '<span class="voyager-progress"><span>' + esc(number(next.have) + ' / ' + need(next.step)) + '</span>' + bar(next.have, next.need, t('voyager.next', { name: name(next.step) })) +
    (next.have >= next.need ? '<span>' + esc(t('voyager.almost')) + '</span>' : '') + '</span>';
  // « Termine 1, 3 puis 5 constellations. »: the numbers come from the catalogue.
  const tip = (track) => {
    const [a, b, c] = stepsOf(track).map((step) => step.target);
    return word('tip', track, { a, b, c });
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
      '<div class="voyager-links">' + button('grades', esc(t('voyager.grades'))) + button('titles', esc(t('voyager.titles'))) + button('avatar', esc(t('voyager.avatar'))) + (model.career && career.inCompetition() ? button('career', esc(t('voyager.career'))) : '') + '</div>'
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
    tipped = null,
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
          (at ? '<p class="voyager-next"><b>' + esc(t('voyager.next', { name: name(at.step) })) + '</b>' + progress(at) + '</p>' : '<p>' + esc(t('voyager.top')) + '</p>') +
          '<h3>' + esc(t('voyager.journey')) + '</h3><ol class="voyager-journey">' +
          GRADE_TRACKS.map((track) => {
            const steps = stepsOf(track);
            const reached = steps.filter((step) => GRADE_STEPS.indexOf(step) <= index);
            const here = model.grade.track === track;
            return (
              '<li data-state="' + (here ? 'now' : reached.length ? 'won' : 'locked') + '"' + (here ? ' aria-current="step"' : '') + '>' + iconSvg(track) +
              '<div>' + button('tip:' + track, '<strong>' + esc(word('name', track)) + '</strong><span class="voyager-info" aria-hidden="true">i</span>',
                { cls: 'voyager-tip-open', attrs: ' aria-label="' + esc(t('voyager.tipOpen', { name: word('name', track) })) + '" aria-expanded="' + (tipped === track) + '" aria-controls="voyagerTip-' + track + '"' }) +
              (here ? '<em>' + esc(t('voyager.current')) + '</em>' : '<small>' + esc(t(reached.length ? 'voyager.acquired' : 'voyager.locked')) + '</small>') + '</div>' +
              '<span class="voyager-pills" data-many="' + (steps.length > 3) + '">' + steps.map((step) => '<i data-won="' + reached.includes(step) + '"><span aria-hidden="true">' + roman(step.level) + '</span><span class="lumen-sr">' + esc(name(step) + ' · ' + t(reached.includes(step) ? 'voyager.acquired' : 'voyager.locked')) + '</span></i>').join('') + '</span>' +
              '<p class="voyager-tip" id="voyagerTip-' + track + '" role="status"' + (tipped === track ? '' : ' hidden') + '>' + esc(tip(track)) + '</p></li>'
            );
          }).join('') +
          '</ol><p class="voyager-note">' + esc(t('voyager.permanent')) + '</p>',
      };
    },
    titles: (model) => ({
      title: t('voyager.titles'),
      body:
        '<p class="voyager-note">' + esc(t('voyager.families')) + '</p><ul class="voyager-titles">' +
        model.titles.map(({ track, current, next }) =>
          '<li>' + button('title:' + track,
            iconSvg(track) + '<span><strong>' + esc(current ? name(current) : word('name', track)) + '</strong>' +
            (current ? '' : '<small>' + esc(t('voyager.locked')) + '</small>') + '<small>' + esc(word('goal', track)) + '</small>' +
            (next ? progress(next) : '<small>✓ ' + esc(t('voyager.acquired')) + '</small>') + '</span>',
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
          '<p class="voyager-note">' + esc(word('goal', track)) + '</p>' +
          (rule ? '<p class="voyager-note">' + esc(t('voyager.' + rule)) + '</p>' : '') +
          '<ol class="voyager-steps">' +
          steps.map((step) => {
            const won = model.earned.has(step.id), at = model.earned.get(step.id);
            const state = won ? 'won' : step === next?.step ? 'now' : 'locked';
            return '<li data-state="' + state + '"><b>' + roman(step.level) + '</b><span>' + esc(need(step)) + '</span><small>' +
              esc(won ? '✓ ' + (at ? t('voyager.acquiredOn', { date: date(at) }) : t('voyager.acquired')) : t(state === 'now' ? 'voyager.ongoing' : 'voyager.locked')) + '</small></li>';
          }).join('') +
          '</ol>' +
          (track === 'ambassador' && model.invites ? button('invite', esc(t('voyager.invite')), { cls: 'voyager-primary' }) : '') +
          (current ? button('wear:' + track, esc(t(worn ? 'voyager.removeTitle' : 'voyager.equipTitle')), { cls: 'voyager-primary', attrs: locked() }) : ''),
      };
    },
    avatar(model) {
      draft ??= { ...model.look };
      const coming = model.nextItem;
      const changed = SLOTS.some((key) => draft[key] !== model.look[key]);
      // A locked item can be tried on, never saved: its condition is said instead.
      const waiting = SLOTS.map((key) => model.items.find((item) => item.slot === key && item.id === draft[key])).find((item) => !item.unlocked);
      // The chosen look is shown at the top only; each tile shows its own item and nothing else.
      // The illustrated collection, whole from the start; a first drawing only for who earned it.
      const shelf = model.items.filter((item) => item.slot === slot && (item.art || item.unlocked)), art = shelf.filter((item) => item.art);
      const owned = art.filter((item) => item.unlocked).length;
      return {
        title: t('voyager.avatar'),
        body:
          '<div class="voyager-preview">' + avatar(model, draft) + '<span class="voyager-avatar">' + avatarSvg(draft, skyLevel(model)) + '</span></div>' +
          '<div class="voyager-tabs">' + SLOTS.map((key) => button('slot:' + key, esc(t('voyager.' + key)) + ' <small>' + model.items.filter((item) => item.slot === key && item.art).length + '</small>', { attrs: ' aria-pressed="' + (slot === key) + '"' })).join('') + '</div>' +
          '<p class="voyager-owned"><b>' + esc(t('voyager.owned', { count: owned, total: art.length })) + '</b></p><ul class="voyager-items">' +
          shelf.map((item) => {
            const chosen = draft[slot] === item.id, step = item.step && stepById(item.step);
            const state = !item.unlocked ? name(step) : chosen ? '✓ ' + t('voyager.equipped') : t('voyager.choose');
            return '<li>' + button('item:' + item.id,
              '<span class="voyager-avatar">' + itemSvg(slot, item.id, skyLevel(model)) + '</span><b>' + esc(itemName(item)) + '</b><small>' + (item.unlocked ? '' : '<span class="lumen-sr">' + esc(t('voyager.locked')) + ' · </span>') + esc(state) + '</small>',
              { attrs: ' aria-pressed="' + chosen + '" data-state="' + (item.unlocked ? 'won' : 'locked') + '"' }) + '</li>';
          }).join('') +
          '</ul>' +
          (waiting ? '<p class="voyager-wait" role="status">' + esc(condition(stepById(waiting.step))) + '</p>' : '') +
          (coming ? '<p class="voyager-next"><b>' + esc(t('voyager.nextItem')) + '</b> <span>' + esc(name(coming.unlockedBy) + ' · ' + itemName(coming)) + '</span></p>' : '') +
          button('save', esc(t(busy ? 'voyager.saving' : 'voyager.save')), { cls: 'voyager-primary', attrs: changed && !waiting ? locked() : ' disabled' }),
      };
    },
  };
  const locked = () => (busy || !online() ? ' disabled' : '');

  // --- The career ranking (#1598) --------------------------------------------------------
  // The shared podium and pages; order, ranks and XP come from the server. One board per tab,
  // read again at each opening and never rebuilt by a new answer about my own voyage.
  let scope = 'career';
  const boards = new Map();
  screens.career = () => ({
    title: t('voyager.career'),
    body:
      '<div class="voyager-tabs" data-two="true">' + [['career', 'careerAll'], ['month', 'careerMonth']].map(([key, label]) => button('scope:' + key, esc(t('voyager.' + label)), { attrs: ' aria-pressed="' + (scope === key) + '"' })).join('') + '</div>' +
      '<p class="voyager-note">' + esc(t('voyager.careerNote')) + '</p><div class="voyager-career"></div>',
  });
  function careerPages(shown, month, onPage) {
    const day = (at) => new Intl.DateTimeFormat(locale(), { dateStyle: 'long', timeZone: 'Europe/Paris' }).format(new Date(at));
    // A past month is over: its name says it. The first one only starts with the first proof.
    const since = (page) =>
      month && month !== page.firstMonth ? t('voyager.careerMonthOf', { month: monthName(month) })
      : month ? t('voyager.careerSince', { date: day(page.since) })
      : page.from ?? page.since ? t('voyager.careerSince', { date: day(page.from ?? page.since) }) : '';
    return createCompetitionRanking({
      document: doc, t,
      owner: () => voyager.active(),
      value: (row) => xp(row.xp),
      loadPage: (offset, limit) => voyager.career(shown, offset, limit, month),
      caption: (page) => [since(page), page.personal ? '' : t('voyager.careerOut')].join(' ').trim(),
      onPage,
    });
  }
  const monthName = (month) => new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + 'T12:00:00Z'));
  const monthAfter = (month, delta) => {
    const date = new Date(month + 'T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + delta);
    return date.toISOString().slice(0, 10);
  };
  // « ‹ décembre 2026 › » above the XP of the month. The months come from the server's answer:
  // without them (older server), the current month is shown alone.
  function careerMonths() {
    const root = doc.createElement('div'), bar = doc.createElement('div'), label = doc.createElement('strong');
    root.className = 'voyager-months';
    bar.className = 'v2-period';
    bar.hidden = true;
    label.className = 'v2-period-label';
    label.setAttribute('aria-live', 'polite');
    let current = null, first = null, month = null, board = null;
    const arrows = [[-1, '‹', 'voyager.prevMonth'], [1, '›', 'voyager.nextMonth']].map(([delta, text, key]) => {
      const arrow = doc.createElement('button');
      arrow.type = 'button';
      arrow.className = 'v2-sky-step';
      arrow.textContent = text;
      arrow.setAttribute('aria-label', t(key));
      arrow.onclick = () => {
        const next = monthAfter(month ?? current, delta);
        show(next === current ? null : next);
      };
      return arrow;
    });
    bar.append(arrows[0], label, arrows[1]);
    function draw() {
      const at = month ?? current;
      bar.hidden = !at || first === current;
      if (!at) return;
      label.textContent = monthName(at);
      arrows[0].disabled = at <= first;
      arrows[1].disabled = at >= current;
    }
    function show(next) {
      month = next;
      const before = board;
      before?.clear();
      board = careerPages('month', month, (page) => {
        if (!month) current = page.month ?? null;
        first = page.firstMonth ?? null;
        draw();
      });
      // The bar stays in place: the arrow keeps the focus.
      if (before) before.root.replaceWith(board.root);
      else root.replaceChildren(bar, board.root);
      draw();
      void board.load();
    }
    return { root, load: () => show(null), clear: () => board?.clear() };
  }
  // A new ranking: the dialog keeps its own, « Compétition » (#1598) another.
  const createCareer = (shown) => (shown === 'month' ? careerMonths() : careerPages(shown, null));
  function careerBoard() {
    if (!boards.has(scope)) {
      const board = createCareer(scope);
      boards.set(scope, board);
      void board.load();
    }
    return boards.get(scope).root;
  }
  function forgetBoards() {
    for (const board of boards.values()) board.clear();
    boards.clear();
  }
  // The way in, under the days of « Défis »: that page is drawn by v2-competition.js.
  function placeCareer() {
    const days = doc.querySelector('#v2Competition .v2-dates'), known = $('voyagerCareer');
    if (!days || !voyager.model()?.career || career.inCompetition()) return known?.remove();
    if (known?.previousElementSibling === days) return;
    known?.remove();
    const entry = doc.createElement('button');
    entry.type = 'button';
    entry.id = 'voyagerCareer';
    entry.innerHTML = iconSvg('champion') + '<span>' + esc(t('voyager.career')) + '</span><span aria-hidden="true">›</span>';
    entry.onclick = () => open('career', undefined, entry);
    days.after(entry);
  }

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
    root.querySelector('.voyager-career')?.append(careerBoard());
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
    root.addEventListener('click', (event) => {
      if (event.target === root) return leave();
      if (event.target === ask) return stay();
      if (tipped && !event.target.closest('[data-voyager-do],.voyager-tip')) return showTip(null);
      act(event);
    });
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (ask) return stay();
        if (tipped) return showTip(null);
        return leave();
      }
      if (event.key !== 'Tab') return;
      const items = [...root.querySelectorAll('button:not(:disabled)')].filter((node) => node.getClientRects().length && !node.closest('[inert]'));
      if (doc.activeElement === (event.shiftKey ? items[0] : items.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0]).focus();
      }
    });
    doc.body.append(root);
  }
  // #1601: the system Back closes this dialog and nothing else, like lumen-dialog.js.
  const history = win.history;
  let entry = null,
    leaving = 0;
  function remember() {
    if (leaving) return;
    try {
      const token = 'voyager' + Date.now().toString(36);
      history.pushState({ ...history.state, lumenDialog: token }, '');
      entry = token;
    } catch {
      /* Without an entry of its own, the dialog still closes by its cross and Escape. */
    }
  }
  function forget() {
    const mine = entry && history.state?.lumenDialog === entry;
    entry = null;
    if (!mine) return;
    leaving++;
    win.lumenDialogBack = true;
    history.back();
  }
  function onBack() {
    if (leaving) {
      leaving--;
      // Cleared once every popstate listener has run its own microtask.
      win.queueMicrotask(() => win.queueMicrotask(() => (win.lumenDialogBack = false)));
    } else if (entry && history.state?.lumenDialog !== entry) {
      entry = null;
      // Still open after the question or its cancelling: this dialog needs an entry again.
      if (ask) stay();
      else leave();
      if (!root.hidden) remember();
    }
  }
  win.addEventListener('popstate', onBack);
  function open(next, track, from = doc.activeElement) {
    if (!voyager.model()) return;
    if (!root) build();
    if (root.hidden) {
      remember();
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
    draft = tipped = null;
    status = '';
    forgetBoards();
    root.hidden = false;
    render();
    root.querySelector('.social-card').scrollTop = 0;
    root.querySelector('h2').focus({ preventScroll: true });
  }
  // Leaving the avatar with a choice not saved asks first. A locked item tried on cannot be saved:
  // alone it asks nothing, and it is left out of what is saved here.
  let ask = null,
    asked = null;
  function unsaved() {
    const model = voyager.model();
    if (view?.name !== 'avatar' || !draft || busy || !model) return null;
    const look = { ...model.look };
    for (const key of SLOTS) if (model.items.find((item) => item.slot === key && item.id === draft[key])?.unlocked) look[key] = draft[key];
    return SLOTS.some((key) => look[key] !== model.look[key]) ? look : null;
  }
  function leave() {
    if (!unsaved()) return close();
    asked = doc.activeElement;
    ask = doc.createElement('div');
    ask.className = 'voyager-ask';
    ask.innerHTML =
      '<div class="voyager-body" role="alertdialog" aria-modal="true" aria-labelledby="voyagerAskTitle" aria-describedby="voyagerAskText"><h2 id="voyagerAskTitle">' + esc(t('voyager.askTitle')) + '</h2><p id="voyagerAskText">' + esc(t('voyager.askText')) + '</p>' +
      button('keep', esc(t('voyager.save')), { cls: 'voyager-primary', attrs: locked() }) + button('discard', esc(t('voyager.askDiscard'))) + button('stay', esc(t('voyager.askStay'))) + '</div>';
    root.querySelector('.social-card').inert = true;
    root.append(ask);
    ask.querySelector('button:not(:disabled)').focus();
  }
  function stay() {
    if (!ask) return;
    ask.remove();
    ask = null;
    root.querySelector('.social-card').inert = false;
    (asked?.isConnected && asked !== doc.body ? asked : root.querySelector('h2')).focus({ preventScroll: true });
    asked = null;
  }
  async function keep() {
    const look = unsaved(), here = view;
    stay();
    if (look && (await equip(look)) && view === here) close();
  }
  function close() {
    if (!root || root.hidden) return;
    stay();
    root.hidden = true;
    forget();
    view = draft = null;
    forgetBoards();
    release?.();
    release = null;
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  }
  // One explanation at a time, inside its card: it hides nothing and the same button closes it.
  function showTip(track) {
    tipped = track;
    render();
    if (track) $('voyagerTip-' + track)?.scrollIntoView({ block: 'nearest' });
  }
  async function equip(look) {
    if (busy) return false;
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
    if (!view) return done;
    status = t(done ? 'voyager.saved' : 'voyager.saveFailed');
    if (done) draft = null;
    render();
    return done;
  }
  function act(event) {
    const node = event.target.closest('[data-voyager-do]');
    if (!node || node.disabled) return;
    event.stopPropagation();
    const [what, value] = node.dataset.voyagerDo.split(':');
    if (what === 'career' && career.inCompetition()) return career.open();
    if (what === 'close') return leave();
    if (what === 'discard') return close();
    if (what === 'stay') return stay();
    if (what === 'keep') return void keep();
    if (what === 'invite') return void onInvite(node);
    if (what === 'tip') return showTip(tipped === value ? null : value);
    if (what === 'slot') slot = value;
    else if (what === 'scope') scope = value;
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
    const { step, grade: isGrade, items, equipped } = news;
    const worn = equipped.map((item) => t(item.slot === 'frame' ? 'voyager.newFrame' : 'voyager.newHalo') + ' : ' + itemName(item));
    const others = items.filter((item) => !equipped.includes(item));
    const line = doc.createElement('button');
    line.type = 'button';
    line.id = 'voyagerNews';
    line.innerHTML = iconSvg(step.track) + '<span><small>' + esc(t(isGrade ? 'voyager.newGrade' : 'voyager.newTitle')) + '</small><strong>' + esc(t('voyager.youBecome', { name: name(step) })) + '</strong>' +
      worn.map((text) => '<small>' + esc(text) + '</small>').join('') +
      (others.length ? '<small>' + esc(t('voyager.unlocked', { items: [...new Set(others.map(itemName))].join(', ') })) + '</small>' : '') + '</span><span aria-hidden="true">›</span>';
    line.onclick = () => (isGrade ? open('grades', undefined, line) : open('title', step.track, line));
    reveal.querySelector('.sky-reveal-actions')?.before(line);
  }

  // --- Names already on screen ----------------------------------------------------------
  const plain = (node) => [...(node?.childNodes ?? [])].filter((child) => child.nodeType === 3).map((child) => child.data).join('').trim();
  function target(row) {
    if (row.matches('.is-mine,.lumen-my-position,.duel-me')) return { mine: true };
    // A simulated time has the starting avatar, like a player without one; its name is never sent.
    const simulated = row.querySelector('[data-companion-name]');
    if (simulated) return { simulated: simulated.dataset.companionName };
    const link = row.querySelector('[data-player]');
    return { who: link?.dataset.player ?? plain(row.querySelector('.duel-name,.ranking-name,.lumen-rank-name,.friend-name')) };
  }
  function dress(row, look, step, sky) {
    row.dataset.voyager = 'on';
    const face = doc.createElement('span');
    face.className = 'voyager-avatar';
    face.setAttribute('aria-hidden', 'true');
    const medalNode = row.querySelector('.lumen-medal');
    face.innerHTML = avatarSvg(look, sky, { large: !!medalNode });
    const label = doc.createElement('small');
    label.className = 'voyager-rank-grade';
    label.textContent = step ? name(step) : '';
    const holder = row.querySelector('.ranking-name,.lumen-rank-name,.duel-name,.friend-name') ?? row;
    if (medalNode) medalNode.prepend(face);
    else holder.prepend(face);
    holder.append(label);
    const worn = row.closest('.voyager-career') && !medalNode && stepById(look.title);
    if (!worn) return;
    const title = doc.createElement('small');
    title.className = 'voyager-rank-title';
    title.innerHTML = iconSvg(worn.track) + '<span>' + esc(name(worn)) + '</span>';
    holder.append(title);
  }
  const shownNames = new Set(), simulatedNames = new Set();
  async function decorate() {
    const model = voyager.model();
    if (!model) return;
    const rows = [...doc.querySelectorAll(ROWS)].filter((row) => !row.dataset.voyager);
    const title = $('playerCardTitle');
    const others = [], card = title && !title.dataset.voyager ? title.textContent.trim() : null;
    for (const row of rows) {
      row.dataset.voyager = 'seen';
      const { mine, who, simulated } = target(row);
      if (simulated ?? who) shownNames.add(simulated ?? who);
      if (mine) dress(row, { ...model.look, title: model.titles.find((title) => title.track === model.look.title)?.current?.id }, model.grade, skyLevel(model));
      else if (simulated) {
        simulatedNames.add(simulated);
        dress(row, DEFAULT_LOOK, null, 1);
      } else if (who) others.push([row, who]);
    }
    if (card) {
      title.dataset.voyager = 'seen';
      if (simulatedNames.has(card)) dress(title, DEFAULT_LOOK, null, 1);
      else if (shownNames.has(card)) others.push([title, card]);
    }
    if (!others.length) return;
    const looks = await voyager.looks(others.map(([, who]) => who));
    for (const [row, who] of others) {
      if (!row.isConnected || row.dataset.voyager === 'on') continue;
      const look = looks.get(who.toLowerCase().trim()) ?? DEFAULT_LOOK;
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
    placeCareer();
    if (changes.some((change) => [...change.addedNodes].some((node) => node.nodeType === 1 && !node.matches('.voyager-avatar,.voyager-rank-grade,.voyager-rank-title')))) soon();
  });
  observer.observe(doc.body, { childList: true, subtree: true });
  doc.addEventListener('error', repairArt, true);
  const reveal = $('skyReveal');
  const revealClosed = new win.MutationObserver(() => {
    if (reveal.hidden) {
      news = null;
      $('voyagerNews')?.remove();
    }
  });
  if (reveal) revealClosed.observe(reveal, { attributes: true, attributeFilter: ['hidden'] });

  function undress() {
    doc.querySelectorAll('.voyager-rank-grade,.voyager-rank-title,.voyager-avatar').forEach((node) => node.closest('#voyagerModal,#voyagerCard') || node.remove());
    doc.querySelectorAll('[data-voyager]:not(link)').forEach((node) => delete node.dataset.voyager);
  }
  return {
    open,
    createCareer,
    update({ fresh = [], equipped = {} } = {}) {
      const model = voyager.model();
      if (!model) return;
      const found = celebration({ ...model, fresh: fresh.map(stepById).filter(Boolean) });
      if (found) news = { ...found, equipped: model.items.filter((item) => equipped[item.slot] === item.id) };
      undress();
      renderCard(model);
      placeCareer();
      announce();
      soon();
      if (view && !busy) render();
    },
    remove() {
      observer.disconnect();
      doc.removeEventListener('error', repairArt, true);
      revealClosed.disconnect();
      win.clearTimeout(timer);
      close();
      win.removeEventListener('popstate', onBack);
      undress();
      $('mobileAccount')?.classList.remove('has-voyager');
      for (const id of ['voyagerCard', 'voyagerModal', 'voyagerNews', 'voyagerCareer']) $(id)?.remove();
      doc.querySelector('link[data-voyager]')?.remove();
    },
  };
}
