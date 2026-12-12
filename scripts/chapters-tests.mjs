// #1175 · Jalon 1: chapters, the staged Chapter II and the chapter transition view.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHAPTERS,
  IMAGINARY_SKY_ID,
  chapterBoundary,
  chapterHeading,
  chapterOfSky,
  chapterScope,
  chapterSeenKey,
  chapterTransitionDue,
  earnedChaptersMap,
  constellationTraceHidden,
  modelChapters,
} from '../src/campaign/chapters.js';
import {
  CHAPTER_II_STAGING_CONSTELLATIONS,
  CHAPTER_II_STAGING_PACKS,
  chapterIIPreviewMap,
} from '../src/campaign/chapter-ii-staging.js';
import {
  BASE_SKY_ID,
  CONTENT_CONSTELLATIONS,
  CONTENT_PACKS,
  CONTENT_SKIES,
  PREMIUM_PACK_IDS,
  contentMapModel,
  hasPackAccess,
  withPremiumPacks,
} from '../src/campaign/content.js';
import { canonicalQuestList, realSkyQuestList } from '../src/campaign/canonical-quests.js';
import { skyOverviewModel } from '../src/ui/v2-sky.js';
import {
  CHAPTER_SEQUENCE,
  chapterSkyLayout,
  chapterSkyScene,
  chapterSkySvg,
  createChapterCelebration,
} from '../src/ui/chapter-celebration.js';
import { verifiedAstronomicalFigure } from '../src/ui/astronomical-catalogue.js';
import { locales } from '../src/ui/i18n.js';

// Chapter I is the Real Sky: its end is what opens Chapter II.
const quests = realSkyQuestList();
const everyQuest = canonicalQuestList();
const solvedAll = (list) => ({
  solved: Object.fromEntries(
    list.filter((q) => q.legacyIndex !== null).map((q) => [q.legacyIndex, true]),
  ),
  performances: {},
  canonicalQuestState: Object.fromEntries(
    list.filter((q) => q.legacyIndex === null).map((q) => [q.id, { solved: true }]),
  ),
});
const published = () => contentMapModel([]);
// What a player who has not finished Chapter I sees: the Real Sky alone.
const realOnly = () => earnedChaptersMap(published(), {}, everyQuest);
const preview = () => chapterIIPreviewMap(realOnly());
// Chapters III to X once the grouped opening has published them (#1266): they follow
// Chapter II and change nothing of chapters I and II.
const EXPANSION_PACKS = CONTENT_PACKS.filter((pack) => String(pack.id).startsWith('expansion-'));
const EXPANSION_NUMBERS = EXPANSION_PACKS.length ? [3, 4, 5, 6, 7, 8, 9, 10] : [];
const two = (number) => String(number).padStart(2, '0');

test('chapters are the skies of the content model, with stable ids', () => {
  assert.deepEqual(
    CHAPTERS.map((c) => [c.id, c.number, c.skyId]),
    [
      ['chapter-01', 1, BASE_SKY_ID],
      ['chapter-02', 2, IMAGINARY_SKY_ID],
      ...EXPANSION_NUMBERS.map((n) => ['chapter-' + two(n), n, 'expansion-sky-' + two(n)]),
    ],
  );
  assert.equal(chapterOfSky('real-sky').id, 'chapter-01');
  assert.equal(chapterOfSky('unknown'), null);
  for (const locale of Object.values(locales))
    for (const chapter of CHAPTERS)
      for (const key of [chapter.titleKey, chapter.shortKey]) assert.ok(locale.messages[key], key);
});

test('#1228: the chapter boundary exists without adding an adventure to an incomplete map', () => {
  const full = chapterBoundary(published());
  const locked = chapterBoundary(realOnly());
  assert.equal(full.before.id, locked.before.id);
  assert.equal(full.after.id, CHAPTER_II_STAGING_PACKS[0].id);
  assert.equal(locked.after, undefined);
  assert.equal(chapterBoundary({ skies: [] }), null);
});

