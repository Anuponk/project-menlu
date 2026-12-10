// #1241 · « Bienvenue dans Mon ciel »: who sees the inline help, when it ends, and
// that the guided lesson keeps row → column → corners for every Guardian.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SKY_GUIDE_KEY, readSkyGuide, writeSkyGuide, skyGuideModel, renderSkyGuide } from '../src/ui/v2-sky-guide.js';
import { learningStep, exclusionGroups, EXCLUSION_ORDER } from '../src/game/learning.js';
import { learningCopy } from '../src/ui/learning-copy.js';
import { canonicalQuestList } from '../src/campaign/canonical-quests.js';
import { CAT } from '../src/campaign/catalogue.js';
import fr from '../src/ui/locales/fr/learning.js';
import en from '../src/ui/locales/en/learning.js';
import es from '../src/ui/locales/es/learning.js';

const first = { id: 'q1', constellationId: 'c1' };
const second = { id: 'q2', constellationId: 'c1' };
const eighth = { id: 'q8', constellationId: 'c1', number: 8 };
const model = (over = {}) => skyGuideModel({ first, second, target: { ...first, number: 1 }, ...over });

test('a new guest is welcomed on the real quest 1 of the first constellation', () => {
  assert.deepEqual(model(), { kind: 'welcome', questId: 'q1', constellationId: 'c1', number: 1, first: true });
  assert.equal(model({ first: null }), null);
});

test('the first visit of Mon ciel points at the next quest to play, whatever was played before', () => {
  // Owner's test (9 December 2026): the introduction leads straight to quest 1, and
  // Mon ciel may be opened for the first time after several quests (here 7).
  assert.deepEqual(model({ target: eighth, solved: (q) => q === first || q === second }), {
    kind: 'welcome', questId: 'q8', constellationId: 'c1', number: 8, first: false,
  });
  assert.deepEqual(model({ stored: 'seen', target: eighth }).questId, 'q8', 'shown, then waiting for a choice');
  assert.equal(model({ target: null }), null, 'nothing to point at: no welcome');
  // CI #1287: a player whose next quest is past the first constellation is no longer
  // discovering Mon ciel (an advanced account that never saw the V2 swipe hint).
  assert.equal(model({ target: { id: 'q12', constellationId: 'c2', number: 2 } }), null, 'past the first constellation');
  assert.equal(model({ replay: true, target: { id: 'q12', constellationId: 'c2', number: 2 } }).questId, 'q12', 'the voluntary replay still points at it');
});

test('the welcome never returns once ended, nor for a player who already knew Mon ciel', () => {
  for (const stored of ['skipped', 'started', 'done']) assert.equal(model({ stored }), null, stored);
  assert.equal(model({ known: true }), null, 'Mon ciel already visited before this help existed');
  assert.equal(model({ known: true, stored: 'seen' }).kind, 'welcome', 'a welcome already shown stays until a choice');
  assert.equal(model({ accountPending: true }), null, 'an account is never treated as new before hydration');
});

test('after the first victory, 2 is pointed out once, then the help stays quiet', () => {
  const solved = (q) => q === first;
  assert.deepEqual(model({ stored: 'started', solved, target: second }), { kind: 'next', questId: 'q2', constellationId: 'c1' });
  assert.equal(model({ stored: 'skipped', solved, target: second }), null, '« Passer » also silences the follow-up');
  assert.equal(model({ stored: 'done', solved, target: second }), null);
  assert.equal(model({ stored: 'started', solved: () => true, target: eighth }), null);
  assert.equal(model({ stored: 'started' }), null, 'quest 1 not won yet');
});

test('a voluntary replay shows the welcome whatever the progress', () => {
  const replay = model({ replay: true, stored: 'done', known: true, solved: () => true, target: null });
  assert.deepEqual(replay, { kind: 'welcome', questId: 'q1', constellationId: 'c1', number: 1, replay: true, first: true });
  assert.equal(model({ replay: true, target: eighth }).questId, 'q8', 'the replay points at the next quest too');
});

test('the device marker only stores known values and survives storage errors', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.equal(readSkyGuide(storage), null);
  writeSkyGuide(storage, 'progress');
  assert.equal(readSkyGuide(storage), null);
  writeSkyGuide(storage, 'skipped');
  assert.equal(data.get(SKY_GUIDE_KEY), 'skipped');
  data.set(SKY_GUIDE_KEY, 'weird');
  assert.equal(readSkyGuide(storage), null);
  const broken = { getItem: () => { throw Error('denied') }, setItem: () => { throw Error('denied') } };
  assert.equal(readSkyGuide(broken), null);
  assert.doesNotThrow(() => writeSkyGuide(broken, 'done'));
});

