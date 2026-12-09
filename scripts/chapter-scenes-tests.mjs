// Chapter celebrations of chapters III to X (#1265): the eight scenes, the sequence
// played in a scene, the last chapter that closes the game. Presentation only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAPTER_SCENES, chapterSceneLayout } from '../src/ui/chapter-scenes.js';
import {
  CHAPTER_SCENE_FIGURE,
  CHAPTER_SEQUENCE,
  chapterSkyScene,
  chapterSkySvg,
  createChapterCelebration,
} from '../src/ui/chapter-celebration.js';
import { chapterTransitionDue } from '../src/campaign/chapters.js';
import {
  decodeExpansionFigure,
  projectFigure,
  visibleFigure,
} from '../src/campaign/expansion-figures.js';

const catalogue = (chapter, part) =>
  JSON.parse(
    fs.readFileSync(
      new URL(
        '../content/catalogue/expansion/chapter-' +
          String(chapter).padStart(2, '0') +
          '-' +
          part +
          '.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
const chapters = [3, 4, 5, 6, 7, 8, 9, 10];
// The finished drawings of a chapter, one wave per adventure, in the frame of a scene.
const wavesOf = (chapter) => {
  const waves = [];
  for (const entry of catalogue(chapter, 'figures').figures) {
    const drawn = projectFigure(visibleFigure(decodeExpansionFigure(entry), 10), {
      width: CHAPTER_SCENE_FIGURE,
      height: CHAPTER_SCENE_FIGURE,
      padding: 8,
    });
    (waves[Number(entry.id.match(/-p(\d\d)-/)[1]) - 1] ??= []).push({
      id: entry.id,
      pts: drawn.pts,
      edges: drawn.edges,
    });
  }
  return waves;
};

test('each chapter has a scene and a sound of its own; the last one alone is the grand final', () => {
  const ends = chapters.map((chapter) => catalogue(chapter, 'celebrations.fr').chapterEnd);
  assert.deepEqual(
    ends.map((end) => end.scene),
    [...CHAPTER_SCENES],
  );
  assert.equal(new Set(ends.map((end) => end.sound)).size, 8);
  assert.deepEqual(
    ends.map((end) => !!end.grandFinale),
    [false, false, false, false, false, false, false, true],
  );
  // Every voice named by the catalogue exists in the sound module.
  const sound = fs.readFileSync(new URL('../src/ui/sound.js', import.meta.url), 'utf8');
  for (const end of ends) assert.match(sound, new RegExp('\\n ' + end.sound + ':\\{type:'));
});

test('a scene places the hundred constellations once, in the frame, without overlap, on any screen', () => {
  const waves = Array(10).fill(10);
  for (const scene of CHAPTER_SCENES)
    for (const aspect of [0.45, 0.5, 0.65, 0.8, 1, 1.25, 2.7]) {
      const layout = chapterSceneLayout(scene, { waves, aspect, figure: CHAPTER_SCENE_FIGURE });
      const where = scene + ' at ' + aspect;
      assert.deepEqual(
        layout,
        chapterSceneLayout(scene, { waves, aspect, figure: CHAPTER_SCENE_FIGURE }),
        'deterministic',
      );
      assert.equal(layout.cells.length, 100);
      assert.equal(layout.width, 1000);
      const side = CHAPTER_SCENE_FIGURE * layout.cells[0].scale;
      for (const cell of layout.cells) {
        assert.equal(cell.scale, layout.cells[0].scale, 'one size for all');
        assert.ok(
          cell.x >= 0 && cell.y >= 0 && cell.x + side <= 1000 && cell.y + side <= layout.height,
          'in the frame: ' + where,
        );
      }
      for (let a = 0; a < 100; a++)
        for (let b = a + 1; b < 100; b++)
          assert.ok(
            Math.abs(layout.cells[a].x - layout.cells[b].x) >= side ||
              Math.abs(layout.cells[a].y - layout.cells[b].y) >= side ||
              Math.hypot(
                layout.cells[a].x - layout.cells[b].x,
                layout.cells[a].y - layout.cells[b].y,
              ) >= side,
            'two drawings overlap: ' + where,
          );
      // A drawing stays readable: on a phone it is never smaller than in Chapter II.
      if (aspect <= 0.8) assert.ok(side >= 46, 'too small (' + side + '): ' + where);
      assert.ok(side >= 30, 'too small (' + side + '): ' + where);
      assert.match(layout.decor, /^(<path d="M[0-9. LM-]+"\/>|<ellipse [^>]+\/>)+$/, where);
    }
  assert.throws(() => chapterSceneLayout('unknown', { waves }), /chapter-scene:unknown$/);
  // A shorter adventure keeps the first places of its row; nothing is invented.
  assert.equal(chapterSceneLayout('parade', { waves: [10, 7, 10] }).cells.length, 27);
  assert.equal(chapterSceneLayout('aube', { waves: [] }).cells.length, 0);
});

test('in a scene the sequence keeps its clock and plays the constellations in play order', () => {
  for (const chapter of chapters) {
    const waves = wavesOf(chapter);
    const end = catalogue(chapter, 'celebrations.fr').chapterEnd;
    assert.deepEqual(
      waves.map((wave) => wave.length),
      Array(10).fill(10),
    );
    const scene = chapterSkyScene({ waves, aspect: 0.8, scene: end.scene });
    assert.equal(scene.scene, end.scene);
    assert.equal(scene.placed.length, 100);
    const opening = scene.placed.filter((figure) => figure.opening);
    assert.deepEqual(
      opening.map((figure) => [figure.id, figure.delay]),
      [[waves.at(-1).at(-1).id, 0]],
    );
    const others = scene.placed.filter((figure) => !figure.opening);
    assert.deepEqual(
      others.map((figure) => figure.rank),
      others.map((_, index) => index),
      'play order',
    );
    assert.equal(others[0].delay, CHAPTER_SEQUENCE.opening);
    assert.ok(
      others.every(
        (figure, index) =>
          (!index || figure.delay > others[index - 1].delay) &&
          figure.delay + CHAPTER_SEQUENCE.figureDraw <= CHAPTER_SEQUENCE.reconstruction,
      ),
      'one by one, all drawn by 16 s',
    );
    assert.ok(scene.zoom > 2, 'the opening constellation is seen close up');
    assert.deepEqual(
      chapterSkyScene({ waves, aspect: 0.8, scene: end.scene }),
      scene,
      'same at every showing',
    );
    const svg = chapterSkySvg(scene);
    assert.equal(svg.split('<g class="chapter-decor"').length - 1, 1);
    assert.ok(
      svg.indexOf('<g class="chapter-decor"') < svg.indexOf('<g class="chapter-figure'),
      'decor behind',
    );
    assert.equal(svg.split('<g class="chapter-figure').length - 1, 100);
    assert.equal(svg.split(';--cx:').length - 1, 100);
    const lines = waves.flat().reduce((sum, figure) => sum + figure.edges.length, 0);
    const figuresOnly = svg.slice(svg.indexOf('<g class="chapter-figure'));
    assert.equal(figuresOnly.split(/L[0-9]/).length - 1, lines, 'every line of every drawing');
    const still = chapterSkySvg(scene, { still: true });
    assert.equal(still.includes('--delay') || still.includes('--cx'), false);
    assert.equal(still.split('<g class="chapter-decor"').length - 1, 1, 'mirrored with its decor');
  }
  // Without a scene nothing of this exists: the sky of #1175 is unchanged.
  const plain = chapterSkyScene({ waves: wavesOf(3), aspect: 0.8 });
  assert.equal('scene' in plain || 'decor' in plain, false);
  assert.equal(
    plain.placed.some((figure) => 'fromCentre' in figure),
    false,
  );
  assert.equal(chapterSkySvg(plain).includes('chapter-decor'), false);
});

// A minimal DOM, enough for the view.
function fakeDocument() {
  const doc = { activeElement: null };
  const make = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      parent: null,
      hidden: false,
      attributes: {},
      listeners: {},
      style: { setProperty() {} },
      isConnected: true,
      className: '',
      setAttribute(key, value) {
        this.attributes[key] = value;
      },
      append(...nodes) {
        for (const child of nodes) {
          child.parent = this;
          this.children.push(child);
        }
      },
      remove() {
        if (this.parent)
          this.parent.children = this.parent.children.filter((child) => child !== this);
        this.parent = null;
      },
      addEventListener(type, run) {
        (this.listeners[type] ??= []).push(run);
      },
      click() {
        for (const run of this.listeners.click ?? []) run({ preventDefault() {} });
      },
      focus() {
        doc.activeElement = this;
      },
      contains(other) {
        for (let at = other; at; at = at.parent) if (at === this) return true;
        return false;
      },
      all() {
        return this.children.flatMap((child) => [child, ...child.all()]);
      },
    };
    const names = () => new Set(node.className.split(' ').filter(Boolean));
    node.classList = {
      add: (...added) => {
        node.className = [...new Set([...names(), ...added])].join(' ');
      },
      contains: (name) => names().has(name),
    };
    return node;
  };
  doc.createElement = make;
  doc.body = make('body');
  return doc;
}
const find = (root, name) => root.all().find((node) => node.className.split(' ').includes(name));

test('a themed chapter end: its scene, its voice, « Passer », then the next chapter', () => {
  const document = fakeDocument();
  const heard = [];
  const timers = [];
  const calls = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => false,
    setTimer: (run, ms) => timers.push([run, ms]),
    clearTimer: () => {},
    sounds: {
      opening: (stars, voice) => heard.push(['opening', voice]),
      pop: (rank, count, voice) => heard.push(['pop', voice, count]),
      complete: (voice) => heard.push(['complete', voice]),
      abyss: (voice) => heard.push(['abyss', voice]),
    },
  });
  const end = catalogue(3, 'celebrations.fr').chapterEnd;
  const labels = {
    finished: 'Chapitre III terminé · ' + end.title,
    next: end.next,
    copy: end.closing,
    explore: 'Explorer',
    later: 'Plus tard',
    skip: 'Passer',
  };
  assert.equal(
    view.show({
      labels,
      waves: wavesOf(3),
      theme: { scene: end.scene, sound: end.sound },
      onExplore: () => calls.push('explore'),
      onLater: () => calls.push('later'),
    }),
    true,
  );
  const root = document.body.children.at(-1);
  assert.equal(root.attributes['data-scene'], 'parade');
  assert.equal(root.attributes['data-finale'], undefined);
  assert.equal(root.attributes['data-figures'], '100');
  assert.equal(root.attributes['data-opening'], 'expansion-c03-p10-k10');
  assert.match(find(root, 'chapter-camera').innerHTML, /class="chapter-decor"/);
  assert.match(find(root, 'chapter-mirror').innerHTML, /class="chapter-decor"/);
  assert.deepEqual(heard, [['opening', 'kazoo']], 'the first cue is immediate');
  // Every cue of the sequence carries the voice of the chapter.
  for (const [run] of timers) run();
  assert.equal(heard.filter(([cue]) => cue === 'pop').length, 99);
  assert.ok(heard.every(([, voice]) => voice === 'kazoo'));
  assert.deepEqual(heard.at(-2), ['complete', 'kazoo']);
  assert.deepEqual(heard.at(-1), ['abyss', 'kazoo']);
  assert.equal(root.classList.contains('is-settled'), true);
  assert.equal(document.activeElement, find(root, 'chapter-explore'));
  find(root, 'chapter-explore').click();
  find(root, 'chapter-explore').click();
  assert.deepEqual(calls, ['explore'], 'runs once');
  assert.equal(view.active(), false);
});