test('the published catalogue holds both chapters, and Chapter II belongs to Premium', () => {
  assert.ok(CONTENT_SKIES.some((sky) => sky.id === IMAGINARY_SKY_ID));
  const packs = CONTENT_PACKS.filter((pack) => pack.skyId === IMAGINARY_SKY_ID);
  assert.equal(packs.length, 10);
  assert.ok(packs.every((pack) => pack.access === 'premium'));
  // Premium is Chapter II, then chapters III to X once they are published.
  assert.deepEqual(
    PREMIUM_PACK_IDS,
    [...packs, ...EXPANSION_PACKS].map((pack) => pack.id),
  );
  assert.equal(EXPANSION_PACKS.length, EXPANSION_NUMBERS.length * 10);
  assert.equal(CONTENT_CONSTELLATIONS.filter((c) => c.skyId === IMAGINARY_SKY_ID).length, 100);
  assert.equal(everyQuest.length - quests.length, 1000 + 1000 * EXPANSION_NUMBERS.length);
  assert.ok(
    everyQuest
      .slice(quests.length, quests.length + 1000)
      .every((q) => q.packId.startsWith('imaginary-adventure-')),
  );
  assert.ok(
    everyQuest.slice(quests.length + 1000).every((q) => q.packId.startsWith('expansion-c')),
  );
  const model = published();
  assert.deepEqual(
    modelChapters(model).map((item) => item.chapter.id),
    ['chapter-01', 'chapter-02', ...EXPANSION_NUMBERS.map((n) => 'chapter-' + two(n))],
  );
  // Without Premium the chapter is closed; Premium opens its ten adventures and nothing
  // else; an adventure already started stays open if Premium is lost.
  const first = packs[0];
  assert.equal(hasPackAccess(first, []), false);
  assert.equal(hasPackAccess(first, withPremiumPacks([], false)), false);
  assert.ok(packs.every((pack) => hasPackAccess(pack, withPremiumPacks([], true))));
  const owned = [{ entitlement: 'real-adventure-02', source: 'purchase' }];
  assert.equal(withPremiumPacks(owned, false), owned);
  assert.equal(withPremiumPacks(owned, true).length, 11 + EXPANSION_PACKS.length);
  const started = { canonicalQuestState: { [everyQuest[quests.length].id]: { solved: true } } };
  assert.equal(hasPackAccess(first, [], started), true);
  assert.equal(hasPackAccess(packs[1], [], started), false);
  const closed = model.skies[1].packs;
  assert.ok(closed.every((pack) => pack.accessible !== true));
  const open = contentMapModel(withPremiumPacks([], true)).skies[1].packs;
  assert.ok(open.every((pack) => pack.accessible === true));
  // A player who has not finished Chapter I sees one chapter: no heading, no transition.
  const seen = realOnly();
  assert.equal(chapterHeading(seen, seen.skies[0].packs[0]), null);
  assert.equal(chapterTransitionDue({ model: seen, progress: solvedAll(quests), quests }), null);
});

test('the preview adds the ten imaginary adventures after adventure 9 and leaves the model untouched', () => {
  const model = realOnly();
  const before = JSON.stringify(model);
  const withChapter = chapterIIPreviewMap(model);
  // A map that already holds the chapter is returned as is.
  const whole = published();
  assert.equal(chapterIIPreviewMap(whole), whole);
  assert.equal(JSON.stringify(model), before);
  assert.equal(chapterIIPreviewMap(withChapter), withChapter);
  const packs = withChapter.skies.flatMap((sky) => sky.packs);
  assert.equal(packs.length, 19);
  assert.deepEqual(
    packs.slice(9).map((pack) => [pack.id, pack.order]),
    Array.from({ length: 10 }, (_, i) => ['imaginary-adventure-' + (10 + i), 9 + i]),
  );
  assert.ok(packs.slice(9).every((pack) => pack.constellations.length === 10));
  assert.equal(packs[8].id, 'real-adventure-09');
  assert.equal(packs[9].id, 'imaginary-adventure-10');
  assert.equal(packs[9].order, 9);
  assert.equal(packs[9].constellations.length, 10);
  assert.equal(new Set(CHAPTER_II_STAGING_CONSTELLATIONS.map((c) => c.id)).size, 100);
  assert.equal(new Set(CHAPTER_II_STAGING_CONSTELLATIONS.map((c) => c.label)).size, 100);
  assert.ok(CHAPTER_II_STAGING_CONSTELLATIONS.every((c) => CONTENT_CONSTELLATIONS.includes(c)));
  assert.ok(packs.slice(9).every((pack) => pack.preview === true && pack.accessible === true));
  assert.equal(CHAPTER_II_STAGING_PACKS[0].questCount, 100);
  assert.equal(chapterHeading(withChapter, packs[0]).id, 'chapter-01');
  assert.equal(chapterHeading(withChapter, packs[9]).id, 'chapter-02');
});

