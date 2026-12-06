// LUMEN V2 · Mon ciel overview (#1081 PR 2 · D1, D3–D6, D9, D14, D15, D18, D20, D29).
// Presentation only, inside the existing Mon ciel dialog and only under the V2 shell.
// Counts come from the catalogue and the loaded progress (celestialScope); access
// from the same decisions as V1 (accessible packs, unlocked constellations). Opening
// a constellation, the shop, the daily challenge or resuming reuses V1 entry points.
import { celestialMastered, celestialScope, questNeedsCompletion } from './celestial-progress.js';
import { astronomicalIllumination, astronomicalPrimarySvg } from './astronomical-reference-svg.js';
import { adventureDisplayName } from './adventure-copy.js';
import { attachSwipe } from './v2-swipe.js';
import { CHAPTERS, chapterBoundary, chapterHeading, chapterOfPack, constellationTraceHidden } from '../campaign/chapters.js';
// #1240 (owner, 6/12/2026): the game is planned in ten chapters.
const PLANNED_CHAPTERS = 10;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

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
    // #1175: an imaginary drawing stays hidden until a first quest of it is won.
    const veiled = constellationTraceHidden(entry, scope.completed);
    return { entry, scope, state, open, veiled, percent: completionPercent(scope) };
  });
  const scope = celestialScope(progress, packQuests(pack));
  return { pack, cards, scope, percent: completionPercent(scope) };
}

// #1101 §6 (unit tested): the constellation reached by the detail arrows / swipe. Inside an
// adventure, the previous or next one; at its ends, the last or first constellation of the
// neighbouring adventure (its access is checked by the caller); null at the global ends.
export function neighbourConstellation(packs, id, delta, visible = () => true) {
  const index = packs.findIndex((item) => item.constellations?.some((c) => c.id === id));
  if (index < 0) return null;
  const pack = packs[index];
  const list = pack.constellations ?? [];
  const position = list.findIndex((c) => c.id === id);
  const next = delta > 0
    ? list.find((entry, i) => i > position && visible(entry))
    : list.findLast((entry, i) => i < position && visible(entry));
  if (next) return { entry: next, pack };
  const other = packs[index + delta];
  if (!other) return null;
  const entries = other.constellations ?? [];
  if (!entries.length) return null;
  return { entry: delta > 0 ? entries.find(visible) : entries.findLast(visible), pack: other };
}

