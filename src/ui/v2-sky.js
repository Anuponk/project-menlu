// LUMEN V2 · Mon ciel overview (#1081 PR 2 · D1, D3–D6, D9, D14, D15, D18, D20, D29).
// Presentation only, inside the existing Mon ciel dialog and only under the V2 shell.
// Counts come from the catalogue and the loaded progress (celestialScope); access
// from the same decisions as V1 (accessible packs, unlocked constellations). Opening
// a constellation, the shop, the daily challenge or resuming reuses V1 entry points.
import { celestialMastered, celestialScope } from './celestial-progress.js';
import { astronomicalIllumination, astronomicalPrimarySvg } from './astronomical-reference-svg.js';
import { adventureDisplayName } from './adventure-copy.js';
import { attachSwipe } from './v2-swipe.js';

// D15: quests and badges count alike; 100 % is reserved to mastery.
export function completionPercent(scope) {
  const available = (scope?.total ?? 0) + (scope?.possible ?? 0);
  if (!available) return 0;
  if (celestialMastered(scope)) return 100;
  return Math.min(
    99,
    Math.floor((100 * ((scope.completed ?? 0) + (scope.earned ?? 0))) / available),
  );
}

// D3/D20: one state per card, each with a symbol and a label (never colour only).
export function constellationState(scope, { accessible = true } = {}) {
  if (!accessible) return 'locked';
  if (celestialMastered(scope)) return 'mastered';
  if (scope.total && scope.completed === scope.total) return 'complete';
  return scope.completed ? 'active' : 'new';
}

const BADGE_MARKS = [
  ['speed', '⚡'],
  ['autonomy', '🧠'],
  ['noError', '✓'],
  ['mastery', '✦'],
];
const MARKS = { mastered: '✦', complete: '✓', active: '◐', new: '○', locked: '🔒' };
const LABELS = {
  mastered: 'v2.stateMastered',
  complete: 'v2.stateComplete',
  active: 'v2.stateActive',
  new: 'v2.stateNew',
  locked: 'v2.stateLocked',
};

// Pure model of one adventure page (unit tested).
export function skyOverviewModel({ pack, progress, questsOf, packQuests, unlocked = () => true }) {
  if (!pack) return null;
  const cards = (pack.constellations ?? []).map((entry) => {
    const scope = celestialScope(progress, questsOf(entry));
    const open = !!pack.accessible && unlocked(entry, pack);
    const state = constellationState(scope, { accessible: !!pack.accessible });
    return { entry, scope, state, open, percent: completionPercent(scope) };
  });
  const scope = celestialScope(progress, packQuests(pack));
  return { pack, cards, scope, percent: completionPercent(scope) };
}