test('the grand final: no next chapter, nothing to buy, replayable, and reduced motion shows it at once', () => {
  const document = fakeDocument();
  const heard = [];
  const calls = [];
  const view = createChapterCelebration({
    document,
    reducedMotion: () => true,
    setTimer: () => assert.fail('no timer under reduced motion'),
    clearTimer: () => {},
    sounds: { opening: () => heard.push('opening'), pop: () => heard.push('pop') },
  });
  const end = catalogue(10, 'celebrations.fr').chapterEnd;
  assert.equal(end.grandFinale.rings, 10);
  const show = (replay) =>
    view.show({
      replay,
      labels: {
        finished: 'Chapitre X terminé · ' + end.title,
        next: end.grandFinale.title,
        copy: end.grandFinale.copy,
        later: end.next,
        skip: 'Passer',
      },
      waves: wavesOf(10),
      theme: { scene: end.scene, sound: end.sound, finale: true },
      onExplore: () => calls.push('explore'),
      onLater: () => calls.push('later'),
    });
  assert.equal(show(false), true);
  const root = document.body.children.at(-1);
  assert.equal(root.attributes['data-scene'], 'aube');
  assert.equal(root.attributes['data-finale'], 'true');
  assert.equal(root.classList.contains('is-settled'), true);
  assert.deepEqual(heard, [], 'reduced motion plays no sound');
  assert.equal(find(root, 'chapter-next').textContent, 'Le ciel entier');
  // One choice only: back to Mon ciel. No « Explorer », no offer.
  const actions = find(root, 'chapter-actions');
  assert.deepEqual(
    actions.children.map((button) => button.textContent),
    [end.next],
  );
  assert.equal(document.activeElement, actions.children[0]);
  // The ten rings of the whole game are in the decor.
  assert.equal(find(root, 'chapter-camera').innerHTML.split('style="--ring:').length - 1, 10);
  actions.children[0].click();
  assert.deepEqual(calls, ['later']);
  assert.equal(view.active(), false);
});