test('an imaginary drawing is hidden until a first quest of the constellation is won', () => {
  const real = { id: 'real-01', skyId: BASE_SKY_ID };
  const imaginary = { id: 'imaginary-a10-c01', skyId: IMAGINARY_SKY_ID };
  assert.equal(constellationTraceHidden(real, 0), false);
  assert.equal(constellationTraceHidden(imaginary, 0), true);
  assert.equal(constellationTraceHidden(imaginary, 1), false);
  const own = [{ id: 'x1', ordinal: 900, legacyIndex: null }];
  const cards = (progress) =>
    skyOverviewModel({
      pack: { id: 'p', accessible: true, constellations: [imaginary] },
      progress,
      questsOf: () => own,
      packQuests: () => own,
    }).cards;
  assert.equal(cards({ canonicalQuestState: {} })[0].veiled, true);
  const won = cards({ canonicalQuestState: { x1: { solved: true, version: 2, badges: {} } } })[0];
  assert.equal(won.veiled, false);
  // Gold stays reserved to mastery: a won quest without every badge is not « mastered ».
  assert.notEqual(won.state, 'mastered');
});

test('the transition is due when the last real quest is solved, badges or not', () => {
  const model = preview();
  const realPacks = model.skies[0].packs;
  const all = solvedAll(quests);
  assert.equal(chapterScope(all, realPacks, quests).complete, true);
  const due = chapterTransitionDue({ model, progress: all, quests });
  assert.equal(due.finished.id, 'chapter-01');
  assert.equal(due.next.id, 'chapter-02');
  assert.equal(due.pack.id, 'imaginary-adventure-10');
  assert.equal(due.constellations, new Set(quests.map((q) => q.constellationId)).size);
  assert.deepEqual(
    due.packs.map((pack) => pack.id),
    realPacks.map((pack) => pack.id),
  );

  const last = quests.at(-1);
  const missing = solvedAll(quests.filter((q) => q.id !== last.id));
  assert.equal(chapterScope(missing, realPacks, quests).completed, quests.length - 1);
  assert.equal(chapterTransitionDue({ model, progress: missing, quests }), null);
  // A preview may show it whatever the progress; a real one never repeats once seen.
  assert.ok(chapterTransitionDue({ model, progress: missing, quests, force: true }));
  assert.equal(
    chapterTransitionDue({ model, progress: all, quests, seen: (id) => id === 'chapter-01' }),
    null,
  );
  assert.equal(chapterTransitionDue({ model, progress: {}, quests }), null);
  assert.notEqual(chapterSeenKey('chapter-01', 'a'), chapterSeenKey('chapter-01', 'b'));
  assert.equal(chapterSeenKey('chapter-01', null), 'lumenChapterTransitionSeen:chapter-01:guest');
});

test('Chapter II is in the player’s map only once every quest of Chapter I is solved, badges or not', () => {
  // Chapters I and II only: chapters III to X, when published, are tested with their own
  // rules in expansion-published-tests.mjs.
  const whole = published();
  const both = { ...whole, skies: whole.skies.slice(0, 2) };
  const real = { ...both, skies: both.skies.slice(0, 1) };
  const ids = (model) => model.skies.map((sky) => sky.id);
  // One chapter in the catalogue: nothing to hide, the very same model comes back.
  assert.equal(earnedChaptersMap(real, {}, quests), real);
  // Two chapters: a new player, a player in the middle and a player one quest short see
  // the Real Sky alone, without a page, a lock or an offer for the next chapter.
  const last = quests.at(-1);
  for (const progress of [
    {},
    solvedAll(quests.slice(0, 400)),
    solvedAll(quests.filter((q) => q.id !== last.id)),
  ]) {
    const seen = earnedChaptersMap(both, progress, quests);
    assert.deepEqual(ids(seen), ['real-sky']);
    assert.equal(chapterHeading(seen, seen.skies[0].packs[0]), null);
    assert.equal(chapterTransitionDue({ model: seen, progress, quests }), null);
    assert.deepEqual(seen.skies[0], both.skies[0], 'the Real Sky itself is untouched');
  }
  // Every quest solved, no badge at all: the chapter appears and its transition is due.
  const all = solvedAll(quests);
  assert.deepEqual(all.performances, {});
  const open = earnedChaptersMap(both, all, quests);
  assert.equal(open, both);
  assert.deepEqual(ids(open), ['real-sky', 'imaginary-sky']);
  assert.equal(chapterTransitionDue({ model: open, progress: all, quests }).next.id, 'chapter-02');
  assert.deepEqual(ids(both), ['real-sky', 'imaginary-sky'], 'the given model is not changed');
});

