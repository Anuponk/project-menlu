// LUMEN V2 · Mon ciel overview (#1081 PR 2 · D1, D3–D6, D9, D14, D15, D18, D20, D29).
// Presentation only, inside the existing Mon ciel dialog and only under the V2 shell.
// Counts come from the catalogue and the loaded progress (celestialScope); access
// from the same decisions as V1 (accessible packs, unlocked constellations). Opening
// a constellation, the shop, the daily challenge or resuming reuses V1 entry points.
import { celestialMastered, celestialScope, questNeedsCompletion } from './celestial-progress.js';
import { astronomicalIllumination, astronomicalPrimarySvg } from './astronomical-reference-svg.js';
import { adventureDisplayName } from './adventure-copy.js';
import { attachSwipe } from './v2-swipe.js';
import { CHAPTERS, constellationTraceHidden, modelChapters } from '../campaign/chapters.js';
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

// #1101 §6 · #1255 (unit tested): the constellation reached by the carousel arrows / swipe.
// One continuous sequence across adventures and chapters, in catalogue order: inside an
// adventure the previous or next visible constellation; at its ends, the first (or last)
// visible constellation of the nearest adventure that still has one (empty or filtered
// adventures are crossed). null at the ends of the sky: never a wrap. Access is the
// caller's decision (a locked adventure is returned; browsing never unlocks it).
export function neighbourConstellation(packs, id, delta, visible = () => true) {
  const index = packs.findIndex((item) => item.constellations?.some((c) => c.id === id));
  if (index < 0 || !delta) return null;
  const list = packs[index].constellations ?? [];
  const position = list.findIndex((c) => c.id === id);
  const same = delta > 0
    ? list.find((entry, i) => i > position && visible(entry))
    : list.findLast((entry, i) => i < position && visible(entry));
  if (same) return { entry: same, pack: packs[index] };
  for (let other = index + Math.sign(delta); other >= 0 && other < packs.length; other += Math.sign(delta)) {
    const entries = packs[other].constellations ?? [];
    const entry = delta > 0 ? entries.find(visible) : entries.findLast(visible);
    if (entry) return { entry, pack: packs[other] };
  }
  return null;
}

// #1255 (unit tested): the compact header's place of an adventure, derived from the map
// model only: its chapter and its position among that chapter's adventures (never a
// planned or fixed count). A pack outside any known chapter counts in the whole map.
export function skyPlace(model, pack) {
  const all = (model?.skies ?? []).flatMap((sky) => sky.packs ?? []);
  const owner = modelChapters(model).find((item) => item.packs.some((entry) => entry.id === pack?.id));
  const list = owner?.packs ?? all;
  return {
    chapter: owner?.chapter ?? null,
    position: list.findIndex((entry) => entry.id === pack?.id) + 1,
    total: list.length,
  };
}

// #1255 (unit tested): the four badge dots of one quest, in the fixed V2 order (Rapidité,
// Autonomie, Sans erreur, Maîtrise). Gold circle only when all four are held; blue for a
// solved quest that is not mastered; other states keep their own look.
export const BADGE_ORDER = Object.freeze(['speed', 'autonomy', 'noError', 'mastery']);
export function questDots(held = {}, solved = false) {
  const dots = BADGE_ORDER.map((key) => ({ key, earned: !!held[key] }));
  const earned = dots.filter((dot) => dot.earned).length;
  return { dots, earned, tone: solved ? (earned === dots.length ? 'gold' : 'blue') : 'none' };
}

