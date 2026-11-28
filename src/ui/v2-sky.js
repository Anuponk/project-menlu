// LUMEN V2 · Mon ciel overview (#1081 PR 2 · D1, D3–D6, D9, D14, D15, D18, D20, D29).
// Presentation only, inside the existing Mon ciel dialog and only under the V2 shell.
// Counts come from the catalogue and the loaded progress (celestialScope); access
// from the same decisions as V1 (accessible packs, unlocked constellations). Opening
// a constellation, the shop, the daily challenge or resuming reuses V1 entry points.
import { celestialMastered, celestialScope } from './celestial-progress.js';
import { astronomicalIllumination, astronomicalPrimarySvg } from './astronomical-reference-svg.js';
import { adventureDisplayName } from './adventure-copy.js';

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
    if (!next) return;
    // D18: a locked adventure opens the shop; the current page stays.
    if (!next.accessible) {
      onLocked(next, origin);
      return;
    }
    packId = next.id;
    render();
    root.querySelector(`[data-v2-step="${delta}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  function render() {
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
    const daily = dailyState();
    if (daily) {
      // D29: the Défi card beside « Reprendre » (open / played / unavailable).
      const card = el('button', 'v2-daily-card');
      card.classList.add('is-' + daily);
      card.type = 'button';
      card.dataset.v2Daily = daily;
      const title = el('strong', '', t(daily === 'done' ? 'v2.dailyDone' : 'daily.chip'));
      if (daily === 'open') title.prepend(el('span', 'v2-daily-dot'));
      card.append(
        title,
        el(
          'small',
          '',
          t(
            daily === 'open'
              ? 'v2.dailyOpen'
              : daily === 'done'
                ? 'v2.dailyRanking'
                : 'v2.dailyClosed',
          ),
        ),
      );
      card.disabled = daily === 'closed';
      card.addEventListener('click', () => onDaily());
      actions.append(card);
    }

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
        else if (card.open) onConstellation(card.entry);
      });
      button.setAttribute('aria-disabled', String(pack.accessible && !card.open));
      grid.append(button);
    }
    root.append(summary, actions, heading, grid);
  }

  return {
    render,
    show(on) {
      root.hidden = !on;
      if (on) render();
    },
    reset() {
      packId = null;
    },
    root,
  };
}