// A minimal DOM, enough for the view: elements, classes, attributes, events and focus.
function fakeDocument() {
  const doc = { activeElement: null };
  const make = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      parent: null,
      hidden: false,
      dataset: {},
      attributes: {},
      listeners: {},
      style: {
        values: {},
        setProperty(k, v) {
          this.values[k] = v;
        },
      },
      isConnected: true,
      classes: new Set(),
      get className() {
        return [...this.classes].join(' ');
      },
      set className(value) {
        this.classes = new Set(String(value).split(' ').filter(Boolean));
      },
      classList: null,
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      append(...nodes) {
        for (const n of nodes) {
          n.parent = this;
          this.children.push(n);
        }
      },
      remove() {
        if (this.parent) this.parent.children = this.parent.children.filter((n) => n !== this);
        this.parent = null;
      },
      addEventListener(type, run) {
        (this.listeners[type] ??= []).push(run);
      },
      dispatch(type, event = {}) {
        for (const run of this.listeners[type] ?? []) run({ preventDefault() {}, ...event });
      },
      click() {
        this.dispatch('click');
      },
      focus() {
        doc.activeElement = this;
      },
      contains(other) {
        for (let n = other; n; n = n.parent) if (n === this) return true;
        return false;
      },
      all() {
        return this.children.flatMap((n) => [n, ...n.all()]);
      },
      querySelectorAll(selector) {
        return this.all().filter((n) => n.tagName === selector.toUpperCase());
      },
    };
    node.classList = {
      add: (...names) => names.forEach((n) => node.classes.add(n)),
      contains: (name) => node.classes.has(name),
    };
    return node;
  };
  doc.createElement = make;
  doc.body = make('body');
  return doc;
}
const labels = {
  finished: 'Chapitre I terminé · Le Ciel réel',
  next: 'Chapitre II · Le Ciel imaginaire',
  copy: 'c',
  explore: 'Explorer Les Abysses',
  later: 'Plus tard',
  skip: 'Passer',
};
const find = (root, name) => root.all().find((n) => n.classes.has(name));

// The real drawings of the published sky, one wave per adventure, as the game passes them.
const realWaves = () =>
  published().skies[0].packs.map((pack) =>
    pack.constellations.map((entry) => {
      const figure = verifiedAstronomicalFigure(entry);
      return { id: entry.id, pts: figure.pts, edges: figure.edges };
    }),
  );

test('the sky places every constellation once, in the frame, without overlap', () => {
  for (const aspect of [0.55, 0.8, 1.2, 2.4]) {
    const layout = chapterSkyLayout(88, aspect);
    assert.deepEqual(layout, chapterSkyLayout(88, aspect), 'deterministic');
    assert.equal(layout.cells.length, 88);
    const boxes = layout.cells.map((c) => [c.x, c.y, c.x + 290 * c.scale, c.y + 115 * c.scale]);
    for (const [x0, y0, x1, y1] of boxes)
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= layout.width && y1 <= layout.height, 'in the frame');
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        assert.ok(
          boxes[i][2] <= boxes[j][0] ||
            boxes[j][2] <= boxes[i][0] ||
            boxes[i][3] <= boxes[j][1] ||
            boxes[j][3] <= boxes[i][1],
          'two drawings overlap at aspect ' + aspect,
        );
  }
});