test('the help has one control and points at the real button by its instruction', () => {
  const made = [];
  const node = (tag) => {
    const n = { tag, children: [], attrs: {}, dataset: {}, listeners: {}, className: '', textContent: '', id: '' };
    n.append = (...c) => n.children.push(...c);
    n.setAttribute = (k, v) => (n.attrs[k] = v);
    n.addEventListener = (k, f) => (n.listeners[k] = f);
    made.push(n);
    return n;
  };
  const t = (key) => fr[key] ?? key;
  let dismissed = null;
  const box = renderSkyGuide({ createElement: node }, t, { kind: 'welcome', questId: 'q1' }, { onDismiss: (g) => (dismissed = g) });
  const buttons = made.filter((n) => n.tag === 'button');
  assert.equal(buttons.length, 1, 'No duplicated play button');
  assert.equal(buttons[0].textContent, 'Passer');
  buttons[0].listeners.click();
  assert.equal(dismissed.questId, 'q1');
  const texts = made.map((n) => n.textContent);
  for (const text of [
    'Bienvenue dans Mon ciel',
    'Place des Gardiens pour résoudre des grilles et allumer tes constellations.',
    'Aventure → Constellation → Quête',
    'Touche le 1 pour jouer ta première quête.',
  ])
    assert(texts.includes(text), text);
  assert.equal(made.find((n) => n.id === 'v2SkyGuideAction').textContent, 'Touche le 1 pour jouer ta première quête.');
  assert.equal(box.attrs['aria-labelledby'], 'v2SkyGuideTitle');
  made.length = 0;
  renderSkyGuide({ createElement: node }, t, { kind: 'next', questId: 'q2' });
  assert.equal(
    made.find((n) => n.id === 'v2SkyGuideAction').textContent,
    'Ta première quête est terminée. Touche le 2 pour continuer cette constellation.',
  );
  assert.equal(made.filter((n) => n.tag === 'button').length, 1);
  // A first visit after quest 7: same welcome, the instruction names the real 8.
  made.length = 0;
  const say = (key, values = {}) => (fr[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  renderSkyGuide({ createElement: node }, say, { kind: 'welcome', questId: 'q8', number: 8, first: false });
  assert.equal(made.find((n) => n.id === 'v2SkyGuideAction').textContent, 'Touche le 8 pour jouer ta prochaine quête.');
  assert(made.some((n) => n.textContent === 'Bienvenue dans Mon ciel'), 'Mon ciel is still explained');
  for (const locale of [fr, en, es]) assert.match(locale['skyGuide.playNext'], /\{number\}/);
});

test('the welcome targets the catalogue quest 1 and its constellation neighbour', () => {
  const quests = canonicalQuestList();
  const pair = quests.filter((q) => q.constellationId === quests[0].constellationId).slice(0, 2);
  assert.equal(pair.length, 2);
  assert.equal(pair[0], quests[0]);
});

test('every Guardian teaches row, column, corners, then territory leftovers; empty steps are skipped', () => {
  const puzzle = CAT['5'][0];
  const state = Array.from({ length: 5 }, () => Array(5).fill(0));
  const byGuardian = new Map();
  for (let i = 0; i < 80; i++) {
    const step = learningStep(puzzle, state);
    if (step.phase === 'complete') break;
    if (step.phase === 'place') {
      const [r, c] = step.target;
      state[r][c] = 2;
      continue;
    }
    const group = step.group ?? step.phase;
    const list = byGuardian.get(step.number) ?? [];
    if (list.at(-1) !== group) list.push(group);
    byGuardian.set(step.number, list);
    // Corners only: a neighbours step never reaches beyond the eight touching cells.
    for (const [r, c] of step.cells) {
      assert.equal(state[r][c], 0, 'marks already placed are never requested');
      if (group === 'neighbors') {
        const [sr, sc] = step.source;
        assert(Math.abs(r - sr) === 1 && Math.abs(c - sc) === 1, 'corner neighbours, not the whole diagonal');
      }
      state[r][c] = 1;
    }
  }
  for (const [number, groups] of byGuardian) {
    const order = groups.map((g) => EXCLUSION_ORDER.indexOf(g));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'Guardian ' + number + ' keeps the order: ' + groups);
  }
  assert.deepEqual(byGuardian.get(1), ['row', 'column', 'neighbors']);
  assert.deepEqual(byGuardian.get(2), ['row', 'column', 'neighbors'], 'the drag strip is taught inside its row');
});

test('the drag lesson stays on the second Guardian, right after the rest of its row', () => {
  const puzzle = CAT['5'][0];
  const state = Array.from({ length: 5 }, () => Array(5).fill(0));
  const steps = [];
  for (let i = 0; i < 80; i++) {
    const step = learningStep(puzzle, state);
    if (step.phase === 'complete') break;
    steps.push(step);
    if (step.phase === 'place') state[step.target[0]][step.target[1]] = 2;
    else for (const [r, c] of step.cells) state[r][c] = 1;
  }
  const drag = steps.find((s) => s.phase === 'drag');
  assert.equal(drag.number, 2);
  assert.equal(drag.group, 'row');
  assert.deepEqual(drag.cells, [[4, 0], [4, 1]]);
  const index = steps.indexOf(drag);
  assert.deepEqual([steps[index - 1].phase, steps[index - 1].group], ['reuse', 'row']);
});

test('territory leftovers are a separate step from the corners', () => {
  // A 4×4 board whose first Guardian sits in a three-cell territory.
  const puzzle = {
    reg: [[0, 0, 1, 1], [0, 2, 2, 1], [3, 2, 2, 1], [3, 3, 3, 1]],
    learnOrder: [[0, 0]],
  };
  const state = Array.from({ length: 4 }, () => Array(4).fill(0));
  state[0][0] = 2;
  const groups = exclusionGroups(puzzle, state, [0, 0]);
  assert.deepEqual(groups.neighbors, [[1, 1]]);
  assert.deepEqual(groups.territory, [], 'the territory cells are already in its row or column');
  const wide = { reg: [[0, 1, 1, 1], [1, 0, 0, 1], [1, 1, 0, 1], [1, 1, 1, 1]], learnOrder: [[0, 0]] };
  const g = exclusionGroups(wide, state, [0, 0]);
  assert.deepEqual(g.territory, [[1, 2], [2, 2]], 'far territory cells are explained on their own');
  const steps = [];
  const s = state.map((row) => row.slice());
  for (let i = 0; i < 10; i++) {
    const step = learningStep(wide, s);
    if (step.phase === 'complete' || step.phase === 'place') break;
    steps.push(step.phase);
    for (const [r, c] of step.cells) s[r][c] = 1;
  }
  assert.deepEqual(steps, ['row', 'column', 'neighbors', 'territory']);
});

test('visible tutorial copy says circle, never cross, in FR/EN/ES', () => {
  const words = { fr: /croix/i, en: /\bcross/i, es: /\bcruz/i };
  for (const [name, catalogue] of Object.entries({ fr, en, es }))
    for (const [key, text] of Object.entries(catalogue))
      if (key.startsWith('learning.')) assert.doesNotMatch(text, words[name], name + ' ' + key);
  assert.match(fr['learning.first.copy'], /cercle/);
  assert.match(en['learning.first.copy'], /circle/);
  assert.match(es['learning.first.copy'], /círculo/);
  assert.equal(fr['learning.row.copy'], 'Place un cercle sur les autres cases de cette ligne : elle a déjà son Gardien.');
  // src/ui/tutorial.js (former illustrated guide) is not reachable from V2: openTutorial()
  // has no caller, so its hard-coded copy is left to the i18n debt baseline.
  const ui = readFileSync(new URL('../src/ui/game-screen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(ui, /[^.\w]openTutorial\(\)/, 'the illustrated guide stays unreachable');
  const t = (key) => fr[key] ?? key;
  for (const group of EXCLUSION_ORDER) {
    const copy = learningCopy({ phase: 'reuse', group }, [[0]], false, t);
    assert.equal(copy.title, fr['learning.next' + group[0].toUpperCase() + group.slice(1) + '.title']);
  }
});

test('Mon ciel wiring: the real row is highlighted, the badges hint waits for a later visit, replay lives in Aide', () => {
  const sky = readFileSync(new URL('../src/ui/v2-sky.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/ui/game-screen.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(sky, /row\.classList\.add\('is-guided'\)/);
  assert.match(sky, /row\.setAttribute\('aria-describedby', 'v2SkyGuideAction'\)/);
  assert.match(ui, /if\(skyShown&&\(document\.getElementById\('v2SkyGuide'\)\|\|skyGuideClosedThisVisit\)\)\{v2Hints\.remove\(\);return\}/);
  assert.match(ui, /if\(!skyShown\)skyGuideClosedThisVisit=false;/, 'the badges hint may come back on a later visit');
  assert.match(ui, /onQuest:\(quest,entry\)=>\{\n  leaveSkyGuideFor\(quest\);/);
  assert.match(html, /id="replaySkyWelcome"[^>]*data-game-text="skyGuide\.replay"/);
});