export function createV2Sky({
  document,
  t,
  getModel,
  getProgress,
  getSelectedPackId,
  questsOf,
  packQuests,
  unlocked,
  displayName = (entry) => entry.label,
  resumeOrdinal = () => null,
  dailyState = () => null,
  onConstellation,
  onLocked,
  onResume,
  onDaily,
  questInfo = () => ({ state: 'locked' }),
  // #1101: the caller's place on this quest's ranking (bounded grouped read), or null.
  questRank = () => null,
  // #1101: « À compléter » is kept in code but not offered on the V2 detail.
  detailFilter = false,
  onQuest = () => {},
  factButton = () => null,
}) {
  const host = document.querySelector('#mapModal .map-sheet');
  if (!host) return null;
  const root = document.createElement('section');
  root.id = 'v2Sky';
  root.className = 'v2-sky';
  root.hidden = true;
  host.querySelector('#skyNavigation')?.before(root) ?? host.append(root);
  let packId = null;
  let badgeView = false;
  // D2/D10/D14: the detail keeps its constellation, and its « À compléter » filter
  // survives constellation and adventure arrows.
  let detailId = null;
  let filter = false;
  let revealed = null;
  // D45: swipe = the arrows (adventure on the overview, constellation in the detail).
  attachSwipe(root, (delta) => (detailId ? detailStep(delta) : step(delta)));

  const packs = () => (getModel()?.skies ?? []).flatMap((sky) => sky.packs ?? []);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function figure(entry, scope) {
    const projection = astronomicalIllumination(entry, scope.completed, scope.total);
    if (!projection) return el('span', 'v2-card-figure');
    const pts = projection.figure.pts;
    const xs = pts.map(([x]) => x);
    const ys = pts.map(([, y]) => y);
    const minX = Math.min(...xs) - 12;
    const minY = Math.min(...ys) - 12;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'v2-card-figure');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute(
      'viewBox',
      [minX, minY, Math.max(...xs) - minX + 12, Math.max(...ys) - minY + 12].join(' '),
    );
    svg.innerHTML = astronomicalPrimarySvg(entry, scope.completed, scope.total);
    return svg;
  }

  function step(delta, origin) {
    const all = packs();
    const index = all.findIndex((pack) => pack.id === packId);
    const next = all[index + delta];
    if (!next) return false;
    // D18: a locked adventure opens the shop; the current page stays.
    if (!next.accessible) {
      onLocked(next, origin);
      return true;
    }
    packId = next.id;
    render();
    root.querySelector(`[data-v2-step="${delta}"]:not(:disabled)`)?.focus({ preventScroll: true });
    return true;
  }

  function render() {
    root.dataset.mode = detailId ? 'detail' : 'overview';
    if (detailId) {
      renderDetail();
      return;
    }
    const all = packs();
    if (!packId || !all.some((pack) => pack.id === packId)) packId = getSelectedPackId();
    const pack = all.find((item) => item.id === packId) ?? all[0];
    const model = skyOverviewModel({
      pack,
      progress: getProgress(),
      questsOf,
      packQuests,
      unlocked,
    });
    root.replaceChildren();
    if (!model) return;
    const index = all.indexOf(pack);

    const summary = el('div', 'v2-sky-summary');
    const head = el('div', 'v2-sky-head');
    head.append(el('h3', 'v2-sky-adventure', adventureDisplayName(pack, t) || t('sky.adventure')));
    const arrows = el('div', 'v2-sky-arrows');
    for (const [delta, mark, label] of [
      [-1, '‹', 'v2.previousAdventure'],
      [1, '›', 'v2.nextAdventure'],
    ]) {
      const button = el('button', 'v2-sky-step', mark);
      button.type = 'button';
      button.dataset.v2Step = String(delta);
      button.setAttribute('aria-label', t(label));
      button.disabled = !all[index + delta];
      button.addEventListener('click', () => step(delta, button));
      if (delta < 0) arrows.append(button, el('span', 'v2-sky-page', index + 1 + '/' + all.length));
      else arrows.append(button);
    }
    head.append(arrows);
    const totals = el('div', 'v2-sky-totals');
    totals.append(
      el(
        'span',
        '',
        t('v2.skyTotals', {
          completed: model.scope.completed,
          total: model.scope.total,
          earned: model.scope.earned,
          possible: model.scope.possible,
        }),
      ),
      el('strong', 'v2-sky-percent', model.percent + ' %'),
    );
    const bar = el('progress', 'v2-sky-progress');
    bar.max = 100;
    bar.value = model.percent;
    bar.setAttribute('aria-label', t('v2.skyPercent', { percent: model.percent }));
    summary.append(head, totals, bar);

    const actions = el('div', 'v2-sky-actions');
    const ordinal = resumeOrdinal();
    if (ordinal) {
      const resume = el('button', 'v2-sky-resume', t('v2.skyResume', { ordinal }));
      resume.type = 'button';
      resume.addEventListener('click', () => onResume());
      actions.append(resume);
    }
    refreshDaily(actions);

    const heading = el('div', 'v2-sky-section');
    heading.append(el('h3', '', t('v2.constellations')));
    const toggle = el('button', 'v2-sky-badges', t('v2.badges'));
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', String(badgeView));
    toggle.addEventListener('click', () => {
      badgeView = !badgeView;
      render();
      root.querySelector('.v2-sky-badges')?.focus({ preventScroll: true });
    });
    heading.append(toggle);

    const grid = el('div', 'v2-sky-grid' + (badgeView ? ' show-badges' : ''));
    for (const card of model.cards) {
      const button = el('button', 'v2-card');
      button.type = 'button';
      button.dataset.state = card.state;
      button.dataset.constellationId = card.entry.id;
      button.style.setProperty('--card-progress', card.percent + '%');
      const name = displayName(card.entry);
      const state = t(LABELS[card.state]);
      button.setAttribute('aria-label', t('v2.cardLabel', { name, state, percent: card.percent }));
      button.append(figure(card.entry, card.scope), el('strong', 'v2-card-name', name));
      const line = el('span', 'v2-card-state');
      line.append(el('span', '', MARKS[card.state]), ' ' + state);
      button.append(line, el('strong', 'v2-card-percent', card.percent + ' %'));
      if (badgeView) {
        const counts = el('span', 'v2-card-badges');
        for (const [key, mark] of [
          ['speed', '⚡'],
          ['autonomy', '🧠'],
          ['noError', '✓'],
          ['mastery', '✦'],
        ])
          counts.append(el('span', '', mark + (card.scope.badges?.[key] ?? 0)));
        button.append(counts);
      }
      button.addEventListener('click', () => {
        if (!pack.accessible) onLocked(pack, button);
        else if (card.open) openDetail(card.entry);
      });
      button.setAttribute('aria-disabled', String(pack.accessible && !card.open));
      grid.append(button);
    }
    root.append(summary, actions, heading, grid);
  }

  function openDetail(entry) {
    detailId = entry.id;
    revealed = null;
    onConstellation(entry);
    render();
    root.querySelector('.v2-detail-back')?.focus({ preventScroll: true });
  }

  function closeDetail() {
    const id = detailId;
    detailId = null;
    render();
    root.querySelector(`[data-constellation-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function detailStep(delta, origin) {
    const all = packs();
    const pack = all.find((item) => item.constellations?.some((c) => c.id === detailId));
    const list = pack?.constellations ?? [];
    const next = list[list.findIndex((c) => c.id === detailId) + delta];
    if (next) openDetail(next);
    else origin?.blur?.();
    return !!next;
  }

  // D14: top arrows open the first constellation of the neighbouring adventure.
  function detailAdventure(delta, origin) {
    const all = packs();
    const index = all.findIndex((item) => item.constellations?.some((c) => c.id === detailId));
    const next = all[index + delta];
    if (!next) return;
    if (!next.accessible) {
      onLocked(next, origin);
      return;
    }
    packId = next.id;
    const first = next.constellations?.[0];
    if (first) openDetail(first);
  }

  function refreshDaily(actions = root.querySelector('.v2-sky-actions')) {
    if (!actions) return;
    const daily = dailyState();
    // #1101: today's unplayed Défi is the primary (gold) action and « Reprendre » steps
    // back to secondary; once played (or closed) the resume button leads again.
    actions.classList.toggle('is-daily-first', daily === 'open');
    const previous = actions.querySelector('.v2-daily-card');
    if (previous?.dataset.v2Daily === daily) return;
    if (!daily) {
      previous?.remove();
      return;
    }
    const card = el('button', 'v2-daily-card');
    card.classList.add('is-' + daily);
    card.type = 'button';
    card.dataset.v2Daily = daily;
    const title = el('strong', '', t(daily === 'done' ? 'v2.dailyDone' : 'daily.chip'));
    if (daily === 'open') title.prepend(el('span', 'v2-daily-dot'));
    const label =
      daily === 'open' ? 'v2.dailyOpen' : daily === 'done' ? 'v2.dailyRanking' : 'v2.dailyClosed';
    card.append(title, el('small', '', t(label)));
    card.disabled = daily === 'closed';
    card.addEventListener('click', () => onDaily());
    if (previous) {
      const focused = document.activeElement === previous;
      previous.replaceWith(card);
      if (focused && !card.disabled) card.focus({ preventScroll: true });
    } else actions.append(card);
  }

  function renderDetail() {
    const all = packs();
    const pack = all.find((item) => item.constellations?.some((c) => c.id === detailId));
    const entry = pack?.constellations.find((c) => c.id === detailId);
    root.replaceChildren();
    if (!entry) {
      detailId = null;
      render();
      return;
    }
    packId = pack.id;
    const quests = questsOf(entry);
    const scope = celestialScope(getProgress(), quests);
    const index = all.indexOf(pack);

    const top = el('div', 'v2-detail-top');
    const back = el('button', 'v2-detail-back', '‹ ' + t('v2.navSky'));
    back.type = 'button';
    back.addEventListener('click', closeDetail);
    const arrows = el('div', 'v2-sky-arrows');
    arrows.append(
      el('span', 'v2-detail-adventure', adventureDisplayName(pack, t) || t('sky.adventure')),
    );
    for (const [delta, mark, label] of [
      [-1, '‹', 'v2.previousAdventure'],
      [1, '›', 'v2.nextAdventure'],
    ]) {
      const button = el('button', 'v2-sky-step', mark);
      button.type = 'button';
      button.dataset.v2AdventureStep = String(delta);
      button.setAttribute('aria-label', t(label));
      button.disabled = !all[index + delta];
      button.addEventListener('click', () => detailAdventure(delta, button));
      arrows.append(button);
    }
    top.append(back, arrows);

    const card = el('div', 'v2-detail-card');
    card.dataset.state = constellationState(scope);
    card.append(figure(entry, scope));
    const copy = el('div', 'v2-detail-copy');
    copy.append(
      el('h3', 'v2-detail-name', displayName(entry)),
      el('span', '', t('v2.detailQuests', { completed: scope.completed, total: scope.total })),
    );
    const counts = el('span', 'v2-card-badges');
    for (const [key, mark] of BADGE_MARKS)
      counts.append(el('span', '', mark + (scope.badges?.[key] ?? 0)));
    copy.append(counts);
    card.append(copy, el('strong', 'v2-detail-percent', completionPercent(scope) + ' %'));

    const tools = el('div', 'v2-detail-tools');
    const fact = factButton(entry);
    if (fact) {
      fact.classList.add('v2-detail-fact');
      fact.append(' ' + t('v2.factSheet'));
      tools.append(fact);
    }
    if (detailFilter) {
      const toggle = el('button', 'v2-detail-filter', t('v2.filterMissing'));
      toggle.type = 'button';
      toggle.setAttribute('aria-pressed', String(filter));
      toggle.addEventListener('click', () => {
        filter = !filter;
        render();
        root.querySelector('.v2-detail-filter')?.focus({ preventScroll: true });
      });
      tools.append(toggle);
    }

    const list = el('ol', 'v2-quest-rows');
    let shown = 0;
    for (const [position, quest] of quests.entries()) {
      const info = questInfo(quest);
      const held = celestialScope(getProgress(), [quest]).badges ?? {};
      if (
        detailFilter &&
        filter &&
        info.state === 'solved' &&
        BADGE_MARKS.every(([key]) => held[key])
      )
        continue;
      shown++;
      // #1101: 1 to 10 within the constellation; ids and other screens keep their ordinals.
      const number = position + 1;
      const rank = questRank(quest);
      const place = Number.isInteger(rank) && rank > 0 ? rank : null;
      const item = el('li');
      const row = el('button', 'v2-quest-row');
      row.type = 'button';
      row.dataset.questId = quest.id;
      row.dataset.state = info.state;
      row.append(el('strong', 'v2-quest-number', String(number)));
      row.append(
        el(
          'span',
          'v2-quest-status',
          info.state === 'solved'
            ? (info.time ?? '✓')
            : info.state === 'ready'
              ? t('v2.questToPlay')
              : '🔒',
        ),
      );
      // Personal place on the quest ranking, beside the best official time; empty without one.
      row.append(el('span', 'v2-quest-rank', place ? t('v2.questRank', { place }) : ''));
      const slots = el('span', 'v2-quest-badges');
      for (const [key, mark] of BADGE_MARKS) {
        const slot = el('span', 'v2-quest-badge' + (held[key] ? ' is-earned' : ''), mark);
        slot.setAttribute('aria-hidden', 'true');
        slots.append(slot);
      }
      row.append(slots);
      row.setAttribute(
        'aria-label',
        [
          t('v2.questRow', {
            ordinal: number,
            status:
              info.state === 'solved'
                ? t('v2.questSolved')
                : info.state === 'ready'
                  ? t('v2.questToPlay')
                  : t('v2.stateLocked'),
            badges: BADGE_MARKS.filter(([key]) => held[key]).length,
          }),
          info.state === 'solved' && info.time ? t('v2.questBest', { time: info.time }) : null,
          place ? t('v2.questPlace', { place }) : null,
        ]
          .filter(Boolean)
          .join(', '),
      );
      item.append(row);
      if (info.state === 'locked') {
        // D9: touching a locked row reveals its prerequisite instead of failing silently.
        const reason = el('p', 'v2-quest-reason', info.lockReason || t('v2.stateLocked'));
        reason.id = 'v2Reason-' + quest.id;
        reason.hidden = revealed !== quest.id;
        row.setAttribute('aria-expanded', String(revealed === quest.id));
        row.setAttribute('aria-controls', reason.id);
        row.addEventListener('click', () => {
          revealed = revealed === quest.id ? null : quest.id;
          render();
          root.querySelector(`[data-quest-id="${quest.id}"]`)?.focus({ preventScroll: true });
        });
        item.append(reason);
      } else row.addEventListener('click', () => onQuest(quest));
      list.append(item);
    }
    if (!shown) list.append(el('li', 'v2-quest-empty', t('v2.filterEmpty')));

    const bottom = el('div', 'v2-detail-bottom');
    const position = pack.constellations.indexOf(entry);
    for (const [delta, mark, label] of [
      [-1, '‹', 'v2.previousConstellation'],
      [1, '›', 'v2.nextConstellation'],
    ]) {
      const button = el('button', 'v2-sky-step', mark);
      button.type = 'button';
      button.dataset.v2ConstellationStep = String(delta);
      button.setAttribute('aria-label', t(label));
      button.disabled = !pack.constellations[position + delta];
      button.addEventListener('click', () => detailStep(delta, button));
      if (delta < 0)
        bottom.append(
          button,
          el('span', 'v2-sky-page', position + 1 + '/' + pack.constellations.length),
        );
      else bottom.append(button);
    }
    root.append(top, card, tools, list, bottom);
  }

  return {
    render,
    refreshDaily,
    openDetail,
    closeDetail,
    detail: () => detailId,
    show(on) {
      root.hidden = !on;
      if (on) render();
    },
    reset() {
      packId = null;
      detailId = null;
    },
    root,
  };
}