test('the sequence: last victory first, then one by one in a shuffled order, all drawn by 16 s, 24 s in all', () => {
  const waves = realWaves();
  assert.equal(waves.length, 9);
  const scene = chapterSkyScene({ waves, opening: 'real-05', aspect: 0.8 });
  assert.equal(scene.placed.length, 88);
  assert.equal(new Set(scene.placed.map((f) => f.id)).size, 88);
  const opening = scene.placed.filter((f) => f.opening);
  assert.deepEqual(
    opening.map((f) => [f.id, f.delay]),
    [['real-05', 0]],
  );
  assert.ok(scene.zoom > 2, 'the opening constellation is seen close up');
  assert.ok(
    scene.origin.x >= 0 && scene.origin.x <= 100 && scene.origin.y >= 0 && scene.origin.y <= 100,
  );
  const others = scene.placed.filter((f) => !f.opening);
  assert.ok(
    others.every((f) => f.delay >= CHAPTER_SEQUENCE.opening),
    'nothing else before 3 s',
  );
  assert.ok(
    others.every((f) => f.delay + CHAPTER_SEQUENCE.figureDraw <= CHAPTER_SEQUENCE.reconstruction),
    'every constellation is drawn by 16 s',
  );
  // One at a time, evenly spread, and not in reading order: neither the order of the
  // sky (left to right, top to bottom) nor adventure after adventure.
  const byTime = [...others].sort((a, b) => a.delay - b.delay);
  assert.deepEqual(
    byTime.map((f) => f.rank),
    others.map((_, index) => index),
  );
  assert.equal(byTime[0].delay, CHAPTER_SEQUENCE.opening);
  const gaps = byTime.slice(1).map((f, index) => f.delay - byTime[index].delay);
  assert.ok(Math.min(...gaps) >= 100 && Math.max(...gaps) <= 180, 'one by one: ' + gaps.join());
  const position = new Map(scene.placed.map((f, index) => [f.id, index]));
  const jumps = byTime
    .slice(1)
    .map((f, index) => position.get(f.id) - position.get(byTime[index].id));
  assert.ok(jumps.filter((jump) => jump === 1).length < 6, 'not in reading order');
  assert.ok(jumps.filter((jump) => jump < 0).length > 25, 'goes back and forth across the sky');
  assert.ok(
    byTime.slice(1).filter((f, index) => f.wave !== byTime[index].wave).length > 60,
    'adventures are mixed',
  );
  assert.deepEqual(
    chapterSkyScene({ waves, opening: 'real-05', aspect: 0.8 }),
    scene,
    'same order at every showing',
  );
  assert.ok(
    CHAPTER_SEQUENCE.complete - CHAPTER_SEQUENCE.reconstruction >= 4000,
    'four still seconds',
  );
  assert.equal(CHAPTER_SEQUENCE.total, 24000);

  // Unknown last victory (admin preview, chapter finished earlier): a deterministic opening.
  const fallback = chapterSkyScene({ waves, aspect: 0.8 });
  assert.equal(fallback.placed.find((f) => f.opening).id, waves.at(-1).at(-1).id);
  assert.deepEqual(chapterSkyScene({ waves, opening: 'unknown', aspect: 0.8 }), fallback);

  // The real drawings, not dots: every line of every constellation is in the picture.
  const svg = chapterSkySvg(scene);
  assert.equal(svg.split('<g class="chapter-figure').length - 1, 88);
  assert.equal(svg.split('class="chapter-figure is-opening"').length - 1, 1);
  const lines = waves.flat().reduce((sum, f) => sum + f.edges.length, 0);
  assert.equal(svg.split(/L[0-9]/).length - 1, lines);
  // Each constellation has its burst, and its stars come one by one in their own order.
  assert.equal(svg.split('class="chapter-burst"').length - 1, 88);
  const stars = waves.flat().reduce((sum, f) => sum + f.pts.length, 0);
  assert.equal(svg.split('style="--star:').length - 1, stars);
  const turns = [...svg.matchAll(/<g class="chapter-stars">(.*?)<\/g>/g)].map((group) =>
    [...group[1].matchAll(/--star:(\d+)ms/g)].map((star) => Number(star[1])),
  );
  assert.ok(
    turns.every((list) => new Set(list).size === list.length),
    'no two stars of a constellation at the same instant',
  );
  assert.ok(
    turns.filter(
      (list) => list.length > 3 && list.some((value, index) => index && value < list[index - 1]),
    ).length > 60,
    'stars are not lit in drawing order',
  );
  assert.ok(
    scene.placed.every(
      (f, index) => f.opening || Math.max(...turns[index]) < CHAPTER_SEQUENCE.starsIn,
    ),
  );
  const still = chapterSkySvg(scene, { still: true });
  assert.equal(still.includes('--delay'), false, 'the mirror is the final picture, not animated');
  assert.equal(still.includes('--star') || still.includes('chapter-burst'), false);
  assert.equal(chapterSkySvg(chapterSkyScene({ waves: [] })).includes('<g class'), false);
});