export function createV2Sky({
  document,
  t,
  getModel,
  getProgress,
  getSelectedPackId,
  getSelectedConstellationId = () => null,
  adventureRank = () => null,
  onRanking = () => {},
  chapterComplete = () => false,
  onChapterReplay = () => {},
  onRender = () => {},
  questsOf,
  packQuests,
  unlocked,
  displayName = (entry) => entry.label,
  onConstellation,
  onLocked,
  // #1240: a locked catalogue adventure is shown in place under a « Découvrir Premium »
  // banner (its label, or null for the historical dialog); the banner opens the shop.
  lockedBanner = null,
  // The chapter page offers the same banner (label or null) and opens the shop with it.
  premiumBanner = () => null,
  onPremium = () => {},
  questInfo = () => ({ state: 'locked' }),
  // #1101: the caller's place on this quest's ranking (bounded grouped read), or null.
  questRank = () => null,
  // The existing badge rules panel, opened from « Badges ⓘ » (focus returns to it).
  onBadgeRules = () => {},
  onQuest = () => {},
  factButton = () => null,
  // #1241: the inline « Bienvenue dans Mon ciel » help ({kind, questId, constellationId})
  // or null, and its element; the real quest button is highlighted, never duplicated.
  guide = () => null,
  renderGuide = null,
}) {
  const host = document.querySelector('#mapModal .map-sheet');
  if (!host) return null;
  const root = document.createElement('section');
  root.id = 'v2Sky';
  root.className = 'v2-sky';
  root.hidden = true;
  host.querySelector('#skyNavigation')?.before(root) ?? host.append(root);
  const portrait = document.defaultView.matchMedia(
    '(orientation: portrait) and (max-width: 700px) and (pointer: coarse)',
  );
  let packId = null;
  let compactId = null;
  let onCompactStep = null;
  let atChapterBoundary = false;
  let activeId = null;
  let entryContext = null;
  portrait.addEventListener('change', () => {
    if (!root.hidden) render();
  });
  let incompleteOnly = false;
  const inlineLocked = (pack) =>
    !!lockedBanner && !!pack && !pack.accessible && !pack.lockReason && !pack.lockReasonKey && !!pack.id;
  function bannerButton(label, onClick) {
    const banner = el('button', 'v2-premium-banner');
    banner.type = 'button';
    banner.setAttribute('aria-haspopup', 'dialog');
    const star = el('span', 'v2-premium-banner-star', '✦');
    star.setAttribute('aria-hidden', 'true');
    const arrow = el('span', 'v2-premium-banner-arrow', '›');
    arrow.setAttribute('aria-hidden', 'true');
    banner.append(star, el('span', 'v2-premium-banner-label', label), arrow);
    banner.addEventListener('click', () => onClick(banner));
    return banner;
  }
  function lockedOffer(pack) {
    if (!inlineLocked(pack)) return null;
    const banner = bannerButton(lockedBanner(pack) || t('premium.discover'), (origin) => onLocked(pack, origin));
    banner.dataset.lockedBanner = pack.id;
    return banner;
  }
  // Touching a locked card points to the banner instead of opening the shop.
  function revealOffer(pack, origin) {
    const banner = root.querySelector('.v2-premium-banner');
    if (!banner || !inlineLocked(pack)) return onLocked(pack, origin);
    banner.scrollIntoView?.({ block: 'nearest' });
    banner.focus({ preventScroll: true });
  }
  const hintKey = 'lumenV2SkySwipeSeen';
  let hintSeen = false;
  let hintUntil = 0;
  try {
    hintSeen = document.defaultView.localStorage.getItem(hintKey) === '1';
  } catch {
    // Keep the first visit in memory when storage is unavailable.
  }
  let detailId = null;
  let revealed = null;
  // #1241: a desktop welcome opens its constellation once, as the portrait view shows it.
  let guideOpened = false;
  // Keep the dialog origin connected through asynchronous rank refreshes.
  let badgeRulesButton = null;
  // Keep the click guard on the stable root, even when a swipe replaces its target.
  attachSwipe(root, (delta, target) => {
    if (atChapterBoundary) step(delta);
    else if (!portrait.matches && detailId) return detailStep(delta);
    else if (!portrait.matches || target.closest('.v2-sky-summary')) step(delta);
    else if (target.closest('.v2-compact-rail,.v2-compact-panel')) onCompactStep?.(delta);
    else return false;
    return true;
  });
  const rowObserver = new document.defaultView.ResizeObserver(fitQuestRows);
  function fitQuestRows() {
    const panel = root.querySelector('.v2-compact-panel');
    if (!panel || root.hidden || !root.clientHeight) return;
    const fullJourney = panel.querySelectorAll('.v2-quest-row').length === 10;
    panel.classList.toggle('has-three-quest-rows', fullJourney);
    if (fullJourney && root.scrollHeight > root.clientHeight + 1)
      panel.classList.remove('has-three-quest-rows');
  }

  const packs = (model = getModel()) => (model?.skies ?? []).flatMap((sky) => sky.packs ?? []);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  let openExplanation = null;
  function closeExplanation({ focus = false } = {}) {
    if (!openExplanation) return;
    const { button, copy } = openExplanation;
    openExplanation = null;
    copy.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus({ preventScroll: true });
  }
  root.addEventListener('click', (event) => {
    if (!event.target.closest('.v2-progress-help')) closeExplanation();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !openExplanation) return;
    event.preventDefault();
    event.stopPropagation();
    closeExplanation({ focus: true });
  });

  function progressHelp(id, scope, percent, { adventure = false } = {}) {
    const wrapper = el('div', 'v2-progress-help');
    const button = el(
      'button',
      adventure ? 'v2-sky-percent' : 'v2-card-percent',
      percent + ' %',
    );
    button.type = 'button';
    button.setAttribute(
      'aria-label',
      t(adventure ? 'v2.skyPercent' : 'v2.constellationPercent', { percent }),
    );
    const copy = el('div', 'v2-progress-explanation', t('v2.progressExplanation', scope));
    copy.id = 'v2-progress-' + id;
    copy.hidden = true;
    button.setAttribute('aria-controls', copy.id);
    button.setAttribute('aria-describedby', copy.id);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      const wasOpen = openExplanation?.button === button;
      closeExplanation();
      if (wasOpen) return;
      openExplanation = { button, copy };
      copy.hidden = false;
      button.setAttribute('aria-expanded', 'true');
    });
    wrapper.append(button, copy);
    return wrapper;
  }

  // #1175: a few dim lights that say nothing of the drawing to come.
  function veiledFigure() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'v2-card-figure');
    svg.classList.add('is-veiled');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 120 48');
    svg.innerHTML =
      '<circle cx="24" cy="30" r="2"/><circle cx="44" cy="14" r="1.4"/><circle cx="62" cy="27" r="2.4"/><circle cx="80" cy="12" r="1.4"/><circle cx="96" cy="32" r="2"/>';
    return svg;
  }

  function figure(entry, scope) {
    if (constellationTraceHidden(entry, scope.completed)) return veiledFigure();
    const projection = astronomicalIllumination(entry, scope.completed, scope.total);
    if (!projection) return el('span', 'v2-card-figure');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'v2-card-figure');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = astronomicalPrimarySvg(entry, scope.completed, scope.total);
    // #1115: frame every drawn light, the source stars and the reward lights that fill a
    // shortfall, so none is cut by the drawing's edge.
    const pts = [...svg.querySelectorAll('circle')].map((c) => [
      Number(c.getAttribute('cx')),
      Number(c.getAttribute('cy')),
    ]);
    for (const star of svg.querySelectorAll('.quest-secondary-star')) {
      const at = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/.exec(star.getAttribute('transform') ?? '');
      if (at) pts.push([Number(at[1]), Number(at[2])]);
    }
    if (!pts.length) pts.push(...projection.figure.pts);
    const xs = pts.map(([x]) => x);
    const ys = pts.map(([, y]) => y);
    const minX = Math.min(...xs) - 12;
    const minY = Math.min(...ys) - 12;
    svg.setAttribute(
      'viewBox',
      [minX, minY, Math.max(...xs) - minX + 12, Math.max(...ys) - minY + 12].join(' '),
    );
    return svg;
  }

  function adventureArrow(delta, disabled) {
    const button = el('button', 'v2-sky-step', delta < 0 ? '‹' : '›');
    button.type = 'button';
    button.dataset.v2Step = String(delta);
    button.setAttribute('aria-label', t(delta < 0 ? 'v2.previousAdventure' : 'v2.nextAdventure'));
    button.disabled = disabled;
    button.addEventListener('click', () => step(delta, button));
    return button;
  }

  function crossesChapter(id, delta, boundary = chapterBoundary(getModel())) {
    return !!boundary && id === (delta > 0 ? boundary.before.id : boundary.after?.id);
  }

  function showChapterPage(origin) {
    atChapterBoundary = true;
    detailId = null;
    render();
    root.scrollTop = 0;
    if (origin) root.querySelector('.v2-chapter-title')?.focus({ preventScroll: true });
    return true;
  }

  function chapterCanAdvance(boundary, complete = chapterComplete()) {
    return !!boundary?.after && (boundary.after.preview || complete);
  }

  function step(delta, origin) {
    const model = getModel();
    const all = packs(model);
    const boundary = chapterBoundary(model);
    if (!atChapterBoundary && crossesChapter(packId, delta, boundary)) return showChapterPage(origin);
    if (atChapterBoundary && delta > 0 && !chapterCanAdvance(boundary)) return false;
    const index = all.findIndex((pack) => pack.id === packId);
    const next = atChapterBoundary
      ? (delta < 0 ? boundary?.before : boundary?.after)
      : all[index + delta];
    if (!next) return false;
    // A locked adventure opens the existing offer. In Chapter II, eligibility
    // determines whether the offer is available before we reach this branch.
    // #1240: a catalogue adventure is shown in place (banner, constellations, offer).
    if (!next.accessible && !inlineLocked(next)) {
      onLocked(next, origin ?? root.querySelector('.v2-chapter-explore'), atChapterBoundary ? 'chapter_transition' : undefined);
      return true;
    }
    hintUntil = 0;
    atChapterBoundary = false;
    packId = next.id;
    compactId = null;
    revealed = null;
    render();
    root.scrollTop = 0;
    if (origin || !portrait.matches) {
      (
        root.querySelector(`[data-v2-step="${delta}"]:not(:disabled)`) ??
        root.querySelector('[data-v2-step]:not(:disabled)')
      )?.focus({ preventScroll: true });
    }
    return true;
  }

  function renderChapterPage(boundary) {
    const [finished, next] = CHAPTERS;
    const complete = chapterComplete();
    const page = el('section', 'v2-chapter-page');
    const card = el('div', 'v2-chapter-card');
    const title = el('h3', 'v2-chapter-title', t(next.titleKey));
    title.id = 'v2SkyChapterTitle';
    title.tabIndex = -1;
    page.setAttribute('aria-labelledby', title.id);
    card.append(
      el('p', 'v2-chapter-from', t(complete ? finished.titleKey + 'Finished' : finished.titleKey)),
      title,
      el('p', 'v2-chapter-copy', t(complete ? 'chapter.transitionCopy' : 'chapter.accessCondition')),
    );
    if (complete) {
      const actions = el('div', 'v2-chapter-actions');
      const replay = el('button', 'v2-chapter-replay', t('chapter.replay'));
      replay.type = 'button';
      replay.setAttribute('aria-haspopup', 'dialog');
      replay.addEventListener('click', () => onChapterReplay(replay));
      if (boundary.after) {
        const explore = el('button', 'v2-chapter-explore', t('chapter.explore', { name: adventureDisplayName(boundary.after, t) }));
        explore.type = 'button';
        explore.addEventListener('click', () => step(1, explore));
        actions.append(explore);
      }
      actions.append(replay);
      card.append(actions);
    }
    page.append(adventureArrow(-1, false), card, adventureArrow(1, !chapterCanAdvance(boundary, complete)));
    root.replaceChildren(page);
    // #1240: under the chapter, the Premium banner and the chapters still to come
    // (III to X), whose names stay a mystery until they are published.
    const label = premiumBanner();
    if (label) root.append(bannerButton(label, (origin) => onPremium(origin)));
    const future = el('ol', 'v2-future-chapters');
    future.setAttribute('aria-label', t('chapter.upcoming'));
    for (let number = CHAPTERS.length + 1; number <= PLANNED_CHAPTERS; number++) {
      const item = el('li', 'v2-future-chapter');
      const mark = el('span', 'v2-future-chapter-mark', '?');
      mark.setAttribute('aria-hidden', 'true');
      item.append(mark, el('strong', '', t('chapter.numbered', { number: ROMAN[number] })), el('span', '', t('chapter.mystery')));
      future.append(item);
    }
    if (future.childElementCount) root.append(future);
  }

  function constellationVisible(entry) {
    return !incompleteOnly || !celestialMastered(celestialScope(getProgress(), questsOf(entry)));
  }

  function constellationHeading(label, titleClass = '') {
    const heading = el('div', 'v2-sky-constellation-heading');
    const toggle = el('button', 'v2-sky-filter', t('v2.filterMissing'));
    const icon = el('span', 'v2-filter-icon');
    icon.setAttribute('aria-hidden', 'true');
    toggle.prepend(icon);
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', String(incompleteOnly));
    toggle.addEventListener('click', () => {
      incompleteOnly = !incompleteOnly;
      const scrollTop = root.scrollTop;
      render();
      root.scrollTop = scrollTop;
      root.querySelector('.v2-sky-filter')?.focus({ preventScroll: true });
    });
    heading.append(el('h3', titleClass, label), toggle);
    return heading;
  }

  function render() {
    closeExplanation();
    rowObserver.disconnect();
    onCompactStep = null;
    const catalogue = getModel();
    const boundary = chapterBoundary(catalogue);
    if (!boundary) atChapterBoundary = false;
    activeId = null;
    if (atChapterBoundary) {
      root.dataset.mode = 'chapter';
      renderChapterPage(boundary);
      onRender();
      return;
    }
    const compact = portrait.matches;
    if (!compact && !detailId && !guideOpened && !root.hidden) {
      const help = guide();
      if (help) {
        guideOpened = true;
        const owner = packs(catalogue).find((item) => item.constellations?.some((c) => c.id === help.constellationId));
        if (owner?.accessible) detailId = help.constellationId;
      }
    }
    root.dataset.mode = compact ? 'compact' : detailId ? 'detail' : 'overview';
    if (!compact && detailId) {
      const pack = packs(catalogue).find((item) => item.constellations?.some((c) => c.id === detailId));
      const entry = pack?.constellations.find((item) => item.id === detailId);
      if (entry && constellationVisible(entry)) {
        activeId = detailId;
        root.replaceChildren();
        renderDetail(entry, pack);
        onRender();
        return;
      }
      detailId = null;
      revealed = null;
      root.dataset.mode = 'overview';
    }
    const all = packs(catalogue);
    if (!packId || !all.some((pack) => pack.id === packId)) packId = getSelectedPackId();
    const pack = all.find((item) => item.id === packId) ?? all[0];
    // The arrows step from the adventure actually shown, even after a fallback.
    if (pack) packId = pack.id;
    const model = skyOverviewModel({
      pack,
      progress: getProgress(),
      questsOf,
      packQuests,
      unlocked,
    });
    root.replaceChildren();
    if (!model) return;
    // #1240: the banner of a locked adventure carries the « Découvrir Premium » strip.
    const offer = lockedOffer(pack);
    root.dataset.locked = String(!!offer);
    const index = all.indexOf(pack);
    const ownChapter = chapterOfPack(catalogue, pack);
    const pageLabel =
      (ownChapter ? t(ownChapter.shortKey) + ' · ' : '') +
      t('sky.adventure') +
      ' ' +
      (index + 1) +
      ' / ' +
      all.length;

    const summary = el('div', 'v2-sky-summary');
    const head = el('div', 'v2-sky-head');
    // #1175: named only once the map holds more than one chapter.
    const chapter = chapterHeading(catalogue, pack);
    if (chapter && !compact)
      head.append(el('p', 'v2-sky-chapter', t(chapter.titleKey)));
    head.append(el('h3', 'v2-sky-adventure', adventureDisplayName(pack, t) || t('sky.adventure')));
    const arrows = el('div', 'v2-sky-arrows');
    arrows.append(
      adventureArrow(-1, !all[index - 1] && !crossesChapter(pack.id, -1, boundary)),
      el('span', 'v2-sky-page', pageLabel),
      adventureArrow(1, !all[index + 1] && !crossesChapter(pack.id, 1, boundary)),
    );
    head.append(arrows);
    const totals = el('div', 'v2-sky-totals');
    if (compact) {
      const quests = el('span', '', t('v2.detailQuests', model.scope));
      const badges = el('span', '', t('v2.skyBadgeTotal', model.scope));
      quests.prepend(svgIcon('clock'));
      badges.prepend(svgIcon('medal'));
      totals.append(quests, badges);
    } else totals.append(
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
    );
    const bar = el('progress', 'v2-sky-progress');
    bar.max = 100;
    bar.value = model.percent;
    bar.setAttribute('aria-label', t('v2.skyPercent', { percent: model.percent }));
    const measure = el('div', 'v2-adventure-measure');
    measure.append(
      el('span', 'v2-progress-label', t(compact ? 'v2.compactProgress' : 'v2.adventureProgress')),
      progressHelp('adventure', model.scope, model.percent, { adventure: true }),
    );
    if (!compact) measure.append(bar);
    summary.append(head, totals, measure);
    if (celestialMastered(model.scope)) {
      summary.dataset.mastered = 'true';
      summary.append(el('span', 'v2-sky-mastered', '✦ ' + t('v2.stateMastered')));
    }
    if (compact) summary.append(bar);
    const ranking = el('button', 'v2-sky-ranking');
    const position = el('strong', 'v2-sky-rank');
    if (compact) {
      const trophy = el('span', 'v2-compact-trophy', '🏆');
      trophy.setAttribute('aria-hidden', 'true');
      ranking.append(trophy);
    }
    ranking.append(position, el('span', '', t('v2.viewAdventureRanking')));
    ranking.type = 'button';
    ranking.addEventListener('click', () => onRanking(pack, ranking));
    summary.append(ranking);
    if (!root.hidden && !host.closest('[hidden]')) {
      Promise.resolve(adventureRank(pack.id)).then((place) => {
        if (!ranking.isConnected || root.hidden || (!compact && detailId) || packId !== pack.id) return;
        position.textContent = Number.isSafeInteger(place) && place > 0
          ? t('v2.adventurePlace', { place }) + ' · ' : '';
      });
    }

    if (!hintSeen && !root.hidden && !host.closest('[hidden]')) {
      hintSeen = true;
      hintUntil = Date.now() + 5500;
      try {
        document.defaultView.localStorage.setItem(hintKey, '1');
      } catch {
        // The in-memory flag still prevents repeats.
      }
    }
    const hint = el('small', 'v2-sky-hint', t('v2.swipeAdventure'));
    hint.style.visibility = Date.now() < hintUntil ? 'visible' : 'hidden';
    if (Date.now() < hintUntil)
      setTimeout(() => {
        hint.style.visibility = 'hidden';
      }, hintUntil - Date.now());
    // A locked adventure lists all its constellations on several rows (no carousel,
    // no quests): the compact layout only serves the adventures that can be played.
    if (compact && !offer) {
      renderCompact(model, summary, index, all.length, hint);
      onRender();
      return;
    }
    const grid = el('div', 'v2-sky-grid');
    for (const card of model.cards) {
      if (incompleteOnly && celestialMastered(card.scope)) continue;
      const button = el('button', 'v2-card');
      button.type = 'button';
      button.dataset.state = card.state;
      button.dataset.constellationId = card.entry.id;
      if (card.veiled) button.dataset.veiled = '';
      button.style.setProperty('--card-progress', card.percent + '%');
      const name = displayName(card.entry);
      const state = t(LABELS[card.state]);
      button.setAttribute(
        'aria-label',
        t('v2.cardLabel', { name, state, completed: card.scope.completed, total: card.scope.total }) +
          (card.veiled ? ', ' + t('chapter.traceHidden') : ''),
      );
      const [title, alias] = name.split(' · ');
      button.append(figure(card.entry, card.scope), el('strong', 'v2-card-name', title));
      if (alias) button.append(el('small', 'v2-card-alias', alias));
      const line = el('span', 'v2-card-quests');
      const mark = el('span', 'v2-card-mark', MARKS[card.state]);
      mark.setAttribute('aria-hidden', 'true');
      line.append(mark, ' ' + t('v2.questsCompleted', card.scope));
      if (card.state === 'mastered' || card.state === 'locked')
        line.append(el('span', 'v2-card-status-label', ' · ' + state));
      button.append(line, el('span', 'v2-card-mastery', t('v2.constellationMastery')));
      button.addEventListener('click', () => {
        if (!pack.accessible) revealOffer(pack, button);
        else if (card.open) openDetail(card.entry);
      });
      button.setAttribute('aria-disabled', String(pack.accessible && !card.open));
      const slot = el('div', 'v2-card-slot');
      slot.append(button, progressHelp('constellation-' + card.entry.id, card.scope, card.percent));
      grid.append(slot);
    }
    if (!grid.childElementCount) grid.append(el('p', 'v2-sky-empty', t('v2.skyFilterEmpty')));
    root.append(summary, ...(offer ? [offer] : []), hint, constellationHeading(t('v2.constellations')), grid);
    onRender();
  }

  function renderCompact({ pack, cards }, summary, index, total, hint) {
    const pages = el('div', 'v2-compact-pages');
    pages.setAttribute('aria-hidden', 'true');
    const pageStart = Math.floor(index / 6) * 6;
    for (let i = pageStart; i < Math.min(pageStart + 6, total); i++) {
      const dot = el('span');
      dot.classList.toggle('is-current', i === index);
      pages.append(dot);
    }
    root.append(summary, pages);
    if (hint.style.visibility === 'visible') {
      root.append(hint);
      setTimeout(() => hint.remove(), Math.max(0, hintUntil - Date.now()));
    }

    const visible = incompleteOnly ? cards.filter((card) => !celestialMastered(card.scope)) : cards;
    const preferred = compactId ?? detailId ?? getSelectedConstellationId();
    const card =
      visible.find(({ entry }) => entry.id === preferred) ??
      visible.find(({ open }) => open) ??
      visible[0];
    const carousel = el('section', 'v2-compact-carousel');
    const heading = constellationHeading(card
      ? t('v2.constellationPage', { position: cards.indexOf(card) + 1, total: cards.length })
      : t('v2.constellations'));
    carousel.append(heading);
    root.append(carousel);
    if (!card) {
      carousel.append(el('p', 'v2-sky-empty', t('v2.skyFilterEmpty')));
      return;
    }

    activeId = card.entry.id;
    const selected = visible.indexOf(card);
    const rail = el('div', 'v2-compact-rail');
    const select = (target, origin, focusSelector) => {
      if (!target) return;
      if (!pack.accessible) {
        revealOffer(pack, origin);
        return;
      }
      if (target === card) return;
      const top = root.scrollTop;
      compactId = target.entry.id;
      revealed = null;
      render();
      root.scrollTop = top;
      if (focusSelector) {
        (root.querySelector(focusSelector + ':not(:disabled)') ??
          root.querySelector('.v2-compact-slide[aria-current="true"]'))?.focus({ preventScroll: true });
      }
    };
    for (const [offset, mark, label] of [
      [-1, '‹', 'v2.previousConstellation'],
      [0, '', ''],
      [1, '›', 'v2.nextConstellation'],
    ]) {
      const target = visible[selected + offset];
      if (offset === 0) {
        const slides = el('div', 'v2-compact-slides');
        for (const neighbour of visible.slice(Math.max(0, selected - 1), selected + 2)) {
          const slide = el('button', 'v2-compact-slide');
          slide.type = 'button';
          slide.dataset.constellationId = neighbour.entry.id;
          slide.dataset.state = neighbour.state;
          slide.style.gridColumn = String(visible.indexOf(neighbour) - selected + 2);
          if (neighbour === card) slide.setAttribute('aria-current', 'true');
          const name = displayName(neighbour.entry);
          slide.setAttribute('aria-label', t('v2.cardLabel', {
            name, state: t(LABELS[neighbour.state]), ...neighbour.scope,
          }));
          slide.append(
            figure(neighbour.entry, neighbour.scope),
            el('strong', '', name),
            el('span', '', (neighbour.state === 'mastered' ? '✦ ' : '') + neighbour.percent + ' %'),
          );
          slide.addEventListener('click', () =>
            select(neighbour, slide, '.v2-compact-slide[aria-current="true"]'));
          slides.append(slide);
        }
        rail.append(slides);
      } else {
        const arrow = el('button', 'v2-sky-step', mark);
        arrow.type = 'button';
        arrow.dataset.v2ConstellationStep = String(offset);
        arrow.setAttribute('aria-label', t(label));
        arrow.disabled = !target;
        arrow.addEventListener('click', () =>
          select(target, arrow, `[data-v2-constellation-step="${offset}"]`));
        rail.append(arrow);
      }
    }
    carousel.append(rail);
    onCompactStep = (delta) => select(visible[selected + delta]);
    const panel = el('section', 'v2-compact-panel');
    panel.dataset.constellationId = card.entry.id;
    renderDetail(card.entry, pack, panel);
    root.append(panel);
    fitQuestRows();
    rowObserver.observe(panel);
    rowObserver.observe(root);
  }

  function openDetail(entry, { focus = true } = {}) {
    atChapterBoundary = false;
    if (portrait.matches) {
      const pack = packs().find((item) => item.constellations?.some((c) => c.id === entry.id));
      if (pack) packId = pack.id;
      compactId = entry.id;
      revealed = null;
      render();
      if (focus) root.querySelector('.v2-compact-slide[aria-current="true"]')?.focus({ preventScroll: true });
      return;
    }
    detailId = entry.id;
    revealed = null;
    onConstellation(entry);
    render();
    if (focus) (document.querySelector('#v2HeaderContext button') || root.querySelector('.v2-detail-back'))?.focus({ preventScroll: true });
  }

  function closeDetail() {
    const id = detailId;
    detailId = null;
    render();
    root.querySelector(`[data-constellation-id="${id}"]`)?.focus({ preventScroll: true });
  }

  // One pair of arrows around the drawing (and the same swipe): previous / next
  // constellation; at either end of an adventure, the neighbouring adventure's
  // constellation when it is accessible (a locked one opens its offer, as on the
  // overview). No wrap at the global ends, no change of rights.
  function detailNeighbour(delta) {
    return neighbourConstellation(packs(), detailId, delta, constellationVisible);
  }

  function detailCrossesChapter(delta, target) {
    const current = packs().find((pack) => pack.constellations?.some((entry) => entry.id === detailId));
    return !!current && target?.pack.id !== current.id && crossesChapter(current.id, delta);
  }

  // Always handled, so the click ending a swipe never opens the quest under the finger.
  function detailStep(delta, origin) {
    const target = detailNeighbour(delta);
    if (detailCrossesChapter(delta, target)) return showChapterPage(origin);
    if (!target || (!target.entry && !incompleteOnly)) return true;
    if (!target.pack.accessible) {
      if (!inlineLocked(target.pack)) {
        onLocked(target.pack, origin);
        return true;
      }
      // #1240: the locked neighbour opens as an adventure page, never its quests.
      packId = target.pack.id;
      detailId = null;
      render();
      root.scrollTop = 0;
      return true;
    }
    packId = target.pack.id;
    if (!target.entry) {
      detailId = null;
      revealed = null;
      render();
      root.scrollTop = 0;
      if (origin) root.querySelector('.v2-sky-filter')?.focus({ preventScroll: true });
      return true;
    }
    openDetail(target.entry, { focus: false });
    root.scrollTop = 0;
    root
      .querySelector(`[data-v2-constellation-step="${delta}"]:not(:disabled)`)
      ?.focus({ preventScroll: true });
    return true;
  }

  function svgIcon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'v2-icon v2-icon-' + name);
    svg.innerHTML =
      name === 'clock'
        ? '<circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9.5v4.2l2.6 1.6M9.5 3h5M12 3v2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
        : name === 'hourglass'
          ? '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
          : name === 'medal'
            ? '<circle cx="12" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m8 13-2 7 3-1 2 2 1-7m4-1 2 7-3-1-2 2-1-7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>'
            : '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 10.8v5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.2" fill="currentColor"/>';
    return svg;
  }

  function renderDetail(entry, pack, panel = root) {
    const compact = panel !== root;
    if (!compact) packId = pack.id;
    const quests = questsOf(entry);
    const scope = celestialScope(getProgress(), quests);
    const state = constellationState(scope, { accessible: !compact || !!pack.accessible });
    const position = pack.constellations.indexOf(entry);
    const help = pack.accessible !== false ? guide() : null;
    const guided = help && help.constellationId === entry.id && renderGuide ? help : null;

    // Top: « Mon ciel » back, the adventure as plain text (no adventure arrows).
    const top = el('div', 'v2-detail-top');
    const back = el('button', 'v2-detail-back', t('v2.navSky'));
    back.type = 'button';
    back.addEventListener('click', closeDetail);
    top.append(
      back,
      el('span', 'v2-detail-adventure', adventureDisplayName(pack, t) || t('sky.adventure')),
    );

    // Hero: the real drawing, large, with the single pair of arrows and the position.
    const hero = el('div', 'v2-detail-hero');
    hero.dataset.state = state;
    if (!compact) hero.append(constellationHeading(
      t('v2.constellationPage', { position: position + 1, total: pack.constellations.length }),
      'v2-detail-page',
    ));
    const drawing = figure(entry, scope);
    drawing.classList.add('v2-detail-figure');
    hero.append(drawing);
    if (!compact) for (const [delta, mark, label] of [
      [-1, '‹', 'v2.previousConstellation'],
      [1, '›', 'v2.nextConstellation'],
    ]) {
      const button = el('button', 'v2-sky-step v2-detail-step', mark);
      button.type = 'button';
      button.dataset.v2ConstellationStep = String(delta);
      button.setAttribute('aria-label', t(label));
      const target = detailNeighbour(delta);
      button.disabled = !target?.entry && !(incompleteOnly && target) && !detailCrossesChapter(delta, target);
      button.addEventListener('click', () => detailStep(delta, button));
      hero.append(button);
    }
    const meta = el('div', 'v2-detail-meta');
    const badgePercent = scope.possible ? Math.floor((100 * scope.earned) / scope.possible) : 0;
    const status = el('span', 'v2-detail-status');
    status.dataset.state = state;
    status.append(el('span', '', MARKS[state]), ' ' + t(LABELS[state]));
    meta.append(
      status,
      el('span', '', t('v2.detailQuests', { completed: scope.completed, total: scope.total })),
      compact
        ? progressHelp('constellation-' + entry.id, scope, completionPercent(scope))
        : el('strong', 'v2-detail-percent', t('v2.detailBadges', { percent: badgePercent })),
    );
    const name = el('h3', 'v2-detail-name', displayName(entry));
    // A long name stays on one line at a slightly smaller size, so the ten rows still fit.
    name.classList.toggle('is-long', name.textContent.length > 16);
    hero.append(name, meta);

    // « Quêtes » line: title, Badges ⓘ, earned counters and fact sheet.
    const tools = el('div', 'v2-detail-tools');
    const heading = el('div', 'v2-detail-heading');
    const titleLine = el('div', 'v2-detail-title-line');
    titleLine.append(
      el('h3', 'v2-detail-list-title', t('v2.detailQuestsTitle')),
    );
    const rules = badgeRulesButton ?? el('button', 'v2-detail-badges');
    rules.replaceChildren(t('v2.badges'));
    rules.type = 'button';
    rules.setAttribute('aria-haspopup', 'dialog');
    rules.setAttribute('aria-controls', 'badgeRulesModal');
    rules.setAttribute('aria-label', t('v2.badgeRulesOpen'));
    rules.append(svgIcon('info'));
    if (!badgeRulesButton) {
      rules.addEventListener('click', () => onBadgeRules(rules));
      badgeRulesButton = rules;
    }
    titleLine.append(rules);
    const counts = el('span', 'v2-detail-counts');
    counts.setAttribute(
      'aria-label',
      t('v2.badgeCounts', {
        speed: scope.badges?.speed ?? 0,
        autonomy: scope.badges?.autonomy ?? 0,
        noError: scope.badges?.noError ?? 0,
        mastery: scope.badges?.mastery ?? 0,
      }),
    );
    counts.setAttribute('role', 'img');
    if (compact) counts.title = t('v2.detailBadges', { percent: badgePercent });
    for (const [key, mark] of BADGE_MARKS) {
      const count = el('span', 'v2-detail-count');
      count.dataset.badge = key;
      count.append(el('span', 'v2-detail-count-mark', mark), String(scope.badges?.[key] ?? 0));
      counts.append(count);
    }
    heading.append(titleLine, counts);
    tools.append(heading);
    const fact = factButton(entry);
    if (fact) {
      fact.classList.add('v2-detail-fact');
      if (compact) {
        const book = svgIcon('book');
        book.innerHTML = '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>';
        fact.replaceChildren(book, t('v2.factSheet'));
      } else fact.append(' ' + t('v2.factSheet'));
      if (!compact) tools.append(fact);
    }

    const list = el('ol', 'v2-quest-rows');
    let shown = 0;
    for (const [index, quest] of quests.entries()) {
      const mastered = !questNeedsCompletion(getProgress(), quest);
      if (incompleteOnly && mastered) continue;
      const info = questInfo(quest);
      const held = celestialScope(getProgress(), [quest]).badges;
      shown++;
      // #1101: 1 to 10 within the constellation; ids and other screens keep their ordinals.
      const number = index + 1;
      const rank = !compact || (info.state === 'solved' && !root.hidden && !host.closest('[hidden]'))
        ? questRank(quest) : null;
      const place = Number.isInteger(rank) && rank > 0 ? rank : null;
      const time = info.state === 'solved' && info.time ? info.time : null;
      const item = el('li');
      item.value = number;
      const pathIndex = shown - 1;
      const pathRow = Math.floor(pathIndex / 2);
      if (!compact) {
        item.style.gridRow = String(pathRow + 1);
        item.style.gridColumn = String(pathRow % 2 ? 2 - (pathIndex % 2) : 1 + (pathIndex % 2));
      }
      item.dataset.state = info.state;
      const row = el('button', 'v2-quest-row');
      row.type = 'button';
      row.dataset.questId = quest.id;
      row.dataset.state = info.state;
      row.classList.toggle('is-mastered', mastered);
      if (guided && guided.questId === quest.id) {
        row.classList.add('is-guided');
        row.setAttribute('aria-describedby', 'v2SkyGuideAction');
      }
      row.append(el('strong', 'v2-quest-number', String(number)));
      // #1122: a small hourglass beside the quest circle while a replay cannot qualify.
      const cooldown = info.state === 'solved' && info.cooldownMinutes > 0;
      if (cooldown) {
        const glass = el('span', 'v2-quest-cooldown');
        glass.append(svgIcon('hourglass'));
        row.append(glass);
      }
      // #537: a completed quest held while the account synchronises says so.
      // Discreet: a small mark beside the circle; the reason is in the label and on touch.
      if (info.state === 'solved' && info.held) {
        const mark = el('span', 'v2-quest-held', '↻');
        mark.title = t('v2.questSyncing');
        mark.setAttribute('aria-hidden', 'true');
        row.append(mark);
      }
      if (info.state !== 'solved' || !compact) row.append(
        el(
          'span',
          'v2-quest-status',
          info.state === 'solved' ? '' : info.state === 'ready' ? (compact ? '▶' : '▶ ' + t('v2.playQuest')) : '🔒',
        ),
      );
      if (info.state === 'solved') {
        // Official personal records only, never metadata for locked or unplayed quests.
        row.append(el('span', 'v2-quest-rank', place ? t('v2.questRank', { place }) : ''));
        const best = el('span', 'v2-quest-time');
        best.append(svgIcon('clock'), el('span', '', time ?? '—'));
        row.append(best);
      }
      if (compact || info.state === 'solved') {
        const slots = el('span', 'v2-quest-badges');
        for (const [key, mark] of BADGE_MARKS) {
          const slot = el('span', 'v2-quest-badge' + (held[key] ? ' is-earned' : ''), mark);
          slot.dataset.badge = key;
          slot.setAttribute('role', 'img');
          slot.setAttribute(
            'aria-label',
            t('badges.' + key) + ', ' + t(held[key] ? 'v2.badgeEarned' : 'v2.badgeMissing'),
          );
          slots.append(slot);
        }
        row.append(slots);
      }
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
          time ? t('v2.questBest', { time }) : null,
          cooldown ? t('v2.questCooldown', { minutes: info.cooldownMinutes }) : null,
          info.state === 'solved' && info.held ? info.heldReason || t('v2.questSyncing') : null,
          info.state === 'solved' && place ? t('v2.questPlace', { place }) : null,
          ...(info.state === 'solved'
            ? BADGE_MARKS.map(
                ([key]) =>
                  t('badges.' + key) + ', ' + t(held[key] ? 'v2.badgeEarned' : 'v2.badgeMissing'),
              )
            : []),
        ]
          .filter(Boolean)
          .join(', '),
      );
      item.append(row);
      if (info.state === 'locked' || (info.state === 'solved' && info.held)) {
        // D9: touching a locked row reveals its prerequisite instead of failing silently;
        // #537: a held completed quest explains the synchronisation the same way.
        const reason = el(
          'p',
          'v2-quest-reason',
          info.state === 'locked'
            ? info.lockReason || t('v2.stateLocked')
            : info.heldReason || t('v2.questSyncing'),
        );
        reason.id = 'v2Reason-' + quest.id;
        reason.hidden = revealed !== quest.id;
        row.setAttribute('aria-expanded', String(revealed === quest.id));
        row.setAttribute('aria-controls', reason.id);
        row.addEventListener('click', () => {
          revealed = revealed === quest.id ? null : quest.id;
          const scrollTop = root.scrollTop;
          render();
          root.scrollTop = scrollTop;
          root.querySelector(`[data-quest-id="${quest.id}"]`)?.focus({ preventScroll: true });
        });
        item.append(reason);
      } else row.addEventListener('click', () => {
        if (compact && !pack.accessible) revealOffer(pack, row);
        else onQuest(quest, entry);
      });
      list.append(item);
    }
    const journey = el('div', 'v2-quest-journey');
    if (shown && !compact) {
      const rows = Math.ceil(shown / 2);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      path.setAttribute('class', 'v2-quest-path');
      path.setAttribute('viewBox', `0 0 1000 ${rows * 100}`);
      path.setAttribute('preserveAspectRatio', 'none');
      path.setAttribute('aria-hidden', 'true');
      const buttons = [...list.querySelectorAll('.v2-quest-row')];
      const point = (i) => {
        const r = Math.floor(i / 2);
        return { x: (r % 2 ? 1 - (i % 2) : i % 2) ? 750 : 250, y: r * 100 + 27 };
      };
      for (let i = 1; i < shown; i++) {
        const a = point(i - 1),
          b = point(i);
        const segment = document.createElementNS(path.namespaceURI, 'path');
        const bend = a.x === 750 ? 1050 : -50;
        segment.setAttribute(
          'd',
          a.y === b.y
            ? `M ${a.x} ${a.y} Q 500 ${a.y - 30} ${b.x} ${b.y}`
            : `M ${a.x} ${a.y} C ${bend} ${a.y} ${bend} ${b.y} ${b.x} ${b.y}`,
        );
        segment.setAttribute(
          'class',
          buttons[i].dataset.state === 'locked' ? 'is-future' : 'is-lit',
        );
        path.append(segment);
      }
      journey.append(path);
    } else if (!shown) {
      const empty = el('div', 'v2-quest-empty');
      empty.append(el('span', 'v2-empty-check', '✓'), el('strong', '', t('v2.filterAllDone')));
      if (scope.possible > scope.earned)
        empty.append(
          el('p', '', t('v2.badgesRemaining', { count: scope.possible - scope.earned })),
        );
      journey.append(empty);
    }
    journey.append(list);
    if (!compact) panel.append(top);
    panel.append(hero, tools);
    if (guided) panel.append(renderGuide(guided));
    panel.append(journey);
    if (compact && fact) panel.append(fact);
  }

  return {
    render,
    openDetail,
    closeDetail,
    detail: () => portrait.matches ? null : detailId,
    activeConstellation: () => activeId,
    enter(constellationId, { explicit = false, detail = false } = {}) {
      const changed = entryContext !== null && entryContext !== constellationId;
      entryContext = constellationId;
      if (!explicit && !changed) return;
      const fromChapter = atChapterBoundary;
      atChapterBoundary = false;
      const desktop = !portrait.matches;
      const filteredReturn = desktop && incompleteOnly && explicit;
      if (desktop && !fromChapter && !filteredReturn) return;
      const pack = packs().find((item) =>
        item.accessible && item.constellations?.some((entry) => entry.id === constellationId),
      );
      packId = pack?.id ?? null;
      compactId = pack ? constellationId : null;
      if (filteredReturn && (detail || detailId)) detailId = compactId;
      revealed = null;
    },
    missingOnly: () => incompleteOnly,
    // #1241: show the inline help's constellation (voluntary replay from Aide et support).
    focusGuide(constellationId) {
      const pack = packs().find((item) => item.accessible && item.constellations?.some((c) => c.id === constellationId));
      if (!pack) return false;
      atChapterBoundary = false;
      incompleteOnly = false;
      packId = pack.id;
      compactId = constellationId;
      detailId = constellationId;
      revealed = null;
      guideOpened = true;
      if (!root.hidden) render();
      return true;
    },
    show(on) {
      root.hidden = !on;
      if (on) render();
    },
    reset() {
      packId = null;
      detailId = null;
      compactId = null;
      activeId = null;
      atChapterBoundary = false;
      revealed = null;
    },
    // #1175: open the overview on one adventure (« Explorer les Abysses »).
    showAdventure(id) {
      if (!packs().some((pack) => pack.id === id)) return false;
      packId = id;
      atChapterBoundary = false;
      detailId = null;
      compactId = null;
      if (!root.hidden) render();
      return true;
    },
    root,
  };
}
