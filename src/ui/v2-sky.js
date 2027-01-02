// LUMEN V2 · Mon ciel overview (#1081 PR 2 · D1, D3–D6, D9, D14, D15, D18, D20, D29).
// Presentation only, inside the existing Mon ciel dialog and only under the V2 shell.
// Counts come from the catalogue and the loaded progress (celestialScope); access
// from the same decisions as V1 (accessible packs, unlocked constellations). Opening
// a constellation, the shop, the daily challenge or resuming reuses V1 entry points.
import {
  celestialMastered,
  celestialScope,
  masteredRevealSteps,
  questNeedsCompletion,
} from './celestial-progress.js';
import {
  astronomicalIllumination,
  astronomicalPrimarySvg,
  astronomicalRevealSteps,
} from './astronomical-reference-svg.js';
import { adventureDisplayName } from './adventure-copy.js';
import { attachSwipe } from './v2-swipe.js';
import { CHAPTERS, constellationTraceHidden, modelChapters } from '../campaign/chapters.js';
import { CONTENT_PACKS } from '../campaign/content.js';
// #1240 (owner, 6/12/2026): the game is planned in ten chapters.
const PLANNED_CHAPTERS = 10;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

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
    return { entry, scope, state, open, veiled };
  });
  const scope = celestialScope(progress, packQuests(pack));
  return { pack, cards, scope };
}

// #1315 · #1329 (unit tested): a share of a scope's quests as a whole number. It says 0
// only for none and 100 only for all of them; in between it is rounded down, and never
// below 1 once a first quest counts.
export function sharePercent(count, total) {
  if (!(total > 0) || !(count > 0)) return 0;
  if (count >= total) return 100;
  return Math.min(99, Math.max(1, Math.floor((count * 100) / total)));
}

// #1329 (unit tested): the two shares of a chapter or an adventure, on its whole quest
// count (locked and unplayed quests included): « Terminé » for the solved quests and
// « Maîtrisé » for the mastered ones, which are part of the solved ones and never added
// to them. `parts` are the exact proportions of the single bar (mastered, solved but not
// mastered, not solved), whatever the rounding of the two labels.
export function progressShares(scope) {
  const total = Math.max(0, Math.trunc(scope?.total) || 0);
  const completed = Math.min(total, Math.max(0, Math.trunc(scope?.completed) || 0));
  const mastered = Math.min(completed, Math.max(0, Math.trunc(scope?.mastered) || 0));
  return {
    done: sharePercent(completed, total),
    mastered: sharePercent(mastered, total),
    parts: total
      ? { mastered: mastered / total, solved: (completed - mastered) / total, rest: (total - completed) / total }
      : { mastered: 0, solved: 0, rest: 1 },
  };
}