test('« Passer » leads straight to the final screen, which names both chapters; « Explorer » runs once', () => {
  const document = fakeDocument();
  const timers = [];
  const calls = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => false,
    setTimer: (run) => timers.push(run),
    clearTimer: () => {},
  });
  const origin = document.createElement('button');
  document.body.append(origin);
  origin.focus();
  assert.equal(
    view.show({
      labels,
      waves: realWaves(),
      onExplore: () => calls.push('explore'),
      onLater: () => calls.push('later'),
    }),
    true,
  );
  const root = document.body.children.at(-1);
  assert.equal(root.attributes.role, 'dialog');
  assert.equal(root.attributes['aria-modal'], 'true');
  assert.equal(find(root, 'chapter-finished').textContent, labels.finished);
  assert.equal(find(root, 'chapter-next').textContent, labels.next);
  assert.equal(root.attributes['data-figures'], '88');
  assert.equal(root.attributes['data-opening'], 'iau-umi');
  assert.equal(
    find(root, 'chapter-camera').innerHTML.split('<g class="chapter-figure').length - 1,
    88,
  );
  assert.ok(find(root, 'chapter-mirror').innerHTML.includes('chapter-figure'));
  assert.deepEqual(timers.length, 1, 'one timer: the end of the sequence');
  // With sounds: the opening at once, one cue per other constellation at its own
  // instant, the bouquet at 16 s, the water at 20 s; « Passer » silences what is left.
  {
    const cues = [];
    const pending = new Map();
    let id = 0;
    const heard = [];
    const sounding = createChapterCelebration({
      document: fakeDocument(),
      reducedMotion: () => false,
      setTimer: (run, ms) => {
        pending.set(++id, run);
        cues.push(ms);
        return id;
      },
      clearTimer: (timer) => pending.delete(timer),
      sounds: {
        opening: (count) => heard.push(['opening', count]),
        pop: (rank, count) => heard.push(['pop', rank, count]),
        complete: () => heard.push(['complete']),
        abyss: () => heard.push(['abyss']),
      },
    });
    sounding.show({ labels, waves: realWaves() });
    assert.equal(heard.length, 1);
    assert.equal(heard[0][0], 'opening');
    assert.equal(cues.length, 1 + 87 + 2);
    assert.equal(cues.filter((ms) => ms === CHAPTER_SEQUENCE.reconstruction).length, 1);
    assert.equal(cues.filter((ms) => ms === CHAPTER_SEQUENCE.complete).length, 1);
    assert.equal(new Set(cues).size, cues.length, 'never two cues at the same instant');
    [...pending.values()].slice(1, 4).forEach((run) => run());
    assert.deepEqual(
      heard.slice(1).map(([name, , count]) => [name, count]),
      [
        ['pop', 87],
        ['pop', 87],
        ['pop', 87],
      ],
    );
    sounding.skip();
    assert.equal(pending.size, 0, '« Passer » clears every cue still to come');
    const quiet = [];
    const reduced = createChapterCelebration({
      document: fakeDocument(),
      reducedMotion: () => true,
      setTimer: () => assert.fail('no timer'),
      clearTimer: () => {},
      sounds: { opening: () => quiet.push(1), pop: () => quiet.push(1) },
    });
    reduced.show({ labels, waves: realWaves() });
    assert.deepEqual(quiet, [], 'reduced motion plays no sound');
  }
  const skip = find(root, 'chapter-skip');
  assert.equal(document.activeElement, skip);
  assert.equal(root.classList.contains('is-settled'), false);
  skip.click();
  assert.equal(root.classList.contains('is-settled'), true);
  assert.equal(skip.hidden, true);
  assert.equal(document.activeElement, find(root, 'chapter-explore'));
  find(root, 'chapter-explore').click();
  find(root, 'chapter-explore').click();
  assert.deepEqual(calls, ['explore']);
  assert.equal(view.active(), false);
  assert.equal(document.activeElement, origin);
});

