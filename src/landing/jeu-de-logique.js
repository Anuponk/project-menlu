// The first catalogue board, played with the application engine, but no account or saved run.
import { createGameEngine } from '../game/engine.js';
import { createGestureClickSuppression } from '../ui/gesture-click-suppression.js';
import { createLongPressGuardian } from '../ui/long-press-guardian.js';
import { markLogicInteraction } from '../analytics/attribution.js';
import messages from '../ui/locales/fr/logic-landing.js';

// Each page loads its own language, never the full application catalogue (#1526).
const translator = texts => (key, params = {}) => (texts[key] ?? messages[key] ?? '').replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
const CATALOGUES = {
  en: () => Promise.all([import('../ui/locales/en/logic-landing.js'), import('../ui/locales/en/hints.js')]),
  es: () => Promise.all([import('../ui/locales/es/logic-landing.js'), import('../ui/locales/es/hints.js')]),
};
export async function landingTexts(lang) {
  const parts = CATALOGUES[lang] ? await CATALOGUES[lang]() : [];
  return Object.assign({}, ...parts.map(part => part.default));
}

export function landingChannel({ userAgent = '', userAgentData } = {}) {
  return /^android$/i.test(userAgentData?.platform || '') || /Android/i.test(userAgent) ? 'android' : 'web';
}

// A computer cannot install the app, but its owner may have an Android phone. An iPhone or an
// iPad (which calls itself a Mac, with a touch screen) cannot: no link to a store it lacks.
export function landingDesktop(navigator = {}) {
  const agent = navigator.userAgent || '';
  return landingChannel(navigator) === 'web' && !/iPhone|iPad|iPod|Mobile/i.test(agent) && !(/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1);
}