test('the transition rule: one chapter on request, and the last chapter closes the game', () => {
  const list = [1, 2, 3].map((number) => ({
    id: 'chapter-0' + number,
    number,
    skyId: 'sky-' + number,
    ...(number === 3 ? { finale: true } : {}),
  }));
  const model = {
    skies: list.map((chapter) => ({
      id: chapter.skyId,
      packs: [{ id: 'pack-' + chapter.number, constellations: [{ id: 'k' + chapter.number }] }],
    })),
  };
  const quests = list.map((chapter) => ({
    id: 'q' + chapter.number,
    packId: 'pack-' + chapter.number,
    legacyIndex: null,
  }));
  const solved = (...ids) => ({
    solved: {},
    performances: {},
    canonicalQuestState: Object.fromEntries(ids.map((id) => [id, { solved: true }])),
  });
  const due = (options) => chapterTransitionDue({ model, quests, chapters: list, ...options });
  const all = solved('q1', 'q2', 'q3');
  assert.equal(due({ progress: solved() }), null);
  // First announcement: the first finished chapter not yet seen, as before.
  assert.equal(due({ progress: all }).finished.id, 'chapter-01');
  assert.equal(due({ progress: all }).finale, false);
  const second = due({ progress: all, seen: (id) => id === 'chapter-01' });
  assert.deepEqual(
    [second.finished.id, second.next.id, second.pack.id],
    ['chapter-02', 'chapter-03', 'pack-3'],
  );
  // The last chapter: due with no next chapter and no adventure to open.
  const last = due({ progress: all, seen: (id) => id !== 'chapter-03' });
  assert.deepEqual(
    [last.finished.id, last.next, last.pack, last.finale],
    ['chapter-03', null, null, true],
  );
  assert.equal(last.constellations, 1);
  assert.equal(due({ progress: all, seen: () => true }), null);
  assert.equal(due({ progress: solved('q1', 'q2'), seen: (id) => id !== 'chapter-03' }), null);
  // A replay asks for one chapter and never reads the « seen » mark.
  assert.equal(due({ progress: all, chapterId: 'chapter-02' }).finished.id, 'chapter-02');
  assert.equal(due({ progress: all, chapterId: 'chapter-03' }).finale, true);
  assert.equal(due({ progress: solved('q1'), chapterId: 'chapter-02' }), null);
  // Without the mark a last chapter is an ordinary one: nothing is due after it.
  const plain = list.map(({ finale, ...chapter }) => chapter);
  assert.equal(
    chapterTransitionDue({
      model,
      quests,
      chapters: plain,
      progress: all,
      seen: (id) => id !== 'chapter-03',
    }),
    null,
  );
});