test('reduced motion shows the final screen at once; « Plus tard » and Escape leave without exploring', () => {
  const document = fakeDocument();
  const calls = [];
  const timers = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => true,
    setTimer: (run) => timers.push(run),
    clearTimer: () => {},
  });
  view.show({
    labels,
    waves: realWaves(),
    onExplore: () => calls.push('explore'),
    onLater: () => calls.push('later'),
  });
  const root = document.body.children.at(-1);
  assert.equal(root.classList.contains('is-settled'), true);
  assert.equal(timers.length, 0);
  assert.equal(find(root, 'chapter-skip').hidden, true);
  root.dispatch('keydown', { key: 'Escape' });
  assert.deepEqual(calls, ['later']);
  assert.equal(document.body.children.length, 0);
  view.show({
    labels,
    waves: realWaves(),
    onExplore: () => calls.push('explore'),
    onLater: () => calls.push('later'),
  });
  const again = document.body.children.at(-1);
  assert.equal(document.activeElement, find(again, 'chapter-explore'));
  find(again, 'chapter-later').click();
  find(again, 'chapter-later').click();
  assert.deepEqual(calls, ['later', 'later']);
  assert.equal(view.active(), false);
});

test('#1303 · #1319: « Maîtriser mon ciel » sits between the two usual choices, runs once, and is kept in a replay', () => {
  const document = fakeDocument();
  const calls = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => true,
    setTimer: () => 0,
    clearTimer: () => {},
  });
  const choices = (root) =>
    root
      .all()
      .filter((n) =>
        ['chapter-explore', 'chapter-complete', 'chapter-later'].some((name) =>
          n.classes.has(name),
        ),
      )
      .map((n) => n.textContent);
  const show = (more = {}) => {
    view.show({
      labels: { ...labels, complete: 'Maîtriser mon ciel' },
      waves: realWaves(),
      onExplore: () => calls.push('explore'),
      onComplete: () => calls.push('complete'),
      onLater: () => calls.push('later'),
      ...more,
    });
    return document.body.children.at(-1);
  };
  // Without the label the screen is the one of before.
  view.show({ labels, waves: realWaves() });
  assert.deepEqual(choices(document.body.children.at(-1)), ['Explorer Les Abysses', 'Plus tard']);
  find(document.body.children.at(-1), 'chapter-later').click();
  const root = show();
  assert.deepEqual(choices(root), ['Explorer Les Abysses', 'Maîtriser mon ciel', 'Plus tard']);
  // The main choice keeps the focus it had.
  assert.equal(document.activeElement, find(root, 'chapter-explore'));
  find(root, 'chapter-complete').click();
  find(root, 'chapter-complete').click();
  assert.deepEqual(calls, ['complete']);
  assert.equal(view.active(), false);
  // The last chapter: nothing to explore, « Maîtriser mon ciel » then the way back.
  const last = show({
    labels: {
      ...labels,
      explore: null,
      complete: 'Maîtriser mon ciel',
      later: 'Revenir à Mon ciel',
    },
  });
  assert.deepEqual(choices(last), ['Maîtriser mon ciel', 'Revenir à Mon ciel']);
  assert.equal(document.activeElement, find(last, 'chapter-later'));
  find(last, 'chapter-later').click();
  // Seen again: no exploring, the completion stays offered, Escape still closes.
  const again = show({ replay: true });
  assert.deepEqual(choices(again), ['Maîtriser mon ciel', 'Plus tard']);
  find(again, 'chapter-complete').click();
  assert.deepEqual(calls, ['complete', 'later', 'complete']);
  show({ replay: true }).dispatch('keydown', {
    key: 'Escape',
    preventDefault() {},
    stopPropagation() {},
  });
  assert.deepEqual(calls, ['complete', 'later', 'complete', 'later']);
  assert.equal(document.body.children.length, 0);
});

test('the animation settles by itself', () => {
  const document = fakeDocument();
  const timers = [];
  const delays = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => false,
    setTimer: (run, ms) => {
      delays.push(ms);
      return timers.push(run);
    },
    clearTimer: () => {},
  });
  view.show({ labels, waves: realWaves() });
  assert.deepEqual(delays, [CHAPTER_SEQUENCE.total]);
  timers[0]();
  assert.equal(document.body.children.at(-1).classList.contains('is-settled'), true);
});