export function mountFirstQuest(doc, win, texts = {}) {
  const t = translator(texts);
  markLogicInteraction(win);
  let firstMove = false;
  const markStart = () => { if (!firstMove) { firstMove = true; markLogicInteraction(win, 'started'); } };
  doc.addEventListener('click', event => {
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    try {
      const target = new URL(link.href, win.location.href);
      if ((target.origin === win.location.origin && target.pathname === '/') ||
          (target.origin === 'https://play.google.com' && target.pathname === '/store/apps/details' && target.searchParams.get('id') === 'com.nopuna.lumen')) {
        markLogicInteraction(win, 'cta');
      }
    } catch {}
  }, true);
  const channel = landingChannel(win.navigator);
  for (const link of doc.querySelectorAll('[data-lumen-platform]')) link.hidden = link.dataset.lumenPlatform !== channel;
  for (const node of doc.querySelectorAll('[data-lumen-desktop]')) node.hidden = !landingDesktop(win.navigator);

  const board = doc.getElementById('quest-board');
  const reg = JSON.parse(board.dataset.regions);
  const n = reg.length;
  const colors = ['#46c7e8', '#6d8fe8', '#8b70d7', '#49b49b', '#d38a54'];
  const captions = [t('landing.quest.empty'), t('landing.quest.excluded'), t('landing.quest.guardian')];
  const status = doc.getElementById('quest-status');
  const undo = doc.getElementById('quest-undo');
  const hint = doc.getElementById('quest-hint');
  const cells = [];
  const history = [];
  const blank = () => reg.map(row => row.map(() => 0));
  const copy = () => state.map(row => [...row]);
  let state = blank(), solved = false, hintCell = null, drag = null;
  const engine = createGameEngine(() => ({ n, puz: { reg }, state }), () => false,
    (key, params, french) => texts[key] ? t(key, params) : french);
  const at = cell => [Number(cell.dataset.row), Number(cell.dataset.col)];
  const cellFrom = target => {
    const cell = target?.closest?.('.quest-cell');
    return cell && board.contains(cell) ? cell : null;
  };
  function render() {
    const { placed, rows, cols, regs, nonTouching } = engine.validateGuardians();
    solved = placed.length === n && rows.size === n && cols.size === n && regs.size === n && nonTouching;
    const conflicts = placed.length === n && !solved ? engine.guardianConflicts().bad : new Set();
    board.closest('.game').dataset.solved = String(solved);
    doc.getElementById('quest-count').textContent = placed.length + ' / ' + n;
    undo.disabled = !history.length;
    hint.disabled = solved;
    for (const cell of cells) {
      const [r, c] = at(cell), value = state[r][c];
      cell.dataset.value = String(value);
      cell.dataset.hint = String(hintCell?.[0] === r && hintCell?.[1] === c);
      cell.dataset.error = String(conflicts.has(engine.key(r, c)));
      cell.setAttribute('aria-label', t('landing.quest.cell', { row: r+1, column: c+1, zone: reg[r][c]+1, state: captions[value] }));
      cell.firstElementChild.className = value === 1 ? 'quest-mark' : value === 2 ? 'quest-guardian' : '';
    }
    if (solved) status.textContent = t('landing.quest.solved');
    else if (conflicts.size) status.textContent = t('landing.quest.conflict');
  }
  function update(cell, direct = false) {
    if (solved) return;
    const [r,c] = at(cell), value = state[r][c];
    const next = direct ? (value === 2 ? 0 : 2) : (value + 1) % 3;
    if (next === 2 && engine.validateGuardians().placed.length >= n) {
      status.textContent = t('landing.quest.full');
      return;
    }
    history.push(copy());
    state[r][c] = next;
    markStart();
    hintCell = null;
    status.textContent = '';
    render();
  }

  board.replaceChildren();
  reg.forEach((row,r) => row.forEach((territory,c) => {
    const cell = doc.createElement('button');
    cell.type = 'button';
    cell.className = 'quest-cell';
    cell.classList.toggle('edge-right', c+1<n && territory!==reg[r][c+1]);
    cell.classList.toggle('edge-bottom', r+1<n && territory!==reg[r+1][c]);
    cell.style.setProperty('--territory', colors[territory]);
    cell.dataset.row = r;
    cell.dataset.col = c;
    const mark = doc.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    cell.append(mark);
    cells.push(cell);
    board.append(cell);
  }));

  const long = createLongPressGuardian({ allowed: () => !solved, activate: cell => { drag=null; update(cell,true); }, clickScope: () => board });
  const dragClicks = createGestureClickSuppression();
  board.addEventListener('pointerdown', event => {
    const cell = cellFrom(event.target);
    if (!cell || solved || event.button!==0) return;
    long.down(event,cell);
    if (!event.isPrimary) { drag=null; return; }
    dragClicks.clear();
    drag = { cell, pointer: event.pointerId, active: false, value: state[at(cell)[0]][at(cell)[1]] === 1 ? 0 : 1 };
  });
  const paintDrag = cell => {
    const [r,c] = at(cell);
    if (state[r][c] !== 2 && state[r][c] !== drag.value) {
      state[r][c] = drag.value;
      markStart();
    }
  };
  win.addEventListener('pointermove', event => {
    long.move(event);
    if (!drag || drag.pointer!==event.pointerId || long.multiTouch()) return;
    const cell = cellFrom(doc.elementFromPoint(event.clientX,event.clientY));
    if (!cell || cell===drag.cell) return;
    if (!drag.active) {
      drag.active=true;
      history.push(copy());
      hintCell=null;
      status.textContent='';
      paintDrag(drag.cell);
    }
    paintDrag(cell);
    render();
  }, { passive: true });
  win.addEventListener('pointerup', event => {
    long.up(event);
    if (drag?.pointer !== event.pointerId) return;
    if (drag.active) dragClicks.suppress(event,drag.cell,board);
    drag=null;
  });
  const cancel = () => { drag=null; long.cancel(); };
  win.addEventListener('pointercancel',cancel);
  win.addEventListener('blur',cancel);
  doc.addEventListener('visibilitychange',() => { if(doc.hidden)cancel(); });
  board.addEventListener('contextmenu', event => { if (event.pointerType==='touch'||long.active())event.preventDefault(); });
  board.addEventListener('click', event => {
    if (long.consumeClick(event) || dragClicks.consume(event)) return;
    const cell = cellFrom(event.target);
    if (cell) update(cell);
  });
  board.addEventListener('keydown', event => {
    const cell = cellFrom(event.target);
    const delta = {ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[event.key];
    if (!cell || !delta) return;
    event.preventDefault();
    const [r,c] = at(cell);
    const [y,x] = [r+delta[0],c+delta[1]];
    if (y>=0 && y<n && x>=0 && x<n) cells[y*n+x].focus();
  });
  undo.addEventListener('click',() => {
    if (!history.length) return;
    state=history.pop();
    hintCell=null;
    status.textContent='';
    render();
  });
  doc.getElementById('quest-reset').addEventListener('click',() => {
    state=blank(); history.length=0; hintCell=null; status.textContent='';
    render();
  });
  hint.addEventListener('click',() => {
    const clue = engine.simpleForcedPlacement() || engine.proofEngine();
    hintCell = clue?.kind==='place' ? clue.cell : null;
    status.textContent = clue?.text || t('landing.quest.hintStart');
    render();
  });
  doc.getElementById('quest-actions').hidden=false;
  render();
}
if (typeof document !== 'undefined') {
  // Without its language file (network failure) the grid still plays, in French.
  landingTexts(document.documentElement.lang).catch(() => ({})).then(texts => mountFirstQuest(document,window,texts));
}