// #1315 (navigation, unit tested): where the n-th adventure card sits on the two-column
// path (01 02 / 04 03 / 05 06 …) and which way the path leaves it. It shows the order of
// the adventures; it is not an unlocking rule.
export function adventureCardPlace(index, count) {
  const row = Math.floor(index / 2);
  const second = index % 2 === 1;
  const reversed = row % 2 === 1;
  return {
    row: row + 1,
    column: second === reversed ? 1 : 2,
    next: index >= count - 1 ? null : second ? 'down' : reversed ? 'left' : 'right',
  };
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

// #1318 (unit tested): the one state a quest shows in the main path. « Maîtrisée » is a
// solved quest with nothing left to earn; it also counts among the solved ones.
export function questMark(state, mastered = false) {
  if (state === 'solved') return mastered ? 'mastered' : 'solved';
  return state === 'ready' ? 'ready' : 'locked';
}
const QUEST_GLYPHS = { mastered: '✦', solved: '✓', ready: '▶', locked: '🔒' };
const QUEST_LABELS = {
  mastered: 'v2.stateMastered',
  solved: 'v2.questResolved',
  ready: 'v2.questToPlay',
  locked: 'v2.stateLocked',
};

// #1255 · #1315 (unit tested): in portrait the quests follow a winding path. The row
// counts to try, most rows first: three rows (ten quests: 4 · 3 · 3), then five quests
// per row when the height runs short and, where the panel is wide enough for it (a
// computer), every quest on one row. The constellation's drawing takes the room left.
export function questJourneyShapes(count, { single = false } = {}) {
  if (!(count > 0)) return [];
  const pairs = Math.ceil(count / 2);
  return [...new Set([Math.min(3, pairs), Math.ceil(count / 5), ...(single ? [1] : [])])].sort((a, b) => b - a);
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
  // #1315: the caller's place on the ranking of one constellation (or null: never an
  // invented rank) and the way to that ranking.
  constellationRank = () => null,
  chapterRank = () => null,
  onChapterRanking = () => {},
  onConstellationRanking = () => {},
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
  // #1598: the Défi du jour above the adventure, { state, title, copy, action, open } or null.
  dailyBanner = () => null,
  // The avatar dressed by itself, { title, copy, action, open(from), dismiss } or null, until seen.
  lookNotice = () => null,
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
  // #1365: a discreet account banner under the sky of a guest (an element, or null).
  accountBanner = () => null,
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
  // #1255 (owner's review, 8/12/2026) · #1315: Mon ciel is one screen on every device:
  // the way back to « Chapitres et aventures », one constellation, its quests. The media
  // query only says whether the window is a narrow portrait one.
  const portrait = document.defaultView.matchMedia(
    '(orientation: portrait) and (max-width: 700px)',
  );
  let packId = null;
  let compactId = null;
  let activeId = null;
  let entryContext = null;
  // #1255: set when Mon ciel opens on another adventure or chapter, to announce it once.
  let crossing = null;
  // #1315 (navigation, 12/12): Mon ciel shows one adventure. « Chapitres et aventures »
  // lists the ten chapters, one line each; at most one of them shows its adventure cards.
  // `currentAdventure` is the adventure Mon ciel was left on (« Aventure actuelle »).
  let view = 'sky';
  let openChapter = null;
  let currentAdventure = null;
  let chaptersScroll = 0;
  let mapOpen = false;
  portrait.addEventListener('change', () => {
    if (!root.hidden) render();
  });
  // The list keeps its place through a ranking and back (the root is redrawn then).
  root.addEventListener(
    'scroll',
    () => {
      if (view === 'chapters' && !root.hidden) chaptersScroll = root.scrollTop;
    },
    { passive: true },
  );
  let incompleteOnly = false;
  // #1303 · #1319 « Maîtriser mon ciel »: the quest pointed at ({ questId, constellationId })
  // while the filter this path turned on is still on. Presentation only.
  let completion = null;
  // #1284: redraws the sheet when the soonest replay cooldown on it ends.
  let cooldownTimer = null;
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
  let revealed = null;
  // Keep the dialog origin connected through asynchronous rank refreshes.
  let badgeRulesButton = null;
  // Keep the click guard on the stable root, even when a swipe replaces its target.
  // A swipe on the constellation or its quests (padlocked in a locked adventure) steps
  // the constellation inside its adventure. Another adventure is chosen from
  // « Chapitres et aventures », which only scrolls.
  attachSwipe(root, (delta, target) => {
    if (view !== 'sky' || target.closest('.v2-constellation-map')) return false;
    step(delta);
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
        mastered: item.firstElementChild?.dataset.mark === 'mastered',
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
      // #1315: between two mastered quests the path is neutral, never a gold line.
      segment.setAttribute('class', b.future ? 'is-future' : a.mastered && b.mastered ? 'is-mastered' : 'is-lit');
      svg.append(segment);
    }
  }
  function fitQuestRows() {
    const panel = root.querySelector('.v2-compact-panel');
    if (!panel) return;
    const shapes = questJourneyShapes(panel.querySelectorAll('.v2-quest-rows > li').length, {
      single: panel.clientWidth >= 640,
    });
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
    delete root.dataset.badgeDetail;
    if (focus) button.focus({ preventScroll: true });
  }
  root.addEventListener('click', (event) => {
    if (!event.target.closest('.v2-progress-help')) closeExplanation();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (mapOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeMap();
      return;
    }
    if (!openExplanation) return;
    event.preventDefault();
    event.stopPropagation();
    closeExplanation({ focus: true });
  });

  // #1318: two separate counters, never one composite percentage. A mastered quest also
  // counts among the solved ones.
  const counters = (scope) =>
    t('v2.solvedCount', { count: scope.completed, total: scope.total }) +
    ' · ' +
    t('v2.masteredCount', { count: scope.mastered, total: scope.total });

  // #1315: a personal rank that opens its ranking. Without a rank, « Voir le classement »:
  // never an invented place. `load` resolves to a positive integer or to null.
  function rankingLink({ className, label, load, current, open }) {
    const link = el('button', className);
    link.type = 'button';
    link.setAttribute('aria-haspopup', 'dialog');
    const place = el('strong', 'v2-sky-rank');
    const text = el('span', 'v2-ranking-label', t('v2.viewAdventureRanking'));
    link.append(place, text);
    link.setAttribute('aria-label', label);
    link.addEventListener('click', () => open(link));
    if (!root.hidden && !host.closest('[hidden]')) {
      Promise.resolve(load()).then((rank) => {
        if (!link.isConnected || root.hidden || !current()) return;
        if (!Number.isSafeInteger(rank) || rank <= 0) return;
        place.textContent = t('v2.adventurePlace', { place: rank });
        text.textContent = t('v2.ranking');
        link.dataset.ranked = 'true';
        link.setAttribute('aria-label', label + ', ' + t('v2.questPlace', { place: rank }));
      });
    }
    return link;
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

  // #1315: each mastered quest colours the stars and lines its own step revealed, and
  // nothing else: the other revealed portions keep their colour, the hidden ones stay
  // hidden. Presentation only, from the progress as it is.
  function markMasteredPortions(svg, entry, scope) {
    const mastered = masteredRevealSteps(getProgress(), questsOf(entry));
    if (!mastered.size) return;
    const steps = astronomicalRevealSteps(entry, scope.completed, scope.total);
    if (!steps) return;
    for (const [selector, list] of [
      ['.sky-line', steps.lines],
      ['.sky-star', steps.stars],
      ['.quest-secondary-star', steps.secondary],
    ])
      svg.querySelectorAll(selector).forEach((node, index) => {
        if (mastered.has(list[index])) node.classList.add('is-mastered');
      });
  }

  function figure(entry, scope) {
    if (constellationTraceHidden(entry, scope.completed)) return veiledFigure();
    const projection = astronomicalIllumination(entry, scope.completed, scope.total);
    if (!projection) return el('span', 'v2-card-figure');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'v2-card-figure');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = astronomicalPrimarySvg(entry, scope.completed, scope.total);
    markMasteredPortions(svg, entry, scope);
    // #1266: a drawing revealed step by step keeps one frame, so that the first stars do
    // not move when the others arrive.
    if (projection.figure.frame) {
      svg.setAttribute('viewBox', projection.figure.frame.join(' '));
      return svg;
    }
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
    mapOpen = false;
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

  // One step of the carousel: the neighbouring visible constellation of the adventure
  // shown, never beyond its ends (#1315: another adventure is chosen from « Chapitres et
  // aventures »).
  function step(delta, origin) {
    const owner = packs().find((item) => item.id === packId);
    const target = owner && activeId ? neighbourConstellation([owner], activeId, delta, constellationVisible) : null;
    if (!target) return false;
    return goTo(target.entry, target.pack, {
      origin,
      focusSelector: origin ? `[data-v2-constellation-step="${delta}"]` : null,
    });
  }

  // The constellation an adventure opens on: the remembered one (the one in play), else
  // the next open one still to finish, else the first open visible one, else its first
  // visible one (the filter applies everywhere).
  function startOf(pack) {
    const list = (pack?.constellations ?? []).filter(constellationVisible);
    const remembered = [compactId, getSelectedConstellationId()];
    const open = (entry) => !!pack.accessible && unlocked(entry, pack);
    return (
      list.find((entry) => remembered.includes(entry.id)) ??
      list.find((entry) => open(entry) && !celestialScope(getProgress(), questsOf(entry)).complete) ??
      list.find(open) ??
      list[0] ??
      null
    );
  }

  // Shows Mon ciel on one adventure, on the constellation `startOf` picks.
  function jumpToPack(pack) {
    const from = ownerOf(activeId) ?? packs().find((item) => item.id === packId);
    noteCrossing(from, pack);
    packId = pack.id;
    compactId = null;
    revealed = null;
    mapOpen = false;
    render();
    root.scrollTop = 0;
  }

  // Every chapter in play order: the published ones (a closed one has no `item` and says
  // how it opens). A sky outside the known chapters (catalogue growth, fixtures) is
  // listed under its own label.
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
  const blockOf = (pack, blocks = chapterBlocks()) =>
    blocks.find(({ item }) => item?.packs.some((entry) => entry.id === pack?.id)) ?? null;
  // « Chapitre II · Le Ciel imaginaire » → its numeral and its name.
  const chapterName = (block) => block.label.split(' · ').slice(1).join(' · ') || block.label;
  const chapterNumeral = (block) => (block.chapter ? ROMAN[block.chapter.number] : '');

  // #1315: « Chapitres et aventures », reached from the back line of Mon ciel. It opens on
  // the chapter of the adventure that was on screen, whose card says « Aventure actuelle ».
  function showChapters({ focus = true } = {}) {
    const pack = packs().find((item) => item.id === packId) ?? null;
    const block = blockOf(pack);
    currentAdventure = pack?.id ?? null;
    if (block && openChapter !== block.id) {
      openChapter = block.id;
      chaptersScroll = 0;
    }
    view = 'chapters';
    mapOpen = false;
    completion = null;
    render();
    revealAdventure(currentAdventure, focus);
    return true;
  }

  // Scrolls just enough to show a card that is off screen; a visible one does not move.
  function revealAdventure(id, focus) {
    const card = id ? root.querySelector(`.v2-adventure-card[data-adventure="${id}"]`) : null;
    if (!card) return;
    card.scrollIntoView?.({ block: 'nearest' });
    if (focus) card.querySelector('.v2-adventure-open')?.focus({ preventScroll: true });
  }

  function toggleChapter(id) {
    openChapter = openChapter === id ? null : id;
    render();
    const line = root.querySelector(`.v2-chapter-row[data-chapter="${id}"] .v2-chapter-line`);
    line?.scrollIntoView?.({ block: 'nearest' });
    line?.focus({ preventScroll: true });
  }

  // An adventure card opens Mon ciel on that adventure, never a quest. A locked one keeps
  // its existing behaviour: shown in place under its Premium strip, or its notice.
  function openAdventure(pack, origin) {
    if (!pack.accessible && !inlineLocked(pack)) return onLocked(pack, origin);
    chaptersScroll = root.scrollTop;
    view = 'sky';
    // The adventure that was on screen comes back on the constellation it was left on;
    // another one opens on the constellation to resume, or the next one to play.
    if (pack.id === packId && compactId) {
      mapOpen = false;
      render();
      root.scrollTop = 0;
    } else jumpToPack(pack);
    root.querySelector('.v2-sky-back')?.focus({ preventScroll: true });
  }

  const ADVENTURE_LABELS = { ...LABELS, new: 'v2.adventureNew' };
  const CHAPTER_LABELS = {
    mastered: 'v2.chapterMastered',
    complete: 'v2.chapterDone',
    active: 'v2.chapterActive',
    new: 'v2.chapterNew',
    locked: 'v2.chapterLocked',
  };

  // #1329: « Terminé » and « Maîtrisé » of a chapter or an adventure, with their single
  // bar: champagne for the mastered quests, cyan for the other solved ones, grey for the
  // rest. Decorative: the button that holds it says both shares in its accessible name.
  function progressMeter(scope) {
    const shares = progressShares(scope);
    const meter = el('span', 'v2-progress-meter');
    meter.setAttribute('aria-hidden', 'true');
    meter.dataset.done = String(shares.done);
    meter.dataset.mastered = String(shares.mastered);
    const values = el('span', 'v2-progress-values');
    const done = el('span', 'v2-progress-done');
    done.append(
      el('span', 'v2-progress-full', t('v2.progressDoneValue', { percent: shares.done })),
      el('span', 'v2-progress-short', t('v2.progressDoneShort', { percent: shares.done })),
    );
    const mastered = el('span', 'v2-progress-mastered');
    mastered.append(
      el('span', 'v2-progress-full', t('v2.progressMasteredValue', { percent: shares.mastered })),
      el('span', 'v2-progress-short', t('v2.progressMasteredShort', { percent: shares.mastered })),
    );
    values.append(done, mastered);
    const bar = el('span', 'v2-progress-bar');
    for (const part of ['mastered', 'solved']) {
      const segment = el('i', 'v2-progress-part');
      segment.dataset.part = part;
      segment.style.width = shares.parts[part] * 100 + '%';
      bar.append(segment);
    }
    meter.append(values, bar);
    return { meter, label: t('v2.progressLabel', { done: shares.done, mastered: shares.mastered }) };
  }

  function adventureCard(pack, index, count, blockId) {
    const scope = celestialScope(getProgress(), packQuests(pack));
    const state = constellationState(scope, { accessible: !!pack.accessible });
    const name = adventureDisplayName(pack, t) || t('sky.adventure');
    const number = String(index + 1).padStart(2, '0');
    const place = adventureCardPlace(index, count);
    const current = pack.id === currentAdventure;
    const card = el('li', 'v2-adventure-card');
    card.dataset.adventure = pack.id;
    card.dataset.state = state;
    card.style.gridRow = String(place.row);
    card.style.gridColumn = String(place.column);
    card.style.setProperty('--v2-card-tint', String((index * 47) % 360));
    if (place.next) card.dataset.next = place.next;
    if (current) card.dataset.current = 'true';
    if (state === 'mastered') card.dataset.mastered = 'true';
    const open = el('button', 'v2-adventure-open');
    open.type = 'button';
    const stateLabel = t(ADVENTURE_LABELS[state]);
    const progress = progressMeter(scope);
    open.setAttribute(
      'aria-label',
      [
        t('v2.adventureCardLabel', { number: index + 1, name }),
        ...(current ? [t('v2.adventureCurrent')] : []),
        stateLabel,
        progress.label,
      ].join(', '),
    );
    if (current) open.setAttribute('aria-current', 'true');
    const art = el('span', 'v2-adventure-art');
    const first = pack.constellations?.[0];
    // No drawing ahead of its time: the first constellation as the player has revealed
    // it; a locked adventure keeps a few dim lights.
    art.append(
      first && pack.accessible ? figure(first, celestialScope(getProgress(), questsOf(first))) : veiledFigure(),
    );
    open.append(
      el('span', 'v2-adventure-number', number),
      art,
      el('strong', 'v2-adventure-name', name),
      el('small', 'v2-adventure-state', current ? t('v2.adventureCurrent') : stateLabel),
      progress.meter,
    );
    if (state === 'locked') {
      const lock = el('span', 'v2-adventure-lock');
      lock.setAttribute('aria-hidden', 'true');
      open.append(lock);
    }
    open.addEventListener('click', () => openAdventure(pack, open));
    card.append(open);
    // The rank of the adventure stays on its card and opens its ranking; never the
    // adventure itself. An adventure with no solved quest cannot hold a rank: no read.
    if (pack.accessible)
      card.append(
        rankingLink({
          className: 'v2-adventure-ranking',
          label: t('v2.adventureRankingOf', { name }),
          load: () => (scope.completed ? adventureRank(pack.id) : null),
          current: () => view === 'chapters' && openChapter === blockId,
          open: (origin) => {
            chaptersScroll = root.scrollTop;
            onRanking(pack, origin);
          },
        }),
      );
    return card;
  }

  function chapterRow(block, index, blocks, progress) {
    const { id, chapter, item } = block;
    const row = el('li', 'v2-chapter-row');
    row.dataset.chapter = id;
    // Its real quests, open or not: a closed chapter is counted on the catalogue.
    const quests = (item?.packs ?? CONTENT_PACKS.filter((pack) => chapter && pack.skyId === chapter.skyId)).flatMap(
      (pack) => packQuests(pack),
    );
    const scope = celestialScope(progress, quests);
    const state = constellationState(scope, { accessible: !!item });
    const shares = progressMeter(scope);
    const expanded = openChapter === id;
    row.dataset.state = state;
    if (expanded) row.dataset.open = 'true';
    if (state === 'mastered') row.dataset.mastered = 'true';
    const name = chapterName(block);
    const nextClosed = blocks.findIndex((other) => !other.item);
    // #1266: a closed chapter says what opens it; those after it, which comes first.
    const reason = item
      ? t(CHAPTER_LABELS[state])
      : !index || index === nextClosed || !chapter
        ? t('v2.chapterClosed')
        : t('chapter.opensAfter', { number: ROMAN[chapter.number - 1] });
    const line = el('button', 'v2-chapter-line');
    const numeral = el('span', 'v2-chapter-numeral', chapterNumeral(block));
    numeral.setAttribute('aria-hidden', 'true');
    const copy = el('span', 'v2-chapter-copy');
    copy.append(el('strong', 'v2-chapter-title', name), el('small', 'v2-chapter-state', item ? reason : t('v2.chapterLocked')));
    const mark = el('span', item ? 'v2-chapter-chevron' : 'v2-chapter-lock');
    mark.setAttribute('aria-hidden', 'true');
    line.append(numeral, copy, mark, shares.meter);
    const label = [block.label, item ? reason : t('v2.chapterLocked'), shares.label].join(', ');
    line.type = 'button';
    line.setAttribute('aria-label', label);
    line.setAttribute('aria-expanded', String(expanded));
    line.setAttribute('aria-controls', 'v2-chapter-' + id);
    line.addEventListener('click', () => toggleChapter(id));
    row.append(line);
    // #1417: the rank of a started chapter, beside its line and outside its toggle. A
    // closed or not started chapter has no rank: no link and no read.
    if (item && chapter && scope.completed)
      row.append(
        rankingLink({
          className: 'v2-chapter-ranking',
          label: t('v2.chapterRankingOf', { name }),
          load: () => chapterRank(chapter.id),
          current: () => view === 'chapters',
          open: (origin) => {
            chaptersScroll = root.scrollTop;
            onChapterRanking({ id: chapter.id, name }, origin);
          },
        }),
      );
    if (!expanded) return row;
    // A closed chapter keeps its padlock: its line only says what opens it.
    if (!item) {
      const why = el('p', 'v2-chapter-reason', reason);
      why.id = 'v2-chapter-' + id;
      row.append(why);
      return row;
    }
    const group = el('div', 'v2-chapter-adventures');
    group.id = 'v2-chapter-' + id;
    group.setAttribute('role', 'region');
    const heading = t('v2.chapterAdventures', { number: chapterNumeral(block) || name });
    group.setAttribute('aria-label', heading);
    const head = el('div', 'v2-chapter-adventures-head');
    head.append(el('h3', '', heading), el('span', 'v2-adventure-count', t('v2.adventureCards', { count: item.packs.length })));
    group.append(head);
    // #1228: the celebration of a finished chapter can be seen again from here.
    // #1265: the last chapter has its grand finale and no chapter after it.
    const followed =
      !!chapter && (!!chapter.finale || blocks.some((other) => other.item && other.chapter?.number === chapter.number + 1));
    if (scope.complete && followed && chapterComplete(chapter.id)) {
      const button = el('button', 'v2-chapter-replay', '✦ ' + t('chapter.replay'));
      button.type = 'button';
      button.setAttribute('aria-label', t('chapter.replay') + ' · ' + block.label);
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => onChapterReplay(button, chapter.id));
      group.append(button);
    }
    const grid = el('ol', 'v2-adventure-grid');
    item.packs.forEach((pack, position) => grid.append(adventureCard(pack, position, item.packs.length, id)));
    group.append(grid);
    row.append(group);
    return row;
  }

  function paintChapters(catalogue) {
    const keep = chaptersScroll;
    const progress = getProgress();
    const blocks = chapterBlocks(catalogue);
    if (openChapter && !blocks.some((block) => block.id === openChapter)) openChapter = null;
    const head = el('header', 'v2-chapters-head');
    // #1329: one legend for every line and card: what the two shares and colours mean.
    const legend = el('p', 'v2-chapters-sub v2-progress-legend');
    legend.append(el('span', 'v2-legend-lead', t('v2.progressLegend')));
    for (const [share, key] of [['done', 'v2.chapterDone'], ['mastered', 'v2.chapterMastered']]) {
      const entry = el('span', 'v2-legend-item', t(key));
      entry.dataset.share = share;
      legend.append(entry);
    }
    head.append(el('h2', 'v2-chapters-title', t('v2.chaptersTitle')), legend);
    const list = el('ol', 'v2-chapters');
    blocks.forEach((block, index) => list.append(chapterRow(block, index, blocks, progress)));
    // #1240: the chapters not yet published keep their mystery, one line each.
    for (let number = CHAPTERS.length + 1; number <= PLANNED_CHAPTERS; number++) {
      const row = el('li', 'v2-chapter-row');
      row.dataset.state = 'upcoming';
      const line = el('div', 'v2-chapter-line');
      const numeral = el('span', 'v2-chapter-numeral', ROMAN[number]);
      numeral.setAttribute('aria-hidden', 'true');
      const copy = el('span', 'v2-chapter-copy');
      copy.append(
        el('strong', 'v2-chapter-title', t('chapter.numbered', { number: ROMAN[number] })),
        el('small', 'v2-chapter-state', t('chapter.mystery')),
      );
      const lock = el('span', 'v2-chapter-lock');
      lock.setAttribute('aria-hidden', 'true');
      line.append(numeral, copy, lock);
      row.append(line);
      list.append(row);
    }
    root.append(head, list);
    if (!openChapter) root.append(el('p', 'v2-chapters-hint', t('v2.chaptersHint')));
    const label = premiumBanner();
    if (label) root.append(bannerButton(label, (origin) => onPremium(origin)));
    root.scrollTop = keep;
    chaptersScroll = keep;
  }

  // #1319: the one filter of Mon ciel, « À maîtriser »: the quests not played yet and the
  // solved ones still to master. It sits with the quests it filters.
  function filterToggle() {
    const toggle = el('button', 'v2-sky-filter', t('v2.filterMissing'));
    const icon = el('span', 'v2-filter-icon');
    icon.setAttribute('aria-hidden', 'true');
    toggle.prepend(icon);
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', String(incompleteOnly));
    toggle.title = t('v2.filterMissingHelp');
    toggle.addEventListener('click', () => {
      incompleteOnly = !incompleteOnly;
      // #1303: the help said how to leave the filter; touching it ends that guidance.
      completion = null;
      const scrollTop = root.scrollTop;
      render();
      root.scrollTop = scrollTop;
      root.querySelector('.v2-sky-filter')?.focus({ preventScroll: true });
    });
    if (completion && incompleteOnly) toggle.setAttribute('aria-describedby', 'v2FilterHelp');
    return toggle;
  }

  function constellationHeading(label, { filter = false } = {}) {
    const heading = el('div', 'v2-sky-constellation-heading');
    heading.append(el('h3', '', label));
    if (filter) heading.append(filterToggle());
    return heading;
  }

  // #1303: one short line under the filter this path turned on: it is on, and how to
  // see every quest again. No other help is drawn with it.
  function filterHelp() {
    if (!completion || !incompleteOnly) return null;
    const help = el('p', 'v2-filter-help', t('v2.filterCompleteHelp'));
    help.id = 'v2FilterHelp';
    return help;
  }

  // #1315 (navigation, 12/12): the one landmark at the top of Mon ciel, « ‹ Chapitre II ·
  // Les Abysses »: the chapter's number and the adventure's name. It opens « Chapitres et
  // aventures » on that chapter. The adventure's name alone turns champagne once every
  // quest of it is mastered, and says so to assistive technologies.
  function backLine(catalogue, pack, model) {
    const block = blockOf(pack, chapterBlocks(catalogue));
    const name = adventureDisplayName(pack, t) || t('sky.adventure');
    const chapter = block?.chapter ? t('chapter.numbered', { number: ROMAN[block.chapter.number] }) : '';
    const mastered = celestialMastered(model.scope);
    const back = el('button', 'v2-sky-back');
    back.type = 'button';
    back.dataset.adventure = pack.id;
    const arrow = el('span', 'v2-sky-back-arrow', '‹');
    arrow.setAttribute('aria-hidden', 'true');
    back.append(arrow);
    if (chapter) back.append(el('span', 'v2-sky-back-chapter', chapter), el('span', 'v2-sky-back-dot', '·'));
    const adventure = el('span', 'v2-sky-back-adventure', name);
    if (mastered) adventure.dataset.mastered = 'true';
    back.append(adventure);
    if (!pack.accessible) {
      const lock = el('span', 'v2-sky-lock');
      lock.setAttribute('aria-hidden', 'true');
      back.append(lock);
    }
    back.setAttribute(
      'aria-label',
      t('v2.backToChapters', { label: (chapter ? chapter + ' · ' : '') + name }) +
        (pack.accessible ? '' : ', ' + t(LABELS.locked)) +
        (mastered ? ', ' + t('v2.stateMastered') : '') +
        ', ' +
        counters(model.scope),
    );
    back.addEventListener('click', () => showChapters());
    // A polite announcement when Mon ciel opens on another adventure or chapter.
    if (crossing) live.textContent = (chapter ? chapter + ' · ' : '') + name;
    return back;
  }

  // #1303: the quest pointed at by « Maîtriser mon ciel » keeps the keyboard focus
  // through a redraw (a place loaded late, a drawing that lands).
  function render() {
    const held = !!completion && document.activeElement?.dataset?.guided === 'complete';
    paint();
    if (held) guidedRow()?.focus({ preventScroll: true });
  }
  const guidedRow = () => root.querySelector('.v2-quest-row[data-guided="complete"]');

  function paint() {
    closeExplanation();
    rowObserver.disconnect();
    const catalogue = getModel();
    activeId = null;
    root.dataset.mode = 'compact';
    root.dataset.band = portrait.matches ? 'compact' : 'wide';
    root.dataset.view = view;
    const all = packs(catalogue);
    // The remembered constellation decides the adventure shown.
    if (compactId) {
      const owner = ownerOf(compactId, all);
      if (owner) packId = owner.id;
      else compactId = null;
    }
    if (!packId || !all.some((pack) => pack.id === packId)) packId = getSelectedPackId();
    const pack = all.find((item) => item.id === packId) ?? all[0];
    if (pack) packId = pack.id;
    root.replaceChildren();
    if (view === 'chapters') {
      delete root.dataset.locked;
      paintChapters(catalogue);
      onRender();
      return;
    }
    const daily = dailyBanner();
    if (daily) {
      const banner = el('button', 'v2-sky-daily');
      banner.type = 'button';
      banner.dataset.state = daily.state;
      const star = el('span', 'v2-sky-daily-star', daily.state === 'done' ? '✓' : '✦');
      star.setAttribute('aria-hidden', 'true');
      const copy = el('span', 'v2-sky-daily-copy');
      copy.append(el('strong', '', daily.title), el('small', '', daily.copy));
      banner.append(star, copy, el('span', 'v2-sky-daily-action', daily.action + ' ›'));
      banner.addEventListener('click', () => daily.open());
      root.append(banner);
    }
    const notice = lookNotice();
    if (notice) {
      const line = el('div', 'v2-sky-look');
      const change = el('button', 'v2-sky-look-open');
      change.type = 'button';
      const copy = el('span', 'v2-sky-daily-copy');
      copy.append(el('strong', '', notice.title), el('small', '', notice.copy));
      change.append(copy, el('span', 'v2-sky-look-action', notice.action + ' ›'));
      change.addEventListener('click', () => notice.open(change));
      const close = el('button', 'v2-sky-look-close', '✕');
      close.type = 'button';
      close.setAttribute('aria-label', t('app.close'));
      close.addEventListener('click', () => notice.dismiss());
      line.append(change, close);
      root.append(line);
    }
    const model = skyOverviewModel({
      pack,
      progress: getProgress(),
      questsOf,
      packQuests,
      unlocked,
    });
    if (!model) return;
    // #1240: a locked adventure carries the « Découvrir Premium » strip under its name.
    const offer = lockedOffer(pack);
    root.dataset.locked = String(!!offer);
    const back = backLine(catalogue, pack, model);
    crossing = null;
    renderCompact(model, back, offer);
    const banner = accountBanner();
    if (banner) root.append(banner);
    onRender();
  }

  function slideModel(entry, pack) {
    const scope = celestialScope(getProgress(), questsOf(entry));
    return { entry, pack, scope, state: constellationState(scope, { accessible: !!pack.accessible }) };
  }

  // #1318: the two counters of the constellation. One gesture opens what stays available
  // without leading: the adventure's counters, the four badge counters and, on the quest
  // circles, the badge dots, places and best times.
  function countersButton(entry, scope, adventureScope) {
    const wrapper = el('div', 'v2-progress-help v2-detail-meta');
    const total = el('button', 'v2-detail-total');
    total.type = 'button';
    total.append(
      el('span', 'v2-count-solved', t('v2.solvedCount', { count: scope.completed, total: scope.total })),
      el('span', 'v2-count-mastered', t('v2.masteredCount', { count: scope.mastered, total: scope.total })),
    );
    const countsLabel = t('v2.badgeCounts', {
      speed: scope.badges?.speed ?? 0,
      autonomy: scope.badges?.autonomy ?? 0,
      noError: scope.badges?.noError ?? 0,
      mastery: scope.badges?.mastery ?? 0,
    });
    total.setAttribute('aria-label', counters(scope) + '. ' + t('v2.badgeDetailOpen') + '. ' + countsLabel);
    const breakdown = el('div', 'v2-progress-explanation v2-badge-breakdown');
    breakdown.id = 'v2-badges-' + entry.id;
    breakdown.hidden = true;
    breakdown.append(
      el('p', 'v2-count-adventure', t('v2.adventureCounts', { counts: counters(adventureScope) })),
      el('p', 'v2-badge-title', t('v2.badgeDetailTitle', scope)),
    );
    const countList = el('ul', 'v2-detail-count-list');
    for (const key of BADGE_ORDER) {
      const count = el('li', 'v2-detail-count');
      count.dataset.badge = key;
      count.append(t('badges.' + key) + ' ' + (scope.badges?.[key] ?? 0) + '/' + scope.total);
      countList.append(count);
    }
    breakdown.append(countList, el('p', 'v2-badge-order', t('v2.badgeDotsOrder')));
    // The legend of the dots shown on the quest circles while this detail is open.
    const legend = el('p', 'v2-quest-legend');
    for (const [className, key] of [['is-earned', 'v2.badgeDotEarned'], ['', 'v2.badgeDotMissing']]) {
      const item = el('span', 'v2-quest-legend-item');
      const dot = el('span', 'v2-quest-legend-dot' + (className ? ' ' + className : ''));
      dot.setAttribute('aria-hidden', 'true');
      item.append(dot, t(key));
      legend.append(item);
    }
    breakdown.append(legend);
    total.setAttribute('aria-controls', breakdown.id);
    total.setAttribute('aria-expanded', 'false');
    total.addEventListener('click', () => {
      const wasOpen = openExplanation?.button === total;
      closeExplanation();
      if (!wasOpen) {
        openExplanation = { button: total, copy: breakdown };
        breakdown.hidden = false;
        total.setAttribute('aria-expanded', 'true');
        root.dataset.badgeDetail = '';
      }
      fitQuestRows();
    });
    wrapper.append(total, breakdown);
    return wrapper;
  }

  // #1315: « Carte » lists the constellations of the adventure shown, to go straight to
  // one of them. It never opens a quest. A constellation the filter hides is not offered.
  function closeMap({ focus = true } = {}) {
    if (!mapOpen) return;
    mapOpen = false;
    root.querySelector('.v2-constellation-map')?.remove();
    const button = root.querySelector('.v2-map-button');
    button?.setAttribute('aria-expanded', 'false');
    if (focus) button?.focus({ preventScroll: true });
  }

  function constellationMap(pack, current) {
    const name = adventureDisplayName(pack, t) || t('sky.adventure');
    const sheet = el('div', 'v2-constellation-map');
    sheet.id = 'v2ConstellationMap';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', t('v2.mapTitle', { name }));
    const head = el('div', 'v2-map-head');
    const close = el('button', 'v2-map-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', t('v2.mapClose'));
    close.addEventListener('click', () => closeMap());
    head.append(el('h3', '', t('v2.mapTitle', { name })), close);
    const list = el('ol', 'v2-map-list');
    (pack.constellations ?? []).forEach((entry, index) => {
      const scope = celestialScope(getProgress(), questsOf(entry));
      const state = constellationState(scope, { accessible: !!pack.accessible });
      const item = el('li', 'v2-map-item');
      const go = el('button', 'v2-map-go');
      go.type = 'button';
      go.dataset.constellationId = entry.id;
      go.dataset.state = state;
      if (entry.id === current?.id) go.setAttribute('aria-current', 'true');
      const title = el('strong', 'v2-map-name', displayName(entry));
      if (state === 'mastered') title.dataset.mastered = 'true';
      const drawing = el('span', 'v2-map-art');
      drawing.append(figure(entry, scope));
      go.append(el('span', 'v2-map-number', String(index + 1)), drawing, title, el('small', 'v2-map-counts', counters(scope)));
      go.setAttribute(
        'aria-label',
        t('v2.constellationPage', { position: index + 1, total: pack.constellations.length }) +
          ', ' +
          t('v2.cardLabel', { name: displayName(entry), state: t(LABELS[state]), ...scope }) +
          ', ' +
          t('v2.masteredCount', { count: scope.mastered, total: scope.total }),
      );
      if (!constellationVisible(entry)) {
        go.disabled = true;
        go.title = t('v2.mapFiltered');
      }
      go.addEventListener('click', () => {
        mapOpen = false;
        goTo(entry, pack, { focusSelector: '.v2-map-button' });
      });
      item.append(go);
      list.append(item);
    });
    sheet.append(head, list);
    return sheet;
  }

  function mapButton(pack, current) {
    const button = el('button', 'v2-map-button', t('v2.map'));
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', String(mapOpen));
    button.setAttribute('aria-controls', 'v2ConstellationMap');
    button.setAttribute('aria-label', t('v2.mapTitle', { name: adventureDisplayName(pack, t) || t('sky.adventure') }));
    button.addEventListener('click', () => {
      if (mapOpen) return closeMap();
      mapOpen = true;
      button.setAttribute('aria-expanded', 'true');
      const sheet = constellationMap(pack, current);
      root.append(sheet);
      (sheet.querySelector('.v2-map-go[aria-current="true"]') ?? sheet.querySelector('.v2-map-go:not(:disabled)'))?.focus({
        preventScroll: true,
      });
    });
    return button;
  }

  function renderCompact(model, back, offer) {
    const { pack, cards } = model;
    root.append(back);
    if (offer) root.append(offer);
    // The steps stay inside the adventure shown.
    const all = [pack];
    const current =
      cards.find(({ entry }) => entry.id === compactId && constellationVisible(entry))?.entry ??
      startOf(pack);
    const owner = pack;
    const carousel = el('section', 'v2-compact-carousel');
    const position = current ? (owner.constellations ?? []).indexOf(current) : -1;
    root.append(carousel);
    const arrow = (delta, target) => {
      const button = el('button', 'v2-sky-step', delta < 0 ? '‹' : '›');
      button.type = 'button';
      button.dataset.v2ConstellationStep = String(delta);
      button.setAttribute('aria-label', t(delta < 0 ? 'v2.previousConstellation' : 'v2.nextConstellation'));
      button.disabled = !target;
      button.addEventListener('click', () => step(delta, button));
      return button;
    };
    if (!current) {
      // Nothing to master here: the filter stays in reach, with how to leave it.
      carousel.append(constellationHeading(t('v2.constellations'), { filter: true }));
      const filterNote = filterHelp();
      if (filterNote) carousel.append(filterNote);
      const rail = el('div', 'v2-compact-rail');
      rail.append(arrow(-1, null), el('p', 'v2-sky-empty', t('v2.skyFilterEmpty')), arrow(1, null));
      carousel.append(rail);
      return;
    }
    activeId = current.id;
    compactId = current.id;
    const previous = neighbourConstellation(all, current.id, -1, constellationVisible);
    const next = neighbourConstellation(all, current.id, 1, constellationVisible);
    const slide = slideModel(current, owner);
    const name = displayName(current);
    // #1315: one constellation, named once: its place, its name with its own ranking, its
    // drawing between the two arrows, then its sheet and its two counters.
    const heading = constellationHeading(
      t('v2.constellationPage', { position: position + 1, total: owner.constellations.length }),
    );
    // #1240: no fact sheet or legend before the adventure is unlocked (no spoiler).
    const fact = owner.accessible === false ? null : factButton(current);
    if (fact) {
      fact.classList.add('v2-detail-fact');
      const book = svgIcon('book');
      book.innerHTML = '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>';
      // #1266: an invented constellation has a card and a legend, not an astronomy sheet.
      const sheet = t(fact.dataset.sheet === 'story' ? 'v2.storySheet' : 'v2.factSheet');
      // The button keeps the accessible name its own component gave it (it names the
      // constellation); the label, in words, says which kind of sheet it is: an icon
      // alone was not found.
      fact.replaceChildren(book, el('span', 'v2-detail-fact-label', sheet));
    }
    const tools = el('div', 'v2-constellation-tools');
    if ((owner.constellations?.length ?? 0) > 1) tools.append(mapButton(owner, current));
    if (tools.childElementCount) heading.append(tools);
    const hero = el('div', 'v2-detail-hero');
    hero.dataset.state = slide.state;
    const titleLine = el('div', 'v2-constellation-title');
    const title = el('h3', 'v2-detail-name', name);
    // A long name stays on one line at a slightly smaller size.
    title.classList.toggle('is-long', name.length > 16);
    // The name alone turns champagne once the whole constellation is mastered; the
    // counters beside the drawing say so in words.
    if (slide.state === 'mastered') title.dataset.mastered = 'true';
    titleLine.append(title);
    if (owner.accessible)
      titleLine.append(
        rankingLink({
          className: 'v2-constellation-ranking',
          label: t('v2.constellationRankingOf', { name }),
          load: () => constellationRank(current.id),
          current: () => activeId === current.id,
          open: (origin) => onConstellationRanking(current, origin),
        }),
      );
    const rail = el('div', 'v2-compact-rail');
    const slides = el('div', 'v2-compact-slides');
    slides.dataset.slides = '1';
    const button = el('button', 'v2-compact-slide');
    button.type = 'button';
    button.dataset.constellationId = current.id;
    button.dataset.state = slide.state;
    button.setAttribute('aria-current', 'true');
    button.setAttribute(
      'aria-label',
      t('v2.cardLabel', { name, state: t(LABELS[slide.state]), ...slide.scope }) +
        ', ' +
        t('v2.masteredCount', { count: slide.scope.mastered, total: slide.scope.total }),
    );
    const drawing = figure(current, slide.scope);
    drawing.classList.add('v2-detail-figure');
    button.append(drawing);
    button.addEventListener('click', () => {
      if (!owner.accessible) revealOffer(owner, button);
    });
    slides.append(button);
    rail.append(arrow(-1, previous), slides, arrow(1, next));
    // The sheet sits under the drawing, before the counters, as on the validated mockup.
    const meta = countersButton(current, slide.scope, model.scope);
    if (fact) meta.prepend(fact);
    hero.append(titleLine, rail, meta);
    carousel.append(heading, hero);
    // #1240: a locked adventure keeps the same constellation and quests as an open one;
    // its quests are padlocked and the Premium banner above stays the only way in.
    const panel = el('section', 'v2-compact-panel');
    panel.dataset.constellationId = current.id;
    if (offer) panel.dataset.locked = '';
    renderDetail(current, owner, panel, slide);
    root.append(panel);
    if (mapOpen) root.append(constellationMap(owner, current));
    fitQuestRows();
    rowObserver.observe(panel);
    rowObserver.observe(root);
  }

  // Shows one constellation: its adventure, the carousel on it, its quests below.
  function openDetail(entry, { focus = true } = {}) {
    const pack = ownerOf(entry.id);
    if (pack) packId = pack.id;
    compactId = entry.id;
    revealed = null;
    view = 'sky';
    render();
    if (focus) root.querySelector('.v2-compact-slide[aria-current="true"]')?.focus({ preventScroll: true });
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

  // The quests of the selected constellation: the filter, the way to the mastery rules
  // and the quest path. Each quest shows one state: mastered, solved, to play or locked.
  function renderDetail(entry, pack, panel, { scope, state }) {
    const quests = questsOf(entry);
    const help = !completion && pack.accessible !== false ? guide() : null;
    const guided = help && help.constellationId === entry.id && renderGuide ? help : null;

    const tools = el('div', 'v2-detail-tools');
    tools.append(el('h3', 'v2-detail-list-title', t('v2.detailQuestsTitle')), filterToggle());
    // What playing here does next, in a few words, and the mastery rules one tap away
    // (#1318): before playing or replaying, never behind a long press.
    const subline = el('div', 'v2-detail-subline');
    const note = el(
      'span',
      'v2-detail-hint',
      state === 'locked'
        ? t('v2.stateLocked')
        : state === 'mastered'
          ? t('v2.constellationMastered')
          : state === 'complete'
            ? t('v2.constellationDone', { count: scope.total - scope.mastered })
            : t('v2.revealTrace'),
    );
    note.dataset.state = state;
    const rules = badgeRulesButton ?? el('button', 'v2-detail-badges');
    rules.replaceChildren(t('v2.constellationMastery'));
    rules.type = 'button';
    rules.setAttribute('aria-haspopup', 'dialog');
    rules.setAttribute('aria-controls', 'badgeRulesModal');
    rules.setAttribute('aria-label', t('v2.badgeRulesOpen'));
    rules.append(svgIcon('info'));
    if (!badgeRulesButton) {
      rules.addEventListener('click', () => onBadgeRules(rules));
      badgeRulesButton = rules;
    }
    subline.append(note, rules);

    const list = el('ol', 'v2-quest-rows');
    let shown = 0;
    // #1284: the soonest end of a replay cooldown on this sheet; its hourglass leaves then.
    let cooldownEnds = Infinity;
    clearTimeout(cooldownTimer);
    cooldownTimer = null;
    const infos = quests.map((quest) => questInfo(quest));
    // #1315: « Reprendre » or « Jouer » is attached to the quest it starts: the attempt
    // in progress first, else the first quest open to play. Never a second, larger button.
    const resumeAt = infos.findIndex((info) => info.resume);
    const playAt =
      pack.accessible === false ? -1 : resumeAt >= 0 ? resumeAt : infos.findIndex((info) => info.state === 'ready');
    for (const [index, quest] of quests.entries()) {
      const mastered = !questNeedsCompletion(getProgress(), quest);
      if (incompleteOnly && mastered) continue;
      const info = infos[index];
      const held = celestialScope(getProgress(), [quest]).badges;
      shown++;
      // #1101: 1 to 10 within the constellation; ids and other screens keep their ordinals.
      const number = index + 1;
      const rank = info.state === 'solved' && !root.hidden && !host.closest('[hidden]') ? questRank(quest) : null;
      const place = Number.isInteger(rank) && rank > 0 ? rank : null;
      const time = info.state === 'solved' && info.time ? info.time : null;
      const item = el('li');
      item.value = number;
      item.dataset.state = info.state;
      const row = el('button', 'v2-quest-row');
      row.type = 'button';
      row.dataset.questId = quest.id;
      row.dataset.state = info.state;
      // #1318: champagne outline and sign for a mastered quest, a tick for a solved one;
      // to play and locked keep their own look.
      const dots = questDots(held, info.state === 'solved');
      const mark = questMark(info.state, mastered && dots.tone === 'gold');
      row.classList.toggle('is-mastered', mark === 'mastered');
      row.dataset.tone = dots.tone;
      row.dataset.mark = mark;
      if (guided && guided.questId === quest.id) {
        row.classList.add('is-guided');
        row.setAttribute('aria-describedby', 'v2SkyGuideAction');
      }
      // #1303: the solved quest to master first, on its real button.
      if (completion && incompleteOnly && completion.questId === quest.id) {
        row.classList.add('is-guided');
        row.dataset.guided = 'complete';
        row.setAttribute('aria-describedby', 'v2FilterHelp');
      }
      // The four badge dots stay on the circle, in their fixed order; they are shown with
      // the badge detail (the constellation's counters open it).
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
      // #1122: a small hourglass while a replay cannot qualify. #1284: anchored on the
      // upper edge of this quest's circle, never on the path between two circles.
      // #1337: also on a quest abandoned before its first victory.
      const cooldown = info.state !== 'locked' && info.cooldownMinutes > 0;
      if (cooldown) {
        const glass = el('span', 'v2-quest-cooldown');
        glass.setAttribute('aria-hidden', 'true');
        glass.title = t('v2.questCooldown', { minutes: info.cooldownMinutes });
        glass.append(svgIcon('hourglass'));
        circle.append(glass);
        cooldownEnds = Math.min(cooldownEnds, info.cooldownMs ?? info.cooldownMinutes * 60000);
      }
      // #537: a completed quest held while the account synchronises says so.
      // Discreet: a small mark on the circle's other upper edge; the reason is in the
      // label and on touch.
      if (info.state === 'solved' && info.held) {
        // The glyph is drawn by CSS: the circle's text stays its quest number.
        const syncing = el('span', 'v2-quest-held');
        syncing.title = t('v2.questSyncing');
        syncing.setAttribute('aria-hidden', 'true');
        circle.append(syncing);
      }
      const action = index === playAt ? (info.resume ? 'resume' : 'play') : null;
      const status = el('span', 'v2-quest-status');
      if (action) {
        row.dataset.action = action;
        status.classList.add('v2-quest-play');
        status.textContent = t(action === 'resume' ? 'v2.questResume' : 'v2.playQuest');
      } else status.textContent = QUEST_GLYPHS[mark];
      row.append(status);
      if (info.state === 'solved') {
        // Official personal records only, never metadata for locked or unplayed quests.
        // Shown with the badge detail, and always in the accessible name.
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
            status: t(action === 'resume' ? 'v2.questToResume' : QUEST_LABELS[mark]),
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
        if (!pack.accessible) revealOffer(pack, row);
        else {
          // #1303: the quest is opened by the player: the guidance has done its work.
          completion = null;
          onQuest(quest, entry);
        }
      });
      list.append(item);
    }
    if (Number.isFinite(cooldownEnds))
      cooldownTimer = setTimeout(() => {
        cooldownTimer = null;
        if (root.hidden || host.closest('[hidden]')) return;
        const scrollTop = root.scrollTop;
        const focused = root.contains(document.activeElement) ? document.activeElement.dataset?.questId : null;
        render();
        root.scrollTop = scrollTop;
        if (focused) root.querySelector(`[data-quest-id="${focused}"]`)?.focus({ preventScroll: true });
      }, Math.max(1000, cooldownEnds + 250));
    const journey = el('div', 'v2-quest-journey');
    if (!shown) {
      // #1319: the filter hides every quest of a mastered constellation.
      const empty = el('div', 'v2-quest-empty');
      empty.append(el('span', 'v2-empty-check', '✦'), el('strong', '', t('v2.filterAllDone')));
      journey.append(empty);
    }
    if (shown) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      path.setAttribute('class', 'v2-quest-path');
      path.setAttribute('aria-hidden', 'true');
      journey.append(path);
    }
    journey.append(list);
    panel.append(tools, subline);
    const filterNote = filterHelp();
    if (filterNote) panel.append(filterNote);
    if (guided) panel.append(renderGuide(guided));
    panel.append(journey);
  }

  const openPackOf = (constellationId) =>
    packs().find((item) => item.accessible && item.constellations?.some((c) => c.id === constellationId)) ?? null;
  function showConstellation(constellationId) {
    const pack = openPackOf(constellationId);
    if (!pack) return false;
    packId = pack.id;
    compactId = constellationId;
    revealed = null;
    view = 'sky';
    mapOpen = false;
    if (!root.hidden) {
      render();
      root.scrollTop = 0;
    }
    return true;
  }

  return {
    render,
    openDetail,
    activeConstellation: () => activeId,
    enter(constellationId, { explicit = false } = {}) {
      const changed = entryContext !== null && entryContext !== constellationId;
      entryContext = constellationId;
      if (!explicit && !changed) return;
      const pack = packs().find((item) =>
        item.accessible && item.constellations?.some((entry) => entry.id === constellationId),
      );
      packId = pack?.id ?? null;
      compactId = pack ? constellationId : null;
      revealed = null;
      view = 'sky';
      mapOpen = false;
    },
    missingOnly: () => incompleteOnly,
    // #1241: positions Mon ciel on one constellation of an open adventure, wherever the
    // player was looking: its chapter (derived from the adventure), its adventure and its
    // sheet. Navigation only: the filter is left as it is and no quest is opened.
    showConstellation,
    // #1241: show the inline help's constellation (voluntary replay from Aide et support),
    // with every quest listed.
    focusGuide(constellationId) {
      if (!openPackOf(constellationId)) return false;
      incompleteOnly = false;
      completion = null;
      return showConstellation(constellationId);
    },
    // #1303 · #1319 « Maîtriser mon ciel »: turns the « À maîtriser » filter on, says so
    // beside it, and goes to the quest the caller chose, highlighted on its real button.
    // The quest is not opened. Any touch of the filter, or leaving Mon ciel, ends it.
    completeFrom({ questId, constellationId }) {
      if (!openPackOf(constellationId)) return false;
      incompleteOnly = true;
      completion = { questId, constellationId };
      if (!showConstellation(constellationId)) return false;
      guidedRow()?.focus({ preventScroll: true });
      return true;
    },
    completing: () => !!completion && incompleteOnly,
    endCompletion() {
      if (!completion) return;
      completion = null;
      if (!root.hidden) render();
    },
    show(on) {
      root.hidden = !on;
      // #1303: leaving Mon ciel ends the guidance; the filter stays as the player left it.
      if (!on) completion = null;
      if (on) render();
    },
    reset() {
      packId = null;
      compactId = null;
      activeId = null;
      crossing = null;
      view = 'sky';
      openChapter = null;
      currentAdventure = null;
      chaptersScroll = 0;
      mapOpen = false;
      live.textContent = '';
      revealed = null;
    },
    // #1175: open the overview on one adventure (« Explorer les Abysses »).
    showAdventure(id) {
      if (!packs().some((pack) => pack.id === id)) return false;
      packId = id;
      compactId = null;
      view = 'sky';
      mapOpen = false;
      if (!root.hidden) render();
      return true;
    },
    // #1315: « Chapitres et aventures », and which of the two screens is shown.
    showChapters,
    view: () => view,
    root,
  };
}