// #1255 (owner's review, unit tested): in portrait the quests follow a winding path that
// takes as many rows as the screen shows without scrolling. The row counts to try, most
// rows first: two quests per row, then three rows, then five quests per row.
export function questJourneyShapes(count) {
  if (!(count > 0)) return [];
  const pairs = Math.ceil(count / 2);
  return [...new Set([pairs, Math.min(3, pairs), Math.ceil(count / 5)])].sort((a, b) => b - a);
}
// The quests of each row, the longer rows first (ten quests on three rows: 4 · 3 · 3).
export function questJourneyRows(count, rows) {
  const base = Math.floor(count / rows);
  return Array.from({ length: rows }, (_, row) => base + (row < count % rows ? 1 : 0));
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
  // #1255: the chapter list sits in the app header. Where that header is covered (the
  // acceptance-test banner), Mon ciel shows the same control at its own top instead.
  chapterInHeader = () => true,
}) {
  const host = document.querySelector('#mapModal .map-sheet');
  if (!host) return null;
  const root = document.createElement('section');
  root.id = 'v2Sky';
  root.className = 'v2-sky';
  root.hidden = true;
  host.querySelector('#skyNavigation')?.before(root) ?? host.append(root);
  // #1255: one stable polite region announces a step into another adventure or chapter
  // (outside the root, so re-renders never drop the announcement).
  const live = document.createElement('p');
  live.id = 'v2SkyLive';
  live.className = 'v2-sky-live';
  live.setAttribute('aria-live', 'polite');
  root.after(live);
  const portrait = document.defaultView.matchMedia(
    '(orientation: portrait) and (max-width: 700px) and (pointer: coarse)',
  );
  let packId = null;
  let compactId = null;
  let activeId = null;
  let entryContext = null;
  // #1255: set when a step lands in another adventure or chapter, to announce it once.
  let crossing = null;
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
  // A swipe on the adventure banner steps the adventure; in portrait, a swipe on the
  // carousel, the quests or the tiles of a locked adventure steps the constellation. Both
  // sequences cross adventures and chapters (#1255). On desktop the overview steps the
  // adventure and the detail steps the constellation.
  attachSwipe(root, (delta, target) => {
    if (!portrait.matches) {
      if (detailId) return detailStep(delta);
      stepAdventure(delta);
      return true;
    }
    if (target.closest('.v2-sky-summary')) stepAdventure(delta);
    else if (target.closest('.v2-compact-carousel,.v2-compact-panel,.v2-sky-grid')) step(delta);
    else return false;
    return true;
  });
  const rowObserver = new document.defaultView.ResizeObserver(fitQuestRows);
  // The scroller grows with its content: a taller or shorter window is not a resize of it.
  document.defaultView.addEventListener('resize', () => {
    if (!root.hidden) fitQuestRows();
  });
  // Places the quests on `rows` rows, alternating the direction of travel, on a grid of
  // sixty columns (shared by rows of one to five quests).
  function layoutJourney(panel, rows) {
    const items = [...panel.querySelectorAll('.v2-quest-rows > li')];
    panel.dataset.questRows = String(rows);
    let index = 0;
    questJourneyRows(items.length, rows).forEach((count, row) => {
      const span = 60 / count;
      for (let k = 0; k < count; k++) {
        const item = items[index++];
        const column = row % 2 ? count - 1 - k : k;
        item.style.gridRow = String(row + 1);
        item.style.gridColumn = column * span + 1 + ' / span ' + span;
      }
    });
  }
  // Draws the path through the centres of the quest circles, as they are laid out.
  function drawJourney(panel) {
    const journey = panel.querySelector('.v2-quest-journey');
    const svg = journey?.querySelector('.v2-quest-path');
    if (!svg) return;
    const box = journey.getBoundingClientRect();
    const width = journey.clientWidth;
    const points = [...journey.querySelectorAll('.v2-quest-rows > li')].map((item) => {
      const circle = item.querySelector('.v2-quest-number').getBoundingClientRect();
      return {
        x: circle.left + circle.width / 2 - box.left - journey.clientLeft,
        y: circle.top + circle.height / 2 - box.top - journey.clientTop,
        r: circle.width / 2,
        row: item.style.gridRow,
        future: item.dataset.state === 'locked',
      };
    });
    svg.setAttribute('viewBox', `0 0 ${width} ${journey.clientHeight}`);
    svg.replaceChildren();
    const n = (value) => value.toFixed(1);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const segment = document.createElementNS(svg.namespaceURI, 'path');
      if (a.row === b.row) segment.setAttribute('d', `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`);
      else {
        // A turn at the end of a row: it bulges outwards, inside the journey.
        const right = a.x > width / 2;
        const bulge = a.r + (b.y - a.y) * 0.45;
        const reach = right ? Math.min(width - 3, Math.max(a.x, b.x) + bulge) : Math.max(3, Math.min(a.x, b.x) - bulge);
        const control = (x) => n(x + (reach - x) / 0.75);
        segment.setAttribute('d', `M${n(a.x)} ${n(a.y)}C${control(a.x)} ${n(a.y)} ${control(b.x)} ${n(b.y)} ${n(b.x)} ${n(b.y)}`);
      }
      segment.setAttribute('class', b.future ? 'is-future' : 'is-lit');
      svg.append(segment);
    }
  }
  function fitQuestRows() {
    const panel = root.querySelector('.v2-compact-panel');
    if (!panel) return;
    const shapes = questJourneyShapes(panel.querySelectorAll('.v2-quest-rows > li').length);
    if (!shapes.length) return;
    if (root.hidden || !root.clientHeight) {
      layoutJourney(panel, shapes.at(-1));
      return;
    }
    for (const rows of shapes) {
      layoutJourney(panel, rows);
      if (root.scrollHeight <= root.clientHeight + 1) break;
    }
    drawJourney(panel);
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

  function constellationVisible(entry) {
    return !incompleteOnly || !celestialMastered(celestialScope(getProgress(), questsOf(entry)));
  }

  const ownerOf = (id, list = packs()) =>
    list.find((item) => item.constellations?.some((c) => c.id === id)) ?? null;

  // #1255: moving to another adventure (or chapter) is announced once, politely, and the
  // header plays a discreet transition; never a « next chapter » page.
  function noteCrossing(from, to) {
    if (!from || !to || from.id === to.id) return;
    const catalogue = getModel();
    const before = skyPlace(catalogue, from).chapter;
    const after = skyPlace(catalogue, to).chapter;
    crossing = before?.id !== after?.id ? 'chapter' : 'adventure';
  }

  // Selects one constellation of the continuous carousel (portrait) and renders it.
  function goTo(entry, pack, { origin = null, focusSelector = null } = {}) {
    if (!entry || !pack) return false;
    const from = ownerOf(activeId) ?? packs().find((item) => item.id === packId);
    noteCrossing(from, pack);
    const top = root.scrollTop;
    const moved = from?.id !== pack.id;
    packId = pack.id;
    compactId = entry.id;
    revealed = null;
    hintUntil = 0;
    render();
    root.scrollTop = moved ? 0 : top;
    if (focusSelector || origin) {
      (
        (focusSelector && root.querySelector(focusSelector + ':not(:disabled)')) ??
        root.querySelector('.v2-compact-slide[aria-current="true"]')
      )?.focus({ preventScroll: true });
    }
    return true;
  }

  // One step of the carousel: the neighbouring visible constellation, across adventures
  // and chapters, never beyond the ends of the sky. A temporarily unverifiable adventure
  // keeps its existing notice; a catalogue adventure is shown in place, locked.
  function step(delta, origin) {
    // The filter may hide the whole adventure shown: the step then starts from its edge.
    const list = packs().find((item) => item.id === packId)?.constellations ?? [];
    const from = activeId ?? (delta > 0 ? list.at(-1) : list[0])?.id;
    const target = from ? neighbourConstellation(packs(), from, delta, constellationVisible) : null;
    if (!target) return false;
    if (!target.pack.accessible && !inlineLocked(target.pack)) {
      onLocked(target.pack, origin);
      return true;
    }
    return goTo(target.entry, target.pack, {
      origin,
      focusSelector: origin ? `[data-v2-constellation-step="${delta}"]` : null,
    });
  }

  // The constellation an adventure opens on: the remembered one, else the first open
  // visible one, else its first visible one (the filter applies everywhere).
  function startOf(pack) {
    const list = (pack?.constellations ?? []).filter(constellationVisible);
    const remembered = [compactId, detailId, getSelectedConstellationId()];
    return (
      list.find((entry) => remembered.includes(entry.id)) ??
      list.find((entry) => !!pack.accessible && unlocked(entry, pack)) ??
      list[0] ??
      null
    );
  }

  // #1255 (owner's review, 7/12/2026): the adventure banner keeps its arrows. One step
  // shows the previous or next adventure of the whole sky, across chapters, never beyond
  // its ends. A temporarily unverifiable adventure keeps its existing notice; a catalogue
  // adventure is shown in place, locked. At the last adventure, while a published chapter
  // is still closed, the next arrow opens the chapter list, which says how it opens.
  function jumpToPack(pack) {
    const from = ownerOf(activeId) ?? packs().find((item) => item.id === packId);
    noteCrossing(from, pack);
    hintUntil = 0;
    packId = pack.id;
    compactId = null;
    if (!portrait.matches) detailId = null;
    revealed = null;
    render();
    root.scrollTop = 0;
  }

  function closedChapterAhead(catalogue = getModel()) {
    const present = modelChapters(catalogue);
    const last = present.at(-1)?.chapter.number ?? 0;
    return !!last && CHAPTERS.some((chapter) => chapter.number > last);
  }

  function stepAdventure(delta, origin) {
    const all = packs();
    const index = all.findIndex((pack) => pack.id === packId);
    const next = index < 0 ? null : all[index + delta];
    if (!next) {
      if (!origin || delta < 0 || !closedChapterAhead()) return false;
      openChapterMenu(true);
      return true;
    }
    if (!next.accessible && !inlineLocked(next)) {
      onLocked(next, origin);
      return true;
    }
    jumpToPack(next);
    if (origin || !portrait.matches) {
      (
        root.querySelector(`[data-v2-step="${delta}"]:not(:disabled)`) ??
        root.querySelector('[data-v2-step]:not(:disabled)')
      )?.focus({ preventScroll: true });
    }
    return true;
  }

  function adventureArrow(delta, enabled) {
    const button = el('button', 'v2-sky-step', delta < 0 ? '‹' : '›');
    button.type = 'button';
    button.dataset.v2Step = String(delta);
    button.setAttribute('aria-label', t(delta < 0 ? 'v2.previousAdventure' : 'v2.nextAdventure'));
    button.disabled = !enabled;
    button.addEventListener('click', () => stepAdventure(delta, button));
    return button;
  }

  // #1255 (owner's review): the chapter is chosen from a drop-down list shown in the app
  // header, in place of the « Mon ciel » title. It lists every published chapter (a closed
  // one says how it opens) and the chapters still to come. Choosing a chapter shows the
  // adventure last seen there. Every chapter in play order; a sky outside the known
  // chapters (catalogue growth, fixtures) is listed under its own label.
  const chapterMemory = new Map();
  let chapterNav = null;
  function chapterBlocks(catalogue = getModel()) {
    const present = modelChapters(catalogue);
    const blocks = CHAPTERS.map((chapter) => ({
      id: chapter.id,
      chapter,
      label: t(chapter.titleKey),
      item: present.find((entry) => entry.chapter.id === chapter.id) ?? null,
    })).filter(({ item }) => item || present.length);
    for (const sky of catalogue?.skies ?? []) {
      if (sky.packs?.length && !CHAPTERS.some((chapter) => chapter.skyId === sky.id))
        blocks.push({ id: 'sky-' + sky.id, chapter: null, label: sky.label || t('sky.adventures'), item: { packs: sky.packs } });
    }
    return blocks;
  }

  function chapterSelector() {
    if (chapterNav) return chapterNav;
    chapterNav = el('div', 'v2-chapter-select');
    const button = el('button', 'v2-chapter-button');
    button.type = 'button';
    button.id = 'v2ChapterButton';
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'v2ChapterMenu');
    const menu = el('div', 'v2-chapter-menu');
    menu.id = 'v2ChapterMenu';
    menu.hidden = true;
    button.addEventListener('click', () => openChapterMenu(menu.hidden));
    chapterNav.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || menu.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      openChapterMenu(false);
    });
    document.addEventListener('pointerdown', (event) => {
      if (!menu.hidden && !chapterNav.contains(event.target)) openChapterMenu(false, { focus: false });
    });
    chapterNav.append(button, menu);
    syncChapterSelector();
    return chapterNav;
  }

  function syncChapterSelector(catalogue = getModel(), pack = packs(catalogue).find((item) => item.id === packId)) {
    if (!chapterNav) return;
    const button = chapterNav.firstElementChild;
    const block = chapterBlocks(catalogue).find(({ item }) => item?.packs.some((entry) => entry.id === pack?.id));
    if (block && pack) chapterMemory.set(block.id, pack.id);
    // « Chapitre I · Le Ciel réel » on two lines, so that a long name keeps its place.
    const [kicker, ...rest] = (block?.label ?? t('sky.title')).split(' · ');
    const name = rest.join(' · ');
    const chevron = el('span', 'v2-chapter-chevron', '▾');
    chevron.setAttribute('aria-hidden', 'true');
    button.replaceChildren(
      ...(name ? [el('span', 'v2-chapter-kicker', kicker)] : []),
      el('strong', 'v2-chapter-name', name || kicker),
      chevron,
    );
    button.dataset.chapter = block?.id ?? '';
    button.setAttribute('aria-label', t('v2.chapterSelect', { name: block?.label ?? t('sky.title') }));
  }

  function openChapterMenu(open, { focus = true } = {}) {
    const nav = chapterSelector();
    const [button, menu] = nav.children;
    if (open === !menu.hidden) return;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    menu.replaceChildren();
    if (!open) {
      if (focus) button.focus({ preventScroll: true });
      return;
    }
    const catalogue = getModel();
    const progress = getProgress();
    const blocks = chapterBlocks(catalogue);
    const current = button.dataset.chapter;
    const list = el('ul', 'v2-chapter-list');
    blocks.forEach(({ id, chapter, label, item }, index) => {
      const row = el('li', 'v2-chapter-item');
      row.dataset.chapter = id;
      if (!item) {
        row.dataset.state = 'closed';
        const lock = el('span', 'v2-chapter-mark', '🔒');
        lock.setAttribute('aria-hidden', 'true');
        const copy = el('div', 'v2-chapter-copy');
        copy.append(el('strong', '', label), el('small', '', t(index ? 'v2.chapterClosed' : 'v2.stateLocked')));
        row.append(lock, copy);
        list.append(row);
        return;
      }
      const scope = celestialScope(progress, item.packs.flatMap((pack) => packQuests(pack)));
      row.dataset.state = id === current ? 'current' : 'open';
      const go = el('button', 'v2-chapter-go');
      go.type = 'button';
      go.dataset.v2Chapter = id;
      if (id === current) go.setAttribute('aria-current', 'true');
      const mark = el('span', 'v2-chapter-mark', id === current ? '✓' : celestialMastered(scope) ? '✦' : '›');
      mark.setAttribute('aria-hidden', 'true');
      const copy = el('span', 'v2-chapter-copy');
      copy.append(
        el('strong', '', label),
        el('small', '', t('v2.detailQuests', scope) + ' · ' + completionPercent(scope) + ' %'),
      );
      go.append(mark, copy);
      go.addEventListener('click', () => goChapter(id, item));
      row.append(go);
      // #1228: the celebration of a finished chapter can be seen again from here.
      const followed = !!chapter && blocks.some((other) => other.item && other.chapter?.number === chapter.number + 1);
      if (scope.complete && followed && chapterComplete()) {
        const replay = el('button', 'v2-chapter-replay', t('chapter.replay'));
        replay.type = 'button';
        replay.setAttribute('aria-haspopup', 'dialog');
        replay.addEventListener('click', () => {
          openChapterMenu(false, { focus: false });
          onChapterReplay(button);
        });
        row.append(replay);
      }
      list.append(row);
    });
    menu.append(list);
    // #1240: the Premium strip and the chapters still to come (III to X), whose names
    // stay a mystery until they are published.
    const label = premiumBanner();
    if (label)
      menu.append(bannerButton(label, () => {
        openChapterMenu(false, { focus: false });
        onPremium(button);
      }));
    const future = el('ol', 'v2-future-chapters');
    future.setAttribute('aria-label', t('chapter.upcoming'));
    for (let number = CHAPTERS.length + 1; number <= PLANNED_CHAPTERS; number++) {
      const item = el('li', 'v2-future-chapter');
      const mark = el('span', 'v2-future-chapter-mark', '?');
      mark.setAttribute('aria-hidden', 'true');
      item.append(mark, el('strong', '', t('chapter.numbered', { number: ROMAN[number] })), el('span', '', t('chapter.mystery')));
      future.append(item);
    }
    if (future.childElementCount) menu.append(future);
    if (focus) (menu.querySelector('.v2-chapter-go[aria-current="true"]') ?? menu.querySelector('.v2-chapter-go'))?.focus({ preventScroll: true });
  }

  function goChapter(id, item) {
    const button = chapterSelector().firstElementChild;
    const same = button.dataset.chapter === id;
    openChapterMenu(false, { focus: false });
    if (!same) {
      const wanted = [chapterMemory.get(id), getSelectedPackId()];
      const pack = item.packs.find((entry) => wanted.includes(entry.id)) ?? item.packs[0];
      if (!pack.accessible && !inlineLocked(pack)) onLocked(pack, button);
      else jumpToPack(pack);
    }
    button.focus({ preventScroll: true });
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

  // The adventure banner, as shipped before #1255: arrows on both sides, the adventure's
  // place in its chapter, name, progress, ranking and counters.
  function renderSummary(catalogue, pack, model, compact) {
    const all = packs(catalogue);
    const index = all.indexOf(pack);
    const place = skyPlace(catalogue, pack);
    const name = adventureDisplayName(pack, t) || t('sky.adventure');
    const positionLabel = t('v2.adventurePosition', { position: place.position, total: place.total });
    const pageLabel = (place.chapter ? t(place.chapter.shortKey) + ' · ' : '') + positionLabel;
    const summary = el('div', 'v2-sky-summary');
    summary.dataset.adventure = pack.id;
    const head = el('div', 'v2-sky-head');
    head.append(el('h3', 'v2-sky-adventure', name));
    const arrows = el('div', 'v2-sky-arrows');
    arrows.append(
      adventureArrow(-1, !!all[index - 1]),
      el('span', 'v2-sky-page', pageLabel),
      adventureArrow(1, !!all[index + 1] || closedChapterAhead(catalogue)),
    );
    head.append(arrows);
    if (crossing) head.dataset.crossed = crossing;
    const totals = el('div', 'v2-sky-totals');
    if (compact) {
      const quests = el('span', 'v2-sky-quests', t('v2.detailQuests', model.scope));
      const badges = el('span', 'v2-sky-badges-total', t('v2.skyBadgeTotal', model.scope));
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
      Promise.resolve(adventureRank(pack.id)).then((rank) => {
        if (!ranking.isConnected || root.hidden || (!compact && detailId) || packId !== pack.id) return;
        position.textContent = Number.isSafeInteger(rank) && rank > 0
          ? t('v2.adventurePlace', { place: rank }) + ' · ' : '';
      });
    }
    // A polite announcement when a step lands in another adventure or chapter.
    if (crossing)
      live.textContent = (crossing === 'chapter' && place.chapter ? t(place.chapter.titleKey) + ' · ' : '') + name + ' · ' + positionLabel;
    return summary;
  }

  function mountChapterSelector(focused) {
    if (chapterInHeader()) return;
    root.prepend(chapterSelector());
    if (focused?.isConnected) focused.focus({ preventScroll: true });
  }

  function render() {
    const navFocus = chapterNav?.contains(document.activeElement) ? document.activeElement : null;
    closeExplanation();
    rowObserver.disconnect();
    const catalogue = getModel();
    activeId = null;
    const compact = portrait.matches;
    if (!compact && !detailId && !guideOpened && !root.hidden) {
      const help = guide();
      if (help) {
        guideOpened = true;
        const owner = ownerOf(help.constellationId, packs(catalogue));
        if (owner?.accessible) detailId = help.constellationId;
      }
    }
    root.dataset.mode = compact ? 'compact' : detailId ? 'detail' : 'overview';
    if (!compact && detailId) {
      const pack = ownerOf(detailId, packs(catalogue));
      const entry = pack?.constellations.find((item) => item.id === detailId);
      if (entry && constellationVisible(entry)) {
        activeId = detailId;
        crossing = null;
        root.replaceChildren();
        renderDetail(entry, pack);
        syncChapterSelector(catalogue, pack);
        onRender();
        return;
      }
      detailId = null;
      revealed = null;
      root.dataset.mode = 'overview';
    }
    const all = packs(catalogue);
    // Portrait: the remembered constellation decides the adventure shown.
    if (compact && compactId) {
      const owner = ownerOf(compactId, all);
      if (owner) packId = owner.id;
      else compactId = null;
    }
    if (!packId || !all.some((pack) => pack.id === packId)) packId = getSelectedPackId();
    const pack = all.find((item) => item.id === packId) ?? all[0];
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
    const summary = renderSummary(catalogue, pack, model, compact);
    crossing = null;
    syncChapterSelector(catalogue, pack);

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
    if (compact) {
      renderCompact(model, summary, offer, hint, packs(catalogue).indexOf(pack), packs(catalogue).length);
      mountChapterSelector(navFocus);
      onRender();
      return;
    }
    const grid = renderGrid(model, pack);
    root.append(summary, ...(offer ? [offer] : []), hint, constellationHeading(t('v2.constellations')), grid);
    mountChapterSelector(navFocus);
    onRender();
  }

  // The constellations of one adventure as cards (desktop overview) or, for a locked
  // adventure in portrait, as small tiles under the carousel (#1240).
  function renderGrid(model, pack, current = null) {
    const grid = el('div', 'v2-sky-grid');
    for (const card of model.cards) {
      if (incompleteOnly && celestialMastered(card.scope)) continue;
      const button = el('button', 'v2-card');
      button.type = 'button';
      button.dataset.state = card.state;
      button.dataset.constellationId = card.entry.id;
      if (card.entry.id === current) button.setAttribute('aria-current', 'true');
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
    return grid;
  }

  function slideModel(entry, pack) {
    const scope = celestialScope(getProgress(), questsOf(entry));
    return { entry, pack, scope, state: constellationState(scope, { accessible: !!pack.accessible }), percent: completionPercent(scope) };
  }

  function renderCompact(model, summary, offer, hint, index, total) {
    const { pack, cards } = model;
    // The adventure's place among its neighbours, as page dots under the banner.
    const pages = el('div', 'v2-compact-pages');
    pages.setAttribute('aria-hidden', 'true');
    const pageStart = Math.floor(index / 6) * 6;
    for (let i = pageStart; i < Math.min(pageStart + 6, total); i++) {
      const dot = el('span');
      dot.classList.toggle('is-current', i === index);
      pages.append(dot);
    }
    root.append(summary, pages);
    if (offer) root.append(offer);
    if (hint.style.visibility === 'visible') {
      root.append(hint);
      setTimeout(() => hint.remove(), Math.max(0, hintUntil - Date.now()));
    }
    const all = packs();
    const current =
      cards.find(({ entry }) => entry.id === compactId && constellationVisible(entry))?.entry ??
      startOf(pack);
    const owner = pack;
    const carousel = el('section', 'v2-compact-carousel');
    const position = current ? (owner.constellations ?? []).indexOf(current) : -1;
    carousel.append(constellationHeading(current
      ? t('v2.constellationPage', { position: position + 1, total: owner.constellations.length })
      : t('v2.constellations')));
    root.append(carousel);
    const arrow = (delta, target) => {
      const button = el('button', 'v2-sky-step', delta < 0 ? '‹' : '›');
      button.type = 'button';
      button.dataset.v2ConstellationStep = String(delta);
      button.setAttribute('aria-label', t(delta < 0 ? 'v2.previousConstellation' : 'v2.nextConstellation'));
      button.disabled = !target;
      button.addEventListener('click', () => {
        if (current) return step(delta, button);
        // The filter hides this whole adventure: the arrows still reach its neighbours.
        if (!target.pack.accessible && !inlineLocked(target.pack)) return onLocked(target.pack, button);
        goTo(target.entry, target.pack, { origin: button, focusSelector: `[data-v2-constellation-step="${delta}"]` });
      });
      return button;
    };
    if (!current) {
      const list = owner.constellations ?? [];
      const before = list.length ? neighbourConstellation(all, list[0].id, -1, constellationVisible) : null;
      const after = list.length ? neighbourConstellation(all, list.at(-1).id, 1, constellationVisible) : null;
      const rail = el('div', 'v2-compact-rail');
      rail.append(
        arrow(-1, before),
        el('p', 'v2-sky-empty', t(before || after ? 'v2.skyFilterEmpty' : 'v2.skyFilterEmptyAll')),
        arrow(1, after),
      );
      carousel.append(rail);
      return;
    }
    activeId = current.id;
    compactId = current.id;
    const previous = neighbourConstellation(all, current.id, -1, constellationVisible);
    const next = neighbourConstellation(all, current.id, 1, constellationVisible);
    const rail = el('div', 'v2-compact-rail');
    const slides = el('div', 'v2-compact-slides');
    [previous, { entry: current, pack: owner }, next].forEach((item, column) => {
      if (!item) return;
      const slide = slideModel(item.entry, item.pack);
      const button = el('button', 'v2-compact-slide');
      button.type = 'button';
      button.dataset.constellationId = slide.entry.id;
      button.dataset.state = slide.state;
      button.style.gridColumn = String(column + 1);
      // #1255: a neighbour from another adventure is marked, discreetly.
      if (item.pack.id !== owner.id) {
        button.dataset.otherAdventure = item.pack.id;
        button.classList.add('is-other-adventure');
      }
      if (column === 1) button.setAttribute('aria-current', 'true');
      const name = displayName(slide.entry);
      button.setAttribute('aria-label', t('v2.cardLabel', { name, state: t(LABELS[slide.state]), ...slide.scope }) +
        (item.pack.id !== owner.id ? ', ' + (adventureDisplayName(item.pack, t) || t('sky.adventure')) : ''));
      button.append(
        figure(slide.entry, slide.scope),
        el('strong', '', name),
        el('span', '', slide.state === 'locked' ? MARKS.locked : (slide.state === 'mastered' ? '✦ ' : '') + slide.percent + ' %'),
      );
      button.addEventListener('click', () => {
        if (column === 1) {
          if (!owner.accessible) revealOffer(owner, button);
          return;
        }
        if (!item.pack.accessible && !inlineLocked(item.pack)) return onLocked(item.pack, button);
        goTo(item.entry, item.pack, { origin: button, focusSelector: '.v2-compact-slide[aria-current="true"]' });
      });
      slides.append(button);
    });
    rail.append(arrow(-1, previous), slides, arrow(1, next));
    carousel.append(rail);
    if (offer) {
      // #1240: a locked adventure previews every constellation as tiles, never its quests.
      root.append(renderGrid(model, pack, current.id));
      return;
    }
    const panel = el('section', 'v2-compact-panel');
    panel.dataset.constellationId = current.id;
    renderDetail(current, owner, panel);
    root.append(panel);
    fitQuestRows();
    rowObserver.observe(panel);
    rowObserver.observe(root);
  }

  function openDetail(entry, { focus = true } = {}) {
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
  // constellation of the continuous sky (#1255): across adventures and chapters, a
  // catalogue adventure locked in place, no wrap at the ends, no change of rights.
  function detailNeighbour(delta) {
    return neighbourConstellation(packs(), detailId, delta, constellationVisible);
  }

  // Always handled, so the click ending a swipe never opens the quest under the finger.
  function detailStep(delta, origin) {
    const target = detailNeighbour(delta);
    if (!target) return true;
    const from = ownerOf(detailId);
    if (!target.pack.accessible) {
      if (!inlineLocked(target.pack)) {
        onLocked(target.pack, origin);
        return true;
      }
      // #1240: the locked neighbour opens as an adventure page, never its quests.
      noteCrossing(from, target.pack);
      packId = target.pack.id;
      detailId = null;
      render();
      root.scrollTop = 0;
      root.querySelector('[data-v2-step]:not(:disabled)')?.focus({ preventScroll: true });
      return true;
    }
    noteCrossing(from, target.pack);
    packId = target.pack.id;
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
      button.disabled = !target;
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
    // #1255: one total in the main path; the four real counters, in the order of the
    // dots, one gesture away (and in the accessible name).
    const counts = el('div', 'v2-progress-help v2-detail-counts');
    const countsLabel = t('v2.badgeCounts', {
      speed: scope.badges?.speed ?? 0,
      autonomy: scope.badges?.autonomy ?? 0,
      noError: scope.badges?.noError ?? 0,
      mastery: scope.badges?.mastery ?? 0,
    });
    const total = el('button', 'v2-detail-total', t('v2.skyBadgeTotal', scope));
    total.type = 'button';
    total.setAttribute('aria-label', t('v2.skyBadgeTotal', scope) + '. ' + countsLabel);
    const breakdown = el('div', 'v2-progress-explanation v2-badge-breakdown');
    breakdown.id = 'v2-badges-' + entry.id;
    breakdown.hidden = true;
    breakdown.append(el('p', 'v2-badge-order', t('v2.badgeDotsOrder')));
    const countList = el('ul', 'v2-detail-count-list');
    for (const key of BADGE_ORDER) {
      const count = el('li', 'v2-detail-count');
      count.dataset.badge = key;
      count.append(t('badges.' + key) + ' ' + (scope.badges?.[key] ?? 0) + '/' + scope.total);
      countList.append(count);
    }
    breakdown.append(countList);
    total.setAttribute('aria-controls', breakdown.id);
    total.setAttribute('aria-expanded', 'false');
    total.addEventListener('click', () => {
      const wasOpen = openExplanation?.button === total;
      closeExplanation();
      if (wasOpen) return;
      openExplanation = { button: total, copy: breakdown };
      breakdown.hidden = false;
      total.setAttribute('aria-expanded', 'true');
    });
    if (compact) total.title = t('v2.detailBadges', { percent: badgePercent });
    counts.append(total, breakdown);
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
      // #1255: gold circle only for a quest with its four badges, blue for a solved one
      // that is not mastered; ready and locked keep their own look.
      const dots = questDots(held, info.state === 'solved');
      row.classList.toggle('is-mastered', mastered && dots.tone === 'gold');
      row.dataset.tone = dots.tone;
      if (guided && guided.questId === quest.id) {
        row.classList.add('is-guided');
        row.setAttribute('aria-describedby', 'v2SkyGuideAction');
      }
      // Four dots on the lower arc of the circle, fixed order, gold earned / grey missing.
      const circle = el('strong', 'v2-quest-number', String(number));
      const slots = el('span', 'v2-quest-badges');
      slots.setAttribute('aria-hidden', 'true');
      for (const dot of dots.dots) {
        const slot = el('span', 'v2-quest-badge' + (dot.earned ? ' is-earned' : ''));
        slot.dataset.badge = dot.key;
        slot.title = t('badges.' + dot.key) + ', ' + t(dot.earned ? 'v2.badgeEarned' : 'v2.badgeMissing');
        slots.append(slot);
      }
      circle.append(slots);
      row.append(circle);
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
            badges: dots.earned,
          }),
          time ? t('v2.questBest', { time }) : null,
          cooldown ? t('v2.questCooldown', { minutes: info.cooldownMinutes }) : null,
          info.state === 'solved' && info.held ? info.heldReason || t('v2.questSyncing') : null,
          info.state === 'solved' && place ? t('v2.questPlace', { place }) : null,
          ...dots.dots.map(
            (dot) => t('badges.' + dot.key) + ', ' + t(dot.earned ? 'v2.badgeEarned' : 'v2.badgeMissing'),
          ),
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
    if (shown && compact) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      path.setAttribute('class', 'v2-quest-path');
      path.setAttribute('aria-hidden', 'true');
      journey.append(path);
    }
    journey.append(list);
    if (shown) {
      // #1255: a discreet legend of the dots (the order is in the badge breakdown).
      const legend = el('p', 'v2-quest-legend');
      for (const [className, key] of [['is-earned', 'v2.badgeDotEarned'], ['', 'v2.badgeDotMissing']]) {
        const item = el('span', 'v2-quest-legend-item');
        const dot = el('span', 'v2-quest-legend-dot' + (className ? ' ' + className : ''));
        dot.setAttribute('aria-hidden', 'true');
        item.append(dot, t(key));
        legend.append(item);
      }
      journey.append(legend);
    }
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
      const desktop = !portrait.matches;
      const filteredReturn = desktop && incompleteOnly && explicit;
      if (desktop && !filteredReturn) return;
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
      crossing = null;
      chapterMemory.clear();
      if (chapterNav) openChapterMenu(false, { focus: false });
      live.textContent = '';
      revealed = null;
    },
    // #1175: open the overview on one adventure (« Explorer les Abysses »).
    showAdventure(id) {
      if (!packs().some((pack) => pack.id === id)) return false;
      packId = id;
      detailId = null;
      compactId = null;
      if (!root.hidden) render();
      return true;
    },
    // The chapter drop-down list shown in the app header while Mon ciel is on screen.
    chapterSelector,
    root,
  };
}
